package ratelimit

import (
	"testing"
	"time"
)

func TestLimiter(t *testing.T) {
	now := time.Date(2026, 12, 18, 9, 0, 0, 0, time.UTC)
	l := New(3, time.Minute, func() time.Time { return now })

	for i := range 3 {
		if !l.Allow("a") {
			t.Fatalf("event %d at the limit was refused", i+1)
		}
	}
	if l.Allow("a") {
		t.Error("event one over the limit was allowed")
	}
	if !l.Allow("b") {
		t.Error("another key shares the count")
	}
	now = now.Add(59 * time.Second)
	if l.Allow("a") {
		t.Error("window reset early")
	}
	now = now.Add(time.Second)
	if !l.Allow("a") {
		t.Error("window did not reset after exactly one window")
	}
}
