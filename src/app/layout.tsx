import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Garlic Books",
  description: "Orders, stock, cash and profit for a peeled garlic business",
  robots: { index: false, follow: false }, // keep it out of Google search
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Garlic Books", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#2b1027",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
