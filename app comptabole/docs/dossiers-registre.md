# Le registre : the dossiers list and the Collectes section

The user chose « Le registre » on 2026-12-08, from prototype `prototypes/m-portefeuille.html`, direction 2. It covers the dossiers list (`/dossiers`) and the Collectes section of a client file (`/dossiers/:societeId/collectes`). The language is the casier one (`casier-de-tri.md`): `--cs-*` tokens only. The UI copy is in French; this document is in English.

## Files

- **List page:** `src/pages/dossiers/PortefeuilleDossiers.tsx` (`DossiersPage`).
- **Collectes section:** `src/pages/dossiers/SectionCollectes.tsx`.
- **Styles:** `src/pages/dossiers/registre.css` (`.rg-*` for the list, `.rc-*` for the calendar).
- **Models:** `src/lib/dossier/portefeuille.ts` (`usePortefeuille`, levels, next due date) and `src/lib/dossier/calendrier.ts` (the year calendar), tested in `dossier.test.ts` and `calendrier.test.ts`.
- **Page tests:** `src/pages/dossiers/dossiers.test.tsx` (tabs, search, calendar, detail, axe).

## The register (`/dossiers`)

- **Binding and title:** a leather binding on the left, h1 « Le registre des dossiers », and a search on the company name or code (« Chercher un client », ignores accents).
- **Tabs on the right edge:** Tous, En retard, À traiter, En cours, À jour, each with its count (`aria-pressed`).
- **Table:** the shared `DataTable`, restyled under `.rg-table`. Columns:
  - Client (link to the file);
  - État (stamp);
  - Collectes ouvertes (the circuit: with the client, to validate, to correct);
  - Retard in days;
  - Prochaine échéance;
  - Tâches;
  - Activité.
  - The most urgent row comes first. A click on a row opens the file.
- **Below 1024 px:** the table is replaced by one card per file (`ul.rg-fiches`), with no horizontal scroll.
- **States:** loading, error with « Réessayer », and an empty result for each tab or search.

## The calendar (Collectes section)

- **Years:** one button per year that has collectes, the most recent first, plus a summary (« N collectes en 2026 : N closes, N ouvertes »).
- **Twelve months:** `ol.rc-cal`. Each month holds its collectes as folds; an empty past month reads « Pas de collecte », an empty future month « Pas encore demandée ».
  - A collecte goes into a month when its period is an ISO month or a French month name with the year.
  - Any other period goes into « Autres périodes ».
  - Archived collectes are excluded.
- **Fold:** colour and text give the stage (with the client, to validate, to correct, validated) plus the received tables and the due date. Its accessible name spells all of it out.
- **Detail** (`#rc-detail`, live region): stage, progress, due date (« N jours de retard », « Échéance le 15 déc., dans 7 jours »), last reminder, and one action:
  - « Examiner les tableaux » for a collecte to validate;
  - « Relancer le client » for a late collecte with the client or to correct, only for a cabinet manager (`canManageCollaborateurs`), which is the server rule of `POST /collectes/:id/relance`;
  - « Ouvrir la collecte » otherwise.
- **Creation:** « Nouvelle collecte » for internal staff (`isCollaborateur`) opens the existing `CollecteFormDrawer`.

## Rules

- **Data:** routes, guards and scope are unchanged. Data comes from the portfolio and the collectes store only, with no request per company.
- **Colour is never alone:** stamps, circuits and folds all carry text.
- **The old « Exercice » month band** is not used here (it stays in the Collectes module only).
