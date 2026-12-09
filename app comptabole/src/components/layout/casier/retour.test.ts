import { describe, expect, it } from "vitest";
import { cibleRetour, estPageSecondaire } from "./retour";

describe("retour du porte-étiquette", () => {
  it("n'apparaît que sur la deuxième interface d'une section", () => {
    expect(estPageSecondaire("/stock", "")).toBe(false);
    expect(estPageSecondaire("/stock/abc", "")).toBe(true);
    expect(estPageSecondaire("/collectes/12", "")).toBe(true);
    expect(estPageSecondaire("/collectes", "?societe=s1")).toBe(true);
    expect(estPageSecondaire("/collectes", "?mois=2026-12")).toBe(false);
    expect(estPageSecondaire("/", "")).toBe(false);
  });

  it("revient à la page précédente de la même section, sinon à la liste", () => {
    expect(cibleRetour("/stock", "", "/taches")).toBeNull();
    expect(cibleRetour("/collectes/12", "", "/collectes?societe=s1")).toBe("/collectes?societe=s1");
    expect(cibleRetour("/collectes/12", "", "/taches")).toBe("/collectes");
    expect(cibleRetour("/stock/a", "", null)).toBe("/stock");
  });
});
