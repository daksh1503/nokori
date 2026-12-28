package rules

import "testing"

func overs(t *testing.T, shifts []Shift, vs []VacationPeriod, m Mode, from, to Date) []Stretch {
	t.Helper()
	res := mustEvaluate(t, Input{Shifts: shifts, Vacations: vs, Settings: settings(m), From: from, To: to, Today: from})
	return OverStretches(res.Windows)
}

func TestOverStretches(t *testing.T) {
	type want struct {
		from, to, worstFrom Date
		overBy              int
		rule                Rule
	}
	tests := []struct {
		name   string
		shifts []Shift
		vac    []VacationPeriod
		mode   Mode
		want   []want
	}{
		{"nothing booked", nil, nil, ModeSafe, nil},
		{"exactly at the limit", spread(mon14, repeat(7, 240)...), nil, ModeSafe, nil},
		{"one minute over", spread(mon14, 240, 240, 240, 240, 240, 240, 241), nil, ModeSafe,
			[]want{{dec(14), dec(20), dec(14), 1, RuleClassWindowCap}}},
		// Dec 14–20 is 1900, Dec 15–21 is 2000 and Dec 16–22 is 1700 (limit 1680).
		{"windows in a row are one stretch, named by the worst", spread(mon14, 100, 300, 300, 300, 300, 300, 300, 200), nil, ModeSafe,
			[]want{{dec(14), dec(22), dec(15), 320, RuleClassWindowCap}}},
		{"two stretches with a free window between", join(spread(mon14, 850, 0, 0, 0, 0, 0, 850), spread(dec(28), 1000, 700)), nil, ModeSafe,
			[]want{{dec(14), dec(20), dec(14), 20, RuleClassWindowCap}, {dec(23), jan(3), dec(23), 20, RuleClassWindowCap}}},
		{"vacation day exactly 8h", spread(dec(22), 480), winterVac, ModeSafe, nil},
		{"vacation day one minute over 8h is that day, not a week", spread(dec(22), 481), winterVac, ModeSafe,
			[]want{{dec(22), dec(22), dec(22), 1, RuleVacationDailyCap}}},
		{"standard mode: class days one minute over", spread(mon14, 280, 280, 280, 280, 280, 281, 480), winterVac, ModeStandard,
			[]want{{dec(13), dec(20), dec(13), 1, RuleStandardClassDayCap}}},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := overs(t, tt.shifts, tt.vac, tt.mode, dec(8), jan(10))
			if len(got) != len(tt.want) {
				t.Fatalf("got %+v, want %d stretches", got, len(tt.want))
			}
			for i, w := range tt.want {
				g := got[i]
				if g.From != w.from || g.To != w.to || g.WorstFrom != w.worstFrom || -g.Worst.RemainingMinutes != w.overBy || g.Worst.Rule != w.rule {
					t.Errorf("stretch %d = %s to %s, worst from %s over by %d (%s); want %+v",
						i, g.From, g.To, g.WorstFrom, -g.Worst.RemainingMinutes, g.Worst.Rule, w)
				}
			}
		})
	}
}

