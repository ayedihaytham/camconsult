// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { PdfTextItem } from "@/lib/pdfToTables";
import { violationsAxe } from "@/test/axe";
import { Colonnes } from "./Colonnes";
import { EtabliPage } from "./EtabliPage";

const { download } = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/lib/export", async (original) => ({ ...(await original<typeof import("@/lib/export")>()), download }));
vi.mock("@/lib/fichierImport", async (original) => ({ ...(await original<typeof import("@/lib/fichierImport")>()), lireTamponClasseur: vi.fn(async () => new ArrayBuffer(8)) }));
vi.mock("@/lib/classeurFeuilles", () => ({
  feuillesDeClasseur: vi.fn(async () => [
    { name: "Balance", headerRow: true, rows: [["Compte", "Libellé", "Débit", "Crédit"], ["101000", "Capital", 0, 10000.5], ["411000", "Clients", 12345.678, 0], ["512000", "Banque", 999999.999, 0]] },
  ]),
}));
vi.mock("@/pages/conversions/useIdentiteCabinet", () => ({ useIdentiteCabinet: () => ({ logo: null, cabinet: null }) }));

// Données SYNTHÉTIQUES : un petit tableau de trois lignes, comme le lirait pdf.js.
const texte = (str: string, x: number, y: number): PdfTextItem => ({ str, x, y, w: 70, h: 10 });
const PAGES: PdfTextItem[][] = [
  [
    texte("Compte", 50, 700), texte("Libellé", 200, 700), texte("Montant", 350, 700),
    texte("101000", 50, 680), texte("Capital", 200, 680), texte("10 000,500", 350, 680),
    texte("411000", 50, 660), texte("Clients", 200, 660), texte("12 345,678", 350, 660),
    texte("512000", 50, 640), texte("Banque", 200, 640), texte("999 999,999", 350, 640),
  ],
];
vi.mock("@/lib/pdfToTables", async (original) => ({ ...(await original<typeof import("@/lib/pdfToTables")>()), lireFichierPdf: vi.fn(async () => PAGES) }));

