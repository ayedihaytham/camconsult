import type { Collecte, CollecteFull, Societe } from "@/types";
import { getDeadlineBucket, isOverdueCollection } from "@/lib/dashboard/dashboardData";
import { joursAvantEcheance } from "./echeance";
import { estDemande, sectionStatut } from "./sections";
import { TAB_BY_KEY } from "./tabs";
import { moisDeCollecte } from "./moisExercice";

/*
 * Modèle des « enveloppes » (/collectes, docs/collectes-enveloppes.md) : une carte par collecte, rangée selon qui doit agir.
 * À préparer : créée, rien n'est encore envoyé au client (le cabinet remplit ses tableaux, puis les envoie depuis la page de garde).
 * À examiner : le client a transmis au moins un tableau. Chez le client : rien à examiner et la collecte n'est pas validée.
 * Validées : validées ou archivées, posées en pile. Les comptes viennent de la liste (aucune requête par collecte).
 */

export type PhaseEnveloppe = "preparer" | "examiner" | "client" | "validee";
export type TonEnveloppe = PhaseEnveloppe | "retard" | "archivee";

export interface Enveloppe {
  collecte: Collecte;
  societe: Pick<Societe, "id" | "code" | "raisonSociale"> | null;
  phase: PhaseEnveloppe;
  ton: TonEnveloppe;
  /** Jours de retard sur l'échéance (0 : dans les temps ou sans échéance). */
  retard: number;
  /** Un rectangle par tableau demandé : validés, transmis, puis ceux encore chez le client. */
  feuillets: { valides: number; transmis: number; reste: number };
  phrase: string;
}

const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export const pluriel = (n: number, mot: string, pl = mot.endsWith("eau") ? `${mot}x` : `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
/** « 5 déc. » à partir d'une date AAAA-MM-JJ (ou ISO). */
export function dateCourte(iso: string): string {
  const [a, m, j] = iso.slice(0, 10).split("-").map(Number);
  return a && m && j ? `${j} ${MOIS_COURTS[m - 1]}` : iso;
}
/** Termine une phrase par un point sans doubler celui d'une date abrégée. */
export const point = (t: string) => (t.endsWith(".") ? t : `${t}.`);
const enPhrase = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} et ${l[l.length - 1]}`);

export function enveloppe(c: Collecte, maintenant: Date, societe: Enveloppe["societe"] = null): Enveloppe {
  const transmis = c.statut === "archive" ? 0 : (c.tableauxTransmis ?? Number(c.statut === "transmis"));
  const valides = c.tableauxValides ?? 0;
  const demandes = Math.max(c.tableauxDemandes ?? 0, transmis + valides);
  const reste = Math.max(0, demandes - transmis - valides);
  const pieces = c.piecesDemandees ?? 0;
  const ferme = c.statut === "valide" || c.statut === "archive";
  const phase: PhaseEnveloppe = transmis > 0 ? "examiner" : ferme ? "validee" : demandes === 0 && pieces === 0 ? "preparer" : "client";
  const retard = phase !== "validee" && isOverdueCollection(c, maintenant) && c.echeance ? -joursAvantEcheance(c.echeance, maintenant) : 0;
  const ton: TonEnveloppe = c.statut === "archive" ? "archivee" : phase === "client" && retard > 0 ? "retard" : phase;
  const chezClient = [
    reste > 0 && pluriel(reste, "tableau"),
    pieces > 0 && pluriel(pieces, "pièce demandée", "pièces demandées"),
  ].filter((x): x is string => Boolean(x));
  let phrase: string;
  if (phase === "examiner")
    phrase = point(`${pluriel(transmis, "tableau transmis", "tableaux transmis")} à examiner${chezClient.length ? ` ; encore chez le client : ${enPhrase(chezClient)}` : ""}`);
  else if (phase === "validee")
    phrase = c.statut === "archive" ? "Archivée." : point(`Tout est validé${c.valideLe ? ` le ${dateCourte(c.valideLe)}` : ""}`);
  else {
    const debut = retard > 0 ? `En retard de ${pluriel(retard, "jour")}. ` : "";
    // L'état de la collecte seul ne dit rien : seuls les tableaux réellement renvoyés font dire « renvoyé ».
    const aCorriger = Math.min(c.tableauxACorriger ?? 0, reste);
    const autres = [
      reste - aCorriger > 0 && pluriel(reste - aCorriger, "autre tableau", "autres tableaux"),
      pieces > 0 && pluriel(pieces, "pièce demandée", "pièces demandées"),
    ].filter((x): x is string => Boolean(x));
    const corps =
      aCorriger > 0
        ? `${pluriel(aCorriger, "tableau renvoyé", "tableaux renvoyés")} pour correction${autres.length ? ` ; chez le client aussi : ${enPhrase(autres)}` : ""}`
        : demandes === 0 && pieces === 0
          ? "Rien n'est encore demandé au client"
          : `Chez le client : ${enPhrase(chezClient.length ? chezClient : ["les tableaux demandés"])}`;
    phrase = point(`${debut}${corps}`);
  }
  return { collecte: c, societe, phase, ton, retard, feuillets: { valides, transmis, reste }, phrase };
}

