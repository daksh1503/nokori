import { SettingsPage } from "@/components/settings-page";
import { titled } from "@/i18n/metadata";

export const generateMetadata = titled("settings");

export default function Settings() {
  return <SettingsPage />;
}
