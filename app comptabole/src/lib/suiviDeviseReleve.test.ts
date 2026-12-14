import { describe, expect, it } from "vitest";
import {
  aFaireDevise,
  ajouterAffectations,
  calcul,
  ecartFacture,
  etatSocieteDevise,
  etatSolde,
  exercicesDe,
  facturesARegler,
  montantDevise,
  nonReparti,
  proposerRepartition,
  releve,
  resteSignale,
} from "./suiviDeviseReleve";
import type { SuiviDeviseFacture, SuiviDeviseFull, SuiviDeviseLot, SuiviDeviseMouvement } from "@/types";

const facture = (id: string, p: Partial<SuiviDeviseFacture> = {}): SuiviDeviseFacture => ({
  id, suiviId: "s", lotId: null, ordre: 0, nFacture: id, nSecondaire: "", dateFacture: null, modePaiement: "BANK TRANSFER", designationProduit: "",
  fournisseur: "", qteTonnes: 0, pu: 0, montantTotal: 0, avoirMontant: null, avoirDate: null, mouvementStockId: null, achatNumFacture: "",
  achatDate: null, achatDevise: "", achatMontant: null, regle: 0, reste: 0, ...p,
});
const lot = (id: string, p: Partial<SuiviDeviseLot> = {}): SuiviDeviseLot => ({
  id, suiviId: "s", ordre: 0, libelle: id, quantiteTonnes: 0, prixRendu: 0, rabais: 0, incoterm: "", type: "aucun", valeurReference: 0, ecart: 0, ...p,
});
const mouvement = (id: string, p: Partial<SuiviDeviseMouvement> = {}): SuiviDeviseMouvement => ({
  id, suiviId: "s", lotId: null, ordre: 0, type: "reglement", libelle: "", date: null, montant: 0, mouvementBancaireId: null, banqueDate: null, banqueLibelle: "", affectations: [], ...p,
});

/** Une fiche cohérente comme le serveur la rend : solde = ventes par virement − (report + écarts + charges + avoirs + règlements). */
function fiche(): SuiviDeviseFull {
  const factures = [
    facture("94/2026", { ordre: 1, dateFacture: "2026-02-10", designationProduit: "Huile d'olive", qteTonnes: 20, pu: 4000, montantTotal: 80000, regle: 50000, reste: 30000 }),
    facture("95/2026", { ordre: 2, dateFacture: "2026-03-01", montantTotal: 20000, reste: 20000 }),
    facture("LC-1", { ordre: 3, lotId: "L1", dateFacture: "2026-04-02", qteTonnes: 100, pu: 4100, montantTotal: 410000, reste: 410000 }),
    facture("LC-2", { ordre: 4, lotId: "L1", dateFacture: "2026-04-20", qteTonnes: 50, pu: 4050, montantTotal: 202500, reste: 202500 }),
  ];
  const lots = [lot("L1", { libelle: "LC 4000 t", type: "charges_trans_av", valeurReference: 4000, ecart: 12500 })];
  const mouvements = [
    mouvement("r1", { ordre: 1, date: "2026-02-28", montant: 50000, libelle: "Virement fact 94/2026", affectations: [{ factureId: "94/2026", montant: 50000 }] }),
    mouvement("c1", { ordre: 2, type: "charge_transport", date: "2026-03-01", montant: 1500 }),
    mouvement("r2", { ordre: 3, date: null, montant: 5000, libelle: "Acompte" }),
  ];
  return {
    id: "s", societeId: "x", client: "RUSPINA", exercice: "2026", devise: "EUR", note: "Avoir 31/12/2025", soldeOuverture: 2000, creeLe: "", majLe: "",
    lots, factures, mouvements,
    totalVentes: 100000, totalVentesLots: 612500, totalCharges: 1500, totalAvoir: 0, totalReglements: 55000, totalEcartsLots: 12500,
    solde: 100000 - (2000 + 12500 + 1500 + 0 + 55000),
  };
}

describe("le relevé d'une fiche", () => {
  it("le report d'abord, puis par date (une pièce sans date en dernier) ; à date égale, la facture avant le mouvement", () => {
    const l = releve(fiche());
    expect(l.map((x) => x.id)).toEqual(["ouverture", "94/2026", "r1", "95/2026", "c1", "L1", "r2"]);
    expect(l[0]).toMatchObject({ piece: "Report", libelle: "Avoir 31/12/2025", doit: 0, avoir: 2000 });
  });

  it("les factures par lettre de crédit ne sont pas des lignes : leur lot porte l'écart, daté de sa dernière facture", () => {
    const l = releve(fiche());
    expect(l.some((x) => x.id === "LC-1" || x.id === "LC-2")).toBe(false);
    expect(l.find((x) => x.id === "L1")).toMatchObject({ sorte: "lot", date: "2026-04-20", avoir: 12500, libelle: "Écart sur 2 factures par lettre de crédit" });
  });

  it("le solde courant de la dernière ligne est celui de la fiche", () => {
    const f = fiche();
    const l = releve(f);
    expect(l.at(-1)!.solde).toBe(f.solde);
    expect(l.find((x) => x.id === "94/2026")).toMatchObject({ doit: 80000, avoir: 0, solde: 78000, libelle: "Huile d'olive, 20 t" });
  });

  it("un montant négatif qui diminue la dette passe au doit ; sans report ni note, pas de ligne d'ouverture", () => {
    const f = { ...fiche(), soldeOuverture: -300, note: "" };
    expect(releve(f)[0]).toMatchObject({ sorte: "ouverture", doit: 300, avoir: 0, libelle: "Report de l'exercice précédent" });
    expect(releve({ ...f, soldeOuverture: 0 })[0].sorte).toBe("facture");
  });

  it("le calcul reprend les termes du serveur, chacun signé", () => {
    const c = calcul(fiche());
    expect(c[0]).toEqual({ libelle: "Ventes par virement", montant: 100000, moins: false });
    expect(c.filter((x) => x.moins).reduce((t, x) => t + x.montant, 0)).toBe(100000 - fiche().solde);
  });

  it("état du solde et montants : deux décimales, trois pour le dinar", () => {
    expect([etatSolde(10), etatSolde(0.0001), etatSolde(-5)]).toEqual(["du", "solde", "credit"]);
    expect(montantDevise(1234.5, "EUR").replace(/\s/g, " ")).toBe("1 234,50");
    expect(montantDevise(1234.5, "TND").replace(/\s/g, " ")).toBe("1 234,500");
  });
});

