"use client";

import { cn } from "@/lib/utils";
import type {
  AcceptanceCriterionKind,
  AcceptanceCriterionOrigin,
  AcceptanceCriterionStatus,
  RequirementChangeModificationType,
  RequirementScopeState,
  TraceabilityRow,
} from "@/types/traceability";

const SCOPE_META: Record<
  RequirementScopeState,
  { label: string; className: string }
> = {
  confirmed_scope: {
    label: "Confirmed scope",
    className:
      "border-status-confirmed-border bg-status-confirmed-bg/50 text-status-confirmed",
  },
  explicit_exclusion: {
    label: "Explicit exclusion",
    className: "border-border bg-secondary text-muted-foreground",
  },
  pending_client_approval: {
    label: "Pending client approval",
    className:
      "border-status-unclear-border bg-status-unclear-bg/50 text-status-unclear",
  },
  unresolved_decision: {
    label: "Unresolved decision",
    className:
      "border-status-missing-border bg-status-missing-bg/40 text-status-missing",
  },
  user_proposed_addition: {
    label: "User-proposed addition",
    className:
      "border-status-unclear-border bg-status-unclear-bg/40 text-status-unclear",
  },
  removed_from_draft: {
    label: "Removed from draft",
    className:
      "border-status-missing-border bg-status-missing-bg/40 text-status-missing",
  },
};

const ACCEPTANCE_ORIGIN_META: Record<
  AcceptanceCriterionOrigin,
  { label: string; className: string }
> = {
  client_stated: {
    label: "Client stated",
    className:
      "border-status-confirmed-border bg-status-confirmed-bg/50 text-status-confirmed",
  },
  missing: {
    label: "Missing criterion",
    className:
      "border-status-missing-border bg-status-missing-bg/40 text-status-missing",
  },
  ai_suggested: {
    label: "AI suggested",
    className:
      "border-status-unclear-border bg-status-unclear-bg/50 text-status-unclear",
  },
  user_proposed: {
    label: "User proposed",
    className:
      "border-status-unclear-border bg-status-unclear-bg/40 text-status-unclear",
  },
};

export const CHANGE_MODIFICATION_META: Record<
  RequirementChangeModificationType,
  { label: string; className: string }
> = {
  edited: {
    label: "Edited",
    className:
      "border-status-unclear-border bg-status-unclear-bg/40 text-status-unclear",
  },
  removed: {
    label: "Removed",
    className:
      "border-status-missing-border bg-status-missing-bg/40 text-status-missing",
  },
  added: {
    label: "Added",
    className: "border-primary/40 bg-primary/15 text-primary",
  },
  restored: {
    label: "Restored",
    className:
      "border-status-confirmed-border bg-status-confirmed-bg/50 text-status-confirmed",
  },
};

export function RequirementCodeBadge({
  code,
  className,
}: {
  code: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border border-primary/35 bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-tight text-primary tabular-nums",
        className
      )}
    >
      {code}
    </span>
  );
}

export function ScopeStatusBadge({
  scopeStatus,
}: {
  scopeStatus: RequirementScopeState;
}) {
  const meta = SCOPE_META[scopeStatus];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
        meta.className
      )}
    >
      {meta.label}
    </span>
  );
}

export function ClassificationBadge({
  status,
}: {
  status: TraceabilityRow["status"];
}) {
  if (status === "confirmed") {
    return (
      <span className="inline-flex items-center rounded-full border border-status-confirmed-border bg-status-confirmed-bg/60 px-2 py-0.5 text-[11px] font-medium text-status-confirmed">
        Confirmed
      </span>
    );
  }
  if (status === "unclear" || status === "user_proposed") {
    return (
      <span className="inline-flex items-center rounded-full border border-status-unclear-border bg-status-unclear-bg/60 px-2 py-0.5 text-[11px] font-medium text-status-unclear">
        {status === "user_proposed" ? "Pending proposal" : "Unclear"}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-status-missing-border bg-status-missing-bg/60 px-2 py-0.5 text-[11px] font-medium text-status-missing">
      Missing
    </span>
  );
}

export function AcceptanceOriginBadge({
  origin,
  status,
  kind,
}: {
  origin: AcceptanceCriterionOrigin;
  status: AcceptanceCriterionStatus;
  kind?: AcceptanceCriterionKind;
}) {
  const meta = ACCEPTANCE_ORIGIN_META[origin];
  const kindSuffix =
    origin === "client_stated" && kind === "measurable_nfr"
      ? " · Measurable NFR"
      : "";
  const statusSuffix =
    status === "confirmed"
      ? " · Confirmed"
      : status === "pending_confirmation"
      ? " · Pending approval"
      : "";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium",
        meta.className
      )}
    >
      {meta.label}
      {kindSuffix}
      {statusSuffix}
    </span>
  );
}
