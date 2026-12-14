// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Societe } from "@/types";
import { useData } from "@/store/data";
import { violationsAxe } from "@/test/axe";
import { CarnetFactures } from "./CarnetFactures";

// Données SYNTHÉTIQUES uniquement.
const facture = (id: string, numero: string, date: string, societeNom: string, netAPayer: number, einvoice: unknown = null) => ({
  id, societeId: "s1", societeNom, clientAdresse: "1 rue A, 1000 Tunis", clientTva: "0736202XAM000", clientRne: "", numero, dateEmission: date, echeance: null,
  tvaTaux: 19, timbre: 1, statut: "emise", payeLe: null, signeeLe: null, note: "", totalHt: netAPayer, tva: 0, netAPayer, creeLe: date, einvoice,
  lignes: [{ description: "Tenue de comptabilité", quantite: 1, montantHt: netAPayer }],
});
const REPONSES: [RegExp, unknown][] = [
  [/^\/facturation\/cabinet/, { nom: "Cabinet Test", adresse: "", matriculeFiscal: "", telephone: "", email: "", rib: "", mentions: "" }],
  [/^\/facturation\/signature/, { configuree: true, certificat: null, deverrouille: false, expireLe: null }],
  [/^\/facturation\/ttn/, { configuree: true, connexion: null }],
  [/^\/facturation\/[^/]+\/einvoice/, { einvoice: null, version: "1.8.8", problemes: [], pret: true }],
  [/^\/facturation$/, [
    facture("f1", "2026-0002", "2026-03-04", "Atlas Négoce", 1190),
    facture("f2", "2026-0001", "2026-02-10", "Béta Services", 595, { statut: "signee", genereLe: "2026-02-11T09:00:00Z", sha256: "x" }),
  ]],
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
  usePermissions: () => ({ lectureSeule: false, isAdmin: true, isCollaborateur: false, poste: "admin", can: () => true, canSeeSociete: () => true, societeIds: ["s1"] }),
}));
vi.mock("@/hooks/useSocieteActive", () => ({ useSocieteActive: () => null }));

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => undefined;
  useData.setState({
    hydrated: true,
    societes: [{ id: "s1", raisonSociale: "Atlas Négoce", code: "ATL", rne: "1234567A", theme: "PME", statut: "actif" } as Societe],
  });
});
afterEach(cleanup);

const monter = () =>
  render(
    <MemoryRouter initialEntries={["/facturation"]}>
      <CarnetFactures />
    </MemoryRouter>,
  );

// Le contrôle axe peut dépasser 5 s quand toute la suite tourne.
describe("facturation, le carnet à souches", { timeout: 20_000 }, () => {
  it("range une souche par facture sous son mois, et l'ouvre sur place", async () => {
    monter();
    const atlas = await screen.findByRole("button", { name: /Facture 2026-0002, Atlas Négoce/ });
    expect(screen.getByRole("heading", { name: /mars 2026/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /février 2026/ })).toBeTruthy();
    fireEvent.click(atlas);
    expect(atlas.getAttribute("aria-expanded")).toBe("true");
    const papier = screen.getByRole("article", { name: "Facture 2026-0002" });
    expect(within(papier).getByText("Tenue de comptabilité")).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("filtre par le total de l'en-tête : les factures à déposer chez TTN", async () => {
    monter();
    await screen.findByRole("button", { name: /Atlas Négoce/ });
    fireEvent.click(screen.getByRole("button", { name: /à déposer/ }));
    expect(screen.queryByRole("button", { name: /Atlas Négoce/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Béta Services/ })).toBeTruthy();
  });

  it("ouvre la saisie d'une nouvelle facture en haut du carnet", async () => {
    monter();
    await screen.findByRole("button", { name: /Atlas Négoce/ });
    fireEvent.click(screen.getAllByRole("button", { name: "Nouvelle facture" })[0]);
    const form = screen.getByRole("form", { name: "Nouvelle facture" });
    expect(within(form).getByRole("combobox", { name: "Désignation, ligne 1" })).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });
});
