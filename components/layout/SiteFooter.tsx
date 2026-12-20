import { PRIVACY_DISCLOSURE } from "@/lib/security/config";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-border bg-background">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p className="font-heading font-semibold text-foreground">
            BriefReady
          </p>
          <p className="max-w-xl">{PRIVACY_DISCLOSURE}</p>
        </div>
        <p className="shrink-0 text-sm text-muted-foreground">
          CodeWarriors India 2026 &middot; Team HexaNexus
        </p>
      </div>
    </footer>
  );
}
