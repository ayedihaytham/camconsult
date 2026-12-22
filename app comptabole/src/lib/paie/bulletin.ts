import { appliquerTaux, arrondi, impotAnnuel } from "./calcul";
import type { Bareme } from "./baremes";

/** Jours de référence d'un mois complet (régime de 48 heures, 6 jours par semaine). */
export const JOURS_MOIS = 26;

/** Jours d'un mois complet affichés sur le bulletin selon le régime : 26 jours à 48 heures, 22 jours à 40 heures (absences non déduites). */
export const joursDuRegime = (regime: 40 | 48) => (regime === 40 ? 22 : 26);

/** Ce que la fiche du salarié apporte au bulletin. Montants en millimes. */
export interface FicheSalarie {
  base: number;
  transport: number;
  primeFixe: number;
  enfants: number;
  chefFamille: boolean;
  regime: 48 | 40;
  /** Affiché sur le bulletin ; sans effet sur le calcul. */
  etatCivil?: EtatCivil;
  /** Primes et indemnités du catalogue : celles du groupe du salarié et ses indemnités individuelles (montant > 0). */
  primes?: PrimeFiche[];
  /** Net mensuel convenu (millimes) : un complément de salaire porte le net à ce montant chaque mois, quels que soient les jours payés. */
  netConvenu?: number | null;
}

/** Une prime du catalogue appliquée au salarié : son calcul, sa soumission à la CNSS et à l'IRPP, et son montant (millimes). */
export interface PrimeFiche {
  code: string;
  libelle: string;
  /** « mensuel » : versée telle quelle ; « jour » : montant × jours travaillés du mois. */
  calcul: "mensuel" | "jour";
  cnss: boolean;
  irpp: boolean;
  montant: number;
}

/** Montant mensuel au prorata de la présence : entier pour un mois complet, sinon × jours payés / jours du régime (26 à 48 h, 22 à 40 h). Obligatoire pour toutes les primes. */
export const auProrata = (montant: number, jours: number, mois: number = JOURS_MOIS) => (jours >= mois ? montant : arrondi((montant * Math.max(0, jours)) / mois));

/** Montant d'une prime pour le mois : par jour payé, ou mensuel au prorata de la présence. */
export const montantPrime = (p: Pick<PrimeFiche, "calcul" | "montant">, jours: number, mois: number = JOURS_MOIS) =>
  p.calcul === "jour" ? arrondi(p.montant * jours) : auProrata(p.montant, jours, mois);

export type EtatCivil = "" | "celibataire" | "marie" | "divorce" | "veuf";

export const ETATS_CIVILS: { valeur: Exclude<EtatCivil, "">; libelle: string }[] = [
  { valeur: "celibataire", libelle: "Célibataire" },
  { valeur: "marie", libelle: "Marié(e)" },
  { valeur: "divorce", libelle: "Divorcé(e)" },
  { valeur: "veuf", libelle: "Veuf / veuve" },
];

/** « marié(e), chef de famille, 2 enfants » : la situation imprimée sur le bulletin. */
export function situationFamiliale(f: Pick<FicheSalarie, "chefFamille" | "enfants" | "etatCivil">): string {
  const etat = ETATS_CIVILS.find((e) => e.valeur === f.etatCivil)?.libelle.toLowerCase() ?? "";
  return [etat, f.chefFamille ? "chef de famille" : "", f.enfants ? `${f.enfants} enfant${f.enfants > 1 ? "s" : ""}` : ""].filter(Boolean).join(", ");
}

/** Les variables du mois. Montants en millimes, jours et heures en nombres. */
export interface VariablesMois {
  jours: number;
  absences: number;
  hsHeures: number;
  hsMontant: number;
  prime: number;
  panier: number;
  avance: number;
  congesPris: number;
}

export const VARIABLES_VIDES: VariablesMois = { jours: JOURS_MOIS, absences: 0, hsHeures: 0, hsMontant: 0, prime: 0, panier: 0, avance: 0, congesPris: 0 };

/** Taux propres à la société employeur, en points de base. */
export interface TauxSociete {
  tauxAtBp: number;
  tauxTfpBp: number;
  tauxFoprolosBp: number;
}

export interface LigneBulletin {
  cle: string;
  libelle: string;
  base?: number;
  /** Taux en points de base. */
  tauxBp?: number;
  /** Texte de la colonne Base quand ce n'est pas un montant (« 26 j »). */
  baseTexte?: string;
  gain?: number;
  retenue?: number;
  /** Ligne de sous-total (brut, imposable). */
  total?: boolean;
}

