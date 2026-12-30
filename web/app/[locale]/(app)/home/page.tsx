import { Dashboard } from "@/components/dashboard";
import { titled } from "@/i18n/metadata";

export const generateMetadata = titled("home");

export default function HomePage() {
  return <Dashboard />;
}