vi.setConfig({ testTimeout: 40_000 });
beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
beforeEach(() => {
  download.mockClear();
  URL.createObjectURL = vi.fn(() => "blob:test");
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

const afficher = () => render(<MemoryRouter><EtabliPage /></MemoryRouter>);
const deposer = (...noms: string[]) => {
  const entree = document.querySelector('input[type="file"]') as HTMLInputElement;
  fireEvent.change(entree, { target: { files: noms.map((n) => new File(["x"], n)) } });
};
const dernier = () => download.mock.calls[download.mock.calls.length - 1] as [Blob, string];
const ouvrirMenu = (nom: RegExp | string) => fireEvent.keyDown(screen.getByRole("button", { name: nom }), { key: "Enter" });

describe("l'établi des conversions", () => {
  it("un PDF et un classeur déposés ensemble deviennent deux fiches ; la première lue s'ouvre sur place", async () => {
    afficher();
    deposer("releve.pdf", "balance.xlsx", "photo.png");
    expect(await screen.findByRole("button", { name: /releve\.pdf/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /balance\.xlsx/ })).toBeTruthy();
    const ouverte = await screen.findByRole("button", { name: /releve\.pdf/, expanded: true });
    expect(ouverte).toBeTruthy();
    // Les réglages sont repliés sur une ligne, puis s'ouvrent sur des choix nommés, pas des interrupteurs.
    expect(screen.queryByRole("group", { name: "Ce qui passe dans l'Excel" })).toBeNull();
    expect(screen.getByText(/les tableaux, une feuille par page, montants en nombres/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Modifier les réglages" }));
    const contenu = screen.getByRole("group", { name: "Ce qui passe dans l'Excel" });
    expect(within(contenu).getByRole("button", { name: "Les tableaux" }).getAttribute("aria-pressed")).toBe("true");
    expect(document.querySelector('[role="switch"]')).toBeNull();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("un seul dépôt pour les deux sens : PDF et classeurs ensemble, sans choix du sens ni mention du traitement local", async () => {
    afficher();
    expect(screen.queryByRole("group", { name: "Sens de la conversion" })).toBeNull();
    expect(screen.queryByText("Traitement 100 % local")).toBeNull();
    expect((document.querySelector('input[type="file"]') as HTMLInputElement).accept).toBe(".pdf,application/pdf,.xlsx,.xls");
    deposer("releve.pdf", "balance.xlsx");
    expect(await screen.findByRole("button", { name: /balance\.xlsx/ })).toBeTruthy();
    expect((await screen.findAllByRole("button", { name: /releve\.pdf/ })).length).toBeGreaterThan(0);
  });

  it("PDF vers Excel : l'Excel se télécharge depuis la fiche, le texte brut et le PDF du cabinet depuis « Autres formats »", async () => {
    afficher();
    deposer("releve.pdf");
    fireEvent.click(await screen.findByRole("button", { name: "Télécharger l'Excel" }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1), { timeout: 15_000 });
    expect(dernier()[1]).toBe("releve.xlsx");
    expect(dernier()[0].type).toContain("spreadsheetml");

    ouvrirMenu(/Autres formats pour releve\.pdf/);
    fireEvent.click(await screen.findByRole("menuitem", { name: "En texte brut (.txt)" }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(2), { timeout: 15_000 });
    expect(dernier()[1]).toBe("releve.txt");

    ouvrirMenu(/Autres formats pour releve\.pdf/);
    fireEvent.click(await screen.findByRole("menuitem", { name: "En PDF du cabinet" }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(3), { timeout: 15_000 });
    expect(dernier()).toEqual([expect.objectContaining({ type: "application/pdf" }), "releve.pdf"]);
  });

  it("classeur vers PDF : l'Excel et le texte restent proposés", async () => {
    afficher();
    deposer("balance.xlsx");
    expect(await screen.findByRole("button", { name: "Télécharger le PDF" })).toBeTruthy();
    ouvrirMenu(/Autres formats pour balance\.xlsx/);
    fireEvent.click(await screen.findByRole("menuitem", { name: "En Excel" }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(1), { timeout: 15_000 });
    expect(dernier()[1]).toBe("balance.xlsx");
  });

  it("« Tout télécharger » en texte brut prend chaque fichier prêt", async () => {
    afficher();
    deposer("a.pdf", "b.xlsx");
    await screen.findByRole("button", { name: /Tout télécharger \(2\)/ });
    ouvrirMenu(/Tout télécharger/);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Tout en texte brut (.txt)" }));
    await waitFor(() => expect(download).toHaveBeenCalledTimes(2), { timeout: 15_000 });
    expect(download.mock.calls.map((c) => (c as [Blob, string])[1]).sort()).toEqual(["a.txt", "b.txt"]);
  });
});

describe("les colonnes d'un relevé, indiquées dans la fiche", () => {
  const t = (str: string, x: number, y: number): PdfTextItem => ({ str, x, y, w: str.length * 5, h: 10 });
  const page = [
    t("Jour", 40, 700), t("Opération", 120, 700), t("Entrée", 330, 700), t("Sortie", 420, 700),
    t("03/02/2026", 40, 680), t("Retrait", 120, 680), t("50,00", 420, 680),
    t("04/02/2026", 40, 660), t("Virement", 120, 660), t("900,00", 330, 660),
  ];

  it("devine chaque colonne d'après l'en-tête et applique le choix", () => {
    window.localStorage.clear();
    const onValider = vi.fn();
    render(<Colonnes pages={[page]} onValider={onValider} onFermer={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Contenu de la colonne 1 : Date/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Contenu de la colonne 3 : Crédit/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Contenu de la colonne 4 : Débit/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Lire avec ces colonnes" }));
    expect(onValider).toHaveBeenCalledWith(expect.objectContaining({ roles: ["date", "libelle", "credit", "debit"] }));
  });

  it("refuse sans colonne de dates", async () => {
    window.localStorage.clear();
    render(<Colonnes pages={[page]} onValider={vi.fn()} onFermer={vi.fn()} />);
    fireEvent.keyDown(screen.getByRole("button", { name: /Contenu de la colonne 1/ }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: "Ignorer" }));
    expect(screen.getByRole("alert").textContent).toMatch(/colonne des dates/);
    expect((screen.getByRole("button", { name: "Lire avec ces colonnes" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
