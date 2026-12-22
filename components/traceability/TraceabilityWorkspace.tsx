"use client";

import { useId, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronDown,
  FilterX,
  GitBranch,
  History,
  Search,
  ShieldCheck,
} from "lucide-react";
import { CopyButton } from "@/components/shared/CopyButton";
import {
  AcceptanceOriginBadge,
  CHANGE_MODIFICATION_META,
  ClassificationBadge,
  RequirementCodeBadge,
  ScopeStatusBadge,
} from "@/components/traceability/traceability-badges";
import { TraceabilityRowDetails } from "@/components/traceability/TraceabilityRowDetails";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatTraceabilitySummaryText } from "@/lib/generators/text-export";
import { cn } from "@/lib/utils";
import type { EvidenceQuote } from "@/types/brief";
import type { TraceabilityMatrixResult } from "@/types/traceability";

type MatrixStatusFilter =
  | "all"
  | "confirmed"
  | "unclear"
  | "missing"
  | "user_proposed"
  | "pending_approval"
  | "modified";

interface TraceabilityWorkspaceProps {
  traceability: TraceabilityMatrixResult;
  onInspectEvidence: (requirementId: string, evidence: EvidenceQuote | null) => void;
}

const FILTER_OPTIONS: ReadonlyArray<{ key: MatrixStatusFilter; label: string }> = [
  { key: "all", label: "All" },
  { key: "confirmed", label: "Confirmed" },
  { key: "unclear", label: "Unclear" },
  { key: "missing", label: "Missing" },
  { key: "user_proposed", label: "User added" },
  { key: "pending_approval", label: "Pending approval" },
  { key: "modified", label: "Edited / removed" },
];

