// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { Collecte, Societe, Tache } from "@/types";
import { useCollectes } from "@/store/collectes";
import { violationsAxe } from "@/test/axe";
import { EspaceDossier } from "./EspaceDossier";
import { VueDossier } from "./VueDossier";
import { SectionCollectes } from "./SectionCollectes";
import { DossiersPage } from "./PortefeuilleDossiers";

const SOCIETES = [
  { id: "s1", raisonSociale: "Atlas Conseil", code: "ATL", rne: "1234567A", ville: "Tunis" },
  { id: "s2", raisonSociale: "Delta SARL", code: "DLT" },
  { id: "s3", raisonSociale: "Hors périmètre", code: "HP" },
] as Societe[];
const TACHES = [{ id: "t1", societeId: "s1", titre: "Préparer la TVA", statut: "a_faire", assigneId: null, majLe: "2026-12-01T00:00:00Z" }] as Tache[];

vi.mock("@/store/data", () => ({ useSocietes: () => SOCIETES, useTaches: () => TACHES }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    isAdmin: false,
    lectureSeule: false,
    canManageCollaborateurs: false,
    isResponsableSociete: false,
    isCollaborateur: false,
    poste: "collaborateur",
    can: () => true,
    canSeeSociete: (id: string) => id !== "s3",
  }),
}));

const collecte = (o: Partial<Collecte> & Pick<Collecte, "id" | "societeId" | "statut">): Collecte =>
  ({ periode: "Novembre 2026", onglets: ["Ventes"], devise: "TND", echeance: null, derniereRelanceLe: null, relanceCadenceJours: 3, creeLe: "2026-11-01T00:00:00Z", majLe: "2026-11-02T00:00:00Z", transmisLe: null, valideLe: null, tableauxDemandes: 2, tableauxTransmis: 1, tableauxValides: 0, ...o }) as Collecte;

function Chemin() {
  return <output data-testid="chemin">{useLocation().pathname}</output>;
}

function monter(adresse: string) {
  return render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route path="/dossiers" element={<DossiersPage />} />
        <Route path="/dossiers/:societeId" element={<EspaceDossier />}>
          <Route index element={<VueDossier />} />
          <Route path="collectes" element={<SectionCollectes />} />
        </Route>
      </Routes>
      <Chemin />
    </MemoryRouter>,
  );
}

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  useCollectes.setState({
    list: [
      collecte({ id: "c1", societeId: "s1", statut: "brouillon", echeance: "2020-01-31", periode: "Janvier 2020" }),
      collecte({ id: "c2", societeId: "s1", statut: "transmis", periode: "Octobre 2026" }),
      collecte({ id: "c3", societeId: "s2", statut: "valide" }),
      collecte({ id: "c4", societeId: "s3", statut: "transmis" }),
    ],
    fetchList: async () => {},
  } as never);
});
afterEach(cleanup);

