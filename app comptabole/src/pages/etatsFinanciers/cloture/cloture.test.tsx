// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Societe } from "@/types";
import { useData } from "@/store/data";
import { violationsAxe } from "@/test/axe";
import { CloturePage } from "./CloturePage";
import GrillePage from "./GrillePage";
import LiassePage from "./LiassePage";

// Données SYNTHÉTIQUES uniquement.
const postes = (k: number) => ({
  "actif.clients": 1000 * k,
  "actif.liquidites": 500 * k,
  "passif.fournisseurs": -700 * k,
  "passif.capital": -800 * k,
  "cpc.ventes": -3000 * k,
  "cpc.achats_marchandises": 2000 * k,
});
const POSTES = ["2026", "2025"].map((exercice, i) => ({
  exercice,
  postes: postes(2 - i),
  postesDebit: {},
  postesCredit: {},
  codes: { CL1: 1000, "": 0 },
  caLocalSuggere: 3000,
  caExportSuggere: 0,
}));
const LIGNES = [
  { id: "l1", ordre: 1, compte: "411000", libelle: "Clients", debit: 2000, credit: 0, affectat: "CL1", solde: 2000 },
  { id: "l2", ordre: 2, compte: "401000", libelle: "Fournisseurs", debit: 0, credit: 1400, affectat: "", solde: -1400 },
  { id: "l3", ordre: 3, compte: "512000", libelle: "Banque", debit: 0, credit: 600, affectat: "BQ9", solde: -600 },
];
const REPONSES: [RegExp, unknown][] = [
  [/^\/balances\/postes/, POSTES],
  [/^\/balances\/(immo|financement)-mouvements/, []],
  [/^\/balances\/tdrf-(lignes|parametres)/, []],
  [/^\/balances\/b26$/, { id: "b26", societeId: "s1", exercice: "2026", note: "", creeLe: "2026-01-01", majLe: "2026-12-01", lignes: LIGNES }],
  [
    /^\/balances\?/,
    [
      { id: "b26", societeId: "s1", exercice: "2026", note: "", creeLe: "2026-01-01", majLe: "2026-12-01" },
      { id: "b25", societeId: "s1", exercice: "2025", note: "", creeLe: "2025-01-01", majLe: "2025-12-01" },
    ],
  ],
  [/^\/grille-affectat/, { codes: [{ code: "CL1", libelle: "Clients", poste: "actif.clients", majLe: "x" }, { code: "BQ9", libelle: "", poste: "", majLe: "x" }], comptes: [{ compte: "411000", affectatCode: "CL1", libelleCompte: "Clients", majLe: "x" }] }],
  [/^\/immobilisations\/categories/, []],
  [/^\/immobilisations\/biens/, []],
  [/^\/notes\/modele/, { texte: "Les états de {{SOCIETE}} pour {{EXERCICE}}.", majLe: null }],
  [/^\/notes\/fiche-societe/, { societeId: "s1", formeJuridique: "SARL", statutFiscal: "", dateCreation: null, capitalInitial: 0, partsInitiales: 0, valeurNominale: 0, objetSocial: [], associes: [], majLe: null }],
  [/^\/notes\/exercice/, { societeId: "s1", exercice: "2026", texteOverride: "", blocsLibres: [], majLe: null }],
  [/^\/notes\//, []],
];
const appels = vi.hoisted(() => ({ ecritures: [] as string[] }));
vi.mock("@/lib/api", async (orig) => {
  const vrai = await orig<typeof import("@/lib/api")>();
  const get = async (path: string) => {
    const r = REPONSES.find(([m]) => m.test(path));
    if (!r) throw new Error(`GET inattendu ${path}`);
    return structuredClone(r[1]);
  };
  const ecrit = async (path: string, data?: unknown) => (appels.ecritures.push(path), data ?? {});
  return { ...vrai, api: { get, post: ecrit, put: ecrit, patch: ecrit, delete: ecrit, del: ecrit } };
});
vi.mock("@/components/layout/casier/OutilsCasier", () => ({ OutilsCasier: () => null }));
const perm = vi.hoisted(() => ({ lectureSeule: false, isAdmin: true }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ ...perm, isCollaborateur: false, poste: "admin", can: () => true, canSeeSociete: () => true, societeIds: ["s1"] }),
}));

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => undefined;
  useData.setState({ societes: [{ id: "s1", raisonSociale: "Atlas Conseil", code: "ATL", rne: "1234567A" } as Societe] });
});
afterEach(() => {
  cleanup();
  appels.ecritures.length = 0;
});

