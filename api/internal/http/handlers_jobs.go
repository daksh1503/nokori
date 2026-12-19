package http

import (
	"net/http"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/daksh1503/nokori/api/internal/store"
)

const (
	maxNameRunes    = 100
	maxAddressRunes = 300
	maxYen          = 100_000
)

var colorPattern = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

type jobDTO struct {
	ID                   string    `json:"id"`
	Name                 string    `json:"name"`
	Color                string    `json:"color"`
	HourlyWageYen        int32     `json:"hourlyWageYen"`
	TransportYenPerShift int32     `json:"transportYenPerShift"`
	PayPeriodCloseDay    *int16    `json:"payPeriodCloseDay"`
	Archived             bool      `json:"archived"`
	CreatedAt            time.Time `json:"createdAt"`
	UpdatedAt            time.Time `json:"updatedAt"`
}

func toJobDTO(j store.Job) jobDTO {
	return jobDTO{
		ID: uuidString(j.ID), Name: j.Name, Color: j.Color, HourlyWageYen: j.HourlyWageYen,
		TransportYenPerShift: j.TransportYenPerShift, PayPeriodCloseDay: j.PayPeriodCloseDay,
		Archived: j.Archived, CreatedAt: j.CreatedAt.UTC(), UpdatedAt: j.UpdatedAt.UTC(),
	}
}

type branchDTO struct {
	ID            string    `json:"id"`
	JobID         string    `json:"jobId"`
	Name          string    `json:"name"`
	Address       *string   `json:"address"`
	HourlyWageYen *int32    `json:"hourlyWageYen"`
	Archived      bool      `json:"archived"`
	CreatedAt     time.Time `json:"createdAt"`
	UpdatedAt     time.Time `json:"updatedAt"`
}

func toBranchDTO(b store.Branch) branchDTO {
	return branchDTO{
		ID: uuidString(b.ID), JobID: uuidString(b.JobID), Name: b.Name, Address: b.Address,
		HourlyWageYen: b.HourlyWageYen, Archived: b.Archived, CreatedAt: b.CreatedAt.UTC(), UpdatedAt: b.UpdatedAt.UTC(),
	}
}

// jobInput is the body of POST and PATCH /api/jobs.
type jobInput struct {
	Name                 optional[string] `json:"name"`
	Color                optional[string] `json:"color"`
	HourlyWageYen        optional[int32]  `json:"hourlyWageYen"`
	TransportYenPerShift optional[int32]  `json:"transportYenPerShift"`
	PayPeriodCloseDay    optional[int16]  `json:"payPeriodCloseDay"`
	Archived             optional[bool]   `json:"archived"`
}

// apply validates in and copies the fields that were sent onto j.
func (in jobInput) apply(j *store.Job) error {
	if in.Name.Set {
		name, err := cleanName("name", in.Name)
		if err != nil {
			return err
		}
		j.Name = name
	}
	if in.Color.Set {
		if in.Color.Null || !colorPattern.MatchString(in.Color.Value) {
			return invalid("color", "Use a hex colour like #0F766E.")
		}
		j.Color = strings.ToUpper(in.Color.Value)
	}
	if in.HourlyWageYen.Set {
		if in.HourlyWageYen.Null || in.HourlyWageYen.Value < 0 || in.HourlyWageYen.Value > maxYen {
			return invalid("hourlyWageYen", "Use a wage from 0 to %d yen.", maxYen)
		}
		j.HourlyWageYen = in.HourlyWageYen.Value
	}
	if in.TransportYenPerShift.Set {
		if in.TransportYenPerShift.Null || in.TransportYenPerShift.Value < 0 || in.TransportYenPerShift.Value > maxYen {
			return invalid("transportYenPerShift", "Use an amount from 0 to %d yen.", maxYen)
		}
		j.TransportYenPerShift = in.TransportYenPerShift.Value
	}
	if in.PayPeriodCloseDay.Set {
		if in.PayPeriodCloseDay.Null {
			j.PayPeriodCloseDay = nil
		} else if d := in.PayPeriodCloseDay.Value; d < 1 || d > 31 {
			return invalid("payPeriodCloseDay", "Use a day from 1 to 31.")
		} else {
			j.PayPeriodCloseDay = &d
		}
	}
	if in.Archived.Set {
		if in.Archived.Null {
			return invalid("archived", "Use true or false.")
		}
		j.Archived = in.Archived.Value
	}
	return nil
}

