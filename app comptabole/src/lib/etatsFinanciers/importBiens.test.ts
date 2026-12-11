import { describe, expect, it } from "vitest";
import { messageIgnoreesDate, parseRows } from "./importBiens";

// Données SYNTHÉTIQUES uniquement.
const ENTETE = ["Catégorie", "Libellé", "Date d'acquisition", "Coût", "Taux"];

describe("parseRows : lignes ignorées pour date d'acquisition invalide", () => {
  const ligne = (cat: string, date: unknown) => [cat, "Bien", date, 1000.5, 10];

  it("ligne valide : parsée comme avant (date AAAA-MM-JJ), aucune ligne ignorée", () => {
    const r = parseRows([ENTETE, ligne("Matériel", "31/08/2026")]);
    expect(r.ignoreesDate).toBe(0);
    expect(r.biens).toEqual([{ categorieNom: "Matériel", masse: "corporelle", libelle: "Bien", dateAcquisition: "2026-08-31", coutAcquisition: 1000.5, taux: 10 }]);
  });
  it("une date impossible ou illisible avec catégorie : comptée une fois, non importée", () => {
    const r = parseRows([ENTETE, ligne("Matériel", "31/02/2026")]);
    expect(r.biens).toHaveLength(0);
    expect(r.ignoreesDate).toBe(1);
  });
  it("plusieurs dates invalides : toutes comptées, chacune une fois (texte, absente, mois 13, année non bissextile)", () => {
    const r = parseRows([ENTETE, ligne("A", "n'importe quoi"), ligne("B", ""), ligne("C", "01/13/2026"), ligne("D", "29/02/2027")]);
    expect(r.ignoreesDate).toBe(4);
    expect(r.biens).toHaveLength(0);
  });
  it("mélange : les valides restent, les invalides sont comptées", () => {
    const r = parseRows([ENTETE, ligne("A", "29/02/2028"), ligne("B", "30/02/2028"), ligne("C", new Date(2026, 0, 1)), ligne("D", "x")]);
    expect(r.biens.map((b) => b.dateAcquisition)).toEqual(["2028-02-29", "2026-01-01"]);
    expect(r.ignoreesDate).toBe(2);
  });
  it("lignes vides, sans catégorie, et en-tête : jamais comptées", () => {
    const r = parseRows([ENTETE, [], ["", "", "", "", ""], ["", "Total", "", 5000, ""], ligne("  ", "31/02/2026"), ligne("A", "01/01/2026")]);
    expect(r.ignoreesDate).toBe(0);
    expect(r.biens).toHaveLength(1);
  });
  it("sans en-tête reconnu : rien d'importé, rien de compté", () => {
    expect(parseRows([["a", "b"], ["x", "31/02/2026"]])).toEqual({ biens: [], ignoreesDate: 0 });
  });
  it("le message utilise le nombre réel", () => {
    expect(messageIgnoreesDate(3)).toBe("3 ligne(s) ignorée(s) : date d’acquisition invalide.");
  });
});
