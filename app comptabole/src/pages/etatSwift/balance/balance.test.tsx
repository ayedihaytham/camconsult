// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Societe, SwiftVirement } from "@/types";
import { useData } from "@/store/data";
import { useEtatSwift } from "@/store/etatSwift";
import { violationsAxe } from "@/test/axe";
import { SwiftSocietes } from "./SwiftSocietes";
import { BalanceSwift } from "./BalanceSwift";

// Données SYNTHÉTIQUES uniquement.
const virement = (p: Partial<SwiftVirement>): SwiftVirement => ({
  id: "v1", societeId: "s1", date: "2026-10-30", montant: 254300.75, libelle: "Import tissu denim", banque: "BIAT", envoye: true, justifie: 0, reste: 0,
  devise: "EUR", equivalentDevise: 74450, justifieDevise: 0, resteDevise: 74450, statut: "a_justifier", factures: [], ...p,
});
const VIREMENTS: SwiftVirement[] = [
  virement({ id: "v0", libelle: "Fils et teintures", date: "2026-11-28", montant: 186420.5, envoye: false, equivalentDevise: null, resteDevise: null }),
  virement({
    id: "v3", statut: "en_cours", justifieDevise: 59850, resteDevise: 14600,
    factures: [
      { id: "f1", numFacture: "INV-0812", fournisseur: "Tessitura Lombarda", montantDevise: 41200, devise: "EUR", taux: 3.4155, montantTnd: 140718.6, pieceNom: "INV-0812.pdf" },
      { id: "f2", numFacture: "INV-0840", fournisseur: "Tessitura Lombarda", montantDevise: 18650, devise: "EUR", taux: 3.416, montantTnd: 63708.4 },
    ],
  }),
  virement({ id: "v5", libelle: "Import coton", statut: "justifie", justifieDevise: 39000, equivalentDevise: 39000, resteDevise: 0, factures: [{ id: "f5", numFacture: "CP-7731", montantDevise: 39000, devise: "EUR", taux: 3.405, montantTnd: 132795 }] }),
];

const appels: { methode: string; path: string; data?: unknown }[] = [];
vi.mock("@/lib/api", async (orig) => {
  const vrai = await orig<typeof import("@/lib/api")>();
  const get = async (path: string) => {
    if (path.startsWith("/etat-swift/resume"))
      return [
        { societeId: "s1", virements: 3, montant: 694721.25, justifies: 1, enCours: 1, aJustifier: 1, dernierVirement: "2026-11-28" },
        { societeId: "s2", virements: 1, montant: 1000, justifies: 1, enCours: 0, aJustifier: 0, dernierVirement: "2026-09-01" },
      ];
    if (path.startsWith("/etat-swift?")) return structuredClone(VIREMENTS);
    return [];
  };
  const ecrit = (methode: string) => async (path: string, data?: unknown) => {
    appels.push({ methode, path, data });
    if (path.endsWith("/factures")) {
      const d = data as { factures: SwiftVirement["factures"]; equivalentDevise: number; devise: string };
      const justifieDevise = d.factures.reduce((s, f) => s + f.montantDevise, 0);
      return virement({ id: path.split("/")[2], factures: d.factures, equivalentDevise: d.equivalentDevise, devise: d.devise, justifieDevise, statut: Math.abs(d.equivalentDevise - justifieDevise) < 0.0005 ? "justifie" : "en_cours" });
    }
    if (methode === "post") {
      const d = data as { envoyer: boolean };
      return virement({ ...(data as object), id: "vn", envoye: d.envoyer, equivalentDevise: null, factures: [] });
    }
    if (methode === "patch") return { ...structuredClone(VIREMENTS.find((x) => path.endsWith(x.id))!), ...(data as object), envoye: true };
    return data ?? {};
  };
  return { ...vrai, api: { get, post: ecrit("post"), put: ecrit("put"), patch: ecrit("patch"), delete: ecrit("delete"), del: ecrit("del") } };
});
const perms = { isResponsableSociete: false, lectureSeule: false };
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ ...perms, isAdmin: true, isCollaborateur: false, poste: "admin", can: () => true, canSeeSociete: () => true, societeIds: ["s1", "s2"] }),
}));
vi.mock("@/hooks/useSocieteActive", () => ({ useSocieteActive: () => null }));

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => undefined;
  useData.setState({
    hydrated: true,
    societes: [
      { id: "s1", raisonSociale: "Sahel Textile", code: "STI", rne: "1234567A", theme: "PME", statut: "actif" } as Societe,
      { id: "s2", raisonSociale: "Oléa Export", code: "OLE", rne: "7654321B", theme: "PME", statut: "actif" } as Societe,
    ],
  });
});
beforeEach(() => {
  appels.length = 0;
  perms.isResponsableSociete = false;
  perms.lectureSeule = false;
  localStorage.clear();
  useEtatSwift.setState({ virements: [], loading: false });
});
afterEach(cleanup);

