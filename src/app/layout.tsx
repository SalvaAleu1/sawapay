import type { Metadata, Viewport } from "next";
import "./globals.css";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export const metadata: Metadata = {
  title: "SawaPay — Simpler money for a connected Africa",
  description:
    "SawaPay is a digital wallet and payments platform for South Sudan and East Africa: send, receive, exchange, and accept money in one secure place.",
  metadataBase: process.env.APP_URL ? new URL(process.env.APP_URL) : undefined,
  openGraph: {
    title: "SawaPay — Simpler money for a connected Africa",
    description:
      "Send, receive, exchange, and accept money through one secure SawaPay platform.",
    type: "website"
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
