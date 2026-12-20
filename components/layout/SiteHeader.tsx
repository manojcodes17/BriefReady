"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileCheck2, Menu, X } from "lucide-react";
import { motion, useReducedMotion, useScroll, useSpring } from "framer-motion";
import { cn } from "@/lib/utils";
import { useBriefStore } from "@/store/brief-store";

const NAV_LINKS = [
  { href: "/", label: "Intake", routeOnly: true },
  { href: "/#how-it-works", label: "How It Works", routeOnly: false },
  { href: "/#features", label: "Features", routeOnly: false },
  { href: "/review", label: "Review", routeOnly: true },
  { href: "/brief", label: "Brief", routeOnly: true },
  { href: "/questions", label: "Questions", routeOnly: true },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const [openForPathname, setOpenForPathname] = useState<string | null>(null);
  const mobileOpen = openForPathname === pathname;
  const mobileMenuId = useId();
  const prefersReducedMotion = useReducedMotion();
  const hasAnalysis = useBriefStore((state) => Boolean(state.analysisResult));
  const isPreview = useBriefStore((state) => state.isPreviewFixture);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpenForPathname(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/92 backdrop-blur-md">
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          style={{ scaleX: smoothProgress }}
          className="h-0.5 w-full origin-left bg-primary"
        />
      )}

      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2.5 font-heading text-lg font-bold tracking-tight text-foreground"
          >
            <span className="inline-flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <FileCheck2 className="size-4" aria-hidden="true" />
            </span>
            <span>BriefReady</span>
          </Link>

          {hasAnalysis && (
            <span className="hidden rounded-full border border-border bg-card px-2.5 py-0.5 text-xs text-muted-foreground xl:inline-flex">
              {isPreview ? "UI Fixture Active" : "Brief Active"}
            </span>
          )}
        </div>

        <nav
          aria-label="Primary"
          className="hidden items-center gap-1 lg:flex"
        >
          {NAV_LINKS.map((item) => {
            const isActive = item.routeOnly && pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "relative inline-flex min-h-10 items-center rounded-md px-3 py-2 text-sm font-medium transition-[color,background-color] duration-150",
                  isActive
                    ? "bg-card text-foreground ring-1 ring-border"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                )}
              >
                <span>{item.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-primary"
                  />
                )}
              </Link>
            );
          })}
          <Link
            href="/#intake-form"
            className="ml-2 inline-flex min-h-10 items-center rounded-md bg-primary px-3.5 py-2 text-sm font-medium text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-primary/90 active:translate-y-px"
          >
            Get Started
          </Link>
        </nav>

        <button
          type="button"
          aria-expanded={mobileOpen}
          aria-controls={mobileMenuId}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          onClick={() =>
            setOpenForPathname((prev) => (prev === pathname ? null : pathname))
          }
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-border bg-card text-foreground transition-[background-color] duration-150 hover:bg-secondary lg:hidden"
        >
          {mobileOpen ? (
            <X className="size-5" aria-hidden="true" />
          ) : (
            <Menu className="size-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen && (
        <nav
          id={mobileMenuId}
          aria-label="Mobile navigation"
          className="border-t border-border bg-background px-4 py-3 lg:hidden"
        >
          <ul className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => {
              const isActive = item.routeOnly && pathname === item.href;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpenForPathname(null)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center justify-between rounded-md px-3 py-2 text-sm font-medium transition-[color,background-color] duration-150",
                      isActive
                        ? "bg-card text-primary ring-1 ring-border"
                        : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                    )}
                  >
                    <span>{item.label}</span>
                  </Link>
                </li>
              );
            })}
            <li className="pt-2">
              <Link
                href="/#intake-form"
                onClick={() => setOpenForPathname(null)}
                className="flex min-h-11 items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
              >
                Get Started
              </Link>
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
