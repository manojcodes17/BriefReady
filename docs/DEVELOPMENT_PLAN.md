# BriefReady Development Plan

## Phase Status Overview

| Phase | Scope | Status | Dependencies |
|---|---|---|---|
| **Phase 1** | Project foundation, tokens, types, Zod schemas, Zustand store, page shells, `POST /api/analyze` validation + 501, testing & docs | **Completed and verified (`2c4a5e7`)** | None |
| **Phase 2** | Premium UI/UX implementation (landing page, split-screen workbench, editor, deliverables, questions, animations, ESLint 9 & local fonts) | **Completed and verified (`fad9502`)** | Phase 1 |
| **Phase 3** | Official Google Gemini SDK integration (`gemini-3.5-flash-lite`), structured JSON extraction, prompt injection defense, timeout/retry/error mapping, Section 6 UI updates | **Completed and verified (`d9c0d56`)** | Phase 1, 2 |
| **Phase 4** | Context-aware project type recognition (`7+` project contexts), context-specific missing decisions, functional/non-functional extraction, comprehensive vague-word detection, milestone-safe conflict filtering, requirement deduplication, topic-deduplicated clarification questions, readiness integration | **Completed and verified (`ed1ec76`)** | Phase 3 |
| **Phase 5** | Deterministic evidence verification engine (`lib/evidence/`), exact & whitespace-normalized offset mapping, clause-level negation isolation, explicit numeric/spelled page-count promotion + separate page-name gaps, dedicated `Explicit exclusions / Out of scope` scope-lock bucket preserving release qualifiers, verified-only Project Overview synthesis, readiness settlement rules, confirmed-only deliverables & brief mapping, optional-feature priority caps, and sticky navbar clearance | **Completed and verified (`4a3f348`)** | Phase 2, 4 |
| **Phase 6** | Classification, ambiguity & contradiction detection refinement (`feature-splitter.ts` separating independent capabilities such as customer login & order tracking into distinct deliverables, count-only `Pages or screens` readiness guard + `hasNamedPageInventory` hardening, deterministic deadline/budget/polarity contradiction detection, and `"similar to another website"` ambiguity coverage) | **Completed and verified (`c6ce6b6`)** | Phase 4, 5 |
| **Phase 7** | Deterministic brief generator (`lib/generators/brief-generator.ts`), conflicting budget/deadline unresolved enforcement, inline list editing/notes/removal/evidence inspection in `BriefEditor`, source labels, and confirmed-only deliverables checklist with non-sign-off note | **Completed and verified (`a20b285`)** | Phase 2, 6 |
| **Phase 8** | Impact-prioritized clarification questions (`security`/`cost`/`timeline`/`feasibility`/`scope`), multi-bucket duplicate suppression, settled-category question prevention, interactive `QuestionsWorkspace` filtering/message builder, and in-memory client message sync | **Completed and verified (`00c276d`)** | Phase 6 |
| **Phase 9** | Readiness indicator (`ReadinessCard` status badges & denominator explanation, deterministic budget/milestone-aware deadline split guards), synchronized 5-boundary scope-lock demotion for user-edited scope (`syncScopeLockWithConfirmedRequirements`), and natural evidence-quoting budget/deadline clarification phrasing | **Completed and verified (`257c4a0`)** | Phase 6, 7 |
| **Phase 10** | Responsive polish (`375×812` / `768×1024` / `1440×900` zero-overflow fixes), accessibility & keyboard focus polish (`RequirementCard`, `OriginalRequestViewer` live region), pending-approval edit notices & deliverables retention explanation (`BriefEditor`, `DeliverablesChecklist`, `text-export.ts`), user-friendly verification wording, HTTP security headers (`next.config.ts`), payload byte caps, and per-instance sliding-window rate limiting + Vercel strategy (`lib/security/rate-limit.ts`) | **Completed and verified (`4bc26e2`)** | Phases 2–9 |
| **Phase 11** | Full QA & regression testing (`phase11-scenarios-qa.test.ts` covering all 10 mandatory scenarios, `phase11-qa-audit.spec.ts` auditing landmarks/headings/labels/privacy across all 6 viewports & routes, `UnsavedWorkGuard` `beforeunload` guard, `CardTitle` `h1 -> h2 -> h3` heading order fixes, mobile `375px` list-item wrapping polish, live Gemini smoke tests, and security audit) | **Completed and verified (`edeafbc`)** | Phase 10 |
| **Phase 11.5** | Safe workflow animation polish (`HowItWorksWorkflow.tsx` SVG arrows, compositor-safe orange light particles, sequential node aura, offscreen pause, reduced-motion static fallback) and footer navigation cleanup (`SiteFooter.tsx`) | **Completed and merged (`36f11ae`)** | Phase 11 |
| **Phase 12** | GitHub publishing (`manojcodes17/BriefReady`), Vercel production deployment (`https://brief-ready-roan.vercel.app/`), and live incognito verification | **Deployed (`36f11ae`) & verified** | Phase 11.5 |
| **Phase 12.1** | Final production bug fixes (`phase-12.1-production-fixes`, merged & deployed): explicit project-type priority over page names (`project-context.ts`, `contradictions.ts`, `missing-decisions.ts`, `mapper.ts`) and SSR-safe CSS reduced-motion hydration fix eliminating React `#418` (`SiteHeader.tsx`, `MotionPrimitives.tsx`, `globals.css`) | **Deployed (`01bac14`) & verified** | Phase 12 |
| **P0 Reliability Fix & Alert Remediation** | Structured Gemini `500`/`502`/`503` & `RetryInfo`/daily-quota extraction, up to 2 bounded jittered retries within single 25s overall deadline (`maxDuration = 30`), blank-env `config.ts` parsing fix, sanitized diagnostic logging, and synthetic test fixture remediation | **Merged & deployed (`5f6a973`)** | Phase 12.1 |
| **Phase 12.2** | Semantic classification priority (`project-context.ts`), conflict domain isolation (`domain.ts`, `contradictions.ts`, `semantics.ts`, `readiness.ts`, `brief-generator.ts`, `questions.ts`, `mapper.ts`), confirmed missing-decision coverage (`missing-decisions.ts`), extraction instruction refinement (`prompt.ts`), 16-scenario semantic benchmark (`tests/fixtures/semantic-benchmark.ts`, `20` unit tests), and controlled `0.0`/`0.1`/`0.2` temperature evaluation | **Merged & deployed (`6f8d5a3`)** | P0 Reliability Fix |
| **Phase 13** | Deterministic requirement traceability intelligence (`types/traceability.ts`, `lib/traceability/*`), invariant `REQ-###` session IDs (`store/brief-store.ts`), validated 1:N/N:1 requirement-evidence-deliverable-acceptance-question-conflict graphs, 4-origin acceptance intelligence, transparent coverage metrics, in-memory session change log, reusable `BriefExportDocument` (`briefready-export/v1`) snapshot for Phase 13.1 PDF export, responsive matrix/cards (`components/traceability/*`), and cross-workspace `REQ-###` links | **Verified on `phase-13-requirement-traceability` (awaiting release approval)** | Phase 12.2 |

