// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Employe, Societe, Tache } from "@/types";
import { violationsAxe } from "@/test/axe";
import { TachesPage } from "./TachesPage";

const base = { description: "", module: null, creePar: "admin", creeLe: "2026-12-01T08:00:00Z", majLe: "2026-12-03T08:00:00Z", termineLe: null, origine: "cabinet" } as const;
const TACHES: Tache[] = [
  { ...base, id: "t1", titre: "Contrôle TVA", societeId: "s1", assigneId: "e1", statut: "a_faire" },
  { ...base, id: "t2", titre: "Rapprochement bancaire", societeId: "s2", assigneId: "e2", statut: "en_cours", debutPrevu: "2026-12-05", finPrevue: "2026-12-17" },
  { ...base, id: "t3", titre: "Inventaire interne", societeId: "s1", assigneId: null, statut: "a_faire", origine: "societe" },
  { ...base, id: "t4", titre: "Déclaration CNSS", societeId: "s2", assigneId: "e1", statut: "termine", termineLe: "2026-12-06T08:00:00Z", commenceLe: "2026-12-04T08:00:00Z" },
] as Tache[];
const SOCIETES = [{ id: "s1", raisonSociale: "Atlas Conseil" }, { id: "s2", raisonSociale: "Delta SARL" }] as Societe[];
const EMPLOYES = [{ id: "e1", prenom: "Amira", nom: "Ben Salah" }, { id: "e2", prenom: "Karim", nom: "Trabelsi" }] as Employe[];

const setTacheStatut = vi.fn().mockResolvedValue(undefined);
const etat = { addTache: vi.fn(), updateTache: vi.fn(), setTacheStatut, deleteTache: vi.fn().mockResolvedValue(undefined) };
vi.mock("@/store/data", () => ({
  useTaches: () => TACHES,
  useSocietes: () => SOCIETES,
  useCollaborateurs: () => EMPLOYES,
  useEmployes: () => EMPLOYES,
  useConversations: () => [{ type: "direct", employeId: "e1", enLigne: true }],
  useData: (choisir: (s: typeof etat) => unknown) => choisir(etat),
}));

