"use client";

import { AlertCircle, Loader2, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AnalysisError } from "@/types/brief";

const PIPELINE_STAGES = [
  "Reading client request",
  "Extracting requirements",
  "Verifying source evidence",
  "Detecting ambiguities",
  "Identifying missing decisions",
  "Preparing draft brief",
] as const;

interface AnalysisProgressCardProps {
  isAnalyzing: boolean;
  error: AnalysisError | null;
  onRetry: () => void;
}

function getErrorHeading(error: AnalysisError | null): string {
  switch (error?.code) {
    case "INPUT_TOO_LONG":
      return "Input exceeds character limit";
    case "EMPTY_INPUT":
      return "Client request required";
    case "RATE_LIMITED":
      return "Rate limit or quota reached";
    case "TIMEOUT":
      return "Analysis timed out";
    case "INVALID_AI_RESPONSE":
      return "AI response failed safety validation";
    case "AI_ERROR":
      return "AI analysis unavailable";
    default:
      return "Unable to analyze request";
  }
}

export function AnalysisProgressCard({
  isAnalyzing,
  error,
  onRetry,
}: AnalysisProgressCardProps) {
  if (!isAnalyzing && !error) {
    return null;
  }

  if (isAnalyzing) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="space-y-4 rounded-xl border border-primary/40 bg-background/80 p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Loader2
              className="size-4 animate-spin text-primary"
              aria-hidden="true"
            />
            <span className="font-heading text-sm font-semibold text-foreground">
              Extracting candidate requirements via Google Gemini
            </span>
          </div>
          <span className="text-xs text-muted-foreground">
            Processing request
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
        </div>

        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PIPELINE_STAGES.map((stage, index) => (
            <li
              key={stage}
              className={cn(
                "flex items-center gap-2 rounded-md border px-2.5 py-2 text-xs",
                index === 0 || index === 1
                  ? "border-primary/40 bg-primary/10 text-foreground"
                  : "border-border bg-card/50 text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "inline-flex size-4 shrink-0 items-center justify-center rounded-full text-[11px] font-medium",
                  index === 0 || index === 1
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground"
                )}
              >
                {index + 1}
              </span>
              <span>{stage}</span>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="flex flex-col justify-between gap-3 rounded-xl border border-status-missing-border bg-status-missing-bg p-4 text-sm text-foreground sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle
          className="mt-0.5 size-4 shrink-0 text-status-missing"
          aria-hidden="true"
        />
        <div className="space-y-1">
          <p className="font-heading font-semibold">{getErrorHeading(error)}</p>
          <p className="text-muted-foreground">
            {error?.message}
            {error?.retryAfterSeconds
              ? ` Suggested wait: ${error.retryAfterSeconds}s.`
              : ""}
          </p>
        </div>
      </div>

      {error?.retryable && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onRetry}
          className="min-h-10 shrink-0 border-status-missing-border bg-background/70"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          Retry analysis
        </Button>
      )}
    </div>
  );
}
