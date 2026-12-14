// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Societe } from "@/types";
import { EnveloppesPage } from "./EnveloppesPage";

const SOCIETES = [{ id: "s1", code: "ATL", raisonSociale: "Atlas Conseil" }, { id: "s2", code: "DLT", raisonSociale: "Delta SARL" }] as Societe[];
const collectes = { list: [], loadingList: false, fetchList: vi.fn().mockResolvedValue(undefined), relanceNow: vi.fn() };
vi.mock("@/store/collectes", () => ({ useCollectes: (choisir: (s: typeof collectes) => unknown) => choisir(collectes) }));
vi.mock("@/store/data", () => ({ useSocietes: () => SOCIETES, useEmployes: () => [] }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ poste: null, isAdmin: true, isCollaborateur: true, canManageCollaborateurs: true }),
}));
let active: Societe | null = null;
vi.mock("@/hooks/useSocieteActive", () => ({ useSocieteActive: () => active }));
const setSocieteId = vi.fn();
vi.mock("@/store/societeActive", () => ({ useSocieteActiveStore: (choisir: (s: { setSocieteId: typeof setSocieteId }) => unknown) => choisir({ setSocieteId }) }));
vi.mock("@/components/layout/casier/OutilsCasier", () => ({ OutilsCasier: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

function monter(url = "/collectes") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <EnveloppesPage />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  active = null;
  setSocieteId.mockClear();
});

describe("Collectes, limitées à une société", () => {
  it("suit la société choisie dans la barre du haut, et « Voir tous les clients » la retire", () => {
    active = SOCIETES[0];
    monter();
    expect(screen.getByText(/Seulement Atlas Conseil/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Voir tous les clients" }));
    expect(setSocieteId).toHaveBeenCalledWith(null);
  });

  it("le lien du tableau de bord (?societe=) l'emporte sur la société active", () => {
    active = SOCIETES[0];
    monter("/collectes?societe=s2");
    expect(screen.getByText(/Seulement Delta SARL/)).toBeTruthy();
  });

  it("sans société, montre tous les clients", () => {
    monter();
    expect(screen.queryByText(/Seulement/)).toBeNull();
  });
});
