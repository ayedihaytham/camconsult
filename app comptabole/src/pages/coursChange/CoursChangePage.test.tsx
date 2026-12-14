// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { CoursChange, DeviseChange } from "@/types";
import { CoursChangePage } from "./CoursChangePage";

const { etat, perms } = vi.hoisted(() => ({
  etat: {
    devises: [] as DeviseChange[],
    cours: [] as CoursChange[],
    coursUsd: [] as CoursChange[],
    charge: true,
    fetch: vi.fn().mockResolvedValue(undefined),
    saveAnnee: vi.fn().mockResolvedValue(undefined),
    addDevise: vi.fn().mockResolvedValue(undefined),
    removeDevise: vi.fn().mockResolvedValue(undefined),
  },
  perms: { canManageCollaborateurs: true },
}));
vi.mock("@/store/coursChange", () => ({
  useCoursChange: Object.assign((selector?: (s: typeof etat) => unknown) => (selector ? selector(etat) : etat), { getState: () => etat }),
}));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => perms }));

const annee = new Date().getFullYear();

beforeEach(() => {
  etat.devises = [
    { code: "USD", libelle: "Dollar des USA", unite: 1, ordre: 1 },
    { code: "EUR", libelle: "Euro", unite: 1, ordre: 2 },
  ];
  etat.cours = [
    { devise: "EUR", annee, mois: 1, cours: 3.3167 },
    { devise: "USD", annee, mois: 1, cours: 3.2 },
    { devise: "EUR", annee: annee - 1, mois: 12, cours: 3.4 },
  ];
  etat.coursUsd = [{ devise: "EUR", annee, mois: 1, cours: 1.0842 }];
  perms.canManageCollaborateurs = true;
  for (const f of [etat.saveAnnee, etat.addDevise, etat.removeDevise]) f.mockClear().mockResolvedValue(undefined);
});
afterEach(cleanup);

const rendre = () => render(<MemoryRouter><CoursChangePage /></MemoryRouter>);