describe("dossiers clients", () => {
  it("le portefeuille liste les dossiers du périmètre, le plus urgent d'abord", () => {
    monter("/dossiers");
    const lignes = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(lignes.map((l) => l.textContent)).toEqual([expect.stringContaining("Atlas Conseil"), expect.stringContaining("Delta SARL")]);
    expect(screen.queryByText("Hors périmètre")).toBeNull();
  });

  it("la case du client montre sa plaque, ses sections, ses plis, son parapheur et ses fiches", () => {
    monter("/dossiers/s1");
    expect(screen.getByRole("heading", { level: 1, name: "Atlas Conseil" })).toBeTruthy();
    expect(screen.getByText(/En retard/, { selector: ".cc-tampon" }).textContent).toMatch(/jusqu'à \d+ jours/);
    const sections = screen.getByRole("navigation", { name: "Sections du dossier" });
    expect(within(sections).getByRole("link", { name: /Collectes/ }).getAttribute("href")).toBe("/dossiers/s1/collectes");
    expect(within(sections).getByRole("link", { name: /Vue d'ensemble/ }).textContent).toContain("2 à traiter");

    const plis = screen.getByRole("region", { name: /Les plis du dossier/ });
    expect(within(plis).getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/dossiers/s1/collectes/c1", "/dossiers/s1/collectes/c2", "/dossiers/s1/collectes"]);
    expect(within(plis).getAllByRole("progressbar")[0].getAttribute("aria-valuenow")).toBe("50");

    // Le parapheur : le retard d'abord (à relancer), puis la collecte transmise (à examiner).
    const parapheur = screen.getByRole("region", { name: /Le parapheur du dossier/ });
    expect(within(parapheur).getAllByRole("link").map((l) => l.getAttribute("aria-label"))).toEqual([
      expect.stringMatching(/^Relancer : collecte .*Janvier 2020/),
      expect.stringMatching(/^Examiner : collecte .*Octobre 2026/),
    ]);
    expect(within(screen.getByRole("region", { name: /Les fiches du dossier/ })).getByText("Préparer la TVA")).toBeTruthy();
  });

  it("changer de dossier garde la section ouverte", () => {
    monter("/dossiers/s1/collectes");
    const liste = screen.getByRole("navigation", { name: "Le casier des dossiers" });
    fireEvent.click(within(liste).getByRole("link", { name: /Delta SARL/ }));
    expect(screen.getByTestId("chemin").textContent).toBe("/dossiers/s2/collectes");
  });

  it("le registre filtre par onglet d'état et par recherche", () => {
    monter("/dossiers");
    expect(screen.getByRole("heading", { level: 1, name: "Le registre des dossiers" })).toBeTruthy();
    const onglets = screen.getByRole("group", { name: "État des dossiers" });
    fireEvent.click(within(onglets).getByRole("button", { name: /^En retard/ }));
    expect(within(screen.getByRole("table")).getAllByRole("row").slice(1).map((l) => l.textContent)).toEqual([expect.stringContaining("Atlas Conseil")]);
    fireEvent.click(within(onglets).getByRole("button", { name: /^Tous/ }));
    fireEvent.change(screen.getByLabelText("Chercher un client"), { target: { value: "delta" } });
    expect(within(screen.getByRole("table")).getAllByRole("row").slice(1).map((l) => l.textContent)).toEqual([expect.stringContaining("Delta SARL")]);
  });

  it("la section Collectes pose l'année en douze mois et ouvre la collecte choisie", () => {
    monter("/dossiers/s1/collectes");
    const annees = screen.getByRole("group", { name: "Année" });
    expect(within(annees).getAllByRole("button").map((b) => b.textContent)).toEqual(["2026", "2020"]);
    const cal = screen.getByRole("list", { name: "Les douze mois de 2026" });
    expect(within(cal).getAllByRole("listitem")).toHaveLength(12);
    fireEvent.click(within(cal).getByRole("button", { name: /^Octobre 2026 : À valider/ }));
    const detail = screen.getByRole("region", { name: "Octobre 2026" });
    expect(within(detail).getByRole("link", { name: "Examiner les tableaux" }).getAttribute("href")).toBe("/dossiers/s1/collectes/c2");
    fireEvent.click(within(annees).getByRole("button", { name: "2020" }));
    fireEvent.click(screen.getByRole("button", { name: /^Janvier 2020 : Chez le client/ }));
    expect(within(screen.getByRole("region", { name: "Janvier 2020" })).queryByRole("button", { name: "Relancer le client" })).toBeNull();
  });

  it("un dossier hors périmètre est introuvable", () => {
    monter("/dossiers/s3");
    expect(screen.getByRole("alert").textContent).toContain("Dossier introuvable");
  });

  it("aucune violation d'accessibilité : vue d'ensemble, collectes et portefeuille", async () => {
    monter("/dossiers/s1");
    expect(await violationsAxe()).toEqual([]);
    cleanup();
    monter("/dossiers/s1/collectes");
    expect(await violationsAxe()).toEqual([]);
    cleanup();
    monter("/dossiers");
    expect(await violationsAxe()).toEqual([]);
  });
});
