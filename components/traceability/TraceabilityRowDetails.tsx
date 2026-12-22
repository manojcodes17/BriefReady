"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  HelpCircle,
  History,
  MapPin,
  ShieldAlert,
} from "lucide-react";
import {
  AcceptanceOriginBadge,
  CHANGE_MODIFICATION_META,
  ScopeStatusBadge,
} from "@/components/traceability/traceability-badges";
import { SourceLabel } from "@/components/shared/SourceLabel";
import type { EvidenceQuote } from "@/types/brief";
import type { TraceabilityRow } from "@/types/traceability";

interface TraceabilityRowDetailsProps {
  row: TraceabilityRow;
  onInspectEvidence: (requirementId: string, evidence: EvidenceQuote | null) => void;
}

export function TraceabilityRowDetails({
  row,
  onInspectEvidence,
}: TraceabilityRowDetailsProps) {
  return (
    <div className="space-y-4 rounded-lg border border-border bg-background/80 p-4 text-xs">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <p className="font-heading text-xs font-semibold text-foreground">
            Requirement specification & attribution
          </p>
          <p className="break-words text-muted-foreground">
            <span className="font-medium text-foreground">Original: </span>
            {row.description}
          </p>
          {row.isEdited && (
            <p className="break-words text-status-unclear">
              <span className="font-medium">Edited draft: </span>
              {row.displayDescription} (Awaiting client confirmation)
            </p>
          )}
          {row.isRemovedFromBrief && (
            <p className="break-words text-status-missing">
              Removed from active brief list — downstream links flagged for review.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <SourceLabel sourceType={row.sourceType} />
            <ScopeStatusBadge scopeStatus={row.scopeStatus} />
            {row.pendingApproval && (
              <span className="rounded-full border border-status-unclear-border bg-status-unclear-bg/40 px-2 py-0.5 text-[11px] font-medium text-status-unclear">
                Pending client approval
              </span>
            )}
          </div>
          {row.hasUnsupportedLinks && row.unsupportedReason && (
            <p className="flex items-start gap-1.5 pt-1 text-status-missing">
              <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>{row.unsupportedReason}</span>
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="font-heading text-xs font-semibold text-foreground">
            Supporting client evidence ({row.evidence.length})
          </p>
          {row.evidence.length === 0 ? (
            <p className="rounded border border-border bg-card px-2.5 py-2 text-muted-foreground">
              {row.status === "missing" || row.status === "user_proposed"
                ? "No client quotation exists yet (never fabricated from assumptions)."
                : "No verified quotation available."}
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {row.evidence.map((ev) => (
                <Link
                  key={`${row.requirementId}-${ev.startOffset}-${ev.endOffset}`}
                  href={`/review#requirement-${row.requirementId}`}
                  onClick={() => onInspectEvidence(row.requirementId, ev)}
                  className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-[border-color,color] duration-150 hover:border-primary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <MapPin className="size-3 shrink-0 text-primary" aria-hidden="true" />
                  <span className="min-w-0 break-words">
                    &ldquo;{ev.quote}&rdquo;
                  </span>
                  <ArrowUpRight className="size-3 shrink-0 opacity-70" aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-4 border-t border-border/80 pt-3 md:grid-cols-3">
        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 font-heading text-xs font-semibold text-foreground">
            <ClipboardList className="size-3.5 text-primary" aria-hidden="true" />
            <span>Linked deliverables ({row.linkedDeliverables.length})</span>
          </p>
          {row.linkedDeliverables.length === 0 ? (
            <p className="text-muted-foreground">No linked deliverables.</p>
          ) : (
            <ul className="space-y-1.5">
              {row.linkedDeliverables.map((del) => (
                <li key={del.id} className="space-y-1">
                  <a
                    href={`#deliverable-${del.id}`}
                    className="inline-flex min-h-8 items-center gap-1.5 rounded border border-border bg-card px-2 py-1 text-foreground transition-[border-color] duration-150 hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <CheckCircle2
                      className={
                        del.completed
                          ? "size-3 text-status-confirmed"
                          : "size-3 text-muted-foreground"
                      }
                      aria-hidden="true"
                    />
                    <span className="break-words">{del.title}</span>
                  </a>
                  {del.isOrphaned && (
                    <span className="block text-[11px] text-status-missing">
                      Unverified/removed source requirement
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="font-heading text-xs font-semibold text-foreground">
            Acceptance criteria ({row.acceptanceCriteria.length})
          </p>
          {row.acceptanceCriteria.length === 0 ? (
            <p className="text-muted-foreground">
              None defined for this requirement yet.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {row.acceptanceCriteria.map((acc) => (
                <li
                  key={acc.id}
                  className="space-y-1 rounded border border-border bg-card p-2"
                >
                  <p className="break-words text-foreground">{acc.text}</p>
                  <AcceptanceOriginBadge
                    origin={acc.origin}
                    status={acc.status}
                    kind={acc.kind}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-1.5">
          <p className="flex items-center gap-1.5 font-heading text-xs font-semibold text-foreground">
            <HelpCircle className="size-3.5 text-primary" aria-hidden="true" />
            <span>Clarification questions ({row.linkedQuestions.length})</span>
          </p>
          {row.linkedQuestions.length === 0 ? (
            <p className="text-muted-foreground">No linked questions.</p>
          ) : (
            <ul className="space-y-1.5">
              {row.linkedQuestions.map((q) => (
                <li key={q.id}>
                  <Link
                    href={`/questions#question-${q.id}`}
                    className="inline-flex min-h-8 items-start gap-1.5 rounded border border-border bg-card px-2 py-1.5 text-left text-muted-foreground transition-[border-color,color] duration-150 hover:border-primary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="mt-0.5 shrink-0 font-semibold uppercase text-primary">
                      {q.priority}
                    </span>
                    <span className="break-words">{q.question}</span>
                    <ArrowUpRight className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {row.linkedContradictions.length > 0 && (
        <div className="space-y-1.5 border-t border-border/80 pt-3">
          <p className="flex items-center gap-1.5 font-heading text-xs font-semibold text-status-missing">
            <AlertTriangle className="size-3.5" aria-hidden="true" />
            <span>Potential conflicts ({row.linkedContradictions.length})</span>
          </p>
          <ul className="space-y-1.5">
            {row.linkedContradictions.map((c) => (
              <li
                key={c.id}
                className="rounded border border-status-missing-border/70 bg-status-missing-bg/30 p-2 text-muted-foreground"
              >
                <span className="font-medium text-foreground">{c.summary}: </span>
                {c.quotes.map((q) => `"${q.quote}"`).join(" vs. ")}
              </li>
            ))}
          </ul>
        </div>
      )}

      {row.modificationHistory.length > 0 && (
        <div className="space-y-1.5 border-t border-border/80 pt-3">
          <p className="flex items-center gap-1.5 font-heading text-xs font-semibold text-foreground">
            <History className="size-3.5 text-primary" aria-hidden="true" />
            <span>Session edits ({row.modificationHistory.length})</span>
          </p>
          <ul className="space-y-1.5">
            {row.modificationHistory.map((chg) => {
              const modMeta = CHANGE_MODIFICATION_META[chg.modificationType];
              return (
                <li
                  key={chg.id}
                  className="rounded border border-border bg-card p-2 text-muted-foreground"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${modMeta.className}`}
                    >
                      {modMeta.label}
                    </span>
                    {chg.pendingApproval && (
                      <span className="text-[11px] text-status-unclear">
                        Pending client confirmation
                      </span>
                    )}
                  </div>
                  <p className="mt-1 break-words">
                    <span className="font-medium text-foreground">Modified: </span>
                    {chg.modifiedValue}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
