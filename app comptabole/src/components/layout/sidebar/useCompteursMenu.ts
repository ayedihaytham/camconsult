import { usePermissions } from "@/hooks/usePermissions";
import { useConversations, useTaches } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { attendLeCabinet } from "@/lib/dashboard/dashboardData";
import type { Collecte } from "@/types";
import { unreadMessageCount } from "./navigation";

/** Une collecte ouverte où le client a encore à faire : un tableau renvoyé, ou des tableaux demandés pas encore transmis. */
export function resteACompleter(c: Pick<Collecte, "statut" | "tableauxDemandes" | "tableauxTransmis" | "tableauxValides">): boolean {
  if (c.statut === "valide" || c.statut === "archive") return false;
  if (c.statut === "a_corriger") return true;
  return (c.tableauxDemandes ?? 0) > (c.tableauxTransmis ?? 0) + (c.tableauxValides ?? 0);
}

/** Pastilles du menu : tâches ouvertes, collectes transmises à examiner, messages non lus (menu latéral et barre d'onglets du mobile). */
export function useCompteursMenu() {
  const { isAdmin, employeId, poste } = usePermissions();
  const conversations = useConversations(isAdmin ? "me" : (employeId ?? "me"));
  const taches = useTaches();
  const collectes = useCollectes((state) => state.list);
  return {
    unreadMessages: unreadMessageCount(conversations, isAdmin, employeId),
    compteurs: {
      taches: taches.filter((t) => t.statut !== "termine").length,
      // Cabinet : collectes transmises à examiner. Compte de société : collectes où il lui reste des tableaux à compléter.
      collectes: poste === "societe_employe" ? collectes.filter(resteACompleter).length : collectes.filter(attendLeCabinet).length,
    },
  };
}
