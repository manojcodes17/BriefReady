"use client";

import { MissingAnalysisState } from "@/components/shared/MissingAnalysisState";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useBriefStore } from "@/store/brief-store";

export default function QuestionsPage() {
  const analysisResult = useBriefStore((state) => state.analysisResult);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-10 sm:px-6">
      <div className="space-y-2">
        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Client clarification questions
        </h1>
        <p className="text-sm text-muted-foreground">
          Prioritized questions and client-ready follow-up messages for
          unsettled decisions.
        </p>
      </div>

      {!analysisResult ? (
        <MissingAnalysisState
          pageTitle="No clarification questions generated yet"
          description="Submit a client project request on the Intake page to identify ambiguities, missing responsibilities, and prioritized clarification questions."
        />
      ) : (
        <Card className="border border-border bg-card">
          <CardHeader>
            <CardTitle className="font-heading text-lg">
              Questions ({analysisResult.questions.length})
            </CardTitle>
            <CardDescription>
              Prioritized by impact on scope, cost, timeline, and security
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {analysisResult.questions.map((question) => (
              <div
                key={question.id}
                className="rounded-lg border border-border bg-background/50 p-3.5"
              >
                <p className="text-sm font-medium text-foreground">
                  {question.question}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {question.rationale}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
