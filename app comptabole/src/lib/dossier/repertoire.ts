import type { CaseClient } from "@/lib/dashboard/tableauDeBord";
import { LIBELLE_NIVEAU, type NiveauDossier, type ResumeDossier } from "@/lib/dossier/portefeuille";

/**
 * Le répertoire des dossiers (docs/dossiers-repertoire.md) : l'index des clients, à gauche de /dossiers et de chaque dossier ouvert.
 * Une entrée par client, dans l'ordre du tableau de bord (le plus urgent d'abord), rangée par urgence ou de A à Z. Calculé sur le casier
 * déjà construit (`construireCaseClient`), sans requête.
 */

export type TriRepertoire = "urgence" | "nom";

export interface EntreeRepertoire {
  societeId: string;
  nom: string;
  code: string;
  niveau: NiveauDossier;
  /** Le plus grand retard, en jours ; null sans retard. */
  retard: number | null;
  /** Ce qu'on dit du client en une ligne : sa collecte la plus pressante, sinon ses tâches. */
  phrase: string;
  /** Collectes que le cabinet doit traiter (en retard, à valider, à corriger). */
  aTraiter: number;
  ouvertes: number;
}

export interface GroupeRepertoire {
  titre: string;
  entrees: EntreeRepertoire[];
}

const ORDRE: NiveauDossier[] = ["retard", "action", "suivi", "calme"];
const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;
export const sansAccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");

export function entreesRepertoire(casier: CaseClient[], dossiers: ResumeDossier[]): EntreeRepertoire[] {
  const parId = new Map(dossiers.map((d) => [d.societe.id, d]));
  return casier.map((c) => {
    const pli = c.plis[0];
    const phrase = pli
      ? `${pli.libelle} : ${pli.raison}`
      : c.tachesOuvertes > 0
        ? pluriel(c.tachesOuvertes, "tâche ouverte", "tâches ouvertes")
        : "Rien d'attendu";
    return {
      societeId: c.societeId,
      nom: c.nom,
      code: parId.get(c.societeId)?.societe.code ?? "",
      niveau: c.niveau,
      retard: c.pireRetard,
      phrase,
      aTraiter: c.plis.filter((p) => p.etat !== "client").length,
      ouvertes: c.plis.length,
    };
  });
}

/** Les entrées filtrées (nom ou code, sans accents) et rangées : par état dans l'ordre d'urgence, ou par initiale. */
export function grouperRepertoire(entrees: EntreeRepertoire[], tri: TriRepertoire, recherche: string): GroupeRepertoire[] {
  const q = sansAccent(recherche.trim());
  const gardees = q ? entrees.filter((e) => sansAccent(`${e.nom} ${e.code}`).includes(q)) : entrees;
  if (tri === "urgence") {
    return ORDRE.map((n) => ({ titre: LIBELLE_NIVEAU[n], entrees: gardees.filter((e) => e.niveau === n) })).filter((g) => g.entrees.length > 0);
  }
  const triees = [...gardees].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const groupes: GroupeRepertoire[] = [];
  for (const e of triees) {
    const lettre = sansAccent(e.nom.charAt(0)).toLocaleUpperCase("fr") || "#";
    const dernier = groupes[groupes.length - 1];
    if (dernier?.titre === lettre) dernier.entrees.push(e);
    else groupes.push({ titre: lettre, entrees: [e] });
  }
  return groupes;
}
