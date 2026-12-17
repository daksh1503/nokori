package rules

import (
	"slices"
	"testing"
	"time"
)

// everyDay repeats one shift length (minutes from 09:00) on all seven weekdays.
func everyDay(minutes int) []TemplateShift {
	var out []TemplateShift
	for wd := time.Sunday; wd <= time.Saturday; wd++ {
		out = append(out, TemplateShift{Weekday: wd, StartMinute: 9 * 60, EndMinute: 9*60 + minutes})
	}
	return out
}

func TestValidateTemplate(t *testing.T) {
	type want struct {
		weekly     int
		class      Status
		vacation   Status
		violations []Rule
	}
	tests := []struct {
		name     string
		template []TemplateShift
		want     map[Mode]want
	}{
		{
			name: "empty template", template: nil,
			want: map[Mode]want{ModeSafe: {0, StatusOK, StatusOK, nil}, ModeStandard: {0, StatusOK, StatusOK, nil}},
		},
		{
			name: "exactly 28h a week", template: everyDay(240),
			want: map[Mode]want{ModeSafe: {1680, StatusCaution, StatusOK, nil}, ModeStandard: {1680, StatusCaution, StatusOK, nil}},
		},
		{
			name:     "28h 1m a week",
			template: append(everyDay(240)[:6], TemplateShift{Weekday: time.Saturday, StartMinute: 540, EndMinute: 781}),
			want: map[Mode]want{
				ModeSafe:     {1681, StatusOver, StatusOK, []Rule{RuleClassWindowCap}},
				ModeStandard: {1681, StatusOver, StatusOK, []Rule{RuleStandardClassDayCap}},
			},
		},
		{
			name:     "one 8h 1m day breaks the vacation daily cap",
			template: []TemplateShift{{Weekday: time.Wednesday, StartMinute: 540, EndMinute: 1021}},
			want: map[Mode]want{
				ModeSafe:     {481, StatusOK, StatusOver, []Rule{RuleVacationDailyCap}},
				ModeStandard: {481, StatusOK, StatusOver, []Rule{RuleVacationDailyCap}},
			},
		},
		{
			name:     "40h 1m breaks both kinds of week",
			template: append(everyDay(400)[:6], TemplateShift{Weekday: time.Saturday, StartMinute: 540, EndMinute: 541}),
			want: map[Mode]want{
				ModeSafe:     {2401, StatusOver, StatusOver, []Rule{RuleClassWindowCap, RuleVacationWindowCap}},
				ModeStandard: {2401, StatusOver, StatusOver, []Rule{RuleStandardClassDayCap, RuleStandardTotalCap}},
			},
		},
	}
	for _, tt := range tests {
		for _, mode := range bothModes {
			w := tt.want[mode]
			t.Run(tt.name+"/"+mode.String(), func(t *testing.T) {
				got, err := ValidateTemplate(tt.template, settings(mode))
				if err != nil {
					t.Fatal(err)
				}
				if got.WeeklyMinutes != w.weekly || got.ClassWeek.Status != w.class || got.VacationWeek.Status != w.vacation {
					t.Errorf("weekly %d class %s vacation %s, want %d %s %s", got.WeeklyMinutes, got.ClassWeek.Status, got.VacationWeek.Status, w.weekly, w.class, w.vacation)
				}
				if !slices.Equal(got.Violations, w.violations) {
					t.Errorf("violations = %v, want %v", got.Violations, w.violations)
				}
			})
		}
	}
}

func TestValidateTemplateOvernight(t *testing.T) {
	got, err := ValidateTemplate([]TemplateShift{
		{Weekday: time.Saturday, StartMinute: 22 * 60, EndMinute: 2 * 60},                 // Sat 22:00 → Sun 02:00
		{Weekday: time.Sunday, StartMinute: 23 * 60, EndMinute: 5 * 60, BreakMinutes: 60}, // Sun 23:00 → Mon 05:00
	}, DefaultSettings())
	if err != nil {
		t.Fatal(err)
	}
	// Sunday 23:00–05:00: 60 of 360 minutes on Sunday → floor(60×60/360)=10 of the break.
	want := [7]int{120 + 50, 250, 0, 0, 0, 0, 120}
	if got.DayMinutes != want || got.WeeklyMinutes != 540 {
		t.Errorf("days = %v (total %d), want %v", got.DayMinutes, got.WeeklyMinutes, want)
	}
	if got.ClassWeek.Binding.BufferLeftMinutes != 1680-540-90 {
		t.Errorf("buffer left = %d", got.ClassWeek.Binding.BufferLeftMinutes)
	}
}

func TestValidateTemplateErrors(t *testing.T) {
	for _, ts := range []TemplateShift{
		{Weekday: 7, StartMinute: 0, EndMinute: 60},
		{Weekday: time.Monday, StartMinute: -1, EndMinute: 60},
		{Weekday: time.Monday, StartMinute: 0, EndMinute: 1441},
		{Weekday: time.Monday, StartMinute: 540, EndMinute: 600, BreakMinutes: 60},
	} {
		if _, err := ValidateTemplate([]TemplateShift{ts}, DefaultSettings()); err == nil {
			t.Errorf("want error for %+v", ts)
		}
	}
}
