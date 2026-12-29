import { useLocation, useNavigationType } from "react-router-dom";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { useAuth } from "@/store/auth";
import type { Societe } from "@/types";

// La première page chargée dans l'onglet a la clé « default » et le type « POP », comme quand on y revient. Ce repère les distingue.
let aNavigue = false;
export function noterNavigation(cle: string) {
  if (cle !== "default") aNavigue = true;
}

/**
 * Société vers laquelle l'entrée d'un module renvoie d'office : la société active, sauf quand le cabinet y arrive par un retour
 * (flèche du haut ou navigateur). Le retour doit montrer l'écran d'avant, la liste des sociétés, et non repartir aussitôt vers la
 * société. Un compte de société n'a pas de liste à voir : il est toujours renvoyé vers la sienne.
 */
export function useSocieteAOuvrir(): Societe | null {
  const societe = useSocieteActive();
  const compteSociete = useAuth((s) => s.session?.poste === "societe_employe");
  const type = useNavigationType();
  const { key } = useLocation();
  return !compteSociete && type === "POP" && (key !== "default" || aNavigue) ? null : societe;
}
