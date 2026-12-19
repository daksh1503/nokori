package http

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestJobs(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "fay")

	tests := []struct {
		name string
		body map[string]any
		code string
	}{
		{"missing name", map[string]any{"color": "#0F766E", "hourlyWageYen": 1000}, "invalid_name"},
		{"blank name", map[string]any{"name": "  ", "color": "#0F766E", "hourlyWageYen": 1000}, "invalid_name"},
		{"bad colour", map[string]any{"name": "x", "color": "teal", "hourlyWageYen": 1000}, "invalid_color"},
		{"negative wage", map[string]any{"name": "x", "color": "#0F766E", "hourlyWageYen": -1}, "invalid_hourlyWageYen"},
		{"close day 32", map[string]any{"name": "x", "color": "#0F766E", "hourlyWageYen": 1, "payPeriodCloseDay": 32}, "invalid_payPeriodCloseDay"},
		{"wage not a number", map[string]any{"name": "x", "color": "#0F766E", "hourlyWageYen": "1000"}, "invalid_json"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := c.do(http.MethodPost, "/api/jobs", tt.body)
			c.want(res, http.StatusBadRequest)
			if got := errCode(t, res); got != tt.code {
				t.Errorf("code = %s, want %s", got, tt.code)
			}
		})
	}

	res := c.do(http.MethodPost, "/api/jobs", map[string]any{"name": " Konbini ", "color": "#0f766e", "hourlyWageYen": 1150, "payPeriodCloseDay": 25})
	c.want(res, http.StatusCreated)
	job := obj(t, res, "job")
	if job["name"] != "Konbini" || job["color"] != "#0F766E" || job["payPeriodCloseDay"] != float64(25) || job["transportYenPerShift"] != float64(0) {
		t.Errorf("job = %v", job)
	}
	id := job["id"].(string)

	res = c.do(http.MethodPatch, "/api/jobs/"+id, map[string]any{"hourlyWageYen": 1200, "payPeriodCloseDay": nil})
	c.want(res, http.StatusOK)
	if j := obj(t, res, "job"); j["hourlyWageYen"] != float64(1200) || j["payPeriodCloseDay"] != nil || j["name"] != "Konbini" {
		t.Errorf("patched = %v", j)
	}
	c.want(c.do(http.MethodPatch, "/api/jobs/"+id, map[string]any{"name": nil}), http.StatusBadRequest)
	c.want(c.do(http.MethodGet, "/api/jobs/not-a-uuid", nil), http.StatusNotFound)

	// A job with shifts cannot be deleted, only archived.
	c.mkShift(map[string]any{"jobId": id, "date": "2026-12-18", "start": "17:00", "end": "22:00"})
	res = c.do(http.MethodDelete, "/api/jobs/"+id, nil)
	c.want(res, http.StatusConflict)
	if errCode(t, res) != "job_has_shifts" {
		t.Errorf("code = %s", errCode(t, res))
	}
	c.want(c.do(http.MethodPatch, "/api/jobs/"+id, map[string]any{"archived": true}), http.StatusOK)

	other := c.mkJob("Ramen")
	c.want(c.do(http.MethodDelete, "/api/jobs/"+other, nil), http.StatusNoContent)
	c.want(c.do(http.MethodGet, "/api/jobs/"+other, nil), http.StatusNotFound)

	jobs := list(t, c.do(http.MethodGet, "/api/jobs", nil), "jobs")
	if len(jobs) != 1 || jobs[0].(map[string]any)["archived"] != true {
		t.Errorf("jobs = %v", jobs)
	}
}

