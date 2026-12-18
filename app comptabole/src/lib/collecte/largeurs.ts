import { estColonneMontant, type TabColumn } from "./tabs";

/**
 * Largeur d'une colonne de tableau de collecte, pour que le tableau tienne en entier dans sa page (sans défilement horizontal sur
 * ordinateur) : les dates et les montants gardent une largeur fixe et restent sur une ligne ; les colonnes de texte (sans largeur)
 * se partagent le reste, et leur contenu passe à la ligne. `saisie` : la case porte un champ (date avec son calendrier).
 */
export function largeurColonne(col: TabColumn, saisie: boolean): string | undefined {
  if (col.type === "date") return saisie ? "124px" : "92px";
  if (col.type === "number") return estColonneMontant(col.key) ? (saisie ? "108px" : "100px") : "70px";
  return undefined;
}
