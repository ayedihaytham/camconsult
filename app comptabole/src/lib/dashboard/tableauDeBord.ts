import type { Collecte, Employe, Tache } from "@/types";
import { LIBELLE_NIVEAU, type NiveauDossier, type ResumeDossier } from "@/lib/dossier/portefeuille";
import { lienCollectesSociete } from "@/lib/societeContext";
import { attendLeCabinet, collectionLabel, daysBetween, isClosedCollection, isOpenTask, isOverdueCollection } from "./dashboardData";
import { exerciceDuJour, type ExerciceDuJour } from "./exercice";

/**
 * Modèle du Tableau de bord du cabinet (/tableau-de-bord), posé sur la table de l'accueil (docs/tableau-de-bord.md) : tout est dérivé des
 * données déjà chargées (portefeuille, collectes, tâches du bootstrap). Aucune requête par société ; la page ne fait qu'afficher ce modèle.
 */

export const NIVEAUX: NiveauDossier[] = ["retard", "action", "suivi", "calme"];

/** Libellés des filtres du casier (les états du portefeuille). */
export const LIBELLE_ETAT: Record<NiveauDossier, string> = LIBELLE_NIVEAU;

/** Ce qu'une collecte ouverte attend : le cabinet (retard, validation), le client (correction, saisie). */
export type EtatPli = "retard" | "valider" | "corriger" | "client";

/** Une collecte ouverte, rangée dans la case de son client comme un pli. */
export interface Pli {
  id: string;
  societeId: string;
  societe: string;
  libelle: string;
  etat: EtatPli;
  /** Retard : jours depuis l'échéance ; à valider : jours depuis la transmission ; à corriger : jours depuis le renvoi ; chez le
   * client : jours avant l'échéance. null quand la date manque. */
  jours: number | null;
  /** Pourquoi le pli est là, en quelques mots (« en retard de 12 jours »). */
  raison: string;
  chemin: string;
}

/** La case d'un client dans le casier. */
export interface CaseClient {
  societeId: string;
  nom: string;
  niveau: NiveauDossier;
  plis: Pli[];
  tachesOuvertes: number;
  /** Le plus grand retard de ses collectes, en jours (le cachet de la case) ; null sans retard. */
  pireRetard: number | null;
  chemin: string;
}

/** Une tâche ouverte, en fiche bristol. */
export interface Fiche {
  id: string;
  titre: string;
  societeId: string;
  societe: string;
  statut: "a_faire" | "en_cours";
  /** « À faire, modifiée il y a 3 jours ». */
  detail: string;
}

/** Une ligne du tableau des dossiers. */
export interface LigneDossier {
  societeId: string;
  nom: string;
  code: string;
  ville: string | null;
  niveau: NiveauDossier;
  chezClient: number;
  aValider: number;
  aCorriger: number;
  /** Le plus grand retard de ses collectes, en jours ; null sans retard. */
  pireRetard: number | null;
  prochaine: { libelle: string; echeance: string } | null;
  /** Collaborateurs affectés au dossier. */
  suivi: { id: string; nom: string; initiales: string }[];
  tachesOuvertes: number;
  chemin: string;
}

/** Tâches ouvertes du cabinet confiées à une personne de l'équipe. */
export interface ChargePersonne {
  id: string;
  nom: string;
  ouvertes: number;
}

export type MembreEquipe = Pick<Employe, "id" | "prenom" | "nom" | "societesAssignees"> & Partial<Pick<Employe, "statut">>;

export interface VueTableauDeBord {
  total: number;
  /** Dossiers en retard ou avec une collecte à valider ou à corriger. */
  aAgir: number;
  phrase: string;
  /** Nombre de dossiers par état. */
  compteurs: Record<NiveauDossier, number>;
  /** Les cases du casier : les dossiers qui ne sont pas à jour, le plus urgent d'abord. */
  cases: CaseClient[];
  /** Les dossiers à jour, rangés dans le tiroir du bas. */
  aJour: CaseClient[];
  /** Le parapheur : les collectes que le cabinet doit valider, puis celles renvoyées au client pour correction. */
  parapheur: Pli[];
  /** Collectes en retard, tous dossiers confondus. */
  retards: number;
  fiches: Fiche[];
  cloture: ExerciceDuJour;
  /** Le tableau des dossiers : tous les dossiers visibles, le plus urgent d'abord. */
  lignes: LigneDossier[];
  /** Charge de l'équipe (vue d'équipe seulement) : tâches ouvertes par personne, la plus chargée d'abord. */
  charge: ChargePersonne[];
  /** Collectes en retard qui n'ont pas déjà été relancées aujourd'hui. */
  aRelancer: string[];
}

/** « 2 chez le client, 1 à valider, 1 à corriger » ; « Aucune » sans collecte ouverte. */
export function circuitLigne(l: Pick<LigneDossier, "chezClient" | "aValider" | "aCorriger">): string {
  const parts = [l.chezClient && `${l.chezClient} chez le client`, l.aValider && `${l.aValider} à valider`, l.aCorriger && `${l.aCorriger} à corriger`].filter(Boolean);
  return parts.length ? parts.join(", ") : "Aucune";
}

