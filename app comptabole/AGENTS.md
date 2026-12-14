# Authenticated CamConsult Application

These instructions apply to everything under `app comptabole/`.

## Scope

- This is the authenticated accounting/cabinet-management application.
- Do not edit sibling `../camconsult/` for work scoped here.
- Preserve authentication, authorization, routes and data scope unless the user
  explicitly requests a behavior change.
- Read the root guidance and focused `/docs` files before broad discovery.

## Current stack

Frontend: React 18, Vite 6, TypeScript, React Router 6, Zustand, Tailwind CSS 3,
shadcn/Radix primitives, TanStack Table and Vitest.

Backend: Node.js, Express 4, PostgreSQL (`pg`) and REST endpoints under `/api`.

## Important paths

- Routes/bootstrap boundary: `src/App.tsx`
- Authentication: `src/store/auth.ts`
- Shared bootstrap data: `src/store/data.ts`
- Permissions: `src/hooks/usePermissions.ts`
- Domain types: `src/types/index.ts`
- API client: `src/lib/api.ts`
- Layout: `src/components/layout/AppLayout.tsx`
- Navigation shell (Sommaire, raccourcis, pioche search): `src/components/layout/shell/`
- Module bar and tools (« casier de tri »): `src/components/layout/casier/`
- Navigation data/permissions/counters: `src/components/layout/sidebar/`
- Theme tokens and palettes: `src/index.css`, `src/lib/theme.ts`
- Shared table: `src/components/common/DataTable.tsx`
- Collectes: `src/store/collectes.ts`
- Balances/AFFECTAT: `src/store/balances.ts`
- Stock: `src/store/stock.ts`
- Bordereaux: `src/store/bordereaux.ts`
- Journal: `src/store/journal.ts`
- Notes/immobilisations: `src/store/notes.ts`, `src/store/immobilisations.ts`
- Backend composition/routes: `server/index.js`, `server/routes/`
- Backend authorization: `server/auth.js`, `server/permissions.js`

## Routes

- `/login`: public login.
- `/`: Dashboard.
- `/societes`: societies.
- `/taches`: internal team only.
- `/collectes`, `/collectes/:id`: collection list/editor.
- `/stock`, `/stock/:societeId`: internal team only.
- `/etats-financiers` and `/etats-financiers/:societeId...`: internal team only.
- `/structuration`, `/messagerie`: authenticated.
- `/bordereaux`, `/employes`, `/parametres`, `/journal`, `/grille-affectat`:
  admin only.

Use React Router navigation. Keep guards in `src/components/auth/` and do not
weaken backend route protection to match a client-only UI decision.

## Domain invariants

### Tâches

Real statuses are only `a_faire`, `en_cours`, `termine`.

Do not invent review status, priority, percentage progress or a deadline field.
Task timestamps are creation/update/completion timestamps, not due dates.

### Collectes

Real statuses are `brouillon`, `transmis`, `valide`, `a_corriger`, `archive`.
Deadline/reminder fields include `echeance`, `derniereRelanceLe` and
`relanceCadenceJours`. Reuse the collection store and server rules.

### Messaging

`src/store/data.ts` is authoritative for conversations, unread totals, presence,
message refresh, mark-read and message status. Reuse `useConversations` and the
existing message/conversation endpoints. Do not create a second messaging store
or calculate an incompatible unread count.

### Tables

Reuse `src/components/common/DataTable.tsx`, existing table primitives and the
page's established mobile renderer. Do not add another generic table abstraction.
Desktop tables should remain dense; mobile views should not force page-level
horizontal scrolling.

### Navigation

