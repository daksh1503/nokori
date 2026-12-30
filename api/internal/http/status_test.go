package http

import (
	"net/http"
	"testing"
	"time"
)

// seedRollingWeek adds the SPEC's rolling reference example: Mon 14 Dec 2026
// to Sun 20 Dec, 2h 2h 4h 4h 4h 6h 6h = 28h, all class days.
func seedRollingWeek(t *testing.T, c *client) (job string, shifts []map[string]any) {
	t.Helper()
	job = c.mkJob("Konbini")
	for i, h := range []int{2, 2, 4, 4, 4, 6, 6} {
		date := time.Date(2026, 12, 14+i, 0, 0, 0, 0, time.UTC).Format(time.DateOnly)
		end := time.Date(0, 1, 1, 10+h, 0, 0, 0, time.UTC).Format("15:04")
		shifts = append(shifts, c.mkShift(map[string]any{"jobId": job, "date": date, "start": "10:00", "end": end}))
	}
	return job, shifts
}

func num(v any) int { return int(v.(float64)) }

func TestStatus(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "sora")
	job, _ := seedRollingWeek(t, c)

	st := obj(t, c.do(http.MethodGet, "/api/status?date=2026-12-21", nil), "status")
	today := st["today"].(map[string]any)
	b := today["binding"].(map[string]any)
	// Tue–Sun already total 26h, so 2h are left under the 28h limit.
	if num(b["remainingMinutes"]) != 120 || b["rule"] != "class_window_cap" || today["windowStart"] != "2026-12-15" || b["status"] != "ok" {
		t.Errorf("today = %v", today)
	}
	if st["mode"] != "safe" || num(st["safetyBufferMinutes"]) != 90 || st["date"] != "2026-12-21" {
		t.Errorf("status header = %v %v %v", st["mode"], st["safetyBufferMinutes"], st["date"])
	}
	if cw := st["currentWindow"].(map[string]any); cw["start"] != "2026-12-15" || num(cw["totalMinutes"]) != 26*60 || len(cw["days"].([]any)) != 7 {
		t.Errorf("current window = %v", cw)
	}
	next7 := st["next7"].([]any)
	if len(next7) != 7 || next7[0].(map[string]any)["date"] != "2026-12-21" {
		t.Errorf("next7 = %v", next7)
	}
	if a := st["alerts"].([]any); len(a) != 0 {
		t.Errorf("alerts = %v, want none (the full week ended yesterday)", a)
	}

	// 5h on Tuesday the 22nd pushes Dec 16–22 to 29h: over by 1h.
	c.mkShift(map[string]any{"jobId": job, "date": "2026-12-22", "start": "10:00", "end": "15:00"})
	st = obj(t, c.do(http.MethodGet, "/api/status?date=2026-12-21", nil), "status")
	b = st["today"].(map[string]any)["binding"].(map[string]any)
	if num(b["remainingMinutes"]) != -60 || b["status"] != "over" {
		t.Errorf("today after = %v", b)
	}
	alerts := st["alerts"].([]any)
	if len(alerts) != 1 {
		t.Fatalf("alerts = %v", alerts)
	}
	if a := alerts[0].(map[string]any); a["from"] != "2026-12-16" || a["to"] != "2026-12-22" || a["status"] != "over" ||
		num(a["worst"].(map[string]any)["remainingMinutes"]) != -60 {
		t.Errorf("alert = %v", a)
	}
	if bu := st["busiest"].(map[string]any); bu["start"] != "2026-12-21" || num(bu["totalMinutes"]) != 300 {
		t.Errorf("busiest = %v", bu)
	}

	t.Run("defaults to today in the user's zone", func(t *testing.T) {
		st := obj(t, c.do(http.MethodGet, "/api/status", nil), "status")
		if want := e.clock.now().In(time.FixedZone("JST", 9*3600)).Format(time.DateOnly); st["date"] != want {
			t.Errorf("date = %v, want %s", st["date"], want)
		}
	})
	c.want(c.do(http.MethodGet, "/api/status?date=21-12-2026", nil), http.StatusBadRequest)
}

