package rules

import (
	"slices"
	"testing"
	"time"
)

// windowWant is what one mode should say about one window.
type windowWant struct {
	status     Status
	binding    Rule   // "" = don't check
	violations []Rule // rules broken in this window (window caps + daily caps of its days)
	overBy     int    // OverByMinutes of the first violation, 0 = don't check
	total      *int
	class      *int
}

type windowCase struct {
	name      string
	shifts    []Shift
	vacations []VacationPeriod
	start     Date // the window under test starts here
	want      map[Mode]windowWant
	crossover *bool
}

// winterVac is the reference vacation: from Sunday 2026-12-20 to 2027-01-05.
var winterVac = []VacationPeriod{vac(dec(20), jan(5))}

func windowCases() []windowCase {
	yes, no := true, false
	same := func(w windowWant) map[Mode]windowWant { return map[Mode]windowWant{ModeSafe: w, ModeStandard: w} }

	cases := []windowCase{
		{
			name: "empty input", start: mon14,
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOK, binding: RuleClassWindowCap, total: ptr(0)},
				ModeStandard: {status: StatusOK, binding: RuleStandardClassDayCap, total: ptr(0)},
			},
		},
		{
			name: "all class: exactly 28h is not over (caution)", start: mon14, shifts: spread(mon14, repeat(7, 240)...),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusCaution, binding: RuleClassWindowCap, total: ptr(1680)},
				ModeStandard: {status: StatusCaution, binding: RuleStandardClassDayCap, total: ptr(1680)},
			},
		},
		{
			name: "all class: 28h 1m is over", start: mon14, shifts: spread(mon14, 240, 240, 240, 240, 240, 240, 241),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOver, violations: []Rule{RuleClassWindowCap}, overBy: 1},
				ModeStandard: {status: StatusOver, violations: []Rule{RuleStandardClassDayCap}, overBy: 1},
			},
		},
		{
			name: "caution exactly at the buffer edge (26h 30m)", start: mon14, shifts: spread(mon14, 240, 240, 240, 240, 240, 240, 150),
			want: same(windowWant{status: StatusCaution}),
		},
		{
			name: "ok one minute outside the buffer (26h 29m)", start: mon14, shifts: spread(mon14, 240, 240, 240, 240, 240, 240, 149),
			want: same(windowWant{status: StatusOK}),
		},
		{
			name: "all vacation: exactly 40h is not over", start: dec(21), vacations: winterVac,
			shifts: spread(dec(21), 480, 480, 480, 480, 480),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusCaution, binding: RuleVacationWindowCap, total: ptr(2400)},
				ModeStandard: {status: StatusCaution, binding: RuleStandardTotalCap, total: ptr(2400)},
			},
			crossover: &no,
		},
		{
			name: "all vacation: 40h 1m is over", start: dec(21), vacations: winterVac,
			shifts: spread(dec(21), 480, 480, 480, 480, 480, 1),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOver, violations: []Rule{RuleVacationWindowCap}, overBy: 1},
				ModeStandard: {status: StatusOver, violations: []Rule{RuleStandardTotalCap}, overBy: 1},
			},
		},
		{
			name: "vacation day: exactly 8h is not over", start: dec(21), vacations: winterVac, shifts: spread(dec(22), 480),
			want: same(windowWant{status: StatusCaution, binding: RuleVacationDailyCap}),
		},
		{
			name: "vacation day: 8h 1m is over", start: dec(21), vacations: winterVac, shifts: spread(dec(22), 481),
			want: same(windowWant{status: StatusOver, binding: RuleVacationDailyCap, violations: []Rule{RuleVacationDailyCap}, overBy: 1}),
		},
		{
			name: "class day: 9h has no daily cap", start: mon14, shifts: spread(mon14, 540),
			want: same(windowWant{status: StatusOK, total: ptr(540)}),
		},

		// The 17th–23rd reference table (vacation starts on the 20th).
		{
			name: "reference row 1: 20h + 8h = 28h", start: dec(17), vacations: winterVac,
			shifts: join(spread(dec(17), 420, 420, 360), spread(dec(20), 120, 120, 120, 120)),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusCaution, binding: RuleClassWindowCap, total: ptr(1680), class: ptr(1200)},
				ModeStandard: {status: StatusOK, total: ptr(1680), class: ptr(1200)},
			},
			crossover: &yes,
		},
		{
			name: "reference row 2: 20h + 15h = 35h", start: dec(17), vacations: winterVac,
			shifts: join(spread(dec(17), 420, 420, 360), spread(dec(20), 240, 240, 240, 180)),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOver, violations: []Rule{RuleClassWindowCap}, overBy: 7 * 60},
				ModeStandard: {status: StatusOK},
			},
		},
		{
			name: "reference row 3: 30h on 17th–19th", start: dec(17), vacations: winterVac,
			shifts: spread(dec(17), 600, 600, 600),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOver, violations: []Rule{RuleClassWindowCap}},
				ModeStandard: {status: StatusOver, violations: []Rule{RuleStandardClassDayCap}},
			},
		},
		{
			name: "reference row 4: 20h + 24h = 44h", start: dec(17), vacations: winterVac,
			shifts: join(spread(dec(17), 420, 420, 360), spread(dec(20), 360, 360, 360, 360)),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOver, violations: []Rule{RuleClassWindowCap}, overBy: 16 * 60},
				ModeStandard: {status: StatusOver, violations: []Rule{RuleStandardTotalCap}, overBy: 4 * 60},
			},
		},

		{
			name: "rolling reference: Mon 2h … Sun 6h = 28h", start: mon14, shifts: spread(mon14, 120, 120, 240, 240, 240, 360, 360),
			want: same(windowWant{status: StatusCaution, total: ptr(1680)}),
		},
		{
			name: "8h a day for 4 class days in a row (32h)", start: mon14, shifts: spread(mon14, 480, 480, 480, 480),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOver, violations: []Rule{RuleClassWindowCap}, overBy: 240},
				ModeStandard: {status: StatusOver, violations: []Rule{RuleStandardClassDayCap}, overBy: 240},
			},
		},
		{
			name: "shift crossing midnight from a class day into the first vacation day", start: dec(17), vacations: winterVac,
			shifts: []Shift{sh(dec(19), "22:00", "06:00", 0)},
			want:   same(windowWant{status: StatusOK, total: ptr(480), class: ptr(120)}),
		},
		{
			name: "two jobs on the same day push the week over", start: mon14,
			shifts: join(spread(mon14, repeat(6, 240)...), []Shift{sh(dec(20), "08:00", "10:00", 0), sh(dec(20), "17:00", "19:01", 0)}),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOver, violations: []Rule{RuleClassWindowCap}, overBy: 1, total: ptr(1681)},
				ModeStandard: {status: StatusOver, violations: []Rule{RuleStandardClassDayCap}, overBy: 1},
			},
		},
		{
			name: "window overlapping the end of a vacation", start: jan(3), vacations: winterVac,
			shifts: spread(jan(3), 480, 480, 480, 300),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOver, violations: []Rule{RuleClassWindowCap}, overBy: 60},
				ModeStandard: {status: StatusCaution, binding: RuleVacationDailyCap, class: ptr(300)},
			},
			crossover: &yes,
		},
		{
			name: "window overlapping the start of a vacation (one vacation day)", start: mon14, vacations: winterVac,
			shifts: spread(mon14, 240, 240, 240, 240, 240, 240, 241),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOver, violations: []Rule{RuleClassWindowCap}},
				ModeStandard: {status: StatusOK, class: ptr(1440)},
			},
			crossover: &yes,
		},
		{
			name: "two vacation periods close together (class days between)", start: dec(21),
			vacations: []VacationPeriod{vac(dec(20), dec(24)), vac(dec(27), jan(5))},
			shifts:    spread(dec(21), 420, 420, 420, 420, 0, 0, 420),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOver, violations: []Rule{RuleClassWindowCap}, overBy: 420},
				ModeStandard: {status: StatusCaution, binding: RuleVacationDailyCap, class: ptr(0)},
			},
			crossover: &yes,
		},
		{
			name: "adjacent vacation periods make a full vacation week", start: dec(20),
			vacations: []VacationPeriod{vac(dec(20), dec(23)), vac(dec(24), dec(31))},
			shifts:    spread(dec(20), 480, 480, 480, 480, 480),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusCaution, binding: RuleVacationWindowCap},
				ModeStandard: {status: StatusCaution, binding: RuleStandardTotalCap},
			},
			crossover: &no,
		},
		{
			name: "unpaid break keeps a vacation day at exactly 8h", start: dec(21), vacations: winterVac,
			shifts: []Shift{sh(dec(22), "09:00", "18:00", 60)},
			want:   same(windowWant{status: StatusCaution, binding: RuleVacationDailyCap, total: ptr(480)}),
		},
		{
			name: "unpaid break one minute short: 8h 1m", start: dec(21), vacations: winterVac,
			shifts: []Shift{sh(dec(22), "09:00", "18:00", 59)},
			want:   same(windowWant{status: StatusOver, violations: []Rule{RuleVacationDailyCap}, overBy: 1}),
		},
		{
			name: "leap day window at exactly 28h", start: NewDate(2028, time.February, 26),
			shifts: spread(NewDate(2028, time.February, 26), repeat(7, 240)...),
			want:   same(windowWant{status: StatusCaution, total: ptr(1680)}),
		},
		{
			name: "leap day window at 28h 1m (extra minute on Feb 29)", start: NewDate(2028, time.February, 26),
			shifts: spread(NewDate(2028, time.February, 26), 240, 240, 240, 241, 240, 240, 240),
			want: map[Mode]windowWant{
				ModeSafe:     {status: StatusOver, violations: []Rule{RuleClassWindowCap}, overBy: 1},
				ModeStandard: {status: StatusOver, violations: []Rule{RuleStandardClassDayCap}, overBy: 1},
			},
		},
		{
			name: "UTC input: 00:00–05:00 JST counts on the Tokyo day", start: dec(18),
			vacations: []VacationPeriod{vac(dec(18), dec(31))},
			shifts: []Shift{{
				Start: time.Date(2026, time.December, 17, 15, 0, 0, 0, time.UTC),
				End:   time.Date(2026, time.December, 17, 20, 0, 0, 0, time.UTC),
			}},
			want:      same(windowWant{status: StatusOK, binding: RuleVacationDailyCap, total: ptr(300), class: ptr(0)}),
			crossover: &no,
		},
		{
			name: "shift ending exactly 00:00 JST stays on the previous day", start: dec(18),
			shifts: []Shift{sh(dec(17), "19:00", "00:00", 0)},
			want:   same(windowWant{status: StatusOK, total: ptr(0)}),
		},
	}

	// Windows starting on every weekday: a weekly pattern that sums to 28h
	// gives every window, whatever its first day, exactly 28h.
	pattern := spread(mon14, slices.Repeat([]int{120, 120, 240, 240, 240, 360, 360}, 3)...)
	for i := range 7 {
		start := mon14.AddDays(7 + i)
		cases = append(cases, windowCase{
			name: "window starting on " + start.Weekday().String(), start: start, shifts: pattern,
			want: same(windowWant{status: StatusCaution, total: ptr(1680)}),
		})
	}
	return cases
}

