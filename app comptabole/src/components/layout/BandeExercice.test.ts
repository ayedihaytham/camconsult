import { describe, expect, it } from "vitest";
import { estModuleCollectes } from "./BandeExercice";

describe("bande Exercice", () => {
  it("ne s'affiche que dans le module Collectes de pièces", () => {
    for (const chemin of ["/collectes", "/collectes/c1", "/dossiers/s1/collectes/c1"]) expect(estModuleCollectes(chemin)).toBe(true);
    for (const chemin of ["/", "/tableau-de-bord", "/taches", "/dossiers", "/dossiers/s1", "/dossiers/s1/collectes", "/messagerie", "/collectes-x"]) expect(estModuleCollectes(chemin)).toBe(false);
  });
});
