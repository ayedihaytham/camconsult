import { describe, expect, it } from "vitest";
import { suggestAffectatFromCompte } from "./pcgClassement";

describe("suggestion du code AFFECTAT : grille du modèle d'états financiers du cabinet", () => {
  it.each([
    ["281100", "AC02"], // amortissements des immobilisations incorporelles
    ["261000", "AC05"], // immobilisations financières
    ["164000", "P01"], // emprunts
    ["532000", "AC15"], // banques (liquidités)
    ["500000", "P06"], // concours bancaires
    ["607000", "CH01"],
    ["651000", "CH06"], // charges financières nettes
    ["756000", "CH07"], // produits des placements
    ["686000", "CH44"], // dotations aux provisions
    ["781000", "CH44"], // reprises, nettées avec les dotations
    ["391000", "AC09"],
    ["491000", "AC11"],
  ])("%s -> %s", (compte, code) => {
    expect(suggestAffectatFromCompte(compte)).toBe(code);
  });
});
