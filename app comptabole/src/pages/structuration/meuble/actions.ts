import { toast } from "sonner";
import { logJournal } from "@/store/journal";
import { useData } from "@/store/data";
import type { Noeud } from "@/types";

/** Les gestes sur un dossier ou un fichier : chacun passe par le store (qui affiche l'erreur du serveur), puis l'annonce et le journal. */
export function useActionsNoeud() {
  const addNoeud = useData((s) => s.addNoeud);
  const updateNoeud = useData((s) => s.updateNoeud);
  const duplicateArborescence = useData((s) => s.duplicateArborescence);
  const deleteNoeudsCascade = useData((s) => s.deleteNoeudsCascade);
  const refreshNoeuds = useData((s) => s.refreshNoeuds);
  const genre = (x: Noeud) => (x.type === "fichier" ? "fichier" : "dossier");
  return {
    async creerDossier(parent: Noeud, nom: string) {
      const n = await addNoeud({ libelle: nom, description: "", type: "dossier", societeId: parent.societeId, parentId: parent.id });
      logJournal("creation", "dossier", nom);
      toast.success(`Dossier « ${nom} » créé dans « ${parent.libelle} »`);
      void refreshNoeuds();
      return n;
    },
    async renommer(x: Noeud, nom: string) {
      await updateNoeud(x.id, { libelle: nom });
      logJournal("modification", genre(x), `« ${x.libelle} » renommé « ${nom} »`);
      toast.success(`Renommé « ${nom} »`);
    },
    async ranger(x: Noeud, vers: Noeud) {
      await updateNoeud(x.id, { parentId: vers.id, societeId: vers.societeId });
      logJournal("modification", genre(x), `Déplacement de « ${x.libelle} » vers « ${vers.libelle} »`);
      toast.success(`« ${x.libelle} » rangé dans « ${vers.libelle} »`);
    },
    async dupliquer(x: Noeud) {
      await duplicateArborescence(x.id);
      logJournal("duplication", "dossier", x.libelle);
      toast.success(`« ${x.libelle} » dupliqué avec son contenu`);
    },
    /** Plusieurs pièces d'un coup (la sélection du tiroir) : une seule requête, une ligne de journal par pièce. */
    async supprimerPlusieurs(xs: Noeud[]) {
      if (xs.length === 0) return;
      await deleteNoeudsCascade(xs.map((x) => x.id));
      for (const x of xs) logJournal("suppression", genre(x), x.libelle);
      toast.success(xs.length > 1 ? `${xs.length} éléments supprimés` : `« ${xs[0].libelle} » supprimé`);
    },
    async supprimer(x: Noeud) {
      await deleteNoeudsCascade([x.id]);
      logJournal("suppression", genre(x), x.libelle);
      toast.success(`« ${x.libelle} » supprimé`);
    },
  };
}
