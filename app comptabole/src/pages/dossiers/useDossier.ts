import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { usePermissions } from "@/hooks/usePermissions";
import { visibleNavigation } from "@/components/layout/sidebar/navigation";
import { sectionsVisibles, type SectionDossier } from "@/lib/dossier/sections";
import { construirePortefeuille, type ResumeDossier } from "@/lib/dossier/portefeuille";
import type { VueCaseClient } from "@/lib/dossier/caseClient";
import { useSocietes, useTaches } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import type { Societe } from "@/types";

/** Sections de dossier visibles pour le compte connecté : mêmes règles que le Sommaire (rôle, permissions, modules ouverts). */
export function useSectionsDossier(): SectionDossier[] {
  const { isAdmin, can, lectureSeule, canManageCollaborateurs, isResponsableSociete, poste } = usePermissions();
  return useMemo(() => {
    const groupes = visibleNavigation({ isAdmin, lectureSeule, can, canManageCollaborateurs, isResponsableSociete, espaceCollecteSeul: poste === "societe_employe" });
    const destinations = new Set(groupes.flatMap((g) => g.items.map((i) => i.to).filter((to): to is string => Boolean(to))));
    return sectionsVisibles(destinations);
    // `can` change d'identité à chaque rendu : les droits, eux, sont portés par les autres valeurs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, lectureSeule, canManageCollaborateurs, isResponsableSociete, poste]);
}

/**
 * Portefeuille des dossiers visibles, à partir des sociétés et tâches du bootstrap et de la liste des collectes (une seule requête pour
 * tout le cabinet, chargée ici si elle ne l'est pas encore).
 */
export function usePortefeuille({ siVide = false }: { siVide?: boolean } = {}): { dossiers: ResumeDossier[]; chargement: boolean; erreur: boolean; recharger: () => void } {
  const societes = useSocietes();
  const taches = useTaches();
  const { canSeeSociete } = usePermissions();
  const collectes = useCollectes((s) => s.list);
  const fetchList = useCollectes((s) => s.fetchList);
  const [etat, setEtat] = useState<"chargement" | "pret" | "erreur">("chargement");
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    let actif = true;
    // `siVide` (Sommaire) : la liste déjà chargée suffit, pas de nouvelle requête à chaque ouverture.
    if (siVide && essai === 0 && useCollectes.getState().list.length > 0) {
      setEtat("pret");
      return;
    }
    setEtat("chargement");
    fetchList()
      .then(() => actif && setEtat("pret"))
      .catch(() => actif && setEtat("erreur"));
    return () => {
      actif = false;
    };
  }, [fetchList, essai, siVide]);

  const visibles = useMemo(() => societes.filter((s) => canSeeSociete(s.id)), [societes, canSeeSociete]);
  const now = useMemo(() => new Date(), []);
  const dossiers = useMemo(() => construirePortefeuille(visibles, collectes, taches, now), [visibles, collectes, taches, now]);
  return { dossiers, chargement: etat === "chargement" && collectes.length === 0, erreur: etat === "erreur", recharger: () => setEssai((n) => n + 1) };
}

export interface ContexteDossier {
  societe: Societe;
  resume: ResumeDossier | null;
  /** La case du client : plis, parapheur et fiches du dossier (src/lib/dossier/caseClient.ts). */
  vue: VueCaseClient;
}

/** Le dossier ouvert, pour une section rendue dans l'espace du dossier. */
export const useDossierCourant = () => useOutletContext<ContexteDossier>();
