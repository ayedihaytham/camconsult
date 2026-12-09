// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { Building2, ClipboardList, LayoutDashboard, ListChecks, MessageSquare } from "lucide-react";
import type { NavGroup } from "@/components/layout/sidebar/navigation";
import { violationsAxe } from "@/test/axe";
import { useUi } from "@/store/ui";
import { AccueilModules } from "./AccueilModules";

const GROUPES: NavGroup[] = [
  {
    label: "Aujourd'hui",
    items: [
      { label: "Tableau de bord", description: "Priorités du jour", to: "/", icon: LayoutDashboard },
      { label: "Mes tâches", description: "À faire, en cours, terminées", to: "/taches", icon: ListChecks, badgeKey: "taches" },
      { label: "Messagerie", description: "Échanges avec l'équipe", to: "/messagerie", icon: MessageSquare, badgeKey: "unread" },
    ],
  },
  {
    label: "Clients",
    items: [
      { label: "Sociétés", description: "Fiches, contacts et accès", to: "/societes", icon: Building2 },
      { label: "Collectes de pièces", description: "Pièces demandées, transmises, validées", to: "/collectes", icon: ClipboardList, badgeKey: "collectes" },
    ],
  },
];
vi.mock("@/components/layout/sidebar/useNavigationGroups", () => ({ useNavigationGroups: () => GROUPES }));
vi.mock("@/components/layout/sidebar/useCompteursMenu", () => ({ useCompteursMenu: () => ({ unreadMessages: 11, compteurs: { taches: 16, collectes: 4 } }) }));
// Le coin du compte (société, notifications, compte) a ses propres tests ; ici il suffit qu'il soit là.
vi.mock("@/components/layout/casier/OutilsCasier", () => ({ OutilsCasier: () => <div role="group" aria-label="Société active, aide, courrier et compte" /> }));
vi.mock("@/store/auth", () => ({ useAuth: (choisir: (s: unknown) => unknown) => choisir({ session: { nom: "mohamed ben ali", employeId: "e1" } }) }));

function Chemin() {
  return <output data-testid="chemin">{useLocation().pathname}</output>;
}
const monter = (etat?: unknown) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: "/", state: etat }]}>
      <AccueilModules />
      <Chemin />
    </MemoryRouter>,
  );

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
  // jsdom : pas de défilement réel ni de matchMedia ; on se place en « mouvement réduit » pour des transitions immédiates.
  window.matchMedia = ((q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} })) as never;
  Element.prototype.scrollTo = () => {};
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("accueil en piles de cartes", () => {
  it("affiche le prénom, les priorités du jour avec leurs compteurs et une pile par domaine visible", () => {
    monter();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/Mohamed$/);
    const priorites = within(screen.getByRole("list", { name: "Priorités du jour" })).getAllByRole("link");
    expect(priorites.map((l) => l.textContent)).toEqual([expect.stringMatching(/^16tâches ouvertes/), expect.stringMatching(/^11messages non lus/), expect.stringMatching(/^4collectes à examiner/)]);
    const piles = within(screen.getByRole("navigation", { name: "Domaines" })).getAllByRole("button");
    expect(piles.map((b) => b.querySelector(".tp-dos__nom")?.textContent)).toEqual(["Aujourd'hui", "Clients"]);
    // Les compteurs de la pile « Aujourd'hui » s'additionnent (16 + 11).
    expect(piles[0].textContent).toContain("27");
  });

  it("une pile distribue ses modules ; la carte Tableau de bord mène au tableau de bord du cabinet ; Échap ramasse", () => {
    monter();
    fireEvent.click(screen.getByRole("button", { name: /Aujourd'hui/ }));
    act(() => vi.runAllTimers());
    const cartes = screen.getAllByRole("link", { name: /Tableau de bord|Mes tâches|Messagerie/ }).filter((l) => l.classList.contains("tp-carte__ouvrir"));
    expect(cartes.map((l) => l.getAttribute("href"))).toEqual(["/tableau-de-bord", "/taches", "/messagerie"]);
    expect(screen.getByRole("button", { name: /Aujourd'hui/ }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.keyDown(window, { key: "Escape" });
    act(() => vi.runAllTimers());
    expect(screen.queryAllByRole("link").some((l) => l.classList.contains("tp-carte__ouvrir"))).toBe(false);
  });

  it("taper une lettre n'importe où ouvre la recherche, qui fait venir les cartes de toutes les piles", () => {
    monter();
    fireEvent.keyDown(window, { key: "p" });
    const champ = screen.getByRole("textbox", { name: /^Chercher un module/ });
    expect(document.activeElement).toBe(champ);
    fireEvent.change(champ, { target: { value: "pieces" } });
    expect(screen.getByRole("heading", { name: "« pieces »" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Collectes de pièces" }).getAttribute("href")).toBe("/collectes");
  });

  it("garde un module dans « Mes cartes » et l'ouvre au clic", () => {
    monter();
    const mesCartes = () => within(screen.getByRole("complementary", { name: "Mes cartes" }));
    expect(mesCartes().getAllByRole("link").map((l) => l.textContent)).toEqual([expect.stringMatching(/^Mes tâches/), expect.stringMatching(/^Messagerie/), expect.stringMatching(/^Collectes de pièces/)]);
    fireEvent.click(screen.getByRole("button", { name: /Clients/ }));
    act(() => vi.runAllTimers());
    fireEvent.click(screen.getByRole("button", { name: "Garder Sociétés dans mes cartes" }));
    expect(mesCartes().getByRole("link", { name: "Sociétés" })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem("camconsult:accueil:mes-cartes:e1") ?? "[]")).toContain("/societes");
    fireEvent.click(mesCartes().getByRole("link", { name: "Sociétés" }));
    expect(screen.getByTestId("chemin").textContent).toBe("/societes");
  });

  it("n'a pas de barre ni de Sommaire : un coin garde les outils du compte", () => {
    monter();
    expect(screen.getByRole("group", { name: "Société active, aide, courrier et compte" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sommaire" })).toBeNull();
  });

  it("distribue la pile demandée par le fil d'Ariane d'un module", () => {
    monter({ pile: "Clients" });
    act(() => vi.runAllTimers());
    expect(screen.getByRole("button", { name: /Clients/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("link", { name: "Sociétés" }).getAttribute("href")).toBe("/societes");
  });

  it("masque la bande d'exercice de la coque tant que l'accueil est affiché", () => {
    const { unmount } = monter();
    expect(useUi.getState().bandeauIntegre).toBe(1);
    unmount();
    expect(useUi.getState().bandeauIntegre).toBe(0);
  });

  it("n'a pas de violation d'accessibilité détectable", async () => {
    vi.useRealTimers();
    monter();
    expect(await violationsAxe()).toEqual([]);
  });
});
