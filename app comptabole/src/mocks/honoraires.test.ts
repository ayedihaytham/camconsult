import { describe, expect, it } from "vitest";
import { totauxClients } from "@/lib/honoraires/recap";
import { estLigneMock, estSocieteMock, honorairesLignesMock, honorairesRecapMock } from "./honoraires";

describe("données fictives de la page Honoraires", () => {
  const recap = honorairesRecapMock();
  const parCode = (code: string) => recap.find((r) => r.code === code)!;

  it("couvre les cas utiles : solde dû, soldé, sans règlement, trop-perçu, sans ligne", () => {
    expect(parCode("DEMO-01").solde).toBeGreaterThan(0);
    expect(parCode("DEMO-02").solde).toBe(0);
    expect(parCode("DEMO-05").solde).toBe(0);
    expect(parCode("DEMO-03").reglements).toBe(0);
    expect(parCode("DEMO-03").dernierReglement).toBeNull();
    expect(parCode("DEMO-06").solde).toBe(-150);
    expect(parCode("DEMO-08").nbLignes).toBe(0);
    expect(parCode("DEMO-02").dernierReglement).toBe("2026-11-05");
  });

  it("garde un récapitulatif cohérent avec les lignes (total − règlements = solde)", () => {
    for (const r of recap) {
      const lignes = honorairesLignesMock(r.societeId);
      expect(lignes).toHaveLength(r.nbLignes);
      expect(r.total).toBeCloseTo(r.declare + r.honoraires, 3);
      expect(r.solde).toBeCloseTo(r.total - r.reglements, 3);
      // Le solde cumulé de la dernière ligne est le solde du client.
      if (lignes.length) expect(lignes.at(-1)!.solde).toBeCloseTo(r.solde, 3);
    }
    expect(totauxClients(recap).avecSolde).toBe(4);
  });

  it("reconnaît les identifiants fictifs", () => {
    expect(estSocieteMock(recap[0].societeId)).toBe(true);
    expect(estLigneMock(honorairesLignesMock(recap[0].societeId)[0].id)).toBe(true);
    expect(estSocieteMock("8f2c1e4a-real-uuid")).toBe(false);
    expect(honorairesLignesMock("inconnu")).toEqual([]);
  });
});
