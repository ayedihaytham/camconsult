import { arrondi3 as r3 } from "../../shared/arrondi.js";
import { coursAvant, fournisseurCite } from "@/lib/banque";
import type { ReglementPrefill } from "@/lib/fournisseurs";
import type { CompteBancaire, FactureFournisseur, MouvementBancaire, ReglementFournisseur } from "@/types";

/*
 * Fournisseurs, « le compte » (docs/fournisseurs-compte.md) : chaque fournisseur est un compte ; ouvert, c'est son grand-livre.
 * Règles pures de l'écran ; soldes et statuts des factures restent ceux de fournisseurs.ts.
 */

export type LigneLivre =
  | { type: "facture"; cle: string; date: string | null; devise: string; facture: FactureFournisseur; solde: number }
  | { type: "reglement"; cle: string; date: string | null; devise: string; reglement: ReglementFournisseur; solde: number };

/** Une date absente se range en dernier. */
const rang = (d: string | null) => d ?? "9999-12-31";

/**
 * Le grand-livre d'un fournisseur : ses factures et ses règlements dans l'ordre des dates (une facture avant un règlement du même jour).
 * Le solde dû court dans chaque devise : une facture l'augmente, un règlement le diminue de son brut (viré + retenue).
 */
export function grandLivre(cle: string, factures: FactureFournisseur[], reglements: ReglementFournisseur[]): LigneLivre[] {
  type SansSolde = LigneLivre extends infer L ? (L extends LigneLivre ? Omit<L, "solde"> : never) : never;
  const lignes: SansSolde[] = [
    ...factures.filter((f) => f.fournisseurCle === cle).map((f) => ({ type: "facture" as const, cle: `f-${f.id}`, date: f.date, devise: f.devise, facture: f })),
    ...reglements.filter((r) => r.fournisseurCle === cle).map((r) => ({ type: "reglement" as const, cle: `r-${r.id}`, date: r.date, devise: r.devise, reglement: r })),
  ];
  lignes.sort((a, b) => rang(a.date).localeCompare(rang(b.date)) || (a.type === b.type ? 0 : a.type === "facture" ? -1 : 1));
  const soldes = new Map<string, number>();
  return lignes.map((l) => {
    const avant = soldes.get(l.devise) ?? 0;
    const solde = r3(l.type === "facture" ? avant + l.facture.montant : avant - l.reglement.brut);
    soldes.set(l.devise, solde);
    return { ...l, solde } as LigneLivre;
  });
}

/** Un règlement daté avant l'une des factures qu'il couvre : avance à la commande, ou date à corriger. */
export function regleAvantFacture(r: ReglementFournisseur, factures: FactureFournisseur[]): boolean {
  if (!r.date) return false;
  const parId = new Map(factures.map((f) => [f.id, f]));
  return r.affectations.some((a) => {
    const d = parId.get(a.mouvementId)?.date;
    return Boolean(d && d > r.date!);
  });
}

/** Un paiement en banque sorti vers un fournisseur, sans règlement en face. */
export interface PaiementBanque {
  mouvement: MouvementBancaire;
  compte: CompteBancaire | null;
  /** Le règlement à préparer d'après ce paiement (même forme que depuis l'écran Banque). */
  prefill: ReglementPrefill;
}

/** Les paiements fournisseurs du relevé qui n'ont pas de règlement, rangés par fournisseur cité dans le libellé ; les autres à part. */
export function paiementsARapprocher<T extends { cle: string; nom: string }>(
  etat: { comptes: CompteBancaire[]; mouvements: MouvementBancaire[] },
  fournisseurs: T[],
): { parFournisseur: Map<string, PaiementBanque[]>; sansFournisseur: PaiementBanque[] } {
  const parFournisseur = new Map<string, PaiementBanque[]>();
  const sansFournisseur: PaiementBanque[] = [];
  const comptes = new Map(etat.comptes.map((c) => [c.id, c]));
  for (const m of etat.mouvements) {
    if (m.type !== "paiement_fournisseur" || m.debit <= 0 || m.reglementId) continue;
    const compte = comptes.get(m.compteId) ?? null;
    const libelle = `${m.libelle} ${m.details}`.trim();
    const cours = coursAvant(etat.mouvements, m.dateOp);
    const p: PaiementBanque = {
      mouvement: m,
      compte,
      prefill: {
        mouvementId: m.id,
        date: m.dateOp,
        montant: m.debit,
        libelle,
        reference: m.details || m.numPiece,
        banque: compte?.banque ?? "",
        devise: compte?.devise ?? "TND",
        ...(cours ? { cours } : {}),
      },
    };
    const f = fournisseurCite(libelle, fournisseurs);
    if (f) parFournisseur.set(f.cle, [...(parFournisseur.get(f.cle) ?? []), p]);
    else sansFournisseur.push(p);
  }
  return { parFournisseur, sansFournisseur };
}

const norme = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Un fournisseur répond à la recherche par son nom ou par le n° d'une de ses factures. */
export function fournisseurCherche(nom: string, factures: FactureFournisseur[], recherche: string): boolean {
  const q = norme(recherche.trim());
  return !q || norme(nom).includes(q) || factures.some((f) => norme(f.numFacture).includes(q));
}