func TestWindows(t *testing.T) {
	cases := windowCases()
	if len(cases) < 35 {
		t.Fatalf("spec requires at least 35 table cases, have %d", len(cases))
	}
	for _, tc := range cases {
		for _, mode := range bothModes {
			want, ok := tc.want[mode]
			if !ok {
				continue
			}
			t.Run(tc.name+"/"+mode.String(), func(t *testing.T) {
				res := mustEvaluate(t, Input{
					Shifts: tc.shifts, Vacations: tc.vacations, Settings: settings(mode),
					From: tc.start, To: tc.start, Today: tc.start,
				})
				w := res.Windows[len(res.Windows)-1]
				if w.Start != tc.start || w.End != tc.start.AddDays(6) || len(w.Days) != 7 {
					t.Fatalf("window = %s..%s (%d days), want start %s", w.Start, w.End, len(w.Days), tc.start)
				}
				if w.Status != want.status {
					t.Errorf("status = %s, want %s (binding %+v)", w.Status, want.status, w.Binding)
				}
				if want.binding != "" && w.Binding.Rule != want.binding {
					t.Errorf("binding = %s, want %s", w.Binding.Rule, want.binding)
				}
				if want.total != nil && w.TotalMinutes != *want.total {
					t.Errorf("total = %d, want %d", w.TotalMinutes, *want.total)
				}
				if want.class != nil && w.ClassMinutes != *want.class {
					t.Errorf("class minutes = %d, want %d", w.ClassMinutes, *want.class)
				}
				if tc.crossover != nil && w.IsCrossover != *tc.crossover {
					t.Errorf("isCrossover = %v, want %v", w.IsCrossover, *tc.crossover)
				}

				var got []Violation
				for _, v := range res.Violations {
					if v.WindowStart == w.Start || (!v.Date.IsZero() && !v.Date.Before(w.Start) && !v.Date.After(w.End)) {
						got = append(got, v)
					}
				}
				var rules []Rule
				for _, v := range got {
					rules = append(rules, v.Rule)
				}
				if !slices.Equal(rules, want.violations) {
					t.Errorf("violations = %v, want %v", rules, want.violations)
				}
				if want.overBy != 0 && len(got) > 0 && got[0].OverByMinutes != want.overBy {
					t.Errorf("over by = %d, want %d", got[0].OverByMinutes, want.overBy)
				}
			})
		}
	}
}

