// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useCoursChange } from "@/store/coursChange";
import { violationsAxe } from "@/test/axe";
import { GrilleCours } from "./GrilleCours";

// Données SYNTHÉTIQUES uniquement.
const AN = new Date().getFullYear();
const DONNEES = {
  devises: [
    { code: "EUR", libelle: "Euro", unite: 1, ordre: 1 },
    { code: "USD", libelle: "Dollar des États-Unis", unite: 1, ordre: 2 },
    { code: "JPY", libelle: "Yen japonais", unite: 1000, ordre: 3 },
  ],
  cours: [
    { devise: "EUR", annee: AN, mois: 1, cours: 3.4 },
    { devise: "EUR", annee: AN, mois: 2, cours: 3.42 },
    { devise: "EUR", annee: AN - 1, mois: 1, cours: 3.3 },
    { devise: "USD", annee: AN, mois: 1, cours: 3.1 },
  ],
  coursUsd: [{ devise: "EUR", annee: AN, mois: 1, cours: 1.0968 }],
};

const appels: { methode: string; path: string; data?: unknown }[] = [];
vi.mock("@/lib/api", async (orig) => {
  const vrai = await orig<typeof import("@/lib/api")>();
  const ecrit = (methode: string) => async (path: string, data?: unknown) => {
    appels.push({ methode, path, data });
    return structuredClone(DONNEES);
  };
  return { ...vrai, api: { get: async () => structuredClone(DONNEES), post: ecrit("post"), put: ecrit("put"), patch: ecrit("patch"), delete: ecrit("delete"), del: ecrit("del") } };
});
const perms = { canManageCollaborateurs: true };
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ ...perms, lectureSeule: false, isAdmin: perms.canManageCollaborateurs, isCollaborateur: false, poste: "admin", can: () => true, canSeeSociete: () => true, societeIds: [] }),
}));

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
beforeEach(() => {
  appels.length = 0;
  perms.canManageCollaborateurs = true;
  useCoursChange.setState({ devises: [], cours: [], coursUsd: [], charge: false });
});
afterEach(cleanup);

const monter = () =>
  render(
    <MemoryRouter>
      <GrilleCours />
    </MemoryRouter>,
  );

const sansAncienDesign = () => {
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.querySelector("select, [role=combobox], input[type=checkbox], [role=switch], textarea:not([aria-label='Tableau copié'])")).toBeNull();
};

