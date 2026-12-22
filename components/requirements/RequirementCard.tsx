"use client";

import { useState } from "react";
import {
  ChevronDown,
  MapPin,
  MessageSquareWarning,
  ShieldAlert,
} from "lucide-react";
import { SourceLabel } from "@/components/shared/SourceLabel";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { RequirementCodeBadge } from "@/components/traceability/traceability-badges";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { EvidenceQuote, Requirement } from "@/types/brief";

const CATEGORY_LABELS: Record<string, string> = {
  objective: "Objective",
  project_type: "Project type",
  pages_screens: "Pages or screens",
  functional: "Functional",
  non_functional: "Non-functional",
  deliverable: "Deliverable",
  deadline: "Deadline",
  budget: "Budget",
  technical: "Technical",
  hosting_deployment: "Hosting & deployment",
  content_ownership: "Content ownership",
  client_responsibility: "Client responsibility",
  developer_responsibility: "Developer responsibility",
  design: "Design style",
  revisions: "Revisions",
  acceptance_criteria: "Acceptance criteria",
};

interface RequirementCardProps {
  requirement: Requirement;
  requirementCode?: string;
  isSelected: boolean;
  activeEvidence: EvidenceQuote | null;
  onSelect: () => void;
  onSelectQuote: (evidence: EvidenceQuote) => void;
  onJumpToSourceMobile: (evidence: EvidenceQuote) => void;
}

export function RequirementCard({
  requirement,
  requirementCode,
  isSelected,
  activeEvidence,
  onSelect,
  onSelectQuote,
  onJumpToSourceMobile,
}: RequirementCardProps) {
  const [expanded, setExpanded] = useState(
    requirement.status !== "confirmed"
  );

  const hasEvidence = requirement.status !== "missing";
  const categoryLabel =
    CATEGORY_LABELS[requirement.category] ?? requirement.category;

  return (
    <article
      id={`requirement-${requirement.id}`}
      className={cn(
        "scroll-mt-24 rounded-xl border bg-card p-4 transition-[border-color,background-color] duration-150",
        isSelected
          ? "border-primary bg-card ring-1 ring-primary/40"
          : "border-border hover:border-input"
      )}
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
        <button
          type="button"
          onClick={onSelect}
          className="flex-1 rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          <div className="flex flex-wrap items-center gap-2">
            {requirementCode && <RequirementCodeBadge code={requirementCode} />}
            <span className="text-xs font-medium text-muted-foreground">
              {categoryLabel}
            </span>
          </div>
          <h3 className="mt-0.5 font-heading text-base font-semibold text-foreground">
            {requirement.title}
          </h3>
        </button>

        <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
          <StatusBadge status={requirement.status} />
          {requirement.title.startsWith("Explicit exclusion:") && (
            <span className="inline-flex items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
              Out of scope
            </span>
          )}
          {requirement.title.startsWith("Conditional:") && (
            <span className="inline-flex items-center rounded-full border border-status-unclear-border bg-status-unclear-bg/60 px-2.5 py-0.5 text-xs font-medium text-status-unclear">
              Conditional
            </span>
          )}
          <SourceLabel sourceType={requirement.sourceType} />
        </div>
      </div>

      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {requirement.description}
      </p>

      {hasEvidence ? (
        <div className="mt-3 space-y-2">
          <p className="text-xs font-medium text-foreground">
            Supporting client evidence
          </p>
          <div className="flex flex-wrap gap-2">
            {requirement.evidence.map((quote) => {
              const isActiveQuote =
                isSelected &&
                activeEvidence?.startOffset === quote.startOffset &&
                activeEvidence?.endOffset === quote.endOffset;

              return (
                <button
                  key={`${requirement.id}-${quote.startOffset}-${quote.endOffset}`}
                  type="button"
                  onClick={() => onSelectQuote(quote)}
                  className={cn(
                    "inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-left text-xs whitespace-normal transition-[border-color,background-color] duration-150",
                    isActiveQuote
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-background/70 text-muted-foreground hover:border-input hover:text-foreground"
                  )}
                >
                  <MapPin
                    className="size-3 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words">
                    &ldquo;{quote.quote}&rdquo;
                    {quote.occurrenceIndex > 0
                      ? ` (#${quote.occurrenceIndex + 1})`
                      : ""}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg:hidden">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onJumpToSourceMobile(requirement.evidence[0])}
              className="min-h-9 px-2 text-xs text-primary"
            >
              <MapPin className="size-3.5" aria-hidden="true" />
              Jump to source quote
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 rounded-lg border border-status-missing-border/70 bg-status-missing-bg/50 px-3 py-2 text-xs text-muted-foreground">
          Clarification prompt needed — no client quotation exists yet. Shown as
          an open question, not an assumed requirement.
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <ShieldAlert className="size-3.5 text-status-unclear" aria-hidden="true" />
          Review status:{" "}
          <span className="font-medium text-foreground">
            {requirement.humanReviewStatus.replace("_", " ")}
          </span>
        </span>

        {(requirement.clarificationReason ||
          (hasEvidence && requirement.verification.semanticNote)) && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-8 items-center gap-1 rounded px-2 py-1 text-xs font-medium text-foreground hover:bg-secondary"
          >
            <span>{expanded ? "Hide details" : "Show details"}</span>
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform duration-150",
                expanded && "rotate-180"
              )}
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {expanded &&
        (requirement.clarificationReason ||
          (hasEvidence && requirement.verification.semanticNote)) && (
          <div className="mt-2.5 space-y-2 rounded-lg border border-border bg-background/60 p-3 text-xs">
            {requirement.clarificationReason && (
              <div className="flex items-start gap-2">
                <MessageSquareWarning
                  className="mt-0.5 size-3.5 shrink-0 text-status-unclear"
                  aria-hidden="true"
                />
                <p className="leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground">
                    Clarification note:{" "}
                  </span>
                  {requirement.clarificationReason}
                </p>
              </div>
            )}
            {hasEvidence && requirement.verification.semanticNote && (
              <p className="leading-relaxed text-muted-foreground">
                <span className="font-medium text-foreground">
                  Verification check:{" "}
                </span>
                {requirement.verification.semanticNote}
              </p>
            )}
          </div>
        )}
    </article>
  );
}
