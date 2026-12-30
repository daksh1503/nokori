package http

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgtype"

	"github.com/daksh1503/nokori/api/internal/rules"
	"github.com/daksh1503/nokori/api/internal/store"
)

// The status, calendar and check-shift endpoints are thin wrappers: every
// hour figure in them comes from internal/rules.

const (
	// statusHorizonDays is how far ahead the dashboard looks (busiest week and
	// alerts cover the next 4 weeks).
	statusHorizonDays = 28
	// maxCalendarDays bounds one calendar request (a month view with padding
	// is 42 days; a little extra room for wider views).
	maxCalendarDays = 62
	// nextSafeDays is how far ahead a check looks for a day on which the same
	// times are safe.
	nextSafeDays = 42
)

// rulesData is one user's limits, vacations and shifts as the engine sees them.
type rulesData struct {
	settings  rules.Settings
	vacations []rules.VacationPeriod
	shifts    []rules.Shift
	raw       []store.Shift
}

// loadRulesData loads the user's settings and vacations, and their shifts
// overlapping the local days from..to (inclusive).
func (a *api) loadRulesData(ctx context.Context, from, to rules.Date) (rulesData, error) {
	u := userFrom(ctx)
	loc := userLoc(ctx)
	ls, err := a.store.GetLimitSettings(ctx, u.ID)
	if store.IsNotFound(err) {
		ls = defaultLimits()
	} else if err != nil {
		return rulesData{}, fmt.Errorf("load limits: %w", err)
	}
	mode, err := rules.ParseMode(ls.Mode)
	if err != nil {
		return rulesData{}, fmt.Errorf("parse mode: %w", err)
	}
	d := rulesData{settings: rules.Settings{
		Location:                 loc,
		Mode:                     mode,
		ClassWindowCapMinutes:    int(ls.ClassWindowCapMinutes),
		VacationWindowCapMinutes: int(ls.VacationWindowCapMinutes),
		VacationDailyCapMinutes:  int(ls.VacationDailyCapMinutes),
		SafetyBufferMinutes:      int(ls.SafetyBufferMinutes),
	}}
	vs, err := a.store.ListVacationPeriods(ctx, u.ID)
	if err != nil {
		return rulesData{}, fmt.Errorf("load vacations: %w", err)
	}
	for _, v := range vs {
		d.vacations = append(d.vacations, rules.VacationPeriod{Start: dateOf(v.StartDate), End: dateOf(v.EndDate)})
	}
	d.raw, err = a.store.ListShifts(ctx, store.ListShiftsParams{
		UserID: u.ID, RangeStart: from.Midnight(loc), RangeEnd: to.AddDays(1).Midnight(loc),
	})
	if err != nil {
		return rulesData{}, fmt.Errorf("load shifts: %w", err)
	}
	for _, s := range d.raw {
		d.shifts = append(d.shifts, rules.Shift{Start: s.StartAt, End: s.EndAt, BreakMinutes: int(s.BreakMinutes)})
	}
	return d, nil
}

// today is the current date in the user's time zone.
func (a *api) today(ctx context.Context) rules.Date {
	return rules.DateIn(a.now(), userLoc(ctx))
}

// meterDTO is one limit and how much of it is used.
type meterDTO struct {
	Rule              rules.Rule   `json:"rule"`
	Date              *string      `json:"date,omitempty"` // vacation_daily_cap only
	CapMinutes        int          `json:"capMinutes"`
	UsedMinutes       int          `json:"usedMinutes"`
	RemainingMinutes  int          `json:"remainingMinutes"`
	BufferLeftMinutes int          `json:"bufferLeftMinutes"`
	Status            rules.Status `json:"status"`
}

func toMeterDTO(c rules.CapUsage) meterDTO {
	m := meterDTO{
		Rule: c.Rule, CapMinutes: c.CapMinutes, UsedMinutes: c.UsedMinutes,
		RemainingMinutes: c.RemainingMinutes, BufferLeftMinutes: c.BufferLeftMinutes, Status: c.Status,
	}
	if !c.Date.IsZero() {
		d := c.Date.String()
		m.Date = &d
	}
	return m
}

type dayDTO struct {
	Date    string        `json:"date"`
	Kind    rules.DayKind `json:"kind"`
	Minutes int           `json:"minutes"`
	// Status is the worst status of any 7-day window containing this day.
	Status rules.Status `json:"status"`
}