func cleanName(field string, o optional[string]) (string, error) {
	name := strings.TrimSpace(o.Value)
	if o.Null || name == "" || utf8.RuneCountInString(name) > maxNameRunes {
		return "", invalid(field, "Use 1 to %d characters.", maxNameRunes)
	}
	return name, nil
}

// GET /api/jobs
func (a *api) listJobs(w http.ResponseWriter, r *http.Request) {
	jobs, err := a.store.ListJobs(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		a.internal(w, r, "list jobs", err)
		return
	}
	out := make([]jobDTO, 0, len(jobs))
	for _, j := range jobs {
		out = append(out, toJobDTO(j))
	}
	writeJSON(w, http.StatusOK, map[string]any{"jobs": out})
}

// POST /api/jobs {name, color, hourlyWageYen, transportYenPerShift?, payPeriodCloseDay?}
func (a *api) createJob(w http.ResponseWriter, r *http.Request) {
	var in jobInput
	if err := decodeJSON(r, &in); err != nil {
		badRequest(w, err)
		return
	}
	for _, f := range []struct {
		name string
		set  bool
	}{{"name", in.Name.Set}, {"color", in.Color.Set}, {"hourlyWageYen", in.HourlyWageYen.Set}} {
		if !f.set {
			badRequest(w, invalid(f.name, "This field is required."))
			return
		}
	}
	var j store.Job
	if err := in.apply(&j); err != nil {
		badRequest(w, err)
		return
	}
	if j.Archived {
		badRequest(w, invalid("archived", "A new job cannot be archived."))
		return
	}
	job, err := a.store.CreateJob(r.Context(), store.CreateJobParams{
		UserID: userFrom(r.Context()).ID, Name: j.Name, Color: j.Color, HourlyWageYen: j.HourlyWageYen,
		TransportYenPerShift: j.TransportYenPerShift, PayPeriodCloseDay: j.PayPeriodCloseDay,
	})
	if err != nil {
		a.internal(w, r, "create job", err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"job": toJobDTO(job)})
}

// loadJob reads the {jobID} path parameter and the job, scoped to the user.
// It writes a 404 and returns false if the job is missing or someone else's.
func (a *api) loadJob(w http.ResponseWriter, r *http.Request) (store.Job, bool) {
	id, ok := parseUUID(chi.URLParam(r, "jobID"))
	if !ok {
		notFound(w, "Job")
		return store.Job{}, false
	}
	job, err := a.store.GetJob(r.Context(), store.GetJobParams{ID: id, UserID: userFrom(r.Context()).ID})
	if store.IsNotFound(err) {
		notFound(w, "Job")
		return store.Job{}, false
	}
	if err != nil {
		a.internal(w, r, "load job", err)
		return store.Job{}, false
	}
	return job, true
}

// GET /api/jobs/{jobID}
func (a *api) getJob(w http.ResponseWriter, r *http.Request) {
	if job, ok := a.loadJob(w, r); ok {
		writeJSON(w, http.StatusOK, map[string]any{"job": toJobDTO(job)})
	}
}

