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
    default: "TrackRecord — Your music journal",
    template: "%s · TrackRecord",
  },
  description:
    "Track the albums you have listened to, rate them, and keep a journal of your collection.",
  applicationName: "TrackRecord",
};

export const viewport: Viewport = {
  themeColor: "#242424",
  colorScheme: "dark light",
};

const themeScript = `(function(){try{var s=localStorage.getItem("tr-mode");if(s!=="dark"&&s!=="light"&&s!=="auto")s="dark";var d=window.matchMedia("(prefers-color-scheme: dark)").matches;var m=s==="auto"?(d?"dark":"light"):s;var r=document.documentElement;r.dataset.mode=m;r.dataset.theme=s;var e=document.querySelector('meta[name="theme-color"]');if(e)e.setAttribute("content",m==="light"?"#f6f5ef":"#242424");}catch(e){}})();`;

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
