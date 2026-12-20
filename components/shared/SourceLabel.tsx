import { Bot, PencilLine, PlusCircle, Quote } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SourceType } from "@/types/brief";

const SOURCE_LABELS: Record<
  SourceType,
  {
    label: string;
    icon: typeof Quote;
    toneClass: string;
  }
> = {
  client_stated: {
    label: "Client stated",
    icon: Quote,
    toneClass: "border-border bg-secondary/70 text-foreground",
  },
  user_edited: {
    label: "User edited",
    icon: PencilLine,
    toneClass: "border-primary/40 bg-primary/10 text-primary",
  },
  user_added: {
    label: "User added",
    icon: PlusCircle,
    toneClass: "border-status-unclear-border bg-status-unclear-bg text-status-unclear",
  },
  ai_suggested: {
    label: "AI suggested",
    icon: Bot,
    toneClass: "border-border bg-muted text-muted-foreground",
  },
};

export function SourceLabel({
  sourceType,
  className,
}: {
  sourceType: SourceType;
  className?: string;
}) {
  const config = SOURCE_LABELS[sourceType];
  const Icon = config.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium",
        config.toneClass,
        className
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      <span>{config.label}</span>
    </span>
  );
}
