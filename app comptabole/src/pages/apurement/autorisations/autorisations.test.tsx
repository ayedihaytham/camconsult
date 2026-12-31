// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Societe } from "@/types";
import type { ApurementControl, ApurementRecord } from "@/types/apurement";
import { useData } from "@/store/data";
import { violationsAxe } from "@/test/axe";
import { ApurementAutorisations } from "./ApurementAutorisations";
import { ApurementSocietes } from "./ApurementSocietes";

// Données SYNTHÉTIQUES uniquement.
const r = (id: string, o: Partial<ApurementRecord> = {}): ApurementRecord => ({ id, societeId: "s1", version: 1, ...o });
let factures: ApurementRecord[] = [];
let controles: ApurementControl[] = [];
let declarations: { id: string; version: number; statut: string; depot?: string | null }[] = [];
const appels: { methode: string; path: string; data: unknown }[] = [];
const refs = {
  autorisations: [r("a1", { numero: "AUT-10", statutInterne: "active", plafondHtMillimes: "1000000", dateDebut: "2026-01-01", dateFin: "2026-12-31" })],
  fournisseurs: [r("f1", { raisonSociale: "Atlas Équipement", matriculeFiscalRaw: "1234567a" })],
  bcs: [r("b1", { numero: "BC-1", autorisationId: "a1", fournisseurId: "f1", dateBc: "2026-01-05" }), r("b2", { numero: "BC-2", autorisationId: "a1", fournisseurId: "f1" })],
};
const liste = (items: unknown[]) => ({ items, page: 1, size: 100, total: items.length, hasMore: false });

vi.mock("@/lib/api", async (orig) => {
  const vrai = await orig<typeof import("@/lib/api")>();
  const get = async (path: string) => {
    if (path.startsWith("/apurement/synthese"))
      return [
        { id: "s1", raisonSociale: "Atlas Négoce", factures: 3, bcs: 1, ht: "150000", tva: "28500", sansBc: 1, declaration: "brouillon", declarationVersion: 1, depot: null },
        { id: "s2", raisonSociale: "Béta Services", factures: 2, bcs: 1, ht: "1000", tva: "190", sansBc: 0, declaration: "valide", declarationVersion: 2, depot: "accepte" },
        { id: "s3", raisonSociale: "Gamma Calme", factures: 0, bcs: 0, ht: "0", tva: "0", sansBc: 0, declaration: null, depot: null },
      ];
    if (path.startsWith("/apurement/autorisations?")) return liste(refs.autorisations);
    if (path.startsWith("/apurement/fournisseurs?")) return liste(refs.fournisseurs);
    if (path.startsWith("/apurement/bcs?")) return liste(refs.bcs);
    if (path.startsWith("/apurement/factures?")) return liste(structuredClone(factures));
    if (path.startsWith("/apurement/controles?")) return { controls: structuredClone(controles), total: controles.length, page: 1, hasMore: false, totals: { ht: "0", tvaLignes: "0", tvaGlobale: "0", ecart: "0" }, provisoire: true };
    if (path.startsWith("/apurement/plafonds")) return { bcs: { b1: { ht: "950000", tva: "0" } }, autorisations: { a1: { ht: "950000", tva: "0" } } };
    if (path.startsWith("/apurement/declarations?")) return structuredClone(declarations);
    if (path.startsWith("/apurement/declarations/")) return { ...declarations[0], apercu: { totals: { ht: "150000", tvaLignes: "28500", ecart: "0" } }, exports: [], depots: [] };
    if (path.startsWith("/apurement/politique-calcul")) return [];
    if (path.startsWith("/apurement/bcs/b1/rapprochement")) return { periodes: [{ annee: 2026, trimestre: "T1", factures: 2, ht: "150000", tva: "28500" }], declarations: [] };
    return [];
  };
  const ecrit = (methode: string) => async (path: string, data?: unknown) => {
    appels.push({ methode, path, data });
    if (path === "/apurement/declarations") {
      declarations = [{ id: "d1", version: 1, statut: "brouillon" }];
      return declarations[0];
    }
    if (path.startsWith("/apurement/factures/")) {
      const id = path.split("/")[3];
      factures = factures.map((f) => (f.id === id ? { ...f, ...(data as object), version: f.version + 1 } : f));
      controles = controles.filter((c) => !(c.factureId === id && c.code === "BC_MANQUANT"));
      return factures.find((f) => f.id === id);
    }
    return data ?? {};
  };
  return { ...vrai, api: { get, post: ecrit("post"), put: ecrit("put"), patch: ecrit("patch"), delete: ecrit("delete") } };
});
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ lectureSeule: false, isAdmin: true, isCollaborateur: false, poste: "admin", can: () => true, canSeeSociete: () => true, canManageCollaborateurs: true, societeIds: ["s1", "s2", "s3"] }),
}));

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => undefined;
  useData.setState({
    hydrated: true,
    societes: [
      { id: "s1", raisonSociale: "Atlas Négoce", code: "ATL", rne: "1", theme: "PME", statut: "actif" } as Societe,
      { id: "s2", raisonSociale: "Béta Services", code: "BET", rne: "2", theme: "PME", statut: "actif" } as Societe,
    ],
  });
});
beforeEach(() => {
  appels.length = 0;
  declarations = [];
  factures = [
    r("x1", { numeroFacture: "F-100", bcId: "b1", fournisseurId: "f1", dateFacture: "2026-02-10", datePrecision: "day", montantHtMillimes: "100000", tvaSuspendueMillimes: "19000", tauxTvaBps: 1900, tvaMode: "auto", annee: 2026, trimestre: "T1", source: "manuel" }),
    r("x2", { numeroFacture: "F-101", bcId: "b1", fournisseurId: "f1", dateFacture: "2026-03-01", datePrecision: "day", montantHtMillimes: "49000", tvaSuspendueMillimes: "9310", tauxTvaBps: 1900, tvaMode: "auto", annee: 2026, trimestre: "T1", source: "manuel" }),
    r("x3", { numeroFacture: "F-200", bcId: null, fournisseurId: "f1", datePrecision: "month", dateBrute: "02/2026", montantHtMillimes: "1000", tvaSuspendueMillimes: "190", tauxTvaBps: 1900, tvaMode: "auto", annee: 2026, trimestre: "T1", source: "manuel" }),
  ];
  controles = [
    { code: "BC_MANQUANT", severity: "blocage", message: "Facture sans bon de commande.", factureId: "x3", fingerprint: "fp1", ack: null },
    { code: "DATE_INCOMPLETE", severity: "blocage", message: "Jour de facture inconnu.", factureId: "x3", fingerprint: "fp2", ack: null },
    { code: "TVA_MANUELLE", severity: "avertissement", message: "TVA corrigée à revoir.", factureId: "x2", fingerprint: "fp3", ack: null },
  ];
});
afterEach(cleanup);

