// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Societe } from "@/types";
import { useData } from "@/store/data";
import { violationsAxe } from "@/test/axe";
import { LotsPage } from "./LotsPage";
import { SocietesStock } from "./SocietesStock";

// Données SYNTHÉTIQUES uniquement.
const ligne = (designation: string, quantite: number, montant: number) => ({ id: `${designation}-${montant}`, designation, quantite, unite: "T", prixUnitaire: montant / quantite, montantDevise: montant, montantTnd: montant });
const lot = (id: string, patch: Record<string, unknown>) => ({
  id, ordre: 1, societeId: "s1", natureMarchandise: "CIMENT", note: "", ecart: 0, ecartUnite: "T", ecartParDesignation: [], creeLe: "", majLe: "",
  achatDate: "2026-01-04", achatNumFacture: `FA-${id}`, fournisseur: "CIMENTS DU NORD", achatDevise: "TND", achatCours: 0, achatLignes: [ligne("CIMENT", 10, 1000)], achatDocDataUrl: "data:image/png;base64,AA==",
  venteDate: "2026-02-01", venteNumFacture: `FV-${id}`, client: "BATIR", venteDevise: "TND", venteCours: 0, venteLignes: [ligne("CIMENT", 10, 1500)], venteDocDataUrl: "data:image/png;base64,AA==",
  douaneNumDeclaration: "", douaneDate: null, douaneTypeDeclaration: "", douaneTauxChange: 0, douaneValeurTnd: 0, douanePtfn: 0, douaneExportateur: "", douaneImportateur: "", douaneDocDataUrl: "",
  ...patch,
});
const LOTS = [
  // Le nom affiché d'un lot vient des produits de ses factures.
  lot("1", { natureMarchandise: "CIMENT GRIS", achatLignes: [ligne("CIMENT GRIS", 10, 1000)], venteLignes: [ligne("CIMENT GRIS", 10, 1500)] }),
  lot("2", { natureMarchandise: "SABLE", achatLignes: [ligne("SABLE", 10, 1000)], venteLignes: [ligne("SABLE", 10, 1500)], venteDevise: "EUR", venteCours: 0, venteNumFacture: "FV-2" }),
];
const REPONSES: [RegExp, unknown][] = [
  [/^\/stock\/mouvements\?/, LOTS],
  [/^\/stock\/synthese/, { s1: { mouvements: 2, dernierLe: "2026-02-01", valeur: 0, alertes: 0, coursManquants: 1, enDevise: 1 }, s2: { mouvements: 0, dernierLe: null, valeur: 0, alertes: 0, coursManquants: 0, enDevise: 0 } }],
  [/^\/stock\/compteurs/, {}],
  [/^\/fournisseurs\?/, { factures: [{ id: "1", devise: "TND", montant: 1000 }], reglements: [] }],
  [/^\/cours-change/, { devises: [], cours: [], coursUsd: [] }],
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
vi.mock("@/pages/conversions/useIdentiteCabinet", () => ({ useIdentiteCabinet: () => ({ logo: null, cabinet: null }) }));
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
afterEach(cleanup);

const monter = (adresse: string) =>
  render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route path="/stock" element={<SocietesStock />} />
        <Route path="/stock/:societeId" element={<LotsPage />} />
      </Routes>
    </MemoryRouter>,
  );

describe("stock, l'entrée", () => {
  it("montre les sociétés qui ont des lots, celles à regarder en premier, et peut afficher les autres", async () => {
    monter("/stock");
    const regarder = await screen.findByRole("region", { name: /À regarder/ });
    expect(within(regarder).getByText("Atlas Négoce")).toBeTruthy();
    expect(within(regarder).getByText("1 cours de change manquant")).toBeTruthy();
    expect(screen.queryByText("Béta Services")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Toutes" }));
    expect(screen.getByText("Béta Services")).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });
});

describe("les fiches de lot", () => {
  it("met les lots à compléter devant, avec ce qui manque, et le reste à payer en tête", async () => {
    monter("/stock/s1");
    const aCompleter = await screen.findByRole("region", { name: /À compléter/ });
    expect(within(aCompleter).getByText("SABLE")).toBeTruthy();
    expect(within(aCompleter).getByText(/Cours EUR de la vente manquant/)).toBeTruthy();
    const complets = screen.getByRole("region", { name: /Complets/ });
    expect(within(complets).getByText("CIMENT GRIS")).toBeTruthy();
    expect(within(complets).getByText(/Marge \+500/)).toBeTruthy();
    expect(screen.getByText("Reste à payer aux fournisseurs").closest("div")?.textContent).toMatch(/1\s?000/);
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("ce qui manque ouvre la fiche sur place, sur l'éditeur du bon côté", async () => {
    monter("/stock/s1");
    fireEvent.click(await screen.findByRole("button", { name: /Cours EUR de la vente manquant/ }));
    const fiche = document.getElementById("lot-2") as HTMLElement;
    expect(within(fiche).getByRole("region", { name: "Modifier la vente" })).toBeTruthy();
    fireEvent.click(within(fiche).getByRole("button", { name: "Annuler la modification" }));
    expect(within(fiche).getByRole("region", { name: "Facture de vente" })).toBeTruthy();
  });

  it("« Nouveau lot » ouvre la saisie au-dessus des piles", async () => {
    monter("/stock/s1");
    await screen.findByText("CIMENT GRIS");
    fireEvent.click(screen.getAllByRole("button", { name: "Nouveau lot" })[0]);
    expect(screen.getByRole("region", { name: "Nouveau lot" })).toBeTruthy();
    expect(screen.getByLabelText("Marchandise")).toBeTruthy();
  });
});