const monter = (adresse: string) =>
  render(
    <MemoryRouter initialEntries={[adresse]}>
      <Routes>
        <Route path="/etat-swift" element={<SwiftSocietes />} />
        <Route path="/etat-swift/:societeId" element={<BalanceSwift />} />
      </Routes>
    </MemoryRouter>,
  );

/** Aucune trace de l'ancien design : ni fenêtre modale, ni liste déroulante native, ni case à cocher. */
const sansAncienDesign = () => {
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.querySelector("select, [role=combobox], input[type=checkbox], [role=switch]")).toBeNull();
};

describe("État SWIFT, l'entrée", () => {
  it("une ligne par société, les plus urgentes d'abord, avec le montant viré et ce qui attend", async () => {
    monter("/etat-swift");
    const liste = await screen.findByRole("list", { name: "Sociétés" });
    const lignes = within(liste).getAllByRole("link");
    expect(lignes.map((l) => l.querySelector("b")!.textContent)).toEqual(["Sahel Textile", "Oléa Export"]);
    expect(lignes[0].textContent).toMatch(/1 à justifier/);
    expect(lignes[1].textContent).toMatch(/Tout justifié/);
    fireEvent.change(screen.getByPlaceholderText("Société, code ou RNE"), { target: { value: "olea" } });
    expect(screen.queryByText("Sahel Textile")).toBeNull();
    sansAncienDesign();
    expect(await violationsAxe(document.body)).toEqual([]);
  });
});

const ouvrir = async (libelle: RegExp) => fireEvent.click(await screen.findByRole("link", { name: libelle }));

