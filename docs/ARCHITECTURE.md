# BriefReady Architecture Specification

## 1. Application Architecture

BriefReady is a Next.js App Router application structured around strict separation between untrusted client input, AI candidate generation, deterministic TypeScript verification, and human-editable presentation state.

- **Presentation & Routing (`app/`, `components/`):**
  - `/` — Client intake and product overview.
  - `/review` — Split-screen original request and requirement verification workspace.
  - `/brief` — Editable project brief, scope-lock view, and deliverables checklist.
  - `/questions` — Impact-prioritized clarification questions and client message builder.
- **Server API (`app/api/analyze/route.ts`):**
  - Executes on the Node.js runtime.
  - Keeps `GEMINI_API_KEY` and model configuration isolated server-side.
- **Domain & Verification Layer (`lib/`):**
  - `validation/` — Zod schemas and request validation.
  - `security/` — Server config accessors, input bounds, privacy constants.
  - `readiness/` — Deterministic 9-category readiness calculator.
  - `ai/` — Server-side Google Gemini SDK integration (`gemini-3.5-flash-lite`), structured JSON extraction schema, prompt-injection defense, timeout/retry handling, and conservative candidate mapping (`client.ts`, `prompt.ts`, `schema.ts`, `mapper.ts`, `index.ts`).
  - `classification/` — Project context recognition (`project-context.ts`), context-aware missing decision enrichment (`missing-decisions.ts`), requirement deduplication (`dedupe.ts`), topic-deduplicated clarification question synthesis (`questions.ts`), and Phase 4 readiness integration (`readiness.ts`).
  - `ambiguity/` — Comprehensive subjective expression detection (`vague-terms.ts`) and milestone-safe conflict validation (`contradictions.ts`).
  - `evidence/`, `generators/` — Full deterministic evidence normalization/semantic verification & final confirmed brief generators staged for Phases 5–8 (`text-export.ts` active).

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
- **Phase 3 Model & Safety Policy:** Defaults to `gemini-3.5-flash-lite` (verified live for low latency, free-tier quota compatibility, and structured schema adherence after `gemini-3.8-flash` hit `504 DEADLINE_EXCEEDED`). SDK `httpOptions.retryOptions.attempts` is fixed to `1` so BriefReady enforces bounded single retries within `timeoutMs` cleanly. Raw candidates remain unverified (`unclear` or `missing`) with `deliverables: []` until Phase 5 verification.

## 4. Evidence Verification & Classification Invariants

- **Discriminated Union Invariants (`types/brief.ts` + `lib/validation/schemas.ts`):**
  - `status: "confirmed"` requires a non-empty tuple of `EvidenceQuote` objects (`startOffset >= 0`, `endOffset > startOffset`) and `verification.status === "verified"`.
  - `status: "unclear"` requires at least one verified `EvidenceQuote` and a non-empty `clarificationReason`.
  - `status: "missing"` strictly forbids `evidence` and `verification` fields via `z.strictObject` so missing requirements cannot contain fabricated quotations.
- **Repeated Phrases:** `occurrenceIndex` tracks exact character offsets for multiple occurrences of identical text.
- **Semantic Conservatism (Phases 5–6):** Negated ("do not require online payments") or conditional ("if the budget permits") statements cannot become confirmed deliverables.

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

- **Credential Isolation:** `getServerAiConfig()` throws if invoked in browser code and never logs or returns `GEMINI_API_KEY`.
- **Prompt-Injection Resistance:** Client text is delimited as untrusted data and validated against strict Zod schemas.
- **No Unsanitized HTML:** All client text and AI text render as safe React text nodes.
- **Privacy:** Temporary Zustand in-memory store only; no database, no authentication, no `localStorage`/`sessionStorage` persistence of client requests.
- **Vercel Rate Limiting Limitation:** Because Vercel serverless functions scale across stateless instances, a pure in-memory limiter does not provide reliable global distributed protection. A Vercel Edge/KV or upstream rate-limiting strategy will be finalized and documented in Phase 10 without introducing unapproved paid services.

## 7. State Management

`store/brief-store.ts` manages `rawRequest`, `analysisStatus`, `analysisResult`, `editedBrief`, `selectedRequirementId`, `selectedEvidence`, `statusFilter`, `checklistProgress`, `hasManualEdits`, and `error`. Editing any brief section marks `isEdited: true` and `sourceType: "user_edited"`, preventing modified prose from inheriting `client_stated` evidence status. User additions go exclusively into `scopeOfWork.userProposedAdditions`.
