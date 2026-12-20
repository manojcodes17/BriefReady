"use client";

import { WorkspacePageFrame } from "@/components/animations/MotionPrimitives";
import { QuestionsWorkspace } from "@/components/questions/QuestionsWorkspace";
import { HumanReviewBanner } from "@/components/shared/HumanReviewBanner";
import { MissingAnalysisState } from "@/components/shared/MissingAnalysisState";
import { PreviewFixtureBanner } from "@/components/shared/PreviewFixtureBanner";
import { useBriefStore } from "@/store/brief-store";

export default function QuestionsPage() {
  const analysisResult = useBriefStore((state) => state.analysisResult);
  const editedBrief = useBriefStore((state) => state.editedBrief);
  const checklistProgress = useBriefStore((state) => state.checklistProgress);

  return (
    <WorkspacePageFrame className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 sm:py-10">
      <div className="space-y-1.5">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Client clarification questions
        </h1>
        <p className="text-sm text-muted-foreground">
          Prioritized questions and a client-ready follow-up message to resolve
          scope, cost, timeline, and hosting gaps.
        </p>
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
          />
        </div>
      )}
    </WorkspacePageFrame>
  );
}
