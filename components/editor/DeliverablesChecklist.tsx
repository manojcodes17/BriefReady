"use client";

import { ClipboardCheck, Quote } from "lucide-react";
import { CopyButton } from "@/components/shared/CopyButton";
import { SourceLabel } from "@/components/shared/SourceLabel";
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
  onToggleDeliverable: (id: string) => void;
}

export function DeliverablesChecklist({
  deliverables,
  checklistProgress,
  onToggleDeliverable,
}: DeliverablesChecklistProps) {
  const completedCount = deliverables.filter(
    (item) => checklistProgress[item.id] ?? item.completed
  ).length;

  const copyText = formatDeliverablesChecklistText(
    deliverables,
    checklistProgress
  );

  return (
    <Card className="border border-border bg-card">
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="size-4 text-primary" aria-hidden="true" />
            <CardTitle className="font-heading text-lg text-foreground">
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

      <CardContent>
        {deliverables.length === 0 ? (
          <p className="rounded-lg border border-border bg-background/60 p-4 text-sm text-muted-foreground">
            No confirmed deliverables generated because no requirements are
            marked confirmed yet.
          </p>
        ) : (
          <div className="space-y-3">
            {deliverables.map((item) => {
              const checked = checklistProgress[item.id] ?? item.completed;
              const checkboxId = `deliverable-${item.id}`;

              return (
                <label
                  key={item.id}
                  htmlFor={checkboxId}
                  className={cn(
                    "flex cursor-pointer items-start gap-3.5 rounded-lg border p-4 transition-[border-color,background-color] duration-150",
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
                  <div className="flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={cn(
                          "font-heading text-sm font-semibold",
                          checked
                            ? "text-muted-foreground line-through"
                            : "text-foreground"
                        )}
                      >
                        {item.title}
                      </span>
                      <SourceLabel sourceType={item.sourceType} />
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {item.description}
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Quote className="size-3 text-primary" aria-hidden="true" />
                      <span>
                        Supporting quote: &ldquo;{item.supportingQuote}&rdquo;
                      </span>
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