func TestBranches(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "gus")
	job := c.mkJob("Konbini")
	job2 := c.mkJob("Ramen")

	res := c.do(http.MethodPost, "/api/jobs/"+job+"/branches", map[string]any{"name": "Shibuya", "address": " 1-1 Shibuya ", "hourlyWageYen": 1250})
	c.want(res, http.StatusCreated)
	b := obj(t, res, "branch")
	if b["address"] != "1-1 Shibuya" || b["hourlyWageYen"] != float64(1250) || b["jobId"] != job {
		t.Errorf("branch = %v", b)
	}
	id := b["id"].(string)
	c.want(c.do(http.MethodPost, "/api/jobs/"+job+"/branches", map[string]any{}), http.StatusBadRequest)

	res = c.do(http.MethodPatch, "/api/jobs/"+job+"/branches/"+id, map[string]any{"hourlyWageYen": nil, "address": ""})
	c.want(res, http.StatusOK)
	if p := obj(t, res, "branch"); p["hourlyWageYen"] != nil || p["address"] != nil {
		t.Errorf("patched = %v", p)
	}
	// The branch is reached only through its own job.
	c.want(c.do(http.MethodPatch, "/api/jobs/"+job2+"/branches/"+id, map[string]any{"name": "x"}), http.StatusNotFound)

	// Deleting a branch keeps its shifts.
	s := c.mkShift(map[string]any{"jobId": job, "branchId": id, "date": "2026-12-18", "start": "09:00", "end": "13:00"})
	c.want(c.do(http.MethodDelete, "/api/jobs/"+job+"/branches/"+id, nil), http.StatusNoContent)
	got := obj(t, c.do(http.MethodGet, "/api/shifts/"+s["id"].(string), nil), "shift")
	if got["branchId"] != nil {
		t.Errorf("shift branch after delete = %v", got["branchId"])
	}
	if n := len(list(t, c.do(http.MethodGet, "/api/jobs/"+job+"/branches", nil), "branches")); n != 0 {
		t.Errorf("branches left = %d", n)
	}
}

func TestShifts(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "hana")
	job := c.mkJob("Konbini")
	branch := c.mkBranch(job, "Shibuya")
	otherJob := c.mkJob("Ramen")

	t.Run("crossing midnight is stored as instants and shown in Tokyo time", func(t *testing.T) {
		s := c.mkShift(map[string]any{"jobId": job, "branchId": branch, "date": "2026-12-19", "start": "22:00", "end": "06:00", "breakMinutes": 60})
		if s["endsNextDay"] != true || s["workedMinutes"] != float64(420) || s["start"] != "22:00" || s["end"] != "06:00" || s["date"] != "2026-12-19" {
			t.Errorf("shift = %v", s)
		}
		if ca, _ := s["createdAt"].(string); !strings.HasSuffix(ca, "Z") {
			t.Errorf("createdAt %q is not UTC", ca)
		}
		if s["startAt"] != "2026-12-19T13:00:00Z" || s["endAt"] != "2026-12-19T21:00:00Z" {
			t.Errorf("instants = %v → %v", s["startAt"], s["endAt"])
		}
		// Listing from the 20th still includes it (it runs into the 20th).
		if n := len(list(t, c.do(http.MethodGet, "/api/shifts?from=2026-12-20&to=2026-12-20", nil), "shifts")); n != 1 {
			t.Errorf("shifts on the 20th = %d, want 1", n)
		}
		if n := len(list(t, c.do(http.MethodGet, "/api/shifts?from=2026-12-21&to=2026-12-31", nil), "shifts")); n != 0 {
			t.Errorf("shifts after = %d", n)
		}
	})

	t.Run("00:30 JST is the previous day in UTC", func(t *testing.T) {
		s := c.mkShift(map[string]any{"jobId": job, "date": "2026-12-22", "start": "00:30", "end": "05:00"})
		if s["startAt"] != "2026-12-21T15:30:00Z" || s["date"] != "2026-12-22" || s["endsNextDay"] != false {
			t.Errorf("shift = %v", s)
		}
	})

	t.Run("ending at 24:00 shows as 00:00 the next day", func(t *testing.T) {
		s := c.mkShift(map[string]any{"jobId": job, "date": "2026-12-23", "start": "19:00", "end": "00:00"})
		if s["endsNextDay"] != true || s["workedMinutes"] != float64(300) {
			t.Errorf("shift = %v", s)
		}
	})

	tests := []struct {
		name   string
		body   map[string]any
		status int
		code   string
	}{
		{"missing job", map[string]any{"date": "2026-12-18", "start": "17:00", "end": "22:00"}, 400, "invalid_jobId"},
		{"bad date", map[string]any{"jobId": job, "date": "2027-02-29", "start": "17:00", "end": "22:00"}, 400, "invalid_date"},
		{"bad time", map[string]any{"jobId": job, "date": "2026-12-18", "start": "5pm", "end": "22:00"}, 400, "invalid_start"},
		{"26:00 is not a time", map[string]any{"jobId": job, "date": "2026-12-18", "start": "22:00", "end": "26:00"}, 400, "invalid_end"},
		{"break as long as shift", map[string]any{"jobId": job, "date": "2026-12-18", "start": "17:00", "end": "18:00", "breakMinutes": 60}, 400, "invalid_breakMinutes"},
		{"negative break", map[string]any{"jobId": job, "date": "2026-12-18", "start": "17:00", "end": "18:00", "breakMinutes": -5}, 400, "invalid_breakMinutes"},
		{"unknown job", map[string]any{"jobId": "00000000-0000-0000-0000-000000000000", "date": "2026-12-18", "start": "17:00", "end": "22:00"}, 404, "not_found"},
		{"branch of another job", map[string]any{"jobId": otherJob, "branchId": branch, "date": "2026-12-18", "start": "17:00", "end": "22:00"}, 404, "not_found"},
		{"note too long", map[string]any{"jobId": job, "date": "2026-12-18", "start": "17:00", "end": "22:00", "note": string(make([]byte, 501))}, 400, "invalid_note"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := c.do(http.MethodPost, "/api/shifts", tt.body)
			c.want(res, tt.status)
			if got := errCode(t, res); got != tt.code {
				t.Errorf("code = %s, want %s", got, tt.code)
			}
		})
	}

	t.Run("patch: changing the job clears the branch", func(t *testing.T) {
		s := c.mkShift(map[string]any{"jobId": job, "branchId": branch, "date": "2026-12-24", "start": "17:00", "end": "22:00"})
		path := "/api/shifts/" + s["id"].(string)
		res := c.do(http.MethodPatch, path, map[string]any{"jobId": otherJob})
		c.want(res, http.StatusOK)
		p := obj(t, res, "shift")
		if p["jobId"] != otherJob || p["branchId"] != nil || p["start"] != "17:00" {
			t.Errorf("patched = %v", p)
		}
		res = c.do(http.MethodPatch, path, map[string]any{"end": "16:00"}) // now ends next day: 23h
		c.want(res, http.StatusOK)
		if p := obj(t, res, "shift"); p["endsNextDay"] != true || p["workedMinutes"] != float64(23*60) {
			t.Errorf("patched = %v", p)
		}
		c.want(c.do(http.MethodDelete, path, nil), http.StatusNoContent)
		c.want(c.do(http.MethodGet, path, nil), http.StatusNotFound)
		c.want(c.do(http.MethodDelete, path, nil), http.StatusNotFound)
	})

	t.Run("range validation", func(t *testing.T) {
		for _, q := range []string{"", "?from=2026-12-01", "?from=2026-12-10&to=2026-12-01", "?from=2026-01-01&to=2027-12-31"} {
			c.want(c.do(http.MethodGet, "/api/shifts"+q, nil), http.StatusBadRequest)
		}
	})
}

