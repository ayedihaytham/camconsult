import { usePermissions } from "@/hooks/usePermissions";
import { AccueilModules } from "@/pages/accueil/AccueilModules";
import { TableauClient } from "@/pages/tableauDeBord/TableauClient";
import { TableauDeBord } from "@/pages/tableauDeBord/TableauDeBord";

/** Accueil : les modules du compte en piles de cartes, pour le cabinet comme pour un compte de société (même table, mêmes gestes). */
export function DashboardPage() {
  return <AccueilModules />;
}

/** Tableau de bord (/tableau-de-bord) : celui du cabinet, ou, pour un compte de société, ce que le cabinet attend de lui et ses collectes. */
export function TableauDeBordPage() {
  const { poste } = usePermissions();
  return poste === "societe_employe" ? <TableauClient /> : <TableauDeBord />;
}
