import { describe, expect, it } from "vitest";
import type { ApurementControl, ApurementRecord, ApurementSummary } from "@/types/apurement";
import {
  bcsPourFacture,
  bornesMois,
  compteurs,
  controlesParFacture,
  dateFacture,
  etatDeclaration,
  etatFacture,
  garde,
  groupesSocietes,
  montant,
  pourcentage,
  somme,
  table,
  trimestreDe,
  vues,
  type Refs,
} from "./apurementAutorisations";

// Données SYNTHÉTIQUES uniquement.
const r = (id: string, o: Partial<ApurementRecord> = {}): ApurementRecord => ({ id, societeId: "s1", version: 1, ...o });
const c = (factureId: string, code: string, severity: "blocage" | "avertissement", ack: ApurementControl["ack"] = null): ApurementControl => ({
  code,
  severity,
  message: code,
  factureId,
  fingerprint: `${factureId}-${code}`,
  ack,
});

const refs: Refs = {
  autorisations: [r("a2", { numero: "AUT-10", statutInterne: "active", plafondHtMillimes: "1000000" }), r("a1", { numero: "AUT-2", statutInterne: "active" }), r("a3", { numero: "AUT-9", statutInterne: "fermee" })],
  fournisseurs: [r("f1", { raisonSociale: "Société Équipement" }), r("f2", { raisonSociale: "Atlas" })],
  bcs: [
    r("b1", { numero: "BC-1", autorisationId: "a2", fournisseurId: "f1", dateBc: "2026-01-05" }),
    r("b2", { numero: "BC-2", autorisationId: "a2", fournisseurId: "f1", dateBc: "2026-03-01" }),
    r("b3", { numero: "BC-3", autorisationId: "perdue", fournisseurId: "f2" }),
  ],
};
const factures = [
  r("x1", { numeroFacture: "F-2", bcId: "b1", fournisseurId: "f1", dateFacture: "2026-02-10", datePrecision: "day", montantHtMillimes: "100000", tvaSuspendueMillimes: "19000" }),
  r("x2", { numeroFacture: "F-1", bcId: "b1", fournisseurId: "f1", dateFacture: "2026-01-10", datePrecision: "day", montantHtMillimes: "50000", tvaSuspendueMillimes: "9500" }),
  r("x3", { numeroFacture: "F-3", bcId: null, fournisseurId: "f2", datePrecision: "month", dateBrute: "02/2026", montantHtMillimes: "1000", tvaSuspendueMillimes: "190" }),
  r("x4", { numeroFacture: "F-4", bcId: "b3", fournisseurId: "f2", montantHtMillimes: "2000", tvaSuspendueMillimes: "380" }),
];
const controles = [c("x1", "PIECE_MANQUANTE", "blocage"), c("x1", "BC_MANQUANT", "blocage"), c("x2", "TVA_MANUELLE", "avertissement"), c("x4", "DOUBLON_POSSIBLE", "avertissement", { motif: "vu", acteur: "R" })];

