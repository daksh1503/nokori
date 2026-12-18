package demo

import (
	"testing"
	"time"

	"github.com/daksh1503/nokori/api/internal/rules"
)

// TestPlanStatuses checks the demo story with the rules engine itself: today's
// window is at caution and a later window is over.
func TestPlanStatuses(t *testing.T) {
	// Run it for several "todays", including ones near midnight and a leap day.
	for _, now := range []time.Time{
		time.Date(2026, 12, 18, 9, 0, 0, 0, rules.Tokyo()),
		time.Date(2026, 12, 18, 23, 59, 0, 0, rules.Tokyo()),
		time.Date(2028, 2, 29, 0, 0, 0, 0, rules.Tokyo()),
	} {
		today := rules.DateOf(now)
		plan := DefaultPlan()
		var shifts []rules.Shift
		for _, s := range plan.Shifts {
			start, end, err := ShiftTimes(today, s)
			if err != nil {
				t.Fatal(err)
			}
			shifts = append(shifts, rules.Shift{Start: start, End: end, BreakMinutes: int(s.BreakMinutes)})
		}
		vac := rules.VacationPeriod{Start: today.AddDays(plan.Vacation.StartOffset), End: today.AddDays(plan.Vacation.EndOffset)}
		res, err := rules.Evaluate(rules.Input{
			Shifts: shifts, Vacations: []rules.VacationPeriod{vac}, Settings: rules.DefaultSettings(),
			From: today.AddDays(-7), To: today.AddDays(13), Today: today,
		})
		if err != nil {
			t.Fatal(err)
		}
		if res.Today.Binding.Status != rules.StatusCaution {
			t.Errorf("%s: today = %+v, want caution", today, res.Today.Binding)
		}
		futureOver := false
		for _, w := range res.Windows {
			if w.Start.After(today) && w.Status == rules.StatusOver {
				futureOver = true
			}
			if !w.Start.After(today) && w.Status == rules.StatusOver {
				t.Errorf("%s: window from %s is already over; the demo should only project one", today, w.Start)
			}
		}
		if !futureOver {
			t.Errorf("%s: no future window is over", today)
		}
	}
}
