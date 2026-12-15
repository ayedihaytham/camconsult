import { describe, expect, it } from "vitest";
import { resteACompleter } from "./useCompteursMenu";

describe("collectes à compléter par un compte de société", () => {
  it("compte les tableaux renvoyés et ceux demandés pas encore transmis", () => {
    expect(resteACompleter({ statut: "a_corriger" })).toBe(true);
    expect(resteACompleter({ statut: "brouillon", tableauxDemandes: 3, tableauxTransmis: 1, tableauxValides: 1 })).toBe(true);
  });

  it("ignore les collectes closes ou entièrement transmises", () => {
    expect(resteACompleter({ statut: "valide", tableauxDemandes: 3 })).toBe(false);
    expect(resteACompleter({ statut: "archive", tableauxDemandes: 3 })).toBe(false);
    expect(resteACompleter({ statut: "transmis", tableauxDemandes: 2, tableauxTransmis: 2 })).toBe(false);
    expect(resteACompleter({ statut: "brouillon" })).toBe(false);
  });
});
