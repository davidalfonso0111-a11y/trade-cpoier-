import type { Metadata, Viewport } from "next";
import "@fontsource-variable/red-hat-display";
import "./globals.css";

const naam = process.env.NEXT_PUBLIC_APP_NAME || "DALFON Trading";

export const metadata: Metadata = {
  title: naam + " | Trading-dashboard",
  description: "Een persoonlijk trading-dashboard met live trades, een coach en deelbare kaartjes.",
};

export const viewport: Viewport = { themeColor: "#04070d", colorScheme: "dark", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
