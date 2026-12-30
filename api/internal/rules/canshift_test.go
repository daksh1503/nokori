package rules

import (
	"testing"
)

type checkWant struct {
	safe      bool
	maxSafe   int
	legalMax  int
	issue     Rule   // a rule that must appear in Issues ("" = Issues must be empty)
	status    Status // status of that issue
	overBy    int
	preExists bool
}

func TestCanTakeShift(t *testing.T) {
	rolling := spread(mon14, 120, 120, 240, 240, 240, 360, 360) // Dec 14–20 = 28h
	nextMon := dec(21)

	tests := []struct {
		name      string
		existing  []Shift
		vacations []VacationPeriod
		proposed  Shift
		want      map[Mode]checkWant
	}{
		{
			// Tue–Sun already hold 26h, so next Monday allows 2h legally and 30m
			// while keeping the 1h 30m buffer.
			name: "rolling example: 4h next Monday is over", existing: rolling, proposed: work(nextMon, 240),
			want: map[Mode]checkWant{
				ModeSafe:     {safe: false, maxSafe: 30, legalMax: 120, issue: RuleClassWindowCap, status: StatusOver, overBy: 120},
				ModeStandard: {safe: false, maxSafe: 30, legalMax: 120, issue: RuleStandardClassDayCap, status: StatusOver, overBy: 120},
			},
		},
		{
			name: "rolling example: 2h next Monday is legal but inside the buffer", existing: rolling, proposed: work(nextMon, 120),
			want: map[Mode]checkWant{
				ModeSafe:     {safe: true, maxSafe: 30, legalMax: 120, issue: RuleClassWindowCap, status: StatusCaution},
				ModeStandard: {safe: true, maxSafe: 30, legalMax: 120, issue: RuleStandardClassDayCap, status: StatusCaution},
			},
		},
		{
			name: "rolling example: 30m lands exactly on the buffer edge", existing: rolling, proposed: work(nextMon, 30),
			want: map[Mode]checkWant{
				ModeSafe:     {safe: true, maxSafe: 30, legalMax: 120, issue: RuleClassWindowCap, status: StatusCaution},
				ModeStandard: {safe: true, maxSafe: 30, legalMax: 120, issue: RuleStandardClassDayCap, status: StatusCaution},
			},
		},
		{
			name: "rolling example: 29m keeps more than the buffer", existing: rolling, proposed: work(nextMon, 29),
			want: map[Mode]checkWant{
				ModeSafe:     {safe: true, maxSafe: 30, legalMax: 120},
				ModeStandard: {safe: true, maxSafe: 30, legalMax: 120},
			},
		},
		{
			name: "empty vacation week: limits come from the 8h daily cap", vacations: winterVac, proposed: work(dec(22), 240),
			want: map[Mode]checkWant{
				ModeSafe:     {safe: true, maxSafe: 390, legalMax: 480},
				ModeStandard: {safe: true, maxSafe: 390, legalMax: 480},
			},
		},
		{
			name: "week already over: shift makes it worse, max is zero", proposed: work(dec(19), 60),
			existing: spread(mon14, 240, 240, 240, 240, 240, 240, 270),
			want: map[Mode]checkWant{
				ModeSafe:     {safe: false, maxSafe: 0, legalMax: 0, issue: RuleClassWindowCap, status: StatusOver, overBy: 90, preExists: true},
				ModeStandard: {safe: false, maxSafe: 0, legalMax: 0, issue: RuleStandardClassDayCap, status: StatusOver, overBy: 90, preExists: true},
			},
		},
		{
			// 20h already on Dec 17–19; the shift puts 2h on the 19th (class)
			// and 6h on the 20th (first vacation day).
			name: "midnight shift from a class day into the first vacation day", vacations: winterVac,
			existing: spread(dec(17), 420, 420, 360), proposed: sh(dec(19), "22:00", "06:00", 0),
			want: map[Mode]checkWant{
				// Safe: 28h cap on the whole crossover week → 480 legal, 390 inside buffer.
				ModeSafe: {safe: true, maxSafe: 390, legalMax: 480, issue: RuleClassWindowCap, status: StatusCaution},
				// Standard: class minutes stop at 2h (midnight), then the 8h daily
				// cap on the 20th binds: 120 + 480 legal, 120 + 390 inside buffer.
				ModeStandard: {safe: true, maxSafe: 510, legalMax: 600},
			},
		},
		{
			name: "class-day cap full: vacation day allowed only in standard mode", vacations: winterVac,
			existing: spread(mon14, repeat(6, 280)...), proposed: work(dec(20), 240),
			want: map[Mode]checkWant{
				ModeSafe:     {safe: false, maxSafe: 0, legalMax: 0, issue: RuleClassWindowCap, status: StatusOver, overBy: 240},
				ModeStandard: {safe: true, maxSafe: 390, legalMax: 480},
			},
		},
		{
			name: "vacation daily cap: 8h 1m shift with a break", vacations: winterVac, proposed: sh(dec(22), "09:00", "18:00", 59),
			want: map[Mode]checkWant{
				ModeSafe:     {safe: false, maxSafe: 390, legalMax: 480, issue: RuleVacationDailyCap, status: StatusOver, overBy: 1},
				ModeStandard: {safe: false, maxSafe: 390, legalMax: 480, issue: RuleVacationDailyCap, status: StatusOver, overBy: 1},
			},
		},
	}

	for _, tt := range tests {
		for _, mode := range bothModes {
			want := tt.want[mode]
			t.Run(tt.name+"/"+mode.String(), func(t *testing.T) {
				got, err := CanTakeShift(tt.existing, tt.proposed, settings(mode), tt.vacations)
				if err != nil {
					t.Fatalf("CanTakeShift: %v", err)
				}
				if got.Safe != want.safe || got.MaxSafeMinutes != want.maxSafe || got.LegalMaxMinutes != want.legalMax {
					t.Errorf("safe=%v maxSafe=%d legalMax=%d, want %v %d %d (issues %+v)",
						got.Safe, got.MaxSafeMinutes, got.LegalMaxMinutes, want.safe, want.maxSafe, want.legalMax, got.Issues)
				}
				if got.ProposedMinutes != tt.proposed.WorkedMinutes() {
					t.Errorf("proposed = %d", got.ProposedMinutes)
				}
				if want.issue == "" {
					if len(got.Issues) != 0 {
						t.Errorf("issues = %+v, want none", got.Issues)
					}
					return
				}
				var found *Issue
				for i := range got.Issues {
					if got.Issues[i].Rule == want.issue && got.Issues[i].Status == want.status {
						found = &got.Issues[i]
						break
					}
				}
				if found == nil {
					t.Fatalf("no %s %s issue in %+v", want.status, want.issue, got.Issues)
				}
				if want.overBy != 0 && found.OverByMinutes != want.overBy {
					t.Errorf("over by = %d, want %d", found.OverByMinutes, want.overBy)
				}
				if found.PreExisting != want.preExists {
					t.Errorf("preExisting = %v, want %v", found.PreExisting, want.preExists)
				}
			})
		}
	}
}