const page = (chemin = "/apurement/s1?annee=2026&trimestre=T1") =>
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <Routes>
        <Route path="/apurement" element={<ApurementSocietes />} />
        <Route path="/apurement/:societeId" element={<ApurementAutorisations />} />
        <Route path="/apurement/:societeId/bcs/:bcId" element={<ApurementAutorisations />} />
        <Route path="/apurement/:societeId/factures/:factureId" element={<ApurementAutorisations />} />
      </Routes>
    </MemoryRouter>,
  );

describe("Apurement, les autorisations", { timeout: 20_000 }, () => {
  it("entrée : les sociétés du trimestre, à reprendre d'abord", async () => {
    const { container } = page("/apurement?annee=2026&trimestre=T1");
    const reprendre = await screen.findByRole("region", { name: /À reprendre/ });
    expect(within(reprendre).getByRole("link", { name: /Atlas Négoce/ }).getAttribute("href")).toBe("/apurement/s1?annee=2026&trimestre=T1");
    expect(within(screen.getByRole("region", { name: /Déclaration validée/ })).getByText("Béta Services")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: /Sans facture/ })).getByText("Gamma Calme")).toBeTruthy();
    expect(await violationsAxe(container)).toEqual([]);
  });

  it("la liste ne montre que l'essentiel : à affecter d'abord, une ligne par facture, la déclaration au-dessus", async () => {
    const { container } = page();
    const liste = await screen.findByRole("list", { name: "Factures du trimestre" });
    const lignes = within(liste).getAllByRole("listitem");
    expect(lignes.map((l) => l.querySelector(".ap-li__num")?.textContent)).toEqual(["F-200", "F-100", "F-101"]);
    expect(within(lignes[0]).getByText("Sans bon de commande")).toBeTruthy();
    expect(within(lignes[0]).getByText("2 points à régler")).toBeTruthy();
    expect(within(lignes[1]).getByText("Prête")).toBeTruthy();
    expect(within(lignes[2]).getByText("1 à faire revoir")).toBeTruthy();
    // La bande de la déclaration se charge à part (ses propres requêtes) : on attend son titre, au lieu de le lire pendant « … ».
    expect(await screen.findByRole("heading", { name: "Déclaration à préparer" })).toBeTruthy();
    expect(await violationsAxe(container)).toEqual([]);
  });

  it("cherche une facture par numéro ou par bon de commande", async () => {
    page();
    await screen.findByRole("list", { name: "Factures du trimestre" });
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "F-101" } });
    expect(screen.getByRole("button", { name: "Ouvrir F-101" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ouvrir F-100" })).toBeNull();
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "BC-1" } });
    expect(screen.getByRole("button", { name: "Ouvrir F-100" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ouvrir F-200" })).toBeNull();
  });

  it("une facture s'ouvre en carte, un point à la fois ; rattacher au BC envoie la fiche entière avec sa version", async () => {
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Ouvrir F-200" }));
    const carte = await screen.findByRole("dialog", { name: "F-200" });
    const gestes = within(carte).getByRole("list", { name: "Ce qui reste à régler" });
    expect(within(gestes).getByText("Facture sans bon de commande.")).toBeTruthy();
    expect(within(gestes).queryByLabelText("Jour de la facture")).toBeNull();
    fireEvent.click(within(carte).getByRole("button", { name: "2. Date" }));
    expect(within(carte).getByLabelText("Jour de la facture").getAttribute("min")).toBe("2026-02-01");
    expect(await violationsAxe(carte)).toEqual([]);
    fireEvent.click(within(carte).getByRole("button", { name: "1. Bon de commande" }));
    fireEvent.click(within(carte).getByRole("button", { name: "Rattacher à BC-2" }));
    await waitFor(() => expect(appels.some((a) => a.path === "/apurement/factures/x3")).toBe(true));
    const envoi = appels.find((a) => a.path === "/apurement/factures/x3");
    expect(envoi?.methode).toBe("patch");
    expect(envoi?.data).toMatchObject({ expectedVersion: 1, bcId: "b2", fournisseurId: "f1", numeroFacture: "F-200", datePrecision: "month", dateBrute: "02/2026", annee: 2026, trimestre: "T1" });
    fireEvent.click(within(carte).getByRole("button", { name: "Fermer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("modifier la facture ouvre son écran de saisie, annuler revient à la carte", async () => {
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Ouvrir F-100" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Modifier la facture" }));
    const saisie = await screen.findByRole("form", { name: "Modifier la facture F-100" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(within(saisie).getByRole("button", { name: "Annuler" }));
    expect(await screen.findByRole("dialog", { name: "F-100" })).toBeTruthy();
  });

  it("le responsable revoit un avertissement avec un motif", async () => {
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Ouvrir F-101" }));
    const motif = await screen.findByLabelText("Motif de la revue");
    fireEvent.change(motif, { target: { value: "Taux confirmé par le fournisseur" } });
    fireEvent.click(screen.getByRole("button", { name: "Revu" }));
    await waitFor(() => expect(appels.find((a) => a.path === "/apurement/controles/x2/ack")?.data).toEqual({ code: "TVA_MANUELLE", fingerprint: "fp3", motif: "Taux confirmé par le fournisseur" }));
  });

  it("la bande prépare la déclaration, puis propose de la soumettre", async () => {
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Préparer la déclaration" }));
    await waitFor(() => expect(appels.some((a) => a.path === "/apurement/declarations" && a.methode === "post")).toBe(true));
    expect(await screen.findByRole("button", { name: /Soumettre à validation/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Brouillon" })).toBeTruthy();
  });

  it("un lien vers un BC ouvre sa fiche dans le dossier, sur place", async () => {
    page("/apurement/s1/bcs/b1?annee=2026&trimestre=T1");
    const dossier = await screen.findByRole("region", { name: "Dossier de la société" });
    expect(within(dossier).getByRole("button", { name: "Bons de commande" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(dossier).getByRole("button", { name: /BC-1/, expanded: true })).toBeTruthy();
    expect(await within(dossier).findByText("Rapprochement")).toBeTruthy();
    fireEvent.click(within(dossier).getByRole("button", { name: "Autorisations" }));
    expect(await within(dossier).findByText("95 % du plafond HT")).toBeTruthy();
  });
});