describe("règlements et répartition", () => {
  it("un reste se signale sur une facture par virement ; sur une facture LC seulement si on a commencé à la régler", () => {
    const f = fiche();
    expect(resteSignale(f.factures[0])).toBe(true);
    expect(resteSignale(f.factures[2])).toBe(false);
    expect(resteSignale({ ...f.factures[2], regle: 100, reste: 409900 })).toBe(true);
  });

  it("le non réparti d'un règlement ; une charge n'a rien à répartir", () => {
    const f = fiche();
    expect(nonReparti(f.mouvements[0])).toBe(0);
    expect(nonReparti(f.mouvements[2])).toBe(5000);
    expect(nonReparti(f.mouvements[1])).toBe(0);
  });

  it("les factures à régler rendent au règlement modifié sa propre part", () => {
    const f = fiche();
    expect(facturesARegler(f).map((x) => [x.f.id, x.reste])).toEqual([["94/2026", 30000], ["95/2026", 20000]]);
    expect(facturesARegler(f, f.mouvements[0]).find((x) => x.f.id === "94/2026")!.reste).toBe(80000);
  });

  it("la proposition paie d'abord la facture citée par le libellé, puis la plus ancienne", () => {
    const f = fiche();
    expect(proposerRepartition(f, 25000, "VIR RUSPINA FACT 95/2026")).toEqual([{ factureId: "95/2026", montant: 20000 }, { factureId: "94/2026", montant: 5000 }]);
    expect(proposerRepartition(f, 10000, "")).toEqual([{ factureId: "94/2026", montant: 10000 }]);
  });

  it("ajouter une répartition fait grossir la part d'une facture déjà payée et ignore les montants nuls", () => {
    expect(ajouterAffectations([{ factureId: "a", montant: 100 }], [{ factureId: "a", montant: 50.255 }, { factureId: "b", montant: 20 }, { factureId: "c", montant: 0 }])).toEqual([
      { factureId: "a", montant: 150.26 },
      { factureId: "b", montant: 20 },
    ]);
  });
});

describe("écart d'une facture de lot", () => {
  const x = facture("LC-1", { lotId: "L1", qteTonnes: 100, pu: 4100, montantTotal: 410000 });
  it("par tonne, par facture, ou rien en EX WORK", () => {
    expect(ecartFacture(x, lot("L1", { type: "charges_trans_av", valeurReference: 4000 })).montant).toBe(10000);
    expect(ecartFacture(x, lot("L1", { type: "avoir", valeurReference: 400000 })).montant).toBe(10000);
    expect(ecartFacture(x, lot("L1"))).toEqual({ montant: 0, formule: "pas d'écart en EX WORK" });
  });
});

describe("l'entrée du module", () => {
  const s = (p: Partial<{ fiches: number; dus: unknown[]; aReprendre: number; sansFiche: number }>) => ({ fiches: 1, dus: [], aReprendre: 0, sansFiche: 0, ...p });
  it("à traiter, à jour ou sans fiche", () => {
    expect(etatSocieteDevise(undefined)).toBe("sans");
    expect(etatSocieteDevise(s({ fiches: 0 }))).toBe("sans");
    expect(etatSocieteDevise(s({ fiches: 0, sansFiche: 2 }))).toBe("traiter");
    expect(etatSocieteDevise(s({ dus: [{ devise: "EUR", montant: 1 }] }))).toBe("traiter");
    expect(etatSocieteDevise(s({ aReprendre: 1 }))).toBe("traiter");
    expect(etatSocieteDevise(s({}))).toBe("jour");
  });
  it("ce qu'il reste à faire, en clair", () => {
    expect(aFaireDevise({ aReprendre: 1, sansFiche: 3 })).toEqual(["1 vente du stock à reprendre", "3 ventes d'un client sans fiche"]);
    expect(aFaireDevise(undefined)).toEqual([]);
  });
  it("les exercices, du plus récent au plus ancien, sans doublon", () => {
    expect(exercicesDe([{ exercice: "2025" }, { exercice: "2026" }, { exercice: "2025" }, { exercice: "" }])).toEqual(["2026", "2025"]);
  });
});
