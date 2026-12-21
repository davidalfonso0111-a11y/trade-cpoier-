import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/inter";
import "./globals.css";

const naam = process.env.NEXT_PUBLIC_APP_NAME || "Goudboek";

export const metadata: Metadata = {
  title: naam + " | Trading-dashboard",
  description: "Een persoonlijk trading-dashboard met live trades, een coach en deelbare kaartjes.",
};

export const viewport: Viewport = { themeColor: "#0b0a09", colorScheme: "dark", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
