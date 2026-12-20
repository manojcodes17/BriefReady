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
  - `brief-store.test.ts` — Zustand in-memory isolation (no `localStorage`/`sessionStorage`), manual edit attribution (`user_edited`), scope-lock separation (`userProposedAdditions`), reset, missing-evidence selection clearing, deliverable toggling, preview fixture tracking.
  - `analyze-route.test.ts` — `POST /api/analyze` JSON error, empty input 400, over-limit 413, honest 501 `NOT_IMPLEMENTED`, zero credential leakage.
  - `security.test.ts` — Browser/jsdom isolation guard on `getServerAiConfig()`.
  - `dev-preview.test.ts` — Schema validation, exact offset verification, confirmed-only deliverable provenance, and sample preset validation.
  - `text-export.test.ts` — Deterministic formatting for Project Brief, Deliverables Checklist, Clarification Questions, and Combined Outputs.
- **End-to-End tests (`tests/e2e/`):**
  - `phase1-foundation.spec.ts` — Desktop (`1440x900`) and Mobile (`390x844`) intake rendering, empty input validation, HTTP 501 handling, and direct navigation without active analysis.
  - `phase2-ui.spec.ts` — Multi-viewport layout & zero horizontal overflow / zero console errors across `375x812`, `390x844`, `768x1024`, `1024x768`, `1440x900`, `1920x1080`; mobile navigation drawer & Escape close; `Try Sample Request`; mobile source jump; full preview fixture workflow across `/review`, `/brief`, and `/questions`.

## 3. Actual Test Execution Results

### Phase 1 (Checkpoint `2c4a5e7`)
- `tsc --noEmit`: 0 errors.
- `eslint`: 0 errors, 0 warnings.
- `vitest run`: 6 files, 24 tests passed.
- `next build`: Passed.
- `playwright test`: 6 passed across `desktop-chromium` and `mobile-chromium`.

### Phase 2 (20 December 2026)
- `npm run typecheck` (`tsc --noEmit`): Passed with 0 errors.
- `npm run lint` (`eslint` 9.39.5): Passed with 0 errors and 0 warnings.
- `npm test` (`vitest run`): 8 test files passed, 32 tests passed in 3.89s.
- `npm run build` (`next build` offline with self-hosted `next/font/local`): Passed (`Compiled successfully in 957ms`, `Finished TypeScript in 2.8s`, `Generating static pages (8/8) in 549ms`).
- Dev server probe (`next dev --port 3001`): `GET /`, `/review`, `/brief`, `/questions` returned HTTP `200`; `POST /api/analyze` returned HTTP `501` (`NOT_IMPLEMENTED`).
- Playwright E2E (`npx playwright test` across `desktop-chromium`, `mobile-chromium`, and viewports `375x812`, `390x844`, `768x1024`, `1024x768`, `1440x900`, `1920x1080`): 12 passed in 16.8s with 0 console/page errors and 0 horizontal overflow.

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
