import type { Metadata, Viewport } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "CrateMaster — a Letterboxd for music",
    template: "%s · CrateMaster",
  },
  description:
    "Log the albums you have listened to, rate them, and build a wall of your collection.",
  applicationName: "CrateMaster",
};

export const viewport: Viewport = {
  themeColor: "#0a0a0c",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
