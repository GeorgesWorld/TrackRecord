import type { Metadata, Viewport } from "next";
import { Baloo_2, Quicksand } from "next/font/google";

import { defaultMode } from "@/lib/theme";

import "./globals.css";

const quicksand = Quicksand({
  subsets: ["latin"],
  variable: "--font-quicksand",
  display: "swap",
});

const baloo = Baloo_2({
  subsets: ["latin"],
  variable: "--font-baloo",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "TrackRecord — a Letterboxd for music",
    template: "%s · TrackRecord",
  },
  description:
    "Log the albums you have listened to, rate them, and build a wall of your collection.",
  applicationName: "TrackRecord",
};

export const viewport: Viewport = {
  themeColor: "#242424",
  colorScheme: "dark light",
};

const themeScript = `(function(){try{var m=localStorage.getItem("tr-mode");if(m!=="dark"&&m!=="light")m="dark";var r=document.documentElement;r.dataset.mode=m;var e=document.querySelector('meta[name="theme-color"]');if(e)e.setAttribute("content",m==="light"?"#f6f5ef":"#242424");}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      data-mode={defaultMode}
      className={`${quicksand.variable} ${baloo.variable}`}
      suppressHydrationWarning
    >
      <body className="font-sans antialiased">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {children}
      </body>
    </html>
  );
}
