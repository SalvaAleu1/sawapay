import type { Metadata, Viewport } from "next";
import "./globals.css";

const siteUrl = "https://sawapay.ltd";
const brandLogo = "/sawapay-logo.svg";

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "SawaPay | Digital Wallet, Business Payments & Payment APIs",
    template: "%s | SawaPay"
  },
  description:
    "Manage digital payments with SawaPay. Explore wallet transfers, business payment collection, hosted checkout, and developer APIs in one platform.",
  applicationName: "SawaPay",
  keywords: [
    "SawaPay",
    "digital wallet",
    "digital payments",
    "online payments",
    "money transfers",
    "business payments",
    "payment links",
    "QR payments",
    "hosted checkout",
    "payment gateway",
    "payment API",
    "developer payment integration",
    "merchant payments"
  ],
  icons: {
    icon: [{ url: brandLogo, type: "image/svg+xml" }],
    shortcut: [{ url: brandLogo, type: "image/svg+xml" }],
    apple: [{ url: brandLogo, type: "image/svg+xml" }]
  },
  alternates: { canonical: "/" },
  openGraph: {
    title: "SawaPay | Digital Wallet, Business Payments & Payment APIs",
    description:
      "One platform for digital wallet services, business payment collection, hosted checkout, and developer payment integrations.",
    url: siteUrl,
    siteName: "SawaPay",
    type: "website",
    locale: "en_US",
    images: [{ url: brandLogo, alt: "SawaPay logo" }]
  },
  twitter: {
    card: "summary",
    title: "SawaPay | Digital Wallet, Business Payments & Payment APIs",
    description:
      "Explore digital wallet services, business payments, hosted checkout, and developer payment integrations with SawaPay.",
    images: [brandLogo]
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1
    }
  }
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
