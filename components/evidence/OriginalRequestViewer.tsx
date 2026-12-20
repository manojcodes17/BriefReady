"use client";

import { useEffect, useMemo, useRef } from "react";
import { FileText, MapPin } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type {
  AmbiguityFlag,
  EvidenceQuote,
  RequirementStatus,
} from "@/types/brief";

interface TextSegment {
  start: number;
  end: number;
  text: string;
  kind: "plain" | "active" | "secondary" | "ambiguity";
  ambiguityTerm?: string;
}

interface SpanCandidate {
  start: number;
  end: number;
  kind: "active" | "secondary" | "ambiguity";
  priority: number;
  ambiguityTerm?: string;
}

function buildHighlightedSegments(
  rawText: string,
  activeEvidence: EvidenceQuote | null,
  secondaryQuotes: readonly EvidenceQuote[],
  ambiguities: readonly AmbiguityFlag[]
): TextSegment[] {
  const candidates: SpanCandidate[] = [];

  if (
    activeEvidence &&
    activeEvidence.startOffset >= 0 &&
    activeEvidence.endOffset <= rawText.length &&
    activeEvidence.endOffset > activeEvidence.startOffset
  ) {
    candidates.push({
      start: activeEvidence.startOffset,
      end: activeEvidence.endOffset,
      kind: "active",
      priority: 3,
    });
  }

  for (const quote of secondaryQuotes) {
    if (
      quote.startOffset >= 0 &&
      quote.endOffset <= rawText.length &&
      quote.endOffset > quote.startOffset
    ) {
      candidates.push({
        start: quote.startOffset,
        end: quote.endOffset,
        kind: "secondary",
        priority: 2,
      });
    }
  }

  for (const amb of ambiguities) {
    const { startOffset, endOffset } = amb.evidence;
    if (startOffset >= 0 && endOffset <= rawText.length && endOffset > startOffset) {
      candidates.push({
        start: startOffset,
        end: endOffset,
        kind: "ambiguity",
        priority: 1,
        ambiguityTerm: amb.term,
      });
    }
  }

  if (candidates.length === 0) {
    return [{ start: 0, end: rawText.length, text: rawText, kind: "plain" }];
  }

  // Sweep-line partition across exact character boundaries so rawText is preserved 1:1
  // and ambiguous terms retain their dashed marker even beneath broader active quotes.
  const boundaries = new Set<number>([0, rawText.length]);
  for (const span of candidates) {
    boundaries.add(span.start);
    boundaries.add(span.end);
  }

  const sortedPoints = Array.from(boundaries).sort((a, b) => a - b);
  const segments: TextSegment[] = [];

  for (let i = 0; i < sortedPoints.length - 1; i += 1) {
    const start = sortedPoints[i];
    const end = sortedPoints[i + 1];
    if (start === undefined || end === undefined || end <= start) continue;

    let best: SpanCandidate | null = null;
    let overlappingAmbiguityTerm: string | undefined;

    for (const candidate of candidates) {
      if (candidate.start <= start && candidate.end >= end) {
        if (candidate.kind === "ambiguity") {
          overlappingAmbiguityTerm = candidate.ambiguityTerm;
        }
        if (!best || candidate.priority > best.priority) {
          best = candidate;
        }
      }
    }

    segments.push({
      start,
      end,
      text: rawText.slice(start, end),
      kind: best ? best.kind : "plain",
      ...(overlappingAmbiguityTerm
        ? { ambiguityTerm: overlappingAmbiguityTerm }
        : {}),
    });
  }

  return segments;
}

interface OriginalRequestViewerProps {
  rawText: string;
  activeEvidence: EvidenceQuote | null;
  activeStatus: RequirementStatus | null;
  secondaryQuotes: readonly EvidenceQuote[];
  ambiguities: readonly AmbiguityFlag[];
}

