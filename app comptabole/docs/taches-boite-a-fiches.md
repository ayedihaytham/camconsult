# Mes tâches, sur la table de l'accueil

`/taches` (« Mes tâches », « Les tâches de l'équipe », « Les tâches de vos
délégués » depending on the role). Chosen 2026-12-09 from
`prototypes/o-refonte.jsx`; it replaces the earlier « boîte à fiches » look but
keeps its view model and every rule. Same table as the dashboard
(`src/components/layout/tapis/`). UI copy in French; this document in English.

**Cabinet only (2026-12-20).** Tasks are internal to the cabinet. The admin
assigns them to the responsable des collaborateurs or to a collaborateur; the
responsable des collaborateurs assigns them to collaborateurs. No société
account (responsable or délégué) creates, sees or receives a task: the server
returns none to them, refuses `POST`/`PATCH` (403) and only accepts cabinet
assignees (`peutRecevoir` in `server/routes/taches.js`). Former société tasks
(`origine = 'societe'`) stay untouched in the database but are no longer served
(404 on `PATCH`/`DELETE`). Mentions of the société circuit below are historical.
The page uses the AT « verre continu » look (glass composer, preview, cards and
dialog), like Messagerie and the Collectes rows.

## Layout

- Header: title by role, the counts (« 3 tâches à faire, 1 en cours, 4
  terminées »), Excel export of the filtered tasks.
- **Add line** (managers only: `canManageCollaborateurs` or responsable de
  société): a title, the société (locked for a responsable de société), Enter.
  « Détails » unfolds the same line in place with the rest of the task:
  précisions, « Confiée à » (team, or the délégués for a responsable de société),
  module, planned dates (paired, with one-week / two-week / one-month shortcuts
  and a summary; an invalid pair disables « Créer »). There is no separate
  creation form on this page any more (2026-12-09); `?nouvelle=1` unfolds the
  line and focuses the title. The full form (`TacheFormSheet`) is kept for
  « Modifier » and for Messagerie.
- **Three piles** (a tablist): À faire, En cours, Terminées, with counts after
  filters. The page opens on « En cours » when it is not empty.
- Filters: person (`canManageCollaborateurs`), société (hidden when a société is
  active or locked), origin (cabinet/société, when company tasks are visible),
  accent-insensitive search, « Tout afficher ».
- **Cards**, self-contained (no detail panel: it only repeated the card,
  removed 2026-12-09 at the user's request): the société as a link that
  chooses it (`lienSociete`, as the top bar does), the title, the whole description (never cut), the « Tâche de la
  société » badge, module, planned dates, assignee initials (managers), last
  activity, and the one gesture `actionTache` gives (Commencer, Terminer,
  Rouvrir) when `peutChangerStatut` allows it. Visible buttons (`GestesVisibles`)
  give « Remettre à faire » when allowed, and « Modifier » / « Supprimer » for
  the side that owns the task; they are absent when nothing is allowed, so a
  company task seen by the cabinet is read-only. « Modifier » opens the full
  form. Only twelve finished tasks show before « Afficher les autres ».
- After a status change, the toast offers « Annuler » only when going back is
  itself allowed.
- `?nouvelle=1` still opens the creation form; deletion keeps its confirmation.

## Rules

- Statuses are only `a_faire`, `en_cours`, `termine`. No priority, no deadline;
  planned dates are optional and never shown as due dates.
- The page never offers a gesture the server would refuse, and the server stays
  the only judge.

## Code

- View model: [boiteAFiches.ts](../src/lib/taches/boiteAFiches.ts)
  (`construireFiches`, `chercherFiches`, `rangerFiches`), tested in
  `boiteAFiches.test.ts`.
- Page: [TachesPage.tsx](../src/pages/taches/TachesPage.tsx) and
  [taches.css](../src/pages/taches/taches.css), tested in `TachesPage.test.tsx`
  (piles, card gesture, card menu, delete confirmation, read-only company task, collaborator
  rights, add line and its details, search, axe).
- Form: [TacheFormSheet.tsx](../src/pages/taches/TacheFormSheet.tsx), a white
  card on the table ([tache-fiche.css](../src/pages/taches/tache-fiche.css)),
  also opened from Messagerie. Same fields and rules as before; below 640 px it
  rises from the bottom. Tested in `TacheFormSheet.test.tsx`.

## Data and authorization (unchanged)

Tasks stay in the shared bootstrap-backed `useData` store; no second store and
no per-company fetch. Planned dates are validated by
[taskPlanning.js](../shared/taskPlanning.js) on both sides: both empty, or both
valid with finish on or after start. The server
([taches.js](../server/routes/taches.js)) remains the only authority on origin,
scope and status transitions; the page only hides gestures it would refuse.
- L'export Excel est masqué depuis le 28/12/2026 (`EXPORT_EXCEL` dans `TachesPage.tsx`).

## Version simplifiée (28/12/2026, fait foi sur ce qui précède)

- En-tête : le titre et « Filtrer » (collaborateur, société, origine, échéance, tri). Plus de bandeau de totaux ni de carte en trois étapes.
- Ajout sur une ligne : intitulé, société, « Pour qui », « Date », « Ajouter » ; « Ajouter des précisions » à la demande.
- Trois onglets avec leur nombre, et la recherche.
- Ordinateur : une carte par tâche. Téléphone (< 768 px) : une ligne par tâche, qu'on touche pour la déplier ; « Nouvelle tâche » ouvre la
  saisie dans un panneau en bas de l'écran.
