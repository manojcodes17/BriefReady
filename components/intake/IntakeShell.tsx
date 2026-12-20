"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Eraser, Sparkles } from "lucide-react";
import { AnalysisProgressCard } from "@/components/intake/AnalysisProgressCard";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { SAMPLE_REQUEST_PRESETS } from "@/lib/fixtures/dev-preview";
import {
  MAX_CLIENT_REQUEST_CHARS,
  PRIVACY_DISCLOSURE,
} from "@/lib/security/config";
import { validateAnalyzeRequestPayload } from "@/lib/validation/input";
import { AnalysisResultSchema } from "@/lib/validation/schemas";
import { useBriefStore } from "@/store/brief-store";
import type { AnalysisError } from "@/types/brief";

export function IntakeShell() {
  const router = useRouter();
  const textareaId = useId();
  const presetId = useId();
  const hintId = useId();
  const submittingRef = useRef(false);

  const rawRequest = useBriefStore((state) => state.rawRequest);
  const analysisStatus = useBriefStore((state) => state.analysisStatus);
  const error = useBriefStore((state) => state.error);
  const setRawRequest = useBriefStore((state) => state.setRawRequest);
  const startAnalysis = useBriefStore((state) => state.startAnalysis);
  const setAnalysisSuccess = useBriefStore((state) => state.setAnalysisSuccess);
  const setAnalysisError = useBriefStore((state) => state.setAnalysisError);
  const clearWorkspace = useBriefStore((state) => state.clearWorkspace);

  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    SAMPLE_REQUEST_PRESETS[0]?.id ?? "business"
  );

  const characterCount = rawRequest.length;
  const isOverLimit = characterCount > MAX_CLIENT_REQUEST_CHARS;
  const isSubmitting = analysisStatus === "analyzing";

  async function runAnalysis() {
    if (submittingRef.current || isSubmitting) return;

    const validation = validateAnalyzeRequestPayload({
      requestText: rawRequest,
    });

    if (!validation.ok) {
      setAnalysisError(validation.error);
      return;
    }

    submittingRef.current = true;
    startAnalysis();

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ requestText: validation.data.requestText }),
      });

      let payload: {
        result?: unknown;
        error?: AnalysisError;
      } | null = null;

      try {
        payload = (await response.json()) as {
          result?: unknown;
          error?: AnalysisError;
        };
      } catch {
        payload = null;
      }

      if (!response.ok) {
        setAnalysisError(
          payload?.error ?? {
            code: "INTERNAL_ERROR",
            message: `Analysis request failed with HTTP ${response.status}. Your input has been preserved so you can retry.`,
            retryable: response.status >= 500 || response.status === 429,
          }
        );
        return;
      }

      const parsed = AnalysisResultSchema.safeParse(payload?.result);
      if (!parsed.success) {
        setAnalysisError({
          code: "INVALID_AI_RESPONSE",
          message:
            "Server analysis payload failed client schema verification. Your input has been preserved so you can retry.",
          retryable: true,
        });
        return;
      }

      setAnalysisSuccess(parsed.data);
      router.push("/review");
    } catch {
      setAnalysisError({
        code: "AI_ERROR",
        message:
          "Network failure while contacting the analysis endpoint. Your input has been preserved so you can retry.",
        retryable: true,
      });
    } finally {
      submittingRef.current = false;
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runAnalysis();
  }

  function handleTrySample() {
    const preset =
      SAMPLE_REQUEST_PRESETS.find((item) => item.id === selectedPresetId) ??
      SAMPLE_REQUEST_PRESETS[0];
    if (!preset) return;
    setRawRequest(preset.requestText);
  }

  function handlePresetChange(nextId: string) {
    setSelectedPresetId(nextId);
    const preset = SAMPLE_REQUEST_PRESETS.find((item) => item.id === nextId);
    if (preset) {
      setRawRequest(preset.requestText);
    }
  }

  return (
    <Card
      id="intake-form"
      className="scroll-mt-24 border border-border bg-card shadow-sm"
    >
      <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle as="h2" className="font-heading text-xl text-foreground">
            Paste client project request
          </CardTitle>
          <CardDescription className="text-sm text-muted-foreground">
            Paste raw client emails, chat threads, or call notes to separate
            confirmed scope from gaps before quoting.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={presetId} className="visually-hidden">
            Sample request preset
          </label>
          <select
            id={presetId}
            value={selectedPresetId}
            onChange={(event) => handlePresetChange(event.target.value)}
            disabled={isSubmitting}
            className="min-h-10 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs font-medium text-foreground"
          >
            {SAMPLE_REQUEST_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                Sample: {preset.label}
              </option>
            ))}
          </select>

          <Button
            type="button"
            variant="outline"
            size="default"
            onClick={handleTrySample}
            disabled={isSubmitting}
            className="min-h-10 px-3"
          >
            <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
            Try Sample Request
          </Button>
        </div>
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

            <Textarea
              id={textareaId}
              name="requestText"
              value={rawRequest}
              onChange={(event) => setRawRequest(event.target.value)}
              aria-describedby={hintId}
              aria-invalid={error || isOverLimit ? true : undefined}
              placeholder="Example: We need a five-page website with a contact form. Our budget is ₹25,000 and delivery is required by 15 January 2027."
              rows={7}
              className="min-h-44 resize-y border-input bg-background/75 px-3.5 py-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/75"
            />

            <p id={hintId} className="text-xs leading-relaxed text-muted-foreground">
              {PRIVACY_DISCLOSURE}
            </p>
          </div>

          <AnalysisProgressCard
            isAnalyzing={isSubmitting}
            error={error}
            onRetry={() => void runAnalysis()}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={clearWorkspace}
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
              className="min-h-11 px-6 font-medium transition-[background-color,transform] duration-150 hover:bg-primary/90 active:scale-[0.99]"
            >
              <span>{isSubmitting ? "Analyzing..." : "Analyze Brief"}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
