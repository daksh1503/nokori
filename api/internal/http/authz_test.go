package http

import (
	"net/http"
	"testing"
)

// TestAuthorization checks that one user can never see, change or delete
// another user's rows, or attach their own rows to them. Someone else's row
// answers exactly like a missing one (404), so ids cannot be probed.
func TestAuthorization(t *testing.T) {
	e := newEnv(t)
	alice := e.signIn(t, "alice-authz")
	bob := e.signIn(t, "bob-authz")

	aJob := alice.mkJob("Alice konbini")
	aBranch := alice.mkBranch(aJob, "Alice branch")
	aShift := alice.mkShift(map[string]any{"jobId": aJob, "branchId": aBranch, "date": "2026-12-18", "start": "17:00", "end": "22:00"})["id"].(string)
	res := alice.do(http.MethodPost, "/api/vacations", map[string]any{"startDate": "2027-02-01", "endDate": "2027-02-28"})
	alice.want(res, http.StatusCreated)
	aVac := obj(t, res, "vacation")["id"].(string)

	bJob := bob.mkJob("Bob ramen")

	tests := []struct {
		name   string
		method string
		path   string
		body   map[string]any
	}{
		{"get job", http.MethodGet, "/api/jobs/" + aJob, nil},
		{"patch job", http.MethodPatch, "/api/jobs/" + aJob, map[string]any{"name": "mine now"}},
		{"delete job", http.MethodDelete, "/api/jobs/" + aJob, nil},
		{"list branches", http.MethodGet, "/api/jobs/" + aJob + "/branches", nil},
		{"create branch on job", http.MethodPost, "/api/jobs/" + aJob + "/branches", map[string]any{"name": "x"}},
		{"patch branch", http.MethodPatch, "/api/jobs/" + aJob + "/branches/" + aBranch, map[string]any{"name": "x"}},
		{"delete branch", http.MethodDelete, "/api/jobs/" + aJob + "/branches/" + aBranch, nil},
		{"get shift", http.MethodGet, "/api/shifts/" + aShift, nil},
		{"patch shift", http.MethodPatch, "/api/shifts/" + aShift, map[string]any{"breakMinutes": 30}},
		{"delete shift", http.MethodDelete, "/api/shifts/" + aShift, nil},
		{"create shift on job", http.MethodPost, "/api/shifts", map[string]any{"jobId": aJob, "date": "2026-12-18", "start": "09:00", "end": "10:00"}},
		{"own job, their branch", http.MethodPost, "/api/shifts", map[string]any{"jobId": bJob, "branchId": aBranch, "date": "2026-12-18", "start": "09:00", "end": "10:00"}},
		{"edit vacation", http.MethodPatch, "/api/vacations/" + aVac, map[string]any{"endDate": "2027-12-31"}},
		{"delete vacation", http.MethodDelete, "/api/vacations/" + aVac, nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := bob.do(tt.method, tt.path, tt.body)
			bob.want(res, http.StatusNotFound)
			if errCode(t, res) != "not_found" {
				t.Errorf("code = %s", errCode(t, res))
			}
		})
	}

	t.Run("bob cannot move his shift onto alice's job", func(t *testing.T) {
		s := bob.mkShift(map[string]any{"jobId": bJob, "date": "2026-12-18", "start": "09:00", "end": "10:00"})
		bob.want(bob.do(http.MethodPatch, "/api/shifts/"+s["id"].(string), map[string]any{"jobId": aJob}), http.StatusNotFound)
	})

	t.Run("lists only show your own rows", func(t *testing.T) {
		if jobs := list(t, bob.do(http.MethodGet, "/api/jobs", nil), "jobs"); len(jobs) != 1 || jobs[0].(map[string]any)["id"] != bJob {
			t.Errorf("bob's jobs = %v", jobs)
		}
		if n := len(list(t, bob.do(http.MethodGet, "/api/vacations", nil), "vacations")); n != 0 {
			t.Errorf("bob sees %d vacations", n)
		}
		if shifts := list(t, bob.do(http.MethodGet, "/api/shifts?from=2026-12-01&to=2026-12-31", nil), "shifts"); len(shifts) != 1 || shifts[0].(map[string]any)["jobId"] != bJob {
			t.Errorf("bob's shifts = %v", shifts)
		}
	})

	t.Run("alice's data is untouched", func(t *testing.T) {
		if j := obj(t, alice.do(http.MethodGet, "/api/jobs/"+aJob, nil), "job"); j["name"] != "Alice konbini" {
			t.Errorf("alice's job = %v", j)
		}
		if s := obj(t, alice.do(http.MethodGet, "/api/shifts/"+aShift, nil), "shift"); s["breakMinutes"] != float64(0) || s["branchId"] != aBranch {
			t.Errorf("alice's shift = %v", s)
		}
		if n := len(list(t, alice.do(http.MethodGet, "/api/jobs/"+aJob+"/branches", nil), "branches")); n != 1 {
			t.Errorf("alice's branches = %d", n)
		}
		if vs := list(t, alice.do(http.MethodGet, "/api/vacations", nil), "vacations"); len(vs) != 1 || vs[0].(map[string]any)["endDate"] != "2027-02-28" {
			t.Errorf("alice's vacations = %v", vs)
		}
	})
}