func TestLimitSettings(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "ivy")
	base := func(edit func(map[string]any)) map[string]any {
		m := map[string]any{"mode": "safe", "classWindowCapMinutes": 1680, "vacationWindowCapMinutes": 2400, "vacationDailyCapMinutes": 480, "safetyBufferMinutes": 90}
		edit(m)
		return m
	}
	tests := []struct {
		name   string
		body   map[string]any
		status int
	}{
		{"buffer at the 30 min floor", base(func(m map[string]any) { m["safetyBufferMinutes"] = 30 }), 200},
		{"buffer one minute under", base(func(m map[string]any) { m["safetyBufferMinutes"] = 29 }), 400},
		{"standard mode", base(func(m map[string]any) { m["mode"] = "standard" }), 200},
		{"unknown mode", base(func(m map[string]any) { m["mode"] = "lenient" }), 400},
		{"empty mode", base(func(m map[string]any) { m["mode"] = "" }), 400},
		{"zero cap", base(func(m map[string]any) { m["classWindowCapMinutes"] = 0 }), 400},
		{"absurd cap", base(func(m map[string]any) { m["vacationWindowCapMinutes"] = 99999 }), 400},
		{"missing field", map[string]any{"mode": "safe"}, 400},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) { c.want(c.do(http.MethodPut, "/api/settings/limits", tt.body), tt.status) })
	}
	l := obj(t, c.do(http.MethodGet, "/api/settings/limits", nil), "limits")
	if l["mode"] != "standard" || l["safetyBufferMinutes"] != float64(90) {
		t.Errorf("limits = %v", l)
	}
}

