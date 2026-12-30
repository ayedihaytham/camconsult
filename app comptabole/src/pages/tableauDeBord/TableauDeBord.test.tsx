// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { construirePortefeuille } from "@/lib/dossier/portefeuille";
import { collection, society, task } from "@/lib/dashboard/dashboardFixtures.test-support";
import { violationsAxe } from "@/test/axe";
import { TableauDeBord } from "./TableauDeBord";

const NOW = new Date();
const iso = (jours: number) => new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + jours).toLocaleDateString("sv-SE");
const SOCIETES = [{ ...society("s1"), raisonSociale: "Atlas Conseil" }, { ...society("s2"), raisonSociale: "Medina Textile" }, { ...society("s3"), raisonSociale: "Olive & Co" }, { ...society("s4"), raisonSociale: "Tabarka Bois" }];
const COLLECTES = [
  { ...collection("c1", iso(-12), "brouillon"), societeId: "s1" },
  { ...collection("c2", iso(5), "transmis"), societeId: "s2" },
  { ...collection("c3", iso(1), "brouillon"), societeId: "s3" },
];
const TACHES = [{ ...task("t1", "en_cours", "emp-1"), titre: "Contrôler la TVA", societeId: "s2" }];
const DOSSIERS = construirePortefeuille(SOCIETES, COLLECTES, TACHES, NOW);
const etat = { dossiers: DOSSIERS, chargement: false, erreur: false, recharger: vi.fn() };

