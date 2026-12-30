import { Home } from "@/components/home/home";
import { pageTitle } from "@/lib/page-title";

export const generateMetadata = pageTitle("home");

export default function HomePage() {
  return <Home />;
}