const initialesDe = (prenom: string, nom: string) => `${prenom.trim().charAt(0)}${nom.trim().charAt(0)}`.toLocaleUpperCase("fr-FR");

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

export function phraseTableau(aAgir: number): string {
  if (aAgir === 0) return "Aucun dossier n'attend le cabinet.";
  return aAgir === 1 ? "Un dossier attend le cabinet." : `${aAgir} dossiers attendent le cabinet.`;
}

/** « aujourd'hui », « hier », « il y a 5 jours ». */
function ilYa(jours: number): string {
  if (jours <= 0) return "aujourd'hui";
  if (jours === 1) return "hier";
  return `il y a ${jours} jours`;
}

/** « aujourd'hui », « demain », « dans 5 jours ». */
export function delaiEcheance(jours: number): string {
  if (jours <= 0) return "aujourd'hui";
  if (jours === 1) return "demain";
  return `dans ${jours} jours`;
}

/** Jours écoulés depuis une date (ou un horodatage) ; null sans date. */
function joursDepuis(date: string | null, now: Date): number | null {
  return date ? Math.max(0, -daysBetween(date.slice(0, 10), now)) : null;
}

export function raisonPli(etat: EtatPli, jours: number | null): string {
  switch (etat) {
    case "retard":
      return jours === null ? "en retard" : `en retard de ${pluriel(jours, "jour")}`;
    case "valider":
      return jours === null ? "transmise par le client" : `transmise ${ilYa(jours)}`;
    case "corriger":
      return jours === null ? "renvoyée au client" : `renvoyée ${ilYa(jours)}`;
    case "client":
      return jours === null ? "chez le client, sans échéance" : `échéance ${delaiEcheance(jours)}`;
  }
}

const ORDRE_PLI: Record<EtatPli, number> = { retard: 0, valider: 1, corriger: 2, client: 3 };

/** Le pli d'une collecte ouverte ; null pour une collecte clôturée ou archivée. */
export function pliDeCollecte(c: Collecte, societe: string, now: Date): Pli | null {
  if (isClosedCollection(c)) return null;
  let etat: EtatPli;
  let jours: number | null;
  // Une collecte dont le client a transmis des tableaux attend le cabinet, même après son échéance : elle va à valider, pas en retard.
  if (attendLeCabinet(c)) {
    etat = "valider";
    jours = joursDepuis(c.transmisLe, now);
  } else if (isOverdueCollection(c, now)) {
    etat = "retard";
    jours = -daysBetween(c.echeance!, now);
  } else if (c.statut === "a_corriger") {
    etat = "corriger";
    jours = joursDepuis(c.majLe, now);
  } else {
    etat = "client";
    jours = c.echeance ? daysBetween(c.echeance, now) : null;
  }
  return { id: c.id, societeId: c.societeId, societe, libelle: collectionLabel(c), etat, jours, raison: raisonPli(etat, jours), chemin: `/collectes/${c.id}` };
}

/** Plis d'une case : retards les plus anciens, puis à valider, à corriger, et chez le client l'échéance la plus proche d'abord. */
function parUrgence(a: Pli, b: Pli): number {
  if (a.etat !== b.etat) return ORDRE_PLI[a.etat] - ORDRE_PLI[b.etat];
  const ja = a.jours ?? (a.etat === "client" ? Infinity : -1);
  const jb = b.jours ?? (b.etat === "client" ? Infinity : -1);
  return a.etat === "client" ? ja - jb : jb - ja;
}

