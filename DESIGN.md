---
version: alpha
name: BriefReady Obsidian Amber
description: Dark precision workbench for evidence-backed client brief analysis and editorial document review.
---

# BriefReady Design System

## Overview

BriefReady pairs a disciplined dark engineering workbench inspired by Linear with calm, readable document surfaces inspired by Notion and focused ember-orange highlights. Surfaces separate content by tonal contrast and crisp 1px structural borders rather than heavy shadows or glowing gradients. Every status signal uses color together with iconography and text so evidence verification remains unmistakable and WCAG AA accessible.

## Colors

The palette is anchored in obsidian dark surfaces (`#0A0A0A` canvas, `#141414` elevated cards), high-contrast crisp neutral ink (`#F5F5F5` primary, `#A1A1AA` secondary), subtle structural hairline borders (`#27272A`), and a single calibrated ember-orange accent (`#FF6B35`) paired with dark ink (`#0A0A0A`) for interactive primary buttons. Status tokens distinguish Confirmed, Unclear, and Missing requirements with accessible contrast against dark surfaces.

```yaml
colors:
  primary: "#FF6B35"
  on-primary: "#0A0A0A"
  secondary: "#A1A1AA"
  on-secondary: "#0A0A0A"
  surface: "#0A0A0A"
  on-surface: "#F5F5F5"
  surface-container: "#141414"
  surface-container-elevated: "#1A1A1C"
  outline: "#27272A"
  outline-strong: "#3F3F46"
  confirmed: "#4ADE80"
  confirmed-surface: "#0D2818"
  unclear: "#FBBF24"
  unclear-surface: "#2A1E08"
  missing: "#F87171"
  missing-surface: "#2B1111"
  error: "#F87171"
```

## Typography

BriefReady uses two Google Fonts via `next/font/google`: **Space Grotesk** for display headings and geometric precision titles, and **Inter** for UI controls, body prose, evidence quotes, and tabular counts (`font-variant-numeric: tabular-nums`).

```yaml
typography:
  headline-display:
    fontFamily: Space Grotesk
    fontSize: 48px
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: -0.03em
  headline-lg:
    fontFamily: Space Grotesk
    fontSize: 28px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.02em
  body-md:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.6
  body-sm:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
  label-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.4
```

## Layout & Spacing

A responsive container grid with generous breathing room in the intake and document editor views, and a tight split-screen workbench in the evidence review workspace.

```yaml
spacing:
  base: 16px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 48px
  gutter: 24px
  margin: 24px
```

## Elevation & Depth

Hierarchy relies on tonal surface stepping (`#0A0A0A` canvas to `#141414` cards) and hairline `1px` borders (`#27272A`) instead of blurred drop shadows or heavy glassmorphism.

## Shapes

Sharp technical geometry with subtle rounding so cards, inputs, and status indicators feel crisp and engineered.

```yaml
rounded:
  sm: 6px
  md: 8px
  lg: 12px
  full: 9999px
```

## Motion & Micro-interaction

Motion is restrained, non-blocking, and hardware-accelerated (`transform`, `opacity`). Essential content remains visible at rest without waiting for JS animation initialization, and `@media (prefers-reduced-motion: reduce)` disables non-essential motion.

```yaml
motion:
  state-change:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, transparent, and conservative. Never present AI extraction as guaranteed truth or finalized contract terms.
- **Capitalization:** Sentence case across navigation, headings, buttons, and status badges.
- **Terminology:** Distinguish "Confirmed", "Unclear", and "Missing" requirements; distinguish "Client stated" evidence from "User edited" or "User added" notes.
- **Status cues:** Always pair status color with an icon and clear text label.

## Components

Component primitives live in `@components/ui/button.tsx`, `@components/ui/card.tsx`, `@components/ui/badge.tsx`, and `@components/ui/textarea.tsx`.

```yaml
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    padding: 12px
  card-surface:
    backgroundColor: "{colors.surface-container}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: 24px
  input-textarea:
    backgroundColor: "{colors.surface-container}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.md}"
    padding: 12px
  focus-outline:
    backgroundColor: "{colors.outline-strong}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.sm}"
    padding: 4px
  status-confirmed:
    backgroundColor: "{colors.confirmed-surface}"
    textColor: "{colors.confirmed}"
    rounded: "{rounded.full}"
    padding: 4px
  status-unclear:
    backgroundColor: "{colors.unclear-surface}"
    textColor: "{colors.unclear}"
    rounded: "{rounded.full}"
    padding: 4px
  status-missing:
    backgroundColor: "{colors.missing-surface}"
    textColor: "{colors.missing}"
    rounded: "{rounded.full}"
    padding: 4px
```

## Do's and Don'ts

- Do maintain at least 4.5:1 contrast for body text and 3:1 for focus rings and interactive boundaries.
- Do pair Confirmed (green), Unclear (amber), and Missing (red) colors with icons and text labels.
- Don't use `#FF6B35` with white text for small body buttons; pair `#FF6B35` surfaces with `#0A0A0A` ink for high contrast.
- Don't introduce continuous background animations inside the evidence review workspace.
