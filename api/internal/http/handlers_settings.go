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

// POST /api/vacations {label?, startDate, endDate}: dates are inclusive Tokyo days.
func (a *api) createVacation(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Label     string `json:"label"`
		StartDate string `json:"startDate"`
		EndDate   string `json:"endDate"`
	}
	if err := decodeJSON(r, &body); err != nil {
		badRequest(w, err)
		return
	}
	label := strings.TrimSpace(body.Label)
	if utf8.RuneCountInString(label) > maxNameRunes {
		badRequest(w, invalid("label", "Use at most %d characters.", maxNameRunes))
		return
	}
	start, err1 := rules.ParseDate(body.StartDate)
	end, err2 := rules.ParseDate(body.EndDate)
	if err1 != nil || err2 != nil {
		badRequest(w, invalid("dates", "Send startDate and endDate as dates like 2027-02-01."))
		return
	}
	if err := (rules.VacationPeriod{Start: start, End: end}).Validate(); err != nil {
		badRequest(w, invalid("dates", "The vacation must end on or after the day it starts."))
		return
	}
	if days := end.DaysSince(start) + 1; days > maxVacationDays { // both dates are included
		badRequest(w, invalid("dates", "A vacation period can be at most %d days.", maxVacationDays))
		return
	}
	v, err := a.store.CreateVacationPeriod(r.Context(), store.CreateVacationPeriodParams{
		UserID: userFrom(r.Context()).ID, Label: label,
		StartDate: start.Midnight(time.UTC), EndDate: end.Midnight(time.UTC),
	})
	if err != nil {
		a.internal(w, r, "create vacation", err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"vacation": toVacationDTO(v)})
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
