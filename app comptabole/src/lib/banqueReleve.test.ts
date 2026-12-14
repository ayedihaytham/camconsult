import { describe, expect, it } from "vitest";
import type { CompteBancaire, MouvementBancaire, ReleveMensuel } from "@/types";
import { synthesePeriodes } from "./banqueMois";
import { aRapprocher, bandeAnnee, compteursReleve, dernierMoisDansEtat, etatMois, ligneVisible, lignesDuMois } from "./banqueReleve";

// Données SYNTHÉTIQUES uniquement.
const compte: CompteBancaire = { id: "c", banque: "BTL", devise: "TND", numero: "", soldeDepart: 1000, dateDepart: "2026-01-01", soldeReel: null, dateReel: null };
const mvt = (id: string, dateOp: string, debit: number, credit: number, x: Partial<MouvementBancaire> = {}): MouvementBancaire => ({
  id, compteId: "c", dateOp, dateValeur: null, libelle: "Ligne", details: "", reference: "", numPiece: "", debit, credit, type: "autre", aRevoir: false, note: "", affecteClient: 0, reglementsClient: [], cours: null, reglementId: null, fournisseurCle: null, ...x,
});
const releve = (mois: string, soldeReel: number | null): ReleveMensuel => ({ compteId: "c", mois, soldeReel, note: "" });

const mouvements = [
  mvt("1", "2026-01-05", 100, 0, { type: "paiement_fournisseur", libelle: "VIR ATLAS" }),
  mvt("2", "2026-01-20", 0, 500),
  mvt("3", "2026-02-03", 12.5, 0, { type: "frais", libelle: "Commission" }),
  mvt("4", "2026-03-03", 40, 0, { type: "paiement_fournisseur", reglementId: "r1", aRevoir: true }),
];
const periodes = synthesePeriodes(compte, mouvements, [releve("2026-01", 1400), releve("2026-02", 1380)], []);

describe("le relevé d'un compte", () => {
  it("chaque mois tombe juste, a un écart ou attend son solde réel", () => {
    expect(periodes.map(etatMois)).toEqual(["ok", "ecart", "saisir"]);
  });

  it("le solde court dans le mois depuis l'ouverture du mois", () => {
    expect(lignesDuMois(periodes[1], "c", mouvements).map((l) => l.solde)).toEqual([1387.5]);
    expect(lignesDuMois(periodes[2], "c", mouvements).map((l) => l.solde)).toEqual([1340]);
  });

  it("la bande de l'année met chaque mois à sa place, vide quand le compte n'a rien", () => {
    expect(bandeAnnee(periodes, "2026").slice(0, 4)).toEqual(["ok", "ecart", "saisir", null]);
  });

  it("filtres de l'en-tête et recherche", () => {
    expect(mouvements.filter((m) => ligneVisible(m, "rapprocher", "")).map((m) => m.id)).toEqual(["1"]);
    expect(mouvements.filter((m) => ligneVisible(m, "revoir", "")).map((m) => m.id)).toEqual(["4"]);
    expect(mouvements.filter((m) => ligneVisible(m, "frais", "")).map((m) => m.id)).toEqual(["3"]);
    expect(mouvements.filter((m) => ligneVisible(m, null, "atlas")).map((m) => m.id)).toEqual(["1"]);
    expect(aRapprocher(mouvements[3])).toBe(false);
  });

  it("les totaux de l'en-tête et le mois à ouvrir depuis l'un d'eux", () => {
    expect(compteursReleve([compte], mouvements, { c: periodes })).toEqual({ rapprocher: 1, ecarts: 1, saisir: 1, revoir: 1, frais: 1 });
    expect(dernierMoisDansEtat([compte], { c: periodes }, "ecart")).toEqual({ compteId: "c", mois: "2026-02" });
    expect(dernierMoisDansEtat([compte], { c: [] }, "ecart")).toBeNull();
  });
});
