# Direction artistique — « Registre »

Chosen on 2026-12-06. The user asked for a radical departure from the previous navy/gold palette, plus alternative palettes they can switch between. The direction below is the reference for every new screen. Do not contradict it. Change the tokens instead of adding one-off colours.

## Idea

The cabinet's own world: the green-ruled accounting registers, the highlighter accountants run over a statement, and the precision of a ledger. Calm ink on paper, with one sharp signal colour for the thing you must act on.

## Palettes (tokens in `src/index.css`, registry in `src/lib/theme.ts`)

| Palette | Ink (primary) | Paper (sheet) | Signal (accent) | Character |
|---|---|---|---|---|
| **Registre** (default) | bottle green `#123A31` | sage-grey paper `#EEF2EC` | highlighter lime `#D3EB5E` | ledger, precise, distinctive |
| Graphite | graphite `#1F262E` | cool grey `#F1F2F4` | cobalt `#3F5FE6` | most neutral, console-like |
| Bordeaux | wine `#5C1A27` | warm grey `#F4F2F1` | ochre `#E2AC4E` | warm, notarial |
| Marine | navy `#0B2545` | blue-grey `#EDF2FA` | gold `#E8A93F` | the cabinet's historical identity |

Users switch palettes from the Sommaire footer or the account menu (« Palette de couleurs »). The choice is stored per browser (`localStorage["cabinet-theme"]`) and applied before first paint by `public/theme-init.js`.

Rules:
- The signal colour fills the main action, a selection or a counter. It never colours body text. Use `accent-ink` when an accent-coloured word must be read on paper.
- Status colours (`success`, `warning`, `destructive`, `info`) always come with a label or icon.
- Shadows are rare and tinted by the ink (`shadow-card`, `shadow-pop`). Never use a neutral grey shadow.

## Typography

- **IBM Plex Sans** (variable), for the interface and body text. It has engineered letterforms and true tabular figures (`tabular-nums`).
- **Source Serif 4** (variable, optical sizes), for page titles, module names in the Sommaire, and large KPI figures. This is the ledger heritage.
- **IBM Plex Mono**, for codes, account numbers and keyboard shortcuts.

All three are self-hosted (`@fontsource`), with no third-party requests. Families are only referenced through `var(--font-sans | --font-display | --font-mono)`, or the Tailwind `font-sans | font-display | font-mono` classes.

## Layout and navigation

- The **Sommaire** opens on the cabinet's **client register** (left): a large search field ("Ouvrir le dossier d'un client…", Enter opens the first match), then the files that need action, with their reason written out, then the other clients. A file in arrears gets the **highlighter**: a lime band drawn behind its name when the Sommaire opens (the one orchestrated motion). A file needing an action gets a lime underline. The state is always written too. Modules sit on the right as a compact index grouped by domain, with live counters but no numbers or descriptions; "Aller à…" keeps the descriptions. A company account sees only its modules.
- The **cabinet home** leads with one portfolio bar split by file state (no grid of identical figure tiles). Its legend filters the portfolio below it.
- No sidebar. Since 2026-12-07 the modules sit under the **casier de tri** bar (`BarreCasier`, chosen by the user; see `casier-de-tri.md`). From left to right: a drawer handle that opens the Sommaire, a label holder (Accueil, Retour on a detail page, the open module), a label-maker search (« Piocher », `/` from anywhere), and the tools (active company, help, Courrier, account). Its steel, kraft and red-stamp tokens (`--cs-*`) are fixed and do not follow the palettes.
- The cabinet home (`/`) has no bar. An ink plate in its corner keeps the drawer handle and the same tools.
- `Escape` opens the Sommaire (unless a dialog, a menu or an input needs it). `Ctrl/⌘ K` opens « Aller à… ».

## Motion

Motion explains a change of context only: the Sommaire opening (200 ms fade and slide), a module appearing (280 ms fade), and dialogs. Durations and easings are tokens (`--duree-*`, `--courbe`), and all of them drop to 0 under `prefers-reduced-motion`.

## Forbidden

Inter/Roboto/Arial as the default face, purple gradients, glass effects, grids of identical soft-shadow cards, decorative icon blobs, emojis as icons, bounces and parallax.
