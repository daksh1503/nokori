import "./globals.css";

/**
 * The real root layout (with <html>) lives in app/[locale]/layout.tsx so the
 * document language matches the route. This passthrough only exists so the
 * bare "/" route can redirect to the default locale.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return children;
}
