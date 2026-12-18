package rules

import (
	"slices"
	"testing"
	"time"
)

func mustLoad(t *testing.T, name string) *time.Location {
	t.Helper()
	loc, err := LoadLocation(name)
	if err != nil {
		t.Fatal(err)
	}
	return loc
}

func TestLoadLocation(t *testing.T) {
	for _, name := range []string{"Asia/Tokyo", "Europe/London", "America/New_York", "Asia/Kathmandu", "UTC"} {
		if _, err := LoadLocation(name); err != nil {
			t.Errorf("%s: %v", name, err)
		}
	}
	for _, name := range []string{"", "Local", "Mars/Olympus", "../../etc/passwd", "asia/tokyo "} {
		if _, err := LoadLocation(name); err == nil {
			t.Errorf("%q was accepted", name)
		}
	}
}

func TestSplitByDayInTimeZones(t *testing.T) {
	london := mustLoad(t, "Europe/London")
	newYork := mustLoad(t, "America/New_York")
	kathmandu := mustLoad(t, "Asia/Kathmandu") // UTC+5:45
	on := func(loc *time.Location, y int, m time.Month, d, h, mi int) time.Time {
		return time.Date(y, m, d, h, mi, 0, 0, loc)
	}
	utc := time.Date(2026, time.December, 18, 15, 0, 0, 0, time.UTC)

	tests := []struct {
		name  string
		loc   *time.Location
		shift Shift
		want  []DayMinutes
	}{
		{
			"same instants: Tokyo sees the 19th", nil,
			Shift{Start: utc, End: utc.Add(5 * time.Hour)},
			[]DayMinutes{{dec(19), 300}},
		},
		{
			"same instants: London sees the 18th", london,
			Shift{Start: utc, End: utc.Add(5 * time.Hour)},
			[]DayMinutes{{dec(18), 300}},
		},
		{
			"same instants: New York sees the 18th, 10:00–15:00", newYork,
			Shift{Start: utc, End: utc.Add(5 * time.Hour)},
			[]DayMinutes{{dec(18), 300}},
		},
		{
			"quarter-hour offset zone splits at its own midnight", kathmandu,
			Shift{Start: on(kathmandu, 2026, 12, 18, 22, 0), End: on(kathmandu, 2026, 12, 19, 2, 0)},
			[]DayMinutes{{dec(18), 120}, {dec(19), 120}},
		},
		{
			// Clocks jump 01:00 → 02:00: 22:00–04:00 on the clock is 5 real hours.
			"London spring forward: night shift is an hour shorter", london,
			Shift{Start: on(london, 2027, 3, 27, 22, 0), End: on(london, 2027, 3, 28, 4, 0)},
			[]DayMinutes{{NewDate(2027, time.March, 27), 120}, {NewDate(2027, time.March, 28), 180}},
		},
		{
			// Clocks fall back 02:00 → 01:00: 22:00–04:00 on the clock is 7 real hours.
			"London fall back: night shift is an hour longer", london,
			Shift{Start: on(london, 2027, 10, 30, 22, 0), End: on(london, 2027, 10, 31, 4, 0)},
			[]DayMinutes{{NewDate(2027, time.October, 30), 120}, {NewDate(2027, time.October, 31), 300}},
		},
		{
			"New York fall back, shift inside the repeated hour", newYork,
			Shift{Start: time.Date(2027, 11, 7, 5, 0, 0, 0, time.UTC), End: time.Date(2027, 11, 7, 7, 0, 0, 0, time.UTC)}, // 01:00 EDT → 01:00 EST
			[]DayMinutes{{NewDate(2027, time.November, 7), 120}},
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := SplitByDay(tt.shift, tt.loc)
			if !slices.Equal(got, tt.want) {
				t.Errorf("SplitByDay = %v, want %v", got, tt.want)
			}
		})
	}
}

func TestDateAtUsesWallClock(t *testing.T) {
	london := mustLoad(t, "Europe/London")
	got := NewDate(2027, time.March, 28).At(london, 9, 0) // the spring-forward day
	if h, m, _ := got.Clock(); h != 9 || m != 0 {
		t.Errorf("At = %s, want 09:00 local", got)
	}
}

// TestEvaluateInTimeZone runs the rolling reference example with London
// times: the limits are Japan's, the calendar days are the user's.
func TestEvaluateInTimeZone(t *testing.T) {
	london := mustLoad(t, "Europe/London")
	s := DefaultSettings()
	s.Location = london
	var shifts []Shift
	for i, m := range []int{120, 120, 240, 240, 240, 360, 360} {
		start := mon14.AddDays(i).At(london, 18, 0)
		shifts = append(shifts, Shift{Start: start, End: start.Add(time.Duration(m) * time.Minute)})
	}

	res, err := Evaluate(Input{Shifts: shifts, Settings: s, From: dec(21), To: dec(21), Today: dec(21)})
	if err != nil {
		t.Fatal(err)
	}
	if res.Today.Binding.RemainingMinutes != 120 || res.Today.WindowStart != dec(15) {
		t.Errorf("London: today = %+v, want 120 left in Dec 15–21", res.Today)
	}

	// The same instants seen from Tokyo land a day later (18:00 London is
	// 03:00 the next day in Tokyo), so the windows differ.
	s.Location = nil
	res, err = Evaluate(Input{Shifts: shifts, Settings: s, From: dec(21), To: dec(21), Today: dec(21)})
	if err != nil {
		t.Fatal(err)
	}
	if res.Today.Binding.RemainingMinutes == 120 {
		t.Error("Tokyo and London gave the same answer; the zone was ignored")
	}

	s.Location = london
	check, err := CanTakeShift(shifts, Shift{Start: dec(21).At(london, 18, 0), End: dec(21).At(london, 22, 0)}, s, nil)
	if err != nil {
		t.Fatal(err)
	}
	if check.LegalMaxMinutes != 120 || check.MaxSafeMinutes != 30 || check.Safe {
		t.Errorf("London CanTakeShift = safe %v, legal %d, max safe %d", check.Safe, check.LegalMaxMinutes, check.MaxSafeMinutes)
	}
}
