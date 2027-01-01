import { describe, expect, it } from "vitest";
import { etatCarte } from "./accueil";
import type { SyntheseSociete } from "./donnees";

const s = (p: Partial<SyntheseSociete> = {}): SyntheseSociete => ({
  salaries: 4, dernierCloture: null, actifs: 4, saisis: 0, cloture: false, declaree: false, echeance: 28, ...p,
});

describe("carte d'une société sur l'accueil de la paie", () => {
  it("sans salarié", () => {
    expect(etatCarte(s({ salaries: 0, actifs: 0 }), "2027-01")).toMatchObject({ pastille: "Aucun salarié", bouton: "Ajouter un salarié" });
    expect(etatCarte(undefined, "2027-01").ton).toBe("gris");
  });
  it("variables incomplètes puis complètes", () => {
    expect(etatCarte(s({ saisis: 1, dernierCloture: "2026-12" }), "2027-01")).toMatchObject({ detail: "1 sur 4 saisis · décembre 2026 clôturé", vue: "variables" });
    expect(etatCarte(s({ saisis: 4 }), "2027-01")).toMatchObject({ pastille: "À contrôler", vue: "controle" });
  });
  it("mois clôturé : échéance de la déclaration le mois suivant, puis déposée", () => {
    expect(etatCarte(s({ cloture: true }), "2026-12")).toMatchObject({ pastille: "Décembre clôturé", detail: "Déclaration avant le 28/01" });
    expect(etatCarte(s({ cloture: true, declaree: true }), "2026-12").detail).toBe("Déclaration du mois déposée");
  });
  it("aucun salarié présent ce mois", () => {
    expect(etatCarte(s({ actifs: 0 }), "2027-01").pastille).toBe("Aucun salarié ce mois");
  });
});
