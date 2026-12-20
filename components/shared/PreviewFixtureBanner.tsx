"use client";

import { FlaskConical, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useBriefStore } from "@/store/brief-store";

export function PreviewFixtureBanner() {
  const isPreviewFixture = useBriefStore((state) => state.isPreviewFixture);
  const clearWorkspace = useBriefStore((state) => state.clearWorkspace);

  if (!isPreviewFixture) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-foreground"
    >
      <div className="flex items-start gap-2.5 sm:items-center">
        <FlaskConical
          className="mt-0.5 size-4 shrink-0 text-primary sm:mt-0"
          aria-hidden="true"
        />
        <p>
          <span className="font-semibold text-primary">
            Development UI Preview Fixture
          </span>
          <span className="ml-2 text-muted-foreground">
            Displaying sample structured data for UI inspection only. This is
            not live AI analysis.
          </span>
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={clearWorkspace}
        className="min-h-9 border-primary/40 bg-background/80 text-foreground hover:bg-background"
      >
        <X className="size-3.5" aria-hidden="true" />
        Exit preview
      </Button>
    </div>
  );
}
