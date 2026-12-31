// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Societe } from "@/types";
import { useData } from "@/store/data";
import { violationsAxe } from "@/test/axe";
import { BanqueSocietes } from "@/pages/banque/releve/BanqueSocietes";
import { ReleveBanque } from "@/pages/banque/releve/ReleveBanque";
import { ComptesFournisseurs } from "./ComptesFournisseurs";
import { FournisseursSocietes } from "./FournisseursSocietes";

// Données SYNTHÉTIQUES uniquement.
const suivi = { numProforma: "", dateProforma: null, montantProforma: 0, qteProforma: 0, etatProforma: "", numTitre: "", etatChargement: "", vuPasse: "" };
const facture = (id: string, cle: string, nom: string, num: string, date: string, montant: number) => ({
  id, fournisseur: nom, fournisseurCle: cle, numFacture: num, date, devise: "TND", cours: 0, quantite: 10, designation: "CIMENT", prixUnitaire: montant / 10, montant, montantTnd: montant, venteNumFacture: "", douaneNumDeclaration: "", suivi,
});
const FOURNISSEURS = {
  factures: [facture("f1", "nord", "CIMENTS DU NORD", "FA-1", "2026-01-04", 1000), facture("f2", "nord", "CIMENTS DU NORD", "FA-2", "2026-02-04", 500), facture("f3", "sud", "SABLES DU SUD", "FS-1", "2026-01-10", 300)],
  reglements: [{ id: "r1", fournisseurCle: "nord", date: "2026-01-20", mode: "virement", reference: "VIR 1", banque: "BIAT", devise: "TND", cours: 0, rsTaux: 0, rsNumero: "", rsMontant: 0, note: "", mouvementBancaireId: null, brut: 1000, vire: 1000, affectations: [{ mouvementId: "f1", montant: 1000 }] }],
  fusions: [],
};
const mouvement = (id: string, dateOp: string, libelle: string, debit: number, credit: number, type: string) => ({
  id, compteId: "c1", dateOp, dateValeur: null, libelle, details: "", reference: "", numPiece: "", debit, credit, type, aRevoir: false, note: "", affecteClient: 0, reglementsClient: [], cours: null, reglementId: null, fournisseurCle: null,
});
const BANQUE = {
  comptes: [{ id: "c1", banque: "BIAT", devise: "TND", numero: "0001", soldeDepart: 2000, dateDepart: "2025-12-31", soldeReel: null, dateReel: null }],
  mouvements: [mouvement("m1", "2026-01-12", "Encaissement BATIR", 0, 900, "encaissement_client"), mouvement("m2", "2026-02-15", "VIR SABLES DU SUD", 300, 0, "paiement_fournisseur")],
  releves: [{ compteId: "c1", mois: "2026-01", soldeReel: 2900, note: "" }],
  enCours: [],
};
const REPONSES: [RegExp, unknown][] = [
  [/^\/fournisseurs\/synthese/, [
    { societeId: "s1", fournisseurs: 2, factures: 3, impayees: 2, soldes: [{ devise: "TND", montant: 800 }], reglements: 1, dernierReglement: "2026-01-20", paiementsARapprocher: 1, doublons: 0, reglementsAvantFacture: 0, principaux: [{ nom: "CIMENTS DU NORD", soldes: [{ devise: "TND", montant: 500 }] }] },
  ]],
  [/^\/fournisseurs\?/, FOURNISSEURS],
  [/^\/banque\/synthese/, [
    { societeId: "s1", comptes: [{ id: "c1", banque: "BIAT", devise: "TND", solde: 2600 }], mouvements: 2, dernierMouvement: "2026-02-15", paiementsARapprocher: 1, aRevoir: 0, annee: 2026, mois: ["ok", "saisir", null, null, null, null, null, null, null, null, null, null], moisEnEcart: 0, moisASaisir: 1, ecarts: [], aSaisir: [{ mois: "2026-02", devise: "TND", banque: "BIAT" }] },
  ]],
  [/^\/banque\/coherence/, { alertes: [] }],
  [/^\/banque\?/, BANQUE],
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
afterEach(cleanup);

const monter = (adresse: string) =>
  render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route path="/fournisseurs" element={<FournisseursSocietes />} />
        <Route path="/fournisseurs/:societeId" element={<ComptesFournisseurs />} />
        <Route path="/banque" element={<BanqueSocietes />} />
        <Route path="/banque/:societeId" element={<ReleveBanque />} />
      </Routes>
    </MemoryRouter>,
  );

