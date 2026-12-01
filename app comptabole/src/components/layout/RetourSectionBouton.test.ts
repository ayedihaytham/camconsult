import { describe, expect, it } from "vitest";
import { estPageSecondaire } from "./RetourSectionBouton";

describe("bouton de retour de la barre du haut", () => {
  it("n'apparaît que sur la deuxième interface d'une section", () => {
    expect(estPageSecondaire("/stock", "")).toBe(false);
    expect(estPageSecondaire("/stock/abc", "")).toBe(true);
    expect(estPageSecondaire("/collectes/12", "")).toBe(true);
    expect(estPageSecondaire("/collectes", "?societe=s1")).toBe(true);
    expect(estPageSecondaire("/collectes", "?mois=2026-12")).toBe(false);
    expect(estPageSecondaire("/", "")).toBe(false);
  });
});
