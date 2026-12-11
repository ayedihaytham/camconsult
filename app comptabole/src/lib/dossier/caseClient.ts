import type { Collecte, Tache } from "@/types";
import type { ResumeDossier } from "@/lib/dossier/portefeuille";
import { collectionProgress } from "@/lib/dashboard/dashboardData";
import { construireTableauDeBord, type CaseClient, type Fiche, type Pli } from "@/lib/dashboard/tableauDeBord";

/**
 * Modèle de l'espace d'un dossier client, « la case du client » (docs/dossiers-repertoire.md) : la case du tableau de bord agrandie. Mêmes
 * règles que le casier du tableau de bord (plis, retards, parapheur, fiches), calculées sur les données déjà chargées, sans requête par
 * société. La page ne fait qu'afficher ce modèle.
 */

/** Un pli de la case, avec l'avancement de ses tableaux (null quand rien n'est demandé). */
export interface PliDossier extends Pli {
  avancement: number | null;
}

export interface VueCaseClient {
  /** Toutes les cases du casier, dans l'ordre du tableau de bord : le plus urgent d'abord, les dossiers à jour à la fin. */
  casier: CaseClient[];
  /** La case du dossier ouvert ; null s'il n'est pas dans le périmètre. */
  courante: CaseClient | null;
  /** Cases voisines dans l'ordre du casier (pour passer d'une case à l'autre sur mobile). */
  precedente: CaseClient | null;
  suivante: CaseClient | null;
  /** Les collectes ouvertes du dossier : retards, à valider, à corriger, puis chez le client (échéance la plus proche d'abord). */
  plis: PliDossier[];
  /** Ce que le cabinet doit traiter : les plis en retard, à valider ou à corriger. */
  parapheur: PliDossier[];
  /** Les tâches ouvertes du dossier, toutes personnes confondues, la plus récemment modifiée d'abord. */
  fiches: Fiche[];
}

export function construireCaseClient({
  dossiers,
  collectes,
  taches,
  societeId,
  now,
}: {
  /** Portefeuille des dossiers visibles (déjà filtré par périmètre). */
  dossiers: ResumeDossier[];
  collectes: Collecte[];
  taches: Tache[];
  societeId: string;
  now: Date;
}): VueCaseClient {
  const tableau = construireTableauDeBord({ dossiers, collectes, taches, employeId: null, now });
  const casier = [...tableau.cases, ...tableau.aJour];
  const rang = casier.findIndex((c) => c.societeId === societeId);
  const courante = rang >= 0 ? casier[rang] : null;

  const parId = new Map(collectes.map((c) => [c.id, c]));
  const plis: PliDossier[] = (courante?.plis ?? []).map((p) => {
    const c = parId.get(p.id);
    return { ...p, avancement: c ? collectionProgress(c) : null };
  });

  return {
    casier,
    courante,
    precedente: rang > 0 ? casier[rang - 1] : null,
    suivante: rang >= 0 && rang < casier.length - 1 ? casier[rang + 1] : null,
    plis,
    parapheur: plis.filter((p) => p.etat !== "client"),
    fiches: tableau.fiches.filter((f) => f.societeId === societeId),
  };
}
