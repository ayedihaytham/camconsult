// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Societe, SoucheCheque } from "@/types";
import { useData } from "@/store/data";
import { violationsAxe } from "@/test/axe";
import { MaSouche } from "./MaSouche";
import { SoucheCarnets } from "./SoucheCarnets";
import { SoucheSocietes } from "./SoucheSocietes";

// Données SYNTHÉTIQUES uniquement.
// Date locale (comme l'application compte les jours), pas UTC : sinon le test change de résultat entre minuit et 1 h.
const iso = (joursAvant: number) => {
  const d = new Date();
  d.setDate(d.getDate() - joursAvant);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const cheque = (id: string, banque: string, numCheque: string, montant: number, o: Partial<SoucheCheque> = {}): SoucheCheque => ({
  id, societeId: "s1", ordre: 0, banque, numCheque, dateEmission: iso(3), beneficiaire: `Tiers ${numCheque}`, motif: "", montant, devise: "TND", debite: false, dateDebit: null, creeLe: "", majLe: "", ...o,
});

let base: SoucheCheque[] = [];
let lignesSouche: { id: string; ordre: number; data: Record<string, unknown>; envoyeeLe: string | null }[] = [];
const appels: { methode: string; path: string; data: unknown }[] = [];

vi.mock("@/lib/api", async (orig) => {
  const vrai = await orig<typeof import("@/lib/api")>();
  const get = async (path: string) => {
    if (path.startsWith("/souche-cheques/synthese"))
      return [
        { societeId: "s1", devise: "TND", nb: 3, aDebiter: 2, reste: 1500, attente: 1 },
        { societeId: "s2", devise: "TND", nb: 1, aDebiter: 0, reste: 0, attente: 0 },
      ];
    if (path.startsWith("/souche-cheques?")) return structuredClone(base);
    if (path.startsWith("/collectes/souche"))
      return [{ collecteId: "k1", periode: "décembre 2026", devise: "TND", statut: "brouillon", motifRenvoi: "", lignes: structuredClone(lignesSouche) }];
    return [];
  };
  const ecrit = (methode: string) => async (path: string, data?: unknown) => {
    appels.push({ methode, path, data });
    if (path === "/souche-cheques/envoyer") {
      const { banque } = data as { banque: string };
      const partis = base.filter((x) => !x.envoi && x.banque === banque);
      base = base.map((x) => (partis.includes(x) ? { ...x, envoi: "envoye" as const, envoyeeLe: "2026-12-14T10:00:00Z" } : x));
      return { envoyes: partis.length, lignes: structuredClone(base) };
    }
    if (path === "/souche-cheques/import") {
      const { lignes } = data as { lignes: Partial<SoucheCheque>[] };
      base = [...base, ...lignes.map((l, i) => cheque(`i${base.length + i}`, "", "", 0, l))];
      return { lignes: structuredClone(base), importes: lignes.length, ignores: 0 };
    }
    if (path.startsWith("/souche-cheques/")) {
      const id = path.split("/").pop();
      base = base.map((c) => (c.id === id ? { ...c, ...(data as Partial<SoucheCheque>) } : c));
      return structuredClone(base);
    }
    if (path === "/souche-cheques") {
      base = [...base, cheque(`n${base.length}`, "", "", 0, data as Partial<SoucheCheque>)];
      return structuredClone(base);
    }
    if (path.includes("/lignes/souche_cheques")) {
      const ls = (data as { lignes: { id?: string; data: Record<string, unknown>; ordre: number }[] }).lignes;
      lignesSouche = ls.map((l, i) => ({ id: l.id ?? `l-neuf-${i}`, ordre: l.ordre, data: l.data, envoyeeLe: null }));
      return { lignes: lignesSouche.map((l) => ({ ...l, collecteId: "k1", onglet: "souche_cheques" })) };
    }
    return data ?? {};
  };
  return { ...vrai, api: { get, post: ecrit("post"), put: ecrit("put"), patch: ecrit("patch"), delete: ecrit("delete"), del: ecrit("delete") } };
});
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ lectureSeule: false, isAdmin: true, isCollaborateur: false, poste: "admin", can: () => true, canSeeSociete: () => true, societeIds: ["s1", "s2"] }),
}));

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => undefined;
  useData.setState({
    hydrated: true,
    societes: [
      { id: "s1", raisonSociale: "Atlas Négoce", code: "ATL", rne: "1234567A", theme: "PME", statut: "actif" } as Societe,
      { id: "s2", raisonSociale: "Béta Services", code: "BET", rne: "7654321B", theme: "PME", statut: "actif" } as Societe,
      { id: "s3", raisonSociale: "Gamma Sans Chèque", code: "GAM", rne: "1111111C", theme: "PME", statut: "actif" } as Societe,
    ],
  });
});
beforeEach(() => {
  appels.length = 0;
  base = [
    cheque("a", "BIAT", "4001010", 1000),
    cheque("b", "BIAT", "4001009", 250, { debite: true, dateDebit: "2026-11-03" }),
    cheque("c", "Amen Bank", "77", 500, { dateEmission: iso(45) }),
  ];
  lignesSouche = [
    { id: "l1", ordre: 0, data: { num_cheque: "4001", banque: "BIAT", date: "2026-12-02", beneficiaire: "STEG", montant: 120 }, envoyeeLe: null },
    { id: "l2", ordre: 1, data: { num_cheque: "4002", banque: "BIAT", date: "", beneficiaire: "", montant: "" }, envoyeeLe: null },
  ];
});
afterEach(cleanup);