type windowDTO struct {
	Start        string         `json:"start"`
	End          string         `json:"end"`
	ClassMinutes int            `json:"classMinutes"`
	TotalMinutes int            `json:"totalMinutes"`
	IsCrossover  bool           `json:"isCrossover"`
	Status       rules.Status   `json:"status"`
	Binding      meterDTO       `json:"binding"`
	Caps         []meterDTO     `json:"caps"`
	Days         []windowDayDTO `json:"days"`
}

type windowDayDTO struct {
	Date    string        `json:"date"`
	Kind    rules.DayKind `json:"kind"`
	Minutes int           `json:"minutes"`
}

func toWindowDTO(w rules.Window) windowDTO {
	out := windowDTO{
		Start: w.Start.String(), End: w.End.String(), ClassMinutes: w.ClassMinutes, TotalMinutes: w.TotalMinutes,
		IsCrossover: w.IsCrossover, Status: w.Status, Binding: toMeterDTO(w.Binding),
		Caps: make([]meterDTO, 0, len(w.Caps)), Days: make([]windowDayDTO, 0, len(w.Days)),
	}
	for _, c := range w.Caps {
		out.Caps = append(out.Caps, toMeterDTO(c))
	}
	for _, d := range w.Days {
		out.Days = append(out.Days, windowDayDTO{Date: d.Date.String(), Kind: d.Kind, Minutes: d.Minutes})
	}
	return out
}

type hoursLeftDTO struct {
	Date        string   `json:"date"`
	WindowStart string   `json:"windowStart"`
	WindowEnd   string   `json:"windowEnd"`
	Binding     meterDTO `json:"binding"`
}

func toHoursLeftDTO(h rules.HoursLeft) hoursLeftDTO {
	return hoursLeftDTO{Date: h.Date.String(), WindowStart: h.WindowStart.String(), WindowEnd: h.WindowEnd.String(), Binding: toMeterDTO(h.Binding)}
}

// tightestDTO is the limit with the least left after a proposed shift.
type tightestDTO struct {
	WindowStart string   `json:"windowStart"`
	WindowEnd   string   `json:"windowEnd"`
	Meter       meterDTO `json:"meter"`
}

// alertDTO is a run of consecutive 7-day windows at caution or over: "Dec 20–
// Jan 2 is over by 2h (28h limit)". From/To span every day of those windows.
type alertDTO struct {
	From   string       `json:"from"`
	To     string       `json:"to"`
	Status rules.Status `json:"status"`
	// Worst is the meter with the least remaining in the run.
	Worst       meterDTO `json:"worst"`
	WorstWindow string   `json:"worstWindowStart"`
}

var severity = map[rules.Status]int{rules.StatusOK: 0, rules.StatusCaution: 1, rules.StatusOver: 2}

func worse(a, b rules.Status) rules.Status {
	if a == "" || severity[b] > severity[a] {
		return b
	}
	return a
}

// dayStatuses returns, for each day, the worst status of any window in ws
// containing it.
func dayStatuses(ws []rules.Window) map[rules.Date]rules.Status {
	out := map[rules.Date]rules.Status{}
	for _, w := range ws {
		for d := w.Start; !d.After(w.End); d = d.AddDays(1) {
			out[d] = worse(out[d], w.Status)
		}
	}
	return out
}

// alertsFrom groups consecutive non-ok windows that end on or after today.
func alertsFrom(ws []rules.Window, today rules.Date) []alertDTO {
	out := []alertDTO{}
	var cur *alertDTO
	var worstRemaining int
	for _, w := range ws {
		if w.Status == rules.StatusOK || w.End.Before(today) {
			cur = nil
			continue
		}
		if cur == nil {
			out = append(out, alertDTO{From: w.Start.String(), Status: w.Status, Worst: toMeterDTO(w.Binding), WorstWindow: w.Start.String()})
			cur = &out[len(out)-1]
			worstRemaining = w.Binding.RemainingMinutes
		}
		cur.To = w.End.String()
		cur.Status = worse(cur.Status, w.Status)
		if w.Binding.RemainingMinutes < worstRemaining {
			worstRemaining = w.Binding.RemainingMinutes
			cur.Worst, cur.WorstWindow = toMeterDTO(w.Binding), w.Start.String()
		}
	}
	return out
}