// PATCH /api/jobs/{jobID}
func (a *api) patchJob(w http.ResponseWriter, r *http.Request) {
	var in jobInput
	if err := decodeJSON(r, &in); err != nil {
		badRequest(w, err)
		return
	}
	job, ok := a.loadJob(w, r)
	if !ok {
		return
	}
	if err := in.apply(&job); err != nil {
		badRequest(w, err)
		return
	}
	updated, err := a.store.UpdateJob(r.Context(), store.UpdateJobParams{
		ID: job.ID, UserID: job.UserID, Name: job.Name, Color: job.Color, HourlyWageYen: job.HourlyWageYen,
		TransportYenPerShift: job.TransportYenPerShift, PayPeriodCloseDay: job.PayPeriodCloseDay, Archived: job.Archived,
	})
	if store.IsNotFound(err) {
		notFound(w, "Job")
		return
	}
	if err != nil {
		a.internal(w, r, "update job", err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"job": toJobDTO(updated)})
}

// DELETE /api/jobs/{jobID}: refused with 409 while the job has shifts, so
// worked hours never silently drop out of the limit calculation. Archive the
// job instead.
func (a *api) deleteJob(w http.ResponseWriter, r *http.Request) {
	job, ok := a.loadJob(w, r)
	if !ok {
		return
	}
	has, err := a.store.JobHasShifts(r.Context(), store.JobHasShiftsParams{JobID: job.ID, UserID: job.UserID})
	if err != nil {
		a.internal(w, r, "check job shifts", err)
		return
	}
	if has {
		writeError(w, http.StatusConflict, "job_has_shifts", "This job has shifts. Archive it instead, so its hours still count.")
		return
	}
	n, err := a.store.DeleteJob(r.Context(), store.DeleteJobParams{ID: job.ID, UserID: job.UserID})
	if store.IsForeignKeyViolation(err) { // a shift was added in between
		writeError(w, http.StatusConflict, "job_has_shifts", "This job has shifts. Archive it instead, so its hours still count.")
		return
	}
	if err != nil {
		a.internal(w, r, "delete job", err)
		return
	}
	if n == 0 {
		notFound(w, "Job")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// branchInput is the body of POST and PATCH /api/jobs/{jobID}/branches.
type branchInput struct {
	Name          optional[string] `json:"name"`
	Address       optional[string] `json:"address"`
	HourlyWageYen optional[int32]  `json:"hourlyWageYen"`
	Archived      optional[bool]   `json:"archived"`
}

func (in branchInput) apply(b *store.Branch) error {
	if in.Name.Set {
		name, err := cleanName("name", in.Name)
		if err != nil {
			return err
		}
		b.Name = name
	}
	if in.Address.Set {
		addr := strings.TrimSpace(in.Address.Value)
		switch {
		case in.Address.Null || addr == "":
			b.Address = nil
		case utf8.RuneCountInString(addr) > maxAddressRunes:
			return invalid("address", "Use at most %d characters.", maxAddressRunes)
		default:
			b.Address = &addr
		}
	}
	if in.HourlyWageYen.Set {
		if in.HourlyWageYen.Null {
			b.HourlyWageYen = nil
		} else if v := in.HourlyWageYen.Value; v < 0 || v > maxYen {
			return invalid("hourlyWageYen", "Use a wage from 0 to %d yen, or null to use the job's wage.", maxYen)
		} else {
			b.HourlyWageYen = &v
		}
	}
	if in.Archived.Set {
		if in.Archived.Null {
			return invalid("archived", "Use true or false.")
		}
		b.Archived = in.Archived.Value
	}
	return nil
}

// GET /api/jobs/{jobID}/branches
func (a *api) listBranches(w http.ResponseWriter, r *http.Request) {
	job, ok := a.loadJob(w, r)
	if !ok {
		return
	}
	branches, err := a.store.ListBranches(r.Context(), store.ListBranchesParams{JobID: job.ID, UserID: job.UserID})
	if err != nil {
		a.internal(w, r, "list branches", err)
		return
	}
	out := make([]branchDTO, 0, len(branches))
	for _, b := range branches {
		out = append(out, toBranchDTO(b))
	}
	writeJSON(w, http.StatusOK, map[string]any{"branches": out})
}

// POST /api/jobs/{jobID}/branches {name, address?, hourlyWageYen?}
func (a *api) createBranch(w http.ResponseWriter, r *http.Request) {
	var in branchInput
	if err := decodeJSON(r, &in); err != nil {
		badRequest(w, err)
		return
	}
	if !in.Name.Set {
		badRequest(w, invalid("name", "This field is required."))
		return
	}
	var b store.Branch
	if err := in.apply(&b); err != nil {
		badRequest(w, err)
		return
	}
	job, ok := a.loadJob(w, r)
	if !ok {
		return
	}
	created, err := a.store.CreateBranch(r.Context(), store.CreateBranchParams{
		JobID: job.ID, UserID: job.UserID, Name: b.Name, Address: b.Address, HourlyWageYen: b.HourlyWageYen,
	})
	if store.IsForeignKeyViolation(err) { // job deleted in between
		notFound(w, "Job")
		return
	}
	if err != nil {
		a.internal(w, r, "create branch", err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"branch": toBranchDTO(created)})
}

func (a *api) loadBranch(w http.ResponseWriter, r *http.Request) (store.Branch, bool) {
	jobID, ok1 := parseUUID(chi.URLParam(r, "jobID"))
	id, ok2 := parseUUID(chi.URLParam(r, "branchID"))
	if !ok1 || !ok2 {
		notFound(w, "Branch")
		return store.Branch{}, false
	}
	b, err := a.store.GetBranch(r.Context(), store.GetBranchParams{ID: id, JobID: jobID, UserID: userFrom(r.Context()).ID})
	if store.IsNotFound(err) {
		notFound(w, "Branch")
		return store.Branch{}, false
	}
	if err != nil {
		a.internal(w, r, "load branch", err)
		return store.Branch{}, false
	}
	return b, true
}

// PATCH /api/jobs/{jobID}/branches/{branchID}
func (a *api) patchBranch(w http.ResponseWriter, r *http.Request) {
	var in branchInput
	if err := decodeJSON(r, &in); err != nil {
		badRequest(w, err)
		return
	}
	b, ok := a.loadBranch(w, r)
	if !ok {
		return
	}
	if err := in.apply(&b); err != nil {
		badRequest(w, err)
		return
	}
	updated, err := a.store.UpdateBranch(r.Context(), store.UpdateBranchParams{
		ID: b.ID, JobID: b.JobID, UserID: b.UserID, Name: b.Name, Address: b.Address,
		HourlyWageYen: b.HourlyWageYen, Archived: b.Archived,
	})
	if store.IsNotFound(err) {
		notFound(w, "Branch")
		return
	}
	if err != nil {
		a.internal(w, r, "update branch", err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"branch": toBranchDTO(updated)})
}

// DELETE /api/jobs/{jobID}/branches/{branchID}: the branch's shifts are kept
// (their branch becomes empty) so no hours are lost.
func (a *api) deleteBranch(w http.ResponseWriter, r *http.Request) {
	b, ok := a.loadBranch(w, r)
	if !ok {
		return
	}
	n, err := a.store.DeleteBranch(r.Context(), store.DeleteBranchParams{ID: b.ID, JobID: b.JobID, UserID: b.UserID})
	if err != nil {
		a.internal(w, r, "delete branch", err)
		return
	}
	if n == 0 {
		notFound(w, "Branch")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ownedBranch checks branchID belongs to jobID and the user (nil id is fine).
func (a *api) ownedBranch(r *http.Request, jobID, branchID, userID pgtype.UUID) (bool, error) {
	if !branchID.Valid {
		return true, nil
	}
	_, err := a.store.GetBranch(r.Context(), store.GetBranchParams{ID: branchID, JobID: jobID, UserID: userID})
	if store.IsNotFound(err) {
		return false, nil
	}
	return err == nil, err
}
