import { describe, expect, it } from "vitest";
import type { BalanceLigne, GrilleAffectatCode } from "@/types";
import type { ControleExercice } from "./controle";
import { controlesExercice, etapesCloture, etatAnnexes, exercicePret, indexCodes, lignesDuPoste, lireMontant, posteDeLigne } from "./cloture";

// Données SYNTHÉTIQUES uniquement.
const ligne = (compte: string, debit: number, credit: number, affectat = ""): BalanceLigne => ({
  id: compte,
  ordre: 0,
  compte,
  libelle: compte,
  debit,
  credit,
  affectat,
  solde: debit - credit,
});
const code = (c: string, poste: string): GrilleAffectatCode => ({ code: c, libelle: "", poste, majLe: "2026-01-01" });
const recoupe = (ecart: number): ControleExercice => ({
  exercice: "2026",
  lignes: [{ libelle: "Total", sourceLabel1: "ACTIF DU BILAN", valeur1: 100 + ecart, sourceLabel2: "PASSIF DU BILAN", valeur2: 100 }],
});

describe("lireMontant", () => {
  it("lit la virgule et les espaces de milliers ; vide vaut zéro ; illisible vaut null", () => {
    expect(lireMontant("1 234,5")).toBe(1234.5);
    expect(lireMontant("")).toBe(0);
    expect(lireMontant("abc")).toBeNull();
  });
});

describe("poste d'une ligne", () => {
  const codes = indexCodes([code("AC10", "actif.clients"), code("AC99", "")]);
  it("vient du code AFFECTAT ; vide sans code ou pour un code sans poste", () => {
    expect(posteDeLigne(ligne("411", 1, 0, "AC10"), codes)).toBe("actif.clients");
    expect(posteDeLigne(ligne("471", 1, 0, "AC99"), codes)).toBe("");
    expect(posteDeLigne(ligne("472", 1, 0), codes)).toBe("");
  });
  it("lignesDuPoste ne garde que les comptes du poste", () => {
    const ls = [ligne("411", 1, 0, "AC10"), ligne("471", 1, 0, "AC99")];
    expect(lignesDuPoste(ls, codes, ["actif.clients"]).map((l) => l.compte)).toEqual(["411"]);
  });
});

describe("contrôles de l'exercice", () => {
  it("balance équilibrée et comptes affectés : tout est juste", () => {
    const cs = controlesExercice([ligne("411", 50, 0), ligne("401", 0, 50)], 0, recoupe(0));
    expect(cs.map((c) => [c.cle, c.ok])).toEqual([
      ["equilibre", true],
      ["postes", true],
      ["bilan", true],
    ]);
  });
  it("un déséquilibre, des comptes sans poste et un écart actif/passif sont signalés avec leur écart", () => {
    const cs = controlesExercice([ligne("411", 60, 0), ligne("401", 0, 50)], 2, recoupe(7));
    const k = Object.fromEntries(cs.map((c) => [c.cle, c]));
    expect(k.equilibre.ok).toBe(false);
    expect(k.equilibre.ecart).toBe(10);
    expect(k.postes).toMatchObject({ ok: false, ecart: 2, aller: "affecter" });
    expect(k.bilan).toMatchObject({ ok: false, ecart: 7 });
  });
  it("impôt : écart signalé quand le TDRF est rempli ; sans TDRF, rien à ajouter et pas d'alerte", () => {
    const impot = (tdrfSaisi: boolean) =>
      controlesExercice([ligne("411", 50, 0), ligne("401", 0, 50)], 0, {
        exercice: "2026",
        lignes: [{ libelle: "Impôt sur les sociétés", sourceLabel1: "Bilan", valeur1: 100, sourceLabel2: "TDRF", valeur2: 144 }],
      }, { tdrfSaisi }).find((c) => c.cle === "impot");
    expect(impot(true)).toMatchObject({ ok: false, ecart: -44, aller: "tdrf" });
    expect(impot(false)).toMatchObject({ ok: true, ecart: 0 });
  });
});

describe("annexes et étapes", () => {
  const annexes = (tdrf: boolean, financement: boolean) =>
    etatAnnexes({
      exercice: "2026",
      biens: 0,
      cessionsExercice: 0,
      tdrfLignes: [],
      tdrfParametres: tdrf ? ({ exercice: "2026" } as never) : undefined,
      financement: financement ? ({ exercice: "2026" } as never) : undefined,
    });
  it("TDRF et flux restent « à faire » tant qu'ils ne sont pas saisis", () => {
    expect(annexes(false, false).filter((a) => a.aFaire).map((a) => a.cle)).toEqual(["tdrf", "flux"]);
    expect(annexes(true, true).filter((a) => a.aFaire)).toEqual([]);
  });
  it("sans balance, aucune étape n'est faite ; la liasse ne l'est jamais", () => {
    const e = etapesCloture({ lignes: 0, majLe: null, sansPoste: 0, annexesAFaire: [], controles: [] });
    expect(e.some((x) => x.fait)).toBe(false);
    expect(exercicePret(e)).toBe(false);
  });
  it("l'exercice est prêt quand balance, affectation, annexes et contrôles sont faits", () => {
    const controles = controlesExercice([ligne("411", 50, 0), ligne("401", 0, 50)], 0, recoupe(0));
    const pret = etapesCloture({ lignes: 2, majLe: null, sansPoste: 0, annexesAFaire: [], controles });
    expect(exercicePret(pret)).toBe(true);
    expect(pret.find((x) => x.cle === "liasse")!.fait).toBe(false);
    const manque = etapesCloture({ lignes: 2, majLe: null, sansPoste: 0, annexesAFaire: annexes(false, true).filter((a) => a.aFaire), controles });
    expect(exercicePret(manque)).toBe(false);
    expect(manque.find((x) => x.cle === "annexes")!.dit).toContain("TDRF");
  });
});
