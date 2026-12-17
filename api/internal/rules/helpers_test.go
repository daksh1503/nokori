package rules

import (
	"fmt"
	"slices"
	"testing"
	"time"
)

// Calendar used by most tests: Monday 2026-12-14 starts a week, and the
// reference long vacation starts on Sunday 2026-12-20.
var (
	mon14 = NewDate(2026, time.December, 14)
	dec   = func(day int) Date { return NewDate(2026, time.December, day) }
	jan   = func(day int) Date { return NewDate(2027, time.January, day) }
)

var bothModes = []Mode{ModeSafe, ModeStandard}

func settings(m Mode) Settings {
	s := DefaultSettings()
	s.Mode = m
	return s
}

// at returns hh:mm on day in Tokyo.
func at(day Date, hhmm string) time.Time {
	var h, m int
	if _, err := fmt.Sscanf(hhmm, "%d:%d", &h, &m); err != nil {
		panic(err)
	}
	return day.Midnight(Tokyo()).Add(time.Duration(h)*time.Hour + time.Duration(m)*time.Minute)
}

// sh is a shift on day from start to end (Tokyo). An end at or before the
// start means the next day.
func sh(day Date, start, end string, breakMinutes int) Shift {
	s, e := at(day, start), at(day, end)
	if !e.After(s) {
		e = e.Add(24 * time.Hour)
	}
	return Shift{Start: s, End: e, BreakMinutes: breakMinutes}
}

// work is a shift starting 09:00 on day lasting minutes (no break).
func work(day Date, minutes int) Shift {
	s := at(day, "09:00")
	return Shift{Start: s, End: s.Add(time.Duration(minutes) * time.Minute)}
}

// spread puts one shift per day from first, with the given minutes (0 = none).
func spread(first Date, minutes ...int) []Shift {
	var out []Shift
	for i, m := range minutes {
		if m > 0 {
			out = append(out, work(first.AddDays(i), m))
		}
	}
	return out
}

func join(groups ...[]Shift) []Shift { return slices.Concat(groups...) }

func vac(start, end Date) VacationPeriod { return VacationPeriod{Start: start, End: end} }

func ptr(n int) *int { return &n }

func repeat(n, minutes int) []int {
	out := make([]int, n)
	for i := range out {
		out[i] = minutes
	}
	return out
}

func mustEvaluate(t *testing.T, in Input) Result {
	t.Helper()
	res, err := Evaluate(in)
	if err != nil {
		t.Fatalf("Evaluate: %v", err)
	}
	return res
}