describe("Cours de change, la grille", () => {
  it("l'année en une feuille : devises en lignes, mois en colonnes, moyenne et évolution", async () => {
    monter();
    const eur = await screen.findByLabelText(`EUR, Janvier ${AN}`);
    expect((eur as HTMLInputElement).value).toBe("3,4000");
    const ligne = eur.closest("tr")!;
    expect(ligne.textContent).toMatch(/3,4100/);
    expect(ligne.textContent).toMatch(/\+3,3\s%/);
    expect(screen.getByText(/Yen japonais, pour 1000/)).toBeTruthy();
    sansAncienDesign();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("la barre d'enregistrement n'apparaît qu'avec des changements ; seules les cases changées partent", async () => {
    monter();
    const fev = await screen.findByLabelText(`USD, Février ${AN}`);
    expect(screen.queryByRole("region", { name: "Cours modifiés" })).toBeNull();
    fireEvent.change(fev, { target: { value: "3,0912" } });
    fireEvent.change(screen.getByLabelText(`EUR, Février ${AN}`), { target: { value: "" } });
    const barre = screen.getByRole("region", { name: "Cours modifiés" });
    expect(barre.textContent).toMatch(/2 cours modifiés/);
    expect(screen.getByRole("button", { name: "Année précédente" }).hasAttribute("disabled")).toBe(true);
    fireEvent.click(within(barre).getByRole("button", { name: `Enregistrer ${AN}` }));
    await waitFor(() => expect(appels.find((a) => a.methode === "put")).toBeTruthy());
    const put = appels.find((a) => a.methode === "put")!;
    expect(put.path).toBe(`/cours-change/${AN}`);
    expect(put.data).toEqual({
      cours: [
        { devise: "EUR", mois: 2, cours: null },
        { devise: "USD", mois: 2, cours: 3.0912 },
      ],
      base: "TND",
    });
  });

  it("une case illisible bloque l'enregistrement et le dit", async () => {
    monter();
    fireEvent.change(await screen.findByLabelText(`EUR, Mars ${AN}`), { target: { value: "3,4x" } });
    const barre = screen.getByRole("region", { name: "Cours modifiés" });
    expect(barre.textContent).toMatch(/dont 1 à corriger/);
    expect(within(barre).getByRole("button", { name: `Enregistrer ${AN}` }).hasAttribute("disabled")).toBe(true);
  });

  it("en dollars : pas de ligne pour le dollar", async () => {
    monter();
    await screen.findByLabelText(`USD, Janvier ${AN}`);
    fireEvent.click(screen.getByRole("button", { name: "En dollars" }));
    expect(screen.queryByLabelText(`USD, Janvier ${AN}`)).toBeNull();
    expect((screen.getByLabelText(`EUR, Janvier ${AN}`) as HTMLInputElement).value).toBe("1,0968");
  });

  it("coller un tableau a son écran, avec l'aperçu, et écrit les cours reconnus", async () => {
    monter();
    fireEvent.click(await screen.findByRole("button", { name: /Coller un tableau/ }));
    const panneau = screen.getByRole("region", { name: "Coller un tableau de cours" });
    fireEvent.change(within(panneau).getByLabelText("Tableau copié"), { target: { value: `Dollar des USA (USD) Unité:1\tEURO (EUR) Unité:1\n30/11/${AN}\t3,0688\t3,4520` } });
    expect(within(panneau).getByRole("status").textContent).toMatch(/novembre \d{4}USD 3,0688, EUR 3,4520/);
    fireEvent.click(within(panneau).getByRole("button", { name: "Écrire les 2 cours" }));
    await waitFor(() => expect(appels.find((a) => a.methode === "put")?.data).toEqual({ cours: [{ devise: "USD", mois: 11, cours: 3.0688 }, { devise: "EUR", mois: 11, cours: 3.452 }], base: "TND" }));
    sansAncienDesign();
  });

  it("ajouter une devise refuse un code déjà suivi ; retirer demande confirmation sur place", async () => {
    monter();
    fireEvent.click(await screen.findByRole("button", { name: /Ajouter une devise/ }));
    const form = screen.getByRole("form", { name: "Ajouter une devise" });
    const liste = within(form).getByRole("combobox", { name: /^Devise/ });
    // La liste ne propose pas une devise déjà suivie ; un code tapé à la main reste contrôlé.
    expect(within(liste).queryByRole("option", { name: /^EUR,/ })).toBeNull();
    fireEvent.change(liste, { target: { value: "__autre" } });
    fireEvent.change(within(form).getByLabelText(/^Autre code/), { target: { value: "eur" } });
    expect(within(form).getByText("EUR est déjà suivie.")).toBeTruthy();
    // Choisir une devise de la liste remplit son libellé et son unité.
    fireEvent.change(liste, { target: { value: "CHF" } });
    expect((within(form).getByLabelText("Libellé") as HTMLInputElement).value).toBe("Franc suisse");
    fireEvent.click(within(form).getByRole("button", { name: "Ajouter CHF" }));
    await waitFor(() => expect(appels.find((a) => a.methode === "post")?.data).toEqual({ code: "CHF", libelle: "Franc suisse", unite: 1 }));

    // Après l'ajout, on revient à la grille.
    fireEvent.click(await screen.findByRole("button", { name: "Retirer la devise JPY" }));
    const carte = await screen.findByRole("dialog");
    fireEvent.click(within(carte).getByRole("button", { name: "Retirer JPY" }));
    await waitFor(() => expect(appels.some((a) => a.methode === "del" && a.path === "/cours-change/devises/JPY")).toBe(true));
  });

  it("en lecture : les cours se lisent, rien ne se tape", async () => {
    perms.canManageCollaborateurs = false;
    monter();
    expect(await screen.findByText("3,4200")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Coller un tableau|Ajouter une devise|Retirer la devise/ })).toBeNull();
  });
});
