package http

import (
	"net/http"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"

	"github.com/daksh1503/nokori/api/internal/rules"
	"github.com/daksh1503/nokori/api/internal/store"
)

// maxVacationDays bounds one vacation period (a long vacation is weeks, not years).
const maxVacationDays = 366

type limitsDTO struct {
	Mode                     string `json:"mode"`
	ClassWindowCapMinutes    int32  `json:"classWindowCapMinutes"`
	VacationWindowCapMinutes int32  `json:"vacationWindowCapMinutes"`
	VacationDailyCapMinutes  int32  `json:"vacationDailyCapMinutes"`
	SafetyBufferMinutes      int32  `json:"safetyBufferMinutes"`
	MinSafetyBufferMinutes   int    `json:"minSafetyBufferMinutes"`
}

func toLimitsDTO(s store.LimitSetting) limitsDTO {
	return limitsDTO{
		Mode: s.Mode, ClassWindowCapMinutes: s.ClassWindowCapMinutes, VacationWindowCapMinutes: s.VacationWindowCapMinutes,
		VacationDailyCapMinutes: s.VacationDailyCapMinutes, SafetyBufferMinutes: s.SafetyBufferMinutes,
		MinSafetyBufferMinutes: rules.MinSafetyBufferMinutes,
	}
}

// defaultLimits is rules.DefaultSettings in the stored form.
func defaultLimits() store.LimitSetting {
	d := rules.DefaultSettings()
	// The defaults are small constants (at most 2400), so the conversions are exact.
	return store.LimitSetting{
		Mode:                     d.Mode.String(),
		ClassWindowCapMinutes:    int32(d.ClassWindowCapMinutes),    //nolint:gosec // G115: constant ≤ 2400
		VacationWindowCapMinutes: int32(d.VacationWindowCapMinutes), //nolint:gosec // G115: constant ≤ 2400
		VacationDailyCapMinutes:  int32(d.VacationDailyCapMinutes),  //nolint:gosec // G115: constant ≤ 2400
		SafetyBufferMinutes:      int32(d.SafetyBufferMinutes),      //nolint:gosec // G115: constant ≤ 2400
	}
}

// GET /api/settings/limits: the user's limits; the defaults (Safe mode, 28h,
// 40h, 8h, 1h 30m buffer) if they have never changed them.
func (a *api) getLimits(w http.ResponseWriter, r *http.Request) {
	userID := userFrom(r.Context()).ID
	s, err := a.store.GetLimitSettings(r.Context(), userID)
	if store.IsNotFound(err) {
		s = defaultLimits()
	} else if err != nil {
		a.internal(w, r, "load limits", err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"limits": toLimitsDTO(s)})
}

// PUT /api/settings/limits: replaces all limit settings. They are validated by
// the rules engine (rules.Settings.Validate), including the 30-minute minimum
// safety buffer.
func (a *api) putLimits(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Mode                     string `json:"mode"`
		ClassWindowCapMinutes    int32  `json:"classWindowCapMinutes"`
		VacationWindowCapMinutes int32  `json:"vacationWindowCapMinutes"`
		VacationDailyCapMinutes  int32  `json:"vacationDailyCapMinutes"`
		SafetyBufferMinutes      int32  `json:"safetyBufferMinutes"`
	}
	if err := decodeJSON(r, &body); err != nil {
		badRequest(w, err)
		return
	}
	mode, err := rules.ParseMode(body.Mode)
	if err != nil || body.Mode == "" {
		badRequest(w, invalid("mode", "Use \"safe\" or \"standard\"."))
		return
	}
	const maxCap = 7 * 24 * 60
	for _, v := range []int32{body.ClassWindowCapMinutes, body.VacationWindowCapMinutes, body.VacationDailyCapMinutes, body.SafetyBufferMinutes} {
		if v > maxCap {
			badRequest(w, invalid("limits", "Limits must be at most one week of minutes."))
			return
		}
	}
	rs := rules.Settings{
		Mode: mode, ClassWindowCapMinutes: int(body.ClassWindowCapMinutes), VacationWindowCapMinutes: int(body.VacationWindowCapMinutes),
		VacationDailyCapMinutes: int(body.VacationDailyCapMinutes), SafetyBufferMinutes: int(body.SafetyBufferMinutes),
	}
	if err := rs.Validate(); err != nil {
		badRequest(w, invalid("limits", "%s", strings.TrimPrefix(err.Error(), "invalid limit settings: ")))
		return
	}
	s, err := a.store.UpsertLimitSettings(r.Context(), store.UpsertLimitSettingsParams{
		UserID: userFrom(r.Context()).ID, Mode: mode.String(),
		ClassWindowCapMinutes: body.ClassWindowCapMinutes, VacationWindowCapMinutes: body.VacationWindowCapMinutes,
		VacationDailyCapMinutes: body.VacationDailyCapMinutes, SafetyBufferMinutes: body.SafetyBufferMinutes,
	})
	if err != nil {
		a.internal(w, r, "save limits", err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"limits": toLimitsDTO(s)})
}

type vacationDTO struct {
	ID        string `json:"id"`
	Label     string `json:"label"`
	StartDate string `json:"startDate"`
	EndDate   string `json:"endDate"`
}

func toVacationDTO(v store.VacationPeriod) vacationDTO {
	return vacationDTO{
		ID: uuidString(v.ID), Label: v.Label,
		StartDate: v.StartDate.Format(dateOnlyLayout), EndDate: v.EndDate.Format(dateOnlyLayout),
	}
}

