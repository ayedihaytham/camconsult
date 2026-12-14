import { useEffect, useMemo, useState } from "react";
import { usePermissions } from "@/hooks/usePermissions";
import { construirePortefeuille, type ResumeDossier } from "@/lib/dossier/portefeuille";
import { useSocietes, useTaches } from "@/store/data";
import { useCollectes } from "@/store/collectes";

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
