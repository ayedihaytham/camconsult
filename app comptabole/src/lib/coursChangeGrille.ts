import { moyenneAnnee, type CoursCollé } from "@/lib/coursChange";
import type { CoursChange, DeviseChange } from "@/types";

/*
 * Cours de change, « la grille » (docs/cours-change-grille.md) : l'année en une feuille, devises en lignes et mois en colonnes. Une case se
 * tape directement ; seules les cases changées partent au serveur, d'un seul enregistrement.
 */

export const cleCase = (devise: string, mois: number) => `${devise}:${mois}`;

const nf = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 4, maximumFractionDigits: 6, useGrouping: false });
/** Un cours à la française, quatre décimales au moins (« 3,3167 ») ; vide sans cours. */
export const texteCours = (n: number | null | undefined) => (n == null ? "" : nf.format(n));

/** Une case lue : vide (pas de cours), un cours positif, ou illisible. */
export function lireCours(t: string): number | null | "invalide" {
  const v = t.trim();
  if (!v) return null;
  const n = Number(v.replace(/[\s  ]/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : "invalide";
}

/** Les cases d'une année telles qu'enregistrées, prêtes à être tapées. */
export function casesDeLAnnee(cours: CoursChange[], annee: number): Record<string, string> {
  const r: Record<string, string> = {};
  for (const c of cours) if (c.annee === annee) r[cleCase(c.devise, c.mois)] = texteCours(c.cours);
  return r;
}

/** Ce qui a changé par rapport à l'enregistré (un cours effacé part à null), et le nombre de cases illisibles. */
export function changements(saisie: Record<string, string>, cours: CoursChange[], annee: number, devises: string[]) {
  const avant = new Map(cours.filter((c) => c.annee === annee).map((c) => [cleCase(c.devise, c.mois), c.cours]));
  const liste: { devise: string; mois: number; cours: number | null }[] = [];
  const modifiees = new Set<string>();
  let invalides = 0;
  for (const devise of devises)
    for (let mois = 1; mois <= 12; mois++) {
      const k = cleCase(devise, mois);
      if (!(k in saisie)) continue;
      const v = lireCours(saisie[k]);
      if (v === "invalide") {
        invalides++;
        modifiees.add(k);
        continue;
      }
      const ancien = avant.get(k) ?? null;
      if (v === ancien || (v !== null && ancien !== null && Math.abs(v - ancien) < 1e-9)) continue;
      liste.push({ devise, mois, cours: v });
      modifiees.add(k);
    }
  return { liste, invalides, modifiees };
}

/** Évolution de la moyenne d'une année sur la précédente, en % à une décimale ; null sans les deux moyennes. */
export function evolution(cours: CoursChange[], devise: string, annee: number): number | null {
  const m = moyenneAnnee(cours, devise, annee);
  const avant = moyenneAnnee(cours, devise, annee - 1);
  if (m === undefined || !avant) return null;
  return Math.round(((m - avant) / avant) * 1000) / 10;
}

/** Mois dont la moyenne est attendue : tous pour une année passée, les mois terminés pour l'année en cours, aucun pour une année future. */
export function moisAttendus(annee: number, aujourdhui = new Date()): number {
  const courante = aujourdhui.getFullYear();
  if (annee < courante) return 12;
  if (annee > courante) return 0;
  return aujourdhui.getMonth();
}

/** Les devises d'un tableau : toutes en dinars ; en dollars, toutes sauf le dollar. */
export const devisesDuTableau = (devises: DeviseChange[], base: "TND" | "USD") => (base === "TND" ? devises : devises.filter((d) => d.code !== "USD"));

/** Années proposées : de la plus ancienne qui a des cours jusqu'à l'année prochaine (pour saisir à l'avance). */
export function bornesAnnees(cours: CoursChange[], aujourdhui = new Date()): { min: number; max: number } {
  const courante = aujourdhui.getFullYear();
  const min = cours.reduce((m, c) => Math.min(m, c.annee), courante);
  return { min, max: courante + 1 };
}

/** Code d'une nouvelle devise : trois lettres, pas déjà suivie, pas le dinar. */
export function erreurCodeDevise(code: string, existantes: string[]): string {
  const c = code.trim().toUpperCase();
  if (!c) return "";
  if (!/^[A-Z]{3}$/.test(c)) return "Code sur 3 lettres (ex. CHF).";
  if (c === "TND") return "Le dinar est la monnaie de référence.";
  if (existantes.includes(c)) return `${c} est déjà suivie.`;
  return "";
}

/** Aperçu d'un tableau collé : par mois, les cours qui seront écrits. */
export function apercuColle(cours: CoursCollé[]): { annee: number; mois: number; cours: CoursCollé[] }[] {
  const par = new Map<string, { annee: number; mois: number; cours: CoursCollé[] }>();
  for (const c of cours) {
    const k = `${c.annee}-${String(c.mois).padStart(2, "0")}`;
    const g = par.get(k) ?? { annee: c.annee, mois: c.mois, cours: [] };
    g.cours.push(c);
    par.set(k, g);
  }
  return [...par.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, g]) => g);
}
