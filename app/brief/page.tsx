"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowRight, GitBranch, RotateCcw } from "lucide-react";
import { WorkspacePageFrame } from "@/components/animations/MotionPrimitives";
import { BriefEditor } from "@/components/editor/BriefEditor";
import { DeliverablesChecklist } from "@/components/editor/DeliverablesChecklist";
import { ScopeLockPanel } from "@/components/editor/ScopeLockPanel";
import { CopyButton } from "@/components/shared/CopyButton";
import { HumanReviewBanner } from "@/components/shared/HumanReviewBanner";
import { MissingAnalysisState } from "@/components/shared/MissingAnalysisState";
import { PreviewFixtureBanner } from "@/components/shared/PreviewFixtureBanner";
import { TraceabilityWorkspace } from "@/components/traceability/TraceabilityWorkspace";
import { Button } from "@/components/ui/button";
import {
  formatAllOutputsText,
  formatProjectBriefText,
} from "@/lib/generators/text-export";
import { buildTraceabilityMatrix } from "@/lib/traceability";
import { useBriefStore } from "@/store/brief-store";

export default function BriefPage() {
  const editedBrief = useBriefStore((state) => state.editedBrief);
  const analysisResult = useBriefStore((state) => state.analysisResult);
  const checklistProgress = useBriefStore((state) => state.checklistProgress);
  const clientMessageDraft = useBriefStore((state) => state.clientMessageDraft);
  const isClientMessageEdited = useBriefStore(
    (state) => state.isClientMessageEdited
  );
  const hasManualEdits = useBriefStore((state) => state.hasManualEdits);
  const requirementCodeMap = useBriefStore((state) => state.requirementCodeMap);
  const nextRequirementNumber = useBriefStore(
    (state) => state.nextRequirementNumber
  );
  const requirementChangeHistory = useBriefStore(
    (state) => state.requirementChangeHistory
  );
  const updateBriefSection = useBriefStore((state) => state.updateBriefSection);
  const updateBriefListItem = useBriefStore((state) => state.updateBriefListItem);
  const removeBriefListItem = useBriefStore((state) => state.removeBriefListItem);
  const addUserProposedAddition = useBriefStore(
    (state) => state.addUserProposedAddition
  );
  const removeUserProposedAddition = useBriefStore(
    (state) => state.removeUserProposedAddition
  );
  const toggleDeliverable = useBriefStore((state) => state.toggleDeliverable);
  const resetBriefToGenerated = useBriefStore(
    (state) => state.resetBriefToGenerated
  );
  const selectEvidenceQuote = useBriefStore(
    (state) => state.selectEvidenceQuote
  );

  const briefText = editedBrief ? formatProjectBriefText(editedBrief) : "";
  const resolvedClientMessage =
    analysisResult && editedBrief
      ? isClientMessageEdited
        ? clientMessageDraft
        : clientMessageDraft || analysisResult.clientMessage
      : "";
  const allOutputsText =
    analysisResult && editedBrief
      ? formatAllOutputsText(
          analysisResult,
          editedBrief,
          checklistProgress,
          resolvedClientMessage
        )
      : "";

  const pendingEditedCount = editedBrief
    ? editedBrief.confirmedRequirements.filter(
        (item) => item.isEdited || item.sourceType === "user_edited"
      ).length
    : 0;

  const traceability = useMemo(() => {
    if (!analysisResult || !editedBrief) return null;
    return buildTraceabilityMatrix(analysisResult, {
      editedBrief,
      checklistProgress,
      requirementCodeMap,
      nextRequirementNumber,
      changeHistory: requirementChangeHistory,
    });
  }, [
    analysisResult,
    editedBrief,
    checklistProgress,
    requirementCodeMap,
    nextRequirementNumber,
    requirementChangeHistory,
  ]);

  return (
    <WorkspacePageFrame className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Project brief and deliverables
          </h1>
          <p className="text-sm text-muted-foreground">
            Refine the draft project brief, maintain scope boundaries, and track
            confirmed deliverables.
          </p>
        </div>

        {editedBrief && analysisResult && (
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="min-h-10 gap-1.5">
              <a href="#traceability-matrix">
                <GitBranch className="size-4" aria-hidden="true" />
                <span>Traceability Matrix</span>
              </a>
            </Button>
            <CopyButton
              text={briefText}
              label="Copy Project Brief"
              copiedLabel="Brief copied"
              variant="default"
            />
            <CopyButton
              text={allOutputsText}
              label="Copy All Outputs"
              copiedLabel="All outputs copied"
            />
            <Button
              type="button"
              variant="outline"
              disabled={!hasManualEdits}
              onClick={resetBriefToGenerated}
              className="min-h-10 gap-1.5"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Reset draft
            </Button>
          </div>
        )}
      </div>

      {!editedBrief || !analysisResult ? (
        <MissingAnalysisState
          pageTitle="No draft project brief available yet"
          description="Analyze a client request on the Intake page to generate a structured project brief and deliverables checklist, or load the development preview fixture to inspect the editor."
        />
      ) : (
        <div className="space-y-6">
          <PreviewFixtureBanner />
          <HumanReviewBanner />

          <BriefEditor
            brief={editedBrief}
            requirements={analysisResult.requirements}
            onUpdateSection={updateBriefSection}
            onUpdateListItem={updateBriefListItem}
            onRemoveListItem={removeBriefListItem}
          />

          <ScopeLockPanel
            scopeOfWork={editedBrief.scopeOfWork}
            onAddProposedAddition={addUserProposedAddition}
            onRemoveProposedAddition={removeUserProposedAddition}
          />

          <DeliverablesChecklist
            deliverables={analysisResult.deliverables}
            checklistProgress={checklistProgress}
            pendingEditedCount={pendingEditedCount}
            requirementCodeMap={requirementCodeMap}
            onToggleDeliverable={toggleDeliverable}
          />

          {traceability && (
            <TraceabilityWorkspace
              traceability={traceability}
              onInspectEvidence={selectEvidenceQuote}
            />
          )}

          <div className="flex justify-end">
            <Button asChild variant="outline" size="lg" className="min-h-11">
              <Link href="/questions">
                <span>Proceed to Clarification Questions</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      )}
    </WorkspacePageFrame>
  );
}
