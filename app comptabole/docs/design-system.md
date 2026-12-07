# CamConsult design system

The canonical guide for UI work in `app comptabole/`. The art direction (why) lives in [`direction-artistique.md`](direction-artistique.md). This file covers the how.

## Sources of truth

| What | Where |
|---|---|
| Colour, font, radius and motion tokens, plus the four palettes | `src/index.css` (`:root`, `[data-theme="…"]`) |
| Tailwind mapping of the tokens | `tailwind.config.js` |
| Palette registry, persistence and application | `src/lib/theme.ts`, `public/theme-init.js` |
| Navigation shell | `src/components/layout/shell/` |
| Navigation data, permission filtering, counters | `src/components/layout/sidebar/` (`navigation.ts`, `useNavigationGroups.ts`, `useCompteursMenu.ts`) |
| Primitives (shadcn/Radix) | `src/components/ui/` |
| Ledger/business components | `src/components/ledger/`, `src/components/common/` |

## Colour tokens

Every token is an HSL triplet used as `hsl(var(--token))` in CSS, or as a Tailwind colour (`bg-primary`, `text-muted-foreground/80`).

| Role | Tokens |
|---|---|
| Surfaces | `background`, `card`, `popover`, `muted`, `secondary`, `ivoire` (warm neutral: total rows, toolbars, insets), `sheet` (page paper) |
| Text | `foreground`, `foreground-soft`, `muted-foreground`, `faint` (lightest text, still AA ≥ 4.5:1 on card and muted) |
| Brand | `primary` (ink), `accent` (signal fill), `accent-foreground`, `accent-ink` (signal as readable text) |
| Status | `success`, `warning`, `destructive`, `info` (+ `-foreground`). All four are AA as text on `card`, `muted` and `sheet` (warning sits at 30 % lightness for that reason) |
| Lines | `border`, `input`, `rule-strong` (every 5th ledger row), `ring` (focus) |
| Ink surfaces (Sommaire, cartouche) | `sidebar-background`, `sidebar-foreground`, `sidebar-muted`, `sidebar-primary`, `sidebar-accent`, `sidebar-border`, `sidebar-ring` |
| Charts | `chart-1` … `chart-5` |

Text contrast rules:

- Lighter text uses `text-faint`, never an opacity variant such as `text-muted-foreground/50`: opacity drops below 4.5:1 on paper.
- `accent` (the signal lime) is a fill only. As text or an icon on a light surface use `accent-ink` or `primary`.
- Ink (`primary` fill with `primary-foreground`) is reserved for the Sommaire, the cartouche, the main action and selected states. Panel and dialog headers are paper: `bg-muted` or `bg-card`, a bottom rule, a serif title in `foreground`.

Rule: no hex/rgb literal in components or stylesheets. A remaining literal is debt. List them with
`grep -rnoE "#[0-9A-Fa-f]{6}\b" src --include=*.tsx --include=*.css`. Exports (PDF/Excel in `src/lib`) keep literal hex on purpose, because those files never see CSS.

## Typography

| Use | Class / variable | Notes |
|---|---|---|
| Interface, body | `font-sans` / `--font-sans` | IBM Plex Sans, 13–14 px in dense views |
| Titles, module names, large figures | `font-display` (`font-serif` is an alias) | Source Serif 4, weights 500–600 |
| Codes, accounts, shortcuts | `font-mono` | IBM Plex Mono |
| Amounts | `tabular-nums`, right-aligned | format with `src/lib/amount.ts` |

## Spacing, radius, elevation

- 4 px spacing scale (Tailwind default). Dense tables: 8–12 px cell padding.
- Radius, all derived from `--radius` (6 px): `rounded-sm` 2 px, `rounded-md` 4 px, `rounded-lg` 6 px (inputs, buttons), `rounded-xl` 10 px (cards, tables), `rounded-2xl` 12 px (dialogs, sheets), `rounded-3xl` 14 px. Pills use `rounded-full`. In CSS write `calc(var(--radius) + 4px)` rather than a pixel value.
- Elevation: `shadow-card` (resting), `shadow-card-hover`, `shadow-pop` (menus, dialogs). All of them are tinted by the ink.

## Motion

`duration-rapide` (120 ms), `duration` (200 ms), `duration-lente` (280 ms). The default easing is `--courbe`. All motion tokens become 0 under `prefers-reduced-motion`. Only animate opacity on the module container: a transform would trap `position: fixed` children.

## Navigation shell

- `Sommaire` is a Radix dialog: it manages focus and Escape, uses roving arrows between modules (`raccourcis.ts`), and a skip link sits before it. It sits on top of the module, so nothing is lost when it opens.
- `ShellEntete` is the in-page header (no full-width bar). Below 1024 px it shows the module name instead of the company tabs.
- `CompteMenu` holds account, security, the palette choice and logout.
- Escape opens the Sommaire only through `echapOuvreSommaire()`, which yields to dialogs, menus, listboxes and inputs.

## Forms

- Every field goes through `Field` (`src/components/ui/field.tsx`): visible label, short `hint`, `error` under the field, `required` / `optional`. It sets `id`, `aria-describedby`, `aria-invalid` and `aria-required` on the control, so never write a bare `<Label>` without `htmlFor`.
- The child is one control that forwards those attributes: `Input`, `Textarea`, or a Radix `Select` (the attributes go to its `SelectTrigger`). Keep companions such as a `<datalist>` outside the `Field`.
- A title over a list of checkboxes or rows is not a label: use a heading (`<p id>` styled like the label) and `aria-labelledby` / `role="group"` on the list.
- A message that must be announced while the user types (amount over a limit, for example) keeps `role="alert"` next to the field instead of going through `error`.
- Save flows await the server, keep the dialog open on failure with the error inline, and disable the submit button while sending.

## Component checklist

Each data view handles loading (skeleton keeps the shape), empty (with a useful action), error (with retry), long text and negative values. Focus stays visible (`ring`), and every interactive element is reachable by keyboard. UI copy is French, written in sentence case.
