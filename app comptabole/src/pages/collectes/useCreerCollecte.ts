import { useCallback } from "react";
import { toast } from "sonner";
import { lignesEnregistrables, virementDepuisLigne } from "@/lib/collecte/grandLivre";
import { TAB_BY_KEY, type TabRow } from "@/lib/collecte/tabs";
import { virementDejaPresent } from "@/lib/swiftDoublons";
import { useCollectes } from "@/store/collectes";
import { useEtatSwift } from "@/store/etatSwift";
import type { CollecteFull } from "@/types";

type DonneesCollecte = Parameters<ReturnType<typeof useCollectes.getState>["create"]>[0];

/**
 * Création d'une collecte, partagée par la liste des collectes et l'espace du dossier client : crée la collecte puis, si un grand-livre
 * a été importé à la création, remplit chaque tableau détecté (les virements SWIFT vont dans leur module, sans doublon).
 * Un tableau qui n'a pas pu être pré-rempli n'annule pas la création : il est signalé.
 */
export function useCreerCollecte() {
  const create = useCollectes((s) => s.create);
  const saveLignes = useCollectes((s) => s.saveLignes);

  return useCallback(
    async (data: DonneesCollecte, prerempli?: Record<string, TabRow[]>): Promise<CollecteFull> => {
      const collecte = await create(data);
      const echecs: string[] = [];
      for (const [onglet, lignes] of Object.entries(prerempli ?? {})) {
        try {
          if (TAB_BY_KEY[onglet]?.module) {
            // Virements SWIFT : créés dans le module (brouillons à vérifier par le cabinet avant envoi à la société), sauf ceux qui y sont déjà.
            await useEtatSwift.getState().fetch(collecte.societeId);
            for (const l of lignes) {
              // Le module garde les virements déjà créés (et ceux qu'on vient d'ajouter) : on les relit à chaque écriture.
              if (virementDejaPresent(l, useEtatSwift.getState().virements)) continue;
              await useEtatSwift.getState().create(collecte.societeId, virementDepuisLigne(l));
            }
            continue;
          }
          await saveLignes(collecte.id, onglet, lignesEnregistrables(onglet, [], lignes));
        } catch {
          echecs.push(TAB_BY_KEY[onglet]?.label ?? onglet);
        }
      }
      if (echecs.length > 0) toast.error(`Collecte créée, mais ces tableaux n'ont pas pu être pré-remplis : ${echecs.join(", ")}. Importez le grand-livre depuis Outils.`);
      return collecte;
    },
    [create, saveLignes],
  );
}
