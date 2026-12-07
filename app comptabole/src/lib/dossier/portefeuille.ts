import type { Collecte, Societe, Tache } from "@/types";
import {
  collectionLabel,
  collectionProgress,
  daysBetween,
  isClosedCollection,
  isOpenTask,
  isOverdueCollection,
} from "@/lib/dashboard/dashboardData";

/**
 * Vue « portefeuille » du cabinet : une ligne par dossier client, calculée à partir des données déjà chargées (sociétés et tâches du
 * bootstrap, liste des collectes) — jamais une requête par société.
 */

export type NiveauDossier = "retard" | "action" | "suivi" | "calme";

export interface ResumeDossier {
  societe: Societe;
  /** Collectes non clôturées (ni validées ni archivées). */
  ouvertes: number;
  chezClient: number;
  aValider: number;
  aCorriger: number;
  enRetard: number;
  tachesOuvertes: number;
  prochaine: { id: string; libelle: string; echeance: string; jours: number } | null;
  /** Dernière modification connue (collecte ou tâche), ISO. */
  derniereActivite: string | null;
  niveau: NiveauDossier;
}

const ORDRE_NIVEAU: Record<NiveauDossier, number> = { retard: 0, action: 1, suivi: 2, calme: 3 };

function niveauDe(r: Pick<ResumeDossier, "enRetard" | "aValider" | "aCorriger" | "ouvertes" | "tachesOuvertes">): NiveauDossier {
  if (r.enRetard > 0) return "retard";
  if (r.aValider > 0 || r.aCorriger > 0) return "action";
  if (r.ouvertes > 0 || r.tachesOuvertes > 0) return "suivi";
  return "calme";
}

const plusRecent = (a: string | null, b: string | null) => (!a ? b : !b ? a : a > b ? a : b);

export function resumerDossier(societe: Societe, collectes: Collecte[], taches: Tache[], now: Date): ResumeDossier {
  const siennes = collectes.filter((c) => c.societeId === societe.id && c.statut !== "archive");
  const ouvertes = siennes.filter((c) => !isClosedCollection(c));
  const tachesOuvertes = taches.filter((t) => t.societeId === societe.id && isOpenTask(t)).length;

  const aVenir = ouvertes
    .filter((c) => c.echeance)
    .map((c) => ({ id: c.id, libelle: collectionLabel(c), echeance: c.echeance!, jours: daysBetween(c.echeance!, now) }))
    .sort((a, b) => a.echeance.localeCompare(b.echeance));

  let derniere: string | null = null;
  for (const c of siennes) derniere = plusRecent(derniere, c.majLe);
  for (const t of taches) if (t.societeId === societe.id) derniere = plusRecent(derniere, t.majLe);

  const base = {
    societe,
    ouvertes: ouvertes.length,
    chezClient: ouvertes.filter((c) => c.statut === "brouillon").length,
    aValider: ouvertes.filter((c) => c.statut === "transmis").length,
    aCorriger: ouvertes.filter((c) => c.statut === "a_corriger").length,
    enRetard: ouvertes.filter((c) => isOverdueCollection(c, now)).length,
    tachesOuvertes,
    prochaine: aVenir[0] ?? null,
    derniereActivite: derniere,
  };
  return { ...base, niveau: niveauDe(base) };
}

/** Tous les dossiers visibles, les plus urgents d'abord, puis par nom. */
export function construirePortefeuille(societes: Societe[], collectes: Collecte[], taches: Tache[], now: Date): ResumeDossier[] {
  return societes
    .map((s) => resumerDossier(s, collectes, taches, now))
    .sort(
      (a, b) =>
        ORDRE_NIVEAU[a.niveau] - ORDRE_NIVEAU[b.niveau] ||
        b.enRetard - a.enRetard ||
        b.aValider + b.aCorriger - (a.aValider + a.aCorriger) ||
        a.societe.raisonSociale.localeCompare(b.societe.raisonSociale, "fr"),
    );
}

export const LIBELLE_NIVEAU: Record<NiveauDossier, string> = {
  retard: "En retard",
  action: "À traiter",
  suivi: "En cours",
  calme: "À jour",
};

