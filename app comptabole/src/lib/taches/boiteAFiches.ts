import type { Employe, Societe, Tache, TacheStatut } from "@/types";
import { TACHE_MODULE_LABELS } from "@/types";

/**
 * Modèle de « Mes tâches », la boîte à fiches (docs/taches-boite-a-fiches.md) : chaque tâche devient une fiche rangée derrière
 * l'intercalaire de son statut. Les trois statuts réels seulement ; pas de priorité ni d'échéance : les dates prévues, facultatives,
 * ne rendent jamais une fiche en retard. Les dates d'activité restent la création, la dernière modification et la fin.
 */

/** Ordre des intercalaires dans la boîte : ce qui est en cours devant, puis à faire, puis terminé. */
export const RAYONS: TacheStatut[] = ["en_cours", "a_faire", "termine"];

export interface Fiche {
  tache: Tache;
  societe: string;
  /** Libellé du module d'origine (« Collecte de pièces »), s'il y en a un. */
  module: string | null;
  /** null : personne n'est désigné. */
  personne: { nom: string; enLigne: boolean | null } | null;
  /** Tâche interne d'une société : le cabinet la suit sans la modifier. */
  deLaSociete: boolean;
  /** « Prévue du 5 au 17 déc. », « Prévue le 10 déc. » ; null sans dates prévues. */
  prevue: string | null;
  /** Dernier fait daté : « Terminée le 6 déc. », « Modifiée le 7 déc. », « Créée le 4 déc. ». */
  activite: string;
}

const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** « 5 déc. » depuis AAAA-MM-JJ (ou un horodatage ISO), sans passer par le fuseau horaire. */
export function jourCourt(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MOIS[m - 1]}`;
}

export function libellePrevue(debut: string | null | undefined, fin: string | null | undefined): string | null {
  if (!debut || !fin) return null;
  if (debut.slice(0, 10) === fin.slice(0, 10)) return `Prévue le ${jourCourt(debut)}`;
  const memeMois = debut.slice(0, 7) === fin.slice(0, 7);
  return `Prévue du ${memeMois ? Number(debut.slice(8, 10)) : jourCourt(debut)} au ${jourCourt(fin)}`;
}

export function libelleActivite(t: Pick<Tache, "statut" | "creeLe" | "majLe" | "termineLe">): string {
  if (t.statut === "termine" && t.termineLe) return `Terminée le ${jourCourt(t.termineLe)}`;
  if (t.majLe.slice(0, 10) !== t.creeLe.slice(0, 10)) return `Modifiée le ${jourCourt(t.majLe)}`;
  return `Créée le ${jourCourt(t.creeLe)}`;
}

export function construireFiches({
  taches,
  societes,
  employes,
  presence,
}: {
  taches: Tache[];
  societes: Societe[];
  employes: Employe[];
  /** En ligne, par identifiant d'employé (conversations directes de la messagerie). */
  presence: ReadonlyMap<string, boolean>;
}): Fiche[] {
  const noms = new Map(societes.map((s) => [s.id, s.raisonSociale]));
  const gens = new Map(employes.map((e) => [e.id, e]));
  return taches.map((t) => {
    const e = t.assigneId ? gens.get(t.assigneId) : null;
    return {
      tache: t,
      societe: noms.get(t.societeId) ?? "Société supprimée",
      module: t.module ? TACHE_MODULE_LABELS[t.module] : null,
      personne: t.assigneId ? { nom: e ? `${e.prenom} ${e.nom}` : "Collaborateur retiré", enLigne: e ? (presence.get(t.assigneId) ?? false) : null } : null,
      deLaSociete: t.origine === "societe",
      prevue: libellePrevue(t.debutPrevu, t.finPrevue),
      activite: libelleActivite(t),
    };
  });
}

const sansAccents = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");

/** Recherche sans accents dans le titre, les précisions, la société et la personne. */
export function chercherFiches(fiches: Fiche[], recherche: string): Fiche[] {
  const q = sansAccents(recherche.trim());
  if (!q) return fiches;
  return fiches.filter((f) => sansAccents([f.tache.titre, f.tache.description, f.societe, f.personne?.nom ?? ""].join(" ")).includes(q));
}

/**
 * Les fiches rangées par intercalaire. En cours et à faire : d'abord celles qui ont un début prévu (le plus proche d'abord), puis la plus
 * récemment modifiée. Terminé : la plus récemment terminée d'abord.
 */
export function rangerFiches(fiches: Fiche[]): Record<TacheStatut, Fiche[]> {
  const rayons: Record<TacheStatut, Fiche[]> = { a_faire: [], en_cours: [], termine: [] };
  for (const f of fiches) rayons[f.tache.statut].push(f);
  const ouvertes = (a: Fiche, b: Fiche) => {
    const da = a.tache.debutPrevu ?? "", db = b.tache.debutPrevu ?? "";
    if (da !== db) return !da ? 1 : !db ? -1 : da.localeCompare(db);
    return b.tache.majLe.localeCompare(a.tache.majLe);
  };
  rayons.a_faire.sort(ouvertes);
  rayons.en_cours.sort(ouvertes);
  rayons.termine.sort((a, b) => (b.tache.termineLe ?? b.tache.majLe).localeCompare(a.tache.termineLe ?? a.tache.majLe));
  return rayons;
}

/** Tris d'app comptabole, à l'intérieur de chaque intercalaire : l'ordre de la boîte, l'échéance (fin prévue), le titre ou la dernière mise à jour. */
export type TriFiches = "boite" | "echeance" | "titre" | "maj";
export const TRIS_FICHES: { value: TriFiches; label: string }[] = [
  { value: "boite", label: "Ordre de la boîte" },
  { value: "echeance", label: "Trier par échéance" },
  { value: "titre", label: "Trier par titre" },
  { value: "maj", label: "Dernière mise à jour" },
];

export function trierRayons(rayons: Record<TacheStatut, Fiche[]>, tri: TriFiches): Record<TacheStatut, Fiche[]> {
  if (tri === "boite") return rayons;
  const cmp =
    tri === "titre"
      ? (a: Fiche, b: Fiche) => a.tache.titre.localeCompare(b.tache.titre, "fr", { sensitivity: "base" })
      : tri === "maj"
        ? (a: Fiche, b: Fiche) => b.tache.majLe.localeCompare(a.tache.majLe)
        : (a: Fiche, b: Fiche) => {
            const fa = a.tache.finPrevue ?? "", fb = b.tache.finPrevue ?? "";
            if (fa !== fb) return !fa ? 1 : !fb ? -1 : fa.localeCompare(fb);
            return b.tache.majLe.localeCompare(a.tache.majLe);
          };
  return { a_faire: [...rayons.a_faire].sort(cmp), en_cours: [...rayons.en_cours].sort(cmp), termine: [...rayons.termine].sort(cmp) };
}
