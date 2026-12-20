import { ShieldAlert } from "lucide-react";
import { HUMAN_REVIEW_NOTICE } from "@/lib/security/config";

export function HumanReviewBanner() {
  return (
    <div
      role="note"
      aria-label="Human review required"
      className="flex items-center gap-3 rounded-lg border border-status-unclear-border bg-status-unclear-bg px-4 py-3 text-sm text-foreground"
    >
      <ShieldAlert
        className="size-4 shrink-0 text-status-unclear"
        aria-hidden="true"
      />
      <p className="font-medium">
        <span className="text-status-unclear">{HUMAN_REVIEW_NOTICE}</span>
        <span className="ml-2 font-normal text-muted-foreground">
          Verify supporting client evidence before sharing or treating any item
          as agreed scope.
        </span>
      </p>
    </div>
  );
}
