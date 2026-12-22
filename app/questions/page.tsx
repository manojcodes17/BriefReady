"use client";

import Link from "next/link";
import { GitBranch } from "lucide-react";
import { WorkspacePageFrame } from "@/components/animations/MotionPrimitives";
import { QuestionsWorkspace } from "@/components/questions/QuestionsWorkspace";
import { HumanReviewBanner } from "@/components/shared/HumanReviewBanner";
import { MissingAnalysisState } from "@/components/shared/MissingAnalysisState";
import { PreviewFixtureBanner } from "@/components/shared/PreviewFixtureBanner";
import { Button } from "@/components/ui/button";
import { useBriefStore } from "@/store/brief-store";

export default function QuestionsPage() {
  const analysisResult = useBriefStore((state) => state.analysisResult);
  const editedBrief = useBriefStore((state) => state.editedBrief);
  const checklistProgress = useBriefStore((state) => state.checklistProgress);
  const requirementCodeMap = useBriefStore((state) => state.requirementCodeMap);
  const clientMessageDraft = useBriefStore((state) => state.clientMessageDraft);
  const includedQuestionIds = useBriefStore(
    (state) => state.includedQuestionIds
  );
  const isClientMessageEdited = useBriefStore(
    (state) => state.isClientMessageEdited
  );
  const updateClientMessage = useBriefStore(
    (state) => state.updateClientMessage
  );
  const toggleQuestionInMessage = useBriefStore(
    (state) => state.toggleQuestionInMessage
  );
  const rebuildClientMessageFromSelected = useBriefStore(
    (state) => state.rebuildClientMessageFromSelected
  );
  const resetClientMessage = useBriefStore(
    (state) => state.resetClientMessage
  );

  return (
    <WorkspacePageFrame className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Client clarification questions
          </h1>
          <p className="text-sm text-muted-foreground">
            Prioritized questions and a client-ready follow-up message to resolve
            scope, cost, timeline, security, and hosting gaps.
          </p>
        </div>

        {analysisResult && editedBrief && (
          <Button asChild variant="outline" size="default" className="min-h-10 gap-1.5">
            <Link href="/brief#traceability-matrix">
              <GitBranch className="size-4" aria-hidden="true" />
              <span>Traceability Matrix</span>
            </Link>
          </Button>
        )}
      </div>

      {!analysisResult || !editedBrief ? (
        <MissingAnalysisState
          pageTitle="No clarification questions generated yet"
          description="Submit a client project request on the Intake page to identify ambiguities and missing decisions, or load the development preview fixture below."
        />
      ) : (
        <div className="space-y-6">
          <PreviewFixtureBanner />
          <HumanReviewBanner />
          <QuestionsWorkspace
            analysis={analysisResult}
            editedBrief={editedBrief}
            checklistProgress={checklistProgress}
            requirementCodeMap={requirementCodeMap}
            clientMessageDraft={
              isClientMessageEdited
                ? clientMessageDraft
                : clientMessageDraft || analysisResult.clientMessage
            }
            includedQuestionIds={includedQuestionIds}
            isClientMessageEdited={isClientMessageEdited}
            onUpdateMessage={updateClientMessage}
            onToggleQuestionInMessage={toggleQuestionInMessage}
            onRebuildMessageFromSelected={rebuildClientMessageFromSelected}
            onResetMessage={resetClientMessage}
          />
        </div>
      )}
    </WorkspacePageFrame>
  );
}