func TestHoursLeft(t *testing.T) {
	rolling := spread(mon14, 120, 120, 240, 240, 240, 360, 360)

	t.Run("next Monday after the rolling example: 2h left, 28h limit", func(t *testing.T) {
		for _, mode := range bothModes {
			res := mustEvaluate(t, Input{Shifts: rolling, Settings: settings(mode), From: dec(21), To: dec(21), Today: dec(21)})
			b := res.Today.Binding
			if b.RemainingMinutes != 120 || res.Today.WindowStart != dec(15) || res.Today.WindowEnd != dec(21) {
				t.Errorf("%s: today = %+v, want 120 left in Dec 15–21", mode, res.Today)
			}
			if mode == ModeSafe && b.Rule != RuleClassWindowCap {
				t.Errorf("binding = %s", b.Rule)
			}
		}
	})

	t.Run("vacation day: 1h left today, 8h daily limit", func(t *testing.T) {
		res := mustEvaluate(t, Input{Shifts: spread(dec(22), 420), Vacations: winterVac, Settings: DefaultSettings(), From: dec(22), To: dec(22), Today: dec(22)})
		if res.Today.Binding.Rule != RuleVacationDailyCap || res.Today.Binding.RemainingMinutes != 60 || res.Today.Binding.Date != dec(22) {
			t.Errorf("today = %+v", res.Today)
		}
	})

	t.Run("a full vacation day tomorrow does not limit today", func(t *testing.T) {
		res := mustEvaluate(t, Input{Shifts: spread(dec(23), 480), Vacations: winterVac, Settings: DefaultSettings(), From: dec(22), To: dec(22), Today: dec(22)})
		// Today's own daily cap (480 left) binds, not tomorrow's (0 left).
		if b := res.Today.Binding; b.Rule != RuleVacationDailyCap || b.Date != dec(22) || b.RemainingMinutes != 480 {
			t.Errorf("today = %+v", res.Today)
		}
	})

	t.Run("standard mode: full class-day cap does not limit a vacation day", func(t *testing.T) {
		res := mustEvaluate(t, Input{Shifts: spread(mon14, repeat(6, 280)...), Vacations: winterVac, Settings: settings(ModeStandard), From: dec(20), To: dec(20), Today: dec(20)})
		if res.Today.Binding.Rule != RuleVacationDailyCap || res.Today.Binding.RemainingMinutes != 480 {
			t.Errorf("today = %+v", res.Today)
		}
	})

	t.Run("upcoming finds the tightest day in the next 14 days", func(t *testing.T) {
		res := mustEvaluate(t, Input{Shifts: spread(dec(24), repeat(7, 230)...), Settings: DefaultSettings(), From: mon14, To: mon14, Today: mon14})
		if res.Today.Binding.RemainingMinutes != 1680 {
			t.Errorf("today = %+v", res.Today)
		}
		if res.Upcoming.Binding.RemainingMinutes != 70 || res.Upcoming.Date != dec(24) {
			t.Errorf("upcoming = %+v, want 70 left from Dec 24", res.Upcoming)
		}
	})
}

