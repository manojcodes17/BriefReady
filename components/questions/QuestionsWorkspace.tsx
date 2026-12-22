"use client";

import Link from "next/link";
import { useId, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  Clock,
  MessageSquare,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { CopyButton } from "@/components/shared/CopyButton";
import { RequirementCodeBadge } from "@/components/traceability/traceability-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  formatAllOutputsText,
  formatClarificationQuestionsText,
} from "@/lib/generators/text-export";
import { cn } from "@/lib/utils";
import type {
  AnalysisResult,
  ClarificationQuestion,
  ProjectBrief,
  QuestionPriority,
  Requirement,
} from "@/types/brief";

const PRIORITY_META: Record<
  QuestionPriority,
  {
    label: string;
    shortLabel: string;
    icon: typeof AlertOctagon;
    badgeClass: string;
  }
> = {
  high: {
    label: "High — Blocks Work",
    shortLabel: "High",
    icon: AlertOctagon,
    badgeClass:
      "border-status-missing-border bg-status-missing-bg text-status-missing",
  },
  medium: {
    label: "Medium — Affects Price",
    shortLabel: "Medium",
    icon: AlertTriangle,
    badgeClass:
      "border-status-unclear-border bg-status-unclear-bg text-status-unclear",
  },
  low: {
    label: "Low — Can Wait",
    shortLabel: "Low",
    icon: Clock,
    badgeClass: "border-border bg-secondary text-muted-foreground",
  },
};

