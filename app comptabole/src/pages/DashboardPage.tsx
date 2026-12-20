import { Navigate } from "react-router-dom";
import { usePermissions } from "@/hooks/usePermissions";
import { AccueilModules } from "@/pages/accueil/AccueilModules";
import { TableauDeBord } from "@/pages/tableauDeBord/TableauDeBord";

/** Accueil : les modules du compte en piles de cartes, pour le cabinet comme pour un compte de société (même table, mêmes gestes). */
export function DashboardPage() {
  return <AccueilModules />;
}

/** Tableau de bord (/tableau-de-bord) : celui du cabinet. Pour un compte de société, masqué pour le moment (20/12/2026) : retour à l'accueil.
 * Son tableau (`TableauClient`) reste dans le code, prêt à revenir. */
export function TableauDeBordPage() {
  const { poste } = usePermissions();
  return poste === "societe_employe" ? <Navigate to="/" replace /> : <TableauDeBord />;
}