func TestVacations(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "jun")
	res := c.do(http.MethodPost, "/api/vacations", map[string]any{"label": "Winter break", "startDate": "2027-02-01", "endDate": "2027-03-31"})
	c.want(res, http.StatusCreated)
	v := obj(t, res, "vacation")
	if v["startDate"] != "2027-02-01" || v["endDate"] != "2027-03-31" {
		t.Errorf("vacation = %v", v)
	}
	c.want(c.do(http.MethodPost, "/api/vacations", map[string]any{"startDate": "2027-02-01", "endDate": "2027-02-01"}), http.StatusCreated)
	c.want(c.do(http.MethodPost, "/api/vacations", map[string]any{"startDate": "2027-02-02", "endDate": "2027-02-01"}), http.StatusBadRequest)
	// At most 366 days, both dates included: 2027-02-01..2028-02-01 is exactly 366.
	c.want(c.do(http.MethodPost, "/api/vacations", map[string]any{"startDate": "2027-02-01", "endDate": "2028-02-01"}), http.StatusCreated)
	c.want(c.do(http.MethodPost, "/api/vacations", map[string]any{"startDate": "2027-02-01", "endDate": "2028-02-02"}), http.StatusBadRequest)
	c.want(c.do(http.MethodPost, "/api/vacations", map[string]any{"startDate": "Feb 1", "endDate": "2027-02-01"}), http.StatusBadRequest)

	t.Run("edit", func(t *testing.T) {
		path := "/api/vacations/" + v["id"].(string)
		res := c.do(http.MethodPatch, path, map[string]any{"endDate": "2027-04-05", "label": "Spring break"})
		c.want(res, http.StatusOK)
		got := obj(t, res, "vacation")
		if got["startDate"] != "2027-02-01" || got["endDate"] != "2027-04-05" || got["label"] != "Spring break" {
			t.Errorf("edited = %v", got)
		}
		// The whole period is re-checked after the edit.
		c.want(c.do(http.MethodPatch, path, map[string]any{"startDate": "2027-04-06"}), http.StatusBadRequest)
		c.want(c.do(http.MethodPatch, path, map[string]any{"endDate": "2028-02-02"}), http.StatusBadRequest)
		c.want(c.do(http.MethodPatch, path, map[string]any{"endDate": nil}), http.StatusBadRequest)
		c.want(c.do(http.MethodPatch, path, map[string]any{"label": strings.Repeat("a", 101)}), http.StatusBadRequest)
		c.want(c.do(http.MethodPatch, "/api/vacations/00000000-0000-0000-0000-000000000000", map[string]any{"label": "x"}), http.StatusNotFound)
		if got := obj(t, c.do(http.MethodPatch, path, map[string]any{}), "vacation"); got["endDate"] != "2027-04-05" {
			t.Errorf("failed edits changed the period: %v", got)
		}
	})

	vs := list(t, c.do(http.MethodGet, "/api/vacations", nil), "vacations")
	if len(vs) != 3 {
		t.Fatalf("vacations = %d", len(vs))
	}
	c.want(c.do(http.MethodDelete, "/api/vacations/"+v["id"].(string), nil), http.StatusNoContent)
	c.want(c.do(http.MethodDelete, "/api/vacations/"+v["id"].(string), nil), http.StatusNotFound)
}

