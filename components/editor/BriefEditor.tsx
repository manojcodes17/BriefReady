"use client";

import { useId, useState } from "react";
import { Check, PencilLine, Quote, Trash2, X } from "lucide-react";
import { SourceLabel } from "@/components/shared/SourceLabel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import type {
  EditableBriefListKey,
  EditableBriefSectionKey,
} from "@/store/brief-store";
import type {
  BriefListItem,
  BriefSectionContent,
  EvidenceQuote,
  ProjectBrief,
  Requirement,
} from "@/types/brief";

interface EditableTextSectionProps {
  sectionKey: EditableBriefSectionKey;
  heading: string;
  section: BriefSectionContent;
  onChange: (key: EditableBriefSectionKey, value: string) => void;
}

function EditableTextSection({
  sectionKey,
  heading,
  section,
  onChange,
}: EditableTextSectionProps) {
  const inputId = useId();

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="font-heading text-base font-semibold text-foreground"
        >
          {heading}
        </label>
        <div className="flex items-center gap-2">
          <SourceLabel sourceType={section.sourceType} />
          {section.isEdited && (
            <span className="text-xs text-primary">Modified from draft</span>
          )}
        </div>
      </div>

      <Textarea
        id={inputId}
        value={section.value}
        onChange={(event) => onChange(sectionKey, event.target.value)}
        rows={3}
        className="min-h-20 resize-y border-input bg-background/60 px-3.5 py-2.5 text-sm leading-relaxed text-foreground"
      />
    </div>
  );
}

function getLinkedEvidenceForItem(
  item: BriefListItem,
  requirements: readonly Requirement[]
): EvidenceQuote[] {
  if (item.linkedRequirementIds.length === 0 || requirements.length === 0) {
    return [];
  }
  const quotes: EvidenceQuote[] = [];
  for (const req of requirements) {
    if (
      item.linkedRequirementIds.includes(req.id) &&
      req.status !== "missing"
    ) {
      quotes.push(...req.evidence);
    }
  }
  return quotes;
}