// stretchDTO is a run of days over a limit. WorstFrom and WorstTo are the days
// the worst meter counts, so "1h over the limit, 4–10 Jan" is exactly true.
type stretchDTO struct {
	From      string   `json:"from"`
	To        string   `json:"to"`
	Worst     meterDTO `json:"worst"`
	WorstFrom string   `json:"worstFrom"`
	WorstTo   string   `json:"worstTo"`
}

func toStretchDTOs(ss []rules.Stretch) []stretchDTO {
	out := make([]stretchDTO, 0, len(ss))
	for _, s := range ss {
		out = append(out, stretchDTO{
			From: s.From.String(), To: s.To.String(), Worst: toMeterDTO(s.Worst),
			WorstFrom: s.WorstFrom.String(), WorstTo: s.WorstTo.String(),
		})
	}
	return out
}

// overWithin lists the stretches over a limit that touch the days from..to.
func overWithin(ws []rules.Window, from, to rules.Date) []rules.Stretch {
	out := []rules.Stretch{}
	for _, s := range rules.OverStretches(ws) {
		if !s.To.Before(from) && !s.From.After(to) {
			out = append(out, s)
		}
	}
	return out
}

// outlookDayDTO is one day of the 4-week outlook: the day's own minutes and
// the 7-day window ending on it (the window the rules engine checked), so the
// UI can draw "the 7 days up to this day" without adding anything up.
// Window is the tightest 7-day cap (28h, 40h, or Standard mode's caps);
// Binding is the tightest meter of all, which can be a vacation day's 8h cap.
type outlookDayDTO struct {
	Date        string        `json:"date"`
	Kind        rules.DayKind `json:"kind"`
	Minutes     int           `json:"minutes"`
	WindowStart string        `json:"windowStart"`
	Window      meterDTO      `json:"window"`
	Binding     meterDTO      `json:"binding"`
}

// outlookFrom returns, for each day in days, the window ending on it.
func outlookFrom(days []rules.Day, ws []rules.Window) []outlookDayDTO {
	byStart := make(map[rules.Date]rules.Window, len(ws))
	for _, w := range ws {
		byStart[w.Start] = w
	}
	out := make([]outlookDayDTO, 0, len(days))
	for _, d := range days {
		start := d.Date.AddDays(-(rules.WindowDays - 1))
		w, ok := byStart[start]
		if !ok {
			continue
		}
		window, ok := rules.WindowCap(w)
		if !ok {
			window = w.Binding
		}
		out = append(out, outlookDayDTO{
			Date: d.Date.String(), Kind: d.Kind, Minutes: d.Minutes,
			WindowStart: start.String(), Window: toMeterDTO(window), Binding: toMeterDTO(w.Binding),
		})
	}
	return out
}

