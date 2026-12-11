import { describe, expect, it } from "vitest";
import type { Noeud } from "@/types";
import { cheminDe, correspond, descendance, moisEcoules, moisSansPiece, plaqueExercice, sigle, tiroirMensuel } from "./meuble";

const n = (id: string, parentId: string | null, libelle = id, type: Noeud["type"] = "dossier"): Noeud =>
  ({ id, parentId, libelle, description: "", type, societeId: "s", creeLe: "2026-03-02", majLe: "2026-03-02" });

describe("le meuble", () => {
  it("n'attend des pièces chaque mois que dans les tiroirs mensuels", () => {
    expect(tiroirMensuel("achat")).toBe(true);
    expect(tiroirMensuel("CNSS")).toBe(true);
    expect(tiroirMensuel("juridique")).toBe(false);
    expect(tiroirMensuel("Divers")).toBe(false);
  });
  it("ne compte les trous que pour l'année en cours, mois écoulés seulement", () => {
    const juin = new Date(2026, 5, 15);
    expect(moisEcoules(2026, juin)).toBe(5);
    expect(moisEcoules(2025, juin)).toBe(0);
    expect(moisSansPiece("achat", [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0], 5)).toEqual([1, 3, 4]);
    expect(moisSansPiece("juridique", [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 5)).toEqual([]);
  });
  it("lit la plaque et le sigle", () => {
    expect(plaqueExercice("Comptabilité générale 2026")).toBe("Comptabilité générale");
    expect(sigle("banque")).toBe("BQ");
    expect(sigle("Paie")).toBe("SOC");
    expect(sigle("Contrats")).toBe("CON");
  });
  it("cherche sans accents et suit le chemin", () => {
    expect(correspond(n("f", null, "Relevé de février"), "fevrier")).toBe(true);
    expect(correspond(n("f", null, "Relevé"), " ")).toBe(false);
    const noeuds = [n("r", null), n("e", "r"), n("t", "e"), n("f", "t", "x", "fichier")];
    expect(cheminDe("f", new Map(noeuds.map((x) => [x.id, x]))).map((x) => x.id)).toEqual(["r", "e", "t", "f"]);
    expect(descendance("e", noeuds).sort()).toEqual(["e", "f", "t"]);
  });
});
