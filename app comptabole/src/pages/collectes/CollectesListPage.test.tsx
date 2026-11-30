// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

vi.mock("@/lib/api", () => ({ api: { get: vi.fn(() => new Promise(() => {})), post: vi.fn(), put: vi.fn(), del: vi.fn() } }));

import { useAuth } from "@/store/auth";
import { useData } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import type { Collecte, Societe } from "@/types";
import { CollectesListPage } from "./CollectesListPage";

const societe = (id: string, raisonSociale: string, code: string): Societe =>
  ({ id, raisonSociale, code, tva: "1234567A", email: `${id}@exemple.tn`, telephone: "", statut: "actif" }) as unknown as Societe;

const collecte = (id: string, societeId: string, statut: Collecte["statut"], extra: Partial<Collecte> = {}): Collecte =>
  ({
    id,
    societeId,
    periode: "Mai 2026",
    statut,
    onglets: [],
    echeance: null,
    creeLe: "2026-05-01T08:00:00Z",
    majLe: "2026-05-02T08:00:00Z",
    tableauxTransmis: 0,
    tableauxValides: 0,
    ...extra,
  }) as unknown as Collecte;

beforeEach(() => {
  window.matchMedia = ((q: string) => ({ matches: q.includes("min-width"), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false })) as never;
  try { window.localStorage.removeItem("collectes:vue"); } catch { /* rien */ }
  useAuth.setState({ session: { role: "admin" } as never });
  useData.setState({ societes: [societe("a", "Atlas Conseil", "SOC-002"), societe("b", "Blue Lagoon", "SOC-003")] } as never);
  useCollectes.setState({
    list: [
      collecte("c1", "a", "transmis", { onglets: ["x", "y"], tableauxTransmis: 2 }),
      collecte("c2", "a", "valide", { periode: "Février 2026" }),
      collecte("c3", "b", "brouillon"),
    ],
    loadingList: false,
    fetchList: vi.fn().mockResolvedValue(undefined),
  } as never);
});

afterEach(cleanup);

function afficher(chemin = "/collectes") {
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <Routes>
        <Route path="/collectes" element={<CollectesListPage />} />
        <Route path="/collectes/:id" element={<p>Collecte ouverte</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Collectes de pièces : présentation Sociétés", () => {
  it("montre une carte par société, avec ses tableaux reçus", () => {
    afficher();
    fireEvent.click(screen.getByRole("tab", { name: /Toutes/ }));
    const atlas = screen.getByRole("article", { name: "Atlas Conseil" });
    expect(within(atlas).getByText("2 collectes")).toBeTruthy();
    expect(within(atlas).getByText("2/2 (100%)")).toBeTruthy();
    expect(screen.getByRole("article", { name: "Blue Lagoon" })).toBeTruthy();
  });

  it("« Vérifier » ouvre la collecte à examiner", () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: /Vérifier la collecte Atlas Conseil/ }));
    expect(screen.getByText("Collecte ouverte")).toBeTruthy();
  });

  it("« Ouvrir » affiche la page de la société, puis « Retour aux sociétés » revient à la liste", () => {
    afficher();
    fireEvent.click(screen.getByRole("tab", { name: /Toutes/ }));
    fireEvent.click(screen.getByRole("button", { name: "Ouvrir les collectes de Atlas Conseil" }));
    const section = screen.getByRole("region", { name: "Collectes de la société" });
    expect(within(section).getAllByRole("article")).toHaveLength(2);
    expect(within(section).queryByText("Blue Lagoon")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Retour aux collectes/ }));
    expect(screen.getByRole("article", { name: "Blue Lagoon" })).toBeTruthy();
  });

  it("propose les vues Liste et Pipeline, sans vue Tableau", () => {
    afficher();
    expect(screen.queryByRole("button", { name: /^Tableau$/ })).toBeNull();
  });

  it("garde la vue Pipeline", () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: /Pipeline/ }));
    expect(screen.getByRole("region", { name: "Validées" })).toBeTruthy();
  });
});
