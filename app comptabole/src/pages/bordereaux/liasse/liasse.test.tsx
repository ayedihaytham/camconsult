// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { violationsAxe } from "@/test/axe";
import { useBordereaux } from "@/store/bordereaux";
import { BordereauxLiasse } from "./BordereauxLiasse";

// Données SYNTHÉTIQUES uniquement.
const ligne = (cheque: string, tiers: string, montant: number) => ({ id: `l-${cheque}`, ordre: 0, cheque, tiers, montant, facture: "FA-1", remarque: "" });
const LISTE = [
  { id: "b1", type: "remise_cheque", volet: "client", numero: "RC-118", dateOperation: "2026-12-12", pointe: false, note: "", creeLe: "", majLe: "", lignes: [ligne("441", "Atlas Négoce", 1000), ligne("442", "Béta Services", 250.5)] },
  { id: "b2", type: "virement", volet: "fournisseur", numero: "OV-207", dateOperation: "2026-11-05", pointe: true, note: "", creeLe: "", majLe: "", lignes: [ligne("VIR 1", "Ciments du Nord", 300)] },
];
const ecrits: { methode: string; path: string; data?: unknown }[] = [];
vi.mock("@/lib/api", async (orig) => {
  const vrai = await orig<typeof import("@/lib/api")>();
  const get = async (path: string) => (path === "/bordereaux" ? structuredClone(LISTE) : []);
  const patch = async (path: string, data: Record<string, unknown>) => {
    ecrits.push({ methode: "patch", path, data });
    return { ...LISTE.find((b) => path.endsWith(b.id)), ...data };
  };
  const post = async (path: string, data: Record<string, unknown>) => {
    ecrits.push({ methode: "post", path, data });
    return { id: "b9", creeLe: "", majLe: "", ...data };
  };
  const del = async (path: string) => (ecrits.push({ methode: "del", path }), {});
  return { ...vrai, api: { get, post, put: post, patch, delete: del, del } };
});
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ lectureSeule: false, isAdmin: true, isCollaborateur: false, poste: "admin", can: () => true, canSeeSociete: () => true, societeIds: [] }),
}));

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => {
  cleanup();
  useBordereaux.setState({ list: [] });
  ecrits.length = 0;
});

const monter = () =>
  render(
    <MemoryRouter initialEntries={["/bordereaux"]}>
      <BordereauxLiasse />
    </MemoryRouter>,
  );

// Le contrôle axe peut dépasser 5 s quand toute la suite tourne.
describe("bordereaux, la liasse", { timeout: 20_000 }, () => {
  it("range un bordereau par ligne sous son mois, et ouvre sa feuille sur place", async () => {
    monter();
    const rc = await screen.findByRole("button", { name: "Ouvrir RC-118" });
    expect(screen.getByRole("heading", { name: /décembre 2026/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /novembre 2026/ })).toBeTruthy();
    fireEvent.click(rc);
    expect(rc.getAttribute("aria-expanded")).toBe("true");
    const feuille = screen.getByRole("article", { name: "Remise de chèques RC-118" });
    expect(within(feuille).getByText("Béta Services")).toBeTruthy();
    expect(within(feuille).getByText("1 250,500")).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("pointe d'un geste avec le tampon", async () => {
    monter();
    const tampon = await screen.findByRole("button", { name: "Pointer RC-118" });
    fireEvent.click(tampon);
    await waitFor(() => expect(ecrits).toContainEqual({ methode: "patch", path: "/bordereaux/b1", data: { pointe: true } }));
  });

  it("filtre ce qui reste à pointer", async () => {
    monter();
    await screen.findByRole("button", { name: "Ouvrir OV-207" });
    fireEvent.click(screen.getByRole("button", { name: /^À pointer/ }));
    expect(screen.queryByRole("button", { name: "Ouvrir OV-207" })).toBeNull();
    expect(screen.getByRole("button", { name: "Ouvrir RC-118" })).toBeTruthy();
  });

  it("crée un bordereau dans une feuille ouverte en haut de la liasse", async () => {
    monter();
    await screen.findByRole("button", { name: "Ouvrir RC-118" });
    fireEvent.click(screen.getByRole("button", { name: "Nouveau bordereau" }));
    const form = screen.getByRole("form", { name: "Nouveau bordereau" });
    fireEvent.change(within(form).getByLabelText("N° du bordereau"), { target: { value: "RC-119" } });
    fireEvent.change(within(form).getByLabelText("Tiers, ligne 1"), { target: { value: "Cèdre" } });
    fireEvent.change(within(form).getByLabelText("Montant, ligne 1"), { target: { value: "1 200,5" } });
    expect(await violationsAxe(document.body)).toEqual([]);
    fireEvent.click(within(form).getByRole("button", { name: "Créer le bordereau" }));
    await waitFor(() => expect(ecrits[0]?.methode).toBe("post"));
    const data = ecrits[0].data as { numero: string; lignes: { tiers: string; montant: number }[] };
    expect(data.numero).toBe("RC-119");
    expect(data.lignes).toEqual([expect.objectContaining({ tiers: "Cèdre", montant: 1200.5, ordre: 0 })]);
  });

  it("limite la liste et les totaux au mois choisi", async () => {
    monter();
    await screen.findByRole("button", { name: "Ouvrir OV-207" });
    fireEvent.keyDown(screen.getByRole("button", { name: "Tous les mois" }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitemradio", { name: /décembre 2026/ }));
    expect(screen.queryByRole("button", { name: "Ouvrir OV-207" })).toBeNull();
    expect(screen.getByRole("button", { name: "Ouvrir RC-118" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Virements/ }).textContent).toContain("0 bordereau");
  });

  it("signale un n° déjà pris sans bloquer la création", async () => {
    monter();
    await screen.findByRole("button", { name: "Ouvrir RC-118" });
    fireEvent.click(screen.getByRole("button", { name: "Nouveau bordereau" }));
    const form = screen.getByRole("form", { name: "Nouveau bordereau" });
    fireEvent.change(within(form).getByLabelText("N° du bordereau"), { target: { value: "rc-118" } });
    fireEvent.change(within(form).getByLabelText("Tiers, ligne 1"), { target: { value: "Cèdre" } });
    expect(within(form).getByText("Ce numéro existe déjà.")).toBeTruthy();
    expect((within(form).getByRole("button", { name: "Créer le bordereau" }) as HTMLButtonElement).disabled).toBe(false);
  });
});