const monter = (adresse: string) =>
  render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route path="/souche-cheques" element={<SoucheSocietes />} />
        <Route path="/souche-cheques/:societeId" element={<SoucheCarnets />} />
        <Route path="/ma-souche" element={<MaSouche />} />
      </Routes>
    </MemoryRouter>,
  );

describe("souche de chèques, l'entrée", { timeout: 20_000 }, () => {
  it("met devant les sociétés qui ont des chèques à débiter, et cache celles sans chèque", async () => {
    monter("/souche-cheques");
    const aDebiter = await screen.findByRole("region", { name: /À débiter/ });
    expect(within(aDebiter).getByText("Atlas Négoce")).toBeTruthy();
    expect(within(aDebiter).getByText("1 depuis plus de 30 jours")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: /À jour/ })).getByText("Béta Services")).toBeTruthy();
    expect(screen.queryByText("Gamma Sans Chèque")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Toutes" }));
    expect(within(screen.getByRole("region", { name: /Sans chèque/ })).getByText("Gamma Sans Chèque")).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });
});

/** Une banque à la fois : on ouvre son onglet. */
const ouvrir = async (banque: string) => fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${banque}`) }));

describe("les carnets d'une société", { timeout: 20_000 }, () => {
  it("donne un onglet par banque, une seule affichée, les talons dans l'ordre des n°", async () => {
    monter("/souche-cheques/s1");
    expect(await screen.findByRole("region", { name: "Amen Bank" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "BIAT" })).toBeNull();
    await ouvrir("BIAT");
    const biat = await screen.findByRole("region", { name: "BIAT" });
    const talons = within(biat).getAllByRole("listitem");
    expect(talons.map((t) => t.querySelector(".sc-talon__num")?.textContent)).toEqual(["4001009", "4001010"]);
    expect(within(biat).getByText("n° 4001009 à 4001010")).toBeTruthy();
    expect(within(biat).getByRole("button", { name: /^BIAT.*2 chèques/ })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Amen Bank" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Envoyer au cabinet/ })).toBeNull();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("débite un chèque d'un clic sur « Marquer débité »", async () => {
    monter("/souche-cheques/s1");
    await ouvrir("BIAT");
    const tampon = await screen.findByRole("button", { name: "Marquer débité : chèque 4001010" });
    expect(screen.getByRole("button", { name: "Modifier le chèque 4001010" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Supprimer le chèque 4001010" })).toBeTruthy();
    fireEvent.click(tampon);
    await waitFor(() => expect(appels.find((a) => a.methode === "patch")).toBeTruthy());
    expect(appels[0]).toMatchObject({ path: "/souche-cheques/a", data: { debite: true } });
    expect(await screen.findByRole("button", { name: "Remettre à débiter : chèque 4001010" })).toBeTruthy();
  });

  it("filtre les chèques en attente depuis plus de 30 jours, puis remet tout ; la recherche trouve dans l'autre banque", async () => {
    monter("/souche-cheques/s1");
    const amen = await screen.findByRole("region", { name: "Amen Bank" });
    fireEvent.click(within(amen).getByRole("button", { name: /Plus de 30 jours/ }));
    expect(within(amen).getByText(/À débiter · 45 j/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tous" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Chercher un chèque" }), { target: { value: "4001009" } });
    const biat = screen.getByRole("region", { name: "BIAT" });
    expect(within(biat).getAllByRole("listitem")).toHaveLength(1);
  });

  it("ajoute le chèque suivant au bout du carnet, et refuse un n° déjà pris", async () => {
    monter("/souche-cheques/s1");
    await ouvrir("BIAT");
    fireEvent.click(screen.getByRole("button", { name: "Chèque suivant sur BIAT" }));
    const form = screen.getByRole("form", { name: "Nouveau chèque" });
    expect((within(form).getByLabelText("Banque") as HTMLInputElement).value).toBe("BIAT");
    fireEvent.change(within(form).getByLabelText(/^N° du chèque/), { target: { value: "4001010" } });
    fireEvent.change(within(form).getByLabelText("Montant"), { target: { value: "1 250,500" } });
    fireEvent.click(within(form).getByRole("button", { name: /Ajouter le chèque/ }));
    expect(await within(form).findByText(/existe déjà pour BIAT/)).toBeTruthy();
    fireEvent.change(within(form).getByLabelText(/^N° du chèque/), { target: { value: "4001011" } });
    fireEvent.click(within(form).getByRole("button", { name: /Ajouter le chèque/ }));
    await waitFor(() => expect(appels.find((a) => a.methode === "post")).toBeTruthy());
    expect(appels.find((a) => a.methode === "post")).toMatchObject({ path: "/souche-cheques", data: { banque: "BIAT", numCheque: "4001011", montant: 1250.5, societeId: "s1" } });
  });
});

describe("ma souche (responsable ou délégué de société)", { timeout: 20_000 }, () => {
  it("crée les chèques d'un carnet, du n° au n° et la banque, sans changement de société", async () => {
    monter("/ma-souche");
    expect(await screen.findByRole("heading", { name: "Ma souche de chèques" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Changer de société/ })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: "Ajouter une souche" }));
    fireEvent.change(screen.getByLabelText("Premier chèque n°"), { target: { value: "5001" } });
    fireEvent.change(screen.getByLabelText("Dernier chèque n°"), { target: { value: "5003" } });
    fireEvent.change(screen.getByRole("textbox", { name: /^Banque/ }), { target: { value: "STB" } });
    fireEvent.click(screen.getByRole("button", { name: "Créer la souche" }));
    await waitFor(() => expect(appels.find((a) => a.path === "/souche-cheques/import")).toBeTruthy());
    const envoi = appels.find((a) => a.path === "/souche-cheques/import")!.data as { societeId: string; lignes: Partial<SoucheCheque>[] };
    expect(envoi.societeId).toBe("s1");
    expect(envoi.lignes.map((l) => [l.numCheque, l.banque, l.montant])).toEqual([["5001", "STB", 0], ["5002", "STB", 0], ["5003", "STB", 0]]);
    expect(await screen.findByRole("heading", { name: "STB" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Remplir le chèque 500/ })).toHaveLength(3);
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("un talon vierge n'est pas « à débiter » : il se remplit", async () => {
    base = [...base, cheque("v", "BIAT", "4001011", 0, { beneficiaire: "", dateEmission: null })];
    monter("/ma-souche");
    await ouvrir("BIAT");
    fireEvent.click(screen.getByRole("button", { name: "Remplir le chèque 4001011" }));
    expect(screen.queryByRole("button", { name: "Marquer débité : chèque 4001011" })).toBeNull();
    expect(screen.getByRole("button", { name: "À remplir (1)", hidden: true })).toBeTruthy();
  });

  it("envoie au cabinet les chèques de la banque affichée, qui ne se modifient plus", async () => {
    monter("/ma-souche");
    await ouvrir("BIAT");
    fireEvent.click(screen.getByRole("button", { name: "Envoyer au cabinet (2)" }));
    expect(appels).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    await waitFor(() => expect(appels.find((a) => a.path === "/souche-cheques/envoyer")).toBeTruthy());
    expect(appels[0].data).toEqual({ societeId: "s1", banque: "BIAT" });
    expect(await screen.findAllByText("Envoyé le 14/12")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Modifier le chèque 4001010" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Supprimer le chèque 4001010" })).toBeNull();
    expect(screen.getByRole("button", { name: "Marquer débité : chèque 4001010" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Envoyer au cabinet/ })).toBeNull();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("un chèque renvoyé par le cabinet se corrige et repart", async () => {
    base = base.map((x) => (x.id === "a" ? { ...x, envoi: "a_corriger" as const, motifRenvoi: "Montant à vérifier" } : x));
    monter("/ma-souche");
    await ouvrir("BIAT");
    expect(screen.getByText("Montant à vérifier", { exact: false })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Modifier le chèque 4001010" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Envoyer au cabinet/ })).toBeTruthy();
  });
});
