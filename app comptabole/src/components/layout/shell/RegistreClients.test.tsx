// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import type { Collecte, Societe } from "@/types";
import { useCollectes } from "@/store/collectes";
import { RegistreClients } from "./RegistreClients";

const SOCIETES = [
  { id: "s1", raisonSociale: "Atlas Conseil", code: "ATL" },
  { id: "s2", raisonSociale: "Delta SARL", code: "DLT" },
  { id: "s3", raisonSociale: "Carthage Digital", code: "CAR" },
] as Societe[];
vi.mock("@/store/data", () => ({ useSocietes: () => SOCIETES, useTaches: () => [] }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ canSeeSociete: () => true }) }));

const col = (o: Partial<Collecte> & Pick<Collecte, "id" | "societeId" | "statut">) =>
  ({ periode: "Novembre 2026", echeance: null, creeLe: "2026-11-01T00:00:00Z", majLe: "2026-11-02T00:00:00Z", transmisLe: null, ...o }) as Collecte;

function Chemin() {
  return <output data-testid="chemin">{useLocation().pathname + useLocation().search}</output>;
}
const onChoisir = vi.fn();
const monter = () =>
  render(
    <MemoryRouter>
      <RegistreClients onChoisir={onChoisir} />
      <Chemin />
    </MemoryRouter>,
  );

beforeAll(() => {
  useCollectes.setState({
    list: [col({ id: "1", societeId: "s1", statut: "brouillon", echeance: "2020-01-31" }), col({ id: "2", societeId: "s3", statut: "transmis" })],
    fetchList: async () => {},
  } as never);
});
afterEach(cleanup);

describe("registre des clients du Sommaire", () => {
  it("met en tête les dossiers à traiter avec leur motif, range les autres en dessous", () => {
    monter();
    const urgents = within(screen.getByRole("list", { name: "Demandent une action" })).getAllByRole("link");
    expect(urgents.map((l) => l.textContent)).toEqual([
      expect.stringMatching(/Atlas Conseil.*1 collecte en retard.*En retard/),
      expect.stringMatching(/Carthage Digital.*1 à valider/),
    ]);
    expect(within(screen.getByRole("list", { name: "Autres sociétés" })).getByRole("link", { name: "Delta SARL" })).toBeTruthy();
  });

  it("la recherche filtre le portefeuille ; Entrée choisit la première société et ferme le Sommaire", () => {
    monter();
    const champ = screen.getByRole("searchbox", { name: "Rechercher un client" });
    fireEvent.change(champ, { target: { value: "delt" } });
    expect(within(screen.getByRole("list", { name: "Résultats" })).getAllByRole("link")).toHaveLength(1);
    fireEvent.keyDown(champ, { key: "Enter" });
    expect(screen.getByTestId("chemin").textContent).toBe("/?societe=s2");
    expect(onChoisir).toHaveBeenCalled();
  });

  it("dit clairement quand aucun client ne correspond", () => {
    monter();
    fireEvent.change(screen.getByRole("searchbox", { name: "Rechercher un client" }), { target: { value: "zzz" } });
    expect(screen.getByText(/Aucun client ne correspond à « zzz »/).getAttribute("role")).toBe("status");
  });
});
