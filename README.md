# BriefReady

**Transform vague, unstructured client requests into structured, evidence-backed, and editable project briefs before development begins.**

> Core Engineering Principle: **AI proposes. Code verifies. Humans approve.**

Built for Round 2 of **CodeWarriors India 2026 National Hackathon** by **Manoj S K** (Team **HexaNexus**).

---

## Problem Statement

Freelancers and software developers regularly receive unstructured, ambiguous client messages that omit critical decisions about features, deadlines, budgets, content ownership, hosting, and acceptance criteria. Starting engineering work on unclarified assumptions leads to scope creep, rework, missed deadlines, and disputes.

## Proposed Solution

BriefReady separates verified client evidence from ambiguity and unanswered decisions:

1. **Client Request Intake** — Paste raw client messages with strict input validation and zero forced login.
2. **Evidence-Backed Classification** — Separates **Confirmed**, **Unclear**, and **Missing** requirements while anchoring client-stated claims to exact supporting quotations and character offsets.
3. **Deterministic Verification** — AI extraction candidates must pass Zod validation, exact/normalized quotation matching, and conservative negation/conditional checks.
4. **Brief Readiness & Scope Lock** — Tracks 9 deterministic decision categories (e.g., `"6 of 9 decisions settled"`) and separates confirmed scope from user-proposed additions.
5. **Editable Brief, Deliverables & Clarification Questions** — Lets developers refine drafts (with explicit source attribution), track deliverables generated strictly from confirmed requirements, and copy prioritized clarification questions.

## Technology Stack

- **Framework:** Next.js `16.5.3` (App Router, Turbopack, Cache Components), React `19.3.1`, TypeScript `^5` (strict mode + `noUncheckedIndexedAccess`)
- **Styling & UI:** Tailwind CSS `4.3.3`, shadcn/ui (`radix-nova`, Radix UI `1.9.1`), Lucide React `1.94.0`, Framer Motion `15.0.3`
- **Fonts:** Self-hosted variable `Space Grotesk` (headings) & `Inter` (body / tabular numbers) via `next/font/local` (`app/fonts/*.woff2`) with system fallbacks
- **Validation & State:** Zod `4.6.7`, Zustand `5.1.0` (temporary in-memory state only)
- **AI SDK:** Official Google Gemini SDK (`@google/genai` `3.12.0`, server-side structured extraction defaulting to `gemini-3.5-flash-lite`, configurable via `GEMINI_MODEL`)
- **Testing:** Vitest `5.1.2`, Testing Library (`@testing-library/react` `16.3.3`), Playwright `1.66.1`, ESLint `^9.39.5`
- **Deployment Target:** Vercel (no database, no authentication)

## Architecture Overview

```
BriefReady/
├── app/
│   ├── page.tsx                 # Intake shell
│   ├── review/page.tsx          # Evidence review shell
│   ├── brief/page.tsx           # Project brief, deliverables & traceability matrix
│   ├── questions/page.tsx       # Clarification questions shell
│   └── api/analyze/route.ts     # POST /api/analyze (Zod-validated + live Gemini extraction)
├── components/                  # Modular UI, layout, shared, intake, traceability & domain shells
├── lib/                         # Validation, security config, readiness, traceability & Phases 3-13 modules
├── store/brief-store.ts         # Temporary in-memory Zustand store (with REQ-### & session history)
├── types/                       # Core brief & Phase 13 traceability TypeScript contracts
├── tests/                       # Vitest unit tests, 10 mandatory scenario fixtures, Playwright E2E
├── docs/                        # Architecture, development plan, and testing docs
└── DESIGN.md                    # Design system tokens and guidelines
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for full pipeline, schema invariants, and security details.

## Installation Instructions

1. Clone the repository and enter the project directory.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local` when configuring optional server-side AI settings:
   ```bash
   cp .env.example .env.local
   ```

## Environment Variable Setup

All variables in `.env.example` are server-side only (never `NEXT_PUBLIC_*`):

