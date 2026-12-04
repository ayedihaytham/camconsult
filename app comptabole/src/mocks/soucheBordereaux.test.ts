import { describe, expect, it } from "vitest";
import { bordereauxMock, soucheMock } from "./soucheBordereaux";

describe("données fictives souche et bordereaux", () => {
  it("souche : 18 chèques, n° uniques par banque, date de débit seulement si débité", () => {
    const l = soucheMock("s1");
    expect(l).toHaveLength(18);
    expect(new Set(l.map((c) => `${c.banque}|${c.numCheque}`)).size).toBe(18);
    expect(l.every((c) => (c.debite ? c.dateDebit !== null : c.dateDebit === null))).toBe(true);
    expect(l.every((c) => c.id.startsWith("demo-") && c.montant > 0)).toBe(true);
  });

  it("bordereaux : les trois types et les deux volets, des lignes à montant positif", () => {
    const b = bordereauxMock();
    expect(new Set(b.map((x) => x.type))).toEqual(new Set(["virement", "remise_traite", "remise_cheque"]));
    expect(new Set(b.map((x) => x.volet))).toEqual(new Set(["client", "fournisseur"]));
    expect(b.every((x) => x.lignes.length > 0 && x.lignes.every((l) => l.montant > 0))).toBe(true);
    expect(b.filter((x) => x.type === "virement").every((x) => x.lignes.every((l) => l.cheque === ""))).toBe(true);
  });
});
