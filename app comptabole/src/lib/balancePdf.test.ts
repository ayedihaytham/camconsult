import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { feuillesDePdf, lireTextePdf, reconstruireTableau, type PdfTextItem } from "@/lib/pdfToTables";

const t = (str: string, x: number, droite: number, y: number): PdfTextItem => ({ str, x, y, w: droite - x, h: 9 });
const ligne = (y: number, compte: string, libelle: string, ...m: [string, number][]) => [t(compte, 17, 48, y), t(libelle, 104, 200, y), ...m.map(([v, d]) => t(v, d - v.length * 4.5, d, y))];
// En-tête Sage dont les textes chevauchent les colonnes du tableau.
const entete = (n: number) => [t("Sage 100 Comptabilité 15.01", 17, 134, 763), t("Date de tirage", 212, 269, 763), t("08/12/26", 276, 311, 763), t(`Page : ${n}`, 499, 534, 763), t("Balance des comptes", 212, 396, 802)];
const page1 = [
  ...entete(1),
  ...ligne(678, "101000", "CAPITAL SOCIAL", ["50 000,000", 418], ["50 000,000", 578]),
  ...ligne(654, "163000", "EMPRUNT", ["10 196,029", 338], ["26 360,208", 418], ["16 164,179", 578]),
  ...ligne(642, "411000", "CLIENT", ["66 164,179", 338], ["50,000", 418], ["66 114,179", 498]),
  t("A reporter", 212, 256, 37), t("76 360,208", 292, 338, 37), t("76 410,208", 372, 418, 37),
];
const page2 = [
  ...entete(2),
  ...ligne(678, "532000", "BANQUE", ["50,000", 338], ["50,000", 498]),
  ...ligne(666, "541000", "CAISSE", ["0,500", 338], ["0,500", 498]),
  ...ligne(654, "89000000", "Bilan d'ouverture"),
  t("Totaux de la balance", 17, 120, 300), t("76 410,708", 292, 338, 300), t("76 410,208", 372, 418, 300),
];

describe("conversion PDF → Excel d'une balance", () => {
  it("l'en-tête ne colle plus les colonnes : chaque montant reste un nombre dans sa cellule", () => {
    const rows = reconstruireTableau(page1, { nombres: true });
    expect(rows).toContainEqual([163000, "EMPRUNT", 10196.029, 26360.208, "", 16164.179]);
  });

  it("toutes les pages dans l'ordre imprimé, aucune ligne sautée, totaux contrôlés", () => {
    const [balance, controle] = feuillesDePdf([page2, page1], { nombres: true, tableauSeul: true });
    expect(balance.name).toBe("Balance");
    expect(balance.rows.map((r) => r[0])).toEqual(["Numéro de compte", "101000", "163000", "411000", "532000", "541000", "89000000", "TOTAL"]);
    expect(balance.rows[1]).toEqual(["101000", "CAPITAL SOCIAL", "", 50000, "", 50000]);
    expect(controle.rows.slice(1).map((r) => r[4])).toEqual(["OK", "OK"]);
  });

  it("une page manquante est signalée par le contrôle", () => {
    const [, controle] = feuillesDePdf([page2], { nombres: true, tableauSeul: true });
    expect(controle.rows.slice(1).map((r) => r[4])).toEqual(["À vérifier", "À vérifier"]);
  });

  const REELLE = "samples/balances/BALANCE P3_merged.pdf";
  it.skipIf(!existsSync(REELLE))("vraie balance de 3 pages (fusionnée à l'envers) : 101 comptes, totaux de Sage", async () => {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const buf = readFileSync(REELLE);
    const pages = await lireTextePdf(pdfjs as never, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
    const [balance, controle] = feuillesDePdf(pages, { nombres: true, tableauSeul: true });
    expect(balance.rows).toHaveLength(103);
    expect(balance.rows[1][0]).toBe("101000");
    expect(balance.rows.at(-1)!.slice(2, 4)).toEqual([17398635.974, 17398635.974]);
    expect(controle.rows.slice(1).map((r) => r[4])).toEqual(["OK", "OK"]);
  });
});