describe("page Cours de change", () => {
  it("affiche les devises en lignes et les mois en colonnes pour l'année choisie", () => {
    rendre();
    expect(screen.getByRole("rowheader", { name: /EUR/ })).toBeTruthy();
    expect(screen.getByRole("rowheader", { name: /USD/ })).toBeTruthy();
    expect((screen.getByLabelText(`EUR Janvier ${annee}`) as HTMLInputElement).value).toBe("3,3167");
    expect((screen.getByLabelText(`USD Février ${annee}`) as HTMLInputElement).value).toBe("");
    expect(screen.getAllByRole("columnheader").map((c) => c.textContent).slice(1, 4)).toEqual(["Jan", "Fév", "Mar"]);
  });

  it("change d'année avec « Toutes les années », qui liste les années déjà renseignées", () => {
    rendre();
    const choix = screen.getByRole("combobox", { name: "Choisir l'année" });
    expect(choix.textContent).toContain(String(annee));
    fireEvent.keyDown(choix, { key: "Enter", code: "Enter" });
    expect(screen.getByText("Toutes les années")).toBeTruthy();
    fireEvent.click(screen.getByRole("option", { name: String(annee - 1) }));
    expect((screen.getByLabelText(`EUR Décembre ${annee - 1}`) as HTMLInputElement).value).toBe("3,4");
  });

  it("n'enregistre que ce qui a changé, et efface un mois vidé", async () => {
    rendre();
    fireEvent.change(screen.getByLabelText(`EUR Février ${annee}`), { target: { value: "3,3128" } });
    fireEvent.change(screen.getByLabelText(`USD Janvier ${annee}`), { target: { value: "" } });
    expect(screen.getByText("2 modifications non enregistrées")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: `Enregistrer ${annee}` }));
    await waitFor(() => expect(etat.saveAnnee).toHaveBeenCalledTimes(1));
    expect(etat.saveAnnee).toHaveBeenCalledWith(annee, [
      { devise: "USD", mois: 1, cours: null },
      { devise: "EUR", mois: 2, cours: 3.3128 },
    ], "TND");
  });

  it("refuse un cours qui n'est pas un nombre positif", () => {
    rendre();
    fireEvent.change(screen.getByLabelText(`EUR Mars ${annee}`), { target: { value: "abc" } });
    expect(screen.getByLabelText(`EUR Mars ${annee}`).getAttribute("aria-invalid")).toBe("true");
    expect((screen.getByRole("button", { name: `Enregistrer ${annee}` }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(`EUR Mars ${annee}`), { target: { value: "-2" } });
    expect(screen.getByLabelText(`EUR Mars ${annee}`).getAttribute("aria-invalid")).toBe("true");
  });

  it("ajoute une devise avec son code, son libellé et son unité", async () => {
    rendre();
    fireEvent.click(screen.getByRole("button", { name: /Ajouter une devise/ }));
    const dialogue = screen.getByRole("dialog");
    fireEvent.change(within(dialogue).getByLabelText(/Code/), { target: { value: "jpy" } });
    fireEvent.change(within(dialogue).getByLabelText(/Libellé/), { target: { value: "Yen japonais" } });
    fireEvent.change(within(dialogue).getByLabelText(/Unité de cotation/), { target: { value: "1000" } });
    fireEvent.click(within(dialogue).getByRole("button", { name: "Ajouter" }));
    await waitFor(() => expect(etat.addDevise).toHaveBeenCalledWith({ code: "JPY", libelle: "Yen japonais", unite: 1000 }));
  });

  it("refuse une devise déjà présente", () => {
    rendre();
    fireEvent.click(screen.getByRole("button", { name: /Ajouter une devise/ }));
    fireEvent.change(within(screen.getByRole("dialog")).getByLabelText(/Code/), { target: { value: "eur" } });
    expect(screen.getByRole("alert").textContent).toContain("EUR existe déjà");
    expect((within(screen.getByRole("dialog")).getByRole("button", { name: "Ajouter" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("importe un tableau collé, année par année", async () => {
    rendre();
    fireEvent.click(screen.getByRole("button", { name: /Coller un tableau/ }));
    const dialogue = screen.getByRole("dialog");
    fireEvent.change(within(dialogue).getByLabelText("Tableau de cours à coller"), {
      target: { value: "Dollar (USD)\tEuro (EUR)\n31/01/2025\t3,2000\t3,3167\n31/12/2026\t2,9\t3,4" },
    });
    expect(within(dialogue).getByRole("status").textContent).toContain("4 cours lus pour USD, EUR");
    fireEvent.click(within(dialogue).getByRole("button", { name: "Importer 4 cours" }));
    await waitFor(() => expect(etat.saveAnnee).toHaveBeenCalledTimes(2));
    expect(etat.saveAnnee).toHaveBeenCalledWith(2025, [
      { devise: "USD", mois: 1, cours: 3.2 },
      { devise: "EUR", mois: 1, cours: 3.3167 },
    ], "TND");
  });

  it("est en lecture seule pour un collaborateur", () => {
    perms.canManageCollaborateurs = false;
    rendre();
    expect((screen.getByLabelText(`EUR Janvier ${annee}`) as HTMLInputElement).readOnly).toBe(true);
    expect(screen.queryByRole("button", { name: /Ajouter une devise/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Enregistrer/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Supprimer la devise/ })).toBeNull();
  });
});

describe("page Cours de change : cours par rapport au dollar", () => {
  it("propose deux tableaux : par rapport au dinar (par défaut) et par rapport au dollar", () => {
    rendre();
    expect(screen.getByRole("button", { name: "Par rapport au dinar (TND)" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Par rapport au dollar (USD)" }).getAttribute("aria-pressed")).toBe("false");
    expect((screen.getByLabelText(`USD Janvier ${annee}`) as HTMLInputElement).value).toBe("3,2");
  });

  it("le tableau en dollars montre les devises sauf le dollar, avec ses propres cours", () => {
    rendre();
    fireEvent.click(screen.getByRole("button", { name: "Par rapport au dollar (USD)" }));
    expect(screen.queryByLabelText(`USD Janvier ${annee}`)).toBeNull();
    expect((screen.getByLabelText(`EUR Janvier ${annee}`) as HTMLInputElement).value).toBe("1,0842");
    expect((screen.getByLabelText(`EUR Février ${annee}`) as HTMLInputElement).value).toBe("");
    expect(screen.getByText(/Cours en dollars \(USD\) pour 1 unité de devise/)).toBeTruthy();
  });

  it("enregistre les cours en dollars à part, avec la base USD", async () => {
    rendre();
    fireEvent.click(screen.getByRole("button", { name: "Par rapport au dollar (USD)" }));
    fireEvent.change(screen.getByLabelText(`EUR Février ${annee}`), { target: { value: "1,09" } });
    fireEvent.click(screen.getByRole("button", { name: `Enregistrer ${annee}` }));
    await waitFor(() => expect(etat.saveAnnee).toHaveBeenCalledTimes(1));
    expect(etat.saveAnnee).toHaveBeenCalledWith(annee, [{ devise: "EUR", mois: 2, cours: 1.09 }], "USD");
  });
});