export function TraceabilityWorkspace({
  traceability,
  onInspectEvidence,
}: TraceabilityWorkspaceProps) {
  const searchInputId = useId();
  const categorySelectId = useId();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<MatrixStatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [expandedRowIds, setExpandedRowIds] = useState<Record<string, boolean>>(
    {}
  );
  const [showChangeLog, setShowChangeLog] = useState(true);

  const summaryCopyText = useMemo(
    () => formatTraceabilitySummaryText(traceability),
    [traceability]
  );

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const row of traceability.rows) {
      set.add(row.category);
    }
    return Array.from(set);
  }, [traceability.rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return traceability.rows.filter((row) => {
      if (statusFilter === "confirmed" && row.status !== "confirmed") return false;
      if (statusFilter === "unclear" && row.status !== "unclear") return false;
      if (statusFilter === "missing" && row.status !== "missing") return false;
      if (statusFilter === "user_proposed" && row.status !== "user_proposed") {
        return false;
      }
      if (statusFilter === "pending_approval" && !row.pendingApproval) {
        return false;
      }
      if (
        statusFilter === "modified" &&
        !row.isEdited &&
        !row.isRemovedFromBrief &&
        row.modificationHistory.length === 0
      ) {
        return false;
      }
      if (categoryFilter !== "all" && row.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;

      const haystack = [
        row.requirementCode,
        row.title,
        row.description,
        row.displayDescription,
        row.category.replaceAll("_", " "),
        ...row.evidence.map((e) => e.quote),
        ...row.linkedDeliverables.map((d) => d.title),
        ...row.linkedQuestions.map((qn) => qn.question),
      ]
        .join(" ")
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [traceability.rows, statusFilter, categoryFilter, searchQuery]);

  function toggleRow(requirementId: string) {
    setExpandedRowIds((prev) => ({
      ...prev,
      [requirementId]: !prev[requirementId],
    }));
  }

  const { coverage } = traceability;
  const coverageCards = [
    {
      title: "Confirmed w/ evidence",
      metric: coverage.confirmedWithEvidence,
    },
    {
      title: "Deliverables w/ verified reqs",
      metric: coverage.deliverablesLinkedToVerified,
    },
    {
      title: "Deliverables with client-stated acceptance criteria",
      metric: coverage.deliverablesWithAcceptanceCriteria,
    },
    {
      title: "Unresolved w/ questions",
      metric: coverage.unresolvedWithQuestions,
    },
    {
      title: "Deliverables w/o verified source",
      metric: coverage.deliverablesWithoutVerifiedSource,
      alertWhenNonZero: true,
    },
  ];

  return (
    <Card
      id="traceability-matrix"
      className="scroll-mt-24 border border-border bg-card"
    >
      <CardHeader className="gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <GitBranch className="size-4 text-primary" aria-hidden="true" />
            <CardTitle as="h2" className="font-heading text-lg text-foreground">
              Requirement traceability matrix
            </CardTitle>
          </div>
          <CardDescription className="text-sm text-muted-foreground">
            Deterministic traceability from client quotes to extracted
            requirements, deliverables, acceptance criteria, questions, and
            session edits.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CopyButton
            text={summaryCopyText}
            label="Copy Traceability Matrix"
            copiedLabel="Traceability copied"
            disabled={traceability.rows.length === 0}
          />
        </div>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* Coverage summary grid (transparent denominators; distinct from deliverable checklist completion) */}
        <div className="space-y-2.5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {coverageCards.map((item) => {
              const isAlert = item.alertWhenNonZero && item.metric.count > 0;
              return (
                <div
                  key={item.title}
                  className={cn(
                    "min-w-0 rounded-lg border p-3",
                    isAlert
                      ? "border-status-missing-border bg-status-missing-bg/30"
                      : "border-border bg-background/60"
                  )}
                >
                  <p className="text-[11px] font-medium text-muted-foreground">
                    {item.title}
                  </p>
                  <p
                    className={cn(
                      "mt-1 font-heading text-xl font-bold tabular-nums",
                      isAlert ? "text-status-missing" : "text-foreground"
                    )}
                  >
                    {item.metric.count} / {item.metric.total}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                    {item.metric.label}
                  </p>
                </div>
              );
            })}
          </div>
          <p className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>
              Traceability coverage measures verified quotation and
              acceptance-criteria linkage—never AI confidence or client
              acceptance of completed software.
            </span>
            <span className="font-medium text-foreground tabular-nums">
              {coverage.deliverableCompletionProgress.label}
            </span>
          </p>
        </div>

        {/* Orphaned or unverified deliverable warnings */}
        {traceability.orphanDeliverables.length > 0 && (
          <div
            role="status"
            className="space-y-1.5 rounded-lg border border-status-missing-border bg-status-missing-bg/35 p-3.5 text-xs"
          >
            <p className="flex items-center gap-1.5 font-heading font-semibold text-status-missing">
              <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
              <span>
                {traceability.orphanDeliverables.length} deliverable(s) lack an
                active verified source requirement
              </span>
            </p>
            <ul className="space-y-1 text-muted-foreground">
              {traceability.orphanDeliverables.map((orphan) => (
                <li key={orphan.id}>
                  <span className="font-medium text-foreground">
                    {orphan.title}:{" "}
                  </span>
                  {orphan.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Acceptance criteria origin breakdown */}
        <div className="space-y-2.5 rounded-lg border border-border bg-background/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-heading text-sm font-semibold text-foreground">
              <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
              <span>
                Acceptance criteria intelligence ({traceability.acceptanceCriteria.length})
              </span>
            </h3>
            <span className="text-[11px] text-muted-foreground">
              AI-suggested & user-proposed items remain pending client sign-off
            </span>
          </div>

          {traceability.acceptanceCriteria.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No explicit client-stated, suggested, or user-proposed acceptance
              criteria recorded yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {traceability.acceptanceCriteria.map((criterion) => (
                <li
                  key={criterion.id}
                  className="flex flex-col gap-2 rounded-md border border-border bg-card px-3 py-2.5 text-xs sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="break-words text-foreground">
                      {criterion.text}
                    </p>
                    {criterion.note && (
                      <p className="break-words text-[11px] text-muted-foreground">
                        {criterion.note}
                      </p>
                    )}
                    {criterion.linkedRequirementCodes.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {criterion.linkedRequirementCodes.map((code) => (
                          <RequirementCodeBadge key={code} code={code} />
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center">
                    <AcceptanceOriginBadge
                      origin={criterion.origin}
                      status={criterion.status}
                      kind={criterion.kind}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Search & filters */}
        <div className="space-y-3 rounded-lg border border-border bg-background/60 p-3.5">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <div className="space-y-1.5">
              <label
                htmlFor={searchInputId}
                className="text-xs font-medium text-muted-foreground"
              >
                Search traceability matrix
              </label>
              <div className="relative">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id={searchInputId}
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by REQ-001, requirement, quote, deliverable, or question..."
                  className="min-h-10 border-input bg-card pl-8 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={categorySelectId}
                className="block text-xs font-medium text-muted-foreground"
              >
                Category
              </label>
              <select
                id={categorySelectId}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="min-h-10 w-full rounded-md border border-input bg-card px-2.5 py-1.5 text-xs text-foreground sm:w-auto"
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

          <div
            role="group"
            aria-label="Filter traceability rows by status"
            className="flex flex-wrap items-center gap-1.5"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = statusFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(opt.key)}
                  className={cn(
                    "inline-flex min-h-9 items-center rounded-md border px-2.5 py-1 text-xs font-medium transition-[color,background-color,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "border-primary bg-primary/15 text-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Empty filter / data state */}
        {filteredRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 rounded-lg border border-border bg-background/60 p-8 text-center">
            <FilterX className="size-5 text-muted-foreground" aria-hidden="true" />
            <p className="font-heading text-sm font-semibold text-foreground">
              {traceability.rows.length === 0
                ? "No requirements tracked yet"
                : "No traceability rows match these filters"}
            </p>
            {traceability.rows.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                  setCategoryFilter("all");
                }}
              >
                Reset filters
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop readable matrix (lg+ 1024px+): 6 scannable columns + expandable full relationship details */}
            <div className="hidden overflow-hidden rounded-lg border border-border lg:block">
              <table
                aria-label="Requirement traceability matrix"
                className="w-full table-fixed border-collapse text-left text-xs"
              >
                <caption className="visually-hidden">
                  End-to-end requirement traceability matrix linking IDs,
                  verified client evidence, deliverables, acceptance criteria,
                  clarification questions, scope boundaries, and pending edits.
                </caption>
                <thead className="border-b border-border bg-background/90 text-muted-foreground">
                  <tr>
                    <th scope="col" className="w-[10%] px-3 py-2.5 font-medium">
                      ID
                    </th>
                    <th scope="col" className="w-[30%] px-3 py-2.5 font-medium">
                      Requirement
                    </th>
                    <th scope="col" className="w-[21%] px-3 py-2.5 font-medium">
                      Status & scope
                    </th>
                    <th scope="col" className="w-[17%] px-3 py-2.5 font-medium">
                      Evidence
                    </th>
                    <th scope="col" className="w-[13%] px-3 py-2.5 font-medium">
                      Links
                    </th>
                    <th scope="col" className="w-[9%] px-3 py-2.5 font-medium text-right">
                      Details
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {filteredRows.map((row) => {
                    const isExpanded = Boolean(expandedRowIds[row.requirementId]);
                    const confirmedAcceptanceCount = row.acceptanceCriteria.filter(
                      (a) => a.status === "confirmed"
                    ).length;

                    return (
                      <FragmentRow
                        key={row.requirementId}
                        row={row}
                        isExpanded={isExpanded}
                        confirmedAcceptanceCount={confirmedAcceptanceCount}
                        onToggle={() => toggleRow(row.requirementId)}
                        onInspectEvidence={onInspectEvidence}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Tablet & mobile responsive expandable cards (< lg) */}
            <div className="space-y-3 lg:hidden">
              {filteredRows.map((row) => {
                const isExpanded = Boolean(expandedRowIds[row.requirementId]);
                return (
                  <article
                    key={row.requirementId}
                    className="rounded-lg border border-border bg-background/60 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <RequirementCodeBadge code={row.requirementCode} />
                          <span className="text-[11px] text-muted-foreground">
                            {row.category.replaceAll("_", " ")}
                          </span>
                        </div>
                        <h3 className="break-words font-heading text-sm font-semibold text-foreground">
                          {row.title}
                        </h3>
                      </div>
                      <ClassificationBadge status={row.status} />
                    </div>

                    <p className="mt-1.5 break-words text-muted-foreground">
                      {row.displayDescription}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      <ScopeStatusBadge scopeStatus={row.scopeStatus} />
                      {row.pendingApproval && (
                        <span className="rounded-full border border-status-unclear-border bg-status-unclear-bg/40 px-2 py-0.5 text-[11px] text-status-unclear">
                          Pending approval
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2">
                      <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground tabular-nums">
                        <span>Evidence: {row.evidence.length}</span>
                        <span>Deliv: {row.linkedDeliverables.length}</span>
                        <span>Accept: {row.acceptanceCriteria.length}</span>
                        <span>Q: {row.linkedQuestions.length}</span>
                      </div>

                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        onClick={() => toggleRow(row.requirementId)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span>{isExpanded ? "Hide details" : "Inspect trace"}</span>
                        <ChevronDown
                          className={cn(
                            "size-3.5 transition-transform duration-150",
                            isExpanded && "rotate-180"
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-3">
                        <TraceabilityRowDetails
                          row={row}
                          onInspectEvidence={onInspectEvidence}
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}

        {/* Temporary session requirement change history */}
        <div className="space-y-3 rounded-lg border border-border bg-background/60 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 font-heading text-sm font-semibold text-foreground">
                <History className="size-4 text-primary" aria-hidden="true" />
                <span>
                  Requirement change history ({traceability.changeHistory.length})
                </span>
              </h3>
              <p className="text-[11px] text-muted-foreground">
                Tracks edits, additions, removals, and restorations in current
                temporary memory while preserving original client evidence.
              </p>
            </div>
            {traceability.changeHistory.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowChangeLog((prev) => !prev)}
                className="min-h-9 text-xs"
              >
                {showChangeLog ? "Collapse log" : "Expand log"}
              </Button>
            )}
          </div>

          {traceability.changeHistory.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No requirement edits or manual additions recorded yet in this
              session.
            </p>
          ) : (
            showChangeLog && (
              <ul className="space-y-2">
                {traceability.changeHistory.map((entry) => {
                  const modMeta = CHANGE_MODIFICATION_META[entry.modificationType];
                  return (
                    <li
                      key={entry.id}
                      className="space-y-1.5 rounded-md border border-border bg-card p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <RequirementCodeBadge code={entry.requirementCode} />
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${modMeta.className}`}
                          >
                            {modMeta.label}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            Section: {entry.section}
                          </span>
                        </div>
                        {entry.pendingApproval && (
                          <span className="rounded-full border border-status-unclear-border bg-status-unclear-bg/40 px-2 py-0.5 text-[11px] font-medium text-status-unclear">
                            Pending client approval
                          </span>
                        )}
                      </div>

                      <div className="grid gap-1.5 text-[11px] text-muted-foreground sm:grid-cols-2">
                        <p className="break-words">
                          <span className="font-medium text-foreground">
                            Original:{" "}
                          </span>
                          {entry.originalValue}
                        </p>
                        <p className="break-words">
                          <span className="font-medium text-foreground">
                            Modified:{" "}
                          </span>
                          {entry.modifiedValue}
                        </p>
                      </div>

                      {entry.preservedEvidenceQuotes.length > 0 && (
                        <p className="break-words text-[11px] text-muted-foreground">
                          <span className="font-medium text-foreground">
                            Preserved client quote:{" "}
                          </span>
                          &ldquo;{entry.preservedEvidenceQuotes[0]}&rdquo;
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function FragmentRow({
  row,
  isExpanded,
  confirmedAcceptanceCount,
  onToggle,
  onInspectEvidence,
}: {
  row: TraceabilityWorkspaceProps["traceability"]["rows"][number];
  isExpanded: boolean;
  confirmedAcceptanceCount: number;
  onToggle: () => void;
  onInspectEvidence: TraceabilityWorkspaceProps["onInspectEvidence"];
}) {
  return (
    <>
      <tr className="align-top transition-colors hover:bg-background/40">
        <td className="px-3 py-3">
          <RequirementCodeBadge code={row.requirementCode} />
        </td>
        <td className="px-3 py-3">
          <p className="break-words font-medium text-foreground">{row.title}</p>
          <p className="mt-0.5 line-clamp-2 break-words text-[11px] text-muted-foreground">
            {row.displayDescription}
          </p>
          <p className="mt-1 text-[10px] text-muted-foreground">
            {row.category.replaceAll("_", " ")}
          </p>
        </td>
        <td className="px-3 py-3">
          <div className="flex flex-col items-start gap-1">
            <ClassificationBadge status={row.status} />
            <ScopeStatusBadge scopeStatus={row.scopeStatus} />
            {row.pendingApproval && (
              <span className="text-[10px] font-medium text-status-unclear">
                Pending approval
              </span>
            )}
          </div>
        </td>
        <td className="px-3 py-3">
          {row.evidence.length > 0 ? (
            <p className="line-clamp-2 break-words text-[11px] text-muted-foreground">
              &ldquo;{row.evidence[0]?.quote}&rdquo;
            </p>
          ) : (
            <span className="text-[11px] text-muted-foreground">None</span>
          )}
        </td>
        <td className="px-3 py-3 text-[11px] text-muted-foreground tabular-nums">
          <p>Deliv: {row.linkedDeliverables.length}</p>
          <p>
            Accept: {confirmedAcceptanceCount}/{row.acceptanceCriteria.length}
          </p>
          <p>Q: {row.linkedQuestions.length}</p>
        </td>
        <td className="px-3 py-3 text-right">
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-label={`${isExpanded ? "Collapse" : "Expand"} traceability details for ${row.requirementCode}`}
            onClick={onToggle}
            className="inline-flex min-h-8 items-center gap-1 rounded border border-border bg-background/80 px-2 py-1 text-[11px] font-medium text-foreground transition-[border-color] duration-150 hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span>{isExpanded ? "Hide" : "Inspect"}</span>
            <ChevronDown
              className={cn(
                "size-3 transition-transform duration-150",
                isExpanded && "rotate-180"
              )}
              aria-hidden="true"
            />
          </button>
        </td>
      </tr>
      {isExpanded && (
        <tr>
          <td colSpan={6} className="bg-background/30 px-3 py-3">
            <TraceabilityRowDetails
              row={row}
              onInspectEvidence={onInspectEvidence}
            />
          </td>
        </tr>
      )}
    </>
  );
}
