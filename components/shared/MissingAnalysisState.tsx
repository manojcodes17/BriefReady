import Link from "next/link";
import { ArrowLeft, FileWarning } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface MissingAnalysisStateProps {
  pageTitle: string;
  description: string;
}

export function MissingAnalysisState({
  pageTitle,
  description,
}: MissingAnalysisStateProps) {
  return (
    <Card className="mx-auto w-full max-w-2xl border border-border bg-card">
      <CardHeader>
        <div className="flex items-center gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg border border-status-unclear-border bg-status-unclear-bg text-status-unclear">
            <FileWarning className="size-5" aria-hidden="true" />
          </span>
          <div>
            <CardTitle className="font-heading text-xl text-foreground">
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
      <CardFooter className="border-t border-border bg-transparent pt-4">
        <Button asChild size="lg" className="min-h-11 px-4">
          <Link href="/">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Return to client request intake
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
