/**
 * Barèmes de paie tunisiens utilisés par la simulation (CNSS, IRPP, CSS, déductions). Tous les montants sont en MILLIMES entiers
 * (1 DT = 1 000 millimes) et tous les taux en POINTS DE BASE (968 = 9,68 %), pour éviter tout calcul en virgule flottante.
 * Depuis 2025, la CNSS inclut le fonds d'assurance perte d'emploi (LF 2025, art. 17 : 0,5 % salarié + 0,5 % employeur). Comme sur
 * les bulletins et les états de la CNSS, il reste dans la ligne « CNSS 9,68 % » : sa ligne à part n'apparaît que si l'administrateur
 * saisit son taux dans Paramètres › Paie (fondsPerteEmploiBp, 0 par défaut).
 * La CSS revient à 1 % en 2027 (taux de 0,5 % limité aux salaires 2023-2026).
 * Les déductions, le taux patronal et la TFP / le FOPROLOS restent à faire valider : voir docs/simulation-paie.md.
 */

export const DT = 1000;

export interface Tranche {
  /** Borne haute (exclue) du revenu imposable annuel, en millimes ; null pour la dernière tranche (sans limite). */
  jusqua: number | null;
  /** Taux de la tranche, en points de base. */
  tauxBp: number;
}

export interface Bareme {
  annee: number;
  /** Date d'effet (AAAA-MM-JJ) : le barème applicable à un mois est celui dont la date d'effet est la plus récente, au plus tard le dernier jour du mois. */
  dateEffet: string;
  /** CNSS salarié TOTALE, fonds d'assurance perte d'emploi compris (968 = 9,18 % + 0,5 %). */
  cnssSalarieBp: number;
  /** CNSS patronale TOTALE, fonds compris, hors accident du travail (1707 = 16,57 % + 0,5 %). */
  cnssPatronaleBp: number;
  /** Part du fonds d'assurance perte d'emploi détachée sur sa propre ligne du bulletin, prise DANS les deux taux ci-dessus (le total ne
   * change pas). 0 : pas de ligne à part, la CNSS s'affiche au taux total (9,68 %). */
  fondsPerteEmploiBp: number;
  /** SMIG mensuel du régime de 48 heures, en millimes ; null quand l'application ne le connaît pas (contrôle sauté). */
  smigMensuel48h: number | null;
  /** SMIG mensuel du régime de 40 heures, en millimes ; null quand l'application ne le connaît pas (contrôle sauté). */
  smigMensuel40h: number | null;
  cssBp: number;
  /** Revenu imposable annuel (millimes) jusqu'auquel la CSS est exonérée (inclus) ; null : aucune exonération. */
  cssSeuilExoneration: number | null;
  fraisProBp: number;
  fraisProPlafond: number;
  deductionChefFamille: number;
  deductionParEnfant: number;
  enfantsMax: number;
  tranches: Tranche[];
}

const dt = (n: number) => n * DT;

const TRANCHES_2022: Tranche[] = [
  { jusqua: dt(5_000), tauxBp: 0 },
  { jusqua: dt(20_000), tauxBp: 2600 },
  { jusqua: dt(30_000), tauxBp: 2800 },
  { jusqua: dt(40_000), tauxBp: 3200 },
  { jusqua: null, tauxBp: 3500 },
];

const TRANCHES_2025: Tranche[] = [
  { jusqua: dt(5_000), tauxBp: 0 },
  { jusqua: dt(10_000), tauxBp: 1500 },
  { jusqua: dt(20_000), tauxBp: 2500 },
  { jusqua: dt(30_000), tauxBp: 3000 },
  { jusqua: dt(40_000), tauxBp: 3300 },
  { jusqua: dt(50_000), tauxBp: 3600 },
  { jusqua: dt(70_000), tauxBp: 3800 },
  { jusqua: null, tauxBp: 4000 },
];

const COMMUN = {
  fraisProBp: 1000,
  fraisProPlafond: dt(2_000),
  deductionChefFamille: dt(300),
  deductionParEnfant: dt(100),
  enfantsMax: 4,
};

