# Accueil « domaines et cartes »

The first page after login for cabinet accounts (`/`). The UI copy is in French; this document is in English.

## Files

- Page: `src/pages/accueil/AccueilModules.tsx`, with its styles in `accueil-modules.css`.
- Pure rules: `src/lib/accueil/piles.ts`, tested in `piles.test.ts`. This covers domains (`pilesAccueil`) and search.
- Previous cabinet dashboard: `/tableau-de-bord` (`AccueilCabinet`). It is guarded by `RequireEquipe`, and the "Tableau de bord" card leads to it.
- Company accounts (`societe_employe`): `/` still shows their own dashboard (`TableauSociete`).

## Data and permissions

- **Modules:** one domain per navigation group, one card per visible module. The list comes from `useNavigationGroups()`, which is the same `visibleNavigation` filter as the Sommaire. The home page never widens what a user can see. The backend guards are unchanged.
- **Counters:** they come from `useCompteursMenu()` (open tasks, collectes to review, unread messages). The values are already in the bootstrap stores, so the page sends no extra request and none per société.
- The page has no priority cards and no pinned cards ("Mes cartes"). The `prioritesDuJour` and `mesCartes` helpers in `piles.ts` are no longer used by the page.

## Behaviour

- **Header:** the original left header (date and greeting), then a framed search bar.
- **Domains:** every domain is shown at once, as a column with a centered title and its module count. The cards hold the module name only, centered (the description is the link's `title`). A blue counter sits in the card's top-right corner when the module has something waiting.
- **Keyboard:** keys `1`–`9` bring a domain into view. `/` or any letter focuses the search, and `Échap` clears it. The page handles `Échap` before the shell, so the Sommaire does not open.
- **Search:** the matching cards come from every domain. Accents are ignored. A live line gives the number of modules found.
- **Opening a card:** a veil grows from the card, then the module route loads. Ctrl-click and middle-click keep the native link behaviour.
- **Corner:** an ink plate (`data-tour="accueil-coin"`) keeps the casier tools (`OutilsCasier`, see `casier-de-tri.md`): société, help, mail, account.
- **Tour:** the accueil tour (version 3) has three steps: the corner, the search and the domains.

## Design

- **Colours:**
  - the table uses each palette's ink family (`--sidebar-*` tokens);
  - the cards use `--card`.
  - No colour is specific to this page, so every palette in `src/lib/theme.ts` stays legible.
- **Motion:**
  - one load sequence (the date card, then the domains);
  - motion that answers user actions (card hover, opening veil).
  - All of it is disabled under `prefers-reduced-motion`.
- **Responsive:**
  - **Desktop (≥ 1024 px):** the home fits the window height and the page never scrolls.
    - Card heights are set with `clamp()` on `vh`, and shrink further on short screens (height ≤ 760 px).
  - **Phone (≤ 640 px):** one domain per screen, in a strip that snaps sideways. Previous/next buttons sit beside the title, dots below. Cards are in two columns, and the search placeholder is shortened.
  - **Tablet (641–1023 px):** domains wrap; the page scrolls vertically.
  - **Touch screens:** no hover peek.
  - **Page width:** the page itself never scrolls horizontally.

The interactive prototype lives in `prototypes/` (`b-eventail.html`). It is not part of the build.
