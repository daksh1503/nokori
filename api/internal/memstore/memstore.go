// Package memstore is a store.Store in memory: the data layer of the demo that
// runs in a visitor's browser (SPEC §9.4). It behaves like Postgres with
// Nokori's migrations as far as the API can tell: the same order of rows, the
// same scoping by user, and the same foreign-key and overlap errors. The API's
// own tests run against both (internal/http/memory_test.go).
//
// CHECK constraints are left out: the API validates every value before it
// saves it. A Store is for one caller at a time.
package memstore

import (
	"bytes"
	"cmp"
	"context"
	"crypto/rand"
	"fmt"
	"slices"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/daksh1503/nokori/api/internal/store"
)

// Postgres error codes that the API looks for.
const (
	foreignKeyViolation = "23503"
	exclusionViolation  = "23P01"
)

// tables holds every row, in the order they were created.
type tables struct {
	users     []store.User
	sessions  []store.Session
	limits    []store.LimitSetting
	jobs      []store.Job
	branches  []store.Branch
	shifts    []store.Shift
	vacations []store.VacationPeriod
}

// Store keeps every table in memory.
type Store struct {
	tables
	now func() time.Time
}

var _ store.Store = (*Store)(nil)

// New returns an empty store. now gives the time for created_at and updated_at.
func New(now func() time.Time) *Store { return &Store{now: now} }

// InTx runs fn and puts every table back if it fails.
func (s *Store) InTx(_ context.Context, fn func(q store.Querier) error) error {
	before := tables{
		users: slices.Clone(s.users), sessions: slices.Clone(s.sessions), limits: slices.Clone(s.limits),
		jobs: slices.Clone(s.jobs), branches: slices.Clone(s.branches),
		shifts: slices.Clone(s.shifts), vacations: slices.Clone(s.vacations),
	}
	if err := fn(s); err != nil {
		s.tables = before
		return err
	}
	return nil
}

// newID returns a random (version 4) UUID.
func newID() (pgtype.UUID, error) {
	id := pgtype.UUID{Valid: true}
	if _, err := rand.Read(id.Bytes[:]); err != nil {
		return pgtype.UUID{}, fmt.Errorf("generate id: %w", err)
	}
	id.Bytes[6] = id.Bytes[6]&0x0f | 0x40
	id.Bytes[8] = id.Bytes[8]&0x3f | 0x80
	return id, nil
}

func violation(code, constraint string) error {
	return &pgconn.PgError{Severity: "ERROR", Code: code, ConstraintName: constraint, Message: "violates " + constraint}
}

// first returns the row that matches, or pgx.ErrNoRows like a query would.
func first[T any](rows []T, match func(*T) bool) (*T, error) {
	for i := range rows {
		if match(&rows[i]) {
			return &rows[i], nil
		}
	}
	return nil, pgx.ErrNoRows
}

// one is first for a query that only reads: it returns a copy of the row.
func one[T any](rows []T, match func(*T) bool) (T, error) {
	row, err := first(rows, match)
	if err != nil {
		var none T
		return none, err
	}
	return *row, nil
}

func all[T any](rows []T, match func(*T) bool, order func(a, b T) int) []T {
	var found []T
	for i := range rows {
		if match(&rows[i]) {
			found = append(found, rows[i])
		}
	}
	slices.SortStableFunc(found, order)
	return found
}

// remove deletes the rows that match and returns how many there were.
func remove[T any](rows *[]T, match func(*T) bool) int64 {
	before := len(*rows)
	*rows = slices.DeleteFunc(*rows, func(row T) bool { return match(&row) })
	return int64(before - len(*rows))
}

func byID(a, b pgtype.UUID) int { return bytes.Compare(a.Bytes[:], b.Bytes[:]) }

// archivedLast orders like SQL's "ORDER BY archived": false before true.
func archivedLast(a, b bool) int {
	switch {
	case a == b:
		return 0
	case b:
		return -1
	default:
		return 1
	}
}

// --- users and sessions ---

func (s *Store) addUser(u store.User) (store.User, error) {
	id, err := newID()
	if err != nil {
		return store.User{}, err
	}
	u.ID, u.UpdatedAt = id, s.now()
	u.Locale, u.Timezone, u.PermitStatus = "en", "Asia/Tokyo", "comprehensive"
	s.users = append(s.users, u)
	return u, nil
}