const fmtJour = (n: number) => (n / 1000).toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export interface Bulletin {
  lignes: LigneBulletin[];
  salaireBase: number;
  brut: number;
  cnss: number;
  fonds: number;
  imposableMois: number;
  annuel: number;
  fraisPro: number;
  deductions: number;
  revenuImposable: number;
  impotAnnuel: number;
  irpp: number;
  css: number;
  net: number;
  avance: number;
  netAPayer: number;
  /** Primes hors CNSS (remboursements de frais…) : versées en plus du net, hors du brut et des charges. */
  horsCnss?: number;
  /** Net convenu du mois (le montant de la fiche, quels que soient les jours payés), si la fiche en a un. */
  netConvenuMois?: number;
  /** Complément de salaire versé pour atteindre le net convenu (0 si le net le dépasse déjà). */
  complement?: number;
  cnssPatronale: number;
  fondsPatronal: number;
  accidentTravail: number;
  tfp: number;
  foprolos: number;
  chargesPatronales: number;
  coutEmployeur: number;
}

const borne = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));

/**
 * Bulletin d'un salarié pour un mois : les formules de la Simulation de paie (impôt annualisé, sans cumul), avec la CNSS et le fonds
 * d'assurance perte d'emploi sur deux lignes dont la somme est la retenue au taux total, le salaire de base au prorata des jours travaillés et les
 * charges patronales de la société (accident du travail, TFP, FOPROLOS).
 */
export function calculerBulletin(fiche: FicheSalarie, variables: VariablesMois, bareme: Bareme, taux: TauxSociete): Bulletin {
  const mois = joursDuRegime(fiche.regime);
  const v = { ...variables, jours: joursPayes(variables, mois) };
  if (!fiche.netConvenu || fiche.netConvenu <= 0) return calculer(fiche, v, bareme, taux, 0);
  // Le net convenu est le net du mois, quels que soient les jours payés (absences comprises) ; sans aucun jour payé, pas de complément.
  if (borne(v.jours, 0, 31) <= 0) return calculer(fiche, v, bareme, taux, 0);
  const cible = fiche.netConvenu;
  const sans = calculer(fiche, v, bareme, taux, 0);
  if (sans.net >= cible) return { ...sans, netConvenuMois: cible, complement: 0 };
  // Comme la Simulation net → brut : pas de formule inverse (impôt progressif, arrondis), on cherche par dichotomie le plus petit complément
  // (millimes entiers) qui porte le net au moins au net convenu du mois.
  let bas = 0;
  let haut = Math.max(cible * 4, 1_000_000);
  while (calculer(fiche, v, bareme, taux, haut).net < cible && haut < 1e12) haut *= 2;
  while (bas < haut) {
    const milieu = Math.floor((bas + haut) / 2);
    if (calculer(fiche, v, bareme, taux, milieu).net >= cible) haut = milieu;
    else bas = milieu + 1;
  }
  return { ...calculer(fiche, v, bareme, taux, bas), netConvenuMois: cible, complement: bas };
}

/**
 * Jours payés du mois : les jours travaillés saisis, sans dépasser le mois complet du régime (26 ou 22 jours) moins les absences. Ainsi 26 jours et 2 jours d'absence
 * donnent 24 jours, et 24 jours saisis avec 2 jours d'absence ne retirent pas les absences deux fois.
 */
export function joursPayes(v: Pick<VariablesMois, "jours" | "absences">, mois: number = JOURS_MOIS): number {
  const jours = borne(v.jours, 0, 31);
  const absences = borne(v.absences, 0, 31);
  return Math.max(0, Math.min(jours, mois - absences));
}

/**
 * Le complément ne fait qu'ajouter : quand la fiche donne déjà, sur un mois complet, un net au-dessus du net convenu, aucun complément n'est versé
 * et le net reste au-dessus. Renvoie alors ce net et le salaire de base mensuel (millimes) le plus haut qui ne le dépasse pas, à proposer, jamais
 * appliqué ; null quand le net convenu est atteint par le complément.
 */
export function netConvenuDepasse(fiche: FicheSalarie, bareme: Bareme, taux: TauxSociete): { netMoisComplet: number; baseProposee: number } | null {
  if (!fiche.netConvenu || fiche.netConvenu <= 0) return null;
  const net = (base: number) => calculerBulletin({ ...fiche, base, netConvenu: null }, VARIABLES_VIDES, bareme, taux).net;
  const netMoisComplet = net(fiche.base);
  if (netMoisComplet <= fiche.netConvenu) return null;
  let bas = 0;
  let haut = fiche.base;
  while (bas < haut) {
    const milieu = Math.ceil((bas + haut) / 2);
    if (net(milieu) <= fiche.netConvenu) bas = milieu;
    else haut = milieu - 1;
  }
  return { netMoisComplet, baseProposee: bas };
}

