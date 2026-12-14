import { arrondi3 as r3 } from "../../shared/arrondi.js";
import { aUnEcart, type RapprochementMois } from "@/lib/banqueMois";
import { estFrais } from "@/lib/banqueFrais";
import type { CompteBancaire, MouvementBancaire } from "@/types";

/*
 * Banque, « le relevé » (docs/banque-releve.md) : le compte est une feuille, chaque mois sa ligne de rapprochement.
 * Règles pures de l'écran ; les calculs du rapprochement restent ceux de banqueMois.ts.
 */

export type EtatMois = "ok" | "ecart" | "saisir";

/** Un mois tombe juste, a un écart, ou attend le solde réel du relevé. */
export const etatMois = (p: RapprochementMois): EtatMois => (p.soldeReel === null ? "saisir" : aUnEcart(p) ? "ecart" : "ok");

/** Un paiement fournisseur sorti du compte et pas encore relié à un règlement. */
export const aRapprocher = (m: Pick<MouvementBancaire, "type" | "debit" | "reglementId">) => m.type === "paiement_fournisseur" && m.debit > 0 && !m.reglementId;

/** Encaissement en devise que l'on peut relier aux changes qui l'ont converti. */
export const aConvertir = (m: Pick<MouvementBancaire, "type" | "credit">, devise: string) => m.type === "encaissement_client" && m.credit > 0 && devise !== "TND";

export type FiltreLignes = "rapprocher" | "revoir" | "frais";

const norme = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Une ligne passe le filtre choisi (totaux de l'en-tête, frais) et la recherche (libellé, détails, référence, n° de pièce). */
export function ligneVisible(m: MouvementBancaire, filtre: FiltreLignes | null, recherche: string): boolean {
  if (filtre === "rapprocher" && !aRapprocher(m)) return false;
  if (filtre === "revoir" && !m.aRevoir) return false;
  if (filtre === "frais" && !estFrais(m)) return false;
  const q = norme(recherche.trim());
  return !q || norme(`${m.libelle} ${m.details} ${m.reference} ${m.numPiece}`).includes(q);
}

/** Les lignes d'un mois, dans l'ordre du compte, avec le solde après chacune ; il part de l'ouverture du mois (solde réel du mois d'avant s'il est saisi). */
export function lignesDuMois(p: RapprochementMois, compteId: string, mouvements: MouvementBancaire[]): { ligne: MouvementBancaire; solde: number }[] {
  let solde = p.ouverture;
  return mouvements
    .filter((m) => m.compteId === compteId && m.dateOp.startsWith(p.mois))
    .map((ligne) => ({ ligne, solde: (solde = r3(solde - ligne.debit + ligne.credit)) }));
}

/** Les douze mois de l'année : l'état de chacun, null quand le compte n'a rien ce mois-là. */
export function bandeAnnee(periodes: RapprochementMois[], annee: string): (EtatMois | null)[] {
  return Array.from({ length: 12 }, (_, i) => {
    const p = periodes.find((x) => x.mois === `${annee}-${String(i + 1).padStart(2, "0")}`);
    return p ? etatMois(p) : null;
  });
}

/** L'année montrée sur l'intercalaire : celle du dernier mois du compte (l'année en cours s'il n'a rien). */
export const anneeDuCompte = (periodes: RapprochementMois[]) => periodes[periodes.length - 1]?.mois.slice(0, 4) ?? String(new Date().getFullYear());

export interface CompteursReleve {
  rapprocher: number;
  ecarts: number;
  saisir: number;
  revoir: number;
  frais: number;
}

/** Ce qu'il reste à faire sur les comptes de la société : les totaux de l'en-tête. */
export function compteursReleve(comptes: CompteBancaire[], mouvements: MouvementBancaire[], periodes: Record<string, RapprochementMois[]>): CompteursReleve {
  const n: CompteursReleve = { rapprocher: 0, ecarts: 0, saisir: 0, revoir: 0, frais: 0 };
  const ids = new Set(comptes.map((c) => c.id));
  for (const m of mouvements) {
    if (!ids.has(m.compteId)) continue;
    if (aRapprocher(m)) n.rapprocher++;
    if (m.aRevoir) n.revoir++;
    if (estFrais(m)) n.frais++;
  }
  for (const c of comptes) {
    for (const p of periodes[c.id] ?? []) {
      const e = etatMois(p);
      if (e === "ecart") n.ecarts++;
      else if (e === "saisir") n.saisir++;
    }
  }
  return n;
}

/** Le premier compte et le mois le plus récent dans cet état (pour ouvrir le mois depuis un total de l'en-tête). */
export function dernierMoisDansEtat(comptes: CompteBancaire[], periodes: Record<string, RapprochementMois[]>, etat: EtatMois): { compteId: string; mois: string } | null {
  for (const c of comptes) {
    const p = [...(periodes[c.id] ?? [])].reverse().find((x) => etatMois(x) === etat);
    if (p) return { compteId: c.id, mois: p.mois };
  }
  return null;
}