export function rangerEnveloppes({
  collectes,
  societes,
  recherche,
  maintenant,
}: {
  collectes: Collecte[];
  societes: Pick<Societe, "id" | "code" | "raisonSociale">[];
  recherche: string;
  maintenant: Date;
}): { preparer: Enveloppe[]; examiner: Enveloppe[]; client: Enveloppe[]; validees: Enveloppe[] } {
  const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const q = norm(recherche.trim());
  const parId = new Map(societes.map((s) => [s.id, s]));
  const toutes = collectes
    .map((c) => enveloppe(c, maintenant, parId.get(c.societeId) ?? null))
    .filter((e) => !q || norm(`${e.societe?.code ?? ""} ${e.societe?.raisonSociale ?? ""} ${e.collecte.periode}`).includes(q));
  const echeance = (e: Enveloppe) => e.collecte.echeance ?? "9999";
  return {
    preparer: toutes.filter((e) => e.phase === "preparer").sort((a, b) => b.collecte.creeLe.localeCompare(a.collecte.creeLe)),
    examiner: toutes.filter((e) => e.phase === "examiner").sort((a, b) => b.feuillets.transmis - a.feuillets.transmis || echeance(a).localeCompare(echeance(b))),
    client: toutes.filter((e) => e.phase === "client").sort((a, b) => b.retard - a.retard || echeance(a).localeCompare(echeance(b))),
    validees: toutes
      .filter((e) => e.phase === "validee")
      .sort((a, b) => (b.collecte.valideLe ?? b.collecte.majLe).localeCompare(a.collecte.valideLe ?? a.collecte.majLe)),
  };
}

export type EtatTableau = "pas_demande" | "chez_client" | "repondu" | "transmis" | "a_corriger" | "valide" | "archive" | "cabinet";

export const LIBELLE_ETAT_TABLEAU: Record<EtatTableau, string> = {
  pas_demande: "Pas encore demandé",
  chez_client: "Chez le client",
  repondu: "Le client a répondu",
  transmis: "À examiner",
  a_corriger: "Renvoyé",
  valide: "Validé",
  archive: "Archivé",
  cabinet: "Tenu par le cabinet",
};

/** Où en est un tableau, vu du cabinet : demandé ou non au client, transmis, renvoyé, validé. */
export function etatTableau(c: Pick<CollecteFull, "sections" | "statut">, onglet: string): EtatTableau {
  if (TAB_BY_KEY[onglet]?.cabinetSeul) return "cabinet";
  const st = sectionStatut(c, onglet);
  if (st !== "brouillon") return st;
  const recap = c.sections.find((s) => s.onglet === onglet)?.recapStatut ?? "none";
  if (recap === "repondu") return "repondu";
  return estDemande(c, onglet) ? "chez_client" : "pas_demande";
}

export type FiltreStatutCollecte = "tous" | Collecte["statut"];
export type FiltreEcheanceCollecte = "toutes" | "retard" | "aujourdhui" | "avenir" | "sans";