function EditableBriefListRow({
  item,
  listKey,
  requirements,
  onUpdateListItem,
  onRemoveListItem,
}: {
  item: BriefListItem;
  listKey: EditableBriefListKey;
  requirements: readonly Requirement[];
  onUpdateListItem: (
    listKey: EditableBriefListKey,
    itemId: string,
    nextText: string,
    nextNote?: string
  ) => void;
  onRemoveListItem: (listKey: EditableBriefListKey, itemId: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [showEvidence, setShowEvidence] = useState(false);
  const [draftText, setDraftText] = useState(item.text);
  const [draftNote, setDraftNote] = useState(item.note ?? "");
  const textId = useId();
  const noteId = useId();

  const evidenceQuotes = getLinkedEvidenceForItem(item, requirements);

  function handleSave() {
    if (!draftText.trim()) return;
    onUpdateListItem(listKey, item.id, draftText, draftNote);
    setEditing(false);
  }

  function handleCancel() {
    setDraftText(item.text);
    setDraftNote(item.note ?? "");
    setEditing(false);
  }

  return (
    <li className="space-y-2 rounded-lg border border-border bg-background/50 px-3.5 py-2.5 text-sm">
      {editing ? (
        <div className="space-y-2.5">
          <div className="space-y-1">
            <label htmlFor={textId} className="text-xs font-medium text-muted-foreground">
              Item text (editing changes Client stated to User edited)
            </label>
            <Textarea
              id={textId}
              value={draftText}
              onChange={(event) => setDraftText(event.target.value)}
              rows={2}
              className="min-h-16 border-input bg-card px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor={noteId} className="text-xs font-medium text-muted-foreground">
              Developer or client note (optional)
            </label>
            <Input
              id={noteId}
              value={draftNote}
              onChange={(event) => setDraftNote(event.target.value)}
              placeholder="e.g., Clarify field validation rules"
              className="min-h-9 border-input bg-card text-xs text-foreground"
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleCancel}
              className="min-h-8 gap-1 text-xs"
            >
              <X className="size-3.5" aria-hidden="true" />
              Cancel
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={!draftText.trim()}
              onClick={handleSave}
              className="min-h-8 gap-1 text-xs"
            >
              <Check className="size-3.5" aria-hidden="true" />
              Save item
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
              <p className="break-words text-foreground">{item.text}</p>
              {listKey === "confirmedRequirements" &&
                (item.isEdited || item.sourceType === "user_edited") && (
                  <p className="break-words text-xs font-medium text-status-unclear">
                    Awaiting client approval — modified from verified client
                    wording (original verified item stays in Deliverables).
                  </p>
                )}
              {item.note && (
                <p className="break-words text-xs text-muted-foreground">
                  Note: {item.note}
                </p>
              )}
            </div>

            <div className="flex max-w-full flex-wrap items-center gap-1.5 sm:shrink-0">
              <SourceLabel sourceType={item.sourceType} />
              {item.isEdited && (
                <span className="text-xs text-primary">Modified</span>
              )}
              {evidenceQuotes.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-expanded={showEvidence}
                  onClick={() => setShowEvidence((prev) => !prev)}
                  className="min-h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  <Quote className="size-3 text-primary" aria-hidden="true" />
                  <span>Evidence</span>
                </Button>
              )}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Edit item ${item.text}`}
                onClick={() => {
                  setDraftText(item.text);
                  setDraftNote(item.note ?? "");
                  setEditing(true);
                }}
                className="min-h-9 min-w-9 px-2 text-muted-foreground hover:text-foreground"
              >
                <PencilLine className="size-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remove item ${item.text}`}
                onClick={() => onRemoveListItem(listKey, item.id)}
                className="min-h-9 min-w-9 px-2 text-muted-foreground hover:text-status-missing"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>

          {showEvidence && evidenceQuotes.length > 0 && (
            <div className="space-y-1.5 break-words rounded-md border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
              {item.isEdited && (
                <p>
                  <span className="font-medium text-foreground">
                    Original verified wording:{" "}
                  </span>
                  {item.originalGeneratedText}
                </p>
              )}
              <p>
                <span className="font-medium text-foreground">
                  Verified client quotation
                  {evidenceQuotes.length > 1 ? "s" : ""}:{" "}
                </span>
                {evidenceQuotes.map((q) => `"${q.quote}"`).join(" · ")}
              </p>
            </div>
          )}
        </>
      )}
    </li>
  );
}

