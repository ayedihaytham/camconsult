import { describe, expect, it } from "vitest";
import type { CompteBancaire, FactureFournisseur, MouvementBancaire, ReglementFournisseur } from "@/types";
import { fournisseurCherche, grandLivre, paiementsARapprocher, regleAvantFacture } from "./fournisseursCompte";

// Données SYNTHÉTIQUES uniquement.
const facture = (id: string, montant: number, date: string | null, patch: Partial<FactureFournisseur> = {}): FactureFournisseur => ({
  id, fournisseur: "Huilerie Atlas", fournisseurCle: "atlas", numFacture: `FA-${id}`, date, devise: "TND", cours: 0, quantite: 10, designation: "Huile", prixUnitaire: montant / 10, montant, montantTnd: montant,
  venteNumFacture: "", douaneNumDeclaration: "", suivi: { numProforma: "", dateProforma: null, montantProforma: 0, qteProforma: 0, etatProforma: "", numTitre: "", etatChargement: "", vuPasse: "" }, ...patch,
});
const reglement = (id: string, date: string | null, affectations: [string, number][], patch: Partial<ReglementFournisseur> = {}): ReglementFournisseur => {
  const brut = affectations.reduce((s, [, m]) => s + m, 0);
  return { id, fournisseurCle: "atlas", date, mode: "virement", reference: "", banque: "BIAT", devise: "TND", cours: 0, rsTaux: 1, rsNumero: "", rsMontant: brut / 100, note: "", mouvementBancaireId: null, brut, vire: brut - brut / 100, affectations: affectations.map(([mouvementId, montant]) => ({ mouvementId, montant })), ...patch };
};

const factures = [facture("1", 1000, "2026-03-01"), facture("2", 500, "2026-03-10"), facture("3", 200, "2026-03-05", { devise: "USD" }), facture("9", 70, "2026-01-01", { fournisseurCle: "autre" })];
const reglements = [reglement("r1", "2026-03-10", [["1", 1000]]), reglement("r2", "2026-02-20", [["2", 100]])];

describe("le compte d'un fournisseur", () => {
  it("le grand-livre suit les dates, une facture avant un règlement du même jour, et le solde court par devise", () => {
    const livre = grandLivre("atlas", factures, reglements);
    expect(livre.map((l) => l.cle)).toEqual(["r-r2", "f-1", "f-3", "f-2", "r-r1"]);
    expect(livre.map((l) => [l.devise, l.solde])).toEqual([["TND", -100], ["TND", 900], ["USD", 200], ["TND", 1400], ["TND", 400]]);
  });

  it("repère un règlement daté avant sa facture", () => {
    expect(regleAvantFacture(reglements[1], factures)).toBe(true);
    expect(regleAvantFacture(reglements[0], factures)).toBe(false);
  });

  it("cherche par nom ou par n° de facture", () => {
    expect(fournisseurCherche("Huilerie Atlas", factures, "huilerie")).toBe(true);
    expect(fournisseurCherche("Huilerie Atlas", factures, "FA-3")).toBe(true);
    expect(fournisseurCherche("Huilerie Atlas", factures, "zzz")).toBe(false);
  });

  it("range les paiements en banque sans règlement sous le fournisseur cité, les autres à part", () => {
    const compte: CompteBancaire = { id: "c", banque: "BIAT", devise: "TND", numero: "", soldeDepart: 0, dateDepart: null, soldeReel: null, dateReel: null };
    const m = (id: string, libelle: string, patch: Partial<MouvementBancaire> = {}): MouvementBancaire => ({
      id, compteId: "c", dateOp: "2026-03-12", dateValeur: null, libelle, details: "", reference: "", numPiece: "P1", debit: 990, credit: 0, type: "paiement_fournisseur", aRevoir: false, note: "", affecteClient: 0, reglementsClient: [], cours: null, reglementId: null, fournisseurCle: null, ...patch,
    });
    const r = paiementsARapprocher({ comptes: [compte], mouvements: [m("a", "VIR HUILERIE ATLAS FA-1"), m("b", "VIR INCONNU"), m("c", "VIR ATLAS", { reglementId: "r1" }), m("d", "FRAIS", { type: "frais" })] }, [{ cle: "atlas", nom: "Huilerie Atlas" }]);
    expect(r.parFournisseur.get("atlas")?.map((p) => p.mouvement.id)).toEqual(["a"]);
    expect(r.parFournisseur.get("atlas")?.[0].prefill).toMatchObject({ mouvementId: "a", montant: 990, banque: "BIAT", devise: "TND", reference: "P1" });
    expect(r.sansFournisseur.map((p) => p.mouvement.id)).toEqual(["b"]);
  });
});
