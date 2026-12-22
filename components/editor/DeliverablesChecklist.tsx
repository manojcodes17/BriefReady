"use client";

import { ClipboardCheck, Quote } from "lucide-react";
import { CopyButton } from "@/components/shared/CopyButton";
import { SourceLabel } from "@/components/shared/SourceLabel";
import { RequirementCodeBadge } from "@/components/traceability/traceability-badges";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDeliverablesChecklistText } from "@/lib/generators/text-export";
import { cn } from "@/lib/utils";
import type { Deliverable } from "@/types/brief";

interface DeliverablesChecklistProps {
  deliverables: readonly Deliverable[];
  checklistProgress: Record<string, boolean>;
  pendingEditedCount?: number;
  requirementCodeMap?: Record<string, string>;
  onToggleDeliverable: (id: string) => void;
}

export function DeliverablesChecklist({
  deliverables,
  checklistProgress,
  pendingEditedCount = 0,
  requirementCodeMap,
  onToggleDeliverable,
}: DeliverablesChecklistProps) {
  const completedCount = deliverables.filter(
    (item) => checklistProgress[item.id] ?? item.completed
  ).length;

  const copyText = formatDeliverablesChecklistText(
    deliverables,
    checklistProgress,
    pendingEditedCount > 0
  );

  return (
    <Card className="border border-border bg-card">
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="size-4 text-primary" aria-hidden="true" />
            <CardTitle as="h2" className="font-heading text-lg text-foreground">
              Deliverables checklist
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-muted-foreground">
            Generated strictly from confirmed client requirements. Checked
            items record user progress, not client approval.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-medium text-foreground">
            {completedCount} of {deliverables.length} completed
          </span>
          <CopyButton
            text={copyText}
            label="Copy Checklist"
            copiedLabel="Checklist copied"
            disabled={deliverables.length === 0}
          />
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {pendingEditedCount > 0 && deliverables.length > 0 && (
          <p
            role="status"
            className="rounded-lg border border-status-unclear-border bg-status-unclear-bg/40 px-3.5 py-2.5 text-xs leading-relaxed text-status-unclear"
          >
            Why original deliverables remain unchanged: {pendingEditedCount}{" "}
            modified requirement(s) are currently under Pending client approval.
            This checklist retains the original verified client-stated items
            until the client confirms any edits.
          </p>
        )}

        {deliverables.length === 0 ? (
          <p className="rounded-lg border border-border bg-background/60 p-4 text-sm text-muted-foreground">
            No confirmed deliverables generated because no requirements are
            marked confirmed yet.
          </p>
        ) : (
          <div className="space-y-3">
            {deliverables.map((item) => {
              const checked = checklistProgress[item.id] ?? item.completed;
              const checkboxId = `deliverable-checkbox-${item.id}`;
              const reqCode = item.supportingRequirementId
                ? requirementCodeMap?.[item.supportingRequirementId]
                : undefined;

              return (
                <div
                  key={item.id}
                  id={`deliverable-${item.id}`}
                  className={cn(
                    "flex scroll-mt-24 items-start gap-3.5 rounded-lg border p-4 transition-[border-color,background-color] duration-150",
                    checked
                      ? "border-status-confirmed-border bg-status-confirmed-bg/35"
                      : "border-border bg-background/60 hover:border-input"
                  )}
                >
                  <Checkbox
                    id={checkboxId}
                    checked={checked}
                    onCheckedChange={() => onToggleDeliverable(item.id)}
                    className="mt-1 size-5"
                  />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor={checkboxId}
                        className={cn(
                          "cursor-pointer font-heading text-sm font-semibold break-words",
                          checked
                            ? "text-muted-foreground line-through"
                            : "text-foreground"
                        )}
                      >
                        {item.title}
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {reqCode && (
                          <a
                            href="#traceability-matrix"
                            aria-label={`View ${reqCode} in traceability matrix`}
                            className="inline-flex min-h-6 items-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                          >
                            <RequirementCodeBadge code={reqCode} />
                          </a>
                        )}
                        <SourceLabel sourceType={item.sourceType} />
                      </div>
                    </div>
                    <p className="break-words text-sm text-muted-foreground">
                      {item.description}
                    </p>
                    <p className="flex flex-wrap items-center gap-1.5 break-words text-xs text-muted-foreground">
                      <Quote
                        className="size-3 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 break-words">
                        Supporting quote: &ldquo;{item.supportingQuote}&rdquo;
                      </span>
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