export function construireTableauDeBord({
  dossiers,
  collectes,
  taches,
  employeId,
  equipe = [],
  now,
}: {
  /** Portefeuille des dossiers visibles (déjà filtré et trié par urgence). */
  dossiers: ResumeDossier[];
  collectes: Collecte[];
  taches: Tache[];
  /** Collaborateur connecté ; null pour l'administrateur, qui voit les tâches de l'équipe. */
  employeId: string | null;
  /** Collaborateurs du cabinet (colonne « Suivi par », charge de l'équipe). */
  equipe?: MembreEquipe[];
  now: Date;
}): VueTableauDeBord {
  const noms = new Map(dossiers.map((d) => [d.societe.id, d.societe.raisonSociale]));

  const plisPar = new Map<string, Pli[]>();
  for (const c of collectes) {
    const nom = noms.get(c.societeId);
    if (!nom) continue;
    const pli = pliDeCollecte(c, nom, now);
    if (!pli) continue;
    const liste = plisPar.get(c.societeId);
    if (liste) liste.push(pli);
    else plisPar.set(c.societeId, [pli]);
  }

  const toutes: CaseClient[] = dossiers.map((d) => {
    const plis = (plisPar.get(d.societe.id) ?? []).sort(parUrgence);
    const retards = plis.filter((p) => p.etat === "retard" && p.jours !== null).map((p) => p.jours!);
    return {
      societeId: d.societe.id,
      nom: d.societe.raisonSociale,
      niveau: d.niveau,
      plis,
      tachesOuvertes: d.tachesOuvertes,
      pireRetard: retards.length ? Math.max(...retards) : null,
      chemin: lienCollectesSociete(d.societe.id),
    };
  });

  // Le portefeuille est déjà rangé par état ; dans chaque état, le plus grand retard passe devant (tri stable).
  const rang = (n: NiveauDossier) => NIVEAUX.indexOf(n);
  const cases = toutes.filter((c) => c.niveau !== "calme").sort((a, b) => rang(a.niveau) - rang(b.niveau) || (b.pireRetard ?? -1) - (a.pireRetard ?? -1));
  const aJour = toutes.filter((c) => c.niveau === "calme");

  const compteurs = { retard: 0, action: 0, suivi: 0, calme: 0 } as Record<NiveauDossier, number>;
  for (const d of dossiers) compteurs[d.niveau] += 1;
  const aAgir = compteurs.retard + compteurs.action;

  const plis = toutes.flatMap((c) => c.plis);
  // Le parapheur : à valider (la plus ancienne transmission d'abord), puis à corriger (le plus ancien renvoi d'abord).
  const parapheur = plis.filter((p) => p.etat === "valider" || p.etat === "corriger").sort((a, b) => ORDRE_PLI[a.etat] - ORDRE_PLI[b.etat] || (b.jours ?? -1) - (a.jours ?? -1));

  const fiches: Fiche[] = taches
    .filter((t) => isOpenTask(t) && noms.has(t.societeId) && (employeId ? t.assigneId === employeId : true))
    .sort((a, b) => b.majLe.localeCompare(a.majLe))
    .map((t) => {
      const statut = t.statut === "en_cours" ? "en_cours" : "a_faire";
      const jours = joursDepuis(t.majLe, now);
      return {
        id: t.id,
        titre: t.titre,
        societeId: t.societeId,
        societe: noms.get(t.societeId) ?? "",
        statut,
        detail: `${statut === "en_cours" ? "En cours" : "À faire"}${jours === null ? "" : `, modifiée ${ilYa(jours)}`}`,
      };
    });

  const pire = new Map(toutes.map((c) => [c.societeId, c.pireRetard]));
  const lignes: LigneDossier[] = dossiers.map((d) => ({
    societeId: d.societe.id,
    nom: d.societe.raisonSociale,
    code: d.societe.code,
    ville: d.societe.ville?.trim() || null,
    niveau: d.niveau,
    chezClient: d.chezClient,
    aValider: d.aValider,
    aCorriger: d.aCorriger,
    pireRetard: pire.get(d.societe.id) ?? null,
    prochaine: d.prochaine ? { libelle: d.prochaine.libelle, echeance: d.prochaine.echeance } : null,
    suivi: equipe.filter((e) => e.societesAssignees?.includes(d.societe.id)).map((e) => ({ id: e.id, nom: `${e.prenom} ${e.nom}`.trim(), initiales: initialesDe(e.prenom, e.nom) })),
    tachesOuvertes: d.tachesOuvertes,
    chemin: lienCollectesSociete(d.societe.id),
  }));
  // Même ordre que les cartes : par état, puis le plus grand retard d'abord (tri stable pour le reste).
  lignes.sort((a, b) => rang(a.niveau) - rang(b.niveau) || (b.pireRetard ?? -1) - (a.pireRetard ?? -1));

  const ouvertesEquipe = taches.filter((t) => isOpenTask(t) && t.origine !== "societe" && noms.has(t.societeId));
  const charge: ChargePersonne[] = employeId
    ? []
    : equipe
        .map((e) => ({ id: e.id, nom: `${e.prenom} ${e.nom}`.trim(), actif: e.statut !== "inactif", ouvertes: ouvertesEquipe.filter((t) => t.assigneId === e.id).length }))
        // Un compte inactif ne reste que s'il porte encore une tâche ouverte (à réattribuer).
        .filter((e) => e.actif || e.ouvertes > 0)
        .map(({ id, nom, ouvertes }) => ({ id, nom, ouvertes }))
        .sort((a, b) => b.ouvertes - a.ouvertes || a.nom.localeCompare(b.nom, "fr"));

  const aujourdhui = now.toLocaleDateString("sv-SE");
  const aRelancer = collectes
    .filter((c) => noms.has(c.societeId) && (c.statut === "brouillon" || c.statut === "a_corriger") && isOverdueCollection(c, now) && c.derniereRelanceLe?.slice(0, 10) !== aujourdhui)
    .map((c) => c.id);

  return {
    total: dossiers.length,
    aAgir,
    phrase: phraseTableau(aAgir),
    compteurs,
    cases,
    aJour,
    parapheur,
    retards: plis.filter((p) => p.etat === "retard").length,
    fiches,
    cloture: exerciceDuJour(now),
    lignes,
    charge,
    aRelancer,
  };
}
