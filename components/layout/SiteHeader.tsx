"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileCheck2 } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Intake" },
  { href: "/review", label: "Review" },
  { href: "/brief", label: "Brief" },
  { href: "/questions", label: "Questions" },
] as const;

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 font-heading text-lg font-bold tracking-tight text-foreground"
        >
          <span className="inline-flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <FileCheck2 className="size-4" aria-hidden="true" />
          </span>
          <span>BriefReady</span>
        </Link>

        <nav aria-label="Primary" className="flex flex-wrap items-center gap-1 sm:gap-2">
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-10 items-center rounded-md px-3 py-2 text-sm font-medium transition-[color,background-color] duration-150",
                  isActive
                    ? "bg-card text-primary ring-1 ring-border"
                    : "text-muted-foreground hover:bg-card/60 hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