export const BAREMES: Bareme[] = [
  { annee: 2022, dateEffet: "2022-01-01", fondsPerteEmploiBp: 0, smigMensuel48h: null, smigMensuel40h: null, cnssSalarieBp: 918, cnssPatronaleBp: 1657, cssBp: 100, cssSeuilExoneration: null, tranches: TRANCHES_2022, ...COMMUN },
  { annee: 2023, dateEffet: "2023-01-01", fondsPerteEmploiBp: 0, smigMensuel48h: null, smigMensuel40h: null, cnssSalarieBp: 918, cnssPatronaleBp: 1657, cssBp: 50, cssSeuilExoneration: dt(5_000), tranches: TRANCHES_2022, ...COMMUN },
  { annee: 2024, dateEffet: "2024-01-01", fondsPerteEmploiBp: 0, smigMensuel48h: null, smigMensuel40h: null, cnssSalarieBp: 918, cnssPatronaleBp: 1657, cssBp: 50, cssSeuilExoneration: dt(5_000), tranches: TRANCHES_2022, ...COMMUN },
  { annee: 2025, dateEffet: "2025-01-01", fondsPerteEmploiBp: 0, smigMensuel48h: 528_320, smigMensuel40h: 448_238, cnssSalarieBp: 968, cnssPatronaleBp: 1707, cssBp: 50, cssSeuilExoneration: dt(5_000), tranches: TRANCHES_2025, ...COMMUN },
  { annee: 2026, dateEffet: "2026-01-01", fondsPerteEmploiBp: 0, smigMensuel48h: 554_736, smigMensuel40h: 470_251, cnssSalarieBp: 968, cnssPatronaleBp: 1707, cssBp: 50, cssSeuilExoneration: dt(5_000), tranches: TRANCHES_2025, ...COMMUN },
  { annee: 2027, dateEffet: "2027-01-01", fondsPerteEmploiBp: 0, smigMensuel48h: 582_400, smigMensuel40h: 493_304, cnssSalarieBp: 968, cnssPatronaleBp: 1707, cssBp: 100, cssSeuilExoneration: dt(5_000), tranches: TRANCHES_2025, ...COMMUN },
];

/** Dernier jour d'un mois « AAAA-MM » (AAAA-MM-JJ). */
function dernierJour(mois: string): string {
  const [a, m] = mois.split("-").map(Number);
  const jour = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${mois}-${String(jour).padStart(2, "0")}`;
}

/** Barème applicable à un mois « AAAA-MM » : date d'effet la plus récente au plus tard le dernier jour du mois ; undefined s'il n'y en a pas. */
export function baremeApplicable(mois: string, baremes: Bareme[] = BAREMES): Bareme | undefined {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mois)) return undefined;
  const limite = dernierJour(mois);
  return baremes.filter((b) => b.dateEffet <= limite).sort((a, b) => b.dateEffet.localeCompare(a.dateEffet))[0];
}

/** Les champs d'un barème que l'administrateur peut corriger (Paramètres › Paie). */
export type CleBareme =
  | "cnssSalarieBp"
  | "cnssPatronaleBp"
  | "fondsPerteEmploiBp"
  | "cssBp"
  | "cssSeuilExoneration"
  | "fraisProBp"
  | "fraisProPlafond"
  | "deductionChefFamille"
  | "deductionParEnfant"
  | "enfantsMax"
  | "smigMensuel48h"
  | "smigMensuel40h"
  | "tranches";

/** Une correction de l'administrateur : une valeur, sa date d'effet (AAAA-MM-JJ) et sa source. Jamais modifiée : une autre la remplace. */
export interface CorrectionBareme {
  id?: string;
  cle: CleBareme;
  valeur: number | null | Tranche[];
  dateEffet: string;
  source: string;
  creeLe?: string;
  creePar?: string;
}

/**
 * Barèmes corrigés : chaque correction s'applique à partir de sa date d'effet, jusqu'au 31 décembre de son année. Une date qui ne
 * tombe pas sur le début d'un barème crée un barème intermédiaire (copie du barème en vigueur ce jour-là). Les corrections sont
 * appliquées dans l'ordre de leur date d'effet, puis de leur saisie : la dernière l'emporte.
 */
export function appliquerCorrections(baremes: Bareme[], corrections: CorrectionBareme[]): Bareme[] {
  const liste = baremes.map((b) => ({ ...b, tranches: b.tranches.map((t) => ({ ...t })) }));
  const triees = [...corrections].sort((a, b) => a.dateEffet.localeCompare(b.dateEffet) || String(a.creeLe ?? "").localeCompare(String(b.creeLe ?? "")));
  for (const c of triees) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.dateEffet)) continue;
    const annee = Number(c.dateEffet.slice(0, 4));
    if (!liste.some((b) => b.dateEffet === c.dateEffet)) {
      const enVigueur = liste.filter((b) => b.dateEffet <= c.dateEffet).sort((a, b) => b.dateEffet.localeCompare(a.dateEffet))[0];
      if (!enVigueur) continue;
      liste.push({ ...enVigueur, annee, dateEffet: c.dateEffet, tranches: enVigueur.tranches.map((t) => ({ ...t })) });
    }
    for (const b of liste) {
      if (b.dateEffet < c.dateEffet || Number(b.dateEffet.slice(0, 4)) !== annee) continue;
      if (c.cle === "tranches") {
        if (Array.isArray(c.valeur) && c.valeur.length) b.tranches = c.valeur.map((t) => ({ ...t }));
      } else if (c.cle === "cssSeuilExoneration" || c.cle === "smigMensuel48h" || c.cle === "smigMensuel40h") {
        if (!Array.isArray(c.valeur)) b[c.cle] = c.valeur;
      } else if (typeof c.valeur === "number" && Number.isFinite(c.valeur)) {
        b[c.cle] = c.valeur;
      }
    }
  }
  return liste.sort((a, b) => a.dateEffet.localeCompare(b.dateEffet));
}
