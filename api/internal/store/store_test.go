package store

import (
	"context"
	"os"
	"testing"
	"time"

	"github.com/daksh1503/nokori/api/internal/testdb"
)

var dbURL string

func TestMain(m *testing.M) { os.Exit(testdb.Main(m, &dbURL)) }

func TestMigrateUpDownUp(t *testing.T) {
	testdb.Require(t, dbURL)
	ctx := context.Background()
	s, err := Open(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()

	if err := s.Migrate(); err != nil {
		t.Fatalf("up: %v", err)
	}
	if err := s.Migrate(); err != nil {
		t.Fatalf("up again (no change) must succeed: %v", err)
	}
	if err := s.MigrateDown(); err != nil {
		t.Fatalf("down: %v", err)
	}
	if err := s.Migrate(); err != nil {
		t.Fatalf("up after down: %v", err)
	}
}

// TestSchemaConstraints checks the database itself refuses bad data, as a
// second line of defence behind the API's validation.
func TestSchemaConstraints(t *testing.T) {
	testdb.Require(t, dbURL)
	ctx := context.Background()
	s, err := Open(ctx, dbURL)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	if err := s.Migrate(); err != nil {
		t.Fatal(err)
	}

	alice, err := s.CreateDemoUser(ctx, CreateDemoUserParams{DisplayName: "a", CreatedAt: time.Now()})
	if err != nil {
		t.Fatal(err)
	}
	bob, err := s.CreateDemoUser(ctx, CreateDemoUserParams{DisplayName: "b", CreatedAt: time.Now()})
	if err != nil {
		t.Fatal(err)
	}
	job, err := s.CreateJob(ctx, CreateJobParams{UserID: alice.ID, Name: "Konbini", Color: "#0F766E", HourlyWageYen: 1100})
	if err != nil {
		t.Fatal(err)
	}
	start := time.Date(2026, 12, 18, 22, 0, 0, 0, time.UTC)

	tests := []struct {
		name  string
		run   func() error
		check func(error) bool
	}{
		{"buffer under 30 minutes", func() error {
			_, err := s.UpsertLimitSettings(ctx, UpsertLimitSettingsParams{UserID: alice.ID, Mode: "safe", ClassWindowCapMinutes: 1680, VacationWindowCapMinutes: 2400, VacationDailyCapMinutes: 480, SafetyBufferMinutes: 29})
			return err
		}, IsCheckViolation},
		{"unknown mode", func() error {
			_, err := s.UpsertLimitSettings(ctx, UpsertLimitSettingsParams{UserID: alice.ID, Mode: "lenient", ClassWindowCapMinutes: 1680, VacationWindowCapMinutes: 2400, VacationDailyCapMinutes: 480, SafetyBufferMinutes: 90})
			return err
		}, IsCheckViolation},
		{"shift for another user's job", func() error {
			_, err := s.CreateShift(ctx, CreateShiftParams{UserID: bob.ID, JobID: job.ID, StartAt: start, EndAt: start.Add(time.Hour), Source: "manual"})
			return err
		}, IsForeignKeyViolation},
		{"branch for another user's job", func() error {
			_, err := s.CreateBranch(ctx, CreateBranchParams{JobID: job.ID, UserID: bob.ID, Name: "x"})
			return err
		}, IsForeignKeyViolation},
		{"shift longer than 24h", func() error {
			_, err := s.CreateShift(ctx, CreateShiftParams{UserID: alice.ID, JobID: job.ID, StartAt: start, EndAt: start.Add(24*time.Hour + time.Minute), Source: "manual"})
			return err
		}, IsCheckViolation},
		{"break as long as the shift", func() error {
			_, err := s.CreateShift(ctx, CreateShiftParams{UserID: alice.ID, JobID: job.ID, StartAt: start, EndAt: start.Add(time.Hour), BreakMinutes: 60, Source: "manual"})
			return err
		}, IsCheckViolation},
		{"bad colour", func() error {
			_, err := s.CreateJob(ctx, CreateJobParams{UserID: alice.ID, Name: "x", Color: "teal", HourlyWageYen: 1})
			return err
		}, IsCheckViolation},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if err := tt.run(); !tt.check(err) {
				t.Errorf("got %v, want a constraint violation", err)
			}
		})
	}

	// The database refuses two overlapping shifts for one user, but allows
	// touching shifts and the same times for another user.
	other, err := s.CreateJob(ctx, CreateJobParams{UserID: alice.ID, Name: "Ramen", Color: "#C2410C", HourlyWageYen: 1200})
	if err != nil {
		t.Fatal(err)
	}
	day := time.Date(2026, 12, 20, 8, 0, 0, 0, time.UTC)
	if _, err := s.CreateShift(ctx, CreateShiftParams{UserID: alice.ID, JobID: job.ID, StartAt: day, EndAt: day.Add(5 * time.Hour), Source: "manual"}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateShift(ctx, CreateShiftParams{UserID: alice.ID, JobID: other.ID, StartAt: day.Add(4 * time.Hour), EndAt: day.Add(6 * time.Hour), Source: "manual"}); !IsExclusionViolation(err) {
		t.Errorf("overlapping shift: got %v, want an exclusion violation", err)
	}
	if _, err := s.CreateShift(ctx, CreateShiftParams{UserID: alice.ID, JobID: other.ID, StartAt: day.Add(5 * time.Hour), EndAt: day.Add(6 * time.Hour), Source: "manual"}); err != nil {
		t.Errorf("touching shift refused: %v", err)
	}
	bobJob, err := s.CreateJob(ctx, CreateJobParams{UserID: bob.ID, Name: "Cafe", Color: "#1D4ED8", HourlyWageYen: 1000})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateShift(ctx, CreateShiftParams{UserID: bob.ID, JobID: bobJob.ID, StartAt: day, EndAt: day.Add(5 * time.Hour), Source: "manual"}); err != nil {
		t.Errorf("another user's shift at the same time refused: %v", err)
	}

	// A job that still has shifts cannot be deleted.
	if _, err := s.CreateShift(ctx, CreateShiftParams{UserID: alice.ID, JobID: job.ID, StartAt: start, EndAt: start.Add(time.Hour), Source: "manual"}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.DeleteJob(ctx, DeleteJobParams{ID: job.ID, UserID: alice.ID}); !IsForeignKeyViolation(err) {
		t.Errorf("deleting a job with shifts: got %v", err)
	}
}
