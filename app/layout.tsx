import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { MotionProvider } from "@/components/animations/MotionProvider";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { UnsavedWorkGuard } from "@/components/shared/UnsavedWorkGuard";
import "./globals.css";

const spaceGrotesk = localFont({
  src: "./fonts/space-grotesk-latin-wght-normal.woff2",
  weight: "300 700",
  style: "normal",
  variable: "--font-space-grotesk",
  fallback: ["system-ui", "sans-serif"],
  adjustFontFallback: "Arial",
  display: "swap",
});

const inter = localFont({
  src: "./fonts/inter-latin-wght-normal.woff2",
  weight: "100 900",
  style: "normal",
  variable: "--font-inter",
  fallback: ["system-ui", "sans-serif"],
  adjustFontFallback: "Arial",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "BriefReady — Evidence-Backed Project Briefs",
    template: "%s | BriefReady",
  },
  description:
    "Transform vague client project requests into structured, evidence-backed, and editable project briefs before development begins.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "dark",
  themeColor: "#0A0A0A",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${inter.variable} dark h-full antialiased`}
    >
      <body className="min-h-full bg-background text-foreground font-sans flex flex-col">
        <a
          href="#main-content"
          className="visually-hidden fixed top-3 left-3 z-50 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Skip to main content
        </a>
        <MotionProvider>
          <UnsavedWorkGuard />
          <SiteHeader />
          <main id="main-content" tabIndex={-1} className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </MotionProvider>
      </body>
    </html>
  );
}
