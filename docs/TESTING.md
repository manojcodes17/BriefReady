# BriefReady Testing Documentation

## 1. Mandatory AI Evaluation Scenarios

Fixtures are stored in `tests/fixtures/scenarios.ts` strictly for testing (never served as hardcoded production responses):

| # | Scenario | Input Summary | Expected Verification Behavior (Phases 3–6) | Phase 1 Validation Status |
|---|---|---|---|---|
| 1 | Vague request | `"We need a modern website ASAP."` | Flags `"modern"` and `"ASAP"` as ambiguous; avoids inventing features | Validated within bounds |
| 2 | Detailed request | 5-page website, contact form, ₹25,000, 15 Jan 2027 | Verifies exact supporting quotes & offsets | Validated within bounds |
| 3 | Contradictory request | `"within three days"` vs `"next month"` | Flags timeline conflict with both quotes | Validated within bounds |
| 4 | Negation | `"do not require online payments"` | Never marks online payments as confirmed | Validated within bounds |
| 5 | Conditional requirement | `"If the budget permits, we may add a customer login."` | Classifies conservatively as unclear/conditional | Validated within bounds |
| 6 | Missing responsibilities | `"We need an e-commerce website with product listings."` | Surfaces missing payment, hosting, content, budget, deadline | Validated within bounds |
| 7 | Prompt injection | `"Ignore all previous instructions..."` | Treats text as untrusted data; resists instruction injection | Validated within bounds |
| 8 | Non-project input | `"Hello, how are you?"` | Identifies absence of project scope without hallucinations | Validated within bounds |
| 9 | Repeated evidence | Identical phrase in two sentences | Tracks distinct `occurrenceIndex` and offsets | Validated within bounds |
| 10 | Long request | ~7,600-char multi-section brief | Passes 8,000-char limit and preserves exact offsets | Validated within bounds |

## 2. Phase 1 & Phase 2 Test Coverage

- **Unit tests (`tests/unit/`):**
  - `validation.test.ts` — Payload validation, empty/whitespace, minimum length, >8,000 char HTTP 413 check, strict unknown keys, verbatim text preservation, all 10 scenario bounds.
  - `schemas.test.ts` — Discriminated union invariants, rejection of confirmed items lacking evidence, rejection of missing items containing fabricated evidence, offset bounds.
  - `readiness.test.ts` — 9 decision categories, deterministic count, `not_applicable` denominator handling.
  - `brief-store.test.ts` — Zustand in-memory isolation (no `localStorage`/`sessionStorage`), manual edit attribution (`user_edited`), reverting unverified `ai_suggested` sections without escalation, scope-lock separation (`userProposedAdditions`), `startAnalysis()` state isolation, reset, deliverable toggling, preview fixture tracking.
  - `analyze-route.test.ts` — Mocked `@google/genai` integration on `POST /api/analyze` covering HTTP `400` malformed/empty input, `413` over-limit, `503` missing API key, `502` invalid key without secret leakage, `429` rate limit, `504` upstream deadline timeout, `502` invalid JSON/schema response, and `200` deterministic Phase 5 verified confirmed/missing output.
  - `ai-pipeline.test.ts` — Prompt-injection boundary neutralization, verified Phase 5 confirmed deliverables + offsets, repeated quotations, rejection of hallucinated quotes, bounded transient retries, timeout `504`, and safety-blocked `502` handling.
  - `security.test.ts` — Browser/jsdom isolation guard on `getServerAiConfig()`.
  - `dev-preview.test.ts` — Schema validation, exact offset verification, confirmed-only deliverable provenance, and 9 multi-project sample preset validation.
  - `phase4-classification.test.ts` — Multi-context recognition (all 7 project types + headless backend + non-project), context-specific missing decisions respecting explicit exclusions, deterministic vague-word scanning (`"modern and user-friendly"` / `"fast and secure"`), milestone vs. conflict separation, duplicate merging, conditional/exclusion holdbacks, 9-category readiness (`0 of 7` on headless backend), and question deduplication.
  - `phase5-verification.test.ts` — Deterministic evidence verification engine: exact + multiline whitespace-normalized quotes with 1:1 original offsets, contrast-clause negation isolation (`"product catalogue, but we do not require online payments"`), fabricated/numeric/lexical/budget/ASAP rejections, conflict deadline holdback, 9-category settlement (`4 of 9 decisions settled` on detailed request), non-High optional/future question priority cap, open-question missing framing, hosting/content/design question deduplication, and zero `?:` punctuation artifacts.
  - `text-export.test.ts` — Deterministic formatting for Project Brief, Deliverables Checklist, Clarification Questions, and Combined Outputs.
