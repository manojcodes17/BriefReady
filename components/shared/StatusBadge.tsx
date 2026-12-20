import { AlertTriangle, CheckCircle2, CircleSlash } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { RequirementStatus } from "@/types/brief";

const STATUS_CONFIG: Record<
  RequirementStatus,
  {
    label: string;
    icon: typeof CheckCircle2;
    classes: string;
  }
> = {
  confirmed: {
    label: "Confirmed",
    icon: CheckCircle2,
    classes:
      "border-status-confirmed-border bg-status-confirmed-bg text-status-confirmed",
  },
  unclear: {
    label: "Unclear",
    icon: AlertTriangle,
    classes:
      "border-status-unclear-border bg-status-unclear-bg text-status-unclear",
  },
  missing: {
    label: "Missing",
    icon: CircleSlash,
    classes:
      "border-status-missing-border bg-status-missing-bg text-status-missing",
  },
};

export function StatusBadge({
  status,
  className,
}: {
  status: RequirementStatus;
  className?: string;
}) {
  const config = STATUS_CONFIG[status];
  const Icon = config.icon;

  return (
    <Badge
      variant="outline"
      className={cn(
        "h-6 gap-1.5 rounded-full px-2.5 text-xs font-medium",
        config.classes,
        className
      )}
    >
      <Icon className="size-3.5" aria-hidden="true" />
      <span>{config.label}</span>
    </Badge>
  );
}
