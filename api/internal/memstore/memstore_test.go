package memstore

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/daksh1503/nokori/api/internal/store"
)

// These cover what the API checks itself before it asks the store, so its own
// tests (internal/http) never reach it: the last line of defence in Postgres.

type fixture struct {
	s        *Store
	user     store.User
	job      store.Job
	otherJob store.Job
	branch   store.Branch
	shift    store.Shift
}

func must[T any](v T, err error) T {
	if err != nil {
		panic(err)
	}
	return v
}

func at(hour, minute int) time.Time { return time.Date(2026, 12, 28, hour, minute, 0, 0, time.UTC) }

func newFixture() fixture {
	ctx := context.Background()
	s := New(func() time.Time { return at(0, 0) })
	u := must(s.CreateDemoUser(ctx, store.CreateDemoUserParams{DisplayName: "a", CreatedAt: at(0, 0)}))
	other := must(s.CreateDemoUser(ctx, store.CreateDemoUserParams{DisplayName: "b", CreatedAt: at(0, 0)}))
	j := must(s.CreateJob(ctx, store.CreateJobParams{UserID: u.ID, Name: "job"}))
	b := must(s.CreateBranch(ctx, store.CreateBranchParams{UserID: u.ID, JobID: j.ID, Name: "branch"}))
	return fixture{
		s: s, user: u, job: j, branch: b,
		otherJob: must(s.CreateJob(ctx, store.CreateJobParams{UserID: other.ID, Name: "theirs"})),
		shift: must(s.CreateShift(ctx, store.CreateShiftParams{
			UserID: u.ID, JobID: j.ID, BranchID: b.ID, StartAt: at(9, 0), EndAt: at(13, 0),
		})),
	}
}

func TestShiftConstraints(t *testing.T) {
	f := newFixture()
	secondJob := must(f.s.CreateJob(context.Background(), store.CreateJobParams{UserID: f.user.ID, Name: "second"}))
	tests := []struct {
		name string
		p    store.CreateShiftParams
		want func(error) bool
	}{
		{"touching the end", store.CreateShiftParams{JobID: f.job.ID, StartAt: at(13, 0), EndAt: at(14, 0)}, nil},
		{"touching the start", store.CreateShiftParams{JobID: f.job.ID, StartAt: at(8, 0), EndAt: at(9, 0)}, nil},
		{"one minute into the end", store.CreateShiftParams{JobID: f.job.ID, StartAt: at(12, 59), EndAt: at(14, 0)}, store.IsExclusionViolation},
		{"one minute into the start", store.CreateShiftParams{JobID: f.job.ID, StartAt: at(8, 0), EndAt: at(9, 1)}, store.IsExclusionViolation},
		{"another user's job", store.CreateShiftParams{JobID: f.otherJob.ID, StartAt: at(20, 0), EndAt: at(21, 0)}, store.IsForeignKeyViolation},
		{"a branch of another job", store.CreateShiftParams{JobID: secondJob.ID, BranchID: f.branch.ID, StartAt: at(20, 0), EndAt: at(21, 0)}, store.IsForeignKeyViolation},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			tt.p.UserID = f.user.ID
			got, err := f.s.CreateShift(context.Background(), tt.p)
			if tt.want == nil {
				if err != nil {
					t.Fatal(err)
				}
				_, _ = f.s.DeleteShift(context.Background(), store.DeleteShiftParams{ID: got.ID, UserID: f.user.ID})
				return
			}
			if !tt.want(err) {
				t.Errorf("err = %v", err)
			}
		})
	}
}

func TestUpdateShiftKeepsTheOldOneWhenRefused(t *testing.T) {
	f, ctx := newFixture(), context.Background()
	next := must(f.s.CreateShift(ctx, store.CreateShiftParams{UserID: f.user.ID, JobID: f.job.ID, StartAt: at(13, 0), EndAt: at(15, 0)}))
	_, err := f.s.UpdateShift(ctx, store.UpdateShiftParams{ID: next.ID, UserID: f.user.ID, JobID: f.job.ID, StartAt: at(12, 0), EndAt: at(15, 0)})
	if !store.IsExclusionViolation(err) {
		t.Fatalf("err = %v", err)
	}
	if got := must(f.s.GetShift(ctx, store.GetShiftParams{ID: next.ID, UserID: f.user.ID})); !got.StartAt.Equal(at(13, 0)) {
		t.Errorf("start = %v", got.StartAt)
	}
}

func TestDeleting(t *testing.T) {
	f, ctx := newFixture(), context.Background()
	if _, err := f.s.DeleteJob(ctx, store.DeleteJobParams{ID: f.job.ID, UserID: f.user.ID}); !store.IsForeignKeyViolation(err) {
		t.Errorf("a job with shifts: err = %v", err)
	}
	if n, err := f.s.DeleteBranch(ctx, store.DeleteBranchParams{ID: f.branch.ID, JobID: f.job.ID, UserID: f.user.ID}); n != 1 || err != nil {
		t.Errorf("branch: %d, %v", n, err)
	}
	if got := must(f.s.GetShift(ctx, store.GetShiftParams{ID: f.shift.ID, UserID: f.user.ID})); got.BranchID.Valid {
		t.Error("the shift still names the deleted branch")
	}
	if n, err := f.s.DeleteExpiredDemoUsers(ctx, at(0, 1)); n != 2 || err != nil {
		t.Errorf("users: %d, %v", n, err)
	}
	if len(f.s.jobs)+len(f.s.branches)+len(f.s.shifts) != 0 {
		t.Error("rows of deleted users are left")
	}
}

func TestInTxPutsEverythingBack(t *testing.T) {
	f, ctx := newFixture(), context.Background()
	failed := errors.New("failed")
	err := f.s.InTx(ctx, func(q store.Querier) error {
		must(q.UpdateJob(ctx, store.UpdateJobParams{ID: f.job.ID, UserID: f.user.ID, Name: "changed"}))
		must(q.CreateJob(ctx, store.CreateJobParams{UserID: f.user.ID, Name: "new"}))
		must(q.DeleteShift(ctx, store.DeleteShiftParams{ID: f.shift.ID, UserID: f.user.ID}))
		return failed
	})
	if !errors.Is(err, failed) {
		t.Fatalf("err = %v", err)
	}
	jobs := must(f.s.ListJobs(ctx, f.user.ID))
	if len(jobs) != 1 || jobs[0].Name != "job" || len(f.s.shifts) != 1 {
		t.Errorf("jobs = %v, shifts = %d", jobs, len(f.s.shifts))
	}
}
