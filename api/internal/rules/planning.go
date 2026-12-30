package rules

import (
	"errors"
	"fmt"
	"time"
)

// Stretch is a run of days over a limit: consecutive 7-day windows that are
// all over their window cap, or one vacation day over its daily cap.
type Stretch struct {
	// From and To are the first and last day of the stretch.
	From Date
	To   Date
	// Worst is the meter that is over by the most, and WorstFrom and WorstTo
	// are the days it counts (seven days, or the one vacation day).
	Worst     CapUsage
	WorstFrom Date
	WorstTo   Date
}

// OverStretches lists every stretch over a limit in windows, which must be in
// date order as in [Result.Windows]. Window caps come first, then vacation days
// over their daily cap, each group in date order. A vacation day is its own
// stretch, so that one long day never makes a whole week look over.
func OverStretches(windows []Window) []Stretch {
	var out []Stretch
	run := false
	for _, w := range windows {
		c, ok := WindowCap(w)
		if !ok || c.Status != StatusOver {
			run = false
			continue
		}
		if !run {
			out = append(out, Stretch{From: w.Start, Worst: c, WorstFrom: w.Start, WorstTo: w.End})
			run = true
		}
		s := &out[len(out)-1]
		s.To = w.End
		if c.RemainingMinutes < s.Worst.RemainingMinutes {
			s.Worst, s.WorstFrom, s.WorstTo = c, w.Start, w.End
		}
	}
	seen := map[Date]bool{}
	for _, w := range windows {
		for _, c := range w.Caps {
			if c.Rule != RuleVacationDailyCap || c.Status != StatusOver || seen[c.Date] {
				continue
			}
			seen[c.Date] = true
			out = append(out, Stretch{From: c.Date, To: c.Date, Worst: c, WorstFrom: c.Date, WorstTo: c.Date})
		}
	}
	return out
}

// WindowCap returns the window-level meter of w with the least remaining (the
// first on a tie), leaving out the vacation daily caps.
func WindowCap(w Window) (CapUsage, bool) {
	var best CapUsage
	found := false
	for _, c := range w.Caps {
		if c.Rule == RuleVacationDailyCap {
			continue
		}
		if !found || c.RemainingMinutes < best.RemainingMinutes {
			best, found = c, true
		}
	}
	return best, found
}

// HoursLeftByDay returns the hours left on each day from from to to: the same
// figure as [Result.Today], one per day. Every day is asked on its own, so the
// figures share the same hours and must not be added up. Shifts should cover
// from−6 to to+6.
func HoursLeftByDay(shifts []Shift, vacations []VacationPeriod, s Settings, from, to Date) ([]HoursLeft, error) {
	if err := validateInputs(shifts, vacations, s); err != nil {
		return nil, fmt.Errorf("hours left by day: %w", err)
	}
	if from.IsZero() || to.IsZero() {
		return nil, errors.New("hours left by day: from and to are required")
	}
	l := newLedger(shifts, vacations, s)
	var out []HoursLeft
	for d := from; !d.After(to); d = d.AddDays(1) {
		out = append(out, l.hoursLeft(d))
	}
	return out, nil
}

// FirstSafe returns the index of the first candidate that overlaps no existing
// shift and leaves the full safety buffer on every limit it counts towards, or
// -1 when there is none. It is the test behind "the same times are safe on".
func FirstSafe(existing, candidates []Shift, s Settings, vacations []VacationPeriod) (int, error) {
	if err := validateInputs(existing, vacations, s); err != nil {
		return -1, fmt.Errorf("first safe: %w", err)
	}
	before := newLedger(existing, vacations, s)
	for i, c := range candidates {
		if err := c.Validate(); err != nil {
			return -1, fmt.Errorf("first safe: candidate %d: %w", i, err)
		}
		if overlapsAny(existing, c) {
			continue
		}
		if fits(before, c.Start.Truncate(time.Minute), c.BreakMinutes, c.WorkedMinutes(), s.SafetyBufferMinutes) {
			return i, nil
		}
	}
	return -1, nil
}

func overlapsAny(shifts []Shift, c Shift) bool {
	for _, s := range shifts {
		if s.Start.Before(c.End) && s.End.After(c.Start) {
			return true
		}
	}
	return false
}