// The outlook gives, for each of the next 28 days, the 7-day window ending on
// it, as the rules engine checked it.
func TestStatusOutlook(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "aoi")
	job, _ := seedRollingWeek(t, c) // Dec 14–20: 2,2,4,4,4,6,6h

	day := func(st map[string]any, i int) (string, string, map[string]any) {
		o := st["outlook"].([]any)
		if len(o) != 28 {
			t.Fatalf("outlook has %d days, want 28", len(o))
		}
		d := o[i].(map[string]any)
		return d["date"].(string), d["windowStart"].(string), d["window"].(map[string]any)
	}
	st := obj(t, c.do(http.MethodGet, "/api/status?date=2026-12-21", nil), "status")
	if date, start, w := day(st, 0); date != "2026-12-21" || start != "2026-12-15" || num(w["usedMinutes"]) != 26*60 || num(w["remainingMinutes"]) != 120 || w["status"] != "ok" {
		t.Errorf("outlook[0] = %s %s %v", date, start, w)
	}
	if last, _, _ := day(st, 27); last != "2027-01-17" {
		t.Errorf("last outlook day = %s", last)
	}

	// Dec 16–22 already has 24h. Table: what the 22nd adds.
	shift := c.mkShift(map[string]any{"jobId": job, "date": "2026-12-22", "start": "10:00", "end": "13:59"})
	id := shift["id"].(string)
	for _, tc := range []struct {
		name      string
		end       string
		remaining int
		status    string
	}{
		{"one minute outside the buffer", "12:29", 91, "ok"},
		{"exactly at the buffer", "12:30", 90, "caution"},
		{"exactly at the limit", "14:00", 0, "caution"},
		{"one minute over", "14:01", -1, "over"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			c.want(c.do(http.MethodPatch, "/api/shifts/"+id, map[string]any{"end": tc.end}), http.StatusOK)
			st := obj(t, c.do(http.MethodGet, "/api/status?date=2026-12-21", nil), "status")
			date, start, w := day(st, 1)
			if date != "2026-12-22" || start != "2026-12-16" || num(w["remainingMinutes"]) != tc.remaining || w["status"] != tc.status {
				t.Errorf("outlook[1] = %s %s %v, want remaining %d %s", date, start, w, tc.remaining, tc.status)
			}
		})
	}
}

// Inside a vacation, the outlook's window meter is the 40h week, not a day's
// 8h cap; a day over 8h still shows as the binding meter.
func TestStatusOutlookVacation(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "ren")
	job := c.mkJob("Konbini")
	c.want(c.do(http.MethodPost, "/api/vacations", map[string]any{"label": "Winter", "startDate": "2027-01-04", "endDate": "2027-01-31"}), http.StatusCreated)
	shift := c.mkShift(map[string]any{"jobId": job, "date": "2027-01-12", "start": "09:00", "end": "17:00"})

	outlook := func() map[string]any {
		st := obj(t, c.do(http.MethodGet, "/api/status?date=2027-01-12", nil), "status")
		return st["outlook"].([]any)[0].(map[string]any) // window Jan 6–12, all vacation
	}
	d := outlook()
	w, b := d["window"].(map[string]any), d["binding"].(map[string]any)
	if w["rule"] != "vacation_window_cap" || num(w["capMinutes"]) != 40*60 || num(w["usedMinutes"]) != 8*60 {
		t.Errorf("window = %v, want the 40h vacation week with 8h used", w)
	}
	// Exactly 8h on the day: at the daily limit, which is the binding meter.
	if b["rule"] != "vacation_daily_cap" || num(b["remainingMinutes"]) != 0 || b["status"] != "caution" {
		t.Errorf("binding = %v, want the 8h day at the limit", b)
	}
	// One minute over 8h: the day is over, the week is fine.
	c.want(c.do(http.MethodPatch, "/api/shifts/"+shift["id"].(string), map[string]any{"end": "17:01"}), http.StatusOK)
	d = outlook()
	if b := d["binding"].(map[string]any); b["status"] != "over" || num(b["remainingMinutes"]) != -1 {
		t.Errorf("binding after = %v, want over by 1m", b)
	}
	if w := d["window"].(map[string]any); w["status"] != "ok" {
		t.Errorf("window after = %v, want ok", w)
	}
}

func TestCalendar(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "rin")
	seedRollingWeek(t, c)
	days := list(t, c.do(http.MethodGet, "/api/calendar?from=2026-12-13&to=2026-12-29", nil), "days")
	if len(days) != 17 {
		t.Fatalf("days = %d", len(days))
	}
	byDate := map[string]map[string]any{}
	for _, d := range days {
		m := d.(map[string]any)
		byDate[m["date"].(string)] = m
	}
	tests := []struct {
		date    string
		minutes int
		status  string
	}{
		{"2026-12-13", 0, "ok"},        // windows Dec 7–13 … Dec 13–19 total at most 22h
		{"2026-12-14", 120, "caution"}, // inside Dec 14–20
		{"2026-12-20", 360, "caution"}, // Dec 14–20 is exactly 28h: 0 left
		{"2026-12-21", 0, "ok"},
		{"2026-12-29", 0, "ok"},
	}
	for _, tt := range tests {
		d := byDate[tt.date]
		if num(d["minutes"]) != tt.minutes || d["kind"] != "class" {
			t.Errorf("%s = %v", tt.date, d)
		}
		if d["status"] != tt.status {
			t.Errorf("%s status = %v, want %s", tt.date, d["status"], tt.status)
		}
	}

	for _, q := range []string{"from=2026-12-01&to=2027-02-01", "from=2026-12-02&to=2026-12-01", "from=x&to=y"} {
		c.want(c.do(http.MethodGet, "/api/calendar?"+q, nil), http.StatusBadRequest)
	}
}

