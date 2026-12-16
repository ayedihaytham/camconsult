import { describe, expect, it } from "vitest";
import { primesDuSalarie, type PrimeCatalogue } from "./donnees";

const p = (id: string, type: PrimeCatalogue["type"], patch: Partial<PrimeCatalogue> = {}): PrimeCatalogue => ({
  id,
  code: id.toUpperCase(),
  libelle: id,
  type,
  calcul: "mensuel",
  cnss: true,
  irpp: true,
  ordre: 0,
  actif: true,
  ...patch,
});

describe("primes d'un salarié : son groupe puis ses indemnités, parmi les primes choisies par la société", () => {
  const catalogue = [p("transport", "groupe"), p("presence", "groupe", { calcul: "jour" }), p("lait", "groupe"), p("responsabilite", "individuelle"), p("commissions", "individuelle")];
  const dossier = {
    catalogue,
    primesChoisies: ["transport", "presence", "responsabilite"],
    groupes: [{ id: "g1", nom: "Mensuels", ordre: 1, montants: { transport: 59_200, presence: 2_080, lait: 10_000 } }],
  };

  it("reprend les montants du groupe et les indemnités propres, sans les primes non choisies", () => {
    const r = primesDuSalarie({ groupeId: "g1", primes: [{ primeId: "responsabilite", montant: 120_000 }, { primeId: "commissions", montant: 50_000 }] }, dossier);
    expect(r.map((x) => [x.code, x.montant, x.calcul])).toEqual([
      ["TRANSPORT", 59_200, "mensuel"],
      ["PRESENCE", 2_080, "jour"],
      ["RESPONSABILITE", 120_000, "mensuel"],
    ]);
  });

  it("sans groupe : seulement ses indemnités ; sans catalogue : rien", () => {
    expect(primesDuSalarie({ groupeId: null, primes: [{ primeId: "responsabilite", montant: 120_000 }] }, dossier).map((x) => x.code)).toEqual(["RESPONSABILITE"]);
    expect(primesDuSalarie({ groupeId: "g1" }, {})).toEqual([]);
  });
});
