"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown, CircleDashed, Gauge } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ReadinessScore } from "@/types/brief";

export function ReadinessCard({ readiness }: { readiness: ReadinessScore }) {
  const [expanded, setExpanded] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  const notApplicableCount =
    readiness.totalCategories - readiness.applicableTotal;

  return (
    <Card className="border border-border bg-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Gauge className="size-4 text-primary" aria-hidden="true" />
              <CardTitle className="font-heading text-lg text-foreground">
                Brief readiness indicator
              </CardTitle>
            </div>
            <CardDescription className="text-sm text-muted-foreground">
              Deterministic count of settled project decisions—not an AI
              confidence score or guarantee of project completeness.
            </CardDescription>
          </div>

          <div className="text-left sm:text-right">
            <p className="font-heading text-xl font-bold text-foreground">
              {readiness.summaryLabel}
            </p>
            {notApplicableCount > 0 && (
              <p className="text-xs text-muted-foreground">
                {notApplicableCount} of 9 marked not applicable
              </p>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div
          role="img"
          aria-label={`Brief readiness: ${readiness.summaryLabel}`}
          className="grid grid-cols-9 gap-1.5"
        >
          {readiness.categories.map((item, idx) => {
            const isSettled = item.status === "settled";
            const isNotApplicable = item.status === "not_applicable";

            return (
              <motion.div
                key={item.category}
                title={`${item.label}: ${item.status.replace("_", " ")}`}
                initial={
                  prefersReducedMotion ? false : { scaleX: 0.6, opacity: 0.7 }
                }
                animate={{ scaleX: 1, opacity: 1 }}
                transition={{ duration: 0.25, delay: idx * 0.02 }}
                className={cn(
                  "h-2.5 origin-left rounded-sm border",
                  isSettled
                    ? "border-status-confirmed-border bg-status-confirmed"
                    : isNotApplicable
                      ? "border-dashed border-border bg-transparent"
                      : "border-border bg-secondary"
                )}
              />
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs bg-status-confirmed" />
              Settled ({readiness.settledCount})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-xs border border-border bg-secondary" />
              Needs clarification (
              {readiness.applicableTotal - readiness.settledCount})
            </span>
          </div>

          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground transition-[background-color] duration-150 hover:bg-secondary"
          >
            <span>
              {expanded ? "Hide 9-category breakdown" : "Show 9-category breakdown"}
            </span>
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform duration-150",
                expanded && "rotate-180"
              )}
              aria-hidden="true"
            />
          </button>
        </div>

        {expanded && (
          <div className="grid gap-2 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-3">
            {readiness.categories.map((cat) => {
              const settled = cat.status === "settled";
              return (
                <div
                  key={cat.category}
                  className="rounded-lg border border-border bg-background/60 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-foreground">
                      {cat.label}
                    </span>
                    {settled ? (
                      <CheckCircle2
                        className="size-3.5 shrink-0 text-status-confirmed"
                        aria-label="Settled"
                      />
                    ) : (
                      <CircleDashed
                        className="size-3.5 shrink-0 text-status-unclear"
                        aria-label={
                          cat.status === "not_applicable"
                            ? "Not applicable"
                            : "Unresolved"
                        }
                      />
                    )}
                  </div>
                  <p className="mt-1 leading-relaxed text-muted-foreground">
                    {cat.reason}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
