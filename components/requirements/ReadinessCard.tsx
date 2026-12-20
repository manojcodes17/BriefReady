"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Gauge,
  MinusCircle,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Badge } from "@/components/ui/badge";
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

  const notApplicableCategories = readiness.categories.filter(
    (c) => c.status === "not_applicable"
  );
  const notApplicableCount = notApplicableCategories.length;
  const settledCategories = readiness.categories.filter(
    (c) => c.status === "settled"
  );
  const unresolvedCategories = readiness.categories.filter(
    (c) => c.status === "unresolved"
  );

  return (
    <Card className="border border-border bg-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Gauge className="size-4 text-primary" aria-hidden="true" />
              <CardTitle as="h2" className="font-heading text-lg text-foreground">
                Brief readiness indicator
              </CardTitle>
            </div>
            <CardDescription className="text-sm text-muted-foreground">
              Objective count of settled project decisions—not an AI confidence
              score or guarantee of project completeness.
            </CardDescription>
          </div>

          <div className="text-left sm:text-right">
            <p className="font-heading text-xl font-bold text-foreground">
              {readiness.summaryLabel}
            </p>
            {notApplicableCount > 0 && (
              <p className="text-xs text-muted-foreground">
                Denominator adjusted from {readiness.totalCategories} to{" "}
                {readiness.applicableTotal} ({notApplicableCount} not applicable
                to this project scope)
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
          {readiness.categories.map((item) => {
            const isSettled = item.status === "settled";
            const isNotApplicable = item.status === "not_applicable";

            return (
              <motion.div
                key={item.category}
                title={`${item.label}: ${item.status.replace("_", " ")}`}
                initial={false}
                animate={{
                  scaleX: 1,
                  opacity: isSettled ? 1 : isNotApplicable ? 0.65 : 0.9,
                }}
                transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                className={cn(
                  "h-2.5 origin-left rounded-sm border transition-colors duration-200",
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

        <div className="space-y-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center justify-between gap-2">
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
              {notApplicableCount > 0 && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-xs border border-dashed border-border bg-transparent" />
                  Not applicable ({notApplicableCount})
                </span>
              )}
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

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
            <span>
              <strong className="font-medium text-foreground">Settled:</strong>{" "}
              {settledCategories.length > 0
                ? settledCategories.map((c) => c.label).join(", ")
                : "None yet"}
            </span>
            {unresolvedCategories.length > 0 && (
              <span>
                <strong className="font-medium text-foreground">
                  Requires clarification:
                </strong>{" "}
                {unresolvedCategories.map((c) => c.label).join(", ")}
              </span>
            )}
          </div>
        </div>

        {expanded && (
          <div className="grid gap-2 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-3">
            {readiness.categories.map((cat) => {
              const settled = cat.status === "settled";
              const notApplicable = cat.status === "not_applicable";
              return (
                <div
                  key={cat.category}
                  className="rounded-lg border border-border bg-background/60 p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {settled ? (
                        <CheckCircle2
                          className="size-3.5 shrink-0 text-status-confirmed"
                          aria-hidden="true"
                        />
                      ) : notApplicable ? (
                        <MinusCircle
                          className="size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      ) : (
                        <CircleDashed
                          className="size-3.5 shrink-0 text-status-unclear"
                          aria-hidden="true"
                        />
                      )}
                      <span className="font-medium text-foreground">
                        {cat.label}
                      </span>
                    </div>

                    <Badge
                      variant="outline"
                      className={cn(
                        "h-5 shrink-0 rounded-full px-2 text-[10px] font-medium",
                        settled
                          ? "border-status-confirmed-border bg-status-confirmed-bg text-status-confirmed"
                          : notApplicable
                            ? "border-dashed border-border bg-transparent text-muted-foreground"
                            : "border-status-unclear-border bg-status-unclear-bg text-status-unclear"
                      )}
                    >
                      {settled
                        ? "Settled"
                        : notApplicable
                          ? "Not applicable"
                          : "Unresolved"}
                    </Badge>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-muted-foreground">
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
