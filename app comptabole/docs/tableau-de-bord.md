# Tableau de bord du cabinet, sur la table de l'accueil

The cabinet dashboard lives at `/tableau-de-bord`. The cabinet's first page after login (`/`) is the card-table home described in `accueil-modules.md`; the dashboard reuses its visual language: the dark ink table (`--sidebar-*` tokens), white rounded cards, Big Shoulders titles. That shared table is `src/components/layout/tapis/` (`tapis.css`, `CoinTable`, `JourTable`). Chosen 2026-12-09 from `prototypes/o-refonte.jsx`, which replaced the « casier de tri » look. The UI copy is in French; this document is in English.

## Files

- Page: `src/pages/tableauDeBord/TableauDeBord.tsx`, styles in `tableau-de-bord.css`, tests in `TableauDeBord.test.tsx`.
- View model: `src/lib/dashboard/tableauDeBord.ts` (`construireTableauDeBord`, `circuitLigne`), tested in `tableauDeBord.test.ts`. The page only displays this model.
- Route: inside `RequireEquipe` in `src/App.tsx`. The casier module bar is hidden on `/`, `/tableau-de-bord` and `/taches` (`PAGES_TABLE` in `AppLayout.tsx`); the table's corner (`CoinTable`) carries « Accueil » and the casier tools instead.
- Company accounts (`societe_employe`) get their own home on `/`: `TableauClient.tsx`, model `src/lib/dashboard/tableauClient.ts` (see below).

## Data

- Every value comes from data that is already loaded: the portfolio (`usePortefeuille()`, already filtered with `canSeeSociete`), the collectes list, the bootstrap tasks and the team (`useCollaborateurs()`). There is no request per company.
- `lignes`: one row per client (state, open collectes by circuit, worst delay, next deadline, « Suivi par » from `societesAssignees`, open tasks).
- `charge`: open cabinet tasks per team member, team view only (`employeId` empty or `canManageCollaborateurs`).
- A collecte waits for the cabinet when the client has transmitted at least one table (`attendLeCabinet` in `dashboardData.ts`, the same rule as the « à examiner » envelope in Collectes; without the table count, status `transmis` is enough): it counts as « à valider », never « en retard », even past its deadline (`portefeuille.ts` and `pliDeCollecte`). A `transmis` collecte with no table transmitted stays with the client. A client case or a row of « Les dossiers » opens that client's collectes (`lienCollectesSociete`, `/collectes?societe=:id`); Collectes also follows the société chosen in the top bar. Each person in the team load opens their tasks (`/taches?personne=:id`). On a fixed screen the card lists scroll rather than fade out. When a société is chosen in the top bar, the dashboard keeps only that dossier (its collectes, tasks and the people who follow it or hold one of its open tasks), and the header sentence starts with « <Société> seulement : ».
- `aRelancer`: overdue collectes still with the client (`brouillon`, `a_corriger`, the only ones the server relances), not already reminded today (`derniereRelanceLe`).
- `lignes` follow the same order as the cards: by état, worst delay first.
- Day counts come from dates, never from display text.

## Layout

- **Header**: the date card, the greeting with the first name, one sentence (« 2 dossiers en retard, 1 collecte à valider, 3 tâches ouvertes dans l'équipe. ») and the closing label.
- **À faire maintenant**: three cards.
  - *Dossiers en retard*: worst delay first. Admin and collaborator managers get « Relancer les N collectes », which calls `relanceNow` once per collecte (`POST /api/collectes/:id/relance`, server-checked); others read « Les relances partent du responsable. ». « Voir dans le tableau » filters the table on late files.
  - *Collectes à valider*: oldest first, « Examiner la plus ancienne ».
  - *Tâches*: team load bars, or my tasks in progress.
- **Les dossiers**: state filters, client search, then a dense table (one row opens the file). Below 768 px the table becomes a list of cards.
- **Fixed screen**: from 1024 × 680 px the page fits the viewport with no page scroll. Cards keep a fixed height with a fade instead of a scrollbar, and the table is **paginated to the available height** (`useLignesParPage`, row height 45 px) rather than scrolling inside its card. Smaller screens scroll normally.

## Company home (`TableauClient`)

- Greeting, one sentence about what the cabinet is waiting for, the société label.
- Cards: the most urgent collecte (sent back > late > to complete; « Reprendre » / « Compléter la collecte »), pieces requested, and Messagerie when `isAdmin || can("messagerie")`.
- « Vos collectes »: the twelve most recent non-archived collectes. Each tile shows its state as a labelled pill with an icon (never colour alone), the month, and `quand`: « Validée le … », « Transmise le … », « Renvoyée pour correction » or the deadline detail.
- The company account keeps the casier bar (its Sommaire); the table fills the height under it.

## States

- Loading: the sentence reads « Lecture des dossiers… » and counters show « … ».
- Load error: an alert with « Réessayer ».
- Every empty card and the empty table say what will appear there.

## Rules

- A state is never shown by colour alone: state pills carry their label, delays carry « N jours de retard » for screen readers, initials in « Suivi par » have full names in `sr-only`.
- Figures use tabular numerals.
- Motion: cards are dealt once on load (`tt-donne`); nothing else moves on its own. Disabled under `prefers-reduced-motion`.
- The four palettes of `src/lib/theme.ts` drive the table through tokens; no hard-coded table colour.

## Dropdowns on the card table

Pages on the card table use `ChoixTable` (`src/components/layout/tapis/ChoixTable.tsx`, Radix Select) instead of a native
`<select>`, whose open list takes the operating system's look. `ton="sombre"` for filters on the table, `ton="clair"` inside a
white card. Keep the label linked (`id` + `<label htmlFor>`, or `aria-label`).
