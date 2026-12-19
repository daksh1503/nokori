// Package ratelimit is a small in-memory fixed-window rate limiter.
//
// Cloud Run may run several instances, each with its own counts, so limits are
// per instance. That is enough to slow down abuse of sign-in and demo creation;
// the per-user daily AI limit (Milestone 5) is stored in Postgres instead.
package ratelimit

import (
	"sync"
	"time"
)

// sweepEvery bounds memory: expired windows are dropped once the map grows
// past this many keys.
const sweepEvery = 10_000

// Limiter allows at most Limit events per key in each Window.
type Limiter struct {
	limit  int
	window time.Duration
	now    func() time.Time

	mu      sync.Mutex
	windows map[string]*counter
}

type counter struct {
	start time.Time
	count int
}

// New returns a limiter allowing limit events per key per window. now is
// injected so tests control time.
func New(limit int, window time.Duration, now func() time.Time) *Limiter {
	return &Limiter{limit: limit, window: window, now: now, windows: make(map[string]*counter)}
}

// Allow records one event for key and reports whether it is within the limit.
func (l *Limiter) Allow(key string) bool {
	now := l.now()
	l.mu.Lock()
	defer l.mu.Unlock()

	if len(l.windows) >= sweepEvery {
		for k, c := range l.windows {
			if now.Sub(c.start) >= l.window {
				delete(l.windows, k)
			}
		}
	}
	c, ok := l.windows[key]
	if !ok || now.Sub(c.start) >= l.window {
		l.windows[key] = &counter{start: now, count: 1}
		return true
	}
	if c.count >= l.limit {
		return false
	}
	c.count++
	return true
}
