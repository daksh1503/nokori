// Package rules is Nokori's work-hour rules engine: the only place in the
// codebase where hour limits are calculated.
//
// The package is pure. It does no I/O, reads no clock (callers pass "today"),
// keeps no global state and takes every limit from a [Settings] value whose
// defaults ([DefaultSettings]) use Safe mode.
//
// # Model
//
// Shifts from all jobs are split onto calendar days in the user's time zone
// (Settings.Location, Asia/Tokyo by default); a shift that crosses midnight
// puts its minutes on both days. The limits are always Japan's. Each day is a class day
// unless it falls inside one of the user's long-vacation periods. Every run of
// 7 consecutive days is a window, and every window must pass:
//
//   - Safe mode (default): a window that touches any class day may hold at most
//     ClassWindowCapMinutes in total (class + vacation minutes). A window made
//     only of vacation days may hold VacationWindowCapMinutes.
//   - Standard mode: class-day minutes in the window ≤ ClassWindowCapMinutes,
//     and, when the window contains a vacation day, total minutes ≤
//     VacationWindowCapMinutes.
//   - Both modes: every vacation day ≤ VacationDailyCapMinutes.
//
// Each limit is a [CapUsage] ("meter"). Its status is ok while the remaining
// minutes are above the user's safety buffer, caution from the buffer down to
// exactly zero, and over below zero. The binding limit of a window is the
// meter with the least remaining.
//
// All amounts are whole minutes.
package rules
