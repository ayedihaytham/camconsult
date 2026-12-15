import type { TotauxPaie } from "./bulletin";
import { appliquerTaux } from "./calcul";

/** Mois « AAAA-MM » d'un trimestre (1 à 4). */
export function moisDuTrimestre(annee: number, trimestre: number): string[] {
  const debut = (trimestre - 1) * 3 + 1;
  return [0, 1, 2].map((i) => `${annee}-${String(debut + i).padStart(2, "0")}`);
}

export const trimestreDuMois = (mois: string) => Math.floor((Number(mois.slice(5, 7)) - 1) / 3) + 1;

/** Échéance de la déclaration mensuelle : le 15 (personne physique) ou le 28 (personne morale) du mois suivant. */
export function echeanceMensuelle(mois: string, jour: 15 | 28): string {
  const [a, m] = mois.split("-").map(Number);
  const suivant = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
  return `${suivant}-${jour}`;
}

/** Échéance CNSS : le 15 du mois qui suit le trimestre (formulaire CNSS I16). */
export function echeanceCnss(annee: number, trimestre: number): string {
  return trimestre === 4 ? `${annee + 1}-01-15` : `${annee}-${String(trimestre * 3 + 1).padStart(2, "0")}-15`;
}

/** Échéance de la déclaration annuelle de l'employeur (plateforme TEJ) : le 30 avril de l'année suivante. */
export const echeanceAnnuelle = (annee: number) => `${annee + 1}-04-30`;

export interface Mensuelle {
  retenue: number;
  css: number;
  tfp: number;
  foprolos: number;
  total: number;
}

/** Déclaration mensuelle : ce que la paie du mois fait reporter (montants en millimes). */
export function declarationMensuelle(t: TotauxPaie): Mensuelle {
  return { retenue: t.irpp, css: t.css, tfp: t.tfp, foprolos: t.foprolos, total: t.irpp + t.css + t.tfp + t.foprolos };
}

export interface Cnss {
  brut: number;
  salariale: number;
  fondsSalarie: number;
  patronale: number;
  fondsEmployeur: number;
  accidentTravail: number;
  /** Sécurité sociale (salarié + employeur, fonds compris) : la ligne « Sécurité sociale » de l'état récapitulatif. */
  securiteSociale: number;
  /** Taux de la sécurité sociale et de l'accident du travail, en points de base (0 sans taux connu). */
  tauxSecuriteSocialeBp: number;
  tauxAccidentTravailBp: number;
  total: number;
}

/**
 * Cotisations CNSS d'une période. Avec les taux, comme l'état récapitulatif des salaires déclarés de la CNSS : chaque taux s'applique au
 * TOTAL des salaires de la période (10 831,695 × 26,75 % = 2 897,478), et non à la somme des montants arrondis de chaque bulletin.
 * Sans taux : la somme des lignes des bulletins.
 */
export function cotisationsCnss(t: TotauxPaie, taux?: { securiteSocialeBp: number; accidentTravailBp: number }): Cnss {
  const parts = { brut: t.brut, salariale: t.cnss, fondsSalarie: t.fonds, patronale: t.cnssPatronale, fondsEmployeur: t.fondsPatronal };
  if (!taux) {
    const securiteSociale = t.cnss + t.fonds + t.cnssPatronale + t.fondsPatronal;
    return { ...parts, accidentTravail: t.accidentTravail, securiteSociale, tauxSecuriteSocialeBp: 0, tauxAccidentTravailBp: 0, total: securiteSociale + t.accidentTravail };
  }
  const securiteSociale = appliquerTaux(t.brut, taux.securiteSocialeBp);
  const accidentTravail = appliquerTaux(t.brut, taux.accidentTravailBp);
  return {
    ...parts,
    accidentTravail,
    securiteSociale,
    tauxSecuriteSocialeBp: taux.securiteSocialeBp,
    tauxAccidentTravailBp: taux.accidentTravailBp,
    // Le total suit l'état de la CNSS : taux global sur le total (27,25 % × 10 831,695 = 2 951,637), pas la somme des deux lignes arrondies.
    total: appliquerTaux(t.brut, taux.securiteSocialeBp + taux.accidentTravailBp),
  };
}

export interface EmployeurCnss {
  matricule: string;
  cle: string;
  codeExploitation: string;
}

export interface LigneDs {
  matricule: string;
  cle: string;
  nom: string;
  cin: string;
  /** Salaire brut du trimestre, en millimes. */
  salaire: number;
}

const chiffres = (s: string) => String(s ?? "").replace(/\D/g, "");

