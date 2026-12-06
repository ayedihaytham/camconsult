// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import type { Collecte, Societe } from "@/types";
import { CollectesSocietes, tableauxRecus } from "./CollectesSocietes";
import { violationsAxe } from "@/test/axe";

const collecte = (o: Partial<Collecte>): Collecte => ({
  id: "c",
  societeId: "s1",
  periode: "Novembre 2026",
  statut: "brouillon",
  onglets: ["Ventes", "Achats"],
  devise: "TND",
  echeance: null,
  derniereRelanceLe: null,
  relanceCadenceJours: 3,
  creeLe: "2026-11-01T00:00:00Z",
  majLe: "2026-11-02T00:00:00Z",
  transmisLe: null,
  valideLe: null,
  ...o,
});

const societes = new Map<string, Societe>([
  ["s1", { id: "s1", raisonSociale: "Atlas Conseil", code: "ATL", email: "contact@atlas.test" } as Societe],
  ["s2", { id: "s2", raisonSociale: "Delta SARL", code: "DLT" } as Societe],
]);
const socNom = (id: string) => societes.get(id)?.raisonSociale ?? id;

function Chemin() {
  return <output data-testid="chemin">{useLocation().pathname}</output>;
}
const monter = (collectes: Collecte[], onOuvrirSociete = vi.fn()) =>
  render(
    <MemoryRouter>
      <CollectesSocietes collectes={collectes} socNom={socNom} societes={societes} onOuvrirSociete={onOuvrirSociete} />
      <Chemin />
    </MemoryRouter>,
  );

afterEach(cleanup);

describe("registre des collectes par société", () => {
  it("une ligne par société, avec ses tableaux reçus en chiffres et en barre", () => {
    monter([
      collecte({ id: "a", societeId: "s1", tableauxTransmis: 1, tableauxValides: 0 }),
      collecte({ id: "b", societeId: "s2", onglets: ["Ventes"], tableauxValides: 1 }),
    ]);
    const lignes = within(screen.getByTestId("collectes-societes")).getAllByRole("article");
    expect(lignes).toHaveLength(2);
    const atlas = screen.getByRole("article", { name: "Atlas Conseil" });
    expect(atlas.textContent).toContain("1/2");
    expect(within(atlas).getByRole("progressbar").getAttribute("aria-valuenow")).toBe("50");
  });

  it("écrit l'état en clair : en retard, à examiner, ou à jour", () => {
    monter([
      collecte({ id: "a", societeId: "s1", statut: "transmis", tableauxTransmis: 2, echeance: "2020-01-01" }),
      collecte({ id: "b", societeId: "s2", statut: "valide", tableauxValides: 2 }),
    ]);
    const atlas = screen.getByRole("article", { name: "Atlas Conseil" });
    expect(atlas.textContent).toMatch(/à examiner/);
    expect(screen.getByRole("article", { name: "Delta SARL" }).textContent).toContain("À jour");
  });

  it("« Vérifier » ouvre la collecte à examiner ; « Ouvrir » ouvre la société", () => {
    const ouvrir = vi.fn();
    monter([collecte({ id: "c42", societeId: "s1", statut: "transmis", tableauxTransmis: 1 })], ouvrir);
    fireEvent.click(screen.getByRole("button", { name: /Ouvrir les collectes de Atlas Conseil/ }));
    expect(ouvrir).toHaveBeenCalledWith("s1");
    fireEvent.click(screen.getByRole("button", { name: /Vérifier la collecte Atlas Conseil/ }));
    expect(screen.getByTestId("chemin").textContent).toBe("/collectes/c42");
  });

  it("aucune violation d'accessibilité", async () => {
    monter([collecte({ id: "a", societeId: "s1" })]);
    expect(await violationsAxe()).toEqual([]);
  });

  it("tableauxRecus : aucune division par zéro sans tableau demandé", () => {
    expect(tableauxRecus([collecte({ onglets: [] })])).toEqual({ recus: 0, total: 0, pourcent: 0 });
  });
});
