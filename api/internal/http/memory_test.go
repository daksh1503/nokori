package http

import "testing"

// TestInMemoryStore runs the API's tests once more with the store of the
// browser demo in place of Postgres: both must behave the same.
func TestInMemoryStore(t *testing.T) {
	inMemory = true
	defer func() { inMemory = false }()
	for name, test := range map[string]func(*testing.T){
		"SignInWithGoogle":                TestSignInWithGoogle,
		"GoogleSignInDisabled":            TestGoogleSignInDisabled,
		"Sessions":                        TestSessions,
		"DemoSession":                     TestDemoSession,
		"Profile":                         TestProfile,
		"JSONOnlyWrites":                  TestJSONOnlyWrites,
		"Authorization":                   TestAuthorization,
		"Jobs":                            TestJobs,
		"Branches":                        TestBranches,
		"Shifts":                          TestShifts,
		"LimitSettings":                   TestLimitSettings,
		"Vacations":                       TestVacations,
		"TimeZones":                       TestTimeZones,
		"OverlappingShiftsRejected":       TestOverlappingShiftsRejected,
		"CalendarHoursLeft":               TestCalendarHoursLeft,
		"FixOptions":                      TestFixOptions,
		"FixOptionsMatchTheCalendarAfter": TestFixOptionsMatchTheCalendarAfterwards,
		"CheckShiftNextSafeDate":          TestCheckShiftNextSafeDate,
		"Status":                          TestStatus,
		"StatusOutlook":                   TestStatusOutlook,
		"StatusOutlookVacation":           TestStatusOutlookVacation,
		"Calendar":                        TestCalendar,
		"CheckShift":                      TestCheckShift,
	} {
		t.Run(name, test)
	}
}
