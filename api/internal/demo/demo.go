// Package demo seeds the data for "Try the demo" (SPEC §12.4): two jobs with
// branches, three weeks of shifts around today with one window at caution and
// one projected over the limit, and one vacation period. Payslips, check-ins
// and shift offers are added by the milestones that create those tables.
package demo

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/daksh1503/nokori/api/internal/rules"
	"github.com/daksh1503/nokori/api/internal/store"
)

// DisplayName is the demo user's name.
const DisplayName = "Demo student"

// Job is a demo job and its branches.
type Job struct {
	Name          string
	Color         string
	HourlyWageYen int32
	TransportYen  int32
	PayCloseDay   *int16
	Branches      []string
}

// Shift is a demo shift, placed relative to today (Asia/Tokyo).
type Shift struct {
	DayOffset    int    // days from today
	Job          int    // index into Plan.Jobs
	Branch       int    // index into that job's Branches
	Start, End   string // HH:MM; an end at or before the start is the next day
	BreakMinutes int32
}

// Plan is the full demo data set.
type Plan struct {
	Jobs     []Job
	Shifts   []Shift
	Vacation struct {
		Label                  string
		StartOffset, EndOffset int
	}
}

// DefaultPlan returns the demo data. Seen from today with the default (Safe)
// settings, the window around today is at caution (about 27h) and the window
// starting a week from today is over (about 29h); TestPlanStatuses checks this
// with the rules engine.
func DefaultPlan() Plan {
	close25 := int16(25)
	p := Plan{
		Jobs: []Job{
			{Name: "Konbini", Color: "#0F766E", HourlyWageYen: 1150, PayCloseDay: &close25, Branches: []string{"Shibuya store", "Shinjuku store"}},
			{Name: "Ramen shop", Color: "#C2410C", HourlyWageYen: 1200, TransportYen: 300, Branches: []string{"Ikebukuro"}},
		},
		Shifts: []Shift{
			{DayOffset: -7, Job: 0, Branch: 0, Start: "09:00", End: "13:00"},
			{DayOffset: -5, Job: 1, Branch: 0, Start: "17:00", End: "22:00"},
			{DayOffset: -3, Job: 0, Branch: 1, Start: "13:00", End: "17:00"},
			{DayOffset: -2, Job: 1, Branch: 0, Start: "17:00", End: "23:30", BreakMinutes: 30},
			{DayOffset: 0, Job: 0, Branch: 0, Start: "17:00", End: "22:00"},
			{DayOffset: 2, Job: 1, Branch: 0, Start: "18:00", End: "22:00"},
			// Two jobs on one day.
			{DayOffset: 3, Job: 0, Branch: 1, Start: "09:00", End: "13:00"},
			{DayOffset: 3, Job: 1, Branch: 0, Start: "18:00", End: "22:00"},
			// Crosses midnight.
			{DayOffset: 5, Job: 1, Branch: 0, Start: "20:00", End: "01:30", BreakMinutes: 30},
			{DayOffset: 7, Job: 0, Branch: 0, Start: "09:00", End: "15:30", BreakMinutes: 30},
			{DayOffset: 8, Job: 1, Branch: 0, Start: "17:00", End: "22:00"},
			{DayOffset: 10, Job: 0, Branch: 1, Start: "09:00", End: "15:00"},
			{DayOffset: 11, Job: 1, Branch: 0, Start: "17:00", End: "22:00"},
			{DayOffset: 13, Job: 0, Branch: 0, Start: "09:00", End: "16:30", BreakMinutes: 30},
		},
	}
	p.Vacation.Label = "Spring break"
	p.Vacation.StartOffset, p.Vacation.EndOffset = 21, 50
	return p
}

// ShiftTimes returns the start and end instants of s for the given today.
func ShiftTimes(today rules.Date, s Shift) (start, end time.Time, err error) {
	day := today.AddDays(s.DayOffset)
	start, err = clock(day, s.Start)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	end, err = clock(day, s.End)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	if !end.After(start) {
		end = end.Add(24 * time.Hour)
	}
	return start, end, nil
}

func clock(day rules.Date, hhmm string) (time.Time, error) {
	t, err := time.Parse("15:04", hhmm)
	if err != nil {
		return time.Time{}, fmt.Errorf("parse demo time %q: %w", hhmm, err)
	}
	return day.Midnight(rules.Tokyo()).Add(time.Duration(t.Hour())*time.Hour + time.Duration(t.Minute())*time.Minute), nil
}

// Seed inserts plan for userID, relative to now. Call it inside the
// transaction that creates the demo user.
func Seed(ctx context.Context, q *store.Queries, userID pgtype.UUID, now time.Time, plan Plan) error {
	today := rules.DateOf(now)
	type ids struct {
		job      pgtype.UUID
		branches []pgtype.UUID
	}
	jobs := make([]ids, len(plan.Jobs))
	for i, j := range plan.Jobs {
		job, err := q.CreateJob(ctx, store.CreateJobParams{
			UserID: userID, Name: j.Name, Color: j.Color, HourlyWageYen: j.HourlyWageYen,
			TransportYenPerShift: j.TransportYen, PayPeriodCloseDay: j.PayCloseDay,
		})
		if err != nil {
			return fmt.Errorf("seed demo job: %w", err)
		}
		jobs[i].job = job.ID
		for _, name := range j.Branches {
			b, err := q.CreateBranch(ctx, store.CreateBranchParams{JobID: job.ID, UserID: userID, Name: name})
			if err != nil {
				return fmt.Errorf("seed demo branch: %w", err)
			}
			jobs[i].branches = append(jobs[i].branches, b.ID)
		}
	}
	for _, s := range plan.Shifts {
		start, end, err := ShiftTimes(today, s)
		if err != nil {
			return err
		}
		if _, err := q.CreateShift(ctx, store.CreateShiftParams{
			UserID: userID, JobID: jobs[s.Job].job, BranchID: jobs[s.Job].branches[s.Branch],
			StartAt: start, EndAt: end, BreakMinutes: s.BreakMinutes, Source: "manual",
		}); err != nil {
			return fmt.Errorf("seed demo shift: %w", err)
		}
	}
	vs, ve := today.AddDays(plan.Vacation.StartOffset), today.AddDays(plan.Vacation.EndOffset)
	if _, err := q.CreateVacationPeriod(ctx, store.CreateVacationPeriodParams{
		UserID: userID, Label: plan.Vacation.Label,
		StartDate: vs.Midnight(time.UTC), EndDate: ve.Midnight(time.UTC),
	}); err != nil {
		return fmt.Errorf("seed demo vacation: %w", err)
	}
	return nil
}
