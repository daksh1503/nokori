import { Suspense } from "react";

import { CalendarPage } from "@/components/calendar";
import { titled } from "@/i18n/metadata";

export const generateMetadata = titled("calendar");

export default function Calendar() {
  // useSearchParams needs a Suspense boundary in a static export.
  return (
    <Suspense>
      <CalendarPage />
    </Suspense>
  );
}
