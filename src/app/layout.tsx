import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const inter = localFont({ src: "./fonts/inter-latin-wght-normal.woff2", variable: "--font-inter", weight: "100 900", display: "swap" });

export const metadata: Metadata = {
  title: "Garlic Books",
  description: "Orders, stock, customers and profit for a peeled garlic business",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Garlic Books", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#1f5a3d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