function EditableBriefList({
  heading,
  listKey,
  items,
  emptyFallback,
  requirements,
  onUpdateListItem,
  onRemoveListItem,
}: {
  heading: string;
  listKey: EditableBriefListKey;
  items: readonly BriefListItem[];
  emptyFallback: string;
  requirements: readonly Requirement[];
  onUpdateListItem: (
    listKey: EditableBriefListKey,
    itemId: string,
    nextText: string,
    nextNote?: string
  ) => void;
  onRemoveListItem: (listKey: EditableBriefListKey, itemId: string) => void;
}) {
  const hasEditedItems =
    listKey === "confirmedRequirements" &&
    items.some((item) => item.isEdited || item.sourceType === "user_edited");

  return (
    <section className="space-y-2.5">
      <h3 className="font-heading text-base font-semibold text-foreground">
        {heading}
      </h3>
      {hasEditedItems && (
        <p className="rounded-lg border border-status-unclear-border bg-status-unclear-bg/40 px-3.5 py-2 text-xs leading-relaxed text-status-unclear">
          Modified items marked User edited are listed under Pending client
          approval below until confirmed by the client, while Deliverables retain
          original verified client wording.
        </p>
      )}
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyFallback}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <EditableBriefListRow
              key={item.id}
              item={item}
              listKey={listKey}
              requirements={requirements}
              onUpdateListItem={onUpdateListItem}
              onRemoveListItem={onRemoveListItem}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

interface BriefEditorProps {
  brief: ProjectBrief;
  requirements?: readonly Requirement[];
  onUpdateSection: (section: EditableBriefSectionKey, value: string) => void;
  onUpdateListItem: (
    listKey: EditableBriefListKey,
    itemId: string,
    nextText: string,
    nextNote?: string
  ) => void;
  onRemoveListItem: (listKey: EditableBriefListKey, itemId: string) => void;
}

export function BriefEditor({
  brief,
  requirements = [],
  onUpdateSection,
  onUpdateListItem,
  onRemoveListItem,
}: BriefEditorProps) {
  return (
    <div
      role="region"
      aria-label="Structured project brief"
      className="min-w-0 space-y-8 rounded-xl border border-border bg-card p-4 sm:p-6 lg:p-8"
    >
      <div className="space-y-1">
        <p className="text-xs font-medium text-primary">
          Project category: {brief.projectType}
        </p>
        <h2 className="font-heading text-xl font-bold text-foreground sm:text-2xl">
          Structured project brief
        </h2>
        <p className="text-sm text-muted-foreground">
          Edit any section or requirement item below, add clarification notes, or
          inspect supporting evidence. Manual changes switch attribution to User
          edited so unverified edits are never mistaken for verified client
          quotations.
        </p>
      </div>

      <Separator />

      <EditableTextSection
        sectionKey="overview"
        heading="Project overview"
        section={brief.overview}
        onChange={onUpdateSection}
      />

      <EditableBriefList
        heading="Project objectives"
        listKey="objectives"
        items={brief.objectives}
        emptyFallback="To be confirmed."
        requirements={requirements}
        onUpdateListItem={onUpdateListItem}
        onRemoveListItem={onRemoveListItem}
      />

      <EditableBriefList
        heading="Confirmed requirements"
        listKey="confirmedRequirements"
        items={brief.confirmedRequirements}
        emptyFallback="No confirmed requirements verified yet."
        requirements={requirements}
        onUpdateListItem={onUpdateListItem}
        onRemoveListItem={onRemoveListItem}
      />

      <Separator />

      <div className="grid gap-6 md:grid-cols-2">
        <EditableTextSection
          sectionKey="timeline"
          heading="Timeline"
          section={brief.timeline}
          onChange={onUpdateSection}
        />
        <EditableTextSection
          sectionKey="budget"
          heading="Budget"
          section={brief.budget}
          onChange={onUpdateSection}
        />
        <EditableTextSection
          sectionKey="technologyAndPlatform"
          heading="Technology and platform"
          section={brief.technologyAndPlatform}
          onChange={onUpdateSection}
        />
        <EditableTextSection
          sectionKey="hostingAndDeployment"
          heading="Hosting and deployment"
          section={brief.hostingAndDeployment}
          onChange={onUpdateSection}
        />
      </div>

      <EditableTextSection
        sectionKey="revisionExpectations"
        heading="Revision expectations"
        section={brief.revisionExpectations}
        onChange={onUpdateSection}
      />

      <Separator />

      <div className="grid gap-6 md:grid-cols-2">
        <EditableBriefList
          heading="Client responsibilities"
          listKey="clientResponsibilities"
          items={brief.responsibilities.client}
          emptyFallback="To be confirmed."
          requirements={requirements}
          onUpdateListItem={onUpdateListItem}
          onRemoveListItem={onRemoveListItem}
        />
        <EditableBriefList
          heading="Developer responsibilities"
          listKey="developerResponsibilities"
          items={brief.responsibilities.developer}
          emptyFallback="To be confirmed."
          requirements={requirements}
          onUpdateListItem={onUpdateListItem}
          onRemoveListItem={onRemoveListItem}
        />
      </div>

      <EditableBriefList
        heading="Acceptance criteria"
        listKey="acceptanceCriteria"
        items={brief.acceptanceCriteria}
        emptyFallback="To be confirmed."
        requirements={requirements}
        onUpdateListItem={onUpdateListItem}
        onRemoveListItem={onRemoveListItem}
      />

      <EditableBriefList
        heading="Items to be confirmed"
        listKey="itemsToBeConfirmed"
        items={brief.itemsToBeConfirmed}
        emptyFallback="No open items remaining."
        requirements={requirements}
        onUpdateListItem={onUpdateListItem}
        onRemoveListItem={onRemoveListItem}
      />
    </div>
  );
}
