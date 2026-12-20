"use client";

import Link from "next/link";
import { ArrowLeft, FileWarning, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createDevPreviewFixture } from "@/lib/fixtures/dev-preview";
import { useBriefStore } from "@/store/brief-store";

interface MissingAnalysisStateProps {
  pageTitle: string;
  description: string;
}

export function MissingAnalysisState({
  pageTitle,
  description,
}: MissingAnalysisStateProps) {
  const loadPreviewFixture = useBriefStore((state) => state.loadPreviewFixture);

  return (
    <Card className="mx-auto w-full max-w-2xl border border-border bg-card">
      <CardHeader>
        <div className="flex items-center gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-status-unclear-border bg-status-unclear-bg text-status-unclear">
            <FileWarning className="size-5" aria-hidden="true" />
          </span>
          <div>
            <CardTitle as="h2" className="font-heading text-xl text-foreground">
              {pageTitle}
            </CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              No active client brief analysis in session memory
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </CardContent>
      <CardFooter className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-transparent pt-4">
        <Button asChild size="lg" className="min-h-11 px-4">
          <Link href="/">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Return to client request intake
          </Link>
        </Button>

        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={() => loadPreviewFixture(createDevPreviewFixture())}
          className="min-h-11 px-4"
        >
          <FlaskConical className="size-4" aria-hidden="true" />
          Load sample UI fixture
        </Button>
      </CardFooter>
    </Card>
  );
}
