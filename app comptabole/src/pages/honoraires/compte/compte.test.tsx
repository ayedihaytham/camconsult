// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Societe } from "@/types";
import { useData } from "@/store/data";
import { violationsAxe } from "@/test/axe";
import { HonorairesCompte } from "./HonorairesCompte";

// Données SYNTHÉTIQUES uniquement.
const ligne = (id: string, libelle: string, montantDeclaration: number, honoraire: number, reglement: number, solde: number, dateReglement: string | null = null) => ({
  id, societeId: "s1", ordre: 0, type: reglement ? "autre" : "declaration", nature: reglement ? "" : "TVA", periode: "", libelle, cnss: "", numQuittance: "",
  montantDeclaration, honoraire, reglement, dateReglement, note: "", pieceNom: "", pieceFormat: "", pieceTaille: "", aPiece: false,
  total: montantDeclaration + honoraire, solde,
});
const REPONSES: [RegExp, unknown][] = [
  [/^\/honoraires\/recap/, [
    { societeId: "s1", raisonSociale: "Atlas Négoce", code: "ATL", statut: "actif", nbLignes: 3, declare: 900, honoraires: 150, total: 1050, reglements: 600, solde: 450, dernierReglement: "2026-02-01" },
    { societeId: "s2", raisonSociale: "Béta Services", code: "BET", statut: "actif", nbLignes: 1, declare: 0, honoraires: 100, total: 100, reglements: 150, solde: -50, dernierReglement: "2026-03-01" },
  ]],
  [/^\/honoraires\?societeId=s1/, [
    ligne("l1", "TVA janvier", 500, 100, 0, 600),
    ligne("l2", "Règlement reçu", 0, 0, 600, 0, "2026-02-01"),
    ligne("l3", "TVA février", 400, 50, 0, 450),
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
  usePermissions: () => ({ lectureSeule: false, isAdmin: true, isResponsableSociete: false, isCollaborateur: false, poste: "admin", can: () => true, canSeeSociete: () => true, societeIds: ["s1", "s2"] }),
}));
vi.mock("@/hooks/useSocieteActive", () => ({ useSocieteActive: () => null }));

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => undefined;
  useData.setState({
    hydrated: true,
    employes: [],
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
        <Route path="/honoraires" element={<HonorairesCompte />} />
        <Route path="/honoraires/:societeId" element={<HonorairesCompte />} />
      </Routes>
    </MemoryRouter>,
  );

// Le contrôle axe peut dépasser 5 s quand toute la suite tourne.
describe("honoraires, le compte courant", { timeout: 20_000 }, () => {
  it("donne une ligne par client, le plus gros solde dû d'abord", async () => {
    monter("/honoraires");
    const atlas = await screen.findByRole("button", { name: "Atlas Négoce" });
    const clients = screen.getAllByRole("button", { expanded: false }).filter((b) => /Atlas|Béta/.test(b.textContent ?? ""));
    expect(clients[0]).toBe(atlas);
    expect(screen.getByText("En avance")).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("ouvre sur place le compte du client, avec le solde qui court et la ligne depuis laquelle il doit", async () => {
    monter("/honoraires/s1");
    const etat = await screen.findByRole("table", { name: /État de Atlas Négoce/ });
    expect(within(etat).getAllByRole("row").length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText(/Doit depuis/).textContent).toMatch(/TVA février/);
    expect(screen.getByRole("button", { name: "Atlas Négoce" }).getAttribute("aria-expanded")).toBe("true");
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("filtre les clients qui doivent", async () => {
    monter("/honoraires");
    await screen.findByRole("button", { name: "Atlas Négoce" });
    fireEvent.click(await screen.findByRole("button", { name: /doit au cabinet/ }));
    expect(screen.queryByRole("button", { name: "Béta Services" })).toBeNull();
  });
});
