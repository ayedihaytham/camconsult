import { baremeApplicable, type Bareme } from "./baremes";
import { calculerBulletin, controleSmig, joursDuRegime, joursPayes, SEUIL_VARIATION, smigDuRegime, VARIABLES_VIDES, variationNet, type VariablesMois } from "./bulletin";
import { nomComplet, PARAMETRES_DEFAUT, primesDuSalarie, type BulletinFige, type DonneesBulletin, type DossierPaie, type Salarie } from "./donnees";
import { enDinars } from "./saisie";

/** Mois « AAAA-MM » voisin (décalage en mois). */
export function decalerMois(mois: string, n: number): string {
  const [a, m] = mois.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

const NOMS_MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** « décembre 2026 » (ou « décembre » sans l'année). */
export function libelleMois(mois: string, avecAnnee = true): string {
  const [a, m] = mois.split("-").map(Number);
  const nom = NOMS_MOIS[m - 1] ?? mois;
  return avecAnnee ? `${nom} ${a}` : nom;
}

export const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Le salarié fait partie de la paie du mois : entré au plus tard le dernier jour, pas sorti avant le premier. */
export function actifDansMois(s: Pick<Salarie, "dateEntree" | "dateSortie">, mois: string): boolean {
  const debut = `${mois}-01`;
  const fin = `${mois}-31`;
  if (s.dateEntree && s.dateEntree > fin) return false;
  if (s.dateSortie && s.dateSortie < debut) return false;
  return true;
}

/** Bulletin et identité du salarié tels qu'ils seront figés à la clôture. */
export function construireDonnees(
  s: Salarie,
  v: VariablesMois,
  bareme: Bareme,
  dossier: Pick<DossierPaie, "parametres"> & Partial<Pick<DossierPaie, "catalogue" | "primesChoisies" | "groupes">>,
): DonneesBulletin {
  const taux = dossier.parametres ?? PARAMETRES_DEFAUT;
  const primes = primesDuSalarie(s, dossier);
  const fiche = {
    base: s.base,
    transport: s.transport,
    primeFixe: s.primeFixe,
    enfants: s.enfants,
    chefFamille: s.chefFamille,
    regime: s.regime,
    etatCivil: s.etatCivil,
    ...(primes.length ? { primes } : {}),
    ...(s.netConvenu ? { netConvenu: s.netConvenu } : {}),
  };
  const variables: VariablesMois = { ...VARIABLES_VIDES, ...pick(v) };
  return {
    nom: nomComplet(s),
    fonction: s.fonction,
    cin: s.cin,
    cnssMatricule: s.cnssMatricule,
    cnssCle: s.cnssCle,
    dateEntree: s.dateEntree,
    banque: s.banque,
    rib: s.rib,
    fiche,
    variables,
    bareme: bareme.annee,
    bulletin: calculerBulletin(fiche, variables, bareme, taux),
  };
}

function pick(v: VariablesMois): VariablesMois {
  return {
    jours: v.jours,
    absences: v.absences,
    hsHeures: v.hsHeures,
    hsMontant: v.hsMontant,
    prime: v.prime,
    panier: v.panier,
    avance: v.avance,
    congesPris: v.congesPris,
  };
}

export interface LignePaie {
  salarieId: string;
  /** La fiche courante (absente si le salarié a été supprimé depuis la clôture). */
  salarie: Salarie | null;
  donnees: DonneesBulletin;
  /** Variables enregistrées pour ce mois (sinon : mois complet, sans variable). */
  variablesSaisies: boolean;
}

export interface MoisCalcule {
  bareme: Bareme | undefined;
  /** Mois clôturé : les bulletins figés, jamais recalculés. */
  fige: boolean;
  lignes: LignePaie[];
}

/** La paie du mois : les bulletins figés d'un mois clôturé, sinon le calcul avec les barèmes en vigueur. */
export function calculerMois(dossier: DossierPaie, mois: string, baremes: Bareme[]): MoisCalcule {
  const bareme = baremeApplicable(mois, baremes);
  const parId = new Map(dossier.salaries.map((s) => [s.id, s]));
  if (dossier.mois.statut === "cloture") {
    const lignes = dossier.bulletins
      .map((b) => ({ salarieId: b.salarieId, salarie: parId.get(b.salarieId) ?? null, donnees: b.donnees, variablesSaisies: true }))
      .sort((a, b) => a.donnees.nom.localeCompare(b.donnees.nom, "fr"));
    return { bareme, fige: true, lignes };
  }
  if (!bareme) return { bareme, fige: false, lignes: [] };
  const variables = new Map(dossier.variables.map((v) => [v.salarieId, v]));
  const lignes = dossier.salaries
    .filter((s) => actifDansMois(s, mois))
    .map((s) => {
      const v = variables.get(s.id);
      return { salarieId: s.id, salarie: s, donnees: construireDonnees(s, v ?? VARIABLES_VIDES, bareme, dossier), variablesSaisies: Boolean(v) };
    });
  return { bareme, fige: false, lignes };
}

export interface PointControle {
  salarieId: string;
  nom: string;
  type: "smig" | "variation" | "complement";
  texte: string;
  confirme: boolean;
}

export interface Controle {
  /** SMIG mensuel du régime de 48 heures (null : inconnu). */
  smig: number | null;
  /** SMIG mensuel du régime de 40 heures (null : inconnu). */
  smig40: number | null;
  sousSmig: number;
  identifiantsManquants: string[];
  points: PointControle[];
  /** Points non confirmés : la clôture attend. */
  aVoir: number;
}

/** Contrôles avant clôture : SMIG, n° CNSS et CIN (fichier de la CNSS), variation du net sur le mois précédent. */
export function controlerMois(m: MoisCalcule, precedent: BulletinFige[], confirmations: string[], moisPrecedent: string): Controle {
  const avant = new Map(precedent.map((b) => [b.salarieId, b.donnees.bulletin.netAPayer]));
  const points: PointControle[] = [];
  const identifiantsManquants: string[] = [];
  for (const l of m.lignes) {
    const d = l.donnees;
    if (m.bareme && !controleSmig(d.fiche, m.bareme, { complement: d.bulletin.complement, joursPayes: joursPayes(d.variables, joursDuRegime(d.fiche.regime)) })) {
      points.push({ salarieId: l.salarieId, nom: d.nom, type: "smig", texte: `salaire de base sous le SMIG (régime ${d.fiche.regime} h)`, confirme: confirmations.includes(l.salarieId) });
    }
    const b = d.bulletin;
    if (b.netConvenuMois !== undefined && b.complement === 0 && b.net > b.netConvenuMois) {
      points.push({
        salarieId: l.salarieId,
        nom: d.nom,
        type: "complement",
        texte: `complément à 0, le net (${enDinars(b.net)}) dépasse déjà le net convenu (${enDinars(b.netConvenuMois)})`,
        confirme: confirmations.includes(l.salarieId),
      });
    }
    if (d.cnssMatricule.length !== 8 || d.cnssCle.length !== 2 || d.cin.length !== 8) identifiantsManquants.push(d.nom);
    const variation = variationNet(d.bulletin.netAPayer, avant.get(l.salarieId));
    if (variation !== null && Math.abs(variation) > SEUIL_VARIATION) {
      const hs = d.variables.hsHeures ? ` (${d.variables.hsHeures} h supplémentaires)` : "";
      points.push({
        salarieId: l.salarieId,
        nom: d.nom,
        type: "variation",
        texte: `net ${variation > 0 ? "+" : ""}${variation} % sur ${libelleMois(moisPrecedent, false)}${hs}`,
        confirme: confirmations.includes(l.salarieId),
      });
    }
  }
  return {
    smig: m.bareme ? smigDuRegime(m.bareme, 48) : null,
    smig40: m.bareme ? smigDuRegime(m.bareme, 40) : null,
    sousSmig: points.filter((p) => p.type === "smig").length,
    identifiantsManquants,
    points,
    aVoir: points.filter((p) => !p.confirme).length,
  };
}