// UpsertGoogleUser finds or creates the user of a Google account.
func (s *Store) UpsertGoogleUser(_ context.Context, p store.UpsertGoogleUserParams) (store.User, error) {
	u, err := first(s.users, func(u *store.User) bool { return u.GoogleSub != nil && *u.GoogleSub == *p.GoogleSub })
	if err != nil {
		return s.addUser(store.User{GoogleSub: p.GoogleSub, Email: p.Email, DisplayName: p.DisplayName, CreatedAt: s.now()})
	}
	u.Email, u.UpdatedAt = p.Email, s.now()
	return *u, nil
}

// CreateDemoUser creates a demo user.
func (s *Store) CreateDemoUser(_ context.Context, p store.CreateDemoUserParams) (store.User, error) {
	return s.addUser(store.User{IsDemo: true, DisplayName: p.DisplayName, CreatedAt: p.CreatedAt})
}

// GetUser returns a user by id.
func (s *Store) GetUser(_ context.Context, id pgtype.UUID) (store.User, error) {
	return one(s.users, func(u *store.User) bool { return u.ID == id })
}

// UpdateUserProfile saves a user's profile.
func (s *Store) UpdateUserProfile(_ context.Context, p store.UpdateUserProfileParams) (store.User, error) {
	u, err := first(s.users, func(u *store.User) bool { return u.ID == p.ID })
	if err != nil {
		return store.User{}, err
	}
	u.DisplayName, u.Locale, u.Timezone, u.PermitStatus = p.DisplayName, p.Locale, p.Timezone, p.PermitStatus
	u.UpdatedAt = s.now()
	return *u, nil
}

// DeleteExpiredDemoUsers deletes old demo users with everything they own.
func (s *Store) DeleteExpiredDemoUsers(_ context.Context, createdBefore time.Time) (int64, error) {
	gone := map[pgtype.UUID]bool{}
	n := remove(&s.users, func(u *store.User) bool {
		old := u.IsDemo && u.CreatedAt.Before(createdBefore)
		if old {
			gone[u.ID] = true
		}
		return old
	})
	remove(&s.sessions, func(x *store.Session) bool { return gone[x.UserID] })
	remove(&s.limits, func(x *store.LimitSetting) bool { return gone[x.UserID] })
	remove(&s.jobs, func(x *store.Job) bool { return gone[x.UserID] })
	remove(&s.branches, func(x *store.Branch) bool { return gone[x.UserID] })
	remove(&s.shifts, func(x *store.Shift) bool { return gone[x.UserID] })
	remove(&s.vacations, func(x *store.VacationPeriod) bool { return gone[x.UserID] })
	return n, nil
}

// CreateSession saves a session.
func (s *Store) CreateSession(_ context.Context, p store.CreateSessionParams) error {
	id, err := newID()
	if err != nil {
		return err
	}
	s.sessions = append(s.sessions, store.Session{
		ID: id, UserID: p.UserID, TokenHash: p.TokenHash, CreatedAt: s.now(), ExpiresAt: p.ExpiresAt,
	})
	return nil
}

// GetSessionUser returns the user of a session that has not expired.
func (s *Store) GetSessionUser(ctx context.Context, p store.GetSessionUserParams) (store.GetSessionUserRow, error) {
	session, err := one(s.sessions, func(x *store.Session) bool {
		return bytes.Equal(x.TokenHash, p.TokenHash) && x.ExpiresAt.After(p.Now)
	})
	if err != nil {
		return store.GetSessionUserRow{}, err
	}
	user, err := s.GetUser(ctx, session.UserID)
	return store.GetSessionUserRow{User: user, SessionExpiresAt: session.ExpiresAt}, err
}

// DeleteSession ends a session.
func (s *Store) DeleteSession(_ context.Context, tokenHash []byte) error {
	remove(&s.sessions, func(x *store.Session) bool { return bytes.Equal(x.TokenHash, tokenHash) })
	return nil
}

// DeleteExpiredSessions deletes sessions that can no longer be used.
func (s *Store) DeleteExpiredSessions(_ context.Context, now time.Time) (int64, error) {
	return remove(&s.sessions, func(x *store.Session) bool { return !x.ExpiresAt.After(now) }), nil
}

// --- limit settings ---

// CreateDefaultLimitSettings saves the defaults (Safe mode) unless there are settings.
func (s *Store) CreateDefaultLimitSettings(ctx context.Context, userID pgtype.UUID) error {
	if _, err := s.GetLimitSettings(ctx, userID); err == nil {
		return nil
	}
	now := s.now()
	// The defaults of the limit_settings table (migration 000001).
	s.limits = append(s.limits, store.LimitSetting{
		UserID: userID, Mode: "safe", ClassWindowCapMinutes: 1680, VacationWindowCapMinutes: 2400,
		VacationDailyCapMinutes: 480, SafetyBufferMinutes: 90, CreatedAt: now, UpdatedAt: now,
	})
	return nil
}