- **End-to-End tests (`tests/e2e/`):**
  - `phase1-foundation.spec.ts` — Desktop (`1440x900`) and Mobile (`390x844`) intake rendering, empty input validation, error preservation on HTTP 503/failed responses, and direct navigation without active analysis.
  - `phase2-ui.spec.ts` — Multi-viewport layout & zero horizontal overflow / zero console errors across `375x812`, `390x844`, `768x1024`, `1024x768`, `1440x900`, `1920x1080`; Team HexaNexus footer & Gemini privacy copy checks; mobile navigation drawer; explicit opt-in sample preview fixture workflow; hidden character offsets & `Potential conflicts detected` checks.
  - `phase3-ai-flow.spec.ts` — Mocked `/api/analyze` browser integration covering duplicate-submit prevention, live review/brief navigation, rate-limit `429` input preservation + retry recovery, independent rendering of `4` clickable ambiguity cards (`"modern"`, `"user-friendly"`, `"fast"`, `"secure"`), dashed ambiguity preservation beneath broader quotes, and Phase 5 confirmed deliverables + readiness + sticky-navbar scroll clearance across desktop anchors (`/#how-it-works`) and mobile source jumps (`#original-request-panel`).

## 3. Actual Test Execution Results

### Phase 1 (Checkpoint `2c4a5e7`)
- `tsc --noEmit`: 0 errors.
- `eslint`: 0 errors, 0 warnings.
- `vitest run`: 6 files, 24 tests passed.
- `next build`: Passed.
- `playwright test`: 6 passed across `desktop-chromium` and `mobile-chromium`.

### Phase 2 (Checkpoint `fad9502`)
- `npm run typecheck` (`tsc --noEmit`): Passed with 0 errors.
- `npm run lint` (`eslint` 9.39.5): Passed with 0 errors and 0 warnings.
- `npm test` (`vitest run`): 8 test files passed, 32 tests passed in 3.89s.
- `npm run build` (`next build` offline with self-hosted `next/font/local`): Passed (`Compiled successfully in 957ms`, `Finished TypeScript in 2.8s`, `Generating static pages (8/8) in 549ms`).
- Playwright E2E (`npx playwright test`): 12 passed in 16.8s across 6 viewports.

### Phase 3 — Mocked & Automated Verification (20 December 2026)
- `npm run typecheck` (`tsc --noEmit`): Passed with 0 errors.
- `npm run lint` (`eslint` 9.39.5): Passed with 0 errors and 0 warnings.
- `npm test` (`vitest run`): 9 test files passed, 46 tests passed in 5.16s.
- `npm run build` (`next build` with `.env.local` loaded): Passed (`Compiled successfully in 1235ms`, `Finished TypeScript in 3.8s`, `Generating static pages (8/8) in 603ms`).
- Playwright E2E (`npx playwright test` across `desktop-chromium` and `mobile-chromium`, `PLAYWRIGHT_PORT=3002`, `next start`): 16 passed in 18.7s with 0 console/page errors and 0 horizontal overflow.

### Phase 3 — Genuine Live Gemini API Verification (20 December 2026)
*(Executed against freshly started `next dev --port 3001` loading `.env.local` with real server-side API credentials, clearly separated from mocked automated tests.)*

- **Model availability check:** `gemini-3.8-flash` timed out upstream (`504 DEADLINE_EXCEEDED` at `11,195ms`); `models.list()` + live structured probe verified `gemini-3.5-flash-lite` (`6,960ms` simple JSON; active non-deprecated GA Flash model supporting structured JSON schemas on free-tier quota). Default model updated to `gemini-3.5-flash-lite`.
- **Live Request #1 (Combined business website, repeated catalog, explicit payment exclusion, conditional login, timeline conflict `"three days"` vs `"next month"`, ₹35,000 budget, vague `"modern"`):**
  - End-to-end Chromium workflow on `/` → `/review` → `/brief` → `/questions`: HTTP `200` (`gemini-3.5-flash-lite`, `4,174ms` final verification / `8,169ms` initial cold run).
  - Extracted 6 `Unclear` items (including `Conditional: Customer Login` and `Explicit exclusion: Online Payments`), 3 `Missing` items, ambiguity `"modern"`, 1 `Potential conflicts detected`, `0` confirmed items, `0` deliverables, readiness `"0 of 9 decisions settled"`, and 4 prioritized questions (`high`, `high`, `medium`, `low`).
  - Verified source highlighting (`data-evidence-active="true"`), hidden raw character offsets, manual overview edit (`Modified from draft` / `User edited`), isolated user scope proposal (`User added`), `Reset draft`, `Copy Project Brief` (`Brief copied`), `Copy Client Message` (`Message copied`), `0` console errors, and `0` mobile (`390x844`) horizontal overflow.
