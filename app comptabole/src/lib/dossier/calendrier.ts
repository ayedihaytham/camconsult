import type { Collecte, CollecteStatut } from "@/types";
import { collectionLabel, collectionProgress, daysBetween, isClosedCollection, isOverdueCollection } from "@/lib/dashboard/dashboardData";
import { MOIS_LONGS } from "@/lib/collecte/moisExercice";

/**
 * La section Collectes d'un dossier, « le registre » (docs/dossiers-repertoire.md) : les collectes d'un client posées sur les douze mois
 * de l'année. Une période mensuelle (« Octobre 2026 », « 2026-10 ») tombe dans son mois ; une autre période (« T3 2026 »,
 * « Exercice 2025 ») va sous le calendrier, dans « Autres périodes ». Les collectes archivées restent visibles, comme Archivée.
 */

/** Où en est une collecte, vu du cabinet : qui doit agir. */
export const ETAPE_COLLECTE: Record<CollecteStatut, string> = {
  brouillon: "Chez le client",
  transmis: "À valider",
  a_corriger: "À corriger",
  valide: "Validée",
  archive: "Archivée",
};

export type GesteCollecte = "examiner" | "relancer" | "ouvrir";

export interface CelluleCollecte {
  collecte: Collecte;
  libelle: string;
  etape: string;
  /** 0-100, ou null quand rien n'est demandé. */
  avancement: number | null;
  /** « 3/5 tableaux » ; null quand rien n'est demandé. */
  tableaux: string | null;
  enRetard: boolean;
  /** « 23 jours de retard », « Échéance le 15 déc., dans 7 jours », « Échéance le 15 oct. » ; null sans échéance. */
  echeance: string | null;
  /** « Relancée il y a 4 jours », « Jamais relancée » ; null quand la collecte n'attend pas le client. */
  relance: string | null;
  /** Le geste attendu du cabinet : examiner ce qui est transmis, relancer ce qui traîne chez le client, sinon ouvrir. */
  geste: GesteCollecte;
}

export interface MoisCalendrier {
  mois: number;
  nom: string;
  collectes: CelluleCollecte[];
  /** Le mois du jour. */
  maintenant: boolean;
  /** Un mois qui n'est pas encore arrivé. */
  futur: boolean;
}

export interface CalendrierAnnee {
  annee: number;
  mois: MoisCalendrier[];
  autres: CelluleCollecte[];
  total: number;
  validees: number;
  ouvertes: number;
}

const MOIS_COURTS_DATE = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const sansAccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const nomMois = (i: number) => MOIS_LONGS[i].charAt(0).toUpperCase() + MOIS_LONGS[i].slice(1);
const jourCourt = (iso: string) => {
  const [, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MOIS_COURTS_DATE[m - 1]}`;
};
const jours = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;

/** Année de la collecte : celle de la période, sinon celle de sa création. */
export function anneeDeCollecte(c: Pick<Collecte, "periode" | "creeLe">): number {
  const lue = /\b(20\d{2})\b/.exec(c.periode ?? "")?.[1];
  return Number(lue ?? c.creeLe.slice(0, 4));
}

/** Mois (0-11) d'une période mensuelle ; null pour un trimestre, un exercice ou une période libre. */
export function moisDeLaPeriode(periode: string): number | null {
  const p = sansAccent(periode ?? "");
  const iso = /\b20\d{2}-(0[1-9]|1[0-2])\b/.exec(p);
  if (iso) return Number(iso[1]) - 1;
  const i = MOIS_LONGS.findIndex((m) => new RegExp(`\\b${sansAccent(m)}\\b`).test(p));
  return i >= 0 ? i : null;
}

function ilYa(iso: string, now: Date): string {
  const n = -daysBetween(iso.slice(0, 10), now);
  return n <= 0 ? "aujourd'hui" : n === 1 ? "hier" : `il y a ${n} jours`;
}

export function celluleCollecte(c: Collecte, now: Date, peutRelancer: boolean): CelluleCollecte {
  const enRetard = isOverdueCollection(c, now);
  const demandes = c.tableauxDemandes ?? 0;
  let echeance: string | null = null;
  if (c.echeance) {
    const n = daysBetween(c.echeance, now);
    if (isClosedCollection(c)) echeance = `Échéance le ${jourCourt(c.echeance)}`;
    else if (n < 0) echeance = `${jours(-n)} de retard`;
    else if (n === 0) echeance = "Échéance aujourd'hui";
    else echeance = `Échéance le ${jourCourt(c.echeance)}, dans ${jours(n)}`;
  }
  const chezLeClient = c.statut === "brouillon" || c.statut === "a_corriger";
  return {
    collecte: c,
    libelle: collectionLabel(c),
    etape: ETAPE_COLLECTE[c.statut],
    avancement: collectionProgress(c),
    tableaux: demandes > 0 ? `${c.statut === "valide" ? demandes : (c.tableauxTransmis ?? 0) + (c.tableauxValides ?? 0)}/${demandes} tableaux` : null,
    enRetard,
    echeance,
    relance: chezLeClient ? (c.derniereRelanceLe ? `Relancée ${ilYa(c.derniereRelanceLe, now)}` : "Jamais relancée") : null,
    geste: c.statut === "transmis" ? "examiner" : chezLeClient && enRetard && peutRelancer ? "relancer" : "ouvrir",
  };
}

/** Les années où le client a des collectes, la plus récente d'abord. */
export function anneesCollectes(societeId: string, collectes: Collecte[]): number[] {
  const annees = new Set(collectes.filter((c) => c.societeId === societeId).map(anneeDeCollecte));
  return [...annees].sort((a, b) => b - a);
}

export function calendrierAnnee({
  collectes,
  societeId,
  annee,
  now,
  peutRelancer,
}: {
  collectes: Collecte[];
  societeId: string;
  annee: number;
  now: Date;
  /** Le compte peut relancer le client (administrateur, responsable des collaborateurs) : même règle que le serveur. */
  peutRelancer: boolean;
}): CalendrierAnnee {
  const siennes = collectes.filter((c) => c.societeId === societeId && anneeDeCollecte(c) === annee);
  const mois: MoisCalendrier[] = Array.from({ length: 12 }, (_, i) => ({
    mois: i,
    nom: nomMois(i),
    collectes: [],
    maintenant: annee === now.getFullYear() && i === now.getMonth(),
    futur: annee > now.getFullYear() || (annee === now.getFullYear() && i > now.getMonth()),
  }));
  const autres: CelluleCollecte[] = [];
  for (const c of siennes) {
    const cellule = celluleCollecte(c, now, peutRelancer);
    const m = moisDeLaPeriode(c.periode);
    if (m === null) autres.push(cellule);
    else mois[m].collectes.push(cellule);
  }
  const parEcheance = (a: CelluleCollecte, b: CelluleCollecte) => (a.collecte.echeance ?? a.collecte.creeLe).localeCompare(b.collecte.echeance ?? b.collecte.creeLe);
  for (const m of mois) m.collectes.sort(parEcheance);
  autres.sort(parEcheance);
  return {
    annee,
    mois,
    autres,
    total: siennes.length,
    validees: siennes.filter((c) => isClosedCollection(c)).length,
    ouvertes: siennes.filter((c) => !isClosedCollection(c)).length,
  };
}
