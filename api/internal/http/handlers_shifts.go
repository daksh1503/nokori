package http

import (
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/daksh1503/nokori/api/internal/rules"
	"github.com/daksh1503/nokori/api/internal/store"
)

const (
	maxNoteRunes   = 500
	maxRangeDays   = 400
	sourceManual   = "manual"
	clockLayout    = "15:04"
	dateOnlyLayout = time.DateOnly
)

// shiftDTO shows a shift in the user's local time. EndsNextDay is true when
// the shift ends after midnight (including exactly at 00:00). WorkedMinutes
// comes from the rules engine.
type shiftDTO struct {
	ID            string    `json:"id"`
	JobID         string    `json:"jobId"`
	BranchID      *string   `json:"branchId"`
	Date          string    `json:"date"`
	Start         string    `json:"start"`
	End           string    `json:"end"`
	EndsNextDay   bool      `json:"endsNextDay"`
	BreakMinutes  int32     `json:"breakMinutes"`
	WorkedMinutes int       `json:"workedMinutes"`
	StartAt       time.Time `json:"startAt"`
	EndAt         time.Time `json:"endAt"`
	Source        string    `json:"source"`
	Note          string    `json:"note"`
	// OverlapsWith lists the user's other shifts whose times overlap this one
	// (any job). The UI warns about them; both still count towards the limits.
	OverlapsWith []string  `json:"overlapsWith"`
	CreatedAt    time.Time `json:"createdAt"`
	UpdatedAt    time.Time `json:"updatedAt"`
}

func toShiftDTO(s store.Shift, loc *time.Location) shiftDTO {
	start, end := s.StartAt.In(loc), s.EndAt.In(loc)
	return shiftDTO{
		ID: uuidString(s.ID), JobID: uuidString(s.JobID), BranchID: uuidPtr(s.BranchID),
		Date: rules.DateIn(start, loc).String(), Start: start.Format(clockLayout), End: end.Format(clockLayout),
		EndsNextDay:   rules.DateIn(end, loc) != rules.DateIn(start, loc),
		BreakMinutes:  s.BreakMinutes,
		WorkedMinutes: rules.Shift{Start: s.StartAt, End: s.EndAt, BreakMinutes: int(s.BreakMinutes)}.WorkedMinutes(),
		StartAt:       s.StartAt.UTC(), EndAt: s.EndAt.UTC(), Source: s.Source, Note: s.Note,
		CreatedAt: s.CreatedAt.UTC(), UpdatedAt: s.UpdatedAt.UTC(),
	}
}

// shiftInput is the body of POST and PATCH /api/shifts. Times are the user's local
// "HH:MM"; an end at or before the start means the shift ends the next day.
type shiftInput struct {
	JobID        optional[string] `json:"jobId"`
	BranchID     optional[string] `json:"branchId"`
	Date         optional[string] `json:"date"`
	Start        optional[string] `json:"start"`
	End          optional[string] `json:"end"`
	BreakMinutes optional[int32]  `json:"breakMinutes"`
	Note         optional[string] `json:"note"`
}

// shiftFields is a shift being created or edited, in local terms.
type shiftFields struct {
	jobID, branchID   pgtype.UUID
	date              rules.Date
	start, end        string
	breakMinutes      int32
	note              string
	jobSet, branchSet bool
}

func fieldsFromShift(s store.Shift, loc *time.Location) shiftFields {
	dto := toShiftDTO(s, loc)
	d, _ := rules.ParseDate(dto.Date)
	return shiftFields{
		jobID: s.JobID, branchID: s.BranchID, date: d, start: dto.Start, end: dto.End,
		breakMinutes: s.BreakMinutes, note: s.Note,
	}
}

func (in shiftInput) apply(f *shiftFields) error {
	if in.JobID.Set {
		id, ok := parseUUID(in.JobID.Value)
		if in.JobID.Null || !ok {
			return invalid("jobId", "Choose a job.")
		}
		f.jobID, f.jobSet = id, true
	}
	if in.BranchID.Set {
		f.branchSet = true
		if in.BranchID.Null || in.BranchID.Value == "" {
			f.branchID = pgtype.UUID{}
		} else if id, ok := parseUUID(in.BranchID.Value); ok {
			f.branchID = id
		} else {
			return invalid("branchId", "Choose a branch of this job, or none.")
		}
	}
	if in.Date.Set {
		d, err := rules.ParseDate(in.Date.Value)
		if in.Date.Null || err != nil {
			return invalid("date", "Use a date like 2026-12-24.")
		}
		f.date = d
	}
	for _, t := range []struct {
		field string
		o     optional[string]
		dst   *string
	}{{"start", in.Start, &f.start}, {"end", in.End, &f.end}} {
		if !t.o.Set {
			continue
		}
		if _, err := time.Parse(clockLayout, t.o.Value); t.o.Null || err != nil || len(t.o.Value) != 5 {
			return invalid(t.field, "Use a 24-hour time like 17:00.")
		}
		*t.dst = t.o.Value
	}
	if in.BreakMinutes.Set {
		if in.BreakMinutes.Null || in.BreakMinutes.Value < 0 {
			return invalid("breakMinutes", "Use 0 or more minutes.")
		}
		f.breakMinutes = in.BreakMinutes.Value
	}
	if in.Note.Set {
		note := strings.TrimSpace(in.Note.Value)
		if utf8.RuneCountInString(note) > maxNoteRunes {
			return invalid("note", "Use at most %d characters.", maxNoteRunes)
		}
		f.note = note
	}
	return nil
}