// GET /api/status?date=YYYY-MM-DD (default: today in the user's zone). The
// dashboard: hours left on the date and the tightest day in the next 14 days,
// the window behind the gauge, the busiest window and alerts over the next 4
// weeks, the next 7 days, and the 4-week outlook (the window ending on each
// day from today).
func (a *api) getStatus(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	today := a.today(ctx)
	if q := r.URL.Query().Get("date"); q != "" {
		d, err := rules.ParseDate(q)
		if err != nil {
			badRequest(w, invalid("date", "Send date like 2026-12-01."))
			return
		}
		today = d
	}
	from, to := today, today.AddDays(statusHorizonDays-1)
	// Shifts for every window touching from..to, plus today's 14-day lookahead.
	data, err := a.loadRulesData(ctx, from.AddDays(-rules.WindowDays), to.AddDays(rules.WindowDays))
	if err != nil {
		a.internal(w, r, "load status data", err)
		return
	}
	res, err := rules.Evaluate(rules.Input{Shifts: data.shifts, Vacations: data.vacations, Settings: data.settings, From: from, To: to, Today: today})
	if err != nil {
		a.internal(w, r, "evaluate", err)
		return
	}

	var current rules.Window
	upcoming := map[rules.Date]rules.Window{}
	for _, win := range res.Windows {
		upcoming[win.Start] = win
	}
	current = upcoming[res.Today.WindowStart]

	statuses := dayStatuses(res.Windows)
	next7 := make([]dayDTO, 0, rules.WindowDays)
	for _, d := range res.Days[:rules.WindowDays] {
		next7 = append(next7, dayDTO{Date: d.Date.String(), Kind: d.Kind, Minutes: d.Minutes, Status: statuses[d.Date]})
	}

	// Busiest week in the next 4 weeks: windows that start today or later.
	var busiest rules.Window
	for _, win := range res.Windows {
		if win.Start.Before(today) || win.End.After(to) {
			continue
		}
		if busiest.Start.IsZero() || win.TotalMinutes > busiest.TotalMinutes {
			busiest = win
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{"status": map[string]any{
		"date":                today.String(),
		"mode":                data.settings.Mode.String(),
		"safetyBufferMinutes": data.settings.SafetyBufferMinutes,
		"today":               toHoursLeftDTO(res.Today),
		"upcoming":            toHoursLeftDTO(res.Upcoming),
		"currentWindow":       toWindowDTO(current),
		"busiest":             toWindowDTO(busiest),
		"next7":               next7,
		"alerts":              alertsFrom(res.Windows, today),
		"over":                toStretchDTOs(overWithin(res.Windows, today, to)),
		"outlook":             outlookFrom(res.Days, res.Windows),
	}})
}

// calendarDayDTO is one day of the calendar. Left is the hours left on that day
// and the limit that decides it, for today and later days only.
type calendarDayDTO struct {
	dayDTO
	Left *hoursLeftDTO `json:"left"`
}

// calendarRange reads and checks ?from=&to=. It writes the error itself.
func calendarRange(w http.ResponseWriter, r *http.Request) (from, to rules.Date, ok bool) {
	from, err1 := rules.ParseDate(r.URL.Query().Get("from"))
	to, err2 := rules.ParseDate(r.URL.Query().Get("to"))
	if err1 != nil || err2 != nil {
		badRequest(w, invalid("range", "Send from and to as dates like 2026-12-01."))
		return from, to, false
	}
	if to.Before(from) || to.DaysSince(from) >= maxCalendarDays {
		badRequest(w, invalid("range", "Use a range of 1 to %d days with to on or after from.", maxCalendarDays))
		return from, to, false
	}
	return from, to, true
}

// GET /api/calendar?from=&to=: per-day totals (all jobs), day kind, the worst
// status of any window containing each day, the hours left on each day from
// today, and the stretches over a limit that touch the range.
func (a *api) getCalendar(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	from, to, ok := calendarRange(w, r)
	if !ok {
		return
	}
	data, err := a.loadRulesData(ctx, from.AddDays(-rules.WindowDays), to.AddDays(rules.WindowDays))
	if err != nil {
		a.internal(w, r, "load calendar data", err)
		return
	}
	today := a.today(ctx)
	res, err := rules.Evaluate(rules.Input{Shifts: data.shifts, Vacations: data.vacations, Settings: data.settings, From: from, To: to, Today: today})
	if err != nil {
		a.internal(w, r, "evaluate", err)
		return
	}
	leftFrom := from
	if leftFrom.Before(today) {
		leftFrom = today
	}
	hours, err := rules.HoursLeftByDay(data.shifts, data.vacations, data.settings, leftFrom, to)
	if err != nil {
		a.internal(w, r, "hours left by day", err)
		return
	}
	left := make(map[rules.Date]hoursLeftDTO, len(hours))
	for _, h := range hours {
		left[h.Date] = toHoursLeftDTO(h)
	}
	statuses := dayStatuses(res.Windows)
	days := make([]calendarDayDTO, 0, len(res.Days))
	for _, d := range res.Days {
		c := calendarDayDTO{dayDTO: dayDTO{Date: d.Date.String(), Kind: d.Kind, Minutes: d.Minutes, Status: statuses[d.Date]}}
		if h, ok := left[d.Date]; ok {
			c.Left = &h
		}
		days = append(days, c)
	}
	writeJSON(w, http.StatusOK, map[string]any{"days": days, "over": toStretchDTOs(overWithin(res.Windows, from, to))})
}

// fixLookDays is how far around the asked days Fix looks for the ends of a stretch.
const fixLookDays = 4 * rules.WindowDays

// fixOptionDTO is one shift that could be left out of a stretch, and what
// would still be over a limit there without it.
type fixOptionDTO struct {
	ShiftID   string       `json:"shiftId"`
	Clears    bool         `json:"clears"`
	StillOver []stretchDTO `json:"stillOver"`
}

// GET /api/calendar/fix?from=&to=: for each shift touching these days that has
// not started yet, what removing it alone would do. Nothing is changed, and no
// shift is recommended: the student chooses.
//
// A stretch that still touches these days is described as a whole, as the
// calendar will show it afterwards: its worst 7 days can lie outside from..to.
func (a *api) getFixOptions(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	from, to, ok := calendarRange(w, r)
	if !ok {
		return
	}
	lookFrom, lookTo := from.AddDays(-fixLookDays), to.AddDays(fixLookDays)
	data, err := a.loadRulesData(ctx, lookFrom.AddDays(-rules.WindowDays), lookTo.AddDays(rules.WindowDays))
	if err != nil {
		a.internal(w, r, "load fix data", err)
		return
	}
	loc, now := userLoc(ctx), a.now()
	first, last := from.Midnight(loc), to.AddDays(1).Midnight(loc)
	options := []fixOptionDTO{}
	for i, s := range data.raw {
		if !s.StartAt.After(now) || !s.StartAt.Before(last) || !s.EndAt.After(first) {
			continue
		}
		without := make([]rules.Shift, 0, len(data.shifts)-1)
		without = append(append(without, data.shifts[:i]...), data.shifts[i+1:]...)
		res, err := rules.Evaluate(rules.Input{Shifts: without, Vacations: data.vacations, Settings: data.settings, From: lookFrom, To: lookTo, Today: a.today(ctx)})
		if err != nil {
			a.internal(w, r, "evaluate without a shift", err)
			return
		}
		still := toStretchDTOs(overWithin(res.Windows, from, to))
		options = append(options, fixOptionDTO{ShiftID: toShiftDTO(s, loc).ID, Clears: len(still) == 0, StillOver: still})
	}
	writeJSON(w, http.StatusOK, map[string]any{"options": options})
}

type issueDTO struct {
	Rule              rules.Rule   `json:"rule"`
	WindowStart       *string      `json:"windowStart,omitempty"`
	WindowEnd         *string      `json:"windowEnd,omitempty"`
	Date              *string      `json:"date,omitempty"`
	CapMinutes        int          `json:"capMinutes"`
	UsedMinutes       int          `json:"usedMinutes"`
	RemainingMinutes  int          `json:"remainingMinutes"`
	Status            rules.Status `json:"status"`
	OverByMinutes     int          `json:"overByMinutes"`
	IntoBufferMinutes int          `json:"intoBufferMinutes"`
	PreExisting       bool         `json:"preExisting"`
}

func datePtr(d rules.Date) *string {
	if d.IsZero() {
		return nil
	}
	s := d.String()
	return &s
}

// POST /api/check-shift {date, start, end, breakMinutes?, excludeShiftId?}:
// "Can I take this shift?". excludeShiftId leaves one saved shift out (to
// check an edit of it). Nothing is saved. Also lists existing shifts the
// proposed one would overlap, since those could not be saved, and, when the
// shift does not fit with its safety buffer, the next day the same times do.
func (a *api) checkShift(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Date           string `json:"date"`
		Start          string `json:"start"`
		End            string `json:"end"`
		BreakMinutes   *int32 `json:"breakMinutes"`
		ExcludeShiftID string `json:"excludeShiftId"`
	}
	if err := decodeJSON(r, &in); err != nil {
		badRequest(w, err)
		return
	}
	var f shiftFields
	var err error
	if f.date, err = rules.ParseDate(in.Date); err != nil {
		badRequest(w, invalid("date", "Send date like 2026-12-01."))
		return
	}
	for _, t := range []string{in.Start, in.End} {
		if _, err := time.Parse(clockLayout, t); err != nil || len(t) != len(clockLayout) {
			badRequest(w, invalid("time", "Send start and end as 24-hour times like 09:30."))
			return
		}
	}
	f.start, f.end = in.Start, in.End
	if in.BreakMinutes != nil {
		if *in.BreakMinutes < 0 {
			badRequest(w, invalid("break", "Break minutes cannot be negative."))
			return
		}
		f.breakMinutes = *in.BreakMinutes
	}
	var exclude pgtype.UUID
	if in.ExcludeShiftID != "" {
		var ok bool
		if exclude, ok = parseUUID(in.ExcludeShiftID); !ok {
			badRequest(w, invalid("excludeShiftId", "Send the id of one of your shifts."))
			return
		}
	}
	ctx := r.Context()
	loc := userLoc(ctx)
	start, end, err := f.instants(loc)
	if err != nil {
		badRequest(w, err)
		return
	}

	// The first day to look at for "the same times are safe on".
	nextFrom := f.date.AddDays(1)
	data, err := a.loadRulesData(ctx, f.date.AddDays(-rules.WindowDays-1), nextFrom.AddDays(nextSafeDays+rules.WindowDays+2))
	if err != nil {
		a.internal(w, r, "load check data", err)
		return
	}
	existing := make([]rules.Shift, 0, len(data.shifts))
	conflicts := []conflictDTO{}
	for i, s := range data.raw {
		if exclude.Valid && s.ID == exclude {
			continue
		}
		existing = append(existing, data.shifts[i])
		if s.StartAt.Before(end) && s.EndAt.After(start) {
			d := toShiftDTO(s, loc)
			conflicts = append(conflicts, conflictDTO{ID: d.ID, JobID: d.JobID, Date: d.Date, Start: d.Start, End: d.End})
		}
	}
	check, err := rules.CanTakeShift(existing, rules.Shift{Start: start, End: end, BreakMinutes: int(f.breakMinutes)}, data.settings, data.vacations)
	if err != nil {
		badRequest(w, invalid("shift", "%s", err.Error()))
		return
	}
	var nextSafe *string
	if len(conflicts) > 0 || check.ProposedMinutes > check.MaxSafeMinutes {
		d, err := a.nextSafeDate(existing, f, nextFrom, data, loc)
		if err != nil {
			a.internal(w, r, "find next safe date", err)
			return
		}
		nextSafe = datePtr(d)
	}
	issues := make([]issueDTO, 0, len(check.Issues))
	for _, is := range check.Issues {
		issues = append(issues, issueDTO{
			Rule: is.Rule, WindowStart: datePtr(is.WindowStart), WindowEnd: datePtr(is.WindowEnd), Date: datePtr(is.Date),
			CapMinutes: is.CapMinutes, UsedMinutes: is.UsedMinutes, RemainingMinutes: is.RemainingMinutes, Status: is.Status,
			OverByMinutes: is.OverByMinutes, IntoBufferMinutes: is.IntoBufferMinutes, PreExisting: is.PreExisting,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"check": map[string]any{
		"safe":                check.Safe,
		"proposedMinutes":     check.ProposedMinutes,
		"maxSafeMinutes":      check.MaxSafeMinutes,
		"legalMaxMinutes":     check.LegalMaxMinutes,
		"safetyBufferMinutes": data.settings.SafetyBufferMinutes,
		"issues":              issues,
		"busiestBefore":       toWindowDTO(check.BusiestBefore),
		"busiestAfter":        toWindowDTO(check.BusiestAfter),
		"tightest": tightestDTO{
			WindowStart: check.Tightest.WindowStart.String(),
			WindowEnd:   check.Tightest.WindowEnd.String(),
			Meter:       toMeterDTO(check.Tightest.Meter),
		},
		"overlaps":     conflicts,
		"nextSafeDate": nextSafe,
	}})
}

// nextSafeDate is the first day from from on which f's times have not passed,
// overlap nothing and keep the full safety buffer; zero when there is none.
func (a *api) nextSafeDate(existing []rules.Shift, f shiftFields, from rules.Date, data rulesData, loc *time.Location) (rules.Date, error) {
	var dates []rules.Date
	var candidates []rules.Shift
	for i := range nextSafeDays {
		f.date = from.AddDays(i)
		start, end, err := f.instants(loc)
		// A clock change can make a short shift impossible on one day.
		if err != nil || !start.After(a.now()) {
			continue
		}
		dates = append(dates, f.date)
		candidates = append(candidates, rules.Shift{Start: start, End: end, BreakMinutes: int(f.breakMinutes)})
	}
	i, err := rules.FirstSafe(existing, candidates, data.settings, data.vacations)
	if err != nil {
		return rules.Date{}, fmt.Errorf("next safe date: %w", err)
	}
	if i < 0 {
		return rules.Date{}, nil
	}
	return dates[i], nil
}