describe("État SWIFT, la balance", () => {
  it("une ligne par virement, avec sa jauge et son reste ; les boutons filtrent", async () => {
    monter("/etat-swift/s1");
    const ligne = await screen.findByRole("link", { name: /Import tissu denim/ });
    expect(ligne.textContent).toMatch(/reste 14\s600,00\sEUR/);
    expect(within(ligne).getByRole("img").getAttribute("aria-label")).toMatch(/59\s850,00 EUR justifiés sur 74\s450,00/);
    expect(screen.getByRole("link", { name: /Fils et teintures/ }).textContent).toMatch(/pas encore envoyé/);
    fireEvent.click(screen.getByRole("button", { name: "À traiter" }));
    expect(screen.queryByRole("link", { name: /Import tissu denim/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Fils et teintures/ })).toBeTruthy();
    sansAncienDesign();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("le virement s'ouvre sur son écran : le calcul, puis les factures, corrigées d'un seul enregistrement", async () => {
    monter("/etat-swift/s1");
    await ouvrir(/Import tissu denim/);
    expect(screen.getByRole("heading", { level: 1, name: "Import tissu denim" })).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Virements" })).toBeNull();
    expect(screen.getByRole("region", { name: "Reste" }).textContent).toMatch(/14\s600,00/);
    expect(screen.getByRole("button", { name: /INV-0812\.pdf/ })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Enregistrer les factures" })).toBeNull();
    expect(await violationsAxe(document.body)).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: /Ajouter une facture/ }));
    fireEvent.change(screen.getByLabelText("Numéro de la facture 3"), { target: { value: "INV-0901" } });
    fireEvent.change(screen.getByLabelText("Montant devise de la facture 3"), { target: { value: "14600" } });
    fireEvent.change(screen.getByLabelText("Taux de change de la facture 3"), { target: { value: "3,42" } });
    expect((screen.getByLabelText("Montant en dinar de la facture 3") as HTMLInputElement).value).toBe("49932,000");
    expect(screen.getByRole("region", { name: "Reste" }).textContent).toMatch(/Justifié/);

    const barre = screen.getByRole("region", { name: "Enregistrer les factures" });
    fireEvent.click(within(barre).getByRole("button", { name: /Enregistrer les corrections/ }));
    await waitFor(() => expect(appels.some((a) => a.path === "/etat-swift/v3/factures")).toBe(true));
    const envoi = appels.find((a) => a.path === "/etat-swift/v3/factures")!.data as { factures: { numFacture: string; montantTnd: number }[]; equivalentDevise: number; devise: string };
    expect(envoi.factures.map((x) => x.numFacture)).toEqual(["INV-0812", "INV-0840", "INV-0901"]);
    expect(envoi.factures[2].montantTnd).toBe(49932);
    expect(envoi.equivalentDevise).toBe(74450);
    expect(envoi.devise).toBe("EUR");
    sansAncienDesign();
  });

  it("refuse d'enregistrer une facture sans n°, et le dit sous les factures", async () => {
    monter("/etat-swift/s1");
    await ouvrir(/Import coton/);
    fireEvent.click(screen.getByRole("button", { name: /Ajouter une facture/ }));
    fireEvent.click(screen.getByRole("button", { name: /Enregistrer les corrections/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/n° de chaque facture/);
    expect(appels.some((a) => a.path.endsWith("/factures"))).toBe(false);
  });

  it("nouveau virement : la saisie a son écran, puis part en brouillon ou à la société", async () => {
    monter("/etat-swift/s1");
    fireEvent.click(await screen.findByRole("button", { name: /Nouveau virement/ }));
    const form = screen.getByRole("form", { name: "Nouveau virement" });
    expect(screen.queryByRole("link", { name: /Import tissu denim/ })).toBeNull();
    fireEvent.change(within(form).getByLabelText("Montant (TND)"), { target: { value: "98 740" } });
    fireEvent.change(within(form).getByLabelText("Libellé"), { target: { value: "Achat machines" } });
    fireEvent.change(within(form).getByLabelText("Banque"), { target: { value: "Attijari" } });
    fireEvent.click(within(form).getByRole("button", { name: /Envoyer à la société/ }));
    await waitFor(() => expect(appels.find((a) => a.methode === "post")?.data).toMatchObject({ societeId: "s1", montant: 98740, libelle: "Achat machines", banque: "Attijari", envoyer: true }));
    expect(await screen.findByRole("list", { name: "Virements" })).toBeTruthy();
    sansAncienDesign();
  });

  it("supprimer demande confirmation, avec ce qui part, puis revient à la liste", async () => {
    monter("/etat-swift/s1");
    await ouvrir(/Import tissu denim/);
    fireEvent.click(screen.getByRole("button", { name: "Supprimer" }));
    const carte = await screen.findByRole("dialog");
    expect(carte.textContent).toMatch(/ses 2 factures/);
    fireEvent.click(within(carte).getByRole("button", { name: "Supprimer le virement" }));
    await waitFor(() => expect(appels.some((a) => a.methode === "del" && a.path === "/etat-swift/v3")).toBe(true));
    expect(await screen.findByRole("list", { name: "Virements" })).toBeTruthy();
  });

  it("vue de la société : pas de geste du cabinet ni de brouillon ; ses factures s'envoient au cabinet", async () => {
    perms.isResponsableSociete = true;
    perms.lectureSeule = true; // comme usePermissions pour un compte de société
    useEtatSwift.setState({ virements: [] });
    monter("/etat-swift/s1");
    await screen.findByRole("list", { name: "Virements" });
    expect(screen.queryByRole("button", { name: /Nouveau virement/ })).toBeNull();
    // Le serveur ne lui envoie que les virements envoyés ; un brouillon ne s'affiche jamais de son côté.
    expect(screen.queryByRole("link", { name: /Fils et teintures/ })).toBeNull();
    await ouvrir(/Import tissu denim/);
    expect(screen.queryByRole("button", { name: /Modifier le virement|Supprimer/ })).toBeNull();
    fireEvent.change(screen.getByLabelText("Équivalent du virement en devise"), { target: { value: "60000" } });
    fireEvent.click(screen.getByRole("button", { name: /Envoyer au cabinet/ }));
    await waitFor(() => expect((appels.find((a) => a.path === "/etat-swift/v3/factures")?.data as { equivalentDevise: number }).equivalentDevise).toBe(60000));
  });
});
