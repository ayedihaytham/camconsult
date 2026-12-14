// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Societe } from "@/types";
import { useData } from "@/store/data";
import { useSuiviDevise } from "@/store/suiviDevise";
import { violationsAxe } from "@/test/axe";
import { DeviseSocietes } from "./DeviseSocietes";
import { ReleveDevise } from "./ReleveDevise";

// Données SYNTHÉTIQUES uniquement.
const facture = (id: string, p: Record<string, unknown>) => ({
  id, suiviId: "f1", lotId: null, ordre: 0, nFacture: id, nSecondaire: "", dateFacture: null, modePaiement: "BANK TRANSFER", designationProduit: "Huile d'olive", fournisseur: "",
  qteTonnes: 0, pu: 0, montantTotal: 0, avoirMontant: null, avoirDate: null, mouvementStockId: null, achatNumFacture: "", achatDate: null, achatDevise: "", achatMontant: null, regle: 0, reste: 0, ...p,
});
const FICHE = {
  id: "f1", societeId: "s1", client: "RUSPINA IMPORT", exercice: "2026", devise: "EUR", note: "", soldeOuverture: 0, creeLe: "", majLe: "",
  lots: [],
  factures: [
    facture("94/2026", { ordre: 1, dateFacture: "2026-02-10", qteTonnes: 20, pu: 4000, montantTotal: 80000, regle: 50000, reste: 30000 }),
    facture("95/2026", { ordre: 2, dateFacture: "2026-03-01", qteTonnes: 5, pu: 4000, montantTotal: 20000, reste: 20000 }),
  ],
  mouvements: [
    { id: "r1", suiviId: "f1", lotId: null, ordre: 1, type: "reglement", libelle: "Virement fact 94/2026", date: "2026-02-28", montant: 50000, mouvementBancaireId: null, banqueDate: null, banqueLibelle: "", affectations: [{ factureId: "94/2026", montant: 50000 }] },
  ],
  totalVentes: 100000, totalVentesLots: 0, totalCharges: 0, totalAvoir: 0, totalReglements: 50000, totalEcartsLots: 0, solde: 50000,
};
const RESUME = { id: "f1", societeId: "s1", client: "RUSPINA IMPORT", exercice: "2026", devise: "EUR", note: "", soldeOuverture: 0, creeLe: "", majLe: "", totalVentes: 100000, solde: 50000, nbFactures: 2, dernierReglement: "2026-02-28", stockAReprendre: 1 };
const REPONSES: [RegExp, unknown][] = [
  [/^\/suivi-devise\/synthese/, [{ societeId: "s1", fiches: 1, dus: [{ devise: "EUR", montant: 50000 }], soldees: 0, aReprendre: 1, sansFiche: 0, majLe: null }]],
  [/^\/suivi-devise\/stock-clients/, []],
  [/^\/suivi-devise\/f1\/stock-ventes/, [{ mouvementId: "v1", client: "RUSPINA IMPORT", nFacture: "96/2026", dateFacture: "2026-03-15", designationProduit: "Huile", fournisseur: "", qteTonnes: 10, pu: 4000, montantTotal: 40000, achatNumFacture: "", achatDate: null, achatDevise: "", achatMontant: 0 }]],
  [/^\/suivi-devise\/f1$/, FICHE],
  [/^\/suivi-devise\?/, [RESUME]],
  [/^\/banque\/coherence/, { alertes: [] }],
  [/^\/banque\?/, { comptes: [], mouvements: [], releves: [], enCours: [] }],
];
vi.mock("@/lib/api", async (orig) => {
  const vrai = await orig<typeof import("@/lib/api")>();
  const get = async (path: string) => {
    const r = REPONSES.find(([m]) => m.test(path));
    return r ? structuredClone(r[1]) : [];
  };
  const ecrit = async (_path: string, data?: unknown) => data ?? {};
  return { ...vrai, api: { get, post: ecrit, put: ecrit, patch: ecrit, delete: ecrit, del: ecrit } };
});
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ lectureSeule: false, isAdmin: true, isCollaborateur: false, poste: "admin", can: () => true, canSeeSociete: () => true, societeIds: ["s1", "s2"] }),
}));
vi.mock("@/hooks/useSocieteActive", () => ({ useSocieteActive: () => null }));

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => undefined;
  useData.setState({
    hydrated: true,
    societes: [
      { id: "s1", raisonSociale: "Atlas Négoce", code: "ATL", rne: "1234567A", theme: "PME", statut: "actif" } as Societe,
      { id: "s2", raisonSociale: "Béta Services", code: "BET", rne: "7654321B", theme: "PME", statut: "actif" } as Societe,
    ],
  });
});
beforeEach(() => useSuiviDevise.setState({ list: [], current: null, synthese: null }));
afterEach(cleanup);