// GetLimitSettings returns a user's settings.
func (s *Store) GetLimitSettings(_ context.Context, userID pgtype.UUID) (store.LimitSetting, error) {
	return one(s.limits, func(x *store.LimitSetting) bool { return x.UserID == userID })
}

// UpsertLimitSettings saves a user's settings.
func (s *Store) UpsertLimitSettings(ctx context.Context, p store.UpsertLimitSettingsParams) (store.LimitSetting, error) {
	if err := s.CreateDefaultLimitSettings(ctx, p.UserID); err != nil {
		return store.LimitSetting{}, err
	}
	x, err := first(s.limits, func(x *store.LimitSetting) bool { return x.UserID == p.UserID })
	if err != nil {
		return store.LimitSetting{}, err
	}
	x.Mode, x.ClassWindowCapMinutes, x.VacationWindowCapMinutes = p.Mode, p.ClassWindowCapMinutes, p.VacationWindowCapMinutes
	x.VacationDailyCapMinutes, x.SafetyBufferMinutes, x.UpdatedAt = p.VacationDailyCapMinutes, p.SafetyBufferMinutes, s.now()
	return *x, nil
}

// --- jobs ---

func ownJob(id, userID pgtype.UUID) func(*store.Job) bool {
	return func(j *store.Job) bool { return j.ID == id && j.UserID == userID }
}

// ListJobs returns a user's jobs, archived ones last.
func (s *Store) ListJobs(_ context.Context, userID pgtype.UUID) ([]store.Job, error) {
	return all(s.jobs, func(j *store.Job) bool { return j.UserID == userID }, func(a, b store.Job) int {
		return cmp.Or(archivedLast(a.Archived, b.Archived), a.CreatedAt.Compare(b.CreatedAt), cmp.Compare(a.Name, b.Name), byID(a.ID, b.ID))
	}), nil
}

// GetJob returns one of the user's jobs.
func (s *Store) GetJob(_ context.Context, p store.GetJobParams) (store.Job, error) {
	return one(s.jobs, ownJob(p.ID, p.UserID))
}

// CreateJob saves a new job.
func (s *Store) CreateJob(_ context.Context, p store.CreateJobParams) (store.Job, error) {
	id, err := newID()
	if err != nil {
		return store.Job{}, err
	}
	now := s.now()
	j := store.Job{
		ID: id, UserID: p.UserID, Name: p.Name, Color: p.Color, HourlyWageYen: p.HourlyWageYen,
		TransportYenPerShift: p.TransportYenPerShift, PayPeriodCloseDay: p.PayPeriodCloseDay, CreatedAt: now, UpdatedAt: now,
	}
	s.jobs = append(s.jobs, j)
	return j, nil
}

// UpdateJob saves one of the user's jobs.
func (s *Store) UpdateJob(_ context.Context, p store.UpdateJobParams) (store.Job, error) {
	j, err := first(s.jobs, ownJob(p.ID, p.UserID))
	if err != nil {
		return store.Job{}, err
	}
	j.Name, j.Color, j.HourlyWageYen, j.TransportYenPerShift = p.Name, p.Color, p.HourlyWageYen, p.TransportYenPerShift
	j.PayPeriodCloseDay, j.Archived, j.UpdatedAt = p.PayPeriodCloseDay, p.Archived, s.now()
	return *j, nil
}

// DeleteJob deletes a job with its branches. A job that has shifts is refused.
func (s *Store) DeleteJob(ctx context.Context, p store.DeleteJobParams) (int64, error) {
	if _, err := s.GetJob(ctx, store.GetJobParams(p)); err != nil {
		return 0, nil //nolint:nilerr // like SQL: nothing matched, nothing deleted
	}
	if has, _ := s.JobHasShifts(ctx, store.JobHasShiftsParams{JobID: p.ID, UserID: p.UserID}); has {
		return 0, violation(foreignKeyViolation, "shifts_job_id_user_id_fkey")
	}
	remove(&s.branches, func(b *store.Branch) bool { return b.JobID == p.ID })
	return remove(&s.jobs, ownJob(p.ID, p.UserID)), nil
}

// JobHasShifts reports whether a job has any shift.
func (s *Store) JobHasShifts(_ context.Context, p store.JobHasShiftsParams) (bool, error) {
	return slices.ContainsFunc(s.shifts, func(x store.Shift) bool { return x.JobID == p.JobID && x.UserID == p.UserID }), nil
}

// --- branches ---

