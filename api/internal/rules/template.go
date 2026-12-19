package rules

import (
	"errors"
	"fmt"
	"time"
)

// TemplateShift is one shift in a repeating weekly pattern. Times are minutes
// from midnight. An EndMinute at or before StartMinute means the shift ends the
// next day (22:00–02:00 is StartMinute 1320, EndMinute 120); a Saturday-night
// shift that ends after midnight counts on Sunday, and Sunday's wraps to Monday.
type TemplateShift struct {
	Weekday      time.Weekday
	StartMinute  int // 0–1439
	EndMinute    int // 0–1440
	BreakMinutes int
}

// WeekLimits is the result of checking a template's week under one kind of week.
type WeekLimits struct {
	Caps    []CapUsage
	Binding CapUsage
	Status  Status
}

// TemplateCheck is the result of [ValidateTemplate].
type TemplateCheck struct {
	WeeklyMinutes int
	// DayMinutes is the worked minutes on each weekday, indexed by time.Weekday,
	// after splitting shifts that cross midnight.
	DayMinutes [7]int
	// ClassWeek checks the pattern in any window that touches a class day,
	// including crossover windows. VacationWeek checks it in a window made only
	// of vacation days, including the daily cap on each day. Each has at most
	// one vacation_daily_cap meter: the busiest weekday's (CapUsage.Date is zero).
	ClassWeek    WeekLimits
	VacationWeek WeekLimits
	// Violations lists every rule the pattern breaks in either kind of week.
	Violations []Rule
}

// templateAnchor is a Sunday used to lay a template out on real dates so the
// shared midnight-splitting logic can be reused. Index i is anchor + i days, so
// the weekday of index i is time.Weekday(i). A template is an abstract
// wall-clock pattern, so it is laid out in UTC (no daylight-saving days).
func templateAnchor() Date { return NewDate(2026, time.January, 4) }

// ValidateTemplate checks a weekly pattern. A pattern that repeats every week
// gives every 7-day window the same days and the same total, so two checks
// cover every window:
//
//   - a week that touches a class day (all-class and crossover windows): in
//     Safe mode the total ≤ class cap; in Standard mode class-day minutes are
//     at most the total, so the total ≤ class cap is the worst case and the
//     total cap (≥ class cap) cannot bind first;
//   - a week of only vacation days: the total ≤ vacation window cap (both
//     modes) and each day ≤ vacation daily cap.
func ValidateTemplate(template []TemplateShift, s Settings) (TemplateCheck, error) {
	if err := s.Validate(); err != nil {
		return TemplateCheck{}, fmt.Errorf("validate template: %w", err)
	}
	var res TemplateCheck
	anchor := templateAnchor()
	for i, ts := range template {
		gross, err := ts.grossMinutes()
		if err != nil {
			return TemplateCheck{}, fmt.Errorf("validate template: shift %d: %w", i, err)
		}
		start := anchor.AddDays(int(ts.Weekday)).Midnight(time.UTC).Add(time.Duration(ts.StartMinute) * time.Minute)
		for _, p := range splitWorked(start, gross, ts.BreakMinutes, time.UTC) {
			res.DayMinutes[p.Date.Weekday()] += p.Minutes
			res.WeeklyMinutes += p.Minutes
		}
	}

	res.ClassWeek = res.weekLimits(DayClass, s)
	res.VacationWeek = res.weekLimits(DayVacation, s)
	for _, wl := range []WeekLimits{res.ClassWeek, res.VacationWeek} {
		for _, c := range wl.Caps {
			if c.Status == StatusOver {
				res.Violations = append(res.Violations, c.Rule)
			}
		}
	}
	return res, nil
}

// weekLimits evaluates the pattern as a window of seven days of one kind, then
// keeps only the busiest day's daily-cap meter.
func (t TemplateCheck) weekLimits(kind DayKind, s Settings) WeekLimits {
	days := make([]Day, WindowDays)
	for i := range days {
		days[i] = Day{Kind: kind, Minutes: t.DayMinutes[i]}
	}
	w := evaluateWindow(days, s)
	var caps []CapUsage
	var daily *CapUsage
	for _, c := range w.Caps {
		if c.Rule != RuleVacationDailyCap {
			caps = append(caps, c)
		} else if daily == nil || c.UsedMinutes > daily.UsedMinutes {
			daily = &c
		}
	}
	if daily != nil {
		caps = append(caps, *daily)
	}
	b := tightest(caps)
	return WeekLimits{Caps: caps, Binding: b, Status: b.Status}
}

func (ts TemplateShift) grossMinutes() (int, error) {
	if ts.Weekday < time.Sunday || ts.Weekday > time.Saturday {
		return 0, fmt.Errorf("unknown weekday %d", int(ts.Weekday))
	}
	if ts.StartMinute < 0 || ts.StartMinute >= 24*60 || ts.EndMinute < 0 || ts.EndMinute > 24*60 {
		return 0, errors.New("times must be within the day")
	}
	gross := ts.EndMinute - ts.StartMinute
	if gross <= 0 {
		gross += 24 * 60 // ends the next day
	}
	if ts.BreakMinutes < 0 || ts.BreakMinutes >= gross {
		return 0, errors.New("break must not be negative and must be shorter than the shift")
	}
	return gross, nil
}
