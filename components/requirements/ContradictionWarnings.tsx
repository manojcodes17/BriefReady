"use client";

import { AlertOctagon, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ContradictionFlag, EvidenceQuote } from "@/types/brief";

interface ContradictionWarningsProps {
  contradictions: readonly ContradictionFlag[];
  onSelectEvidence: (requirementId: string, evidence: EvidenceQuote) => void;
}

export function ContradictionWarnings({
  contradictions,
  onSelectEvidence,
}: ContradictionWarningsProps) {
  if (contradictions.length === 0) return null;

  return (
    <section
      aria-label="Potential requirement conflicts"
      className="space-y-3 rounded-xl border border-status-missing-border bg-status-missing-bg/65 p-4"
    >
      <div className="flex items-center gap-2.5">
        <AlertOctagon
          className="size-4 shrink-0 text-status-missing"
          aria-hidden="true"
        />
        <h2 className="font-heading text-base font-semibold text-foreground">
          Potential conflicts detected ({contradictions.length})
        </h2>
      </div>

      <div className="space-y-3">
        {contradictions.map((flag) => (
          <div
            key={flag.id}
            className="space-y-2.5 rounded-lg border border-status-missing-border/70 bg-background/80 p-3.5 text-sm"
          >
            <p className="font-medium text-foreground">{flag.summary}</p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {flag.explanation}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              {flag.statements.map((stmt, idx) => (
                <Button
                  key={`${flag.id}-stmt-${idx}`}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onSelectEvidence(
                      stmt.requirementId ?? flag.id,
                      stmt.evidence
                    )
                  }
                  className="h-auto min-h-9 max-w-full whitespace-normal justify-start border-status-missing-border/70 bg-card px-2.5 py-1.5 text-left text-xs text-foreground hover:bg-secondary"
                >
                  <MapPin
                    className="size-3 shrink-0 text-status-missing"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words">
                    &ldquo;{stmt.evidence.quote}&rdquo;
                  </span>
                </Button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
