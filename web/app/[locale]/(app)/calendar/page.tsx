import { Suspense } from "react";

import { CalendarPage } from "@/components/calendar/calendar-page";
import { pageTitle } from "@/lib/page-title";

export const generateMetadata = pageTitle("calendar");

export default function Calendar() {
  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense>
      <CalendarPage />
    </Suspense>
  );
}