// GET /api/vacations
func (a *api) listVacations(w http.ResponseWriter, r *http.Request) {
	vs, err := a.store.ListVacationPeriods(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		a.internal(w, r, "list vacations", err)
		return
	}
	out := make([]vacationDTO, 0, len(vs))
	for _, v := range vs {
		out = append(out, toVacationDTO(v))
	}
	writeJSON(w, http.StatusOK, map[string]any{"vacations": out})
}

// vacationFields is a vacation period being created or edited.
type vacationFields struct {
	label      string
	start, end rules.Date
}

// vacationInput is the body of POST and PATCH /api/vacations.
type vacationInput struct {
	Label     optional[string] `json:"label"`
	StartDate optional[string] `json:"startDate"`
	EndDate   optional[string] `json:"endDate"`
}

// apply validates in and copies the fields that were sent onto f, then checks
// the resulting period as a whole (end on or after start, at most 366 days).
func (in vacationInput) apply(f *vacationFields) error {
	if in.Label.Set {
		label := strings.TrimSpace(in.Label.Value)
		if utf8.RuneCountInString(label) > maxNameRunes {
			return invalid("label", "Use at most %d characters.", maxNameRunes)
		}
		f.label = label
	}
	for _, d := range []struct {
		o   optional[string]
		dst *rules.Date
	}{{in.StartDate, &f.start}, {in.EndDate, &f.end}} {
		if !d.o.Set {
			continue
		}
		v, err := rules.ParseDate(d.o.Value)
		if d.o.Null || err != nil {
			return invalid("dates", "Send startDate and endDate as dates like 2027-02-01.")
		}
		*d.dst = v
	}
	if err := (rules.VacationPeriod{Start: f.start, End: f.end}).Validate(); err != nil {
		return invalid("dates", "The vacation must end on or after the day it starts.")
	}
	if days := f.end.DaysSince(f.start) + 1; days > maxVacationDays { // both dates are included
		return invalid("dates", "A vacation period can be at most %d days.", maxVacationDays)
	}
	return nil
}

// POST /api/vacations {label?, startDate, endDate}: dates are inclusive days in
// the user's time zone.
func (a *api) createVacation(w http.ResponseWriter, r *http.Request) {
	var in vacationInput
	if err := decodeJSON(r, &in); err != nil {
		badRequest(w, err)
		return
	}
	if !in.StartDate.Set || !in.EndDate.Set {
		badRequest(w, invalid("dates", "Send startDate and endDate as dates like 2027-02-01."))
		return
	}
	var f vacationFields
	if err := in.apply(&f); err != nil {
		badRequest(w, err)
		return
	}
	v, err := a.store.CreateVacationPeriod(r.Context(), store.CreateVacationPeriodParams{
		UserID: userFrom(r.Context()).ID, Label: f.label,
		StartDate: f.start.Midnight(time.UTC), EndDate: f.end.Midnight(time.UTC),
	})
	if err != nil {
		a.internal(w, r, "create vacation", err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"vacation": toVacationDTO(v)})
}

// PATCH /api/vacations/{vacationID} {label?, startDate?, endDate?}: edits one
// of the user's own vacation periods.
func (a *api) patchVacation(w http.ResponseWriter, r *http.Request) {
	var in vacationInput
	if err := decodeJSON(r, &in); err != nil {
		badRequest(w, err)
		return
	}
	id, ok := parseUUID(chi.URLParam(r, "vacationID"))
	if !ok {
		notFound(w, "Vacation period")
		return
	}
	userID := userFrom(r.Context()).ID
	v, err := a.store.GetVacationPeriod(r.Context(), store.GetVacationPeriodParams{ID: id, UserID: userID})
	if store.IsNotFound(err) {
		notFound(w, "Vacation period")
		return
	}
	if err != nil {
		a.internal(w, r, "load vacation", err)
		return
	}
	f := vacationFields{label: v.Label, start: dateOf(v.StartDate), end: dateOf(v.EndDate)}
	if err := in.apply(&f); err != nil {
		badRequest(w, err)
		return
	}
	updated, err := a.store.UpdateVacationPeriod(r.Context(), store.UpdateVacationPeriodParams{
		ID: v.ID, UserID: userID, Label: f.label,
		StartDate: f.start.Midnight(time.UTC), EndDate: f.end.Midnight(time.UTC),
	})
	if store.IsNotFound(err) {
		notFound(w, "Vacation period")
		return
	}
	if err != nil {
		a.internal(w, r, "update vacation", err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"vacation": toVacationDTO(updated)})
}

// dateOf converts a scanned Postgres date (midnight UTC) to a rules.Date.
func dateOf(t time.Time) rules.Date {
	y, m, d := t.UTC().Date()
	return rules.NewDate(y, m, d)
}

// DELETE /api/vacations/{vacationID}
func (a *api) deleteVacation(w http.ResponseWriter, r *http.Request) {
	id, ok := parseUUID(chi.URLParam(r, "vacationID"))
	if !ok {
		notFound(w, "Vacation period")
		return
	}
	n, err := a.store.DeleteVacationPeriod(r.Context(), store.DeleteVacationPeriodParams{ID: id, UserID: userFrom(r.Context()).ID})
	if err != nil {
		a.internal(w, r, "delete vacation", err)
		return
	}
	if n == 0 {
		notFound(w, "Vacation period")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
