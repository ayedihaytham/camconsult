# Dossiers clients : « le répertoire » (`/dossiers`, `/dossiers/:societeId`)

Chosen on 2026-12-10 from `prototypes/w-dossiers.html`, direction 2. It replaces « le registre » (dossiers list) and « la case du
client » (client file), both in the rejected casier look. The pages sit on the card table (`tapis.css` tokens, `CoinTable`, no casier
bar). The UI copy is in French; this document is in English.

## Files

- **Frame:** `src/pages/dossiers/Repertoire.tsx` (`CadreRepertoire`): the client index on the left, the right side given as children.
- **List page:** `src/pages/dossiers/PortefeuilleDossiers.tsx` (`DossiersPage`): index plus an invitation to choose a client.
- **Client file:** `src/pages/dossiers/EspaceDossier.tsx`: white page (code, name, state, what presses, contact sheet, open section)
  and the section tabs (« intercalaires ») on its edge.
- **Overview:** `src/pages/dossiers/VueDossier.tsx`. **Collectes section:** `src/pages/dossiers/SectionCollectes.tsx`.
- **Styles:** `src/pages/dossiers/repertoire.css` (`.rp-*`).
- **Models:** `src/lib/dossier/repertoire.ts` (index entries and grouping, tested), `caseClient.ts` (folds, actions, tasks, order),
  `portefeuille.ts`, `calendrier.ts`, `sections.ts`. No request per company.

## The index

- Title « Les dossiers » (h1 on `/dossiers`, h2 inside a file), search on name or code (ignores accents), and « Par urgence » /
  « De A à Z ».
- By urgency: groups En retard, À traiter, En cours, À jour (empty groups hidden), in the dashboard order. A to Z: one group per initial.
- Each entry: a state dot, the name, one line (the most pressing collecte and why, else open tasks, else « Rien d'attendu »), the worst
  delay in days. Its accessible name spells the state.
- Inside a file, the current client is marked (`aria-current="page"`); switching client keeps the open section (`cheminPourSociete`).

## The client file

- Header: code block, name (h1), state with delay, the most pressing collecte. Then the sheet: address, telephone, e-mail, RNE, TVA
  (only what exists).
- Tabs: one per visible section (`useSectionsDossier`, unchanged rules). « Vue d'ensemble » carries the number to handle (red),
  « Collectes » the number of open collectes.
- Overview: « À faire par le cabinet » (Relancer, Examiner, Suivre: each links to the collecte), « Collectes ouvertes » (state,
  progress bar, reason), « Tâches ouvertes » (with « Toutes les tâches » except for company accounts).
- Collectes section: years, summary, twelve months in a grid, « Autres périodes », the chosen collecte's detail with its action
  (examine, remind the client for managers only — same rule as `POST /collectes/:id/relance` — or open). « Nouvelle collecte »
  (internal staff) opens the new-envelope card (`NouvelleEnveloppe`) and then the collecte.
- Other sections render their module pages unchanged inside the white page until each is redone.

## Rules

- Routes, guards and scope unchanged. An unknown or out-of-scope file shows « Dossier introuvable »; an unknown section redirects to
  the overview.
- Below 1024 px: `/dossiers` shows the index only; a file shows the page only, with « Répertoire » to go back, and the tabs become a
  horizontal strip above the page.
- Colour is never alone: dots, badges and states all have text or an accessible name.
- Print: index and tabs are hidden.