| Variable | Purpose | Default |
|---|---|---|
| `GEMINI_API_KEY` | Server-side Google Gemini API credential (`@google/genai`) | None |
| `GEMINI_MODEL` | Configurable Gemini model ID | `gemini-3.5-flash-lite` |
| `BRIEFREADY_MAX_INPUT_CHARS` | Maximum allowed client request length | `8000` |
| `BRIEFREADY_AI_TIMEOUT_MS` | Server-side Gemini call timeout (ms) | `25000` |
| `BRIEFREADY_AI_MAX_RETRIES` | Bounded retries on transient failures (`0`–`2`) | `1` |

## Development Commands

```bash
npm run dev        # Start local Next.js dev server
npm run build      # Build production bundle
npm run start      # Serve production build
npm run typecheck  # Run strict TypeScript compiler check
npm run lint       # Run ESLint checks
```

## Testing Commands

```bash
npm test           # Run Vitest unit tests
npm run test:watch # Run Vitest in watch mode
npm run test:e2e   # Run Playwright desktop & mobile E2E tests
```

### Reliable Playwright Testing on Windows

On Windows, Next.js Turbopack `next dev` child worker processes can hold stdout open during Playwright `webServer` teardown in sandboxed shells. For reliable, fast execution:

```powershell
npm run build
$env:PLAYWRIGHT_SERVER_MODE = "start"
npm run test:e2e
```

If port `3000` is occupied locally, set `$env:PLAYWRIGHT_PORT = "3002"`. See [docs/TESTING.md](docs/TESTING.md) for full details.

## Deployment Instructions

Deploy to Vercel with zero database or auth setup:

1. Connect the repository to Vercel.
2. Set `GEMINI_API_KEY` and `GEMINI_MODEL` in Vercel Environment Variables (server-side).
3. Build command: `npm run build`.
4. Verify live behavior over HTTPS without authentication.

## Privacy and Security Considerations

- **No permanent client request storage & unsaved-edit warning:** Active state resides strictly in temporary Zustand memory; `localStorage` and `sessionStorage` remain empty (`length === 0`) across the entire workflow. `UnsavedWorkGuard` (`components/shared/UnsavedWorkGuard.tsx`) triggers a browser `beforeunload` confirmation only when unsaved user edits or checklist progress exist.
- **Server-side credentials:** `GEMINI_API_KEY` is read strictly server-side via `getServerAiConfig()`.
- **External AI disclosure:** Users are clearly informed near the intake textarea and footer that live AI analysis (when enabled) sends submitted text server-side to Google Gemini.
- **Untrusted input handling:** Client text is treated strictly as untrusted data and validated against strict Zod schemas with a configurable 8,000-character cap.
- **Rate-limiting note:** Each serverless instance enforces a configurable sliding-window rate limiter (`lib/security/rate-limit.ts`), which protects single instances against burst traffic; however, in-memory limiting does NOT provide reliable distributed protection across stateless Vercel serverless instances. Edge/Upstash Redis rate limiting or Cloudflare/Vercel WAF rules should be configured before high-traffic public deployment.

## Completed Features (Phases 1–13 + P0 Reliability Fix)