// instants converts the local fields to start/end instants in loc and checks
// the shift with the rules engine (ends after it starts, at most 24h, break
// shorter than the shift). Times are wall-clock times, so on a daylight-saving
// day 22:00–06:00 is the real 7 or 9 hours, not always 8.
func (f shiftFields) instants(loc *time.Location) (start, end time.Time, err error) {
	st, _ := time.Parse(clockLayout, f.start)
	et, _ := time.Parse(clockLayout, f.end)
	start = f.date.At(loc, st.Hour(), st.Minute())
	end = f.date.At(loc, et.Hour(), et.Minute())
	if !end.After(start) {
		end = f.date.AddDays(1).At(loc, et.Hour(), et.Minute())
	}
	if err := (rules.Shift{Start: start, End: end, BreakMinutes: int(f.breakMinutes)}).Validate(); err != nil {
		return time.Time{}, time.Time{}, invalid("breakMinutes", "The break must be shorter than the shift.")
	}
	return start, end, nil
}

// conflictDTO is an existing shift that a new or edited shift would overlap.
type conflictDTO struct {
	ID    string `json:"id"`
	JobID string `json:"jobId"`
	Date  string `json:"date"`
	Start string `json:"start"`
	End   string `json:"end"`
}

// rejectOverlaps writes 409 overlapping_shift and returns false if
// [start, end) overlaps any of the user's shifts other than exclude (pass an
// invalid UUID when creating). The error lists the shifts in the way, in local
// time, so the UI can warn "You already have a shift at this time".
func (a *api) rejectOverlaps(w http.ResponseWriter, r *http.Request, userID, exclude pgtype.UUID, start, end time.Time) bool {
	shifts, err := a.store.OverlappingShifts(r.Context(), store.OverlappingShiftsParams{
		UserID: userID, ExcludeID: exclude, StartAt: start, EndAt: end,
	})
	if err != nil {
		a.internal(w, r, "check overlapping shifts", err)
		return false
	}
	if len(shifts) == 0 {
		return true
	}
	writeOverlapError(w, shifts, userLoc(r.Context()))
	return false
}

func writeOverlapError(w http.ResponseWriter, shifts []store.Shift, loc *time.Location) {
	conflicts := make([]conflictDTO, 0, len(shifts))
	for _, s := range shifts {
		d := toShiftDTO(s, loc)
		conflicts = append(conflicts, conflictDTO{ID: d.ID, JobID: d.JobID, Date: d.Date, Start: d.Start, End: d.End})
	}
	writeJSON(w, http.StatusConflict, map[string]any{"error": map[string]any{
		"code":      "overlapping_shift",
		"message":   "You already have a shift at this time.",
		"conflicts": conflicts,
	}})
}

// checkRefs makes sure the job and branch belong to the user (and the branch
// to the job). Someone else's id looks exactly like a missing one.
func (a *api) checkRefs(w http.ResponseWriter, r *http.Request, f shiftFields, userID pgtype.UUID) bool {
	if _, err := a.store.GetJob(r.Context(), store.GetJobParams{ID: f.jobID, UserID: userID}); store.IsNotFound(err) {
		notFound(w, "Job")
		return false
	} else if err != nil {
		a.internal(w, r, "load job", err)
		return false
	}
	ok, err := a.ownedBranch(r, f.jobID, f.branchID, userID)
	if err != nil {
		a.internal(w, r, "load branch", err)
		return false
	}
	if !ok {
		notFound(w, "Branch")
		return false
	}
	return true
}

// GET /api/shifts?from=YYYY-MM-DD&to=YYYY-MM-DD: shifts overlapping the user's
// local days from..to inclusive (a shift from the night before that runs past
// midnight into "from" is included).
func (a *api) listShifts(w http.ResponseWriter, r *http.Request) {
	from, err1 := rules.ParseDate(r.URL.Query().Get("from"))
	to, err2 := rules.ParseDate(r.URL.Query().Get("to"))
	if err1 != nil || err2 != nil {
		badRequest(w, invalid("range", "Send from and to as dates like 2026-12-01."))
		return
	}
	if to.Before(from) || to.DaysSince(from) >= maxRangeDays {
		badRequest(w, invalid("range", "Use a range of 1 to %d days with to on or after from.", maxRangeDays))
		return
	}
	loc := userLoc(r.Context())
	shifts, err := a.store.ListShifts(r.Context(), store.ListShiftsParams{
		UserID: userFrom(r.Context()).ID, RangeStart: from.Midnight(loc), RangeEnd: to.AddDays(1).Midnight(loc),
	})
	if err != nil {
		a.internal(w, r, "list shifts", err)
		return
	}
	out := make([]shiftDTO, 0, len(shifts))
	for _, s := range shifts {
		out = append(out, toShiftDTO(s, loc))
	}
	writeJSON(w, http.StatusOK, map[string]any{"shifts": out})
}

