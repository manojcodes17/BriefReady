"use client";

import { useId } from "react";
import { SourceLabel } from "@/components/shared/SourceLabel";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import type { EditableBriefSectionKey } from "@/store/brief-store";
import type { BriefListItem, BriefSectionContent, ProjectBrief } from "@/types/brief";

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

function ReadOnlyBriefList({
  heading,
  items,
  emptyFallback,
}: {
  heading: string;
  items: readonly BriefListItem[];
  emptyFallback: string;
}) {
  return (
    <section className="space-y-2.5">
      <h3 className="font-heading text-base font-semibold text-foreground">
        {heading}
      </h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyFallback}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border bg-background/50 px-3.5 py-2.5 text-sm"
            >
              <span className="text-foreground">{item.text}</span>
              <SourceLabel sourceType={item.sourceType} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

interface BriefEditorProps {
  brief: ProjectBrief;
  onUpdateSection: (section: EditableBriefSectionKey, value: string) => void;
}

export function BriefEditor({ brief, onUpdateSection }: BriefEditorProps) {
  return (
    <div className="space-y-8 rounded-xl border border-border bg-card p-6 sm:p-8">
      <div className="space-y-1">
        <p className="text-xs font-medium text-primary">
          Project category: {brief.projectType}
        </p>
        <h2 className="font-heading text-xl font-bold text-foreground sm:text-2xl">
          Structured project brief
        </h2>
        <p className="text-sm text-muted-foreground">
          Edit any section below. Manual changes update source attribution to
          User edited so unverified edits are never mistaken for verified client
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

      <ReadOnlyBriefList
        heading="Project objectives"
        items={brief.objectives}
        emptyFallback="To be confirmed."
      />

      <ReadOnlyBriefList
        heading="Confirmed requirements"
        items={brief.confirmedRequirements}
        emptyFallback="No confirmed requirements verified yet."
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
        <ReadOnlyBriefList
          heading="Client responsibilities"
          items={brief.responsibilities.client}
          emptyFallback="To be confirmed."
        />
        <ReadOnlyBriefList
          heading="Developer responsibilities"
          items={brief.responsibilities.developer}
          emptyFallback="To be confirmed."
        />
      </div>

      <ReadOnlyBriefList
        heading="Acceptance criteria"
        items={brief.acceptanceCriteria}
        emptyFallback="To be confirmed."
      />

      <ReadOnlyBriefList
        heading="Items to be confirmed"
        items={brief.itemsToBeConfirmed}
        emptyFallback="No open items remaining."
      />
    </div>
  );
}
