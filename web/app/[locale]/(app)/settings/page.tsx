import { SettingsPage } from "@/components/settings-page";
import { pageTitle } from "@/lib/page-title";

export const generateMetadata = pageTitle("settings");

export default function Settings() {
  return <SettingsPage />;
}