## Phase 1 Acceptance Criteria

- [x] Next.js App Router, React, strict TypeScript, Tailwind CSS v4, shadcn/ui, Lucide, and Framer Motion installed and configured.
- [x] Dark-orange design system tokens (`#0A0A0A`, `#141414`, `#FF6B35`, `#F5F5F5`, `#A1A1AA`, `#27272A`) and Space Grotesk + Inter fonts configured.
- [x] Modular directories matching architecture specification created.
- [x] Core TypeScript interfaces and Zod v4 schemas implemented with strict missing-evidence invariants.
- [x] Temporary in-memory Zustand store implemented without persistent storage.
- [x] Basic page shells (`/`, `/review`, `/brief`, `/questions`) with safe missing-analysis handling.
- [x] `POST /api/analyze` validates payloads with Zod and returns HTTP 501 `NOT_IMPLEMENTED`.
- [x] `.env.example`, `.gitignore`, Vitest, Playwright, initial unit & E2E tests, and documentation created.
- [x] All Phase 1 checks verified (`tsc`, ESLint, Vitest, `next build`, Playwright, and security audit).

## Round 3 Roadmap (Reserved — Do Not Implement in Round 2)

1. **Intelligent client clarification feedback loop** — Paste subsequent client replies, verify new evidence, and resolve pending brief items without restarting.
2. **Requirement dependency analysis** — Map dependencies across requirements and explain cost, timeline, security, and feasibility impacts.
3. **Scope change tracking** — Compare revised vs. original requirements across brief versions to detect scope creep.
