package rules

import (
	"slices"
	"testing"
	"time"
)

func TestSplitByDay(t *testing.T) {
	leap := NewDate(2028, time.February, 28)
	utcStart := time.Date(2026, time.December, 17, 15, 0, 0, 0, time.UTC) // 00:00 JST on the 18th

	tests := []struct {
		name  string
		shift Shift
		want  []DayMinutes
	}{
		{"same day", sh(dec(17), "17:00", "22:00", 0), []DayMinutes{{dec(17), 300}}},
		{"same day with break", sh(dec(17), "09:00", "18:00", 60), []DayMinutes{{dec(17), 480}}},
		{"crosses midnight", sh(dec(17), "22:00", "06:00", 0), []DayMinutes{{dec(17), 120}, {dec(18), 360}}},
		{"ends exactly at midnight", sh(dec(17), "19:00", "00:00", 0), []DayMinutes{{dec(17), 300}}},
		{"starts exactly at midnight", sh(dec(18), "00:00", "05:00", 0), []DayMinutes{{dec(18), 300}}},
		{
			// 120 of 480 minutes fall on day one, so it takes floor(60×120/480)=15 of the break.
			"break shared across midnight", sh(dec(17), "22:00", "06:00", 60),
			[]DayMinutes{{dec(17), 105}, {dec(18), 315}},
		},
		{
			// floor(45×90/150)=27 on day one; the last day takes the other 18.
			"break rounding adds up exactly", sh(dec(17), "22:30", "01:00", 45),
			[]DayMinutes{{dec(17), 63}, {dec(18), 42}},
		},
		{
			"UTC input lands on the Tokyo day (no off-by-one)",
			Shift{Start: utcStart, End: utcStart.Add(5 * time.Hour)},
			[]DayMinutes{{dec(18), 300}},
		},
		{
			"UTC input just before 00:00 JST",
			Shift{Start: utcStart.Add(-time.Hour), End: utcStart.Add(time.Hour)},
			[]DayMinutes{{dec(17), 60}, {dec(18), 60}},
		},
		{"into leap day", sh(leap, "20:00", "04:00", 0), []DayMinutes{{leap, 240}, {leap.AddDays(1), 240}}},
		{"out of leap day", sh(leap.AddDays(1), "20:00", "04:00", 0), []DayMinutes{{NewDate(2028, time.February, 29), 240}, {NewDate(2028, time.March, 1), 240}}},
		{"seconds are ignored", Shift{Start: at(dec(17), "09:00").Add(59 * time.Second), End: at(dec(17), "10:00").Add(30 * time.Second)}, []DayMinutes{{dec(17), 60}}},
		{"24 hours", sh(dec(17), "06:00", "06:00", 0), []DayMinutes{{dec(17), 1080}, {dec(18), 360}}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := SplitByDay(tt.shift, nil)
			if !slices.Equal(got, tt.want) {
				t.Errorf("SplitByDay = %v, want %v", got, tt.want)
			}
			sum := 0
			for _, p := range got {
				sum += p.Minutes
			}
			if sum != tt.shift.WorkedMinutes() {
				t.Errorf("split sums to %d, WorkedMinutes = %d", sum, tt.shift.WorkedMinutes())
			}
		})
	}
}

func TestShiftValidate(t *testing.T) {
	tests := []struct {
		name    string
		shift   Shift
		wantErr bool
	}{
		{"ok", sh(dec(17), "17:00", "22:00", 30), false},
		{"exactly 24h", sh(dec(17), "06:00", "06:00", 0), false},
		{"end before start", Shift{Start: at(dec(17), "22:00"), End: at(dec(17), "17:00")}, true},
		{"zero length", Shift{Start: at(dec(17), "22:00"), End: at(dec(17), "22:00")}, true},
		{"longer than 24h", Shift{Start: at(dec(17), "06:00"), End: at(dec(18), "06:01")}, true},
		{"negative break", sh(dec(17), "17:00", "22:00", -1), true},
		{"break as long as shift", sh(dec(17), "17:00", "22:00", 300), true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := tt.shift.Validate(); (err != nil) != tt.wantErr {
				t.Errorf("Validate() = %v, wantErr %v", err, tt.wantErr)
			}
		})
	}
}

func TestDate(t *testing.T) {
	if got := NewDate(2028, time.February, 28).AddDays(1); got != NewDate(2028, time.February, 29) {
		t.Errorf("leap day: got %s", got)
	}
	if got := NewDate(2027, time.February, 28).AddDays(1); got != NewDate(2027, time.March, 1) {
		t.Errorf("non-leap: got %s", got)
	}
	if got := jan(3).DaysSince(dec(27)); got != 7 {
		t.Errorf("DaysSince across year = %d, want 7", got)
	}
	if got := DateOf(time.Date(2026, time.December, 17, 14, 59, 0, 0, time.UTC)); got != dec(17) {
		t.Errorf("23:59 JST = %s, want 2026-12-17", got)
	}
	if got := DateOf(time.Date(2026, time.December, 17, 15, 0, 0, 0, time.UTC)); got != dec(18) {
		t.Errorf("00:00 JST = %s, want 2026-12-18", got)
	}
	d, err := ParseDate("2028-02-29")
	if err != nil || d != NewDate(2028, time.February, 29) || d.String() != "2028-02-29" {
		t.Errorf("ParseDate = %v, %v", d, err)
	}
	if _, err := ParseDate("2027-02-29"); err == nil {
		t.Error("ParseDate accepted 2027-02-29")
	}
}

func TestSettingsValidate(t *testing.T) {
	tests := []struct {
		name    string
		edit    func(*Settings)
		wantErr bool
	}{
		{"defaults", func(*Settings) {}, false},
		{"standard", func(s *Settings) { s.Mode = ModeStandard }, false},
		{"buffer at the 30 min floor", func(s *Settings) { s.SafetyBufferMinutes = 30 }, false},
		{"buffer one minute under the floor", func(s *Settings) { s.SafetyBufferMinutes = 29 }, true},
		{"buffer zero", func(s *Settings) { s.SafetyBufferMinutes = 0 }, true},
		{"buffer as large as daily cap", func(s *Settings) { s.SafetyBufferMinutes = 480 }, true},
		{"zero cap", func(s *Settings) { s.ClassWindowCapMinutes = 0 }, true},
		{"unknown mode", func(s *Settings) { s.Mode = Mode(7) }, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			s := DefaultSettings()
			tt.edit(&s)
			if err := s.Validate(); (err != nil) != tt.wantErr {
				t.Errorf("Validate() = %v, wantErr %v", err, tt.wantErr)
			}
		})
	}
}

func TestDefaultsAreSafeMode(t *testing.T) {
	if DefaultSettings().Mode != ModeSafe || (Settings{}).Mode != ModeSafe {
		t.Fatal("Safe mode must be the default and the zero value")
	}
	for _, tc := range []struct {
		in   string
		want Mode
	}{{"", ModeSafe}, {"safe", ModeSafe}, {"standard", ModeStandard}} {
		if got, err := ParseMode(tc.in); err != nil || got != tc.want || (tc.in != "" && got.String() != tc.in) {
			t.Errorf("ParseMode(%q) = %v, %v", tc.in, got, err)
		}
	}
	if _, err := ParseMode("lenient"); err == nil {
		t.Error("ParseMode accepted an unknown mode")
	}
}
