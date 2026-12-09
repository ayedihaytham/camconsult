import { usePermissions } from "@/hooks/usePermissions";
import { AccueilModules } from "@/pages/accueil/AccueilModules";
import { TableauClient } from "@/pages/tableauDeBord/TableauClient";

/** Accueil : les modules en piles de cartes pour le cabinet (le tableau de bord du cabinet est sur /tableau-de-bord) ; un employé de
 * société a son accueil sur la même table (ce que le cabinet attend de lui, ses collectes). */
export function DashboardPage() {
  const { poste } = usePermissions();
  return poste === "societe_employe" ? <TableauClient /> : <AccueilModules />;
}
