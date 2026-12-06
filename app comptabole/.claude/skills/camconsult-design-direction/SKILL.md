---
name: camconsult-design-direction
description: Sets the art direction and design tokens for CamConsult (an accounting-firm platform). Use before any new screen, component or theme change, to avoid the generic AI aesthetic.
---

# CamConsult: art direction and tokens

UI copy stays in French (see `AGENTS.md`); this guide is in English only.

## When to use it
Before creating or restyling a screen, a component or a theme. Combine it with the `frontend-design` skill if it is installed.

## Step 1: choose one direction, in writing
If `docs/direction-artistique.md` does not exist, propose 3 directions and wait for the user's choice. Each direction states: palette, type pairing, grid logic, motion, and why it suits an accounting firm (trust, precision, density). Write the chosen direction to `docs/direction-artistique.md`. After that, do not contradict it.

Existing starting point to push further: midnight navy, gold, serif headings, general-ledger rigour.

## Step 2: centralised tokens
All styling goes through a single theme source (CSS variables or framework config). In this repo: `src/index.css` (CSS variables) and `tailwind.config.js`.
- colours: background, surface, text, muted text, border, accent, success, warning, error (+ dark variants if dark mode is planned);
- typography: heading family, body family, figures family (tabular), size scale, line heights;
- spacing (4 px scale), radii (few values, not "rounded everywhere"), shadows (rare), motion durations and easings.

Rule: no hard-coded colour, size or duration inside a component. Changing theme = changing tokens.

## Step 3: forbidden
- Inter, Roboto, Arial or the system font as the default choice.
- Purple or blue-violet gradients, gratuitous "glass" effects.
- Identical white cards with soft shadows everywhere; uniform KPI grids.
- Icons inside coloured blobs with no function.
- Decorative animation, bounces, parallax.
- Emojis used as icons.

## Step 4: expected
- Strong typographic hierarchy: clear contrast between title, subtitle, label and value.
- Labels in small caps or letter-spaced, values large.
- Motion explains a change of context (opening a module, sorting, a panel appearing). Short durations (120–280 ms). Respect `prefers-reduced-motion`.
- Empty, loading and error states drawn with the same care as the normal state; copy in French, professional tone.
- AA contrast minimum, visible focus, full keyboard navigation.

## Final check
Before handing back, verify: no hard-coded values, direction respected, nothing forbidden present, empty/loading/error states handled.
