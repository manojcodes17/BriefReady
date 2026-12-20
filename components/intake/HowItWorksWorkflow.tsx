"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { RevealBlock } from "@/components/animations/MotionPrimitives";
import { cn } from "@/lib/utils";

export interface WorkflowStepItem {
  readonly step: string;
  readonly title: string;
  readonly description: string;
}

function WorkflowConnector({ index }: { index: 0 | 1 }) {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gradHId = `wf-grad-h-${index}-${rawId}`;
  const gradVId = `wf-grad-v-${index}-${rawId}`;

  return (
    <div
      aria-hidden="true"
      className="flex items-center justify-center select-none"
    >
      {/* Desktop & tablet horizontal directional arrow with gliding orange particle */}
      <div className="hidden w-full items-center justify-center md:flex">
        <svg
          viewBox="0 0 64 24"
          className="h-6 w-full overflow-visible"
          fill="none"
          role="presentation"
        >
          <defs>
            <linearGradient id={gradHId} x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FF6B35" stopOpacity="0" />
              <stop offset="65%" stopColor="#FF6B35" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#FFB088" stopOpacity="0.95" />
            </linearGradient>
          </defs>

          {/* Static structural rail & arrowhead (always clear when motion is paused/reduced) */}
          <line
            x1="3"
            y1="12"
            x2="55"
            y2="12"
            stroke="rgba(255, 107, 53, 0.28)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />

          {/* Subtle directional dash current (prefers-reduced-motion: no-preference) */}
          <line
            x1="3"
            y1="12"
            x2="53"
            y2="12"
            stroke="#FF6B35"
            strokeOpacity="0.48"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeDasharray="4 6"
            className="workflow-connector-dash"
          />

          {/* Gliding orange light particle + soft vector bloom (desktop/tablet only) */}
          <g
            className={
              index === 0
                ? "workflow-particle workflow-particle-1"
                : "workflow-particle workflow-particle-2"
            }
          >
            <rect
              x="0"
              y="10.5"
              width="16"
              height="3"
              rx="1.5"
              fill={`url(#${gradHId})`}
            />
            <circle cx="15" cy="12" r="5.5" fill="#FF6B35" fillOpacity="0.34" />
            <circle cx="15" cy="12" r="2.5" fill="#FFC4A8" />
          </g>

          {/* Directional arrowhead synchronized with flow */}
          <path
            d="M49.5 7.5L56.5 12L49.5 16.5"
            stroke="#FF6B35"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={
              index === 0
                ? "workflow-connector-head workflow-connector-head-1"
                : "workflow-connector-head workflow-connector-head-2"
            }
          />
        </svg>
      </div>

      {/* Mobile vertical directional arrow (simplified motion for smaller screens) */}
      <div className="flex h-9 w-full items-center justify-center md:hidden">
        <svg
          viewBox="0 0 24 36"
          className="h-9 w-6"
          fill="none"
          role="presentation"
        >
          <defs>
            <linearGradient id={gradVId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FF6B35" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#FF6B35" stopOpacity="0.88" />
            </linearGradient>
          </defs>
          <line
            x1="12"
            y1="3"
            x2="12"
            y2="29"
            stroke={`url(#${gradVId})`}
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <path
            d="M7.5 23.5L12 30L16.5 23.5"
            stroke="#FF6B35"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="workflow-mobile-arrow"
          />
        </svg>
      </div>
    </div>
  );
}

export function HowItWorksWorkflow({
  steps,
}: {
  steps: readonly WorkflowStepItem[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const nextPaused = !entry.isIntersecting;
        setIsPaused((prev) => (prev === nextPaused ? prev : nextPaused));
      },
      { threshold: 0.05 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      data-workflow-paused={isPaused ? "true" : "false"}
      className="workflow-diagram relative grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_2.75rem_minmax(0,1fr)_2.75rem_minmax(0,1fr)] md:items-stretch lg:grid-cols-[minmax(0,1fr)_4rem_minmax(0,1fr)_4rem_minmax(0,1fr)]"
    >
      {steps.map((item, idx) => {
        const nodeStageClass =
          idx === 0
            ? "workflow-node-1"
            : idx === 1
              ? "workflow-node-2"
              : "workflow-node-3";

        return (
          <Fragment key={item.step}>
            <RevealBlock delay={idx * 0.06} className="h-full">
              <article
                className={cn(
                  "workflow-node relative flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-6 transition-[border-color] duration-150 hover:border-primary/40",
                  nodeStageClass
                )}
              >
                {/* Decorative sequential node rim/glow overlay kept behind text */}
                <span
                  aria-hidden="true"
                  className="workflow-node-aura pointer-events-none absolute inset-0 rounded-xl"
                />

                <div className="relative z-10 flex items-center justify-between">
                  <span className="relative inline-flex size-8 items-center justify-center rounded-md border border-primary/45 bg-primary/10 font-heading text-sm font-semibold text-primary">
                    <span
                      aria-hidden="true"
                      className="workflow-badge-aura pointer-events-none absolute inset-0 rounded-md"
                    />
                    <span className="relative z-10">{item.step}</span>
                  </span>

                  <CheckCircle2
                    className="workflow-node-check size-4 text-muted-foreground/70"
                    aria-hidden="true"
                  />
                </div>

                <h3 className="relative z-10 font-heading text-lg font-semibold text-foreground">
                  {item.title}
                </h3>
                <p className="relative z-10 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </article>
            </RevealBlock>

            {idx < steps.length - 1 && (
              <WorkflowConnector index={idx === 0 ? 0 : 1} />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
