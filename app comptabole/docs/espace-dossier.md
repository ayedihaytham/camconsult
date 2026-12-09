# Espace d'un dossier client : la case du client

The workspace of one client file lives at `/dossiers/:societeId` and its sections at `/dossiers/:societeId/<section>`. The user chose it on 2026-12-08, from prototype `prototypes/k-dossier.html`, direction 3. It is the dashboard cubby (`tableau-de-bord.md`), enlarged to the whole page, in the same casier language (`casier-de-tri.md`). The UI copy is in French; this document is in English.

## Files

- **Frame:** `src/pages/dossiers/EspaceDossier.tsx`.
- **Overview:** `src/pages/dossiers/VueDossier.tsx`.
- **Styles:** `src/pages/dossiers/espace-dossier.css`, using the `--cs-*` tokens.
- **View model:** `src/lib/dossier/caseClient.ts` (`construireCaseClient`), tested in `caseClient.test.ts`. It reuses `construireTableauDeBord`, so a cubby, a fold, a delay and the parapheur follow exactly the dashboard's rules.
- **Sections and visibility:** `src/lib/dossier/sections.ts` and `useSectionsDossier()`. Both are unchanged.
- **Page tests:** `src/pages/dossiers/dossiers.test.tsx`.
- The portfolio page (`/dossiers`) and the Collectes section are « le registre », documented in [dossiers-registre.md](dossiers-registre.md).

## Data

- **Sources:** the portfolio (`usePortefeuille()`, already filtered with `canSeeSociete`), the collectes list and the bootstrap tasks. There is no request per company.
- **Outlet context:** `ContexteDossier` gives the sections `{ societe, resume, vue }`.

## Layout

- **The cabinet column** (≥ 1024 px, sticky):
  - a link to `/dossiers` with the number of files, and a search field (ignores accents);
  - one small cubby per file, in the dashboard order: most urgent first, up-to-date files last;
  - each small cubby shows up to four coloured folds and the worst delay in days;
  - the open file's cubby is inked and pulled out.
  - Changing file keeps the open section (`cheminPourSociete`).
- **Below 1024 px:** the column is replaced by « Case précédente » and « Case suivante », in the same order.
- **The plate:**
  - the client name in Big Shoulders;
  - the address, telephone and e-mail;
  - a rotated stamp with the state (`LIBELLE_NIVEAU`), plus « jusqu'à N jours » when a collecte is late;
  - Code, RNE and TVA.
- **The archive boxes:** one dark box per visible section, with a handle.
  - The open section's box is kraft and pulled out. The sheet of the open section (`Outlet`) opens below it.
  - The overview box carries « N à traiter » (red when a collecte is late). The Collectes box carries the number of open collectes.
- **Overview:**
  - **Les plis du dossier:** one card per open collecte.
    - Colours: kraft when the collecte is with the client, pale red when late, pale blue when to validate or correct.
    - Each card shows the reason ("En retard de 12 jours", "Transmise hier"…), a progress bar of received tables (`collectionProgress`) and a red stamp with the delay.
    - A link leads to every collecte of the file.
  - **Les fiches du dossier:** the file's open tasks, whoever they are assigned to, as bristol cards. The left bar is red for « À faire » and blue for « En cours ».
    - « Toutes les tâches » links to `/taches`. It is hidden from company accounts.
  - **Le parapheur du dossier** (leather): what the cabinet must handle, most urgent first.
    - « Relancer » for a late collecte, « Examiner » for one to validate, « Suivre » for one sent back.
    - Each link has an accessible name that includes the collecte.
- **Order below 1100 px:** folds, cards, then parapheur.

## Rules

- **Access:** routes, guards and section visibility are unchanged. An unknown or out-of-scope file shows « Dossier introuvable ». An unknown section redirects to the overview.
- **Colour is never alone:** each small cubby's accessible name spells out the state, open collectes and worst delay; the stamp and the box badges are text.
- **Motion:** boxes slide 8 px on hover, and the current small cubby moves 8 px. Both are disabled under `prefers-reduced-motion`.
- **Print:** column, neighbour links and boxes are hidden.
