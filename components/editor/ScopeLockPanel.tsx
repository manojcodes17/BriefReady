"use client";

import { useId, useState } from "react";
import { Lock, Plus, Trash2 } from "lucide-react";
import { SourceLabel } from "@/components/shared/SourceLabel";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { BriefListItem, ProjectBrief } from "@/types/brief";

interface ScopeLockPanelProps {
  scopeOfWork: ProjectBrief["scopeOfWork"];
  onAddProposedAddition: (text: string, note?: string) => void;
  onRemoveProposedAddition: (id: string) => void;
}

function ScopeBucket({
  title,
  description,
  items,
  emptyText,
}: {
  title: string;
  description: string;
  items: readonly BriefListItem[];
  emptyText: string;
}) {
  return (
    <div className="space-y-2.5 rounded-lg border border-border bg-background/60 p-4">
      <div>
        <h3 className="font-heading text-sm font-semibold text-foreground">
          {title} ({items.length})
        </h3>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-start justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs"
            >
              <span className="text-foreground">{item.text}</span>
              <SourceLabel sourceType={item.sourceType} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ScopeLockPanel({
  scopeOfWork,
  onAddProposedAddition,
  onRemoveProposedAddition,
}: ScopeLockPanelProps) {
  const textInputId = useId();
  const noteInputId = useId();
  const [additionText, setAdditionText] = useState("");
  const [additionNote, setAdditionNote] = useState("");

  function handleAdd(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!additionText.trim()) return;
    onAddProposedAddition(additionText, additionNote);
    setAdditionText("");
    setAdditionNote("");
  }

  return (
    <Card className="border border-border bg-card">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Lock className="size-4 text-primary" aria-hidden="true" />
          <CardTitle className="font-heading text-lg text-foreground">
            Scope-lock boundary
          </CardTitle>
        </div>
        <CardDescription className="text-sm text-muted-foreground">
          Separates verified client-confirmed commitments from unsettled items
          and developer-proposed additions awaiting client sign-off.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          <ScopeBucket
            title="Confirmed scope"
            description="Backed by verified client quotations"
            items={scopeOfWork.confirmedScope}
            emptyText="No confirmed scope items."
          />
          <ScopeBucket
            title="Explicit exclusions / Out of scope"
            description="Verified non-requirements and release-scoped exclusions (never added to deliverables)"
            items={scopeOfWork.explicitExclusions ?? []}
            emptyText="No explicit exclusions recorded."
          />
          <ScopeBucket
            title="Unresolved decisions"
            description="Missing or conflicting specifications"
            items={scopeOfWork.unresolvedDecisions}
            emptyText="No unresolved decisions."
          />
          <ScopeBucket
            title="Pending client approval"
            description="Conditional or ambiguous requests awaiting sign-off"
            items={scopeOfWork.pendingClientApproval}
            emptyText="No pending approvals."
          />
        </div>

        <div className="space-y-4 rounded-lg border border-status-unclear-border/70 bg-background/60 p-4">
          <div className="space-y-1">
            <h3 className="font-heading text-sm font-semibold text-foreground">
              User-proposed additions (
              {scopeOfWork.userProposedAdditions.length})
            </h3>
            <p className="text-xs text-muted-foreground">
              Items added here remain separate from confirmed client scope until
              the client explicitly approves them.
            </p>
          </div>

          {scopeOfWork.userProposedAdditions.length > 0 && (
            <ul className="space-y-2">
              {scopeOfWork.userProposedAdditions.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <p className="font-medium text-foreground">{item.text}</p>
                    {item.note && (
                      <p className="text-muted-foreground">Note: {item.note}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <SourceLabel sourceType={item.sourceType} />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => onRemoveProposedAddition(item.id)}
                      aria-label={`Remove proposed addition ${item.text}`}
                      className="min-h-8 px-2 text-muted-foreground hover:text-status-missing"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <form
            onSubmit={handleAdd}
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          >
            <div className="space-y-1.5">
              <label
                htmlFor={textInputId}
                className="text-xs font-medium text-foreground"
              >
                Proposed addition
              </label>
              <Input
                id={textInputId}
                value={additionText}
                onChange={(event) => setAdditionText(event.target.value)}
                placeholder="e.g., Staging deployment preview"
                className="min-h-10 border-input bg-card text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={noteInputId}
                className="text-xs font-medium text-foreground"
              >
                Optional rationale note
              </label>
              <Input
                id={noteInputId}
                value={additionNote}
                onChange={(event) => setAdditionNote(event.target.value)}
                placeholder="e.g., Requires separate sign-off"
                className="min-h-10 border-input bg-card text-sm"
              />
            </div>

            <Button
              type="submit"
              variant="outline"
              disabled={!additionText.trim()}
              className="min-h-10 gap-1.5"
            >
              <Plus className="size-4" aria-hidden="true" />
              Add proposal
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