describe("fournisseurs, l'entrée", () => {
  it("met devant les sociétés qui ont des factures à régler, avec leurs plus gros soldes dus", async () => {
    monter("/fournisseurs");
    const traiter = await screen.findByRole("region", { name: /À traiter/ });
    expect(within(traiter).getByText("Atlas Négoce")).toBeTruthy();
    expect(within(traiter).getByText(/2 fournisseurs · 2 à régler/)).toBeTruthy();
    expect(within(traiter).getByText("1 paiement à rapprocher")).toBeTruthy();
    expect(within(traiter).getByText("800,000")).toBeTruthy();
    expect(screen.queryByText("Béta Services")).toBeNull();
    expect(await violationsAxe(document.body)).toEqual([]);
  });
});

describe("le compte d'un fournisseur", () => {
  it("donne une ligne par fournisseur, et ouvre sur place son grand-livre avec le solde qui court", async () => {
    monter("/fournisseurs/s1");
    const nord = await screen.findByRole("button", { name: "CIMENTS DU NORD" });
    expect(screen.getByRole("button", { name: "SABLES DU SUD" })).toBeTruthy();
    expect(screen.getByText("1 en banque")).toBeTruthy();
    fireEvent.click(nord);
    expect(nord.getAttribute("aria-expanded")).toBe("true");
    const livre = screen.getByRole("table", { name: /Grand-livre de CIMENTS DU NORD/ });
    const lignes = within(livre).getAllByRole("row");
    // En-tête, FA-1, règlement, FA-2 : le solde dû est écrit une fois, sur le fournisseur.
    expect(lignes).toHaveLength(4);
    expect(within(lignes[2]).getByRole("button", { name: "Modifier" })).toBeTruthy();
    expect(within(lignes[2]).getByRole("button", { name: "Supprimer" })).toBeTruthy();
    expect(lignes[2].textContent).toMatch(/Virement/);
    expect(lignes[3].textContent).toMatch(/500/);
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("prépare le règlement d'un paiement en banque, depuis « À traiter », dans le compte du fournisseur cité", async () => {
    monter("/fournisseurs/s1");
    const traiter = await screen.findByRole("region", { name: "À traiter" });
    fireEvent.click(within(traiter).getByRole("button", { name: "Choisir la facture" }));
    // Le règlement s'ouvre dans une fenêtre : la page est derrière.
    expect(screen.getByRole("button", { name: "SABLES DU SUD", hidden: true }).getAttribute("aria-expanded")).toBe("true");
    const form = screen.getByRole("form", { name: "Nouveau règlement" });
    expect(within(form).getByText(/Paiement en banque du 15\/02\/2026/)).toBeTruthy();
    expect(within(form).getByRole("button", { name: "Enregistrer et rapprocher" })).toBeTruthy();
  });

  it("filtre les fournisseurs qui ont encore un solde dû", async () => {
    monter("/fournisseurs/s1");
    await screen.findByRole("button", { name: "CIMENTS DU NORD" });
    fireEvent.click(screen.getByRole("button", { name: /factures à régler/ }));
    expect(screen.getByRole("button", { name: "CIMENTS DU NORD" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "SABLES DU SUD" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /paiement en banque à rapprocher/ }));
    expect(screen.queryByRole("button", { name: "CIMENTS DU NORD" })).toBeNull();
  });
});

describe("banque, le relevé", () => {
  it("montre la chemise de la société avec ses comptes", async () => {
    monter("/banque");
    const traiter = await screen.findByRole("region", { name: /À traiter/ });
    expect(within(traiter).getByText("Atlas Négoce")).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("donne un intercalaire par compte et un mois par ligne, qui s'ouvre sur place", async () => {
    monter("/banque/s1");
    const onglet = await screen.findByRole("tab", { name: /BIAT TND/ });
    expect(onglet.getAttribute("aria-selected")).toBe("true");
    const feuille = screen.getByRole("tabpanel");
    const mois = within(feuille).getAllByRole("button", { expanded: false }).filter((b) => /janvier|février/i.test(b.textContent ?? ""));
    expect(mois.length).toBeGreaterThanOrEqual(2);
    fireEvent.click(mois.find((b) => /janvier/i.test(b.textContent ?? ""))!);
    expect(within(feuille).getByText("Encaissement BATIR")).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });
});
