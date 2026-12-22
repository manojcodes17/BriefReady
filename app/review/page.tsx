"use client";

import { useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, FilterX, GitBranch, Info } from "lucide-react";
import { WorkspacePageFrame } from "@/components/animations/MotionPrimitives";
import { OriginalRequestViewer } from "@/components/evidence/OriginalRequestViewer";
import { AmbiguityWarnings } from "@/components/requirements/AmbiguityWarnings";
import { ContradictionWarnings } from "@/components/requirements/ContradictionWarnings";
import { ReadinessCard } from "@/components/requirements/ReadinessCard";
import { RequirementCard } from "@/components/requirements/RequirementCard";
import { HumanReviewBanner } from "@/components/shared/HumanReviewBanner";
import { MissingAnalysisState } from "@/components/shared/MissingAnalysisState";
import { PreviewFixtureBanner } from "@/components/shared/PreviewFixtureBanner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useBriefStore } from "@/store/brief-store";
import type { EvidenceQuote, RequirementStatus } from "@/types/brief";

export default function ReviewPage() {
  const categorySelectId = useId();
  const originalSectionRef = useRef<HTMLDivElement>(null);
  const [mobileTab, setMobileTab] = useState<"requirements" | "original">(
    "requirements"
  );

  const analysisResult = useBriefStore((state) => state.analysisResult);
  const requirementCodeMap = useBriefStore((state) => state.requirementCodeMap);
  const selectedRequirementId = useBriefStore(
    (state) => state.selectedRequirementId
  );
  const selectedEvidence = useBriefStore((state) => state.selectedEvidence);
  const statusFilter = useBriefStore((state) => state.statusFilter);
  const categoryFilter = useBriefStore((state) => state.categoryFilter);
  const selectRequirement = useBriefStore((state) => state.selectRequirement);
  const selectEvidenceQuote = useBriefStore(
    (state) => state.selectEvidenceQuote
  );
  const setStatusFilter = useBriefStore((state) => state.setStatusFilter);
  const setCategoryFilter = useBriefStore((state) => state.setCategoryFilter);

  const counts = useMemo(() => {
    const reqs = analysisResult?.requirements ?? [];
    return {
      all: reqs.length,
      confirmed: reqs.filter((r) => r.status === "confirmed").length,
      unclear: reqs.filter((r) => r.status === "unclear").length,
      missing: reqs.filter((r) => r.status === "missing").length,
    };
  }, [analysisResult]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const req of analysisResult?.requirements ?? []) {
      set.add(req.category);
    }
    return Array.from(set);
  }, [analysisResult]);

  const filteredRequirements = useMemo(() => {
    if (!analysisResult) return [];
    return analysisResult.requirements.filter((req) => {
      if (statusFilter !== "all" && req.status !== statusFilter) return false;
      if (categoryFilter !== "all" && req.category !== categoryFilter)
        return false;
      return true;
    });
  }, [analysisResult, statusFilter, categoryFilter]);

  const selectedRequirement = useMemo(() => {
    if (!analysisResult || !selectedRequirementId) return null;
    return (
      analysisResult.requirements.find(
        (req) => req.id === selectedRequirementId
      ) ?? null
    );
  }, [analysisResult, selectedRequirementId]);

  const secondaryQuotes = useMemo(() => {
    if (!selectedRequirement || selectedRequirement.status === "missing") {
      return [];
    }
    return selectedRequirement.evidence.filter(
      (q) =>
        !selectedEvidence ||
        q.startOffset !== selectedEvidence.startOffset ||
        q.endOffset !== selectedEvidence.endOffset
    );
  }, [selectedRequirement, selectedEvidence]);

  function scrollMobileSourceIntoView() {
    if (typeof window === "undefined") return;
    if (!window.matchMedia("(max-width: 1023px)").matches) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    window.requestAnimationFrame(() => {
      originalSectionRef.current?.scrollIntoView({
        behavior: prefersReduced ? "auto" : "smooth",
        block: "start",
      });
    });
  }

  function handleJumpToSourceMobile(
    requirementId: string,
    evidence: EvidenceQuote
  ) {
    selectEvidenceQuote(requirementId, evidence);
    setMobileTab("original");
    scrollMobileSourceIntoView();
  }

  const filterButtons: {
    key: RequirementStatus | "all";
    label: string;
    count: number;
  }[] = [
    { key: "all", label: "All", count: counts.all },
    { key: "confirmed", label: "Confirmed", count: counts.confirmed },
    { key: "unclear", label: "Unclear", count: counts.unclear },
    { key: "missing", label: "Missing", count: counts.missing },
  ];

  const requirementsPane = analysisResult ? (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5">
        <div
          role="group"
          aria-label="Filter requirements by status"
          className="flex flex-wrap items-center gap-1.5"
        >
          {filterButtons.map((item) => {
            const active = statusFilter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(item.key)}
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-[color,background-color,border-color] duration-150",
                  active
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{item.label}</span>
                <span className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-foreground">
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor={categorySelectId}
            className="text-xs text-muted-foreground"
          >
            Category
          </label>
          <select
            id={categorySelectId}
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            className="min-h-9 rounded-md border border-input bg-background px-2.5 py-1 text-xs text-foreground"
          >
            <option value="all">All categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filteredRequirements.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card p-8 text-center">
          <FilterX
            className="size-6 text-muted-foreground"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-heading text-base font-medium text-foreground">
              No requirements match these filters
            </p>
            <p className="text-xs text-muted-foreground">
              Reset status or category filters to inspect all extracted items.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setStatusFilter("all");
              setCategoryFilter("all");
            }}
          >
            Reset filters
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <h2 className="visually-hidden">Extracted requirements</h2>
          {filteredRequirements.map((req) => (
            <RequirementCard
              key={req.id}
              requirement={req}
              requirementCode={requirementCodeMap[req.id]}
              isSelected={selectedRequirementId === req.id}
              activeEvidence={selectedEvidence}
              onSelect={() => selectRequirement(req.id)}
              onSelectQuote={(evidence) =>
                selectEvidenceQuote(req.id, evidence)
              }
              onJumpToSourceMobile={(evidence) =>
                handleJumpToSourceMobile(req.id, evidence)
              }
            />
          ))}
        </div>
      )}
    </div>
  ) : null;

  const originalPane = analysisResult ? (
    <OriginalRequestViewer
      rawText={analysisResult.request.rawText}
      activeEvidence={selectedEvidence}
      activeStatus={
        selectedRequirement?.status ?? (selectedEvidence ? "unclear" : null)
      }
      secondaryQuotes={secondaryQuotes}
      ambiguities={analysisResult.ambiguities}
    />
  ) : null;

  return (
    <WorkspacePageFrame className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Evidence review workspace
          </h1>
          <p className="text-sm text-muted-foreground">
            Compare verified client quotations directly against confirmed,
            unclear, and missing requirements.
          </p>
        </div>

        {analysisResult && (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="default" className="min-h-10">
              <Link href="/brief#traceability-matrix">
                <GitBranch className="size-4" aria-hidden="true" />
                <span>Traceability Matrix</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="default" className="min-h-10">
              <Link href="/brief">
                <span>Open Project Brief</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="default" className="min-h-10">
              <Link href="/questions">
                <span>Clarification Questions</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        )}
      </div>

      {!analysisResult ? (
        <MissingAnalysisState
          pageTitle="Evidence review requires an analyzed request"
          description="Submit a client project request on the Intake page first, or load the development preview fixture below to inspect the split-screen evidence review UI."
        />
      ) : (
        <div className="space-y-6">
          <PreviewFixtureBanner />
          <HumanReviewBanner />
          {analysisResult.warnings.length > 0 && (
            <div
              role="status"
              aria-label="Analysis verification notices"
              className="flex items-start gap-3 rounded-lg border border-border bg-card px-4 py-3 text-xs leading-relaxed text-muted-foreground"
            >
              <Info
                className="mt-0.5 size-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <ul className="space-y-1">
                {analysisResult.warnings.map((warning, idx) => (
                  <li key={`${idx}-${warning.slice(0, 24)}`}>{warning}</li>
                ))}
              </ul>
            </div>
          )}
          <ReadinessCard readiness={analysisResult.readiness} />
          <ContradictionWarnings
            contradictions={analysisResult.contradictions}
            onSelectEvidence={(reqId, evidence) => {
              selectEvidenceQuote(reqId, evidence);
              setMobileTab("original");
              scrollMobileSourceIntoView();
            }}
          />
          <AmbiguityWarnings
            ambiguities={analysisResult.ambiguities}
            activeEvidence={selectedEvidence}
            onSelectEvidence={(ambId, evidence) => {
              selectEvidenceQuote(ambId, evidence);
              setMobileTab("original");
              scrollMobileSourceIntoView();
            }}
          />

          <div
            role="group"
            aria-label="Mobile workspace view"
            className="grid grid-cols-2 gap-1.5 rounded-lg border border-border bg-card p-1 lg:hidden"
          >
            <button
              type="button"
              aria-pressed={mobileTab === "requirements"}
              onClick={() => setMobileTab("requirements")}
              className={cn(
                "min-h-10 rounded-md px-3 text-sm font-medium transition-[background-color,color] duration-150",
                mobileTab === "requirements"
                  ? "bg-background text-foreground ring-1 ring-border"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Requirements ({filteredRequirements.length})
            </button>
            <button
              type="button"
              aria-pressed={mobileTab === "original"}
              onClick={() => setMobileTab("original")}
              className={cn(
                "min-h-10 rounded-md px-3 text-sm font-medium transition-[background-color,color] duration-150",
                mobileTab === "original"
                  ? "bg-background text-foreground ring-1 ring-border"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Original Request
            </button>
          </div>

          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            <div
              id="original-request-panel"
              ref={originalSectionRef}
              className={cn(
                "min-w-0 scroll-mt-24 lg:sticky lg:top-24 lg:col-span-5 lg:block",
                mobileTab === "original" ? "block" : "hidden"
              )}
            >
              {originalPane}
            </div>
            <div
              className={cn(
                "min-w-0 lg:col-span-7 lg:block",
                mobileTab === "requirements" ? "block" : "hidden"
              )}
            >
              {requirementsPane}
            </div>
          </div>
        </div>
      )}
    </WorkspacePageFrame>
  );
}
