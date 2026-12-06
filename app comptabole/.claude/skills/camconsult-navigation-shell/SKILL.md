---
name: camconsult-navigation-shell
description: Replaces CamConsult's classic sidebar and top bar with a full-screen Contents page, full-screen modules, a Ctrl+K palette and a floating cartouche. Use for the navigation shell and module transitions — only when the user explicitly asks for the navigation shell to change.
---

# CamConsult: "Contents → Full screen" navigation shell

UI copy stays in French (see `AGENTS.md`); this guide is in English only.

## Precondition
`AGENTS.md` says: do not modify the Sidebar or Topbar unless explicitly requested. Apply this skill only after the user has explicitly asked for the navigation shell to be replaced. Navigation data, permission filtering, active-route behaviour and badges stay in `src/components/layout/sidebar/` (`navigation.ts`, `useNavigationGroups.ts`, `useCompteursMenu.ts`); reuse them rather than duplicating them. Keep the 1024 px mobile breakpoint.

## Principle
No fixed sidebar and no top bar. The user sees every module at once, then each module takes the whole screen.

## Known modules
Dashboard (Tableau de bord), My tasks (Mes tâches), Messaging (Messagerie), Companies (Sociétés), Document collections (Collectes de pièces), Structuring (Structuration), Fees (Honoraires), Invoicing (Facturation), VAT clearance (Apurement TVA), Suppliers (Fournisseurs), Stock, Journal, Financial statements (États financiers). Complete the list by reading the project router (`src/App.tsx`); never remove an existing route.

## Components to build
1. **Contents page (home)**
   - All modules visible without scrolling on desktop, grouped by domain (e.g. Today, Clients, Accounting).
   - Numbering, large title, one line of context, a live counter where one exists (tasks to handle, pending collections, unread messages).
   - Clear hover and focus; keyboard navigation (arrow keys + Enter).
   - Must stay legible with 15 to 25 modules.
2. **Full-screen module**
   - Fills the window. Minimal header built into the page: title, breadcrumb, module-specific actions.
   - Short entry transition from the Contents page (the module "opens"). No transition under `prefers-reduced-motion`.
3. **Going back and moving around**
   - `Escape` returns to the Contents page (unless a dialog is open).
   - A discreet "Contents" (« Sommaire ») button always reachable, without a dedicated bar.
   - **Ctrl+K / Cmd+K palette**: modules, companies, recent files, frequent actions. Accent-insensitive search. Shortcuts displayed.
4. **Floating cartouche** (small, in a corner): active company, notifications, account. No full-width bar.
5. **Recents**: the last 3 visited modules reachable from the Contents page and the palette.

## Constraints
- Keep current URLs and routes (deep links, browser back).
- Respect permissions: an unauthorised module does not appear.
- Responsive: on tablet and mobile, the Contents page becomes a full-screen list; going back via a visible button.
- Accessibility: landmarks (`nav`, `main`), focus managed when a module opens and closes, palette usable by keyboard and screen reader.
- No business logic changed.

## Final check
Open every module from the Contents page, return via Escape, via the button and via the palette; test with the keyboard only; test at 1440 px and 390 px.
