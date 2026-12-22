# BriefReady Architecture Specification

## 1. Application Architecture

BriefReady is a Next.js App Router application structured around strict separation between untrusted client input, AI candidate generation, deterministic TypeScript verification, and human-editable presentation state.

- **Presentation & Routing (`app/`, `components/`):**
  - `/` — Client intake and product overview.
  - `/review` — Split-screen original request and requirement verification workspace.
  - `/brief` — Editable project brief, scope-lock view, deliverables checklist, and interactive Phase 13 requirement traceability matrix (`#traceability-matrix`).
  - `/questions` — Impact-prioritized clarification questions, `REQ-###` scope cross-links, and client message builder.
- **Server API (`app/api/analyze/route.ts`):**
  - Executes on the Node.js runtime.
  - Keeps `GEMINI_API_KEY` and model configuration isolated server-side.
- **Domain & Verification Layer (`lib/`):**
  - `validation/` — Zod schemas and request validation.
  - `security/` — Server config accessors, input bounds, privacy constants.
  - `readiness/` — Deterministic 9-category readiness calculator.
  - `ai/` — Server-side Google Gemini SDK integration (`gemini-3.5-flash-lite`), structured JSON extraction schema, prompt-injection defense, timeout/retry handling, and verified candidate mapping (`client.ts`, `prompt.ts`, `schema.ts`, `mapper.ts`, `index.ts`).
  - `classification/` — Project context recognition (`project-context.ts`), independent capability splitter (`feature-splitter.ts`), question-framed missing decision enrichment with page-inventory validation (`missing-decisions.ts`), requirement deduplication (`dedupe.ts`), impact-prioritized multi-bucket topic-deduplicated clarification question synthesis & deterministic client message builder (`questions.ts`), and Phase 5–6 deterministic readiness settlement (`readiness.ts`).
  - `ambiguity/` — Comprehensive subjective expression detection (`vague-terms.ts`, including `"similar to another website"` reference comparisons) and milestone-safe + deterministic conflict validation (`contradictions.ts` for deadlines, budgets, and same-feature polarity).
  - `evidence/` — Deterministic verification engine (`quotations.ts` exact + whitespace-normalized offset mapping, `semantics.ts` clause-level negation/conditionality/numeric/lexical/date/budget/injection checks, and `verifier.ts` candidate verification into `ConfirmedRequirement` / `UnclearRequirement` / `MissingRequirement`).
  - `generators/` — Deterministic confirmed brief and deliverables generator (`brief-generator.ts`) invoked by `lib/ai/mapper.ts`, alongside plain-text export formatters (`text-export.ts`, including `formatTraceabilitySummaryText`) that keep task-progress checklists distinct from client sign-off.
  - `traceability/` — Deterministic Phase 13 traceability engine (`identifiers.ts`, `acceptance.ts`, `relationships.ts`, `coverage.ts`, `export-document.ts`, `engine.ts`, `index.ts`) computing invariant `REQ-###` identifiers, verified relationship graphs, orphan deliverable checks, 4-origin acceptance criteria intelligence, transparent numerator/denominator coverage, session change tracking, and reusable `BriefExportDocument` snapshots for Phase 13.1 PDF export without extra Gemini API calls.

## 2. Data Flow & AI Processing Pipeline

```
Client Input
  -> Input Validation (Zod + 8,000-char limit)
  -> Rule-Based Preprocessing (Phase 3-6)
  -> Gemini Requirement Extraction (RawAiCandidateRequirement[], untrusted)
  -> Structured JSON Validation (Zod)
  -> Deterministic Evidence Verification (exact + safe whitespace-normalized offset mapping)
  -> Conservative Semantic Consistency Checks (negation, conditional, uncertainty preservation)
  -> Requirement Classification (Confirmed | Unclear | Missing)
  -> Ambiguity & Contradiction Detection
  -> Missing Decision Identification
  -> Deterministic Readiness Calculation (9 decision categories)
  -> Deterministic Brief & Deliverables Generation
  -> Prioritized Clarification Questions
  -> Human Review & Clipboard Output
```

**Strict Boundary Rule:** Raw AI candidate output (`RawAiCandidateRequirement`) never enters UI state directly. Only verified `Requirement` discriminated-union records pass `RequirementSchema`.

## 3. API Contracts

### `POST /api/analyze`

- **Request Body:**
  ```json
  { "requestText": "string (10..8000 chars)" }
  ```
- **Error Responses (`AnalysisError`):**
  - `400` (`EMPTY_INPUT` / `INVALID_INPUT`) — Empty, malformed JSON, non-string, or too short.
  - `413` (`INPUT_TOO_LONG`) — Exceeds configured maximum character length.
  - `503` (`AI_ERROR`) — `GEMINI_API_KEY` missing or unconfigured on the server.
  - `429` (`RATE_LIMITED`) — Gemini quota or rate limit exceeded (retryable).
  - `504` (`TIMEOUT`) — Server deadline or upstream Gemini `DEADLINE_EXCEEDED` timeout (retryable).
  - `502` (`AI_ERROR` / `INVALID_AI_RESPONSE`) — Auth rejection, transient network failure, empty/blocked response, malformed JSON, or Zod schema mismatch.
- **Phase 3–5 Model & Verification Policy:** Defaults to `gemini-3.5-flash-lite` (verified live for low latency, free-tier quota compatibility, and structured schema adherence after `gemini-3.8-flash` hit `504 DEADLINE_EXCEEDED`). SDK `httpOptions.retryOptions.attempts` is fixed to `1` so BriefReady enforces bounded single retries within `timeoutMs` cleanly. Raw AI candidates pass through `verifyCandidateRequirement` (`lib/evidence/verifier.ts`) before entering `Confirmed` scope, `Deliverable[]`, `client_stated` brief sections, or settling readiness categories.