- **Phase 1 — Foundation:** Next.js 16 App Router, React 19, strict TypeScript (`noUncheckedIndexedAccess`), Tailwind CSS v4, shadcn/ui (`radix-nova`), ESLint 9.39.5 alignment (zero peer warnings), self-hosted local variable fonts (`Space Grotesk` + `Inter`), strongly typed contracts & Zod v4 schemas, temporary in-memory Zustand store, and test/docs foundation.
- **Phase 2 — Premium UI/UX:** Complete responsive landing page with hero animation, subtle grid backdrop, Try Sample Request preset selector, How It Works, and 8-card Feature Showcase; honest indeterminate AI processing status UI; split-screen Evidence Review dashboard with character-offset highlighting, multi-occurrence jumps, potential conflict warnings, and 9-category Readiness Indicator; Notion-inspired editable Project Brief with source attribution, Scope-Lock separation, and interactive Deliverables Checklist; prioritized Clarification Questions panel (`High`, `Medium`, `Low`) with client-ready message editor and clipboard feedback.
- **Phase 3 — Gemini AI Integration:** Server-side `@google/genai` integration (`lib/ai/`), configurable Flash model (`gemini-3.5-flash-lite`), structured OpenAPI/GenAI JSON schema paired with strict Zod runtime validation (`RawGeminiExtractionSchema`), nonce-delimited prompt-injection resistance, timeout/rate-limit/auth/invalid-response error mapping, bounded retries, synchronous duplicate-submit prevention, conservative non-promotion of unverified items, and privacy/copy refinements.
- **Phase 4 — Context-Aware Extraction, Ambiguity & Deduplication:** Multi-project type recognition across Business websites, E-commerce websites, Portfolios, Mobile applications, Management systems, Web applications, SaaS products, Headless backend APIs, and non-project messages (`lib/classification/project-context.ts`); context-specific missing decision detection filtering out spurious payment-gateway prompts when online payments are explicitly excluded; functional/non-functional extraction; narrow-span combined AI + deterministic subjective expression detection (`lib/ambiguity/vague-terms.ts`) with interactive `AmbiguityWarnings` cards and orthogonal dashed ambiguity markers preserved beneath broader evidence highlights; prototype/phased-milestone vs. potential conflict differentiation (`lib/ambiguity/contradictions.ts`); semantic-aware duplicate requirement merging that leaves distinct co-located features intact (`lib/classification/dedupe.ts`); topic-deduplicated clarification questions; and consistent 9-category readiness tracking.
- **Phase 5 — Deterministic Evidence Verification Engine:** Dedicated verification pipeline under `lib/evidence/` (`quotations.ts`, `semantics.ts`, `verifier.ts`) implementing exact and whitespace-normalized quotation matching mapped 1:1 to unmodified original character offsets, multi-occurrence tracking, fabricated-quote rejection, clause-level negation isolation (`extractLocalClause`), explicit numeric/spelled page-count promotion paired with separate page-name clarification gaps (`pages_screens` readiness stays unresolved until page names settle), conditional/conflict holdbacks, dedicated `Explicit exclusions / Out of scope` scope-lock separation with release-qualifier preservation (`"in the first release"`), evidence-only verified Project Overview synthesis excluding subjective ambiguity terms and internal pipeline counts, verified readiness settlement (`lib/classification/readiness.ts`), confirmed-only deliverable generation (`lib/ai/mapper.ts`), non-High priority caps on optional future enhancements, and sticky-navbar scroll clearance (`scroll-padding-top` / `scroll-mt-24` / mobile source scrolling).
- **Phase 6 — Classification, Ambiguity, Contradiction & Deliverable Granularity:** Strict `hasNamedPageInventory` validation & count-only `Pages or screens` readiness guard ensuring un-named page counts stay `unresolved` even alongside functional widget nouns (`contact form`, `pricing calculator`); deterministic independent capability decomposition (`lib/classification/feature-splitter.ts`) turning bundled multi-feature phrases (such as `"customer login and order tracking"`) into separate confirmed requirements and separate deliverable checklist items while preserving coupled UI pairs; deterministic contradiction fallback checks (`lib/ambiguity/contradictions.ts`) for competing deadlines, competing budgets, and same-feature inclusion/exclusion polarity (category-scoped so budget conflicts never poison deadline readiness); and broadened `"similar to another website"` subjective comparison detection (`lib/ambiguity/vague-terms.ts`).
- **Phase 7 — Deterministic Brief Generator, Interactive Editor & Deliverables Checklist:** Dedicated brief & deliverables generator (`lib/generators/brief-generator.ts`) preserving Phase 6 mapping contracts while enforcing `hasCategoryConflict` and `extractDistinctCurrencyNumbers` so conflicting budgets and conflicting deadlines stay unresolved (`"To be confirmed..."`, `sourceType: "ai_suggested"`) and excluded from confirmed deliverables; enhanced Zustand brief mutations (`updateBriefListItem`, `removeBriefListItem`, `resetBriefToGenerated` in `store/brief-store.ts`) paired with inline list-item editing, optional notes, collapsible linked client quotation inspection (`Evidence`), item removal, and source-attribution safeguards (`user_edited` with revert restoration) in `components/editor/BriefEditor.tsx`; and explicit user-progress vs. client sign-off wording in `formatDeliverablesChecklistText` (`lib/generators/text-export.ts`).
- **Phase 8 — Clarification Workflow & Client Message Builder:** Impact-prioritized clarification pipeline (`lib/classification/questions.ts`) classifying security (`"secure"`), urgency (`"ASAP"`), cost/budget conflicts, timeline conflicts, performance/scalability (`"fast"`, `"scalable"`), and cosmetic style (`"modern"`) into distinct priority/impact tiers capped at the top 7 questions; multi-bucket topic deduplication preventing cross-bucket string collisions and eliminating conflated duplicate `"fast and secure"` or repeated ASAP/calendar-date prompts; consolidated domain/hosting/billing/platform/deployment/maintenance questioning; zero invented questions on settled single-value categories or non-project greetings; in-memory client message state (`clientMessageDraft`, `includedQuestionIds`, `toggleQuestionInMessage`, `rebuildClientMessageFromSelected`, `resetClientMessage` in `store/brief-store.ts`) wired into `formatAllOutputsText`; and priority filter pills, `Expand all` / `Collapse all`, `Related scope items` disclosure badges, and interactive message inclusion controls in `components/questions/QuestionsWorkspace.tsx`.
- **Phase 9 — Readiness Indicator, Scope-Lock Sync & Natural Commercial Questions:** Deterministic distinct-budget and milestone-aware deadline split guards in `lib/classification/readiness.ts`; transparent `ReadinessCard.tsx` display featuring live Settled/Clarification summaries, denominator-adjustment explanations (`not_applicable`), explicit accessible status badges (`Settled`, `Unresolved`, `Not applicable`), and reduced-motion-safe change animations; automatic scope-lock demotion in `store/brief-store.ts` (`syncScopeLockWithConfirmedRequirements`) moving manually edited `confirmedRequirements` out of verified `confirmedScope` (`client_stated`) into `pendingClientApproval` (`user_edited`) until reverted or reset; clear 5-boundary summary pills and scope-lock guardrails in `components/editor/ScopeLockPanel.tsx`; and natural, evidence-quoting budget & deadline clarification prompts (`lib/classification/questions.ts`).
- **Phase 10 — Responsive Polish, Accessibility Audit & Security Hardening:** Explicit pending-approval warning banner and per-row verified-wording vs. edited-wording separation in `BriefEditor.tsx`; dedicated amber retention explanation in `DeliverablesChecklist.tsx` (`app/brief/page.tsx`) clarifying why original verified client-stated items stay in Deliverables while edits await client confirmation; matching separation of user-edited items and deliverables-retention notes in copied outputs (`lib/generators/text-export.ts`); user-friendly verification copy across `lib/ai/mapper.ts`, `lib/evidence/semantics.ts`, `lib/generators/brief-generator.ts`, and `components/requirements/ReadinessCard.tsx`; responsive wrapping and `375px` mobile overflow fixes (`min-w-0`, `break-words`, wrapping action strips) plus keyboard focus rings (`RequirementCard.tsx`) and live status announcements (`OriginalRequestViewer.tsx`); and security hardening via HTTP security headers in `next.config.ts`, UTF-8 request byte limits + `Cache-Control: no-store, max-age=0` on `/api/analyze`, and configurable single-instance sliding-window rate limiting (`lib/security/rate-limit.ts`).
- **Phase 11 — Final Comprehensive QA & Regression Testing:** Added deterministic unit verification covering all 10 mandatory AI evaluation scenarios (`tests/unit/phase11-scenarios-qa.test.ts`), comprehensive accessibility/semantic/privacy/responsive E2E audits across all 6 viewports (`375×812`, `390×844`, `768×1024`, `1024×768`, `1440×900`, `1920×1080`) on empty and populated routes (`tests/e2e/phase11-qa-audit.spec.ts`), `CardTitle` semantic `h2` landmark hierarchy (`h1 -> h2 -> h3` without skipped heading levels), `UnsavedWorkGuard` (`beforeunload` warning on unsaved manual edits/checklist state), and mobile `375px` full-width list-item stacking fixes in `BriefEditor.tsx` and `ScopeLockPanel.tsx`. Verified against `tsc`, ESLint, `92` unit tests, `34` Playwright tests, live Gemini smoke runs, and bundle secret scans.
- **Phase 11.5 — Safe Workflow Animation Polish (`phase-11.5-animation-polish`, merged at `36f11ae`):** Extracted the **How It Works** step cards into [components/intake/HowItWorksWorkflow.tsx](components/intake/HowItWorksWorkflow.tsx) with strictly decorative (`aria-hidden="true"`) directional connecting SVG arrows, GPU-composited moving orange light particles on desktop/tablet (`md+`), subtle sequential orange glow highlights on the three conceptual workflow nodes, simplified low-complexity vertical arrows on mobile (`<768px`), automatic offscreen pause via `IntersectionObserver` (`data-workflow-paused`), and `@media (prefers-reduced-motion: no-preference)` gating with zero impact on backend processing or workspace features, alongside duplicate footer navigation cleanup in [components/layout/SiteFooter.tsx](components/layout/SiteFooter.tsx).
- **Phase 12.1 — Final Production Bug Fixes (`phase-12.1-production-fixes`, merged at `01bac14`):** Prioritized explicit client-stated project types over page-list item names (`stripPageNameAndSectionMentions`, `findExplicitProjectTypeHits`, tiered precedence in `lib/classification/project-context.ts`, competing-type conflict detection in `lib/ambiguity/contradictions.ts`, conservative `"Unclear project type"` gap handling in `lib/classification/missing-decisions.ts`, and `projectType` reconciliation against verified `project_type` evidence in `lib/ai/mapper.ts`), and eliminated React `#418` SSR hydration mismatches under `prefers-reduced-motion: reduce` by removing conditional `useReducedMotion()` DOM omission in [components/layout/SiteHeader.tsx](components/layout/SiteHeader.tsx) and [components/animations/MotionPrimitives.tsx](components/animations/MotionPrimitives.tsx) in favor of identical SSR/client DOM structure gated with CSS `motion-reduce:hidden` and `@media (prefers-reduced-motion: no-preference)` rules in [app/globals.css](app/globals.css).
- **P0 Gemini Reliability Hardening & Secret Alert Resolution (merged to `master` at `5f6a973`):** Upgraded [lib/ai/client.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/ai/client.ts), [lib/security/config.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/security/config.ts), and [app/api/analyze/route.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/app/api/analyze/route.ts) with structured provider error extraction (`extractProviderErrorDetails`), explicit HTTP `500`/`502`/`503` and Undici socket categorization, Google `RetryInfo` / `Retry-After` and daily-quota (`PerDay` / `quotaValue: "0"`) detection, up to 2 bounded jittered exponential retries within a single 25-second overall deadline (`maxDuration = 30`), blank-env `Number("")` parsing fixes, `retryOptions: { attempts: 1 }` SDK double-retry prevention, sanitized `correlationId`-tagged operational diagnostic logging, and non-matching synthetic test fixtures.
- **Phase 12.2 — Semantic Classification, Conflict Isolation & Verification Benchmark (Merged at `6f8d5a3`):** Upgraded [lib/classification/project-context.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/classification/project-context.ts) (`stripCompanionModulePhrases`, `selectCompatiblePrimaryKind`, `EXCLUSIVE_CHOICE_PATTERN`, SMB domain website recognition, and Tier-3 fallback return fix) so companion functional modules (`appointment booking system`, `inventory management`, `administration dashboard`) and compatible delivery framing (`SaaS product delivered as a web application`) classify accurately without false competing-type conflicts while preserving genuine alternative-type conflict flags; extracted domain-scoped conflict classification and range/optional-spend budget checks into [lib/ambiguity/domain.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/ambiguity/domain.ts) (`getContradictionDomain`, `hasDistinctConflictingBudgetAmounts`) paired with [lib/ambiguity/contradictions.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/ambiguity/contradictions.ts) (`normalizeDeadlineComparableKey` slice-first calendar + duration keys), [lib/evidence/semantics.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/evidence/semantics.ts) (`doesConflictTargetCandidate`, estimated/optional budget checks), [lib/classification/readiness.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/classification/readiness.ts), [lib/generators/brief-generator.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/generators/brief-generator.ts), [lib/classification/questions.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/classification/questions.ts), [lib/classification/missing-decisions.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/classification/missing-decisions.ts), and [lib/ai/mapper.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/ai/mapper.ts); refined [lib/ai/prompt.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/ai/prompt.ts); and added the 16-scenario semantic benchmark dataset ([tests/fixtures/semantic-benchmark.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/tests/fixtures/semantic-benchmark.ts)) with `temperature: 0` retained.
- **Phase 13 — Requirement Traceability Intelligence (`phase-13-requirement-traceability` branch):** Added deterministic requirement traceability contracts ([types/traceability.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/types/traceability.ts)) and engine modules under `lib/traceability/` ([identifiers.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/traceability/identifiers.ts), [acceptance.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/traceability/acceptance.ts), [relationships.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/traceability/relationships.ts), [coverage.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/traceability/coverage.ts), [export-document.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/traceability/export-document.ts), [engine.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/traceability/engine.ts), [index.ts](file:///c:/Users/Manoj/MyProjects/BriefReady/lib/traceability/index.ts)): monotonic `REQ-001`..`REQ-###` identifiers invariant across edits/reorders and never reused after removal in the same session; validated 1:N and N:1 relationships across client text, verified evidence quotes, requirements, deliverables (`orphanDeliverables` detection when supporting items are edited/removed/unverified), acceptance criteria (`isVerifiedMeasurableAcceptanceRequirement` supporting evidence-backed measurable non-functional obligations such as Lighthouse/latency/concurrency without duplicating requirements or bleeding onto unrelated deliverables, while `lib/evidence/semantics.ts` and `ASPIRATIONAL_OR_HEDGED_PATTERN` block subjective/aspirational claims and distinguish measurable NFRs from formal overall sign-off and checklist completion), clarified questions (`isValidatedQuestionLink` blocking spurious cross-topic coupling), contradictions, explicit exclusions, conditional features, and scope boundaries; transparent coverage ratios without fictional AI confidence %; in-memory `requirementChangeHistory` tracking edits, removals, user additions, and restorations while preserving original client evidence and working `Reset draft`; reusable `BriefExportDocument` (`briefready-export/v1`) contract prepared for Phase 13.1 PDF export (`confirmedRequirements`, `measurableAcceptanceCriteria`, `missingAcceptanceCriteria`, `pendingConfirmationCriteria`, `explicitExclusions`, `conditionalRequirements`, `userModifications`); and interactive UI across `components/traceability/` (`TraceabilityWorkspace.tsx`, `TraceabilityRowDetails.tsx`, `traceability-badges.tsx`), `app/brief/page.tsx`, `components/editor/DeliverablesChecklist.tsx`, `components/requirements/RequirementCard.tsx`, `app/review/page.tsx`, `components/questions/QuestionsWorkspace.tsx`, and `app/questions/page.tsx` with zero additional Gemini API calls.

## Known Limitations

- **Branch Hold Pending Approval:** Phase 13 requirement traceability intelligence is verified locally on branch `phase-13-requirement-traceability`, preserving deployed `master` (`6f8d5a3`) and live production (`https://brief-ready-roan.vercel.app/`) untouched until explicit approval.
- **Transient Preview Upstream Load Spikes & Quota:** Live `gemini-3.5-flash-lite` preview requests remain subject to upstream `503 UNAVAILABLE` high-demand transients and free-tier Gemini rate/daily quota bounds. Keep `BRIEFREADY_AI_MAX_RETRIES` unset or `2` in Vercel so the 2-retry budget applies automatically.
- **Development Preview Fixture:** Explicitly opt-in preview fixtures (`createDevPreviewFixture()` in `lib/fixtures/dev-preview.ts`) are isolated from `/api/analyze` and never substituted automatically when live analysis fails.
- **Distributed Rate Limiting:** Because serverless functions on Vercel scale across stateless instances, the built-in in-memory sliding-window limiter (`lib/security/rate-limit.ts`) only bounds traffic per instance; distributed Edge/Redis rate limiting or WAF protection is documented as required before public high-traffic deployment.

## Planned Improvements

- **Phase 13 Release & Phase 13.1 (pending approval):** Merge/publish Phase 13 traceability, then build Phase 13.1 client-ready PDF export atop `BriefExportDocument` (`types/traceability.ts`).
- **Round 3 Roadmap:**
  1. Intelligent client clarification feedback loop (paste follow-up replies and update existing briefs).
  2. Requirement dependency analysis across scope, cost, timeline, and security.
  3. Scope change tracking across brief revisions.
