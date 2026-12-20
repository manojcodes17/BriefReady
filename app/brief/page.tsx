"use client";

import { HumanReviewBanner } from "@/components/shared/HumanReviewBanner";
import { MissingAnalysisState } from "@/components/shared/MissingAnalysisState";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useBriefStore } from "@/store/brief-store";

export default function BriefPage() {
  const editedBrief = useBriefStore((state) => state.editedBrief);
  const analysisResult = useBriefStore((state) => state.analysisResult);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10 sm:px-6">
      <div className="space-y-2">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Project brief and deliverables
        </h1>
        <p className="text-sm text-muted-foreground">
          Review, edit, and copy the structured draft brief derived from
          verified client evidence.
        </p>
      </div>

      {!editedBrief || !analysisResult ? (
        <MissingAnalysisState
          pageTitle="No draft project brief available yet"
          description="Analyze a client request on the Intake page to generate a structured project brief and deliverables checklist. Unverified or missing decisions remain marked for confirmation."
        />
      ) : (
        <div className="space-y-6">
          <HumanReviewBanner />
          <Card className="border border-border bg-card">
            <CardHeader>
              <CardTitle className="font-heading text-lg">
                Project overview ({editedBrief.projectType})
              </CardTitle>
              <CardDescription>
                Source: {editedBrief.overview.sourceType}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-foreground">
                {editedBrief.overview.value}
              </p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
