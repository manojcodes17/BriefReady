"use client";

import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface AnimatedHeadlineProps {
  text: string;
  id?: string;
  className?: string;
}

/**
 * Staggered word entrance for hero headings.
 * Renders identical server/client DOM and honors prefers-reduced-motion purely via CSS.
 */
export function AnimatedHeadline({
  text,
  id,
  className,
}: AnimatedHeadlineProps) {
  const words = text.split(" ");

  return (
    <h1 id={id} className={className}>
      {words.map((word, index) => (
        <span
          key={`${word}-${index}`}
          style={
            {
              "--word-delay": `${Math.min(index * 45, 350)}ms`,
            } as CSSProperties
          }
          className="headline-word-enter mr-[0.26em] inline-block last:mr-0"
        >
          {word}
        </span>
      ))}
    </h1>
  );
}

/**
 * Lightweight section reveal anchored cleanly in CSS so server and client HTML stay identical.
 */
export function RevealBlock({
  children,
  className,
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <div
      style={
        delay > 0
          ? ({ "--reveal-delay": `${Math.round(delay * 1000)}ms` } as CSSProperties)
          : undefined
      }
      className={cn("reveal-block-enter", className)}
    >
      {children}
    </div>
  );
}

/**
 * Lightweight page entrance for workspace routes with zero hydration branching.
 */
export function WorkspacePageFrame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("workspace-frame-enter", className)}>{children}</div>
  );
}