const monter = (adresse: string) =>
  render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route path="/suivi-devise" element={<DeviseSocietes />} />
        <Route path="/suivi-devise/:societeId" element={<ReleveDevise />} />
        <Route path="/suivi-devise/:societeId/:suiviId" element={<ReleveDevise />} />
      </Routes>
    </MemoryRouter>,
  );

/** Aucune trace de l'ancien design : ni fenêtre modale, ni liste déroulante native, ni case à cocher. */
const sansAncienDesign = () => {
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.querySelector("select, [role=combobox], input[type=checkbox], [role=switch]")).toBeNull();
};

describe("suivi client devise, l'entrée", () => {
  it("met devant la société dont un client doit encore, avec son restant dû par devise", async () => {
    monter("/suivi-devise");
    const suivre = await screen.findByRole("region", { name: /À suivre/ });
    expect(within(suivre).getByText("Atlas Négoce")).toBeTruthy();
    expect(within(suivre).getByText("1 vente du stock à reprendre")).toBeTruthy();
    expect(within(suivre).getByRole("list", { name: "Restant dû par devise" }).textContent).toMatch(/50\s000,00\s*EUR/);
    expect(screen.queryByText("Béta Services")).toBeNull();
    sansAncienDesign();
    expect(await violationsAxe(document.body)).toEqual([]);
  });
});

describe("le relevé d'une fiche", () => {
  it("ouvre la fiche sur place : le calcul, puis une ligne par pièce avec le solde courant", async () => {
    monter("/suivi-devise/s1");
    const client = await screen.findByRole("button", { name: "RUSPINA IMPORT" });
    expect(client.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(client);
    const releve = await screen.findByRole("list", { name: "Relevé de RUSPINA IMPORT" });
    expect(screen.getByRole("button", { name: "RUSPINA IMPORT" }).getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("region", { name: "Calcul du solde" }).textContent).toMatch(/Reste dû par le client/);
    const lignes = within(releve).getAllByRole("listitem");
    expect(lignes.map((l) => within(l).getAllByRole("button")[0].textContent)).toEqual(["94/2026", "Règlement", "95/2026"]);
    expect(lignes[1].textContent).toMatch(/30\s000,00/);
    expect(lignes[2].textContent).toMatch(/50\s000,00/);
    sansAncienDesign();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("une pièce ouvre son détail dessous, et une nouvelle facture s'ouvre en tête du relevé", async () => {
    monter("/suivi-devise/s1/f1");
    const piece = await screen.findByRole("button", { name: "94/2026" });
    fireEvent.click(piece);
    expect(piece.getAttribute("aria-expanded")).toBe("true");
    const detail = document.getElementById(piece.getAttribute("aria-controls")!)!;
    expect(within(detail).getByText("Reste à encaisser")).toBeTruthy();
    expect(within(detail).getByText(/Règlement du 28\/02\/2026/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Facture" }));
    const form = screen.getByRole("form", { name: "Nouvelle facture" });
    const releve = screen.getByRole("list", { name: "Relevé de RUSPINA IMPORT" });
    expect(form.compareDocumentPosition(releve) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    sansAncienDesign();
  });

  it("la reprise du stock s'ouvre sous les gestes de la fiche", async () => {
    monter("/suivi-devise/s1/f1");
    fireEvent.click(await screen.findByRole("button", { name: /Reprendre du stock/ }));
    const panneau = await screen.findByRole("region", { name: /stock/i });
    expect(await within(panneau).findByText("96/2026")).toBeTruthy();
    expect(within(panneau).getByRole("button", { name: /Reprendre/ })).toBeTruthy();
    sansAncienDesign();
  });
});
