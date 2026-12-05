import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: {
    default: "Skróty YT — Inbox skrótów YouTube",
    template: "%s · Skróty YT",
  },
  description:
    "Głębokie, merytoryczne skróty filmów z wybranych kanałów YouTube po polsku.",
  applicationName: "Skróty YT",
  appleWebApp: {
    capable: true,
    title: "Skróty YT",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F5F7" },
    { media: "(prefers-color-scheme: dark)", color: "#0A0A0C" },
  ],
};

/**
 * Minimal inline FOUC-prevention script.
 * Applies stored light/dark preference before first paint and keeps
 * <meta name="color-scheme">, data-theme, and <meta name="theme-color"> synced.
 */
const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){document.documentElement.dataset.theme=s;var m=document.querySelector('meta[name="color-scheme"]');if(m){m.setAttribute("content",s);}var t=document.querySelectorAll('meta[name="theme-color"]');var c=s==="dark"?"#0A0A0C":"#F5F5F7";for(var i=0;i<t.length;i++){t[i].setAttribute("content",c);t[i].removeAttribute("media");}}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pl"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col bg-page text-ink selection:bg-accent/20">
        {children}
      </body>
    </html>
  );
}
