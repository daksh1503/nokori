package rules

import (
	"errors"
	"fmt"
	"time"
)

// maxShiftMinutes is the longest a single shift may last from start to end.
// It is a data-validation bound, not a legal rule: anything longer is an input
// error. It also guarantees a shift touches at most two calendar days.
const maxShiftMinutes = 24 * 60

// Shift is one shift at any job. Start and End are instants; the engine
// converts them to Asia/Tokyo itself, so callers may pass any location.
// Seconds are ignored (both ends are truncated to the minute).
type Shift struct {
	Start        time.Time
	End          time.Time
	BreakMinutes int // unpaid break, not counted as work
}

// grossMinutes is End − Start in whole minutes, ignoring seconds.
func (s Shift) grossMinutes() int {
	return int(s.End.Truncate(time.Minute).Sub(s.Start.Truncate(time.Minute)) / time.Minute)
}

// WorkedMinutes returns end − start − unpaid break, in minutes.
func (s Shift) WorkedMinutes() int {
	return s.grossMinutes() - s.BreakMinutes
}

// Validate reports whether s is a usable shift: it ends after it starts, lasts
// at most 24 hours, and its break is not negative and shorter than the shift.
func (s Shift) Validate() error {
	gross := s.grossMinutes()
	switch {
	case gross <= 0:
		return errors.New("shift must end after it starts")
	case gross > maxShiftMinutes:
		return fmt.Errorf("shift is longer than %d hours", maxShiftMinutes/60)
	case s.BreakMinutes < 0:
		return errors.New("break must not be negative")
	case s.BreakMinutes >= gross:
		return errors.New("break must be shorter than the shift")
	}
	return nil
}

// DayMinutes is an amount of worked minutes on one calendar day.
type DayMinutes struct {
	Date    Date
	Minutes int
}

// SplitByDay returns the worked minutes of s on each calendar day it touches
// in loc (Asia/Tokyo if nil), in date order. A shift from 22:00 to 06:00 gives
// 2h on its first day and 6h (minus break) on the next. Minutes are real
// elapsed minutes, so a night shift across a daylight-saving change counts
// one hour more or less than its clock times suggest. The minutes always add
// up to s.WorkedMinutes(). SplitByDay does not validate s.
func SplitByDay(s Shift, loc *time.Location) []DayMinutes {
	if loc == nil {
		loc = Tokyo()
	}
	return splitWorked(s.Start.Truncate(time.Minute), s.grossMinutes(), s.BreakMinutes, loc)
}

// splitWorked cuts the span [start, start+gross) at each midnight in loc and
// then takes the unpaid break off the pieces.
//
// RULE: shift data never says when the break happened, so it is shared out in
// proportion to the time on each day. Every day except the last loses
// floor(break × dayMinutes / gross) and the last day takes the rest, so the
// days add up exactly to gross − break. This rounding also keeps each day's
// minutes non-decreasing as the shift gets longer, which the binary search in
// CanTakeShift relies on.
func splitWorked(start time.Time, gross, breakMinutes int, loc *time.Location) []DayMinutes {
	if gross <= 0 {
		return nil
	}
	cur := start.In(loc)
	left := gross
	var out []DayMinutes
	for left > 0 {
		day := DateIn(cur, loc)
		toMidnight := int(day.AddDays(1).Midnight(loc).Sub(cur) / time.Minute)
		m := min(toMidnight, left)
		out = append(out, DayMinutes{Date: day, Minutes: m})
		cur = cur.Add(time.Duration(m) * time.Minute)
		left -= m
	}

	breakLeft := breakMinutes
	for i := range out[:len(out)-1] {
		share := breakMinutes * out[i].Minutes / gross
		out[i].Minutes -= share
		breakLeft -= share
	}
	out[len(out)-1].Minutes -= breakLeft
	return out
}

// VacationPeriod is one long vacation, from Start to End inclusive. Every day
// outside all of the user's vacation periods is a class day.
type VacationPeriod struct {
	Start Date
	End   Date
}

// Validate reports whether the period has both dates and does not end before it starts.
func (v VacationPeriod) Validate() error {
	if v.Start.IsZero() || v.End.IsZero() {
		return errors.New("vacation period needs a start and an end date")
	}
	if v.End.Before(v.Start) {
		return fmt.Errorf("vacation period ends (%s) before it starts (%s)", v.End, v.Start)
	}
	return nil
}

// Contains reports whether d is inside the period.
func (v VacationPeriod) Contains(d Date) bool {
	return !d.Before(v.Start) && !d.After(v.End)
}

func validateInputs(shifts []Shift, vacations []VacationPeriod, s Settings) error {
	if err := s.Validate(); err != nil {
		return err
	}
	for i, sh := range shifts {
		if err := sh.Validate(); err != nil {
			return fmt.Errorf("shift %d: %w", i, err)
		}
	}
	for i, v := range vacations {
		if err := v.Validate(); err != nil {
			return fmt.Errorf("vacation period %d: %w", i, err)
		}
	}
	return nil
}
