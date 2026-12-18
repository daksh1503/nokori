package rules

import (
	"errors"
	"fmt"
)

// LookaheadDays is how far ahead [Result.Upcoming] looks for the tightest day.
const LookaheadDays = 14

// Input is everything [Evaluate] needs. Shifts should cover From−6 to To+6
// (and Today−6 to Today+20 for the hours-left figures) so that every window
// touching the range sees all of its days.
type Input struct {
	Shifts    []Shift
	Vacations []VacationPeriod
	Settings  Settings
	From      Date // first day of the visible range
	To        Date // last day of the visible range, inclusive
	Today     Date // injected "now"
}

// Violation is one broken rule.
type Violation struct {
	Rule Rule
	// WindowStart and WindowEnd are set for window caps; Date is set for
	// vacation_daily_cap.
	WindowStart   Date
	WindowEnd     Date
	Date          Date
	CapMinutes    int
	UsedMinutes   int
	OverByMinutes int
}

// HoursLeft is how much more can be worked on one day before some limit is
// reached, and which limit that is.
type HoursLeft struct {
	Date Date
	// Binding is the meter with the least remaining among those that minutes
	// worked on Date would count towards. Its RemainingMinutes is the figure to
	// show ("2h left") and its Rule names the limit.
	Binding CapUsage
	// WindowStart and WindowEnd are the window the binding meter belongs to.
	WindowStart Date
	WindowEnd   Date
}

// Result is the full evaluation of a date range.
type Result struct {
	// Days covers From to To.
	Days []Day
	// Windows holds every window that touches the range: starts From−6 to To.
	Windows []Window
	// Violations lists every window cap broken in Windows, then every daily cap
	// broken on a day those windows cover, in date order.
	Violations []Violation
	// Today is the hours left today: the tightest meter across every window
	// containing Today.
	Today HoursLeft
	// Upcoming is the tightest day from Today+1 to Today+LookaheadDays.
	Upcoming HoursLeft
	// Busiest is the window in Windows with the highest total (earliest on a tie).
	Busiest Window
}

// Evaluate runs every rule over the range and returns per-day minutes, every
// window, violations, hours left and the busiest window.
func Evaluate(in Input) (Result, error) {
	if err := validateInputs(in.Shifts, in.Vacations, in.Settings); err != nil {
		return Result{}, fmt.Errorf("evaluate: %w", err)
	}
	if in.From.IsZero() || in.To.IsZero() || in.Today.IsZero() {
		return Result{}, errors.New("evaluate: from, to and today are required")
	}
	if in.To.Before(in.From) {
		return Result{}, fmt.Errorf("evaluate: range ends (%s) before it starts (%s)", in.To, in.From)
	}

	l := newLedger(in.Shifts, in.Vacations, in.Settings)
	var res Result

	for d := in.From; !d.After(in.To); d = d.AddDays(1) {
		res.Days = append(res.Days, l.day(d))
	}

	for start := in.From.AddDays(-(WindowDays - 1)); !start.After(in.To); start = start.AddDays(1) {
		w := l.window(start)
		res.Windows = append(res.Windows, w)
		if w.TotalMinutes > res.Busiest.TotalMinutes || res.Busiest.Start.IsZero() {
			res.Busiest = w
		}
		for _, c := range w.Caps {
			if c.Rule != RuleVacationDailyCap && c.Status == StatusOver {
				res.Violations = append(res.Violations, Violation{
					Rule: c.Rule, WindowStart: w.Start, WindowEnd: w.End,
					CapMinutes: c.CapMinutes, UsedMinutes: c.UsedMinutes, OverByMinutes: -c.RemainingMinutes,
				})
			}
		}
	}

	// Daily caps are reported once per day, not once per window containing it.
	for d := in.From.AddDays(-(WindowDays - 1)); !d.After(in.To.AddDays(WindowDays - 1)); d = d.AddDays(1) {
		day := l.day(d)
		if day.Kind != DayVacation {
			continue
		}
		if over := day.Minutes - in.Settings.VacationDailyCapMinutes; over > 0 {
			res.Violations = append(res.Violations, Violation{
				Rule: RuleVacationDailyCap, Date: d,
				CapMinutes: in.Settings.VacationDailyCapMinutes, UsedMinutes: day.Minutes, OverByMinutes: over,
			})
		}
	}

	res.Today = l.hoursLeft(in.Today)
	res.Upcoming = l.hoursLeft(in.Today.AddDays(1))
	for i := 2; i <= LookaheadDays; i++ {
		if h := l.hoursLeft(in.Today.AddDays(i)); h.Binding.RemainingMinutes < res.Upcoming.Binding.RemainingMinutes {
			res.Upcoming = h
		}
	}
	return res, nil
}

// ledger holds worked minutes per Tokyo day and answers questions about days
// and windows. It is the shared core of Evaluate and CanTakeShift.
type ledger struct {
	minutes   map[Date]int
	vacations []VacationPeriod
	settings  Settings
}

func newLedger(shifts []Shift, vacations []VacationPeriod, s Settings) *ledger {
	l := &ledger{minutes: make(map[Date]int), vacations: vacations, settings: s}
	for _, sh := range shifts {
		l.add(SplitByDay(sh, s.location()))
	}
	return l
}

func (l *ledger) add(parts []DayMinutes) {
	for _, p := range parts {
		l.minutes[p.Date] += p.Minutes
	}
}

func (l *ledger) clone() *ledger {
	c := &ledger{minutes: make(map[Date]int, len(l.minutes)), vacations: l.vacations, settings: l.settings}
	for d, m := range l.minutes {
		c.minutes[d] = m
	}
	return c
}

func (l *ledger) kind(d Date) DayKind {
	for _, v := range l.vacations {
		if v.Contains(d) {
			return DayVacation
		}
	}
	return DayClass
}

func (l *ledger) day(d Date) Day {
	return Day{Date: d, Kind: l.kind(d), Minutes: l.minutes[d]}
}

func (l *ledger) window(start Date) Window {
	days := make([]Day, WindowDays)
	for i := range days {
		days[i] = l.day(start.AddDays(i))
	}
	return evaluateWindow(days, l.settings)
}

// hoursLeft finds the tightest meter that work on d would count towards,
// across all seven windows containing d.
func (l *ledger) hoursLeft(d Date) HoursLeft {
	kind := l.kind(d)
	var best HoursLeft
	found := false
	for start := d.AddDays(-(WindowDays - 1)); !start.After(d); start = start.AddDays(1) {
		w := l.window(start)
		for _, c := range w.Caps {
			if !raisedBy(c, d, kind) {
				continue
			}
			if !found || c.RemainingMinutes < best.Binding.RemainingMinutes {
				best = HoursLeft{Date: d, Binding: c, WindowStart: w.Start, WindowEnd: w.End}
				found = true
			}
		}
	}
	return best
}
