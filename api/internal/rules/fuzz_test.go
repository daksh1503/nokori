package rules

import (
	"math/rand"
	"testing"
	"time"
)

// FuzzAddShiftNeverDecreases checks the property the binary search in
// CanTakeShift depends on: adding a shift never lowers any window total, any
// class-day total or any meter, and adds exactly its worked minutes to the days.
func FuzzAddShiftNeverDecreases(f *testing.F) {
	f.Add(int64(1), false, uint32(0), uint16(300), uint16(0))
	f.Add(int64(2), true, uint32(22*60), uint16(480), uint16(60)) // crosses midnight
	f.Add(int64(3), false, uint32(9*24*60+23*60+59), uint16(1440), uint16(45))

	f.Fuzz(func(t *testing.T, seed int64, standard bool, startMinute uint32, gross, breakMinutes uint16) {
		base := dec(1).Midnight(Tokyo())
		rng := rand.New(rand.NewSource(seed))

		var existing []Shift
		for range rng.Intn(25) {
			s := base.Add(time.Duration(rng.Intn(40*24*60)) * time.Minute)
			g := 1 + rng.Intn(maxShiftMinutes)
			existing = append(existing, Shift{Start: s, End: s.Add(time.Duration(g) * time.Minute), BreakMinutes: rng.Intn(g)})
		}
		var vacations []VacationPeriod
		for range rng.Intn(3) {
			start := dec(1).AddDays(rng.Intn(40))
			vacations = append(vacations, vac(start, start.AddDays(rng.Intn(15))))
		}

		ps := base.Add(time.Duration(startMinute%(40*24*60)) * time.Minute)
		proposed := Shift{Start: ps, End: ps.Add(time.Duration(gross) * time.Minute), BreakMinutes: int(breakMinutes)}
		if proposed.Validate() != nil {
			t.Skip()
		}

		s := DefaultSettings()
		if standard {
			s.Mode = ModeStandard
		}
		in := Input{Shifts: existing, Vacations: vacations, Settings: s, From: dec(1), To: dec(1).AddDays(45), Today: dec(10)}
		before := mustEvaluate(t, in)
		in.Shifts = append(append([]Shift(nil), existing...), proposed)
		after := mustEvaluate(t, in)

		for i, wb := range before.Windows {
			wa := after.Windows[i]
			if wa.TotalMinutes < wb.TotalMinutes || wa.ClassMinutes < wb.ClassMinutes {
				t.Fatalf("window %s: total %d→%d, class %d→%d", wb.Start, wb.TotalMinutes, wa.TotalMinutes, wb.ClassMinutes, wa.ClassMinutes)
			}
			for j := range wb.Caps {
				if wa.Caps[j].UsedMinutes < wb.Caps[j].UsedMinutes {
					t.Fatalf("window %s meter %s: %d→%d", wb.Start, wb.Caps[j].Rule, wb.Caps[j].UsedMinutes, wa.Caps[j].UsedMinutes)
				}
			}
		}

		added := 0
		for i := range before.Days {
			added += after.Days[i].Minutes - before.Days[i].Minutes
		}
		if first := DateOf(proposed.Start); !first.Before(dec(1)) && !DateOf(proposed.End).After(dec(1).AddDays(45)) && added != proposed.WorkedMinutes() {
			t.Fatalf("days grew by %d, shift worked %d", added, proposed.WorkedMinutes())
		}
	})
}
