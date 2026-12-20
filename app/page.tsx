import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileEdit,
  FileSearch,
  Gauge,
  HelpCircle,
  MessageSquareMore,
  ShieldCheck,
} from "lucide-react";
import {
  AnimatedHeadline,
  RevealBlock,
} from "@/components/animations/MotionPrimitives";
import { IntakeShell } from "@/components/intake/IntakeShell";

const HOW_IT_WORKS_STEPS = [
  {
    step: "1",
    title: "Paste your client's request",
    description:
      "Drop in raw emails, chat threads, or call notes with no account setup or manual formatting required.",
  },
  {
    step: "2",
    title: "Review confirmed, unclear and missing requirements",
    description:
      "Inspect exact supporting quotations side by side, spot subjective terms, and flag missing responsibilities.",
  },
  {
    step: "3",
    title: "Generate and refine your project brief",
    description:
      "Edit the structured brief, track deliverables strictly from verified scope, and copy prioritized client questions.",
  },
] as const;

const FEATURE_ITEMS = [
  {
    title: "AI-powered requirement extraction",
    description:
      "Extracts objectives, functional scope, deadlines, budgets, responsibilities, and hosting constraints.",
    icon: FileSearch,
  },
  {
    title: "Evidence-backed classification",
    description:
      "Anchors every confirmed and unclear item to verified verbatim client quotations and offsets.",
    icon: ShieldCheck,
  },
  {
    title: "Ambiguity detection",
    description:
      "Flags subjective phrases like modern, fast, or ASAP with clear reasons they require sign-off.",
    icon: AlertTriangle,
  },
  {
    title: "Missing requirement identification",
    description:
      "Surfaces unanswered hosting, content, acceptance, and revision decisions without inventing scope.",
    icon: HelpCircle,
  },
  {
    title: "Brief readiness tracking",
    description:
      "Calculates settled decisions across nine transparent categories without arbitrary confidence scores.",
    icon: Gauge,
  },
  {
    title: "Editable project briefs",
    description:
      "Refines structured briefs with clear source attribution distinguishing client evidence from user edits.",
    icon: FileEdit,
  },
  {
    title: "Prioritized clarification questions",
    description:
      "Ranks client questions by impact on blocking work, cost, and timeline with one-click message copy.",
    icon: MessageSquareMore,
  },
  {
    title: "Deliverables checklist",
    description:
      "Derives interactive task deliverables strictly from confirmed client requirements.",
    icon: ClipboardCheck,
  },
] as const;

export default function HomePage() {
  return (
    <div className="relative overflow-x-clip">
      <section
        aria-labelledby="hero-heading"
        className="relative border-b border-border bg-brief-grid"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(255,107,53,0.12),transparent_70%)]"
        />
        <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-8 px-4 py-12 sm:px-6 sm:py-16">
          <div className="space-y-4">
            <AnimatedHeadline
              id="hero-heading"
              text="From vague requests to clear project briefs."
              className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl lg:leading-[1.05]"
            />
            <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
              Transform unclear client requirements into structured,
              evidence-backed project briefs before development begins.
            </p>
          </div>

          <IntakeShell />
        </div>
      </section>

      <section
        id="how-it-works"
        aria-labelledby="how-it-works-heading"
        className="scroll-mt-20 border-b border-border bg-background"
      >
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <RevealBlock className="mb-10 max-w-2xl space-y-2">
            <h2
              id="how-it-works-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              How It Works
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground">
              Three deterministic checkpoints keep client expectations aligned
              before engineering work starts.
            </p>
          </RevealBlock>

          <div className="relative grid gap-6 md:grid-cols-3">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-9 right-12 left-12 hidden h-px bg-border md:block"
            />
            {HOW_IT_WORKS_STEPS.map((item, idx) => (
              <RevealBlock key={item.step} delay={idx * 0.06}>
                <article className="relative flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-6 transition-[border-color] duration-150 hover:border-input">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex size-8 items-center justify-center rounded-md border border-primary/40 bg-primary/10 font-heading text-sm font-semibold text-primary">
                      {item.step}
                    </span>
                    <CheckCircle2
                      className="size-4 text-muted-foreground/60"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="font-heading text-lg font-semibold text-foreground">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {item.description}
                  </p>
                </article>
              </RevealBlock>
            ))}
          </div>
        </div>
      </section>

      <section
        id="features"
        aria-labelledby="features-heading"
        className="scroll-mt-20 bg-background"
      >
        <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
          <RevealBlock className="mb-10 max-w-2xl space-y-2">
            <h2
              id="features-heading"
              className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              Built to prevent scope creep
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground">
              AI proposes structure while deterministic validation and human
              review protect every commitment.
            </p>
          </RevealBlock>

          <div className="grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">
            {FEATURE_ITEMS.map((feature, idx) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="h-full bg-card p-6 transition-[background-color] duration-150 hover:bg-card/85"
                >
                  <RevealBlock
                    delay={Math.min(idx * 0.03, 0.2)}
                    className="space-y-3"
                  >
                    <span className="inline-flex size-9 items-center justify-center rounded-md border border-border bg-background text-primary">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <h3 className="font-heading text-base font-semibold text-foreground">
                      {feature.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {feature.description}
                    </p>
                  </RevealBlock>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