export function OriginalRequestViewer({
  rawText,
  activeEvidence,
  activeStatus,
  secondaryQuotes,
  ambiguities,
}: OriginalRequestViewerProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const activeMarkRef = useRef<HTMLElement | null>(null);
  const isFirstRenderRef = useRef(true);

  const segments = useMemo(
    () =>
      buildHighlightedSegments(
        rawText,
        activeEvidence,
        secondaryQuotes,
        ambiguities
      ),
    [rawText, activeEvidence, secondaryQuotes, ambiguities]
  );

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }

    const container = scrollContainerRef.current;
    const mark = activeMarkRef.current;
    if (!activeEvidence || !container || !mark) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const containerRect = container.getBoundingClientRect();
    const markRect = mark.getBoundingClientRect();
    const offsetInsideContainer =
      markRect.top - containerRect.top + container.scrollTop;
    const targetTop = Math.max(
      0,
      offsetInsideContainer - container.clientHeight / 2 + markRect.height / 2
    );

    container.scrollTo({
      top: targetTop,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }, [activeEvidence]);

  const activeMarkStyle =
    activeStatus === "unclear"
      ? "bg-status-unclear-bg text-status-unclear ring-2 ring-status-unclear"
      : "bg-status-confirmed-bg text-status-confirmed ring-2 ring-status-confirmed";

  const firstActiveStart =
    segments.find((segment) => segment.kind === "active")?.start ?? -1;

  return (
    <Card className="flex h-full flex-col border border-border bg-card">
      <CardHeader className="border-b border-border pb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-background text-primary">
              <FileText className="size-4" aria-hidden="true" />
            </span>
            <div>
              <CardTitle as="h2" className="font-heading text-lg text-foreground">
                Original client request
              </CardTitle>
              <CardDescription className="text-xs text-muted-foreground">
                Verbatim client text preserved without modification (
                {rawText.length.toLocaleString("en-US")} characters)
              </CardDescription>
            </div>
          </div>
        </div>

        {activeEvidence ? (
          <div
            role="status"
            aria-live="polite"
            className="mt-3 flex flex-wrap items-center gap-2 rounded-md border border-border bg-background/70 px-3 py-2 text-xs text-muted-foreground"
          >
            <MapPin className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              Highlighted quotation:{" "}
              <span className="font-medium text-foreground">
                &ldquo;
                {activeEvidence.quote.length > 72
                  ? `${activeEvidence.quote.slice(0, 69)}...`
                  : activeEvidence.quote}
                &rdquo;
              </span>
              {activeEvidence.occurrenceIndex > 0
                ? ` (occurrence #${activeEvidence.occurrenceIndex + 1})`
                : ""}
            </span>
          </div>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">
            Select a confirmed or unclear requirement to highlight and jump to
            its exact client quotation.
          </p>
        )}
      </CardHeader>

      <CardContent
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto pt-4 lg:max-h-[65vh]"
      >
        <div className="rounded-lg border border-border bg-background/70 p-4 text-sm leading-7 whitespace-pre-wrap text-foreground">
          {segments.map((segment) => {
            if (segment.kind === "active") {
              return (
                <mark
                  key={`${segment.start}-${segment.end}`}
                  ref={segment.start === firstActiveStart ? activeMarkRef : undefined}
                  data-evidence-active="true"
                  data-ambiguity-term={segment.ambiguityTerm}
                  title={
                    segment.ambiguityTerm
                      ? `Ambiguous term: "${segment.ambiguityTerm}"`
                      : undefined
                  }
                  className={cn(
                    "rounded px-1 py-0.5 font-medium transition-[background-color,box-shadow] duration-150",
                    activeMarkStyle,
                    segment.ambiguityTerm &&
                      "underline decoration-status-unclear decoration-dashed underline-offset-4"
                  )}
                >
                  {segment.text}
                </mark>
              );
            }

            if (segment.kind === "secondary") {
              return (
                <mark
                  key={`${segment.start}-${segment.end}`}
                  data-ambiguity-term={segment.ambiguityTerm}
                  title={
                    segment.ambiguityTerm
                      ? `Ambiguous term: "${segment.ambiguityTerm}"`
                      : undefined
                  }
                  className={cn(
                    "rounded bg-primary/15 px-0.5 text-foreground ring-1 ring-primary/40",
                    segment.ambiguityTerm &&
                      "underline decoration-status-unclear decoration-dashed underline-offset-4"
                  )}
                >
                  {segment.text}
                </mark>
              );
            }

            if (segment.kind === "ambiguity") {
              return (
                <mark
                  key={`${segment.start}-${segment.end}`}
                  data-ambiguity-term={segment.ambiguityTerm}
                  title={`Ambiguous term: "${segment.ambiguityTerm}"`}
                  className="rounded bg-status-unclear-bg/80 px-0.5 text-status-unclear underline decoration-status-unclear decoration-dashed underline-offset-4"
                >
                  {segment.text}
                </mark>
              );
            }

            return (
              <span key={`${segment.start}-${segment.end}`}>
                {segment.text}
              </span>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-status-confirmed" />
            Verified quote
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs bg-status-unclear" />
            Vague or conflicting text
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
