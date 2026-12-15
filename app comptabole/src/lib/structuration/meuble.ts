import type { Noeud } from "@/types";
import { anneeDuLibelle } from "@/lib/structurationMois";

/*
 * « Le meuble » (docs/structuration-meuble.md) : chaque dossier d'exercice d'une société (« Comptabilité générale 2026 ») est un meuble ;
 * ses dossiers sont les tiroirs ; un fichier est rangé au mois de son dépôt. Règles pures, sans React.
 */

/** Tiroirs où l'on attend des pièces chaque mois : un mois écoulé sans dépôt y est un trou. Juridique, Divers… n'ont pas de rythme. */
const MENSUELS = ["achat", "vente", "banque", "caisse", "cnss", "dmi"];
export function tiroirMensuel(libelle: string): boolean {
  const nom = sansAccents(libelle).toLowerCase().trim();
  return MENSUELS.some((m) => nom === m || nom.startsWith(`${m} `) || nom.startsWith(`${m}s`));
}

/**
 * Mois écoulés d'un exercice (janvier = 0) où un tiroir mensuel vide est un trou. On ne le dit que pour l'année en cours : les fichiers
 * sont datés de leur dépôt, et les pièces d'un exercice passé ont souvent été déposées l'année suivante.
 */
export function moisEcoules(annee: number | null, aujourdhui = new Date()): number {
  return annee === aujourdhui.getFullYear() ? aujourdhui.getMonth() : 0;
}

/**
 * Rangement dans un mois passé : un fichier déposé alors qu'un mois écoulé est choisi y est daté du dernier jour de ce mois
 * (aucun verrou sur les mois précédents, demande du cabinet du 15/12/2026). Mois en cours, à venir ou « Tout » : le jour du dépôt.
 */
export function rangementDuMois(annee: number | null, mois: number | null, aujourdhui = new Date()): { date: string; libelle: string } | undefined {
  if (annee === null || mois === null) return undefined;
  if (annee > aujourdhui.getFullYear() || (annee === aujourdhui.getFullYear() && mois >= aujourdhui.getMonth())) return undefined;
  const fin = new Date(annee, mois + 1, 0);
  const date = `${fin.getFullYear()}-${String(fin.getMonth() + 1).padStart(2, "0")}-${String(fin.getDate()).padStart(2, "0")}`;
  return { date, libelle: `${fin.toLocaleDateString("fr-FR", { month: "long" })} ${annee}` };
}

/** Les trous d'un tiroir : mois écoulés sans aucun dépôt, seulement pour un tiroir mensuel. */
export function moisSansPiece(libelle: string, comptes: number[], ecoules: number): number[] {
  if (!tiroirMensuel(libelle)) return [];
  return comptes.slice(0, ecoules).flatMap((n, m) => (n === 0 ? [m] : []));
}

/** Plaque du meuble : le libellé de l'exercice sans son année (« Comptabilité générale 2026 » → « Comptabilité générale »). */
export function plaqueExercice(libelle: string): string {
  return libelle.replace(/\s*\b20\d{2}\b\s*/, " ").trim() || libelle;
}

/** Un dossier sous la racine d'une société est un exercice s'il porte une année. */
export function estExercice(n: Noeud): boolean {
  return n.type === "dossier" && anneeDuLibelle(n.libelle) !== null;
}

/** Sigle d'un tiroir pour sa plaque (ACH, BQ, CS…). */
const SIGLES: Array<[RegExp, string]> = [
  [/^achat/, "ACH"], [/^vente/, "VTE"], [/^banque/, "BQ"], [/^caisse/, "CS"], [/^cnss/, "CNSS"], [/^credit|^leasing/, "CRD"],
  [/^immobilisation/, "IMM"], [/^divers/, "DIV"], [/^dmi/, "DMI"], [/^juridique/, "JUR"], [/^fiscal/, "FISC"], [/^social|^paie/, "SOC"], [/^tva/, "TVA"],
];
export function sigle(libelle: string): string {
  const nom = sansAccents(libelle).toLowerCase().trim();
  const trouve = SIGLES.find(([motif]) => motif.test(nom));
  if (trouve) return trouve[1];
  const mot = nom.replace(/^[^a-z0-9]+/, "").split(/[^a-z0-9]+/)[0] ?? "";
  return (mot.slice(0, 3) || "—").toUpperCase();
}

/** Ce que contient un tiroir, en une ligne. */
const CONTENUS: Array<[RegExp, string]> = [
  [/^achat/, "Factures fournisseurs"], [/^vente/, "Factures clients"], [/^banque/, "Relevés et avis bancaires"], [/^caisse/, "Brouillards de caisse"],
  [/^cnss/, "Déclarations sociales"], [/^dmi/, "Déclarations mensuelles"], [/^juridique/, "PV, statuts, contrats"], [/^divers/, "Le reste"],
];
export function contenuTiroir(libelle: string): string | null {
  const nom = sansAccents(libelle).toLowerCase().trim();
  return CONTENUS.find(([m]) => m.test(nom))?.[1] ?? null;
}

/** Recherche sans accents ni casse dans le libellé et la description. */
export function correspond(n: Noeud, recherche: string): boolean {
  const q = sansAccents(recherche).toLowerCase().trim();
  return q.length > 0 && sansAccents(`${n.libelle} ${n.description}`).toLowerCase().includes(q);
}

/** Les ancêtres d'un nœud, de la racine jusqu'à lui. */
export function cheminDe(id: string, parId: Map<string, Noeud>): Noeud[] {
  const sortie: Noeud[] = [];
  let n = parId.get(id);
  const vus = new Set<string>();
  while (n && !vus.has(n.id)) {
    vus.add(n.id);
    sortie.unshift(n);
    n = n.parentId ? parId.get(n.parentId) : undefined;
  }
  return sortie;
}

/** Identifiants d'un nœud et de tout ce qu'il contient. */
export function descendance(id: string, nodes: Noeud[]): string[] {
  const enfants = new Map<string, string[]>();
  for (const n of nodes) {
    if (!n.parentId) continue;
    const liste = enfants.get(n.parentId);
    if (liste) liste.push(n.id);
    else enfants.set(n.parentId, [n.id]);
  }
  const sortie = [id];
  for (let i = 0; i < sortie.length; i++) sortie.push(...(enfants.get(sortie[i]) ?? []));
  return sortie;
}

/** Nom d'un tiroir à l'affichage : capitale initiale, et les sigles (CNSS, DMI, TVA) en capitales. */
const ACRONYMES = ["cnss", "dmi", "tva", "rs", "irpp"];
export const majuscule = (s: string) => (ACRONYMES.includes(s.trim().toLowerCase()) ? s.toUpperCase() : s.charAt(0).toUpperCase() + s.slice(1));
function sansAccents(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}