func TestTimeZones(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "kai")
	job := c.mkJob("Cafe")

	for _, bad := range []any{"", "Local", "Mars/Olympus", "../../etc/passwd", nil} {
		res := c.do(http.MethodPatch, "/api/me", map[string]any{"timezone": bad})
		c.want(res, http.StatusBadRequest)
		if errCode(t, res) != "invalid_timezone" {
			t.Errorf("%v: code %s", bad, errCode(t, res))
		}
	}
	if u := obj(t, c.do(http.MethodGet, "/api/me", nil), "user"); u["timezone"] != "Asia/Tokyo" {
		t.Fatalf("default zone = %v", u["timezone"])
	}

	res := c.do(http.MethodPatch, "/api/me", map[string]any{"timezone": "Europe/London"})
	c.want(res, http.StatusOK)
	if obj(t, res, "user")["timezone"] != "Europe/London" {
		t.Fatal("zone not saved")
	}

	// Times are now London wall-clock times (GMT in December).
	s := c.mkShift(map[string]any{"jobId": job, "date": "2026-12-18", "start": "17:00", "end": "22:00"})
	if s["startAt"] != "2026-12-18T17:00:00Z" || s["date"] != "2026-12-18" || s["start"] != "17:00" {
		t.Errorf("London shift = %v", s)
	}

	// On the spring-forward night, 22:00–04:00 on the clock is 5 real hours.
	dst := c.mkShift(map[string]any{"jobId": job, "date": "2027-03-27", "start": "22:00", "end": "04:00"})
	if dst["workedMinutes"] != float64(300) || dst["endAt"] != "2027-03-28T03:00:00Z" || dst["end"] != "04:00" {
		t.Errorf("DST shift = %v", dst)
	}

	// Listing uses London days: the 18th, not the 19th.
	if n := len(list(t, c.do(http.MethodGet, "/api/shifts?from=2026-12-18&to=2026-12-18", nil), "shifts")); n != 1 {
		t.Errorf("London shifts on the 18th = %d", n)
	}

	// Switching to Tokyo keeps the exact moment and shows it in Tokyo time.
	c.want(c.do(http.MethodPatch, "/api/me", map[string]any{"timezone": "Asia/Tokyo"}), http.StatusOK)
	got := obj(t, c.do(http.MethodGet, "/api/shifts/"+s["id"].(string), nil), "shift")
	if got["startAt"] != "2026-12-18T17:00:00Z" || got["date"] != "2026-12-19" || got["start"] != "02:00" || got["end"] != "07:00" {
		t.Errorf("after switching to Tokyo = %v", got)
	}
}

func TestOverlappingShiftsRejected(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "lea")
	konbini, ramen := c.mkJob("Konbini"), c.mkJob("Ramen")
	first := c.mkShift(map[string]any{"jobId": konbini, "date": "2026-12-18", "start": "17:00", "end": "22:00"})

	conflictOf := func(res *httptest.ResponseRecorder) map[string]any {
		t.Helper()
		c.want(res, http.StatusConflict)
		e := decode(t, res)["error"].(map[string]any)
		if e["code"] != "overlapping_shift" {
			t.Fatalf("code = %v", e["code"])
		}
		cs := e["conflicts"].([]any)
		if len(cs) != 1 {
			t.Fatalf("conflicts = %v", cs)
		}
		return cs[0].(map[string]any)
	}

	tests := []struct {
		name       string
		date       string
		start, end string
	}{
		{"same times at another job", "2026-12-18", "17:00", "22:00"},
		{"inside", "2026-12-18", "18:00", "21:00"},
		{"covering", "2026-12-18", "16:00", "23:00"},
		{"overlapping the start by one minute", "2026-12-18", "15:00", "17:01"},
		{"overlapping the end by one minute", "2026-12-18", "21:59", "23:00"},
		{"night shift from the day before running into it", "2026-12-17", "20:00", "17:30"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := c.do(http.MethodPost, "/api/shifts", map[string]any{"jobId": ramen, "date": tt.date, "start": tt.start, "end": tt.end})
			got := conflictOf(res)
			if got["id"] != first["id"] || got["start"] != "17:00" || got["end"] != "22:00" || got["date"] != "2026-12-18" || got["jobId"] != konbini {
				t.Errorf("conflict = %v", got)
			}
		})
	}
	if n := len(list(t, c.do(http.MethodGet, "/api/shifts?from=2026-12-17&to=2026-12-18", nil), "shifts")); n != 1 {
		t.Fatalf("rejected shifts were saved: %d shifts", n)
	}

	// Touching is allowed on both sides.
	c.mkShift(map[string]any{"jobId": ramen, "date": "2026-12-18", "start": "22:00", "end": "23:00"})
	c.mkShift(map[string]any{"jobId": ramen, "date": "2026-12-18", "start": "12:00", "end": "17:00"})

	// Editing: keeping its own times is fine; moving onto another shift is not.
	path := "/api/shifts/" + first["id"].(string)
	c.want(c.do(http.MethodPatch, path, map[string]any{"note": "same time, new note"}), http.StatusOK)
	got := conflictOf(c.do(http.MethodPatch, path, map[string]any{"end": "22:30"}))
	if got["start"] != "22:00" || got["end"] != "23:00" {
		t.Errorf("edit conflict = %v", got)
	}

	// Another user's shift at the same time never conflicts.
	other := e.signIn(t, "max")
	other.mkShift(map[string]any{"jobId": other.mkJob("Cafe"), "date": "2026-12-18", "start": "17:00", "end": "22:00"})
}