function calculer(fiche: FicheSalarie, v: VariablesMois, bareme: Bareme, taux: TauxSociete, complement: number): Bulletin {
  const jours = borne(v.jours, 0, 31);
  const mois = joursDuRegime(fiche.regime);
  const salaireBase = auProrata(fiche.base, jours, mois);
  // Toutes les primes suivent la présence : transport et prime fixe de la fiche comme les primes du catalogue. La colonne Base montre le montant
  // mensuel de la fiche, la colonne des éléments le montant du mois.
  const gains: LigneBulletin[] = [
    { cle: "base", libelle: "Salaire de base", baseTexte: `${jours} j`, gain: salaireBase },
    { cle: "transport", libelle: "Indemnité de transport", base: fiche.transport, gain: auProrata(fiche.transport, jours, mois) },
    { cle: "primeFixe", libelle: "Prime fixe", base: fiche.primeFixe, gain: auProrata(fiche.primeFixe, jours, mois) },
    { cle: "prime", libelle: "Prime du mois", base: v.prime, gain: v.prime },
    { cle: "hs", libelle: "Heures supplémentaires", baseTexte: v.hsHeures ? `${v.hsHeures} h` : undefined, base: v.hsMontant, gain: v.hsMontant },
    { cle: "panier", libelle: "Panier (non imposable)", base: v.panier, gain: v.panier },
  ].filter((l) => l.cle === "base" || (l.gain ?? 0) > 0);
  // Primes du catalogue : soumises à la CNSS, elles entrent dans le brut ; hors CNSS, elles s'ajoutent au net.
  const primes = (fiche.primes ?? [])
    .filter((p) => p.montant > 0)
    .map((p) => ({ ...p, gain: montantPrime(p, jours, mois), base: p.calcul === "jour" ? `${jours} j × ${fmtJour(p.montant)}` : undefined }))
    .filter((p) => p.gain > 0);
  const ligne = (p: (typeof primes)[number], suffixe = ""): LigneBulletin => ({ cle: `prime:${p.code}`, libelle: `${p.libelle}${suffixe}`, baseTexte: p.base, base: p.montant, gain: p.gain });
  const soumises = primes.filter((p) => p.cnss);
  const horsCnssPrimes = primes.filter((p) => !p.cnss);
  gains.push(...soumises.map((p) => ligne(p, p.irpp ? "" : " (non imposable)")));
  // Complément de salaire (net convenu) : soumis à la CNSS et à l'IRPP.
  if (complement > 0) gains.push({ cle: "complement", libelle: "Complément de salaire", base: complement, gain: complement });
  const brut = gains.reduce((s, l) => s + (l.gain ?? 0), 0);
  const nonImposablesSoumises = soumises.filter((p) => !p.irpp).reduce((s, p) => s + p.gain, 0);
  const imposablesHorsCnss = horsCnssPrimes.filter((p) => p.irpp).reduce((s, p) => s + p.gain, 0);
  const horsCnss = horsCnssPrimes.reduce((s, p) => s + p.gain, 0);

  // Comme la CNSS et les bulletins réels : la retenue totale est arrondie sur le taux entier (9,68 %), puis le fonds en est détaché.
  // Arrondir les deux lignes séparément perdait un millime sur certains salaires (963,229 : 93,241 et non 93,240).
  const fondsBp = Math.min(bareme.fondsPerteEmploiBp, bareme.cnssSalarieBp);
  const fonds = appliquerTaux(brut, fondsBp);
  const cnss = appliquerTaux(brut, bareme.cnssSalarieBp) - fonds;
  const imposableMois = brut - v.panier - nonImposablesSoumises - cnss - fonds + imposablesHorsCnss;
  const annuel = imposableMois * 12;
  const fraisPro = Math.min(appliquerTaux(annuel, bareme.fraisProBp), bareme.fraisProPlafond);
  const enfants = Math.max(0, Math.min(Math.trunc(fiche.enfants) || 0, bareme.enfantsMax));
  const deductions = (fiche.chefFamille ? bareme.deductionChefFamille : 0) + enfants * bareme.deductionParEnfant;
  const revenuImposable = Math.max(0, annuel - fraisPro - deductions);
  const impot = impotAnnuel(revenuImposable, bareme);
  const irpp = arrondi(impot / 12);
  const exonere = bareme.cssSeuilExoneration !== null && revenuImposable <= bareme.cssSeuilExoneration;
  const css = exonere ? 0 : appliquerTaux(arrondi(revenuImposable / 12), bareme.cssBp);
  const net = brut - cnss - fonds - irpp - css + horsCnss;
  const netAPayer = net - v.avance;

  const fondsPatBp = Math.min(bareme.fondsPerteEmploiBp, bareme.cnssPatronaleBp);
  const fondsPatronal = appliquerTaux(brut, fondsPatBp);
  const cnssPatronale = appliquerTaux(brut, bareme.cnssPatronaleBp) - fondsPatronal;
  const accidentTravail = appliquerTaux(brut, taux.tauxAtBp);
  const tfp = appliquerTaux(brut, taux.tauxTfpBp);
  const foprolos = appliquerTaux(brut, taux.tauxFoprolosBp);
  const chargesPatronales = cnssPatronale + fondsPatronal + accidentTravail + tfp + foprolos;

  const lignes: LigneBulletin[] = [
    ...gains,
    { cle: "brut", libelle: "Salaire brut", gain: brut, total: true },
    { cle: "cnss", libelle: "CNSS", base: brut, tauxBp: bareme.cnssSalarieBp - fondsBp, retenue: cnss },
    ...(fondsBp > 0 ? [{ cle: "fonds", libelle: "Fonds d'assurance perte d'emploi", base: brut, tauxBp: fondsBp, retenue: fonds }] : []),
    { cle: "imposable", libelle: "Salaire imposable", gain: imposableMois, total: true },
    { cle: "irpp", libelle: "Impôt sur le revenu (IRPP)", retenue: irpp },
    { cle: "css", libelle: "Contribution sociale de solidarité", tauxBp: bareme.cssBp, retenue: css },
    ...horsCnssPrimes.map((p) => ligne(p, p.irpp ? " (hors CNSS)" : " (hors CNSS et IRPP)")),
    ...(v.avance > 0 ? [{ cle: "avance", libelle: "Avance ou prêt", retenue: v.avance }] : []),
  ];

  return {
    lignes,
    salaireBase,
    brut,
    cnss,
    fonds,
    imposableMois,
    annuel,
    fraisPro,
    deductions,
    revenuImposable,
    impotAnnuel: impot,
    irpp,
    css,
    net,
    avance: v.avance,
    netAPayer,
    horsCnss,
    cnssPatronale,
    fondsPatronal,
    accidentTravail,
    tfp,
    foprolos,
    chargesPatronales,
    coutEmployeur: brut + chargesPatronales,
  };
}

