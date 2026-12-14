import { describe, expect, it } from "vitest";
import { importReviewIssues, importWarning, rowReviewRequired, sourceReviewRequired, type ImportPreview, type ImportRow } from "./apurementImport";

// Données SYNTHÉTIQUES uniquement.
const ligne = (row: number, o: Partial<ImportRow> = {}): ImportRow => ({
  row,
  numeroFacture: `F-${row}`,
  fournisseur: "Atlas",
  bcNumero: "BC-1",
  dateFacture: "2026-01-10",
  dateBrute: "",
  datePrecision: "day",
  montantHtMillimes: "1000",
  tvaSuspendueMillimes: "190",
  warnings: [],
  errors: [],
  duplicate: false,
  raw: {},
  ...o,
});
const apercu = (o: Partial<ImportPreview> = {}): ImportPreview => ({
  batchId: "b",
  previewHash: "h",
  profile: "factures",
  rows: [ligne(1), ligne(2, { duplicate: true, matches: [{ id: "f9", version: 3, date: null, ht: "1000", tva: "190" }] }), ligne(3, { errors: ["Montant illisible"] })],
  warnings: [],
  ...o,
});

describe("import des achats", () => {
  it("demande au moins une ligne", () => {
    expect(importReviewIssues(apercu(), [], {}, {}, {}, "", false)[0].message).toMatch(/au moins une ligne/);
  });

  it("refuse une ligne invalide et demande une justification pour un doublon", () => {
    const p = apercu();
    expect(importReviewIssues(p, [3], {}, {}, {}, "", false).map((i) => i.message)).toEqual(["Ligne 3 invalide : excluez-la de la sélection."]);
    expect(importReviewIssues(p, [2], {}, {}, {}, "", false)[0].field).toBe("import-note-2");
    expect(importReviewIssues(p, [1, 2], { 2: "vérifié" }, {}, {}, "", false)).toEqual([]);
  });

  it("exige l'explication des écarts du fichier et la confirmation d'identité", () => {
    const p = apercu({ warnings: [{ code: "IDENTITE_DECLARANT_DIFFERENTE", message: "x" }] });
    expect(sourceReviewRequired(p)).toBe(true);
    const champs = importReviewIssues(p, [1], {}, {}, {}, "", false).map((i) => i.field);
    expect(champs).toEqual(["import-source-note", "import-identity-confirm"]);
    expect(importReviewIssues(p, [1], {}, {}, {}, "ok", true)).toEqual([]);
  });

  it("une mise à jour ou un BC choisi demandent une justification, et une facture n'est mise à jour qu'une fois", () => {
    expect(rowReviewRequired(ligne(1), "f9")).toBe(true);
    expect(rowReviewRequired(ligne(1), undefined, "bc")).toBe(true);
    expect(rowReviewRequired(ligne(1))).toBe(false);
    const p = apercu({ rows: [ligne(1, { matches: [{ id: "f9", version: 1, date: null, ht: "1", tva: "0" }] }), ligne(2, { matches: [{ id: "f9", version: 1, date: null, ht: "1", tva: "0" }] })] });
    const points = importReviewIssues(p, [1, 2], { 1: "a", 2: "b" }, { 1: "f9", 2: "f9" }, {}, "", false);
    expect(points.at(-1)?.message).toMatch(/deux fois/);
    expect(importWarning("DATE_INCOMPLETE")).toMatch(/Jour de facture/);
  });
});