func TestCheckShift(t *testing.T) {
	e := newEnv(t)
	c := e.signIn(t, "yui")
	_, shifts := seedRollingWeek(t, c)
	check := func(body map[string]any) map[string]any {
		t.Helper()
		res := c.do(http.MethodPost, "/api/check-shift", body)
		c.want(res, http.StatusOK)
		return obj(t, res, "check")
	}

	// Next Monday: 2h legal, 30m keeps the full 1h 30m buffer.
	tests := []struct {
		name       string
		end        string
		safe       bool
		status     string // of the first issue, "" for none
		overBy     int
		intoBuffer int
	}{
		{"one minute under the max safe length", "10:29", true, "", 0, 0},
		{"exactly the max safe length (keeps the buffer, shows caution)", "10:30", true, "caution", 0, 0},
		{"into the buffer by one minute", "10:31", true, "caution", 0, 1},
		{"exactly at the limit", "12:00", true, "caution", 0, 90},
		{"one minute over", "12:01", false, "over", 1, 91},
		{"4h", "14:00", false, "over", 120, 210},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ch := check(map[string]any{"date": "2026-12-21", "start": "10:00", "end": tt.end})
			if ch["safe"] != tt.safe || num(ch["maxSafeMinutes"]) != 30 || num(ch["legalMaxMinutes"]) != 120 {
				t.Errorf("check = safe %v, max safe %v, legal %v", ch["safe"], ch["maxSafeMinutes"], ch["legalMaxMinutes"])
			}
			issues := ch["issues"].([]any)
			if tt.status == "" {
				if len(issues) != 0 {
					t.Errorf("issues = %v", issues)
				}
				return
			}
			if len(issues) == 0 {
				t.Fatal("no issues")
			}
			is := issues[0].(map[string]any)
			if is["status"] != tt.status || num(is["overByMinutes"]) != tt.overBy || num(is["intoBufferMinutes"]) != tt.intoBuffer ||
				is["windowStart"] != "2026-12-15" || is["preExisting"] != false {
				t.Errorf("issue = %v", is)
			}
		})
	}

	t.Run("what if", func(t *testing.T) {
		ch := check(map[string]any{"date": "2026-12-21", "start": "10:00", "end": "14:00"})
		before, after := ch["busiestBefore"].(map[string]any), ch["busiestAfter"].(map[string]any)
		if num(before["totalMinutes"]) != 26*60 || num(after["totalMinutes"]) != 30*60 {
			t.Errorf("busiest before %v after %v", before["totalMinutes"], after["totalMinutes"])
		}
		tightest := ch["tightest"].(map[string]any)
		meter := tightest["meter"].(map[string]any)
		if tightest["windowStart"] != "2026-12-15" || tightest["windowEnd"] != "2026-12-21" ||
			meter["rule"] != "class_window_cap" || num(meter["remainingMinutes"]) != -2*60 {
			t.Errorf("tightest = %v", tightest)
		}
	})

	t.Run("overlaps and editing", func(t *testing.T) {
		sun := shifts[6] // Sun 20th 10:00–16:00
		ch := check(map[string]any{"date": "2026-12-20", "start": "15:00", "end": "17:00"})
		if o := ch["overlaps"].([]any); len(o) != 1 || o[0].(map[string]any)["id"] != sun["id"] {
			t.Errorf("overlaps = %v", o)
		}
		// Checking an edit of the same shift: it doesn't overlap itself, and its
		// old hours don't count (shorter Sunday → more room).
		ch = check(map[string]any{"date": "2026-12-20", "start": "10:00", "end": "12:00", "excludeShiftId": sun["id"]})
		if o := ch["overlaps"].([]any); len(o) != 0 || ch["safe"] != true {
			t.Errorf("edit check = overlaps %v safe %v", o, ch["safe"])
		}
	})

	t.Run("bad input", func(t *testing.T) {
		for _, body := range []map[string]any{
			{"date": "2026-12-21", "start": "9:00", "end": "10:00"},
			{"date": "2026-13-01", "start": "09:00", "end": "10:00"},
			{"date": "2026-12-21", "start": "09:00", "end": "10:00", "breakMinutes": 60},
			{"date": "2026-12-21", "start": "09:00", "end": "10:00", "breakMinutes": -1},
			{"date": "2026-12-21", "start": "09:00", "end": "10:00", "excludeShiftId": "nope"},
		} {
			c.want(c.do(http.MethodPost, "/api/check-shift", body), http.StatusBadRequest)
		}
	})

	t.Run("signed out", func(t *testing.T) {
		anon := e.client(t)
		for _, p := range []string{"/api/status", "/api/calendar?from=2026-12-01&to=2026-12-02"} {
			anon.want(anon.do(http.MethodGet, p, nil), http.StatusUnauthorized)
		}
		anon.want(anon.do(http.MethodPost, "/api/check-shift", map[string]any{}), http.StatusUnauthorized)
	})
}
