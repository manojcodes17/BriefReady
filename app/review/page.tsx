"use client";

import { HumanReviewBanner } from "@/components/shared/HumanReviewBanner";
import { MissingAnalysisState } from "@/components/shared/MissingAnalysisState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useBriefStore } from "@/store/brief-store";

export default function ReviewPage() {
  const analysisResult = useBriefStore((state) => state.analysisResult);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6">
      <div className="space-y-2">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Evidence review workspace
        </h1>
        <p className="text-sm text-muted-foreground">
          Inspect original client quotations alongside verified requirement
          classifications.
        </p>
      </div>

      {!analysisResult ? (
        <MissingAnalysisState
          pageTitle="Evidence review requires an analyzed request"
          description="Submit a client project request on the Intake page first. BriefReady stores the active analysis in temporary browser memory and never displays fabricated requirements when no analysis exists."
        />
      ) : (
        <div className="space-y-6">
          <HumanReviewBanner />
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="border border-border bg-card">
              <CardHeader>
                <CardTitle className="font-heading text-lg">
                  Original client request
                </CardTitle>
                <CardDescription>
                  Preserved verbatim for evidence verification
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                  {analysisResult.request.rawText}
                </p>
              </CardContent>
            </Card>

            <Card className="border border-border bg-card">
              <CardHeader>
                <CardTitle className="font-heading text-lg">
                  Verified requirements ({analysisResult.requirements.length})
                </CardTitle>
                <CardDescription>
                  {analysisResult.readiness.summaryLabel}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {analysisResult.requirements.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-lg border border-border bg-background/50 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-foreground">
                        {req.title}
                      </span>
                      <StatusBadge status={req.status} />
                    </div>
                    <p className="mt-1.5 text-sm text-muted-foreground">
                      {req.description}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