func ownBranch(id, jobID, userID pgtype.UUID) func(*store.Branch) bool {
	return func(b *store.Branch) bool { return b.ID == id && b.JobID == jobID && b.UserID == userID }
}

// ListBranches returns a job's branches, archived ones last.
func (s *Store) ListBranches(_ context.Context, p store.ListBranchesParams) ([]store.Branch, error) {
	mine := func(b *store.Branch) bool { return b.JobID == p.JobID && b.UserID == p.UserID }
	return all(s.branches, mine, func(a, b store.Branch) int {
		return cmp.Or(archivedLast(a.Archived, b.Archived), a.CreatedAt.Compare(b.CreatedAt), cmp.Compare(a.Name, b.Name), byID(a.ID, b.ID))
	}), nil
}

// GetBranch returns one branch of the user's job.
func (s *Store) GetBranch(_ context.Context, p store.GetBranchParams) (store.Branch, error) {
	return one(s.branches, ownBranch(p.ID, p.JobID, p.UserID))
}

// CreateBranch saves a new branch. The job must be the user's.
func (s *Store) CreateBranch(ctx context.Context, p store.CreateBranchParams) (store.Branch, error) {
	if _, err := s.GetJob(ctx, store.GetJobParams{ID: p.JobID, UserID: p.UserID}); err != nil {
		return store.Branch{}, violation(foreignKeyViolation, "branches_job_id_user_id_fkey")
	}
	id, err := newID()
	if err != nil {
		return store.Branch{}, err
	}
	now := s.now()
	b := store.Branch{
		ID: id, JobID: p.JobID, UserID: p.UserID, Name: p.Name, Address: p.Address,
		HourlyWageYen: p.HourlyWageYen, CreatedAt: now, UpdatedAt: now,
	}
	s.branches = append(s.branches, b)
	return b, nil
}

// UpdateBranch saves one branch of the user's job.
func (s *Store) UpdateBranch(_ context.Context, p store.UpdateBranchParams) (store.Branch, error) {
	b, err := first(s.branches, ownBranch(p.ID, p.JobID, p.UserID))
	if err != nil {
		return store.Branch{}, err
	}
	b.Name, b.Address, b.HourlyWageYen, b.Archived, b.UpdatedAt = p.Name, p.Address, p.HourlyWageYen, p.Archived, s.now()
	return *b, nil
}

// DeleteBranch deletes a branch. Its shifts stay, without a branch.
func (s *Store) DeleteBranch(_ context.Context, p store.DeleteBranchParams) (int64, error) {
	n := remove(&s.branches, ownBranch(p.ID, p.JobID, p.UserID))
	if n > 0 {
		for i := range s.shifts {
			if s.shifts[i].BranchID == p.ID {
				s.shifts[i].BranchID = pgtype.UUID{}
			}
		}
	}
	return n, nil
}

// --- shifts ---

func ownShift(id, userID pgtype.UUID) func(*store.Shift) bool {
	return func(x *store.Shift) bool { return x.ID == id && x.UserID == userID }
}

func byStart(a, b store.Shift) int { return cmp.Or(a.StartAt.Compare(b.StartAt), byID(a.ID, b.ID)) }

// ListShifts returns the shifts that overlap [RangeStart, RangeEnd).
func (s *Store) ListShifts(_ context.Context, p store.ListShiftsParams) ([]store.Shift, error) {
	return all(s.shifts, func(x *store.Shift) bool {
		return x.UserID == p.UserID && x.StartAt.Before(p.RangeEnd) && x.EndAt.After(p.RangeStart)
	}, byStart), nil
}

// GetShift returns one of the user's shifts.
func (s *Store) GetShift(_ context.Context, p store.GetShiftParams) (store.Shift, error) {
	return one(s.shifts, ownShift(p.ID, p.UserID))
}

// OverlappingShifts returns the shifts at the same time, except ExcludeID.
func (s *Store) OverlappingShifts(_ context.Context, p store.OverlappingShiftsParams) ([]store.Shift, error) {
	return all(s.shifts, func(x *store.Shift) bool {
		return x.UserID == p.UserID && (!p.ExcludeID.Valid || x.ID != p.ExcludeID) &&
			x.StartAt.Before(p.EndAt) && x.EndAt.After(p.StartAt)
	}, byStart), nil
}