func TestEvaluateRangeAndBusiest(t *testing.T) {
	shifts := join(spread(mon14, repeat(7, 240)...), spread(dec(23), 481))
	res := mustEvaluate(t, Input{Shifts: shifts, Vacations: winterVac, Settings: DefaultSettings(), From: dec(14), To: dec(27), Today: dec(14)})

	if len(res.Days) != 14 || res.Days[0].Date != dec(14) || res.Days[13].Date != dec(27) {
		t.Fatalf("days = %d", len(res.Days))
	}
	if res.Days[6].Kind != DayVacation || res.Days[5].Kind != DayClass {
		t.Errorf("day kinds: Dec 19 %s, Dec 20 %s", res.Days[5].Kind, res.Days[6].Kind)
	}
	if len(res.Windows) != 20 || res.Windows[0].Start != dec(8) || res.Windows[19].Start != dec(27) {
		t.Errorf("windows = %d from %s", len(res.Windows), res.Windows[0].Start)
	}
	// Dec 14–20 holds 1680; Dec 17–23 only 4×240 + 481 = 1441.
	if res.Busiest.Start != dec(14) || res.Busiest.TotalMinutes != 1680 {
		t.Errorf("busiest = %s total %d", res.Busiest.Start, res.Busiest.TotalMinutes)
	}
	daily := 0
	for _, v := range res.Violations {
		if v.Rule == RuleVacationDailyCap {
			daily++
		}
	}
	if daily != 1 {
		t.Errorf("daily violation reported %d times, want once", daily)
	}
}

func TestEvaluateErrors(t *testing.T) {
	bad := DefaultSettings()
	bad.SafetyBufferMinutes = 10
	tests := []struct {
		name string
		in   Input
	}{
		{"bad settings", Input{Settings: bad, From: mon14, To: mon14, Today: mon14}},
		{"bad shift", Input{Shifts: []Shift{{Start: at(mon14, "10:00"), End: at(mon14, "09:00")}}, Settings: DefaultSettings(), From: mon14, To: mon14, Today: mon14}},
		{"bad vacation", Input{Vacations: []VacationPeriod{vac(dec(20), dec(19))}, Settings: DefaultSettings(), From: mon14, To: mon14, Today: mon14}},
		{"range backwards", Input{Settings: DefaultSettings(), From: dec(20), To: mon14, Today: mon14}},
		{"no today", Input{Settings: DefaultSettings(), From: mon14, To: mon14}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if _, err := Evaluate(tt.in); err == nil {
				t.Error("want error")
			}
		})
	}
}