## 4. Evidence Verification & Classification Invariants

- **Discriminated Union Invariants (`types/brief.ts` + `lib/validation/schemas.ts`):**
  - `status: "confirmed"` requires a non-empty tuple of `EvidenceQuote` objects (`startOffset >= 0`, `endOffset > startOffset`) and `verification.status === "verified"`.
  - `status: "unclear"` requires at least one verified `EvidenceQuote` and a non-empty `clarificationReason`.
  - `status: "missing"` strictly forbids `evidence` and `verification` fields via `z.strictObject` so missing requirements cannot contain fabricated quotations.
- **Repeated Phrases:** `occurrenceIndex` tracks exact character offsets for multiple occurrences of identical text.
- **Semantic Conservatism (Phase 5 Active):** Clause-level local boundaries (`extractLocalClause`) isolate contrast negations (e.g., `"We need a product catalogue, but we do not require online payments"`) so verified affirmative scope confirms while negated features, conditional wishes (`"if the budget permits"`), numeric/currency mismatches, unfixed deadlines (`"ASAP"`, `"next month"`), conflicting quotes, lexical mismatches, and prompt-injection requests are downgraded to `unclear` (`verification.status: "rejected"` or `"verified"`) and excluded from confirmed deliverables.
- **Scope-Lock Exclusion & Conflict Separation:** Verified explicit exclusions route strictly into `brief.scopeOfWork.explicitExclusions` (**Explicit exclusions / Out of scope**) rather than `pendingClientApproval`, preserving exact supporting quotations and release qualifiers (e.g., `"in the first release"`). Conflicting budgets (detected by category contradiction flags or distinct currency figures) and conflicting deadlines always force `brief.budget` / `brief.timeline` to `"To be confirmed..."` (`sourceType: "ai_suggested"`) and stay excluded from `deliverables`, while `brief.overview` is synthesized strictly from verified non-conflicting commitments. Interactive list edits and notes in `BriefEditor` switch attribution to `user_edited` (reverting when text matches original draft); any edited `confirmedRequirements` row is automatically demoted from `confirmedScope` into `pendingClientApproval` via `syncScopeLockWithConfirmedRequirements` (`store/brief-store.ts`) so manual changes never masquerade as verified client scope, and inspected quotations remain view-only.
- **Sticky Navigation Clearance:** `html { scroll-padding-top: 5.5rem }` (`app/globals.css`), `scroll-mt-24`, `lg:top-24`, and mobile source scrolling (`originalSectionRef`) keep anchor headings and jumped evidence below the sticky `SiteHeader`.

## 5. Readiness Formula

`computeReadinessScore` evaluates 9 explicit categories:
1. Pages or screens
2. Functional features
3. Content ownership
4. Deadline
5. Budget
6. Technology, platform and hosting
7. Definition of done and acceptance criteria
8. Revisions
9. Design style

Categories marked `not_applicable` are excluded from `applicableTotal` with an explicit reason (e.g., `"1 of 8 decisions settled"`). BriefReady never presents readiness as AI confidence or guaranteed project success.

## 6. Security Architecture

- **Credential Isolation:** `getServerAiConfig()` and `getServerRateLimitConfig()` (`lib/security/config.ts`) execute strictly server-side, throw if invoked in browser code, and never log or return `GEMINI_API_KEY`.
- **Prompt-Injection Resistance & Bounded Input:** Client text is delimited as untrusted data, bounded by both UTF-8 request body byte size (32 KiB raw payload limit in `app/api/analyze/route.ts`) and configurable character limits (`MAX_INPUT_CHARS`), and validated against strict Zod schemas.
- **HTTP Security & No-Store Caching:** `next.config.ts` applies baseline HTTP security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `X-DNS-Prefetch-Control: off`, and restrictive `Content-Security-Policy` directives including `frame-ancestors 'none'`). `POST /api/analyze` enforces `Cache-Control: no-store, max-age=0`.
- **No Unsanitized HTML:** All client text and AI text render as safe React text nodes.
- **Privacy & Unsaved-Work Guard:** Temporary Zustand in-memory store only (`localStorage.length === 0`, `sessionStorage.length === 0`); no database, no authentication, no persistent browser storage of client requests. `components/shared/UnsavedWorkGuard.tsx` attaches a `beforeunload` warning when non-fixture manual edits or checklist progress exist in memory.
- **Vercel Rate Limiting Strategy & Limitation:** `lib/security/rate-limit.ts` provides a configurable per-instance sliding-window limiter (`RATE_LIMIT_MAX_REQUESTS`, `RATE_LIMIT_WINDOW_MS`, returning HTTP `429 RATE_LIMITED` with `Retry-After` and `X-RateLimit-*` headers and bounded tracked-key eviction). Because Vercel serverless functions scale across stateless instances, a pure in-memory limiter does not provide reliable global distributed protection across instances. Before unauthenticated high-traffic public deployment, add Vercel Firewall / WAF IP rate limiting or an external distributed store (such as Upstash Redis) without storing confidential client request payloads.

## 7. State Management

`store/brief-store.ts` manages `rawRequest`, `analysisStatus`, `analysisResult`, `editedBrief`, `selectedRequirementId`, `selectedEvidence`, `statusFilter`, `checklistProgress`, `hasManualEdits`, `requirementCodeMap`, `nextRequirementNumber`, `requirementChangeHistory`, and `error`. Editing any brief section or confirmed requirement marks `isEdited: true`, records a pending-approval entry in `requirementChangeHistory` with preserved client quotations, and prevents modified prose from inheriting `client_stated` evidence status. User additions go exclusively into `scopeOfWork.userProposedAdditions` with monotonic `REQ-###` codes never reused within the same active session after removal or `resetBriefToGenerated()`.
