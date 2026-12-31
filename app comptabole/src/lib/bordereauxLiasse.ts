import type { Bordereau, BordereauType, BordereauVolet } from "@/types";

/*
 * Bordereaux, « la liasse » (docs/bordereaux-liasse.md) : règles pures de l'écran. Les bordereaux par mois d'opération, un par ligne
 * avec son tampon « pointé » ; ouvert, la feuille de remise telle qu'elle part à la banque.
 */

/** Au-delà, un bordereau pas encore pointé est signalé en orange. */
export const JOURS_POINTAGE = 30;

export const TYPE_UN: Record<BordereauType, string> = {
  remise_cheque: "Remise de chèques",
  remise_traite: "Remise de traites",
  virement: "Ordre de virement",
};
export const TYPE_COURT: Record<BordereauType, string> = { remise_cheque: "Chèques", remise_traite: "Traites", virement: "Virements" };
/** Intitulé de la colonne qui porte le n° de l'effet. */
export const LIB_EFFET: Record<BordereauType, string> = { remise_cheque: "N° chèque", remise_traite: "N° effet", virement: "Référence" };
export const COMPTE_VOLET: Record<BordereauVolet, string> = { client: "411", fournisseur: "401" };

export const totalBordereau = (b: Pick<Bordereau, "lignes">) => Math.round(b.lignes.reduce((s, l) => s + (Number(l.montant) || 0), 0) * 1000) / 1000;

const jourDe = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).getTime();
/** Jours écoulés depuis l'opération ; null sans date. */
export function joursDepuis(iso: string | null, jour = new Date().toISOString().slice(0, 10)): number | null {
  return iso ? Math.round((jourDe(jour) - jourDe(iso)) / 86400000) : null;
}
/** Pas pointé depuis plus de JOURS_POINTAGE jours. */
export function pointageEnRetard(b: Pick<Bordereau, "pointe" | "dateOperation">, jour?: string): boolean {
  const j = joursDepuis(b.dateOperation, jour);
  return !b.pointe && j !== null && j > JOURS_POINTAGE;
}

export interface FiltresLiasse {
  type: BordereauType | null;
  volet: BordereauVolet | null;
  aPointer: boolean;
  q: string;
  /** À pointer depuis plus de JOURS_POINTAGE jours. */
  retard?: boolean;
  /** AAAA-MM, "" pour les bordereaux sans date ; null ou absent : tous les mois. */
  mois?: string | null;
}
const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");

export const moisDe = (b: Pick<Bordereau, "dateOperation">) => b.dateOperation?.slice(0, 7) ?? "";

/** Recherche dans le n°, la note et chaque ligne (effet, tiers, facture, remarque), sans tenir compte des accents. */
export function garde(b: Bordereau, f: FiltresLiasse, jour?: string): boolean {
  if (f.mois != null && moisDe(b) !== f.mois) return false;
  if (f.retard && !pointageEnRetard(b, jour)) return false;
  if (f.type && b.type !== f.type) return false;
  if (f.volet && b.volet !== f.volet) return false;
  if (f.aPointer && b.pointe) return false;
  const t = sansAccents(f.q.trim());
  return !t || sansAccents(`${b.numero} ${b.note} ${b.lignes.map((l) => `${l.cheque} ${l.tiers} ${l.facture} ${l.remarque}`).join(" ")}`).includes(t);
}

export interface CompteursLiasse {
  aPointer: number;
  montantAPointer: number;
  enRetard: number;
}
export function compteurs(list: Bordereau[], jour?: string): CompteursLiasse {
  const nonPointes = list.filter((b) => !b.pointe);
  return {
    aPointer: nonPointes.length,
    montantAPointer: Math.round(nonPointes.reduce((s, b) => s + totalBordereau(b), 0) * 1000) / 1000,
    enRetard: nonPointes.filter((b) => pointageEnRetard(b, jour)).length,
  };
}

export interface MoisLiasse {
  /** AAAA-MM, ou "" pour les bordereaux sans date. */
  mois: string;
  bordereaux: Bordereau[];
  total: number;
}
/** Par mois d'opération, le plus récent d'abord ; dans un mois, du plus récent au plus ancien ; les bordereaux sans date à la fin. */
export function parMois(list: Bordereau[]): MoisLiasse[] {
  const par = new Map<string, Bordereau[]>();
  for (const b of list) {
    const m = moisDe(b);
    par.set(m, [...(par.get(m) ?? []), b]);
  }
  return [...par.entries()]
    .sort((a, b) => (!a[0] ? 1 : !b[0] ? -1 : b[0].localeCompare(a[0])))
    .map(([mois, bs]) => ({
      mois,
      bordereaux: bs.sort((a, b) => (b.dateOperation ?? "").localeCompare(a.dateOperation ?? "") || b.numero.localeCompare(a.numero, "fr", { numeric: true })),
      total: Math.round(bs.reduce((s, b) => s + totalBordereau(b), 0) * 1000) / 1000,
    }));
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
export const nomMois = (m: string) => (m ? `${MOIS[Number(m.slice(5, 7)) - 1] ?? m} ${m.slice(0, 4)}` : "Sans date d'opération");

/** Les tiers d'un bordereau, sans doublon, dans l'ordre des lignes. */
export const tiersDe = (b: Pick<Bordereau, "lignes">) => [...new Set(b.lignes.map((l) => l.tiers.trim()).filter(Boolean))];
