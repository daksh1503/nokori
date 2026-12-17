package rules

import (
	"fmt"
	"time"
)

// Tokyo returns the Asia/Tokyo time zone.
//
// Japan has not used daylight saving time since 1951, so a fixed UTC+9 zone is
// exact for every date the app handles and does not depend on the host's tzdata.
func Tokyo() *time.Location {
	return time.FixedZone("JST", 9*60*60)
}

// Date is a calendar date (in Asia/Tokyo) with no time of day. The zero value
// means "no date". Dates are comparable and can be used as map keys.
type Date struct {
	Year  int
	Month time.Month
	Day   int
}

// NewDate returns the date for year, month and day, normalising out-of-range
// values the way [time.Date] does (for example, February 30 becomes March 1 or 2).
func NewDate(year int, month time.Month, day int) Date {
	return dateFromUTC(time.Date(year, month, day, 0, 0, 0, 0, time.UTC))
}

// DateOf returns the Asia/Tokyo calendar date of the instant t, whatever
// location t carries. 2026-12-17T15:30Z is 2026-12-18 in Tokyo.
func DateOf(t time.Time) Date {
	y, m, d := t.In(Tokyo()).Date()
	return Date{Year: y, Month: m, Day: d}
}

// ParseDate parses a YYYY-MM-DD date.
func ParseDate(s string) (Date, error) {
	t, err := time.Parse(time.DateOnly, s)
	if err != nil {
		return Date{}, fmt.Errorf("parse date %q: %w", s, err)
	}
	return dateFromUTC(t), nil
}

func dateFromUTC(t time.Time) Date {
	y, m, d := t.Date()
	return Date{Year: y, Month: m, Day: d}
}

// utc returns midnight UTC on d. UTC days are always 24 hours long, which makes
// day arithmetic exact.
func (d Date) utc() time.Time {
	return time.Date(d.Year, d.Month, d.Day, 0, 0, 0, 0, time.UTC)
}

// Midnight returns 00:00 on d in loc.
func (d Date) Midnight(loc *time.Location) time.Time {
	return time.Date(d.Year, d.Month, d.Day, 0, 0, 0, 0, loc)
}

// AddDays returns the date n days after d (n may be negative).
func (d Date) AddDays(n int) Date {
	return dateFromUTC(d.utc().AddDate(0, 0, n))
}

// DaysSince returns the number of days from o to d (negative if d is earlier).
func (d Date) DaysSince(o Date) int {
	return int(d.utc().Sub(o.utc()) / (24 * time.Hour))
}

// Before reports whether d is earlier than o.
func (d Date) Before(o Date) bool { return d.utc().Before(o.utc()) }

// After reports whether d is later than o.
func (d Date) After(o Date) bool { return d.utc().After(o.utc()) }

// IsZero reports whether d is the zero Date.
func (d Date) IsZero() bool { return d == Date{} }

// Weekday returns the day of the week of d.
func (d Date) Weekday() time.Weekday { return d.utc().Weekday() }

// String formats d as YYYY-MM-DD.
func (d Date) String() string { return d.utc().Format(time.DateOnly) }
