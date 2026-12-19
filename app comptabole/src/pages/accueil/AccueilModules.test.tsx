// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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

describe("accueil en tapis ouvert", () => {
  it("affiche le prénom, les compteurs sur les cartes de module et tous les domaines dès l'ouverture", () => {
    monter();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/Mohamed$/);
    // Plus de cartes de priorité dans l'en-tête : chaque compteur reste posé sur la carte de son module.
    expect(screen.queryByRole("list", { name: "Priorités du jour" })).toBeNull();
    const compteur = (nom: string) => screen.getByRole("link", { name: nom }).closest("li")?.querySelector(".tp-carte__n")?.textContent;
    expect([compteur("Mes tâches"), compteur("Messagerie"), compteur("Collectes de pièces")]).toEqual(["16", "11", "4"]);
    const tapis = screen.getByRole("region", { name: "Tous les modules" });
    expect(within(tapis).getAllByRole("heading", { level: 2 }).map((h) => h.firstChild?.textContent)).toEqual(["Aujourd'hui", "Clients"]);
    // Les compteurs du domaine « Aujourd'hui » s'additionnent (16 + 11).
    expect(within(screen.getByRole("region", { name: /^Aujourd'hui/ })).getByRole("heading").textContent).toContain("27");
  });

  it("pose toutes les cartes sans clic ; la carte Tableau de bord mène au tableau de bord du cabinet", () => {
    monter();
    const cartes = screen.getAllByRole("link").filter((l) => l.classList.contains("tp-mod__ouvrir"));
    expect(cartes.map((l) => l.getAttribute("href")).sort()).toEqual(["/collectes", "/messagerie", "/societes", "/tableau-de-bord", "/taches"]);
    fireEvent.click(screen.getByRole("link", { name: "Sociétés" }));
    expect(screen.getByTestId("chemin").textContent).toBe("/societes");
  });

  it("taper une lettre n'importe où ouvre la recherche, qui filtre les cartes sur place ; Échap l'efface", () => {
    monter();
    fireEvent.keyDown(window, { key: "p" });
    const champ = screen.getByRole("textbox", { name: /^Chercher un module/ });
    expect(document.activeElement).toBe(champ);
    fireEvent.change(champ, { target: { value: "pieces" } });
    const cartes = () => screen.getAllByRole("link").filter((l) => l.classList.contains("tp-mod__ouvrir"));
    expect(cartes().map((l) => l.getAttribute("href"))).toEqual(["/collectes"]);
    expect(screen.queryByRole("region", { name: /^Aujourd'hui/ })).toBeNull();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(cartes()).toHaveLength(5);
  });

  it("pose des cartes réduites au nom, dans l'ordre du menu, sans barre « Mes cartes »", () => {
    monter();
    expect(screen.queryByRole("complementary", { name: "Mes cartes" })).toBeNull();
    const clients = within(screen.getByRole("region", { name: /^Clients/ })).getAllByRole("link").map((l) => l.textContent);
    expect(clients).toEqual(["Sociétés", "Collectes de pièces"]);
    // Une carte de module ne porte que son nom (et son compteur) : ni description, ni épingle.
    const carte = within(screen.getByRole("region", { name: /^Clients/ })).getByRole("link", { name: "Collectes de pièces" }).closest("li") as HTMLElement;
    expect(within(carte).queryAllByRole("button")).toHaveLength(0);
    expect(carte.textContent).toBe("Collectes de pièces4");
  });

  it("n'a pas de barre ni de Sommaire : un coin garde les outils du compte", () => {
    monter();
    expect(screen.getByRole("group", { name: "Société active, aide, courrier et compte" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Sommaire" })).toBeNull();
  });

  it("amène en vue le domaine demandé par le fil d'Ariane d'un module", () => {
    const vus: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      vus.push(this.getAttribute("aria-labelledby") ?? "");
    };
    monter({ pile: "Clients" });
    expect(vus).toEqual(["tp-domaine-1"]);
    expect(document.activeElement?.textContent).toBe("Sociétés");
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
