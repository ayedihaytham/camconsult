import { describe, expect, it } from "vitest";
import { apercuColle, bornesAnnees, casesDeLAnnee, changements, devisesDuTableau, erreurCodeDevise, evolution, lireCours, moisAttendus, texteCours } from "./coursChangeGrille";

// Données SYNTHÉTIQUES uniquement.
const cours = [
  { devise: "EUR", annee: 2026, mois: 1, cours: 3.3912 },
  { devise: "EUR", annee: 2026, mois: 2, cours: 3.4018 },
  { devise: "EUR", annee: 2025, mois: 1, cours: 3.3 },
  { devise: "USD", annee: 2026, mois: 1, cours: 3.125 },
];

describe("la grille des cours", () => {
  it("écrit un cours à la française et lit une case vide, un cours ou une faute", () => {
    expect(texteCours(3.3167)).toBe("3,3167");
    expect(texteCours(3.4)).toBe("3,4000");
    expect(texteCours(undefined)).toBe("");
    expect(lireCours("")).toBeNull();
    expect(lireCours(" 3,3167 ")).toBe(3.3167);
    expect(lireCours("3,3a")).toBe("invalide");
    expect(lireCours("-1")).toBe("invalide");
  });

  it("n'envoie que les cases changées ; une case vidée efface le cours, une faute bloque", () => {
    const saisie = { ...casesDeLAnnee(cours, 2026), "EUR:1": "3,3912", "EUR:2": "", "EUR:3": "3,4", "USD:1": "x" };
    const c = changements(saisie, cours, 2026, ["EUR", "USD"]);
    expect(c.liste).toEqual([
      { devise: "EUR", mois: 2, cours: null },
      { devise: "EUR", mois: 3, cours: 3.4 },
    ]);
    expect(c.invalides).toBe(1);
    expect([...c.modifiees].sort()).toEqual(["EUR:2", "EUR:3", "USD:1"]);
  });

  it("l'évolution compare la moyenne de l'année à la précédente", () => {
    expect(evolution(cours, "EUR", 2026)).toBe(2.9);
    expect(evolution(cours, "USD", 2026)).toBeNull();
  });

  it("les mois attendus et les années proposées dépendent du jour", () => {
    const jour = new Date(2026, 11, 14);
    expect(moisAttendus(2025, jour)).toBe(12);
    expect(moisAttendus(2026, jour)).toBe(11);
    expect(moisAttendus(2027, jour)).toBe(0);
    expect(bornesAnnees(cours, jour)).toEqual({ min: 2025, max: 2027 });
  });

  it("le tableau en dollars n'a pas de ligne pour le dollar", () => {
    const devises = [
      { code: "EUR", libelle: "Euro", unite: 1, ordre: 1 },
      { code: "USD", libelle: "Dollar", unite: 1, ordre: 2 },
    ];
    expect(devisesDuTableau(devises, "TND").map((d) => d.code)).toEqual(["EUR", "USD"]);
    expect(devisesDuTableau(devises, "USD").map((d) => d.code)).toEqual(["EUR"]);
  });

  it("contrôle le code d'une nouvelle devise et regroupe un tableau collé par mois", () => {
    expect(erreurCodeDevise("", ["EUR"])).toBe("");
    expect(erreurCodeDevise("eu", ["EUR"])).toMatch(/3 lettres/);
    expect(erreurCodeDevise("tnd", ["EUR"])).toMatch(/référence/);
    expect(erreurCodeDevise("eur", ["EUR"])).toBe("EUR est déjà suivie.");
    const g = apercuColle([
      { devise: "EUR", annee: 2026, mois: 12, cours: 3.4571 },
      { devise: "USD", annee: 2026, mois: 11, cours: 3.06 },
      { devise: "GBP", annee: 2026, mois: 12, cours: 4.008 },
    ]);
    expect(g.map((x) => [x.mois, x.cours.length])).toEqual([
      [11, 1],
      [12, 2],
    ]);
  });
});
