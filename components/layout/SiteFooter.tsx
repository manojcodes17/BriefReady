import { PRIVACY_DISCLOSURE } from "@/lib/security/config";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 text-sm text-muted-foreground sm:px-6">
        <div className="grid gap-6 md:grid-cols-12 md:items-start">
          <div className="space-y-2 md:col-span-5">
            <p className="font-heading text-base font-semibold text-foreground">
              BriefReady
            </p>
            <p className="max-w-md leading-relaxed">
              Evidence-backed requirement extraction and project brief drafting
              for developers and freelancers.
            </p>
          </div>

          <div className="md:col-span-7 md:flex md:justify-end">
            <p className="max-w-xl text-xs leading-relaxed text-muted-foreground md:border-l md:border-border/80 md:pl-6">
              {PRIVACY_DISCLOSURE}
            </p>
          </div>
        </div>

        <div className="flex flex-col justify-between gap-2 border-t border-border pt-4 text-xs sm:flex-row sm:items-center">
          <p>
            Core principle: AI proposes. Code verifies. Humans approve.
          </p>
          <p className="text-foreground/90">
            CodeWarriors India 2026 &middot; Team HexaNexus
          </p>
        </div>
      </div>
    </footer>
  );
}
