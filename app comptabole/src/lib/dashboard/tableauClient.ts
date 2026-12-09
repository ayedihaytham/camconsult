import type { Collecte } from "@/types";
import {
  collectionLabel,
  daysBetween,
  isClosedCollection,
  isOverdueCollection,
} from "./dashboardData";

/**
 * Modèle de l'accueil d'un compte de société (« / » pour societe_employe), posé sur la table de l'accueil (docs/tableau-de-bord.md) :
 * ce que le cabinet attend du client, d'après la liste des collectes de sa société (déjà limitée par le serveur) et les messages non lus.
 */

export type TonCollecte =
  "retard" | "reprendre" | "completer" | "transmise" | "validee";

export const LIBELLE_TON: Record<TonCollecte, string> = {
  retard: "En retard",
  reprendre: "À reprendre",
  completer: "À compléter",
  transmise: "Transmise",
  validee: "Validée",
};

export interface CollecteClient {
  id: string;
  libelle: string;
  ton: TonCollecte;
  /** Retard : jours depuis l'échéance ; à compléter : jours avant l'échéance ; null sinon. */
  jours: number | null;
  piecesDemandees: number;
  /** « Le cabinet vous l'a renvoyée pour correction. », « Échéance dans 5 jours. » */
  detail: string;
  /** Pour l'historique : « Validée le 3 oct. », « Transmise le 12 nov. », sinon le détail. */
  quand: string;
  chemin: string;
}

export interface VueTableauClient {
  phrase: string;
  /** La collecte qui attend le client, la plus urgente ; null quand rien ne l'attend. */
  principale: CollecteClient | null;
  /** Les autres collectes qui attendent le client. */
  autres: CollecteClient[];
  /** Pièces demandées dans les collectes encore chez le client. */
  pieces: { total: number; chemin: string | null };
  /** Collectes transmises, en cours d'examen au cabinet. */
  enExamen: number;
  nonLus: number;
  /** Les collectes de l'année et des précédentes, la plus récente d'abord (douze au plus). */
  historique: CollecteClient[];
}

const jourCourt = (iso: string) =>
  new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(
    "fr-FR",
    { day: "numeric", month: "short" },
  );

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) =>
  `${n} ${n > 1 ? motPluriel : mot}`;

export function tonCollecte(c: Collecte, now: Date): TonCollecte {
  if (c.statut === "valide" || c.statut === "archive") return "validee";
  if (c.statut === "transmis") return "transmise";
  if (c.statut === "a_corriger") return "reprendre";
  return isOverdueCollection(c, now) ? "retard" : "completer";
}

function versClient(c: Collecte, now: Date): CollecteClient {
  const ton = tonCollecte(c, now);
  const jours =
    ton === "retard"
      ? -daysBetween(c.echeance!, now)
      : ton === "completer" && c.echeance
        ? daysBetween(c.echeance, now)
        : null;
  const detail =
    ton === "reprendre"
      ? "Le cabinet vous l'a renvoyée pour correction."
      : ton === "retard"
        ? `Échéance dépassée de ${pluriel(jours ?? 0, "jour")}.`
        : ton === "completer"
          ? jours === null
            ? "Sans échéance."
            : jours <= 0
              ? "Échéance aujourd'hui."
              : `Échéance dans ${pluriel(jours, "jour")}.`
          : ton === "transmise"
            ? "En cours d'examen au cabinet."
            : "Validée par le cabinet.";
  const quand =
    ton === "validee" && c.valideLe
      ? `Validée le ${jourCourt(c.valideLe)}`
      : ton === "transmise" && c.transmisLe
        ? `Transmise le ${jourCourt(c.transmisLe)}`
        : ton === "reprendre"
          ? "Renvoyée pour correction"
          : ton === "validee"
            ? "Validée par le cabinet"
            : ton === "transmise"
              ? "En cours d'examen"
              : detail.replace(/\.$/, "");
  return {
    id: c.id,
    libelle: collectionLabel(c),
    ton,
    jours,
    piecesDemandees: c.piecesDemandees ?? 0,
    detail,
    quand,
    chemin: `/collectes/${c.id}`,
  };
}

const ORDRE: Record<TonCollecte, number> = {
  reprendre: 0,
  retard: 1,
  completer: 2,
  transmise: 3,
  validee: 4,
};

export function construireTableauClient({
  collectes,
  nonLus,
  now,
}: {
  collectes: Collecte[];
  nonLus: number;
  now: Date;
}): VueTableauClient {
  const visibles = collectes.filter((c) => c.statut !== "archive");
  const chezClient = visibles
    .filter(
      (c) =>
        !isClosedCollection(c) &&
        (c.statut === "brouillon" || c.statut === "a_corriger"),
    )
    .map((c) => versClient(c, now))
    .sort(
      (a, b) =>
        ORDRE[a.ton] - ORDRE[b.ton] ||
        (a.ton === "retard"
          ? (b.jours ?? 0) - (a.jours ?? 0)
          : (a.jours ?? Infinity) - (b.jours ?? Infinity)),
    );
  const avecPieces = chezClient.find((c) => c.piecesDemandees > 0) ?? null;
  const historique = [...visibles]
    .sort((a, b) => b.creeLe.localeCompare(a.creeLe))
    .slice(0, 12)
    .map((c) => versClient(c, now));
  const enExamen = visibles.filter((c) => c.statut === "transmis").length;
  const phrase =
    chezClient.length === 0
      ? enExamen > 0
        ? "Rien ne vous attend : le cabinet examine ce que vous avez transmis."
        : "Rien ne vous attend pour l'instant."
      : chezClient.length === 1
        ? "Une collecte attend votre réponse. Le reste est entre les mains du cabinet."
        : `${chezClient.length} collectes attendent votre réponse.`;
  return {
    phrase,
    principale: chezClient[0] ?? null,
    autres: chezClient.slice(1),
    pieces: {
      total: chezClient.reduce((n, c) => n + c.piecesDemandees, 0),
      chemin: avecPieces?.chemin ?? null,
    },
    enExamen,
    nonLus,
    historique,
  };
}
