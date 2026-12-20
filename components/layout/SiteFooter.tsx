import Link from "next/link";
import { PRIVACY_DISCLOSURE } from "@/lib/security/config";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 text-sm text-muted-foreground sm:px-6">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-start">
          <div className="max-w-xl space-y-2">
            <p className="font-heading text-base font-semibold text-foreground">
              BriefReady
            </p>
            <p className="leading-relaxed">
              Evidence-backed requirement extraction and project brief drafting
              for developers and freelancers.
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {PRIVACY_DISCLOSURE}
            </p>
          </div>

          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link
              href="/"
              className="inline-flex min-h-10 items-center text-sm text-muted-foreground transition-[color] duration-150 hover:text-foreground"
            >
              Intake
            </Link>
            <Link
              href="/#how-it-works"
              className="inline-flex min-h-10 items-center text-sm text-muted-foreground transition-[color] duration-150 hover:text-foreground"
            >
              How It Works
            </Link>
            <Link
              href="/#features"
              className="inline-flex min-h-10 items-center text-sm text-muted-foreground transition-[color] duration-150 hover:text-foreground"
            >
              Features
            </Link>
            <Link
              href="/review"
              className="inline-flex min-h-10 items-center text-sm text-muted-foreground transition-[color] duration-150 hover:text-foreground"
            >
              Review
            </Link>
            <Link
              href="/brief"
              className="inline-flex min-h-10 items-center text-sm text-muted-foreground transition-[color] duration-150 hover:text-foreground"
            >
              Brief
            </Link>
            <Link
              href="/questions"
              className="inline-flex min-h-10 items-center text-sm text-muted-foreground transition-[color] duration-150 hover:text-foreground"
            >
              Questions
            </Link>
          </nav>
        </div>

        <div className="flex flex-col justify-between gap-2 border-t border-border pt-4 text-xs sm:flex-row sm:items-center">
          <p>
            Core principle: AI proposes. Code verifies. Humans approve.
          </p>
          <p className="text-foreground/90">
            CodeWarriors India 2026 &middot; Team HexaNexus (pending final confirmation)
          </p>
        </div>
      </div>
    </footer>
  );
}