describe("apurement, les autorisations", () => {
  it("lit l'état d'une facture dans les contrôles du serveur", () => {
    expect(etatFacture([])).toBe("prete");
    expect(etatFacture([c("x", "TVA_MANUELLE", "avertissement")])).toBe("revoir");
    expect(etatFacture([c("x", "TVA_MANUELLE", "avertissement", { motif: "ok", acteur: "R" })])).toBe("prete");
    expect(etatFacture([c("x", "DATE_INCOMPLETE", "blocage"), c("x", "TVA_MANUELLE", "avertissement")])).toBe("corriger");
  });

  it("range les gestes : blocages d'abord, dans l'ordre qui débloque le plus", () => {
    const m = controlesParFacture([...controles, c("x1", "TVA_MANUELLE", "avertissement")]);
    expect(m.get("x1")?.map((x) => x.code)).toEqual(["BC_MANQUANT", "PIECE_MANQUANTE", "TVA_MANUELLE"]);
  });

  it("pose À affecter, puis une chemise par autorisation, ses BC en intercalaires", () => {
    const v = vues(factures, refs, controles);
    const { aAffecter, chemises } = table(v, refs, { bcs: {}, autorisations: { a2: { ht: "950000", tva: "0" } } }, false);
    expect(aAffecter.map((x) => x.f.numeroFacture)).toEqual(["F-3"]);
    // Tri par n° naturel : AUT-2 avant AUT-10 ; la fermée sans facture disparaît ; le BC orphelin reste visible.
    expect(chemises.map((x) => x.autorisation.numero)).toEqual(["AUT-2", "AUT-10", "Autorisation inconnue"]);
    const aut10 = chemises[1];
    expect(aut10.intercalaires.map((i) => i.bc.numero)).toEqual(["BC-1"]);
    expect(aut10.intercalaires[0].factures.map((x) => x.f.numeroFacture)).toEqual(["F-1", "F-2"]);
    expect(aut10.bcsSansFacture.map((b) => b.numero)).toEqual(["BC-2"]);
    expect(aut10.pctHt).toBe(95);
    expect(chemises[0].intercalaires).toEqual([]);
  });

  it("en filtrant, ne garde que les chemises qui ont des factures", () => {
    const v = vues(factures, refs, controles).filter((x) => garde(x, "", "corriger", new Map()));
    const { aAffecter, chemises } = table(v, refs, null, true);
    expect(aAffecter).toEqual([]);
    expect(chemises.map((x) => x.autorisation.numero)).toEqual(["AUT-10"]);
  });

  it("cherche sans accents sur le n°, le fournisseur, le BC et l'autorisation", () => {
    const v = vues(factures, refs, controles);
    const auts = new Map(refs.autorisations.map((a) => [a.id, a]));
    expect(v.filter((x) => garde(x, "equipement", null, auts)).map((x) => x.f.id)).toEqual(["x1", "x2"]);
    expect(v.filter((x) => garde(x, "aut-10", null, auts)).map((x) => x.f.id)).toEqual(["x1", "x2"]);
    expect(v.filter((x) => garde(x, "f-3", null, auts)).map((x) => x.f.id)).toEqual(["x3"]);
  });

  it("compte le trimestre", () => {
    const k = compteurs(vues(factures, refs, controles));
    expect(k).toMatchObject({ factures: 4, corriger: 1, revoir: 1, pretes: 2, ht: "153000", tva: "29070" });
  });

  it("formate les millimes et les dates", () => {
    expect(montant("1234567")).toBe("1\u202f234,567");
    expect(montant("-5")).toBe("−0,005");
    expect(montant(null)).toBe("–");
    expect(somme(["1", undefined, "2"])).toBe("3");
    expect(dateFacture(factures[2])).toBe("mois 02/2026, jour inconnu");
    expect(dateFacture(factures[0])).toBe("10/02/2026");
    expect(trimestreDe("2026-11-30")).toEqual({ annee: 2026, trimestre: "T4" });
    expect(bornesMois("02/2028")).toEqual({ min: "2028-02-01", max: "2028-02-29" });
    expect(bornesMois("")).toEqual({});
  });

  it("mesure la part de plafond consommée", () => {
    expect(pourcentage("500", "1000")).toBe(50);
    expect(pourcentage(undefined, "1000")).toBe(0);
    expect(pourcentage("10", null)).toBeNull();
    expect(pourcentage("10", "0")).toBeNull();
  });

  it("propose les BC du fournisseur de la facture, les plus récents d'abord", () => {
    expect(bcsPourFacture(factures[0], refs.bcs).map((b) => b.numero)).toEqual(["BC-2", "BC-1"]);
  });

  it("dit où en est la déclaration", () => {
    expect(etatDeclaration(null).libelle).toBe("Pas encore préparée");
    expect(etatDeclaration("pret_a_valider").libelle).toBe("À valider par le responsable");
    expect(etatDeclaration("valide", "rejete")).toEqual({ libelle: "Dépôt rejeté", ton: "is-rouge" });
  });

  it("groupe les sociétés : à reprendre, validée, sans facture", () => {
    const s = (id: string, o: Partial<ApurementSummary>): ApurementSummary => ({ id, raisonSociale: id, factures: 1, bcs: 1, ht: "0", tva: "0", ...o });
    const g = groupesSocietes([
      s("calme", { factures: 0, declaration: null }),
      s("validee", { declaration: "valide", depot: "accepte", sansBc: 0 }),
      s("peu", { sansBc: 1, declaration: "brouillon" }),
      s("beaucoup", { sansBc: 4, declaration: null }),
      s("rejetee", { declaration: "valide", depot: "rejete" }),
    ]);
    expect(g.map((x) => x.lignes.map((l) => l.id))).toEqual([["beaucoup", "peu", "rejetee"], ["validee"], ["calme"]]);
  });
});