/** Une chose à faire dans un dossier, pour sa vue d'ensemble. */
export interface ActionDossier {
  id: string;
  type: "retard" | "valider" | "corriger" | "tache";
  titre: string;
  detail: string;
  /** Adresse dans l'espace du dossier. */
  chemin: string;
  date: string | null;
}

/** L'action que demande une collecte au cabinet (retard, validation, correction), ou rien. */
function actionCollecte(c: Collecte, now: Date): ActionDossier | null {
  const libelle = collectionLabel(c);
  const chemin = `/dossiers/${c.societeId}/collectes/${c.id}`;
  if (isOverdueCollection(c, now)) {
    const jours = -daysBetween(c.echeance!, now);
    return { id: `r-${c.id}`, type: "retard", titre: `Collecte ${libelle} en retard`, detail: `Échéance dépassée de ${jours} jour${jours > 1 ? "s" : ""}`, chemin, date: c.echeance };
  }
  if (c.statut === "transmis") {
    const p = collectionProgress(c);
    return { id: `v-${c.id}`, type: "valider", titre: `Collecte ${libelle} à valider`, detail: p === null ? "Transmise par le client" : `Transmise par le client · ${p} %`, chemin, date: c.transmisLe };
  }
  if (c.statut === "a_corriger") return { id: `c-${c.id}`, type: "corriger", titre: `Collecte ${libelle} à corriger`, detail: "Renvoyée au client pour correction", chemin, date: c.majLe };
  return null;
}

const ORDRE_ACTION = { retard: 0, valider: 1, corriger: 2, tache: 3 } as const;
const parUrgence = (a: ActionDossier, b: ActionDossier) => ORDRE_ACTION[a.type] - ORDRE_ACTION[b.type] || (a.date ?? "").localeCompare(b.date ?? "");

/** Les choses à faire d'un dossier, les plus urgentes d'abord : collectes en retard, à valider, à corriger, puis tâches ouvertes. */
export function actionsDossier(societeId: string, collectes: Collecte[], taches: Tache[], now: Date): ActionDossier[] {
  const actions: ActionDossier[] = [];
  for (const c of collectes) {
    if (c.societeId !== societeId || isClosedCollection(c)) continue;
    const a = actionCollecte(c, now);
    if (a) actions.push(a);
  }
  actions.sort(parUrgence);
  for (const t of taches.filter((t) => t.societeId === societeId && isOpenTask(t)).sort((a, b) => b.majLe.localeCompare(a.majLe))) {
    actions.push({ id: `t-${t.id}`, type: "tache", titre: t.titre, detail: t.statut === "en_cours" ? "Tâche en cours" : "Tâche à faire", chemin: "/taches", date: t.majLe });
  }
  return actions;
}

export interface ActionCabinet extends ActionDossier {
  societe: Societe;
}

/** File de travail du cabinet : les collectes qui attendent une action, tous dossiers visibles confondus, les plus urgentes d'abord. */
export function fileCabinet(societes: Societe[], collectes: Collecte[], now: Date): ActionCabinet[] {
  const parId = new Map(societes.map((s) => [s.id, s]));
  const file: ActionCabinet[] = [];
  for (const c of collectes) {
    const societe = parId.get(c.societeId);
    if (!societe || isClosedCollection(c)) continue;
    const a = actionCollecte(c, now);
    if (a) file.push({ ...a, societe });
  }
  return file.sort(parUrgence);
}

/** Collectes d'un dossier regroupées par année de période (la plus récente d'abord), archivées exclues. */
export function collectesParAnnee(societeId: string, collectes: Collecte[]): Array<{ annee: string; collectes: Collecte[] }> {
  const groupes = new Map<string, Collecte[]>();
  for (const c of collectes) {
    if (c.societeId !== societeId || c.statut === "archive") continue;
    const annee = (c.periode.match(/\b(20\d{2})\b/)?.[1] ?? c.creeLe.slice(0, 4)) || "—";
    groupes.set(annee, [...(groupes.get(annee) ?? []), c]);
  }
  return [...groupes.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([annee, liste]) => ({ annee, collectes: liste.sort((a, b) => (b.echeance ?? b.creeLe).localeCompare(a.echeance ?? a.creeLe)) }));
}
