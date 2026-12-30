package rules

import (
	"fmt"
	"time"
)

// Issue is a limit that a proposed shift would push over, or into the safety
// buffer.
type Issue struct {
	Rule Rule
	// WindowStart and WindowEnd are set for window caps; Date is set for
	// vacation_daily_cap.
	WindowStart       Date
	WindowEnd         Date
	Date              Date
	CapMinutes        int
	UsedMinutes       int // with the proposed shift
	RemainingMinutes  int // with the proposed shift
	Status            Status
	OverByMinutes     int // > 0 when Status is over
	IntoBufferMinutes int // how far into the safety buffer (> 0 when caution or over)
	// PreExisting is true when the meter already had this status before the
	// proposed shift (for example, the week was already over). The shift still
	// makes it worse, but it did not cause it.
	PreExisting bool
}

// ShiftCheck answers "Can I take this shift?".
type ShiftCheck struct {
	// Safe is true when no limit would go over. A shift that only reaches into
	// the safety buffer is still safe; those limits are listed in Issues with
	// Status caution so the UI can warn.
	Safe            bool
	ProposedMinutes int
	Issues          []Issue
	// MaxSafeMinutes is the longest shift (worked minutes, same start and
	// break) that leaves at least the full safety buffer on every limit it
	// counts towards. This is the number to recommend.
	MaxSafeMinutes int
	// LegalMaxMinutes is the longest shift (same start and break) that breaks
	// no limit. Using it leaves no margin for a shift that runs late, so the UI
	// labels it as the absolute legal limit, not a recommendation.
	LegalMaxMinutes int
	// BusiestBefore and BusiestAfter are the busiest of the windows that contain
	// the proposed shift, without and with it (the "what if" view).
	BusiestBefore Window
	BusiestAfter  Window
	// Tightest is the limit with the least left once the shift is worked, of all
	// the limits it counts towards (the first one on a tie). The busiest window
	// can hide it: next to a vacation, a quieter window has the lower limit.
	Tightest Tightest
}

// Tightest is one meter and the 7 days it was read in.
type Tightest struct {
	WindowStart Date
	WindowEnd   Date
	Meter       CapUsage
}

// CanTakeShift checks a proposed shift against the existing ones.
//
// It looks at every window containing a day the shift touches and reports each
// limit the shift raises that would end up over or inside the buffer. It then
// binary-searches the shift's worked minutes (keeping its start and break) for
// the longest shift that keeps the full buffer and the longest that stays
// legal. The search is valid because adding minutes never lowers any total.
func CanTakeShift(existing []Shift, proposed Shift, s Settings, vacations []VacationPeriod) (ShiftCheck, error) {
	if err := validateInputs(existing, vacations, s); err != nil {
		return ShiftCheck{}, fmt.Errorf("can take shift: %w", err)
	}
	if err := proposed.Validate(); err != nil {
		return ShiftCheck{}, fmt.Errorf("can take shift: proposed shift: %w", err)
	}

	before := newLedger(existing, vacations, s)
	start := proposed.Start.Truncate(time.Minute)
	worked := proposed.WorkedMinutes()

	res := ShiftCheck{ProposedMinutes: worked, Safe: true}

	after := before.clone()
	parts := SplitByDay(proposed, s.location())
	after.add(parts)

	first, last := parts[0].Date, parts[len(parts)-1].Date
	seenDaily := make(map[Date]bool)
	for ws := first.AddDays(-(WindowDays - 1)); !ws.After(last); ws = ws.AddDays(1) {
		wb, wa := before.window(ws), after.window(ws)
		if ws == first.AddDays(-(WindowDays-1)) || wb.TotalMinutes > res.BusiestBefore.TotalMinutes {
			res.BusiestBefore = wb
		}
		if ws == first.AddDays(-(WindowDays-1)) || wa.TotalMinutes > res.BusiestAfter.TotalMinutes {
			res.BusiestAfter = wa
		}
		// Day kinds don't change, so both windows have the same meters in the same order.
		for i, ca := range wa.Caps {
			cb := wb.Caps[i]
			if ca.UsedMinutes == cb.UsedMinutes {
				continue // not raised by this shift
			}
			if res.Tightest.WindowStart.IsZero() || ca.RemainingMinutes < res.Tightest.Meter.RemainingMinutes {
				res.Tightest = Tightest{WindowStart: wa.Start, WindowEnd: wa.End, Meter: ca}
			}
			if ca.Status == StatusOK {
				continue // still comfortable
			}
			if ca.Rule == RuleVacationDailyCap {
				if seenDaily[ca.Date] {
					continue
				}
				seenDaily[ca.Date] = true
			}
			is := Issue{
				Rule: ca.Rule, Date: ca.Date,
				CapMinutes: ca.CapMinutes, UsedMinutes: ca.UsedMinutes, RemainingMinutes: ca.RemainingMinutes,
				Status:            ca.Status,
				IntoBufferMinutes: -ca.BufferLeftMinutes,
				PreExisting:       cb.Status == ca.Status,
			}
			if ca.Rule != RuleVacationDailyCap {
				is.WindowStart, is.WindowEnd = wa.Start, wa.End
			}
			if ca.Status == StatusOver {
				is.OverByMinutes = -ca.RemainingMinutes
				res.Safe = false
			}
			res.Issues = append(res.Issues, is)
		}
	}

	maxWorked := maxShiftMinutes - proposed.BreakMinutes
	res.MaxSafeMinutes = maxFitting(before, start, proposed.BreakMinutes, maxWorked, s.SafetyBufferMinutes)
	res.LegalMaxMinutes = maxFitting(before, start, proposed.BreakMinutes, maxWorked, 0)
	return res, nil
}

// maxFitting returns the largest worked-minute count w in [0, hi] such that a
// shift starting at start with the given break and w worked minutes leaves at
// least keep minutes on every meter it raises. Zero minutes always fits
// (nothing is raised), and fits is monotone in w (longer shifts never lower a
// day's minutes; see splitWorked), so a binary search finds the boundary.
func maxFitting(before *ledger, start time.Time, breakMinutes, hi, keep int) int {
	lo := 0 // fits(lo) is always true
	for lo < hi {
		mid := lo + (hi-lo+1)/2
		if fits(before, start, breakMinutes, mid, keep) {
			lo = mid
		} else {
			hi = mid - 1
		}
	}
	return lo
}

// fits reports whether a shift of worked minutes leaves at least keep
// remaining on every meter it raises, in every window it touches.
func fits(before *ledger, start time.Time, breakMinutes, worked, keep int) bool {
	parts := splitWorked(start, worked+breakMinutes, breakMinutes, before.settings.location())
	after := before.clone()
	after.add(parts)
	for _, p := range parts {
		if p.Minutes == 0 {
			continue
		}
		kind := after.kind(p.Date)
		for ws := p.Date.AddDays(-(WindowDays - 1)); !ws.After(p.Date); ws = ws.AddDays(1) {
			for _, c := range after.window(ws).Caps {
				if raisedBy(c, p.Date, kind) && c.RemainingMinutes < keep {
					return false
				}
			}
		}
	}
	return true
}
