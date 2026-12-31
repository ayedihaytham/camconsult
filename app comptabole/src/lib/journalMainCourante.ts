import { TAB_BY_KEY } from "@/lib/collecte/tabs";
import type { JournalEntry } from "@/store/journal";

/*
 * Journal, « la main courante » (docs/journal-main-courante.md) : règles pures de l'écran. Les jours du plus récent au plus ancien,
 * un geste par ligne ; les gestes sensibles (accès, suppressions, réinitialisations, double authentification retirée) marqués.
 */

export type FiltreJournal = "aujourdhui" | "sensibles";

export const LIBELLE_ACTION: Record<string, string> = {
  creation: "Création",
  modification: "Modification",
  suppression: "Suppression",
  duplication: "Duplication",
  connexion: "Connexion",
  deconnexion: "Déconnexion",
  reinitialisation: "Réinitialisation",
  import: "Import",
  acces: "Accès",
};
export const libelleAction = (a: string) => LIBELLE_ACTION[a] ?? a;

export const LIBELLE_SUJET: Record<string, string> = {
  compte: "Comptes et accès",
  societe: "Sociétés",
  employe: "Équipe",
  employe_societe: "Accès des clients",
  tache: "Tâches",
  collecte: "Collectes",
  bordereau: "Bordereaux",
  stock: "Stock",
  balance: "Balances",
  dossier: "Dossiers",
  fichier: "Fichiers",
  message: "Messages",
  donnees: "Données",
  facture: "Factures",
  honoraires: "Honoraires",
  paie: "Paie",
  cabinet: "Cabinet",
  souche_cheque: "Souche de chèques",
  "suivi bancaire": "Banque",
  banque: "Banque",
  "suivi fournisseur": "Fournisseurs",
  suivi_devise: "Suivi devise",
  etat_swift: "État SWIFT",
  cours_change: "Cours de change",
};
export const libelleSujet = (e: string) => LIBELLE_SUJET[e] ?? e;

/** Codes internes que le serveur a écrits dans des libellés, remplacés à la lecture (le journal ne se réécrit pas). */
const CODES: Record<string, string> = {
  remise_cheque: "Remise de chèques",
  remise_traite: "Remise de traites",
  en_cours: "En cours",
  a_faire: "À faire",
};
export function libelleElement(e: Pick<JournalEntry, "entity" | "label">): string {
  const texte = e.entity === "bordereau" ? e.label.replace(/^virement\b/, "Ordre de virement") : e.label;
  return texte
    .replace(/[a-z]+(?:_[a-z]+)+/g, (code) => CODES[code] ?? TAB_BY_KEY[code]?.label ?? code)
    .replace(/\s*\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/gi, "")
    .trim();
}

export const nomAuteur = (e: Pick<JournalEntry, "actor">) => e.actor || "Système";

export const estConnexion = (e: Pick<JournalEntry, "action">) => e.action === "connexion" || e.action === "deconnexion";

/** Ce qu'un administrateur veut relire : accès, suppressions, réinitialisations, double authentification retirée, compte désactivé. */
export function sensible(e: Pick<JournalEntry, "action" | "label">): boolean {
  return ["suppression", "reinitialisation", "acces"].includes(e.action) || /double authentification retir|désactiv|réinitialis/i.test(e.label);
}

const deux = (n: number) => String(n).padStart(2, "0");
/** Le jour (AAAA-MM-JJ) d'une entrée, à l'heure de l'ordinateur. */
export function jourDe(at: string): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
}
export const aujourdhui = () => jourDe(new Date().toISOString());

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");

export interface FiltresJournal {
  q: string;
  filtre: FiltreJournal | null;
  /** Masquer connexions et déconnexions ; le filtre « sensibles » les montre de toute façon s'il en a. */
  sansConnexions: boolean;
}
export function garde(e: JournalEntry, f: FiltresJournal, jour = aujourdhui()): boolean {
  if (f.filtre === "sensibles" && !sensible(e)) return false;
  if (f.filtre === "aujourdhui" && jourDe(e.at) !== jour) return false;
  if (f.sansConnexions && f.filtre !== "sensibles" && estConnexion(e)) return false;
  const t = sansAccents(f.q.trim());
  return !t || sansAccents(`${e.actor} ${e.label} ${libelleElement(e)} ${libelleAction(e.action)} ${libelleSujet(e.entity)}`).includes(t);
}

export interface CompteursJournal {
  /** Gestes du jour, connexions exclues. */
  aujourdhui: number;
  sensibles: number;
  /** Personnes qui ont agi aujourd'hui (le système exclu). */
  personnes: number;
}
export function compteurs(entries: JournalEntry[], jour = aujourdhui()): CompteursJournal {
  const auj = entries.filter((e) => jourDe(e.at) === jour);
  return {
    aujourdhui: auj.filter((e) => !estConnexion(e)).length,
    sensibles: entries.filter(sensible).length,
    personnes: new Set(auj.filter((e) => e.actor && e.actor !== "Système").map((e) => e.actor)).size,
  };
}

export interface JourJournal {
  jour: string;
  entrees: JournalEntry[];
}
/** Les jours du plus récent au plus ancien ; dans un jour, les gestes du plus récent au plus ancien. */
export function parJour(entries: JournalEntry[]): JourJournal[] {
  const par = new Map<string, JournalEntry[]>();
  for (const e of [...entries].sort((a, b) => b.at.localeCompare(a.at))) {
    const j = jourDe(e.at);
    par.set(j, [...(par.get(j) ?? []), e]);
  }
  return [...par.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([jour, entrees]) => ({ jour, entrees }));
}

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** « Aujourd'hui, lundi 14 décembre », « Hier, dimanche 13 décembre », « Samedi 12 décembre » (l'année quand elle diffère). */
export function nomJour(j: string, jour = aujourdhui()): string {
  const d = new Date(`${j}T12:00:00`);
  const veille = new Date(`${jour}T12:00:00`);
  veille.setDate(veille.getDate() - 1);
  const annee = j.slice(0, 4) !== jour.slice(0, 4) ? ` ${j.slice(0, 4)}` : "";
  const base = `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}${annee}`;
  if (j === jour) return `Aujourd'hui, ${base}`;
  if (j === jourDe(veille.toISOString())) return `Hier, ${base}`;
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/** Initiales d'un auteur pour son cachet : « Mohamed Ayedi » → « MA ». */
export const initiales = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0]?.toUpperCase() ?? "")
    .join("") || "?";