/** Nom en majuscules ASCII, sans accents, coupé ou complété à 60 caractères. */
export function nomDs(nom: string): string {
  const ascii = String(nom ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 '-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return ascii.slice(0, 60).padEnd(60, " ");
}

/** Ce qui empêche de produire le fichier : identifiants absents ou mal formés (jamais de zéros inventés). */
export function erreursDs(employeur: EmployeurCnss, lignes: LigneDs[]): string[] {
  const e: string[] = [];
  if (chiffres(employeur.matricule).length !== 8) e.push("Matricule CNSS de l'employeur : 8 chiffres attendus.");
  if (chiffres(employeur.cle).length !== 2) e.push("Clé du matricule employeur : 2 chiffres attendus.");
  if (chiffres(employeur.codeExploitation).length !== 4) e.push("Code d'exploitation : 4 chiffres attendus.");
  for (const l of lignes) {
    if (chiffres(l.matricule).length !== 8 || chiffres(l.cle).length !== 2) e.push(`${l.nom} : n° CNSS incomplet (8 chiffres et une clé de 2).`);
    if (chiffres(l.cin).length !== 8) e.push(`${l.nom} : n° de CIN manquant (8 chiffres).`);
    if (l.salaire < 0 || l.salaire >= 10_000_000_000) e.push(`${l.nom} : salaire hors format.`);
  }
  return e;
}

/** Nom du fichier : Ds + matricule (8) + clé (2) + code d'exploitation (4) . trimestre + année. */
export function nomFichierDs(employeur: EmployeurCnss, annee: number, trimestre: number): string {
  return `Ds${chiffres(employeur.matricule)}${chiffres(employeur.cle)}${chiffres(employeur.codeExploitation)}.${trimestre}${annee}`;
}

/**
 * Fichier de déclaration trimestrielle CNSS (docs/paie/format-cnss-ds.md) : une ligne de 122 caractères par salarié, pages de
 * 12 lignes, lignes séparées par CR LF, sans fin de ligne après la dernière.
 */
export function fichierDs(employeur: EmployeurCnss, annee: number, trimestre: number, lignes: LigneDs[]): string {
  const entete = `${chiffres(employeur.matricule)}${chiffres(employeur.cle)}${chiffres(employeur.codeExploitation)}${trimestre}${annee}`;
  return lignes
    .map((l, i) => {
      const page = String(Math.floor(i / 12) + 1).padStart(3, "0");
      const ligne = String((i % 12) + 1).padStart(2, "0");
      const salaire = String(Math.max(0, Math.round(l.salaire))).padStart(10, "0");
      return `${entete}${page}${ligne}${chiffres(l.matricule)}${chiffres(l.cle)}${nomDs(l.nom)}${chiffres(l.cin)}${salaire}${" ".repeat(10)}`;
    })
    .join("\r\n");
}

export interface LigneEcriture {
  compte: string;
  libelle: string;
  debit: number;
  credit: number;
}

/** Comptes proposés pour l'écriture de paie (système comptable tunisien), à valider par l'expert-comptable (docs/paie/points-a-valider.md). */
export const COMPTES_PAIE = {
  salaires: "640",
  chargesSociales: "647",
  taxes: "661",
  avances: "421",
  remunerations: "425",
  retenues: "432",
  taxesAPayer: "436",
  cnss: "453",
};

/** Écriture de paie d'un mois, agrégée et équilibrée (aucun nom de salarié). */
export function ecriturePaie(t: TotauxPaie): LigneEcriture[] {
  const c = COMPTES_PAIE;
  const lignes: LigneEcriture[] = [
    { compte: c.salaires, libelle: "Salaires et compléments (brut)", debit: t.brut, credit: 0 },
    { compte: c.chargesSociales, libelle: "Charges sociales patronales (CNSS, fonds, accident du travail)", debit: t.cnssPatronale + t.fondsPatronal + t.accidentTravail, credit: 0 },
    { compte: c.taxes, libelle: "TFP et FOPROLOS", debit: t.tfp + t.foprolos, credit: 0 },
    { compte: c.remunerations, libelle: "Personnel, rémunérations dues (net à payer)", debit: 0, credit: t.netAPayer },
    { compte: c.avances, libelle: "Personnel, avances et prêts retenus", debit: 0, credit: t.avance },
    { compte: c.retenues, libelle: "État, retenues à la source (IRPP et CSS)", debit: 0, credit: t.irpp + t.css },
    { compte: c.cnss, libelle: "CNSS, cotisations salariales et patronales", debit: 0, credit: t.cnss + t.fonds + t.cnssPatronale + t.fondsPatronal + t.accidentTravail },
    { compte: c.taxesAPayer, libelle: "État, TFP et FOPROLOS à payer", debit: 0, credit: t.tfp + t.foprolos },
  ];
  return lignes.filter((l) => l.debit !== 0 || l.credit !== 0);
}