const cabinet = { isAdmin: true, employeId: null, isResponsableSociete: false, isDelegue: false, societeIds: null, canManageCollaborateurs: true };
const collaborateur = { isAdmin: false, employeId: "e1", isResponsableSociete: false, isDelegue: false, societeIds: ["s1", "s2"], canManageCollaborateurs: false };
let droits: typeof cabinet | typeof collaborateur = cabinet;
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => droits }));
vi.mock("@/hooks/useSocieteActive", () => ({ useSocieteActive: () => null }));
let telephone = false;
vi.mock("@/hooks/use-media-query", () => ({ useMediaQuery: () => telephone }));
vi.mock("./TacheFormSheet", async (original) => ({ ...(await original<typeof import("./TacheFormSheet")>()), TacheFormSheet: () => null }));
vi.mock("@/components/layout/casier/OutilsCasier", () => ({ OutilsCasier: () => null }));
vi.mock("@/store/auth", () => ({ useAuth: (choisir: (s: unknown) => unknown) => choisir({ session: { poste: null } }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }));

function monter(url = "/taches") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <TachesPage />
    </MemoryRouter>,
  );
}
/** Ouvre une liste de la table (ChoixTable, Radix) au clavier et choisit une option. */
async function choisir(champ: HTMLElement, option: string) {
  fireEvent.keyDown(champ, { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}
const pile = (nom: string) => screen.getByRole("tab", { name: new RegExp(nom, "i") });
const cartes = () => within(screen.getByRole("tabpanel")).queryAllByRole("article");
const titres = () => cartes().map((c) => c.querySelector(".kt-carte__titre")?.textContent);

beforeEach(() => {
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.scrollIntoView = () => {};
});
afterEach(() => {
  cleanup();
  droits = cabinet;
  telephone = false;
  setTacheStatut.mockClear();
});

describe("Mes tâches, sur la table de l'accueil", () => {
  it("range les tâches en trois piles et ouvre d'abord celle en cours", () => {
    monter();
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["2À faire", "1En cours", "1Terminées"]);
    expect(pile("En cours").getAttribute("aria-selected")).toBe("true");
    expect(titres()).toEqual(["Rapprochement bancaire"]);
    expect(screen.getByText("Prévue du 5 au 17 déc.")).toBeTruthy();
    fireEvent.click(pile("À faire"));
    expect(titres()).toEqual(expect.arrayContaining(["Contrôle TVA", "Inventaire interne"]));
    expect(screen.getByText("Personne")).toBeTruthy();
    expect(screen.getByText("Tâche de la société")).toBeTruthy();
  });

  it("montre le temps passé : en cours depuis le premier « Commencer », figé une fois terminée", () => {
    TACHES[1].commenceLe = new Date(Date.now() - (2 * 60 + 5) * 60_000).toISOString();
    monter();
    expect(within(screen.getByRole("article", { name: "Rapprochement bancaire" })).getByText("En cours depuis 2 h 05")).toBeTruthy();
    fireEvent.click(pile("Terminées"));
    expect(within(screen.getByRole("article", { name: "Déclaration CNSS" })).getByText("Faite en 2 jours")).toBeTruthy();
    fireEvent.click(pile("À faire"));
    expect(screen.queryByText(/En cours depuis|Faite en/)).toBeNull();
    TACHES[1].commenceLe = undefined;
  });

  it("fait avancer une tâche depuis sa carte", async () => {
    monter();
    fireEvent.click(pile("À faire"));
    fireEvent.click(screen.getByRole("button", { name: "Commencer : Contrôle TVA" }));
    await waitFor(() => expect(setTacheStatut).toHaveBeenCalledWith("t1", "en_cours"));
  });

  it("met tout sur la carte : le lien vers le dossier, puis Remettre à faire, Modifier et Supprimer en boutons visibles", async () => {
    monter();
    const carte = screen.getByRole("article", { name: "Rapprochement bancaire" });
    expect(within(carte).getByRole("link", { name: "Delta SARL" }).getAttribute("href")).toBe("/?societe=s2");
    const gestes = within(carte).getByRole("group", { name: "Actions : Rapprochement bancaire" });
    expect(within(gestes).getAllByRole("button").map((m) => m.textContent)).toEqual(["Remettre à faire", "Modifier", "Supprimer"]);
    fireEvent.click(within(gestes).getByRole("button", { name: "Remettre à faire" }));
    await waitFor(() => expect(setTacheStatut).toHaveBeenCalledWith("t2", "a_faire"));
  });

  it("demande confirmation avant de supprimer", async () => {
    monter();
    fireEvent.click(within(screen.getByRole("group", { name: "Actions : Rapprochement bancaire" })).getByRole("button", { name: "Supprimer" }));
    const confirmation = await screen.findByRole("alertdialog");
    expect(confirmation.textContent).toMatch(/« Rapprochement bancaire » sera supprimée/);
    fireEvent.click(within(confirmation).getByRole("button", { name: "Supprimer la tâche" }));
    await waitFor(() => expect(etat.deleteTache).toHaveBeenCalledWith("t2"));
  });

  it("laisse en lecture seule la tâche interne d'une société", () => {
    monter();
    fireEvent.click(pile("À faire"));
    const carte = screen.getByRole("article", { name: "Inventaire interne" });
    expect(within(carte).queryByRole("button", { name: /Commencer/ })).toBeNull();
    expect(within(carte).queryByRole("group", { name: /^Actions :/ })).toBeNull();
  });

  it("n'offre au collaborateur que d'avancer ses propres tâches, sans ligne d'ajout ni menu", () => {
    droits = collaborateur;
    monter();
    expect(screen.getByRole("heading", { level: 1, name: "Mes tâches" })).toBeTruthy();
    expect(screen.queryByRole("form", { name: "Nouvelle tâche" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Terminer/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Modifier" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Supprimer" })).toBeNull();
    fireEvent.click(pile("À faire"));
    expect(screen.getByRole("button", { name: "Commencer : Contrôle TVA" })).toBeTruthy();
  });

  it("crée une tâche depuis la ligne d'ajout, qui dit ce qui manque", async () => {
    etat.addTache.mockResolvedValue(undefined);
    monter();
    const ajout = screen.getByRole("form", { name: "Nouvelle tâche" });
    expect(within(ajout).getByText("Écrivez, choisissez la société, appuyez sur Entrée.")).toBeTruthy();
    expect((within(ajout).getByRole("button", { name: "Ajouter" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(ajout).getByLabelText("Intitulé de la tâche"), { target: { value: "Lettrage clients" } });
    expect(within(ajout).getByText("Il manque : la société")).toBeTruthy();
    await choisir(within(ajout).getByLabelText("Société"), "Delta SARL");
    fireEvent.click(within(ajout).getByRole("button", { name: "Ajouter" }));
    await waitFor(() => expect(etat.addTache).toHaveBeenCalledWith(expect.objectContaining({ titre: "Lettrage clients", societeId: "s2", assigneId: null })));
  });

  it("déplie à la demande les dates et les précisions, sans autre formulaire", async () => {
    etat.addTache.mockClear();
    monter();
    const ajout = screen.getByRole("form", { name: "Nouvelle tâche" });
    const date = within(ajout).getByRole("button", { name: "Date" });
    expect(date.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(date);
    expect(date.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(within(ajout).getByRole("button", { name: "Ajouter des précisions" }));
    fireEvent.change(within(ajout).getByLabelText("Intitulé de la tâche"), { target: { value: "Inventaire de fin d'année" } });
    await choisir(within(ajout).getByLabelText("Société"), "Atlas Conseil");
    fireEvent.change(within(ajout).getByLabelText("Précisions"), { target: { value: "Compter le stock du dépôt." } });
    await choisir(within(ajout).getByLabelText("Pour qui"), "Karim Trabelsi");
    fireEvent.change(within(ajout).getByLabelText("Fin prévue"), { target: { value: "2026-12-20" } });
    expect(within(ajout).getByRole("alert")).toBeTruthy();
    expect((within(ajout).getByRole("button", { name: "Ajouter" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(ajout).getByLabelText("Début prévu"), { target: { value: "2026-12-14" } });
    expect((within(ajout).getByRole("button", { name: "Ajouter" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(within(ajout).getByRole("button", { name: "Ajouter" }));
    await waitFor(() =>
      expect(etat.addTache).toHaveBeenCalledWith({
        titre: "Inventaire de fin d'année",
        description: "Compter le stock du dépôt.",
        societeId: "s1",
        assigneId: "e2",
        module: null,
        debutPrevu: "2026-12-14",
        finPrevue: "2026-12-20",
      }),
    );
  });

  it("filtre par collaborateur avec la liste de la table", async () => {
    monter();
    expect(screen.queryByRole("combobox", { name: "Filtrer par collaborateur" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filtrer" }));
    await choisir(screen.getByRole("combobox", { name: "Filtrer par collaborateur" }), "Amira Ben Salah");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["1À faire", "0En cours", "1Terminées"]);
    expect(screen.getByRole("combobox", { name: "Filtrer par collaborateur" }).textContent).toContain("Amira Ben Salah");
  });

  it("ouvre les tâches d'une personne depuis la charge de l'équipe (?personne=)", () => {
    monter("/taches?personne=e1");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["1À faire", "0En cours", "1Terminées"]);
    expect(screen.getByRole("combobox", { name: "Filtrer par collaborateur" }).textContent).toContain("Amira Ben Salah");
  });

  it("cherche sans accents et propose de tout afficher", () => {
    monter();
    fireEvent.change(screen.getByLabelText("Chercher une tâche"), { target: { value: "declaration" } });
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["0À faire", "0En cours", "1Terminées"]);
    fireEvent.change(screen.getByLabelText("Chercher une tâche"), { target: { value: "introuvable" } });
    expect(screen.getByText("Aucune tâche ne correspond.")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Tout afficher" })[0]);
    expect(titres()).toEqual(["Rapprochement bancaire"]);
  });

  it("sur téléphone, montre une ligne par tâche, qu'on touche pour voir le reste et agir", async () => {
    telephone = true;
    monter();
    const ligne = screen.getByRole("article", { name: "Rapprochement bancaire" });
    expect(ligne.textContent).toContain("Delta SARL, Karim, jusqu'au 17 déc.");
    expect(within(ligne).queryByRole("button", { name: "Modifier" })).toBeNull();
    fireEvent.click(within(ligne).getByRole("button", { name: /Rapprochement bancaire.*Delta/ }));
    expect(within(ligne).getByRole("link", { name: "Ouvrir le dossier" }).getAttribute("href")).toBe("/?societe=s2");
    const gestes = within(ligne).getByRole("group", { name: "Actions : Rapprochement bancaire" });
    expect(within(gestes).getAllByRole("button").map((m) => m.textContent)).toEqual(["Remettre à faire", "Modifier", "Supprimer"]);
    fireEvent.click(within(ligne).getByRole("button", { name: "Terminer : Rapprochement bancaire" }));
    await waitFor(() => expect(setTacheStatut).toHaveBeenCalledWith("t2", "termine"));
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("sur téléphone, « Nouvelle tâche » ouvre la saisie en bas de l'écran", async () => {
    telephone = true;
    etat.addTache.mockClear();
    etat.addTache.mockResolvedValue(undefined);
    monter();
    expect(screen.queryByRole("form", { name: "Nouvelle tâche" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Nouvelle tâche" }));
    const ajout = screen.getByRole("form", { name: "Nouvelle tâche" });
    fireEvent.change(within(ajout).getByLabelText("Intitulé de la tâche"), { target: { value: "Lettrage clients" } });
    await choisir(within(ajout).getByLabelText("Société"), "Delta SARL");
    fireEvent.click(within(ajout).getByRole("button", { name: "Ajouter" }));
    await waitFor(() => expect(etat.addTache).toHaveBeenCalled());
    await waitFor(() => expect(screen.queryByRole("form", { name: "Nouvelle tâche" })).toBeNull());
  });

  it("reste accessible, boutons de carte compris", async () => {
    const { container } = monter();
    expect(screen.getByRole("group", { name: "Actions : Rapprochement bancaire" })).toBeTruthy();
    expect(await violationsAxe(container)).toEqual([]);
  });
});
