// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { CircleDollarSign, LayoutDashboard, ListChecks, MessageSquare, Percent } from "lucide-react";
import { decompteModule, Sommaire } from "./Sommaire";
import { useUi } from "@/store/ui";
import type { NavGroup } from "../sidebar/navigation";

const etat = vi.hoisted(() => ({
  societe: null as null | { id: string; raisonSociale: string },
  poste: "collaborateur" as string,
  notifications: [] as { id: string; lien: string; lu: boolean }[],
}));
const quitterDossier = vi.fn();

const groupes: NavGroup[] = [
  {
    label: "Aujourd'hui",
    items: [
      { label: "Tableau de bord", description: "Priorités du jour", to: "/", icon: LayoutDashboard },
      { label: "Mes tâches", to: "/taches", icon: ListChecks, badgeKey: "taches" },
      { label: "Messagerie", to: "/messagerie", icon: MessageSquare, badgeKey: "unread" },
    ],
  },
  {
    label: "Comptabilité",
    items: [
      { label: "Apurement TVA", to: "/apurement", icon: Percent },
      { label: "Honoraires", icon: CircleDollarSign, children: [{ label: "Lignes", to: "/honoraires" }, { label: "Synthèse", to: "/honoraires/synthese" }] },
    ],
  },
];

vi.mock("../sidebar/useNavigationGroups", () => ({ useNavigationGroups: () => groupes }));
vi.mock("../sidebar/useCompteursMenu", () => ({ useCompteursMenu: () => ({ unreadMessages: 3, compteurs: { taches: 1, collectes: 0 } }) }));
vi.mock("@/store/data", () => ({ useNotifications: () => etat.notifications }));
vi.mock("@/store/auth", () => ({ useAuth: () => ({ session: { nom: "nadia ben ali", fonction: "Comptable" } }) }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ poste: etat.poste }) }));
vi.mock("@/hooks/useSocieteActive", () => ({ useSocieteActive: () => etat.societe }));
vi.mock("./RegistreClients", () => ({ RegistreClients: () => <section aria-label="Registre des clients" /> }));
vi.mock("@/store/societeActive", () => ({ useSocieteActiveStore: (sel: (s: { setSocieteId: typeof quitterDossier }) => unknown) => sel({ setSocieteId: quitterDossier }) }));

function Chemin() {
  return <output data-testid="chemin">{useLocation().pathname}</output>;
}
const monter = (chemin = "/taches") =>
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <Sommaire />
      <Chemin />
    </MemoryRouter>,
  );
const modules = () => screen.getByRole("navigation", { name: "Modules" });

beforeEach(() => {
  useUi.setState({ sommaireOpen: true, paletteOpen: false });
  etat.societe = null;
  etat.poste = "collaborateur";
  etat.notifications = [];
  quitterDossier.mockReset();
  window.localStorage.clear();
});
afterEach(cleanup);

