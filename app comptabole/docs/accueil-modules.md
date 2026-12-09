# Accueil « piles de cartes »

The first page after login for cabinet accounts (`/`). The UI copy is in French; this document is in English.

## Files

- Page: `src/pages/accueil/AccueilModules.tsx`, with its styles in `accueil-modules.css`.
- Pure rules: `src/lib/accueil/piles.ts`, tested in `piles.test.ts`. This covers piles, search, priorities and saved cards.
- Previous cabinet dashboard: `/tableau-de-bord` (`AccueilCabinet`). It is guarded by `RequireEquipe`, and the "Tableau de bord" card leads to it.
- Company accounts (`societe_employe`): `/` still shows their own dashboard (`TableauSociete`).

## Data and permissions

- **Modules:** one pile per navigation domain, one card per visible module. The list comes from `useNavigationGroups()`, which is the same `visibleNavigation` filter as the Sommaire. The home page never widens what a user can see. The backend guards are unchanged.
- **Counters:** they come from `useCompteursMenu()` (open tasks, collectes to review, unread messages). The values are already in the bootstrap stores, so the page sends no extra request and none per société.
- **Mes cartes:** the saved routes live in `localStorage`, under `camconsult:accueil:mes-cartes:<account>`. When read back, the list is filtered against the visible modules.

## Behaviour

- **Header:**
  - the date as a card;
  - the greeting;
  - up to three priority cards (tasks, messages, collectes), fanned out like a hand;
  - a search line.
- **Opening a pile:** a pile opens on click or with keys `1`–`9`.
  - The piles shrink into a band that sticks to the top of the shell's scroll area. The shell scrolls an inner container, not the window.
  - The page scrolls down to the table, then deals the cards.
- **Gathering:** `Échap`, "Ramasser" or a second click on the active pile gathers the cards and scrolls back up. The page handles `Échap` before the shell, so the Sommaire does not open.
- **Search:** typing a letter anywhere focuses the search. The matching cards come from every pile. Accents are ignored.
- **Opening a card:** the card grows until it covers the scroll area, then the module route loads. Ctrl-click and middle-click keep the native link behaviour.
- **Shell:**
  - the shell's exercise band is hidden on this page, via `ajusterBandeauIntegre`;
  - the Sommaire no longer opens by itself over this home. It still does so once per session for company accounts;
  - the home has no top bar. An ink plate in the corner keeps the drawer handle (Sommaire) and the casier tools (`OutilsCasier`, see `casier-de-tri.md`). Modules use the casier bar, whose « Accueil » label returns here.

## Design

- **Colours:**
  - the table uses each palette's ink family (`--sidebar-*` tokens);
  - the cards use `--card`.
  - No colour is specific to this page, so every palette in `src/lib/theme.ts` stays legible.
- **Motion:**
  - one load sequence (the date card, then the priority cards);
  - motion that answers user actions (deal, gather, lock, open).
  - All of it is disabled under `prefers-reduced-motion`.
- **Responsive:**
  - **Desktop (≥ 1024 px):** the home fits the window height and the page never scrolls.
    - Heights are set in `vh`.
    - Only the table scrolls inside itself once a pile is dealt; dealing resets it to the top.
  - **Phone (≤ 640 px):** piles in a strip that scrolls sideways; cards in one column.
  - **Tablet (641–1023 px):** five piles on one row; cards in 2–3 columns.
  - **Touch screens:** no hover peek.
  - **Page width:** the page itself never scrolls horizontally.

The interactive prototype lives in `prototypes/` (`b-eventail.html`). It is not part of the build.