export interface FiltresCollectes {
  /** Mois de la bande d'exercice (AAAA-MM), une année entière (AAAA), ou null pour toutes les années. */
  mois: string | null;
  statut: FiltreStatutCollecte;
  echeance: FiltreEcheanceCollecte;
  /** Tableau demandé dans la collecte (clé d'onglet), ou null. */
  tableau: string | null;
}

export const FILTRES_COLLECTES_VIDES: FiltresCollectes = { mois: null, statut: "tous", echeance: "toutes", tableau: null };

/** Les filtres de la liste des collectes d'app comptabole : mois de l'exercice, statut, échéance et type de tableau. */
export function filtrerCollectes(collectes: Collecte[], f: FiltresCollectes, maintenant: Date): Collecte[] {
  const mois = f.mois ? /^(\d{4})(?:-(\d{2}))?$/.exec(f.mois) : null;
  return collectes.filter((c) => {
    if (mois) {
      const m = moisDeCollecte(c);
      if (!m || m.annee !== Number(mois[1]) || (mois[2] && m.mois !== Number(mois[2]) - 1)) return false;
    }
    if (f.statut !== "tous" && c.statut !== f.statut) return false;
    if (f.tableau && !c.onglets.includes(f.tableau)) return false;
    if (f.echeance === "retard" && !isOverdueCollection(c, maintenant)) return false;
    if (f.echeance === "sans" && c.echeance) return false;
    if (f.echeance === "aujourdhui" || f.echeance === "avenir") {
      if (!c.echeance) return false;
      const b = getDeadlineBucket(c.echeance, maintenant);
      if (f.echeance === "aujourdhui" && b !== "today") return false;
      if (f.echeance === "avenir" && b !== "week" && b !== "later") return false;
    }
    return true;
  });
}

/** Nombre de filtres actifs (le mois compris). */
export const nombreFiltresCollectes = (f: FiltresCollectes) => Number(Boolean(f.mois)) + Number(f.statut !== "tous") + Number(f.echeance !== "toutes") + Number(Boolean(f.tableau));

export interface EtapeCircuit {
  cle: "preparer" | "client" | "examiner" | "valide";
  titre: string;
  /** Les tableaux à cette étape, dans l'ordre de la collecte. */
  onglets: string[];
  aide: string;
}

/**
 * Le circuit d'une collecte, vu du cabinet (classeur et enveloppe ouverte) : où en est chaque tableau qui se demande au client.
 * L'étape courante est « À examiner » dès qu'un tableau est transmis, sinon la première étape qui a des tableaux.
 */
export function circuitCollecte(c: Pick<CollecteFull, "onglets" | "sections" | "statut">): { etapes: EtapeCircuit[]; courante: EtapeCircuit["cle"] } {
  const suivis = c.onglets.filter((o) => {
    const d = TAB_BY_KEY[o];
    return d && !d.cabinetSeul && !d.module;
  });
  const de = (...e: EtatTableau[]) => suivis.filter((o) => e.includes(etatTableau(c, o)));
  const preparer = de("pas_demande");
  const client = de("chez_client", "a_corriger", "repondu");
  const examiner = de("transmis");
  const valide = de("valide", "archive");
  const etapes: EtapeCircuit[] = [
    { cle: "preparer", titre: "Préparer", onglets: preparer, aide: preparer.length ? `${pluriel(preparer.length, "tableau")} à remplir puis envoyer` : "rien à préparer" },
    { cle: "client", titre: "Chez le client", onglets: client, aide: client.length ? `${pluriel(client.length, "tableau")} attendu${client.length > 1 ? "s" : ""}` : "rien d'envoyé" },
    { cle: "examiner", titre: "À examiner", onglets: examiner, aide: pluriel(examiner.length, "transmis", "transmis") },
    { cle: "valide", titre: "Validé", onglets: valide, aide: `${valide.length} sur ${suivis.length}` },
  ];
  const courante = examiner.length ? "examiner" : (etapes.find((e) => e.cle !== "valide" && e.onglets.length)?.cle ?? "valide");
  return { etapes, courante };
}