describe("Sommaire : contenu", () => {
  it("regroupe les modules par domaine, en index compact (ni numéro ni description)", () => {
    monter();
    expect(screen.getByRole("heading", { name: "Aujourd'hui" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Comptabilité" })).toBeTruthy();
    expect(within(modules()).getByRole("link", { name: /Tableau de bord/ }).textContent).toBe("Tableau de bord");
  });

  it("le cabinet entre par le registre des clients ; un compte de société n'a que ses modules", () => {
    monter();
    expect(screen.getByRole("region", { name: "Registre des clients" })).toBeTruthy();
    cleanup();
    etat.poste = "societe_employe";
    monter();
    expect(screen.queryByRole("region", { name: "Registre des clients" })).toBeNull();
  });

  it("affiche les compteurs vivants avec ce qu'ils comptent (pas la couleur seule)", () => {
    monter();
    expect(within(modules()).getByRole("link", { name: /Messagerie/ }).textContent).toContain("3 non lus");
    expect(within(modules()).getByRole("link", { name: /Mes tâches/ }).textContent).toContain("1 ouverte");
  });

  it("marque le module affiché et, pour un module à sous-pages, la sous-page active", () => {
    monter("/honoraires/synthese");
    expect(within(modules()).getByRole("link", { name: /^Honoraires/ }).getAttribute("aria-current")).toBe("page");
    expect(within(modules()).getByRole("link", { name: /Tableau de bord/ }).getAttribute("aria-current")).toBeNull();
    expect(within(modules()).getByRole("link", { name: "Synthèse" }).className).toContain("is-actif");
  });

  it("le bouton de fermeture nomme le module où l'on revient", () => {
    monter("/apurement");
    expect(screen.getByRole("button", { name: /Revenir à Apurement TVA/ })).toBeTruthy();
  });

  it("signale une nouveauté sur un module sans compteur", () => {
    etat.notifications = [{ id: "n1", lien: "/apurement", lu: false }];
    monter();
    expect(within(modules()).getByRole("link", { name: /Apurement TVA/ }).textContent).toContain("nouveauté");
  });
});

describe("Sommaire : navigation", () => {
  it("choisir un module y mène et referme le Sommaire", () => {
    monter();
    fireEvent.click(within(modules()).getByRole("link", { name: /Apurement TVA/ }));
    expect(screen.getByTestId("chemin").textContent).toBe("/apurement");
    expect(useUi.getState().sommaireOpen).toBe(false);
  });

  it("le focus démarre sur le module affiché ; les flèches parcourent les autres", () => {
    monter("/taches");
    const taches = within(modules()).getByRole("link", { name: /Mes tâches/ });
    expect(document.activeElement).toBe(taches);
    fireEvent.keyDown(taches, { key: "ArrowDown" });
    expect(document.activeElement).toBe(within(modules()).getByRole("link", { name: /Messagerie/ }));
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(within(modules()).getByRole("link", { name: /^Honoraires/ }));
  });

  it("« Aller à » ferme le Sommaire et ouvre la palette", () => {
    monter();
    fireEvent.click(screen.getByRole("button", { name: /Aller à une page ou une société/ }));
    expect(useUi.getState().sommaireOpen).toBe(false);
    expect(useUi.getState().paletteOpen).toBe(true);
  });

  it("propose de revenir au cabinet quand un dossier client est ouvert", () => {
    etat.societe = { id: "s1", raisonSociale: "Atlas Conseil" };
    monter();
    expect(screen.getByText("Atlas Conseil")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Revenir au cabinet/ }));
    expect(quitterDossier).toHaveBeenCalledWith(null);
  });

  it("pas de retour au cabinet pour un compte de société cliente", () => {
    etat.societe = { id: "s1", raisonSociale: "Atlas Conseil" };
    etat.poste = "societe_employe";
    monter();
    expect(screen.queryByRole("button", { name: /Revenir au cabinet/ })).toBeNull();
  });

  it("propose le choix de la palette", () => {
    monter();
    const groupe = screen.getByRole("radiogroup", { name: "Palette de couleurs" });
    fireEvent.click(within(groupe).getByRole("radio", { name: /Graphite/ }));
    expect(useUi.getState().theme).toBe("graphite");
    expect(document.documentElement.dataset.theme).toBe("graphite");
  });
});

describe("pastilles des modules", () => {
  const compteurs = { unreadMessages: 0, compteurs: { taches: 0, collectes: 2 } };
  it("rien quand il n'y a rien à compter", () => {
    expect(decompteModule({ label: "x", icon: ListChecks, badgeKey: "taches" }, compteurs)).toBeNull();
    expect(decompteModule({ label: "x", icon: ListChecks }, compteurs)).toBeNull();
  });
  it("collectes transmises à examiner", () => {
    expect(decompteModule({ label: "x", icon: ListChecks, badgeKey: "collectes" }, compteurs)).toEqual({ n: 2, libelle: "à examiner" });
  });
});
