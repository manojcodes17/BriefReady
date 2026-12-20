"use client";

import { useId, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ChevronDown,
  Clock,
  MessageSquare,
} from "lucide-react";
import { CopyButton } from "@/components/shared/CopyButton";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
} from "@/types/brief";

const PRIORITY_META: Record<
  QuestionPriority,
  {
    label: string;
    icon: typeof AlertOctagon;
    badgeClass: string;
  }
> = {
  high: {
    label: "High — Blocks Work",
    icon: AlertOctagon,
    badgeClass:
      "border-status-missing-border bg-status-missing-bg text-status-missing",
  },
  medium: {
    label: "Medium — Affects Price",
    icon: AlertTriangle,
    badgeClass:
      "border-status-unclear-border bg-status-unclear-bg text-status-unclear",
  },
  low: {
    label: "Low — Can Wait",
    icon: Clock,
    badgeClass: "border-border bg-secondary text-muted-foreground",
  },
};

function QuestionCard({ question }: { question: ClarificationQuestion }) {
  const [expanded, setExpanded] = useState(question.priority === "high");
  const meta = PRIORITY_META[question.priority];
  const Icon = meta.icon;

  return (
    <article className="rounded-xl border border-border bg-card p-4 transition-[border-color] duration-150 hover:border-input">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-2 flex-1">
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

      <div className="mt-3 border-t border-border pt-2.5">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex min-h-8 items-center gap-1.5 rounded px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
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

        {expanded && (
          <p className="mt-2 rounded-lg border border-border bg-background/60 p-3 text-xs leading-relaxed text-muted-foreground">
            {question.rationale}
          </p>
        )}
      </div>
    </article>
  );
}

interface QuestionsWorkspaceProps {
  analysis: AnalysisResult;
  editedBrief: ProjectBrief;
  checklistProgress: Record<string, boolean>;
}

export function QuestionsWorkspace({
  analysis,
  editedBrief,
  checklistProgress,
}: QuestionsWorkspaceProps) {
  const messageId = useId();
  const [messageDraft, setMessageDraft] = useState(analysis.clientMessage);

  const allQuestionsText = formatClarificationQuestionsText(analysis);
  const allOutputsText = formatAllOutputsText(
    analysis,
    editedBrief,
    checklistProgress
  );

  const grouped: Record<QuestionPriority, ClarificationQuestion[]> = {
    high: analysis.questions.filter((q) => q.priority === "high"),
    medium: analysis.questions.filter((q) => q.priority === "medium"),
    low: analysis.questions.filter((q) => q.priority === "low"),
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <p className="text-sm text-muted-foreground">
          Showing{" "}
          <span className="font-medium text-foreground">
            {analysis.questions.length}
          </span>{" "}
          prioritized clarification questions ordered by project impact.
        </p>

        <div className="flex flex-wrap items-center gap-2">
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

      {analysis.questions.length === 0 ? (
        <Card className="border border-border bg-card">
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            No unresolved clarification questions are currently required.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {(["high", "medium", "low"] as const).map((priority) => {
            const items = grouped[priority];
            if (items.length === 0) return null;
            return (
              <section key={priority} className="space-y-3">
                <h2 className="font-heading text-lg font-semibold text-foreground">
                  {PRIORITY_META[priority].label} ({items.length})
                </h2>
                <div className="space-y-3">
                  {items.map((question) => (
                    <QuestionCard key={question.id} question={question} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Card className="border border-border bg-card">
        <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <MessageSquare className="size-4 text-primary" aria-hidden="true" />
              <CardTitle className="font-heading text-lg text-foreground">
                Client-ready clarification message
              </CardTitle>
            </div>
            <CardDescription className="text-sm text-muted-foreground">
              Review and customize before copying to email or chat. BriefReady
              never sends messages automatically.
            </CardDescription>
          </div>

          <CopyButton
            text={messageDraft}
            label="Copy Client Message"
            copiedLabel="Message copied"
            variant="default"
            disabled={!messageDraft.trim()}
          />
        </CardHeader>

        <CardContent>
          <label htmlFor={messageId} className="visually-hidden">
            Client-ready clarification message
          </label>
          <Textarea
            id={messageId}
            value={messageDraft}
            onChange={(event) => setMessageDraft(event.target.value)}
            rows={10}
            className="min-h-48 resize-y border-input bg-background/70 px-3.5 py-3 text-sm leading-relaxed text-foreground"
          />
        </CardContent>
      </Card>
    </div>
  );
}
