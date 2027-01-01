import type { SyntheseStock } from "@/store/stock";
import type { Societe } from "@/types";
import { parCodeClient } from "@/lib/societes/ordre";

/* L'entrée du stock (docs/stock-fiches.md) : ce que la synthèse dit de chaque société. Règles pures, testées dans societes.test.ts. */

/** État des cours de change d'une société : « Saisi », « n à saisir », ou rien quand elle n'a aucun mouvement en devise. */
export function etatCours(ligne: Pick<SyntheseStock, "enDevise" | "coursManquants"> | undefined): { label: string; tone: "ok" | "warn" | "none" } {
  if (!ligne || ligne.enDevise === 0) return { label: "—", tone: "none" };
  if (ligne.coursManquants > 0) return { label: `${ligne.coursManquants} à saisir`, tone: "warn" };
  return { label: "Saisi", tone: "ok" };
}

export type FiltreStock = "toutes" | "avec" | "sans";
export type ColonneStock = "societe" | "mouvements" | "valeur" | "alertes" | "dernier" | "cours";

const ordreCours = (l: SyntheseStock | undefined) => {
  const t = etatCours(l).tone;
  return t === "warn" ? 2 : t === "ok" ? 1 : 0;
};

/** Sociétés affichées : recherche (nom, thème, RNE), filtre sur l'activité, puis tri par colonne. */
export function listerSocietes<T extends Pick<Societe, "id" | "raisonSociale" | "theme" | "rne">>(
  societes: T[],
  synthese: Record<string, SyntheseStock | undefined>,
  options: { recherche: string; filtre: FiltreStock; tri: ColonneStock; sens: 1 | -1 },
): T[] {
  const q = options.recherche.trim().toLowerCase();
  const liste = societes.filter((s) => {
    const n = synthese[s.id]?.mouvements ?? 0;
    if (options.filtre === "avec" && n === 0) return false;
    if (options.filtre === "sans" && n > 0) return false;
    return !q || `${s.raisonSociale} ${s.theme} ${s.rne} ${(s as { code?: string }).code ?? ""}`.toLowerCase().includes(q);
  });
  const valeur = (s: T): number | string => {
    const l = synthese[s.id];
    switch (options.tri) {
      case "mouvements": return l?.mouvements ?? 0;
      case "valeur": return l?.valeur ?? 0;
      case "alertes": return l?.alertes ?? 0;
      case "dernier": return l?.dernierLe ?? "";
      case "cours": return ordreCours(l);
      default: return s.raisonSociale;
    }
  };
  return [...liste].sort((a, b) => {
    const x = valeur(a);
    const y = valeur(b);
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "fr", { numeric: true });
    return c * options.sens || parCodeClient(a, b);
  });
}

/** « aujourd'hui », « hier », « il y a 5 jours »… sous la date du dernier mouvement. */
export function ilYA(iso: string, maintenant = new Date()): string {
  const jours = Math.floor((Date.UTC(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()) - Date.UTC(new Date(iso).getFullYear(), new Date(iso).getMonth(), new Date(iso).getDate())) / 86_400_000);
  if (jours <= 0) return "aujourd'hui";
  if (jours === 1) return "hier";
  if (jours < 31) return `il y a ${jours} jours`;
  const mois = Math.floor(jours / 30);
  return mois < 12 ? `il y a ${mois} mois` : `il y a ${Math.floor(mois / 12)} an${mois >= 24 ? "s" : ""}`;
}

/** « +200 u. », « +12,5 t » : quantité restante d'une société, signée. */
export function resteTexte(ligne: SyntheseStock | undefined): string {
  if (!ligne || ligne.reste === undefined) return "—";
  if (ligne.resteParUnite) return Object.entries(ligne.resteParUnite).map(([u, q]) => `${q.toLocaleString("fr-FR", { maximumFractionDigits: 3 })} ${u}`).join(" · ");
  const unite = ligne.resteUnite === "T" ? "t" : ligne.resteUnite === "KG" ? "kg" : ligne.resteUnite === "mixte" ? "(unités mixtes)" : "u.";
  const n = ligne.reste.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
  return `${ligne.reste > 0 ? "+" : ""}${n} ${unite}`;
}

/** Ce qu'il faut vérifier pour une société : cours à saisir d'abord, puis lots non soldés ; sinon tout est complet. */
export function aVerifier(ligne: SyntheseStock | undefined): { texte: string; ton: "warn" | "info" | "ok" | "vide" } {
  if (!ligne || ligne.mouvements === 0) return { texte: "Aucun lot", ton: "vide" };
  if (ligne.coursManquants > 0) return { texte: `${ligne.coursManquants} cours de change manquant${ligne.coursManquants > 1 ? "s" : ""}`, ton: "warn" };
  if (ligne.alertes > 0) return { texte: `${ligne.alertes} lot${ligne.alertes > 1 ? "s" : ""} non soldé${ligne.alertes > 1 ? "s" : ""}`, ton: "info" };
  return { texte: "Tout est complet", ton: "ok" };
}
