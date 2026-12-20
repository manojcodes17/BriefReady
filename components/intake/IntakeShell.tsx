"use client";

import { useId, useState } from "react";
import { AlertCircle, ArrowRight, Eraser, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  MAX_CLIENT_REQUEST_CHARS,
  PRIVACY_DISCLOSURE,
} from "@/lib/security/config";
import { validateAnalyzeRequestPayload } from "@/lib/validation/input";
import { useBriefStore } from "@/store/brief-store";
import type { AnalysisError } from "@/types/brief";

export function IntakeShell() {
  const textareaId = useId();
  const hintId = useId();
  const errorId = useId();

  const rawRequest = useBriefStore((state) => state.rawRequest);
  const analysisStatus = useBriefStore((state) => state.analysisStatus);
  const error = useBriefStore((state) => state.error);
  const setRawRequest = useBriefStore((state) => state.setRawRequest);
  const startAnalysis = useBriefStore((state) => state.startAnalysis);
  const setAnalysisError = useBriefStore((state) => state.setAnalysisError);
  const clearWorkspace = useBriefStore((state) => state.clearWorkspace);

  const [statusNote, setStatusNote] = useState<string | null>(null);

  const characterCount = rawRequest.length;
  const isOverLimit = characterCount > MAX_CLIENT_REQUEST_CHARS;
  const isSubmitting = analysisStatus === "analyzing";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    setStatusNote(null);

    const validation = validateAnalyzeRequestPayload({
      requestText: rawRequest,
    });

    if (!validation.ok) {
      setAnalysisError(validation.error);
      return;
    }

    startAnalysis();

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ requestText: validation.data.requestText }),
      });

      const payload = (await response.json()) as {
        error?: AnalysisError;
      };

      if (!response.ok) {
        setAnalysisError(
          payload.error ?? {
            code: "INTERNAL_ERROR",
            message: `Analysis request failed with status ${response.status}.`,
            retryable: response.status >= 500 && response.status !== 501,
          }
        );
        return;
      }

      setStatusNote("Analysis completed.");
    } catch {
      setAnalysisError({
        code: "AI_ERROR",
        message: "Unable to reach the analysis endpoint. Please try again.",
        retryable: true,
      });
    }
  }

  function handleClear() {
    clearWorkspace();
    setStatusNote(null);
  }

  return (
    <Card className="border border-border bg-card">
      <CardHeader>
        <CardTitle className="font-heading text-xl text-foreground">
          Client request intake
        </CardTitle>
        <CardDescription className="text-sm text-muted-foreground">
          Paste an unstructured client email, chat message, or project inquiry
          to verify request limits and pipeline readiness.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={textareaId}
                className="text-sm font-medium text-foreground"
              >
                Client project request
              </label>
              <span
                className={
                  isOverLimit
                    ? "text-xs font-medium text-status-missing"
                    : "text-xs text-muted-foreground"
                }
              >
                {characterCount.toLocaleString("en-US")} /{" "}
                {MAX_CLIENT_REQUEST_CHARS.toLocaleString("en-US")} characters
              </span>
            </div>

            <p id={hintId} className="text-xs text-muted-foreground">
              {PRIVACY_DISCLOSURE}
            </p>

            <Textarea
              id={textareaId}
              name="requestText"
              value={rawRequest}
              onChange={(event) => {
                setRawRequest(event.target.value);
                if (error) {
                  setStatusNote(null);
                }
              }}
              aria-describedby={error ? `${hintId} ${errorId}` : hintId}
              aria-invalid={error ? true : isOverLimit ? true : undefined}
              placeholder="Example: We need a five-page website with a contact form. Budget is ₹25,000 and launch is 15 January 2027."
              rows={7}
              className="min-h-40 resize-y border-input bg-background/60 px-3.5 py-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/75"
            />
          </div>

          {error && (
            <div
              id={errorId}
              role={error.code === "NOT_IMPLEMENTED" ? "status" : "alert"}
              aria-live="polite"
              className={
                error.code === "NOT_IMPLEMENTED"
                  ? "flex items-start gap-2.5 rounded-lg border border-status-unclear-border bg-status-unclear-bg px-3.5 py-3 text-sm text-foreground"
                  : "flex items-start gap-2.5 rounded-lg border border-status-missing-border bg-status-missing-bg px-3.5 py-3 text-sm text-foreground"
              }
            >
              {error.code === "NOT_IMPLEMENTED" ? (
                <Info
                  className="mt-0.5 size-4 shrink-0 text-status-unclear"
                  aria-hidden="true"
                />
              ) : (
                <AlertCircle
                  className="mt-0.5 size-4 shrink-0 text-status-missing"
                  aria-hidden="true"
                />
              )}
              <div className="space-y-1">
                <p className="font-medium">
                  {error.code === "NOT_IMPLEMENTED"
                    ? "Phase 1 Foundation Active (HTTP 501)"
                    : "Validation error"}
                </p>
                <p className="text-muted-foreground">{error.message}</p>
              </div>
            </div>
          )}

          {statusNote && (
            <p role="status" aria-live="polite" className="text-sm text-status-confirmed">
              {statusNote}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={handleClear}
              disabled={isSubmitting || rawRequest.length === 0}
              className="min-h-11 px-4"
            >
              <Eraser className="size-4" aria-hidden="true" />
              Clear input
            </Button>

            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting}
              className="min-h-11 px-5 font-medium"
            >
              <span>{isSubmitting ? "Validating..." : "Analyze Brief"}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
