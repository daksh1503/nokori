package rules

import (
	"errors"
	"fmt"
	"time"
)

// Mode selects how windows that mix class and vacation days are judged.
// The zero value is [ModeSafe], so an unset mode is always the safe one.
type Mode int

const (
	// ModeSafe holds any window that touches a class day to the class window cap
	// on its total. It is the default.
	ModeSafe Mode = iota
	// ModeStandard caps class-day minutes and total minutes separately. Users opt
	// in and are told to confirm it with their university.
	ModeStandard
)

// String returns "safe" or "standard", the values stored in limit_settings.mode.
func (m Mode) String() string {
	switch m {
	case ModeSafe:
		return "safe"
	case ModeStandard:
		return "standard"
	default:
		return fmt.Sprintf("Mode(%d)", int(m))
	}
}

// ParseMode parses "safe" or "standard". An empty string means safe.
func ParseMode(s string) (Mode, error) {
	switch s {
	case "", "safe":
		return ModeSafe, nil
	case "standard":
		return ModeStandard, nil
	default:
		return ModeSafe, fmt.Errorf("parse mode %q: unknown mode", s)
	}
}

// MinSafetyBufferMinutes is the smallest safety buffer a user may choose.
//
// RULE: shifts often run late and actual hours count, so Nokori never lets a
// user plan right up to a legal cap. With the 28h default cap this means the
// planning limit is at most 27h 30m. Decided with the product owner during
// Milestone 2.
const MinSafetyBufferMinutes = 30

// Settings holds one user's limits. Every number the engine uses comes from
// here; the numeric field names match the limit_settings table.
type Settings struct {
	// Location is the user's time zone (users.timezone). It decides which
	// calendar day each worked minute falls on. nil means Asia/Tokyo. The
	// limits themselves are always Japan's, whatever the zone.
	Location                 *time.Location
	Mode                     Mode
	ClassWindowCapMinutes    int // 28h: any window with a class day (Safe) or class-day minutes (Standard)
	VacationWindowCapMinutes int // 40h: all-vacation window (Safe) or window total with a vacation day (Standard)
	VacationDailyCapMinutes  int // 8h: each long-vacation day
	SafetyBufferMinutes      int // warn when a meter has this much or less left
}

// DefaultSettings returns the defaults from the spec: Safe mode, 28h, 40h, 8h
// and a 1h 30m safety buffer.
func DefaultSettings() Settings {
	return Settings{
		Mode:                     ModeSafe,
		ClassWindowCapMinutes:    28 * 60,
		VacationWindowCapMinutes: 40 * 60,
		VacationDailyCapMinutes:  8 * 60,
		SafetyBufferMinutes:      90,
	}
}

// Validate reports whether s can be used by the engine.
func (s Settings) Validate() error {
	var errs []error
	if s.Mode != ModeSafe && s.Mode != ModeStandard {
		errs = append(errs, fmt.Errorf("unknown mode %d", int(s.Mode)))
	}
	if s.ClassWindowCapMinutes <= 0 {
		errs = append(errs, errors.New("class window cap must be positive"))
	}
	if s.VacationWindowCapMinutes <= 0 {
		errs = append(errs, errors.New("vacation window cap must be positive"))
	}
	if s.VacationDailyCapMinutes <= 0 {
		errs = append(errs, errors.New("vacation daily cap must be positive"))
	}
	if s.SafetyBufferMinutes < MinSafetyBufferMinutes {
		errs = append(errs, fmt.Errorf("safety buffer must be at least %d minutes", MinSafetyBufferMinutes))
	}
	if s.SafetyBufferMinutes >= min(s.ClassWindowCapMinutes, s.VacationWindowCapMinutes, s.VacationDailyCapMinutes) {
		errs = append(errs, errors.New("safety buffer must be smaller than every cap"))
	}
	if err := errors.Join(errs...); err != nil {
		return fmt.Errorf("invalid limit settings: %w", err)
	}
	return nil
}

// location returns the user's time zone, defaulting to Asia/Tokyo.
func (s Settings) location() *time.Location {
	if s.Location == nil {
		return Tokyo()
	}
	return s.Location
}

// statusFor classifies a meter's remaining minutes against the safety buffer.
func (s Settings) statusFor(remaining int) Status {
	switch {
	case remaining < 0:
		return StatusOver
	case remaining <= s.SafetyBufferMinutes:
		return StatusCaution
	default:
		return StatusOK
	}
}