The sidebar and topbar were replaced (at the user's request, 2026-12) by the
"Sommaire → plein écran" shell in `src/components/layout/shell/`; modules sit
under the « casier de tri » bar (2026-12-07, `docs/casier-de-tri.md`) and the
cabinet home has no bar. Do not
redesign the shell unless explicitly requested. Navigation data, permission
filtering, active-route behavior and badges still live in
`src/components/layout/sidebar/`. Preserve the 1024 px mobile breakpoint.

### Performance

Avoid N+1 requests. Never populate the Dashboard by requesting specialized data
once per société. Prefer scoped bootstrap data, existing list endpoints and
single-domain fetches.

Load-time rules (API JSON compression, no periodic heavy resync,
lazy `Intl` formatters) are documented in `docs/performance.md`.

## Dashboard

The cabinet home (`/`) is documented in `docs/accueil-modules.md` and the cabinet
dashboard (`/tableau-de-bord`) in `docs/tableau-de-bord.md`; its view model is
`src/lib/dashboard/tableauDeBord.ts`, built on the shared rules in
`src/lib/dashboard/dashboardData.ts`. Keep derivation out of page JSX and test
pure rule changes there. The dashboard, Mes tâches and the company home share
the home's card table (`src/components/layout/tapis/`); login uses
`src/components/auth/EcranAcces.tsx`.

There is no client-file module (the former « Dossiers clients », `/dossiers`, was removed on 2026-12-14 at the user's
request). To see one société, the user chooses it in the top bar: every module then shows only that société's data. A link
that opens a société uses `lienSociete()` (`/?societe=:id`, `src/lib/societeContext.ts`); old `/dossiers/...` addresses
redirect. The dashboard portfolio rules stay in `src/lib/dossier/portefeuille.ts` and `src/hooks/usePortefeuille.ts`.

Collectes (`/collectes`, « les enveloppes », 2026-12-10) is documented in
`docs/collectes-enveloppes.md`; its view model is `src/lib/collecte/enveloppes.ts`.
The collecte editor (`/collectes/:id`, « le classeur ») is documented in `docs/collectes-classeur.md`.
Structuration (`/structuration`, « le meuble ») is documented in `docs/structuration-meuble.md`.
États financiers (`/etats-financiers`, `/grille-affectat`, « la clôture », 2026-12-11) is documented in
`docs/etats-financiers-cloture.md`; its view model is `src/lib/etatsFinanciers/cloture.ts`.
Stock (`/stock`, `/stock/:societeId`, « les fiches de lot », 2026-12-11) is documented in
`docs/stock-fiches.md`; its rules are `src/lib/stock/fiches.ts`.
Banque (`/banque`, `/banque/:societeId`, « le relevé », 2026-12-13) is documented in `docs/banque-releve.md`; its rules are `src/lib/banqueReleve.ts`.
Fournisseurs (`/fournisseurs`, `/fournisseurs/:societeId`, « le compte », 2026-12-13) is documented in
`docs/fournisseurs-compte.md`; its rules are `src/lib/fournisseursCompte.ts`.
Facturation (`/facturation`, « le carnet à souches », 2026-12-14) is documented in `docs/facturation-carnet.md`; its rules are `src/lib/facturationCarnet.ts`.
Honoraires (`/honoraires`, `/honoraires/:societeId`, « le compte courant », 2026-12-14) is documented in
`docs/honoraires-compte.md`; its rules are `src/lib/honoraires/compte.ts`.
Bordereaux (`/bordereaux`, « la liasse », 2026-12-14) is documented in `docs/bordereaux-liasse.md`; its rules are `src/lib/bordereauxLiasse.ts`.
Journal (`/journal`, « la main courante », 2026-12-14) is documented in `docs/journal-main-courante.md`; its rules are `src/lib/journalMainCourante.ts`.
Souche de chèques (`/souche-cheques`, `/souche-cheques/:societeId`, `/ma-souche`, « les carnets », 2026-12-14) is documented in
`docs/souche-carnets.md`; its rules are `src/lib/soucheCarnets.ts`.
Apurement TVA (`/apurement`, `/apurement/:societeId`, « les autorisations », 2026-12-14) is documented in
`docs/apurement-autorisations.md`; its rules are `src/lib/apurementAutorisations.ts`.
Suivi devise (`/suivi-devise`, `/suivi-devise/:societeId`, « le relevé », 2026-12-14) is documented in
`docs/suivi-devise-releve.md`; its rules are `src/lib/suiviDeviseReleve.ts`.
État SWIFT (`/etat-swift`, `/etat-swift/:societeId`, « la balance », 2026-12-14) is documented in `docs/etat-swift-balance.md`;
its rules are `src/lib/etatSwiftBalance.ts`.
Cours de change (`/cours-change`, « la grille », 2026-12-14) is documented in `docs/cours-change-grille.md`; its rules are
`src/lib/coursChangeGrille.ts`.
Conversions (`/conversions`, « l'établi », 2026-12-11) is documented in `docs/conversions-etabli.md`.
Paramètres (`/parametres`, « le carnet », 2026-12-11) is documented in `docs/parametres-carnet.md`.
Messagerie (`/messagerie`, « les correspondants », 2026-12-11: client card → responsable/délégué → conversation) is documented in `docs/messagerie-correspondants.md`.
Module headers (« la ligne de compte », 2026-12-11: title, totals as filters, one sticky tools row) use `src/components/layout/tapis/EnteteModule.tsx`, documented in `docs/entete-modules.md`.

Mes tâches (`/taches`, on the home's card table since 2026-12-09) is documented in
`docs/taches-boite-a-fiches.md`; its view model is `src/lib/taches/boiteAFiches.ts`.

## Permissions

Use `usePermissions()` for client visibility and behavior. Respect `isAdmin`,
`can()`, `societeIds`, `canSeeSociete()`, `poste`, `lectureSeule` and
`isCollaborateur`. See `docs/permissions.md` before changing scoped behavior.

## UI

- UI copy remains French unless the feature intentionally differs.
- Reuse existing shadcn and CamConsult shared components.
- Use semantic tokens rather than ad-hoc colors; every palette in
  `src/lib/theme.ts` must stay legible (see `docs/direction-artistique.md`).
- Keep the compact spacing and full-width/min-width rules in
  `docs/design-system.md`.
- Keep business derivation in hooks or pure library functions, not dense JSX.

## State and API

Reuse the existing Zustand domain store. Store actions call `src/lib/api.ts`,
then update local state from the server response. Do not duplicate server data in
a new store without a concrete ownership reason.

Frontend visibility is not authorization. Express routes must keep `requireAuth`,
`requireAdmin`, `can()`, `canSeeSociete()` or equivalent scoped checks.

## Validation

Run from this directory:

- Focused UI change: `npm run build`.
- Larger refactor: `npm run lint`, `npm run test`, `npm run build`.
- Always use `git diff --check` before handoff when files changed.
- For responsive work, manually check representative widths: 375, 768, 1024
  and 1440 px.
- Documentation-only edits do not require an application build.