func TestCanTakeShiftWhatIf(t *testing.T) {
	got, err := CanTakeShift(spread(dec(15), repeat(5, 240)...), work(dec(20), 180), DefaultSettings(), nil)
	if err != nil {
		t.Fatal(err)
	}
	if got.BusiestBefore.TotalMinutes != 1200 || got.BusiestAfter.TotalMinutes != 1380 || got.BusiestAfter.Start != dec(14) {
		t.Errorf("before %d, after %d from %s", got.BusiestBefore.TotalMinutes, got.BusiestAfter.TotalMinutes, got.BusiestAfter.Start)
	}
}

// The week before a vacation has the lower limit, though a later window of only
// vacation days holds more hours.
func TestCanTakeShiftTightest(t *testing.T) {
	existing := []Shift{
		work(dec(29), 480), work(jan(2), 450), work(jan(3), 360),
		work(jan(5), 120), work(jan(6), 360), work(jan(7), 360),
	}
	vacation := []VacationPeriod{vac(dec(31), jan(31))}
	tests := []struct {
		name      string
		mode      Mode
		minutes   int
		rule      Rule
		start     Date
		remaining int
		status    Status
	}{
		{"exactly the buffer left", ModeSafe, 300, RuleClassWindowCap, dec(29), 90, StatusCaution},
		{"one minute into the buffer", ModeSafe, 301, RuleClassWindowCap, dec(29), 89, StatusCaution},
		{"exactly at the limit", ModeSafe, 390, RuleClassWindowCap, dec(29), 0, StatusCaution},
		{"one minute over", ModeSafe, 391, RuleClassWindowCap, dec(29), -1, StatusOver},
		{"Standard: the day itself is nearer than 40h", ModeStandard, 300, RuleVacationDailyCap, dec(29), 180, StatusOK},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := CanTakeShift(existing, work(jan(4), tt.minutes), settings(tt.mode), vacation)
			if err != nil {
				t.Fatal(err)
			}
			m := got.Tightest.Meter
			if m.Rule != tt.rule || m.RemainingMinutes != tt.remaining || m.Status != tt.status {
				t.Errorf("meter = %s, %d left, %s; want %s, %d left, %s", m.Rule, m.RemainingMinutes, m.Status, tt.rule, tt.remaining, tt.status)
			}
			if tt.rule == RuleVacationDailyCap {
				if m.Date != jan(4) {
					t.Errorf("day = %s, want %s", m.Date, jan(4))
				}
			} else if got.Tightest.WindowStart != tt.start || got.Tightest.WindowEnd != tt.start.AddDays(6) {
				t.Errorf("window = %s to %s, want from %s", got.Tightest.WindowStart, got.Tightest.WindowEnd, tt.start)
			}
			if got.BusiestAfter.Start == dec(29) {
				t.Error("this case needs a busier window with a higher limit")
			}
		})
	}
}

func TestCanTakeShiftBufferEdgeMatchesStatus(t *testing.T) {
	// MaxSafeMinutes leaves exactly the buffer; one more minute goes into it.
	rolling := spread(mon14, 120, 120, 240, 240, 240, 360, 360)
	for _, buffer := range []int{30, 60, 90} {
		s := DefaultSettings()
		s.SafetyBufferMinutes = buffer
		got, err := CanTakeShift(rolling, work(dec(21), 60), s, nil)
		if err != nil {
			t.Fatal(err)
		}
		if want := 120 - buffer; got.MaxSafeMinutes != want {
			t.Errorf("buffer %d: maxSafe = %d, want %d", buffer, got.MaxSafeMinutes, want)
		}
	}
}

func TestCanTakeShiftErrors(t *testing.T) {
	if _, err := CanTakeShift(nil, Shift{Start: at(mon14, "10:00"), End: at(mon14, "09:00")}, DefaultSettings(), nil); err == nil {
		t.Error("want error for a backwards proposed shift")
	}
	bad := DefaultSettings()
	bad.SafetyBufferMinutes = 29
	if _, err := CanTakeShift(nil, work(mon14, 60), bad, nil); err == nil {
		t.Error("want error for a buffer under the floor")
	}
}