export type TotauxPaie = Pick<
  Bulletin,
  "brut" | "cnss" | "fonds" | "irpp" | "css" | "avance" | "netAPayer" | "cnssPatronale" | "fondsPatronal" | "accidentTravail" | "tfp" | "foprolos" | "chargesPatronales" | "coutEmployeur"
>;

const CLES_TOTAUX: (keyof TotauxPaie)[] = ["brut", "cnss", "fonds", "irpp", "css", "avance", "netAPayer", "cnssPatronale", "fondsPatronal", "accidentTravail", "tfp", "foprolos", "chargesPatronales", "coutEmployeur"];

/** Totaux d'une liste de bulletins (un mois, un trimestre…). */
export function totaliser(bulletins: TotauxPaie[]): TotauxPaie {
  const t = Object.fromEntries(CLES_TOTAUX.map((k) => [k, 0])) as TotauxPaie;
  for (const b of bulletins) for (const k of CLES_TOTAUX) t[k] += b[k] ?? 0;
  return t;
}

export interface AlertePaie {
  niveau: "ok" | "alerte";
  texte: string;
}

/** SMIG mensuel du régime du salarié (48 ou 40 heures), en millimes ; null quand le barème ne le connaît pas. */
export const smigDuRegime = (bareme: Bareme, regime: 40 | 48): number | null => (regime === 40 ? bareme.smigMensuel40h : bareme.smigMensuel48h);

/**
 * Contrôle SMIG d'un salarié à temps plein, régime de 48 ou de 40 heures : le salaire de base du mois complet, primes et indemnités
 * (transport, présence...) exclues. Avec un net convenu, le salaire versé est le salaire de base de la fiche plus le complément de
 * salaire (la ligne « Jours de présence » du bulletin) : le complément payé pour les jours du mois est ramené au mois complet.
 */
export function controleSmig(fiche: FicheSalarie, bareme: Bareme, mois?: { complement?: number; joursPayes: number }): boolean {
  const smig = smigDuRegime(bareme, fiche.regime);
  if (smig === null) return true;
  const complet = joursDuRegime(fiche.regime);
  const complement = mois?.complement && mois.joursPayes > 0 ? Math.round((mois.complement * complet) / mois.joursPayes) : 0;
  return fiche.base + complement >= smig;
}

/** Variation du net à payer d'un mois sur l'autre, en pour cent arrondi ; null sans mois précédent. */
export function variationNet(courant: number, precedent: number | null | undefined): number | null {
  if (!precedent) return null;
  return Math.round(((courant - precedent) / precedent) * 100);
}

/** Seuil d'alerte de la variation du net (point à valider par l'expert-comptable). */
export const SEUIL_VARIATION = 5;
