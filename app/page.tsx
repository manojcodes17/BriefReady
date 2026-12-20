import { IntakeShell } from "@/components/intake/IntakeShell";

export default function HomePage() {
  return (
    <div className="bg-brief-grid">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-12 sm:px-6 sm:py-16">
        <section aria-labelledby="hero-heading" className="space-y-4">
          <h1
            id="hero-heading"
            className="font-heading text-3xl font-bold tracking-tight text-foreground sm:text-5xl"
          >
            From vague requests to clear project briefs.
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">
            Transform unclear client requirements into structured,
            evidence-backed project briefs before development begins.
          </p>
        </section>

        <section aria-label="Client request submission">
          <IntakeShell />
        </section>
      </div>
    </div>
  );
}