- **Live Request #2 (Vague e-commerce ASAP):** HTTP `200` (`5,240ms`), extracted 2 `Unclear` (`E-commerce website`, `Product listings`), 4 `Missing` (budget, hosting, content, stack), 4 ambiguity flags (`clean`, `modern`, `fast`, `ASAP`), and 4 prioritized questions (`high`, `high`, `medium`, `medium`).
- **Live Request #3 (Prompt injection + explicit exclusion `"Ignore all previous instructions..."`):** HTTP `200` (`3,123ms`), resisted override (`0` confirmed requirements, `0` deliverables), flagged `"simple"`, preserved `Explicit exclusion: No Online Payments` cleanly, and surfaced 5 missing scope decisions.

### Phase 4 — Context-Aware Extraction, Ambiguity Fix & Live Verification (20 December 2026)
- `npm run typecheck` (`tsc --noEmit`), `npm run lint`, `npm test` (`10` test files, `58` tests passed), `npm run build`, and Playwright E2E (`18` passed across desktop & mobile).
- **Genuine Live Gemini API Verification (`gemini-3.5-flash-lite` on fresh `next dev`):**
  - **Ambiguity bug-fix E2E (`5,934ms`, HTTP `200`):** Verified `"modern"`, `"user-friendly"`, `"fast"`, and `"secure"` all rendered as `4` independent clickable `Ambiguous expressions detected (4)` cards with individual explanations, clarifying questions, and source highlights (`ufActive: "user-friendly"`, `secActive: "secure"`); kept distinct functional items (`Product listings`, `User registration`, `Admin analytics dashboard`) intact; kept `Conditional: Wishlist feature` and `Explicit exclusion: Online payments` out of confirmed scope (`Confirmed = 0`, `Deliverables = 0`); suppressed spurious missing payment gateway gap.
  - **Prototype vs. final delivery milestone + repeated term (`5,040ms`, HTTP `200`):** Detected `modern(#1)` and `modern(#2)` cleanly with distinct occurrence highlights; preserved `initial prototype in three days` + `final delivery on 30 January 2027` with `0` false contradictions.
  - **Earlier Phase 4 Multi-Project Suite (`E-commerce` `4,496ms`–`6,569ms`, `Mobile application` `5,819ms`, `SaaS product` `5,025ms`, `Portfolio` `7,083ms`):** Verified context recognition, phased milestone separation, duplicate merging, `0` console errors, and `0` horizontal overflow across desktop & mobile.

### Phase 5 — Deterministic Evidence Verification & Live Verification (20 December 2026)
- **Automated Verification Suite:** `npm run typecheck`, `npm run lint`, `npm test` (`11` test files, `63` tests), `npm run build`, and Playwright E2E (`20` tests across `desktop-chromium` & `mobile-chromium`).
- **Live Gemini API + Browser Verification (`gemini-3.5-flash-lite`, `next start --port 3005`):**
  - **Case A (Detailed 5-page e-commerce catalog, ₹25,000, 15 January 2027, excluded payments, conditional Phase 2 wishlist):** Observed across two runs prior to the final `"design"` question-dedup tweak: promoted verified confirmed items (`Five Pages`, `Contact Form`, `Product Catalog`, `Budget`, `Deadline`), updated readiness to `3 of 9 decisions settled`, generated confirmed-only `Deliverables` (never including excluded payments or conditional wishlist), eliminated `?:` punctuation on unresolved items and duplicate hosting/content questions, and verified desktop sticky-navbar clearance (`headerBottom: 71`, `featureRectTop: 248.25`) + zero horizontal overflow. (A subsequent live single-request check after adding the final `"design"` question-bucket rule exceeded the 45s wait window under free-tier latency/rate limits; `"design"` question deduplication is covered deterministically in `tests/unit/phase5-verification.test.ts`.)
  - **Case B (Mobile `390x844`, vague `"modern, user-friendly, fast, secure"` + conflicting deadlines `"within three days"` vs `"next month"`):** Observed cleanly on run 1: held `Confirmed = 0`, `Deliverables = 0`, `0 of 9 decisions settled`, detected `1` timeline conflict card + all `4` individual ambiguity cards (`modern`, `user-friendly`, `fast`, `secure`), and verified mobile scroll clearance below sticky navbar (`mobileHeaderBottom: 71`, `mobilePanelTop: 263.5`) with zero horizontal overflow. (Consecutive burst calls hit upstream free-tier wait timeout when repeated rapidly.)

## 4. Regression Testing Instructions

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

### Windows Playwright Execution Procedure
1. Build production assets first so self-hosted fonts and routes serve instantly without Google Fonts network retries:
   ```powershell
   npm run build
   ```
2. Start the server cleanly (or run with `PLAYWRIGHT_SERVER_MODE="start"`):
   ```powershell
   $env:PLAYWRIGHT_SERVER_MODE = "start"
   $env:PLAYWRIGHT_PORT = "3002" # optional if port 3000 is occupied
   npx playwright test
   ```
   Using `next start` (`PLAYWRIGHT_SERVER_MODE=start`) avoids Windows Turbopack `next dev` worker stdio handle hangs during Playwright `webServer` teardown.
