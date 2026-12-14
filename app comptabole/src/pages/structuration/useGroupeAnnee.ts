import { useMemo, useState } from "react";
import { anneeDuLibelle } from "@/lib/structurationMois";
import { useSocieteActiveStore } from "@/store/societeActive";
import type { Noeud, Societe } from "@/types";

export const COMMUN = "__commun__";

export interface GroupeSociete {
  cle: string;
  label: string;
  roots: Noeud[];
}

/** Société et année affichées par l'organigramme et la vue générale : une société à la fois (les arborescences sans société forment
 * l'entrée « Commun »), et l'année des dossiers « … 2026 » de cette société, la plus récente au départ.
 * La société est celle de la barre du haut : quand une société y est active, la page la suit (et ne montre jamais une autre) ; choisir une
 * société dans la page la rend active partout. Sans société active (« Toutes les sociétés »), la page garde son propre choix. */
export function useGroupeAnnee(nodes: Noeud[], roots: Noeud[], getSocieteById: (id: string | null) => Societe | null) {
  const groupes = useMemo(() => {
    const map = new Map<string, GroupeSociete>();
    for (const r of roots) {
      const cle = r.societeId ?? COMMUN;
      const label = r.societeId ? (getSocieteById(r.societeId)?.raisonSociale ?? r.libelle) : "Commun (sans société)";
      const g = map.get(cle) ?? { cle, label, roots: [] };
      g.roots.push(r);
      map.set(cle, g);
    }
    return [...map.values()].sort((a, b) =>
      a.cle === COMMUN ? 1 : b.cle === COMMUN ? -1 : a.label.localeCompare(b.label, "fr"),
    );
  }, [roots, getSocieteById]);
  const [choixLocal, setChoixLocal] = useState<string | null>(null);
  const societeActiveId = useSocieteActiveStore((s) => s.societeId);
  const definirSocieteActive = useSocieteActiveStore((s) => s.setSocieteId);
  const groupe = societeActiveId ? groupes.find((g) => g.cle === societeActiveId) : (groupes.find((g) => g.cle === choixLocal) ?? groupes[0]);
  /** La société active n'a aucune arborescence : on le dit, au lieu d'afficher celle d'une autre société. */
  const sansArborescence = Boolean(societeActiveId) && !groupe;
  const setChoix = (cle: string) => {
    setChoixLocal(cle);
    definirSocieteActive(cle === COMMUN ? null : cle);
  };

  const annees = useMemo(() => {
    const trouvees = new Set<number>();
    for (const r of groupe?.roots ?? []) {
      for (const n of nodes) {
        const a = n.parentId === r.id ? anneeDuLibelle(n.libelle) : null;
        if (a !== null) trouvees.add(a);
      }
    }
    return [...trouvees].sort((a, b) => b - a);
  }, [groupe, nodes]);
  const [anneeChoix, setAnneeChoix] = useState<number | null>(null);
  const annee = annees.includes(anneeChoix ?? -1) ? anneeChoix : (annees[0] ?? null);

  return { groupes, groupe, setChoix, annees, annee, setAnneeChoix, sansArborescence };
}

export type SelectionGroupeAnnee = ReturnType<typeof useGroupeAnnee>;

/** Fichiers sous un dossier, à tous les niveaux, avec le sous-dossier direct dont ils dépendent (null : directement dans le dossier). */
export function fichiersDe(dossier: Noeud, nodes: Noeud[]): { fichier: Noeud; sous: Noeud | null }[] {
  const sortie: { fichier: Noeud; sous: Noeud | null }[] = [];
  const parcourir = (id: string, sous: Noeud | null) => {
    for (const n of nodes) {
      if (n.parentId !== id) continue;
      if (n.type === "fichier") sortie.push({ fichier: n, sous });
      else parcourir(n.id, sous ?? n);
    }
  };
  parcourir(dossier.id, null);
  return sortie.sort((a, b) => b.fichier.majLe.localeCompare(a.fichier.majLe));
}

export interface ArmoireAnnee {
  root: Noeud;
  annuel: Noeud;
  tiroirs: { dossier: Noeud; fichiers: { fichier: Noeud; sous: Noeud | null }[] }[];
}

/** Armoires (dossiers d'année, et dossiers sans année comme le dossier permanent) de la société choisie pour l'année choisie, avec leurs tiroirs. */
export function armoiresDe(groupe: GroupeSociete | undefined, nodes: Noeud[], annee: number | null): ArmoireAnnee[] {
  const tri = (a: Noeud, b: Noeud) => a.libelle.localeCompare(b.libelle, "fr", { numeric: true });
  return (groupe?.roots ?? []).flatMap((root) =>
    nodes
      .filter((n) => n.parentId === root.id && n.type === "dossier" && (annee === null || (anneeDuLibelle(n.libelle) ?? annee) === annee))
      .sort(tri)
      .map((annuel) => ({
        root,
        annuel,
        tiroirs: nodes
          .filter((n) => n.parentId === annuel.id && n.type === "dossier")
          .sort(tri)
          .map((dossier) => ({ dossier, fichiers: fichiersDe(dossier, nodes) })),
      })),
  );
}
