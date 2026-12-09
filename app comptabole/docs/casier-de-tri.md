# Le casier de tri : module bar, home corner and dashboard

Chosen by the user on 2026-12-07 (prototype `prototypes/g-tableau.html`, direction 1). It replaces the Pioche bar, the cartouche and the old top-bar components: `SocieteActiveSelect`, `NotificationBell`, `CompteMenu`, `TourHelpButton`, `DossierTabs`, `RepriseBouton` and `RetourSectionBouton`. None of them may come back. The UI copy is in French; this document is in English.

## Files

- Tokens and bar styles: `src/components/layout/casier/casier.css`.
  - The `--cs-*` colours are fixed: steel, ink, paper, kraft, red stamp, blue, leather.
  - They do not follow the palettes in `src/lib/theme.ts`, and they stay legible with every palette.
  - Fonts are Big Shoulders Display (titles) and Familjen Grotesk (text), self-hosted through `@fontsource`.
- Bar: `BarreCasier.tsx`, rendered by `AppLayout` on every module. The cabinet home (`/`) has no bar.
- Tools: `OutilsCasier.tsx`, used by the bar and by the home's ink corner (`.cs-coin`, tools only: the home needs no handle).
- Back link: `retour.ts` (`estPageSecondaire`, `cibleRetour`).
- « Aller à… » palette (Ctrl/⌘ K): `CommandPalette.tsx`, styled as a card-index drawer (`.cs-palette-*` in `casier.css`). The drawer face holds the handle and the label-maker input. Inside, kraft dividers (Pages, Sociétés) separate bristol cards; the chosen card slides out with a blue margin. The search, the permission filtering and the company choice are unchanged.
- Dashboard: see `tableau-de-bord.md`.

## The bar

- **Poignée** (drawer handle): for the cabinet it returns to the home (`/`), which already shows every module. Escape from a module does the same. The cabinet never sees the Sommaire overlay; company accounts (`societe_employe`) keep it, from the handle and from Escape.
- **Porte-étiquette** (label holder):
  - « Accueil » links to `/`;
  - « Retour » appears on a detail page (back to the previous page of the same section, otherwise to the section list);
  - the open module's label.
- **Ruban** (label-maker tape): the « Piocher » search (`piocher` in `shell/pioche.ts`).
  - `/` focuses it from anywhere.
  - Arrow keys choose a result and Enter opens it.
  - Escape empties it without opening the Sommaire.
- **Outils** (tools), one panel (volet) open at a time:
  - société étiquette: the active company, the open files and the company list;
  - Aide: the guided tour. Its panel opens by itself on a page's first visit;
  - Courrier: the notifications, a 20 s fallback refresh, « Tout marquer comme lu », category choices, « Effacer les lues »;
  - the account stamp: back to the home, Reprendre, profile, « Aller à… », devices, palette, sign out.
- Each panel is `role="dialog"` with `data-state="open"`, so Escape closes the panel (and returns focus to its button) instead of opening the Sommaire. A click outside also closes it.

## Login and access pages

Settled on 2026-12-08. The user wanted finesse, reliability and one moment of attraction: a wall of anonymous account cubbies, a centre cubby that opens onto the login card, and the session opening by diving into that cubby.

- **Files:**
  - Login page: `src/pages/LoginPage.tsx`.
  - Wall: `src/components/auth/MurCasier.tsx`, used by the login page.
  - Other access pages (forgot password, activation, forced change): `FicheAcces` and `ChampAcces` in `src/components/auth/FicheAcces.tsx`, which also use `MurCasier`.
  - Styles: `src/pages/login-casier.css`.
- **Logic:** authentication is unchanged (two-step code, Caps Lock warning, expired ticket, redirect to `from`).
- **The wall:** 15 × 9 cubbies, centred on the screen and cropped by it, with a vignette.
  - Each cubby is an anonymous account: a role label (Société, Collaborateur, Responsable, Délégué, Administrateur), a masked name drawn as two bars, a pull and sometimes a pulsing amber lamp.
  - The wall is decorative: `aria-hidden`, no real data, and it is generated from a stable seed so it is identical on every visit.
- **Your cubby:** it spans 3 × 5 cells in the middle. On load its door swings open (−72°), then the bristol card slides out of it.
  - The card sits in the same grid cells as the cubby and fills it entirely, so the dark inside of the cubby never shows.
  - The cubby's plate is the card's top band: it reads « Votre case » and prints the initials taken from the identifier.
- **Feedback:**
  - A refusal turns the plate red and gives the card a short shake.
  - On success the card fades and the wall zooms until your cubby covers the whole screen. `MurCasier` computes the zoom from the cubby's size.
  - During the zoom the cubby takes the colour of the page you are going to: the home's felt for `/`, the sheet colour for any other page.
  - The app opens at the end of the zoom (navigation after 1 s), so the arrival continues the movement.
  - Screen readers hear the welcome message through a visually hidden status.
- **Sizes:**
  - Desktop never scrolls; screens up to 820 px tall get a tighter card.
  - Below 1024 px the wall stays as a background and the card takes the width.
  - Under `prefers-reduced-motion` nothing moves and the door is shown already open.

## Notifications

Every `toast.*()` call opens the modal in `src/components/ui/sonner.tsx`, styled in `notification-modale.css`:
- a bristol card whose margin colour and round stamp give the outcome: « Fait », « Note », « Attention » or « Refusé »;
- the title is in Big Shoulders, followed by an ink « Compris » button;
- a kraft strip burns down until the modal closes automatically.

## Bande « Exercice » (old component)

The month band (« Exercice 2026 », months, Client / Transmis / Corriger / Validées counts) belongs to the Collectes de pièces
module only: `estModuleCollectes()` in `src/components/layout/BandeExercice.tsx` limits it to `/collectes`, `/collectes/:id`
and `/dossiers/:id/collectes/:id`, both in the shell and in `PageHeaderBar`. It is an old component: do not reuse it as a
design reference; it will be redrawn with the Collectes module (user decision, 2026-12-08).
