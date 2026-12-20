"use client";

import { AlertTriangle, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AmbiguityFlag, EvidenceQuote } from "@/types/brief";

interface AmbiguityWarningsProps {
  ambiguities: readonly AmbiguityFlag[];
  onSelectEvidence: (ambiguityId: string, evidence: EvidenceQuote) => void;
}

export function AmbiguityWarnings({
  ambiguities,
  onSelectEvidence,
}: AmbiguityWarningsProps) {
  if (ambiguities.length === 0) return null;

  return (
    <section
      aria-label="Ambiguous wording detected"
      className="space-y-3 rounded-xl border border-status-unclear-border bg-status-unclear-bg/50 p-4"
    >
      <div className="flex items-center gap-2.5">
        <AlertTriangle
          className="size-4 shrink-0 text-status-unclear"
          aria-hidden="true"
        />
        <h2 className="font-heading text-base font-semibold text-foreground">
          Ambiguous expressions detected ({ambiguities.length})
        </h2>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {ambiguities.map((flag) => (
          <div
            key={flag.id}
            className="flex min-w-0 flex-col justify-between gap-2.5 rounded-lg border border-status-unclear-border/70 bg-background/80 p-3.5 text-sm"
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onSelectEvidence(flag.id, flag.evidence)}
                  className="h-auto min-h-9 max-w-full whitespace-normal justify-start border-status-unclear-border/70 bg-card px-2.5 py-1 text-left text-xs font-medium text-status-unclear hover:bg-secondary"
                >
                  <MapPin
                    className="size-3 shrink-0 text-status-unclear"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words">
                    &ldquo;{flag.term}&rdquo;
                  </span>
                </Button>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {flag.explanation}
              </p>
            </div>

            <p className="border-t border-border pt-2 text-xs leading-relaxed text-foreground/90">
              <span className="font-medium text-status-unclear">Clarify: </span>
              {flag.suggestedQuestion}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
