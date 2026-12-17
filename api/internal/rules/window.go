package rules

// WindowDays is the length of the rolling window in days.
const WindowDays = 7

// Status is how close a meter (or a whole window) is to its limit.
type Status string

// Status values. Their order of severity is ok < caution < over.
const (
	StatusOK      Status = "ok"      // remaining > safety buffer
	StatusCaution Status = "caution" // 0 ≤ remaining ≤ safety buffer
	StatusOver    Status = "over"    // remaining < 0
)

// Rule names a limit. The values are stable API strings.
type Rule string

// The rules a window or day can break.
const (
	// RuleClassWindowCap (Safe): a window touching any class day, total ≤ 28h.
	RuleClassWindowCap Rule = "class_window_cap"
	// RuleVacationWindowCap (Safe): a window of only vacation days, total ≤ 40h.
	RuleVacationWindowCap Rule = "vacation_window_cap"
	// RuleStandardClassDayCap (Standard): class-day minutes in a window ≤ 28h.
	RuleStandardClassDayCap Rule = "standard_class_day_cap"
	// RuleStandardTotalCap (Standard): window total ≤ 40h when it contains a vacation day.
	RuleStandardTotalCap Rule = "standard_total_cap"
	// RuleVacationDailyCap (both modes): each vacation day ≤ 8h.
	RuleVacationDailyCap Rule = "vacation_daily_cap"
)

// DayKind tags a calendar day.
type DayKind string

// Day kinds.
const (
	DayClass    DayKind = "class"
	DayVacation DayKind = "vacation"
)

// Day is the worked minutes on one calendar day, across all jobs.
type Day struct {
	Date    Date
	Kind    DayKind
	Minutes int
}

// CapUsage is one meter: a limit, how much of it is used and what is left.
type CapUsage struct {
	Rule Rule
	// Date is set only for RuleVacationDailyCap: the day the meter is for.
	Date              Date
	CapMinutes        int
	UsedMinutes       int
	RemainingMinutes  int     // CapMinutes − UsedMinutes; negative when over
	BufferLeftMinutes int     // RemainingMinutes − safety buffer; negative inside the buffer
	Ratio             float64 // UsedMinutes / CapMinutes
	Status            Status
}

func newUsage(rule Rule, date Date, capMinutes, used int, s Settings) CapUsage {
	remaining := capMinutes - used
	return CapUsage{
		Rule:              rule,
		Date:              date,
		CapMinutes:        capMinutes,
		UsedMinutes:       used,
		RemainingMinutes:  remaining,
		BufferLeftMinutes: remaining - s.SafetyBufferMinutes,
		Ratio:             float64(used) / float64(capMinutes),
		Status:            s.statusFor(remaining),
	}
}

// Window is one run of 7 consecutive days.
type Window struct {
	Start        Date
	End          Date // Start + 6 days
	Days         []Day
	ClassMinutes int // minutes worked on class days
	TotalMinutes int // minutes worked on all days
	IsCrossover  bool
	// Caps holds every meter that applies to this window: the window caps first,
	// then the daily cap of each vacation day in date order.
	Caps []CapUsage
	// Binding is the meter with the least remaining (the first one on a tie).
	Binding CapUsage
	// Status is the binding meter's status, which is also the worst status of
	// any meter in the window.
	Status Status
}

// evaluateWindow applies the caps of s.Mode to seven consecutive days.
//
// Which window caps apply:
//
//	Safe:     any class day      → class_window_cap on the total
//	          only vacation days → vacation_window_cap on the total
//	Standard: any class day      → standard_class_day_cap on class-day minutes
//	          any vacation day   → standard_total_cap on the total
//	Both:     each vacation day  → vacation_daily_cap on that day
//
// In Standard mode an all-class window gets only the class-day cap (the total
// cap could never bind there), and an all-vacation window gets only the total
// cap (a class-day cap over zero class days would only mislead the UI about
// which limit binds).
func evaluateWindow(days []Day, s Settings) Window {
	w := Window{Start: days[0].Date, End: days[len(days)-1].Date, Days: days}
	classDays, vacationDays := 0, 0
	for _, d := range days {
		w.TotalMinutes += d.Minutes
		if d.Kind == DayClass {
			classDays++
			w.ClassMinutes += d.Minutes
		} else {
			vacationDays++
		}
	}
	w.IsCrossover = classDays > 0 && vacationDays > 0

	switch s.Mode {
	case ModeStandard:
		if classDays > 0 {
			w.Caps = append(w.Caps, newUsage(RuleStandardClassDayCap, Date{}, s.ClassWindowCapMinutes, w.ClassMinutes, s))
		}
		if vacationDays > 0 {
			w.Caps = append(w.Caps, newUsage(RuleStandardTotalCap, Date{}, s.VacationWindowCapMinutes, w.TotalMinutes, s))
		}
	default: // ModeSafe
		if classDays > 0 {
			w.Caps = append(w.Caps, newUsage(RuleClassWindowCap, Date{}, s.ClassWindowCapMinutes, w.TotalMinutes, s))
		} else {
			w.Caps = append(w.Caps, newUsage(RuleVacationWindowCap, Date{}, s.VacationWindowCapMinutes, w.TotalMinutes, s))
		}
	}
	for _, d := range days {
		if d.Kind == DayVacation {
			w.Caps = append(w.Caps, newUsage(RuleVacationDailyCap, d.Date, s.VacationDailyCapMinutes, d.Minutes, s))
		}
	}

	w.Binding = tightest(w.Caps)
	w.Status = w.Binding.Status
	return w
}

// tightest returns the meter with the least remaining minutes, keeping the
// earliest one on a tie. caps must not be empty.
func tightest(caps []CapUsage) CapUsage {
	best := caps[0]
	for _, c := range caps[1:] {
		if c.RemainingMinutes < best.RemainingMinutes {
			best = c
		}
	}
	return best
}

// raisedBy reports whether adding minutes to day d raises the meter c. Only
// these meters limit how much more can be worked on d: in Standard mode the
// class-day cap ignores vacation days, and a daily cap only covers its own day.
func raisedBy(c CapUsage, d Date, kind DayKind) bool {
	switch c.Rule {
	case RuleVacationDailyCap:
		return c.Date == d
	case RuleStandardClassDayCap:
		return kind == DayClass
	default:
		return true
	}
}