vi.mock("@/hooks/usePortefeuille", () => ({ usePortefeuille: () => etat }));
vi.mock("@/store/data", () => ({ useSocietes: () => SOCIETES, useTaches: () => TACHES, useCollaborateurs: () => [] }));
const relanceNow = vi.fn().mockResolvedValue(undefined);
const demander = vi.fn().mockResolvedValue(true);
vi.mock("@/components/common/ConfirmationGlobale", () => ({ demanderConfirmation: (o: unknown) => demander(o) }));
vi.mock("@/store/collectes", () => ({ useCollectes: (choisir: (s: unknown) => unknown) => choisir({ list: COLLECTES, relanceNow }) }));
vi.mock("@/store/ui", () => ({ useUi: (choisir: (s: unknown) => unknown) => choisir({ ajusterBandeauIntegre: () => {} }) }));
let droits: Record<string, unknown> = { employeId: "emp-1", canManageCollaborateurs: false, canSeeSociete: () => true };
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => droits }));
vi.mock("@/store/auth", () => ({ useAuth: (choisir: (s: unknown) => unknown) => choisir({ session: { nom: "mohamed ben ali", poste: null } }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));
vi.mock("@/components/layout/casier/OutilsCasier", () => ({ OutilsCasier: () => null }));
let active: (typeof SOCIETES)[number] | null = null;
vi.mock("@/hooks/useSocieteActive", () => ({ useSocieteActive: () => active }));

const monter = () =>
  render(
    <MemoryRouter>
      <TableauDeBord />
    </MemoryRouter>,
  );
const carte = (nom: string) => screen.getByRole("article", { name: nom });

beforeEach(() => {
  Element.prototype.scrollIntoView = () => {};
  window.matchMedia = ((q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {} })) as never;
  etat.erreur = false;
  droits = { employeId: "emp-1", canManageCollaborateurs: false, canSeeSociete: () => true };
  relanceNow.mockClear();
  active = null;
});
afterEach(cleanup);

describe("tableau de bord du cabinet, sur la table de l'accueil", () => {
  it("salue la personne, résume la journée et compte les dossiers de chaque état", () => {
    monter();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/ Mohamed$/);
    expect(screen.getByText("1 dossier en retard, 1 collecte à valider, 1 tâche ouverte pour vous.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Dossiers" }));
    const filtres = within(screen.getByRole("group", { name: "Filtrer les dossiers par état" })).getAllByRole("button");
    expect(filtres.map((p) => p.textContent)).toEqual(["En retard1", "À traiter1", "En cours1", "À jour1"]);
    expect(screen.getByRole("img", { name: /^Clôture \d{4} dans \d+ jours?$/ })).toBeTruthy();
  });

  it("met les retards, les collectes à valider et mes tâches en cartes", () => {
    monter();
    const retards = carte("Dossiers en retard");
    expect(within(retards).getByRole("link", { name: /Atlas Conseil/ }).getAttribute("href")).toBe("/collectes?societe=s1");
    expect(within(retards).getByLabelText("12 jours de retard")).toBeTruthy();
    expect(within(retards).getByText("Les relances partent du responsable.")).toBeTruthy();
    expect(within(carte("Collectes à valider")).getByRole("link", { name: /Medina Textile/ }).getAttribute("href")).toBe("/collectes/c2");
    expect(within(carte("Mes tâches")).getByText("Contrôler la TVA")).toBeTruthy();
  });

  it("avec une société choisie dans la barre du haut, ne montre que ce dossier", () => {
    active = SOCIETES[1];
    monter();
    expect(screen.getByText("Medina Textile seulement : 0 dossier en retard, 1 collecte à valider, 1 tâche ouverte pour vous.")).toBeTruthy();
    expect(within(carte("Dossiers en retard")).queryByRole("link", { name: /Atlas Conseil/ })).toBeNull();
    expect(within(carte("Collectes à valider")).getByRole("link", { name: /Medina Textile/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Dossiers" }));
    const filtres = within(screen.getByRole("group", { name: "Filtrer les dossiers par état" })).getAllByRole("button");
    expect(filtres.map((p) => p.textContent)).toEqual(["En retard0", "À traiter1", "En cours0", "À jour0"]);
  });

  it("le responsable relance les collectes en retard après confirmation", async () => {
    droits = { employeId: null, canManageCollaborateurs: true, canSeeSociete: () => true };
    monter();
    fireEvent.click(within(carte("Dossiers en retard")).getByRole("button", { name: "Relancer la collecte" }));
    await waitFor(() => expect(relanceNow).toHaveBeenCalledWith("c1"));
  });

  it("aucune relance ne part si la confirmation est refusée", async () => {
    droits = { employeId: null, canManageCollaborateurs: true, canSeeSociete: () => true };
    demander.mockResolvedValueOnce(false);
    monter();
    fireEvent.click(within(carte("Dossiers en retard")).getByRole("button", { name: "Relancer la collecte" }));
    await waitFor(() => expect(demander).toHaveBeenCalled());
    expect(relanceNow).not.toHaveBeenCalled();
  });

  it("« Voir les dossiers » du volet ouvre l'onglet Dossiers, sans filtre", () => {
    monter();
    expect(screen.queryByRole("table")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Voir les 4 dossiers" }));
    expect(screen.getByRole("button", { name: "Dossiers" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(screen.getByRole("table")).getAllByRole("rowheader")).toHaveLength(4);
  });

  it("filtre le tableau par état et cherche un client", () => {
    monter();
    fireEvent.click(screen.getByRole("button", { name: "Dossiers" }));
    const tableau = screen.getByRole("table");
    expect(within(tableau).getAllByRole("rowheader").map((c) => c.querySelector("a")?.textContent)).toEqual(["Atlas Conseil", "Medina Textile", "Olive & Co", "Tabarka Bois"]);
    fireEvent.click(screen.getByRole("button", { name: /^En retard\s?1$/ }));
    expect(within(tableau).getAllByRole("rowheader")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /^En retard\s?1$/ }));
    fireEvent.change(screen.getByLabelText("Chercher un client"), { target: { value: "introuvable" } });
    expect(within(tableau).getByText(/Aucun dossier ne correspond/)).toBeTruthy();
  });

  it("signale les collectes non chargées et propose de réessayer", () => {
    etat.erreur = true;
    monter();
    expect(screen.getByRole("alert").textContent).toMatch(/n'ont pas pu être chargées/);
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(etat.recharger).toHaveBeenCalled();
  });

  it("n'a pas de défaut d'accessibilité détectable", async () => {
    const { container } = monter();
    expect(await violationsAxe(container)).toEqual([]);
  });
});