// allowShift refuses what the constraints of the shifts table refuse.
func (s *Store) allowShift(ctx context.Context, x store.Shift) error {
	if _, err := s.GetJob(ctx, store.GetJobParams{ID: x.JobID, UserID: x.UserID}); err != nil {
		return violation(foreignKeyViolation, "shifts_job_id_user_id_fkey")
	}
	if x.BranchID.Valid {
		if _, err := s.GetBranch(ctx, store.GetBranchParams{ID: x.BranchID, JobID: x.JobID, UserID: x.UserID}); err != nil {
			return violation(foreignKeyViolation, "shifts_branch_id_job_id_fkey")
		}
	}
	same, err := s.OverlappingShifts(ctx, store.OverlappingShiftsParams{UserID: x.UserID, ExcludeID: x.ID, StartAt: x.StartAt, EndAt: x.EndAt})
	if err != nil {
		return err
	}
	if len(same) > 0 {
		return violation(exclusionViolation, "shifts_no_overlap")
	}
	return nil
}

// CreateShift saves a new shift.
func (s *Store) CreateShift(ctx context.Context, p store.CreateShiftParams) (store.Shift, error) {
	id, err := newID()
	if err != nil {
		return store.Shift{}, err
	}
	now := s.now()
	x := store.Shift{
		ID: id, UserID: p.UserID, JobID: p.JobID, BranchID: p.BranchID, StartAt: p.StartAt, EndAt: p.EndAt,
		BreakMinutes: p.BreakMinutes, Source: p.Source, Note: p.Note, CreatedAt: now, UpdatedAt: now,
	}
	if err := s.allowShift(ctx, x); err != nil {
		return store.Shift{}, err
	}
	s.shifts = append(s.shifts, x)
	return x, nil
}

// UpdateShift saves one of the user's shifts.
func (s *Store) UpdateShift(ctx context.Context, p store.UpdateShiftParams) (store.Shift, error) {
	old, err := first(s.shifts, ownShift(p.ID, p.UserID))
	if err != nil {
		return store.Shift{}, err
	}
	x := *old
	x.JobID, x.BranchID, x.StartAt, x.EndAt = p.JobID, p.BranchID, p.StartAt, p.EndAt
	x.BreakMinutes, x.Note, x.UpdatedAt = p.BreakMinutes, p.Note, s.now()
	if err := s.allowShift(ctx, x); err != nil {
		return store.Shift{}, err
	}
	*old = x
	return x, nil
}

// DeleteShift deletes one of the user's shifts.
func (s *Store) DeleteShift(_ context.Context, p store.DeleteShiftParams) (int64, error) {
	return remove(&s.shifts, ownShift(p.ID, p.UserID)), nil
}

// --- vacations ---

func ownVacation(id, userID pgtype.UUID) func(*store.VacationPeriod) bool {
	return func(v *store.VacationPeriod) bool { return v.ID == id && v.UserID == userID }
}

// ListVacationPeriods returns a user's vacations by start date.
func (s *Store) ListVacationPeriods(_ context.Context, userID pgtype.UUID) ([]store.VacationPeriod, error) {
	return all(s.vacations, func(v *store.VacationPeriod) bool { return v.UserID == userID }, func(a, b store.VacationPeriod) int {
		return cmp.Or(a.StartDate.Compare(b.StartDate), byID(a.ID, b.ID))
	}), nil
}

// GetVacationPeriod returns one of the user's vacations.
func (s *Store) GetVacationPeriod(_ context.Context, p store.GetVacationPeriodParams) (store.VacationPeriod, error) {
	return one(s.vacations, ownVacation(p.ID, p.UserID))
}

// CreateVacationPeriod saves a new vacation.
func (s *Store) CreateVacationPeriod(_ context.Context, p store.CreateVacationPeriodParams) (store.VacationPeriod, error) {
	id, err := newID()
	if err != nil {
		return store.VacationPeriod{}, err
	}
	now := s.now()
	v := store.VacationPeriod{ID: id, UserID: p.UserID, Label: p.Label, StartDate: p.StartDate, EndDate: p.EndDate, CreatedAt: now, UpdatedAt: now}
	s.vacations = append(s.vacations, v)
	return v, nil
}

// UpdateVacationPeriod saves one of the user's vacations.
func (s *Store) UpdateVacationPeriod(_ context.Context, p store.UpdateVacationPeriodParams) (store.VacationPeriod, error) {
	v, err := first(s.vacations, ownVacation(p.ID, p.UserID))
	if err != nil {
		return store.VacationPeriod{}, err
	}
	v.Label, v.StartDate, v.EndDate, v.UpdatedAt = p.Label, p.StartDate, p.EndDate, s.now()
	return *v, nil
}

// DeleteVacationPeriod deletes one of the user's vacations.
func (s *Store) DeleteVacationPeriod(_ context.Context, p store.DeleteVacationPeriodParams) (int64, error) {
	return remove(&s.vacations, ownVacation(p.ID, p.UserID)), nil
}
