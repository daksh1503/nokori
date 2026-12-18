import { Suspense } from "react";

import { CalendarPage } from "@/components/calendar";

export default function Calendar() {
  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense>
      <CalendarPage />
    </Suspense>
  );
}