// Every day's figure is the one Evaluate gives when that day is today.
func TestHoursLeftByDay(t *testing.T) {
	shifts := join(spread(mon14, 120, 120, 240, 240, 240, 360, 361), spread(dec(23), 480))
	for _, mode := range bothModes {
		got, err := HoursLeftByDay(shifts, winterVac, settings(mode), dec(10), dec(31))
		if err != nil {
			t.Fatal(err)
		}
		if len(got) != 22 {
			t.Fatalf("days = %d, want 22", len(got))
		}
		for i, h := range got {
			d := dec(10).AddDays(i)
			if want := mustEvaluate(t, Input{Shifts: shifts, Vacations: winterVac, Settings: settings(mode), From: d, To: d, Today: d}).Today; h != want {
				t.Errorf("%s %s = %+v, want %+v", mode, d, h, want)
			}
		}
	}

	edges := []struct {
		name            string
		sunday          int
		remaining, keep int
		status          Status
	}{
		{"one minute outside the buffer", 149, 91, 1, StatusOK},
		{"exactly at the buffer", 150, 90, 0, StatusCaution},
		{"exactly at the limit", 240, 0, -90, StatusCaution},
		{"one minute over", 241, -1, -91, StatusOver},
	}
	for _, tt := range edges {
		t.Run(tt.name, func(t *testing.T) {
			got, err := HoursLeftByDay(spread(mon14, 240, 240, 240, 240, 240, 240, tt.sunday), nil, DefaultSettings(), dec(20), dec(20))
			if err != nil {
				t.Fatal(err)
			}
			if b := got[0].Binding; b.RemainingMinutes != tt.remaining || b.BufferLeftMinutes != tt.keep || b.Status != tt.status {
				t.Errorf("left = %+v", b)
			}
		})
	}

	if _, err := HoursLeftByDay(nil, nil, DefaultSettings(), Date{}, dec(20)); err == nil {
		t.Error("no from: want error")
	}
	if _, err := HoursLeftByDay(nil, nil, Settings{}, dec(20), dec(20)); err == nil {
		t.Error("bad settings: want error")
	}
}

func TestFirstSafe(t *testing.T) {
	rolling := spread(mon14, 120, 120, 240, 240, 240, 360, 360) // Dec 15–20: 26h
	days := func(from Date, n int, start, end string) []Shift {
		out := make([]Shift, n)
		for i := range out {
			out[i] = sh(from.AddDays(i), start, end, 0)
		}
		return out
	}
	tests := []struct {
		name       string
		existing   []Shift
		candidates []Shift
		vac        []VacationPeriod
		want       int
	}{
		{"free week", nil, days(dec(21), 7, "17:00", "22:00"), nil, 0},
		// Mon 21: 2h left, so 30 minutes keeps the whole 1h 30m buffer.
		{"exactly keeps the buffer", rolling, days(dec(21), 7, "10:00", "10:30"), nil, 0},
		// One minute more only fits once Tuesday's 2h have left the window.
		{"one minute into the buffer", rolling, days(dec(21), 7, "10:00", "10:31"), nil, 1},
		{"5h waits until enough hours have left the window", rolling, days(dec(21), 7, "17:00", "22:00"), nil, 2},
		{"an overlapping day is passed over", spread(dec(21), 60), days(dec(21), 3, "09:30", "11:00"), nil, 1},
		{"touching is not overlapping", spread(dec(21), 60), days(dec(21), 3, "10:00", "11:00"), nil, 0},
		{"over midnight into a booked morning", []Shift{sh(dec(22), "00:30", "02:00", 0)}, days(dec(21), 3, "22:00", "01:00"), nil, 1},
		{"vacation day: 6h 30m keeps the buffer under 8h", nil, days(dec(21), 2, "10:00", "16:30"), winterVac, 0},
		{"vacation day: one minute more never does", nil, days(dec(21), 2, "10:00", "16:31"), winterVac, -1},
		{"no candidates", rolling, nil, nil, -1},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got, err := FirstSafe(tt.existing, tt.candidates, DefaultSettings(), tt.vac)
			if err != nil {
				t.Fatal(err)
			}
			if got != tt.want {
				t.Errorf("first safe = %d, want %d", got, tt.want)
			}
			// It agrees with the check the student sees.
			if got >= 0 {
				c, err := CanTakeShift(tt.existing, tt.candidates[got], DefaultSettings(), tt.vac)
				if err != nil {
					t.Fatal(err)
				}
				if !c.Safe || c.ProposedMinutes > c.MaxSafeMinutes {
					t.Errorf("check disagrees: %+v", c)
				}
			}
		})
	}
	if _, err := FirstSafe(nil, []Shift{{}}, DefaultSettings(), nil); err == nil {
		t.Error("bad candidate: want error")
	}
	if _, err := FirstSafe(nil, nil, Settings{}, nil); err == nil {
		t.Error("bad settings: want error")
	}
}
