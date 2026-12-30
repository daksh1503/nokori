package http

import (
	"net/http"
	"reflect"
	"testing"
	"time"
)

// jst is a moment in Tokyo, for tests that need a fixed "now".
func jst(t *testing.T, s string) time.Time {
	t.Helper()
	v, err := time.ParseInLocation("2006-01-02 15:04", s, time.FixedZone("JST", 9*3600))
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func TestCalendarHoursLeft(t *testing.T) {
	e := newEnv(t)
	e.clock.t = jst(t, "2026-12-21 12:00")
	c := e.signIn(t, "mei")
	seedRollingWeek(t, c) // Dec 14–20: 2,2,4,4,4,6,6h
	res := c.do(http.MethodGet, "/api/calendar?from=2026-12-19&to=2026-12-28", nil)
	left := map[string]map[string]any{}
	for _, d := range list(t, res, "days") {
		m := d.(map[string]any)
		l, _ := m["left"].(map[string]any)
		left[m["date"].(string)] = l
	}
	for _, past := range []string{"2026-12-19", "2026-12-20"} {
		if left[past] != nil {
			t.Errorf("%s is past but has left = %v", past, left[past])
		}
	}
	for _, tt := range []struct {
		date        string
		windowStart string
		remaining   int
		keep        int
	}{
		{"2026-12-21", "2026-12-15", 120, 30},
		{"2026-12-22", "2026-12-16", 240, 150},
		{"2026-12-27", "2026-12-21", 1680, 1590},
	} {
		l := left[tt.date]
		if l == nil {
			t.Fatalf("%s has no hours left", tt.date)
		}
		b := l["binding"].(map[string]any)
		if l["date"] != tt.date || l["windowStart"] != tt.windowStart || num(b["remainingMinutes"]) != tt.remaining || num(b["bufferLeftMinutes"]) != tt.keep {
			t.Errorf("%s left = %v", tt.date, l)
		}
		// The same figure as the dashboard gives for that day.
		st := obj(t, c.do(http.MethodGet, "/api/status?date="+tt.date, nil), "status")["today"].(map[string]any)["binding"].(map[string]any)
		if num(st["remainingMinutes"]) != tt.remaining {
			t.Errorf("%s: status says %v, calendar %d", tt.date, st["remainingMinutes"], tt.remaining)
		}
	}
	if over := list(t, res, "over"); len(over) != 0 {
		t.Errorf("over = %v, want none (exactly at the limit)", over)
	}
}

func TestFixOptions(t *testing.T) {
	e := newEnv(t)
	e.clock.t = jst(t, "2026-12-21 12:00")
	c := e.signIn(t, "nao")
	job := c.mkJob("Konbini")
	mk := func(date, start, end string) string {
		return c.mkShift(map[string]any{"jobId": job, "date": date, "start": start, "end": end})["id"].(string)
	}
	started := mk("2026-12-21", "11:00", "18:00") // 7h, already going on
	mk("2026-12-22", "09:00", "17:00")            // 8h
	mk("2026-12-23", "09:00", "17:00")            // 8h
	small := mk("2026-12-24", "09:00", "09:30")   // 30m
	last := mk("2026-12-25", "09:00", "13:31")    // 4h 31m: 28h 1m in all

	over := func(path, key string) []any {
		res := c.do(http.MethodGet, path, nil)
		c.want(res, http.StatusOK)
		if key == "status" {
			return obj(t, res, "status")["over"].([]any)
		}
		return list(t, res, "over")
	}
	for name, got := range map[string][]any{
		"calendar": over("/api/calendar?from=2026-12-21&to=2026-12-31", ""),
		"status":   over("/api/status?date=2026-12-21", "status"),
	} {
		if len(got) != 1 {
			t.Fatalf("%s over = %v, want one stretch", name, got)
		}
		s := got[0].(map[string]any)
		if s["from"] != "2026-12-19" || s["to"] != "2026-12-27" || s["worstFrom"] != "2026-12-19" || s["worstTo"] != "2026-12-25" || num(s["worst"].(map[string]any)["remainingMinutes"]) != -1 {
			t.Errorf("%s over = %v", name, s)
		}
	}

	fix := func() map[string]map[string]any {
		res := c.do(http.MethodGet, "/api/calendar/fix?from=2026-12-19&to=2026-12-27", nil)
		c.want(res, http.StatusOK)
		out := map[string]map[string]any{}
		for _, o := range list(t, res, "options") {
			m := o.(map[string]any)
			out[m["shiftId"].(string)] = m
		}
		return out
	}
	o := fix()
	if len(o) != 4 || o[started] != nil {
		t.Fatalf("options = %v, want the four shifts that have not started", o)
	}
	if o[small]["clears"] != true || len(o[small]["stillOver"].([]any)) != 0 {
		t.Errorf("30 minutes is enough to clear 1 minute: %v", o[small])
	}

	// 31 minutes more: leaving out the 30-minute shift is one minute short, then exactly enough.
	c.want(c.do(http.MethodPatch, "/api/shifts/"+last, map[string]any{"end": "14:01"}), http.StatusOK)
	o = fix()
	still := o[small]["stillOver"].([]any)
	if o[small]["clears"] != false || len(still) != 1 || num(still[0].(map[string]any)["worst"].(map[string]any)["remainingMinutes"]) != -1 {
		t.Errorf("without the 30-minute shift = %v, want still 1 minute over", o[small])
	}
	if o[last]["clears"] != true {
		t.Errorf("without the last shift = %v", o[last])
	}
	c.want(c.do(http.MethodPatch, "/api/shifts/"+last, map[string]any{"end": "14:00"}), http.StatusOK)
	if o = fix(); o[small]["clears"] != true {
		t.Errorf("exactly at the limit without it = %v, want cleared", o[small])
	}
	// Asking changes nothing.
	if got := over("/api/calendar?from=2026-12-21&to=2026-12-31", ""); len(got) != 1 {
		t.Errorf("over after asking = %v", got)
	}

	// Another student sees none of it.
	other := e.signIn(t, "kai")
	if got := list(t, other.do(http.MethodGet, "/api/calendar/fix?from=2026-12-19&to=2026-12-27", nil), "options"); len(got) != 0 {
		t.Errorf("another user's options = %v", got)
	}
	for _, q := range []string{"from=2026-12-01&to=2027-02-01", "from=2026-12-02&to=2026-12-01", "from=x&to=y", ""} {
		c.want(c.do(http.MethodGet, "/api/calendar/fix?"+q, nil), http.StatusBadRequest)
	}
	anon := e.client(t)
	anon.want(anon.do(http.MethodGet, "/api/calendar/fix?from=2026-12-01&to=2026-12-02", nil), http.StatusUnauthorized)
}

// What Fix says would stay over is what the calendar shows once the shift is gone,
// also when the worst 7 days of what is left do not hold the asked day.
func TestFixOptionsMatchTheCalendarAfterwards(t *testing.T) {
	e := newEnv(t)
	e.clock.t = jst(t, "2026-12-20 12:00")
	c := e.signIn(t, "fixer")
	job := c.mkJob("Konbini")
	mk := func(date, start, end string) string {
		return c.mkShift(map[string]any{"jobId": job, "date": date, "start": start, "end": end})["id"].(string)
	}
	extra := mk("2026-12-25", "18:00", "19:00")
	for _, d := range []string{"2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28"} {
		mk(d, "09:00", "17:00") // 32h in 25-31 Dec
	}
	mk("2027-01-01", "09:00", "19:00") // 34h in 26 Dec-1 Jan

	var said []any
	for _, o := range list(t, c.do(http.MethodGet, "/api/calendar/fix?from=2026-12-25&to=2026-12-25", nil), "options") {
		if m := o.(map[string]any); m["shiftId"] == extra {
			said = m["stillOver"].([]any)
		}
	}
	if len(said) != 1 {
		t.Fatalf("stillOver = %v, want one stretch", said)
	}
	s := said[0].(map[string]any)
	if s["worstFrom"] != "2026-12-26" || s["worstTo"] != "2027-01-01" || num(s["worst"].(map[string]any)["remainingMinutes"]) != -360 {
		t.Errorf("stillOver = %v, want 6h over in 26 Dec-1 Jan", s)
	}
	c.want(c.do(http.MethodDelete, "/api/shifts/"+extra, nil), http.StatusNoContent)
	shown := list(t, c.do(http.MethodGet, "/api/calendar?from=2026-12-14&to=2027-01-17", nil), "over")
	if !reflect.DeepEqual(shown, said) {
		t.Errorf("the calendar shows %v, Fix said %v", shown, said)
	}
}

func TestCheckShiftNextSafeDate(t *testing.T) {
	e := newEnv(t)
	e.clock.t = jst(t, "2026-12-21 12:00")
	c := e.signIn(t, "emi")
	_, shifts := seedRollingWeek(t, c)
	tests := []struct {
		name string
		body map[string]any
		want any
	}{
		{"keeps the buffer: nothing to suggest", map[string]any{"date": "2026-12-22", "start": "10:00", "end": "12:30"}, nil},
		{"one minute into the buffer", map[string]any{"date": "2026-12-22", "start": "10:00", "end": "12:31"}, "2026-12-23"},
		{"over the limit", map[string]any{"date": "2026-12-21", "start": "17:00", "end": "22:00"}, "2026-12-23"},
		{"overlap", map[string]any{"date": "2026-12-20", "start": "15:00", "end": "15:10"}, "2026-12-21"},
		{"times already past today are not offered for today", map[string]any{"date": "2026-12-20", "start": "11:00", "end": "11:10"}, "2026-12-22"},
		{"long ago: nothing to suggest", map[string]any{"date": "2026-01-10", "start": "00:00", "end": "23:59"}, nil},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			res := c.do(http.MethodPost, "/api/check-shift", tt.body)
			c.want(res, http.StatusOK)
			if got, ok := obj(t, res, "check")["nextSafeDate"]; !ok || got != tt.want {
				t.Errorf("nextSafeDate = %v (present %v), want %v", got, ok, tt.want)
			}
		})
	}
	t.Run("the shift being edited does not stand in its own way", func(t *testing.T) {
		res := c.do(http.MethodPost, "/api/check-shift", map[string]any{"date": "2026-12-20", "start": "10:00", "end": "12:00", "excludeShiftId": shifts[6]["id"]})
		if got := obj(t, res, "check")["nextSafeDate"]; got != nil {
			t.Errorf("nextSafeDate = %v, want none", got)
		}
	})
}
