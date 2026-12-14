import type { Employe, HonoraireLigne, HonoraireRecapClient } from "@/types";

/*
 * Honoraires, « le compte courant » (docs/honoraires-compte.md) : règles pures de l'écran. Une ligne par client avec ce que le cabinet a
 * déclaré pour lui, ses honoraires, ce qu'il a réglé et le solde ; ouvert, son compte dans l'ordre avec le solde qui court.
 */

/** Au-delà, un client qui doit encore est « sans règlement depuis longtemps ». */
export const JOURS_SANS_REGLEMENT = 60;
const EPS = 0.0005;

export type FiltreHonoraires = "doivent" | "anciens";

const jourDe = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).getTime();

/** Jours écoulés depuis une date (AAAA-MM-JJ), à partir de `jour` (aujourd'hui par défaut). */
export function joursDepuis(iso: string, jour = new Date().toISOString().slice(0, 10)): number {
  return Math.round((jourDe(jour) - jourDe(iso)) / 86400000);
}

/** Doit quelque chose et n'a rien réglé depuis JOURS_SANS_REGLEMENT jours (ou jamais). */
export function sansReglementRecent(c: Pick<HonoraireRecapClient, "solde" | "dernierReglement">, jour?: string): boolean {
  return c.solde > EPS && (!c.dernierReglement || joursDepuis(c.dernierReglement, jour) > JOURS_SANS_REGLEMENT);
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");

/** Clients affichés : filtre de l'en-tête et recherche (nom ou code), sans tenir compte des accents. */
export function clientsAffiches(recap: HonoraireRecapClient[], filtre: FiltreHonoraires | null, q: string, jour?: string): HonoraireRecapClient[] {
  const t = sansAccents(q.trim());
  return recap.filter((c) => {
    if (filtre === "doivent" && !(c.solde > EPS)) return false;
    if (filtre === "anciens" && !sansReglementRecent(c, jour)) return false;
    return !t || sansAccents(`${c.raisonSociale} ${c.code}`).includes(t);
  });
}

export interface CompteursHonoraires {
  /** Clients qui doivent quelque chose au cabinet. */
  debiteurs: number;
  anciens: number;
  /** Somme des soldes dus (les avances d'un client ne réduisent pas ce que doivent les autres). */
  aRecevoir: number;
}

export function compteursHonoraires(recap: HonoraireRecapClient[], jour?: string): CompteursHonoraires {
  const dus = recap.filter((c) => c.solde > EPS);
  return {
    debiteurs: dus.length,
    anciens: recap.filter((c) => sansReglementRecent(c, jour)).length,
    aRecevoir: Math.round(dus.reduce((t, c) => t + c.solde, 0) * 1000) / 1000,
  };
}

/** La plus ancienne ligne que les règlements reçus ne couvrent pas encore : le client doit « depuis » elle. Null s'il ne doit rien. */
export function ligneOuverte(lignes: HonoraireLigne[]): HonoraireLigne | null {
  if (!lignes.length || lignes[lignes.length - 1].solde <= EPS) return null;
  let couvert = lignes.reduce((t, l) => t + l.reglement, 0);
  for (const l of lignes) {
    if (l.total <= EPS) continue;
    couvert -= l.total;
    if (couvert < -EPS) return l;
  }
  return null;
}

/** Totaux d'un compte, dans l'ordre des lignes : le solde est celui de la dernière ligne (le serveur le cumule). */
export function totauxCompte(lignes: HonoraireLigne[]) {
  const somme = (k: "montantDeclaration" | "honoraire" | "reglement") => Math.round(lignes.reduce((t, l) => t + l[k], 0) * 1000) / 1000;
  const reglees = lignes.filter((l) => l.reglement > EPS && l.dateReglement).map((l) => l.dateReglement as string);
  return {
    declare: somme("montantDeclaration"),
    honoraires: somme("honoraire"),
    reglements: somme("reglement"),
    solde: lignes.length ? lignes[lignes.length - 1].solde : 0,
    dernierReglement: reglees.length ? reglees.sort().at(-1) ?? null : null,
  };
}

/** Le responsable d'une société, seul destinataire de son état : actif, rattaché à elle, pas délégué. */
export function responsablesDe(employes: Employe[], societeId: string): Employe[] {
  return employes.filter((e) => e.role === "societe_employe" && !e.delegue && e.statut === "actif" && e.societeId === societeId);
}