// POST /api/shifts {jobId, branchId?, date, start, end, breakMinutes?, note?}
func (a *api) createShift(w http.ResponseWriter, r *http.Request) {
	var in shiftInput
	if err := decodeJSON(r, &in); err != nil {
		badRequest(w, err)
		return
	}
	for _, f := range []struct {
		name string
		set  bool
	}{{"jobId", in.JobID.Set}, {"date", in.Date.Set}, {"start", in.Start.Set}, {"end", in.End.Set}} {
		if !f.set {
			badRequest(w, invalid(f.name, "This field is required."))
			return
		}
	}
	var f shiftFields
	if err := in.apply(&f); err != nil {
		badRequest(w, err)
		return
	}
	start, end, err := f.instants(userLoc(r.Context()))
	if err != nil {
		badRequest(w, err)
		return
	}
	userID := userFrom(r.Context()).ID
	if !a.checkRefs(w, r, f, userID) {
		return
	}
	if !a.rejectOverlaps(w, r, userID, pgtype.UUID{}, start, end) {
		return
	}
	s, err := a.store.CreateShift(r.Context(), store.CreateShiftParams{
		UserID: userID, JobID: f.jobID, BranchID: f.branchID, StartAt: start, EndAt: end,
		BreakMinutes: f.breakMinutes, Source: sourceManual, Note: f.note,
	})
	if store.IsForeignKeyViolation(err) {
		notFound(w, "Job or branch")
		return
	}
	if store.IsExclusionViolation(err) { // another request saved an overlapping shift first
		a.rejectOverlaps(w, r, userID, pgtype.UUID{}, start, end)
		return
	}
	if err != nil {
		a.internal(w, r, "create shift", err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"shift": toShiftDTO(s, userLoc(r.Context()))})
}

func (a *api) loadShift(w http.ResponseWriter, r *http.Request) (store.Shift, bool) {
	id, ok := parseUUID(chi.URLParam(r, "shiftID"))
	if !ok {
		notFound(w, "Shift")
		return store.Shift{}, false
	}
	s, err := a.store.GetShift(r.Context(), store.GetShiftParams{ID: id, UserID: userFrom(r.Context()).ID})
	if store.IsNotFound(err) {
		notFound(w, "Shift")
		return store.Shift{}, false
	}
	if err != nil {
		a.internal(w, r, "load shift", err)
		return store.Shift{}, false
	}
	return s, true
}

// GET /api/shifts/{shiftID}
func (a *api) getShift(w http.ResponseWriter, r *http.Request) {
	if s, ok := a.loadShift(w, r); ok {
		writeJSON(w, http.StatusOK, map[string]any{"shift": toShiftDTO(s, userLoc(r.Context()))})
	}
}

// PATCH /api/shifts/{shiftID}: any subset of the POST fields. Changing the job
// without sending branchId clears the branch, since branches belong to a job.
func (a *api) patchShift(w http.ResponseWriter, r *http.Request) {
	var in shiftInput
	if err := decodeJSON(r, &in); err != nil {
		badRequest(w, err)
		return
	}
	s, ok := a.loadShift(w, r)
	if !ok {
		return
	}
	loc := userLoc(r.Context())
	f := fieldsFromShift(s, loc)
	if err := in.apply(&f); err != nil {
		badRequest(w, err)
		return
	}
	if f.jobSet && f.jobID != s.JobID && !f.branchSet {
		f.branchID = pgtype.UUID{}
	}
	start, end, err := f.instants(loc)
	if err != nil {
		badRequest(w, err)
		return
	}
	if !a.checkRefs(w, r, f, s.UserID) {
		return
	}
	if !a.rejectOverlaps(w, r, s.UserID, s.ID, start, end) {
		return
	}
	updated, err := a.store.UpdateShift(r.Context(), store.UpdateShiftParams{
		ID: s.ID, UserID: s.UserID, JobID: f.jobID, BranchID: f.branchID,
		StartAt: start, EndAt: end, BreakMinutes: f.breakMinutes, Note: f.note,
	})
	if store.IsNotFound(err) {
		notFound(w, "Shift")
		return
	}
	if store.IsForeignKeyViolation(err) {
		notFound(w, "Job or branch")
		return
	}
	if store.IsExclusionViolation(err) {
		a.rejectOverlaps(w, r, s.UserID, s.ID, start, end)
		return
	}
	if err != nil {
		a.internal(w, r, "update shift", err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"shift": toShiftDTO(updated, loc)})
}

// DELETE /api/shifts/{shiftID}
func (a *api) deleteShift(w http.ResponseWriter, r *http.Request) {
	id, ok := parseUUID(chi.URLParam(r, "shiftID"))
	if !ok {
		notFound(w, "Shift")
		return
	}
	n, err := a.store.DeleteShift(r.Context(), store.DeleteShiftParams{ID: id, UserID: userFrom(r.Context()).ID})
	if err != nil {
		a.internal(w, r, "delete shift", err)
		return
	}
	if n == 0 {
		notFound(w, "Shift")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
