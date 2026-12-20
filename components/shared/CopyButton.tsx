"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface CopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  variant?: "default" | "outline" | "secondary" | "ghost";
  size?: "default" | "sm" | "lg";
  className?: string;
  disabled?: boolean;
}

export function CopyButton({
  text,
  label = "Copy",
  copiedLabel = "Copied",
  variant = "outline",
  size = "default",
  className,
  disabled = false,
}: CopyButtonProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    if (disabled) return;
    if (timerRef.current) clearTimeout(timerRef.current);

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }

    timerRef.current = setTimeout(() => {
      setStatus("idle");
    }, 2400);
  }

  return (
    <div className="inline-flex items-center gap-2">
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={handleCopy}
        disabled={disabled}
        className={cn("min-h-10 gap-2", className)}
      >
        {status === "copied" ? (
          <Check
            className={cn(
              "size-4",
              variant === "default"
                ? "text-primary-foreground"
                : "text-status-confirmed"
            )}
            aria-hidden="true"
          />
        ) : status === "failed" ? (
          <AlertCircle className="size-4 text-status-missing" aria-hidden="true" />
        ) : (
          <Copy className="size-4" aria-hidden="true" />
        )}
        <span>
          {status === "copied"
            ? copiedLabel
            : status === "failed"
              ? "Copy failed"
              : label}
        </span>
      </Button>
      <span className="visually-hidden" role="status" aria-live="polite">
        {status === "copied"
          ? `${label} copied to clipboard.`
          : status === "failed"
            ? "Unable to access clipboard. Please select and copy text manually."
            : ""}
      </span>
    </div>
  );
}