const monter = (adresse: string) =>
  render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route path="/etats-financiers/:societeId/imprimer" element={<LiassePage />} />
        <Route path="/etats-financiers/:societeId/:balanceId?" element={<CloturePage />} />
        <Route path="/grille-affectat" element={<GrillePage />} />
      </Routes>
    </MemoryRouter>,
  );

// Le contrôle axe peut dépasser 5 s quand toute la suite tourne.
describe("clôture d'un exercice", { timeout: 20_000 }, () => {
  it("chiffres, étapes, compte sans poste ; les étapes s'ouvrent sur place", async () => {
    monter("/etats-financiers/s1/b26");
    expect(await screen.findByRole("heading", { name: "Atlas Conseil", level: 1 })).toBeTruthy();
    const etapes = await screen.findByRole("list", { name: "Clôture de l'exercice 2026" });
    expect(within(etapes).getByText("Importer la balance")).toBeTruthy();
    // La balance est importée : l'étape suivante est l'affectation, avec le compte dont le code n'a pas de poste.
    expect(await screen.findByRole("button", { name: "Affecter le compte 512000" })).toBeTruthy();
    expect(screen.queryByText("401000")).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("les annexes : chaque intercalaire ouvre sa feuille sans erreur", async () => {
    monter("/etats-financiers/s1/b26");
    const annexes = await screen.findByRole("button", { name: /Compléter les annexes/ });
    fireEvent.click(annexes);
    const onglets = await screen.findAllByRole("tab");
    expect(onglets.map((o) => o.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("TDRF")]));
    for (const o of onglets) {
      fireEvent.click(o);
      await waitFor(() => expect(o.getAttribute("aria-selected")).toBe("true"));
    }
    expect(screen.getByRole("tabpanel")).toBeTruthy();
    // Sans paramètres TDRF, le chiffre d'affaires lu dans la balance s'enregistre une fois (comme l'ancien écran).
    await waitFor(() => expect(appels.ecritures).toContain("/balances/tdrf-parametres"));
  });
});

// Le contrôle axe peut dépasser 5 s quand toute la suite tourne.
describe("liasse et grille", { timeout: 20_000 }, () => {
  it("la liasse rassemble toutes les feuilles, synthèse et contrôle compris", async () => {
    monter("/etats-financiers/s1/imprimer?balance=b26");
    const choix = await screen.findByRole("group", { name: "Contenu de la liasse" });
    fireEvent.click(within(choix).getByRole("button", { name: /Synthèse AFFECTAT/ }));
    fireEvent.click(within(choix).getByRole("button", { name: /Contrôle/ }));
    expect(await screen.findByText("Exercice clos le 31 décembre 2026")).toBeTruthy();
    expect(screen.getByText("Montants exprimés en dinars tunisiens")).toBeTruthy();
    for (const t of ["Bilan actif", "Tableau de détermination du résultat fiscal", "Contrôles"])
      expect(screen.getAllByRole("heading", { name: t }).length).toBeGreaterThan(0);
    // En lecture, rien ne s'enregistre tout seul.
    expect(appels.ecritures.filter((p) => /tdrf|financement|immo/.test(p))).toEqual([]);
  });

  it("la grille filtre les codes sans poste", async () => {
    monter("/grille-affectat");
    expect(await screen.findByText("CL1")).toBeTruthy();
    fireEvent.click(within(screen.getByRole("group", { name: "Poste" })).getByRole("button", { name: "Sans poste" }));
    expect(screen.queryByText("CL1")).toBeNull();
    expect(screen.getByText("BQ9")).toBeTruthy();
  });
});