function QuestionCard({
  question,
  relatedRequirements,
  requirementCodeMap,
  expanded,
  includedInMessage,
  onToggleExpanded,
  onToggleIncludeInMessage,
}: {
  question: ClarificationQuestion;
  relatedRequirements: readonly Requirement[];
  requirementCodeMap?: Record<string, string>;
  expanded: boolean;
  includedInMessage: boolean;
  onToggleExpanded: (id: string) => void;
  onToggleIncludeInMessage: (id: string) => void;
}) {
  const rationaleId = useId();
  const includeCheckboxId = useId();
  const meta = PRIORITY_META[question.priority];
  const Icon = meta.icon;

  return (
    <article
      id={`question-${question.id}`}
      className="scroll-mt-24 rounded-xl border border-border bg-card p-4 transition-[border-color] duration-150 hover:border-input"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={cn(
                "h-6 gap-1.5 rounded-full px-2.5 text-xs font-medium",
                meta.badgeClass
              )}
            >
              <Icon className="size-3.5" aria-hidden="true" />
              <span>{meta.label}</span>
            </Badge>
            <span className="text-xs text-muted-foreground">
              Impact: {question.impactArea.replaceAll("_", " ")}
            </span>
          </div>

          <h3 className="font-heading text-base font-semibold text-foreground">
            {question.question}
          </h3>
        </div>

        <CopyButton
          text={question.question}
          label="Copy question"
          copiedLabel="Copied"
          size="sm"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={rationaleId}
          onClick={() => onToggleExpanded(question.id)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span>{expanded ? "Hide why it matters" : "Why this matters"}</span>
          <ChevronDown
            className={cn(
              "size-3.5 transition-transform duration-150",
              expanded && "rotate-180"
            )}
            aria-hidden="true"
          />
        </button>

        <div className="flex min-h-10 items-center gap-2 rounded-md px-2">
          <Checkbox
            id={includeCheckboxId}
            checked={includedInMessage}
            onCheckedChange={() => onToggleIncludeInMessage(question.id)}
          />
          <label
            htmlFor={includeCheckboxId}
            className="cursor-pointer select-none text-xs text-muted-foreground hover:text-foreground"
          >
            Include in message
          </label>
        </div>
      </div>

      {expanded && (
        <div
          id={rationaleId}
          className="mt-2 space-y-2.5 rounded-lg border border-border bg-background/60 p-3 text-xs leading-relaxed text-muted-foreground"
        >
          <p>{question.rationale}</p>

          {relatedRequirements.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 pt-2">
              <span className="font-medium text-foreground">Related scope items:</span>
              {relatedRequirements.map((req) => {
                const code = requirementCodeMap?.[req.id];
                return (
                  <Link
                    key={req.id}
                    href="/brief#traceability-matrix"
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-input hover:text-foreground"
                  >
                    {code && <RequirementCodeBadge code={code} />}
                    <span>{req.title}</span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

interface QuestionsWorkspaceProps {
  analysis: AnalysisResult;
  editedBrief: ProjectBrief;
  checklistProgress: Record<string, boolean>;
  requirementCodeMap?: Record<string, string>;
  clientMessageDraft: string;
  includedQuestionIds: readonly string[];
  isClientMessageEdited: boolean;
  onUpdateMessage: (value: string) => void;
  onToggleQuestionInMessage: (questionId: string) => void;
  onRebuildMessageFromSelected: () => void;
  onResetMessage: () => void;
}

export function QuestionsWorkspace({
  analysis,
  editedBrief,
  checklistProgress,
  requirementCodeMap,
  clientMessageDraft,
  includedQuestionIds,
  isClientMessageEdited,
  onUpdateMessage,
  onToggleQuestionInMessage,
  onRebuildMessageFromSelected,
  onResetMessage,
}: QuestionsWorkspaceProps) {
  const messageId = useId();
  const [priorityFilter, setPriorityFilter] = useState<QuestionPriority | "all">("all");
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});

  const allQuestionsText = formatClarificationQuestionsText(analysis);
  const allOutputsText = formatAllOutputsText(
    analysis,
    editedBrief,
    checklistProgress,
    clientMessageDraft
  );

  const grouped: Record<QuestionPriority, ClarificationQuestion[]> = {
    high: analysis.questions.filter((q) => q.priority === "high"),
    medium: analysis.questions.filter((q) => q.priority === "medium"),
    low: analysis.questions.filter((q) => q.priority === "low"),
  };

  const includedSet = new Set(includedQuestionIds);
  const selectedInMessageCount = analysis.questions.filter((q) =>
    includedSet.has(q.id)
  ).length;
  const isFilteredMessage = selectedInMessageCount !== analysis.questions.length;

  const visiblePriorities: QuestionPriority[] =
    priorityFilter === "all" ? ["high", "medium", "low"] : [priorityFilter];

  const allExpanded =
    analysis.questions.length > 0 &&
    analysis.questions.every(
      (q) => expandedOverrides[q.id] ?? q.priority === "high"
    );

  function handleToggleExpanded(id: string) {
    setExpandedOverrides((prev) => {
      const target = analysis.questions.find((q) => q.id === id);
      const current = prev[id] ?? target?.priority === "high";
      return { ...prev, [id]: !current };
    });
  }

  function handleExpandCollapseAll() {
    const nextState = !allExpanded;
    const nextOverrides: Record<string, boolean> = {};
    for (const q of analysis.questions) {
      nextOverrides[q.id] = nextState;
    }
    setExpandedOverrides(nextOverrides);
  }

  return (
    <div className="space-y-6">
      <div className="space-y-3 rounded-xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Showing{" "}
            <span className="font-medium text-foreground">
              {analysis.questions.length}
            </span>{" "}
            prioritized clarification questions ordered by project impact.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {analysis.questions.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExpandCollapseAll}
                className="min-h-10"
              >
                {allExpanded ? "Collapse all" : "Expand all"}
              </Button>
            )}
            <CopyButton
              text={allQuestionsText}
              label="Copy All Questions"
              copiedLabel="All questions copied"
              disabled={analysis.questions.length === 0}
            />
            <CopyButton
              text={allOutputsText}
              label="Copy All Outputs"
              copiedLabel="All outputs copied"
            />
          </div>
        </div>

        {analysis.questions.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-2 border-t border-border pt-3"
            role="group"
            aria-label="Filter clarification questions by priority"
          >
            <Button
              type="button"
              size="sm"
              variant={priorityFilter === "all" ? "default" : "outline"}
              aria-pressed={priorityFilter === "all"}
              onClick={() => setPriorityFilter("all")}
              className="min-h-9 rounded-full px-3.5 text-xs"
            >
              All ({analysis.questions.length})
            </Button>
            {(["high", "medium", "low"] as const).map((priority) => (
              <Button
                key={priority}
                type="button"
                size="sm"
                variant={priorityFilter === priority ? "default" : "outline"}
                aria-pressed={priorityFilter === priority}
                aria-label={`Filter ${PRIORITY_META[priority].label} (${grouped[priority].length})`}
                onClick={() => setPriorityFilter(priority)}
                className="min-h-9 rounded-full px-3.5 text-xs"
              >
                {PRIORITY_META[priority].shortLabel} ({grouped[priority].length})
              </Button>
            ))}
          </div>
        )}
      </div>

      {analysis.questions.length === 0 ? (
        <Card className="border border-border bg-card">
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No unresolved clarification questions are currently required.
          </CardContent>
        </Card>
      ) : visiblePriorities.every((priority) => grouped[priority].length === 0) ? (
        <Card className="border border-border bg-card">
          <CardContent className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">
              No questions under {PRIORITY_META[priorityFilter as QuestionPriority].label}.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPriorityFilter("all")}
              className="min-h-10"
            >
              Show all priorities
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {visiblePriorities.map((priority) => {
            const items = grouped[priority];
            if (items.length === 0) return null;
            return (
              <section key={priority} className="space-y-3">
                <h2 className="font-heading text-lg font-semibold text-foreground">
                  {PRIORITY_META[priority].label} ({items.length})
                </h2>
                <div className="space-y-3">
                  {items.map((question) => {
                    const relatedReqs = analysis.requirements.filter((req) =>
                      question.relatedRequirementIds.includes(req.id)
                    );
                    return (
                      <QuestionCard
                        key={question.id}
                        question={question}
                        relatedRequirements={relatedReqs}
                        requirementCodeMap={requirementCodeMap}
                        expanded={
                          expandedOverrides[question.id] ??
                          question.priority === "high"
                        }
                        includedInMessage={includedSet.has(question.id)}
                        onToggleExpanded={handleToggleExpanded}
                        onToggleIncludeInMessage={onToggleQuestionInMessage}
                      />
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Card className="border border-border bg-card">
        <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <MessageSquare className="size-4 text-primary" aria-hidden="true" />
              <CardTitle as="h2" className="font-heading text-lg text-foreground">
                Client-ready clarification message
              </CardTitle>
              {isClientMessageEdited && (
                <span className="text-xs font-medium text-primary">
                  Modified from generated draft
                </span>
              )}
            </div>
            <CardDescription className="text-sm text-muted-foreground">
              Review and customize before copying to email or chat (
              {selectedInMessageCount} of {analysis.questions.length} questions
              selected). BriefReady never sends messages automatically.
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isClientMessageEdited && analysis.questions.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onRebuildMessageFromSelected}
                className="min-h-10 gap-1.5"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>Sync selected</span>
              </Button>
            )}
            {(isClientMessageEdited || isFilteredMessage) && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onResetMessage}
                className="min-h-10 gap-1.5"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>Reset message</span>
              </Button>
            )}
            <CopyButton
              text={clientMessageDraft}
              label="Copy Client Message"
              copiedLabel="Message copied"
              variant="default"
              disabled={!clientMessageDraft.trim()}
            />
          </div>
        </CardHeader>

        <CardContent>
          <label htmlFor={messageId} className="visually-hidden">
            Client-ready clarification message
          </label>
          <Textarea
            id={messageId}
            value={clientMessageDraft}
            onChange={(event) => onUpdateMessage(event.target.value)}
            rows={10}
            className="min-h-48 resize-y border-input bg-background/70 px-3.5 py-3 text-sm leading-relaxed text-foreground"
          />
        </CardContent>
      </Card>

      <div className="flex justify-start">
        <Button asChild variant="outline" size="lg" className="min-h-11">
          <Link href="/brief">
            <ArrowLeft className="size-4" aria-hidden="true" />
            <span>Back to Project Brief</span>
          </Link>
        </Button>
      </div>
    </div>
  );
}
