/**
 * Règles clavier de la coque de navigation, sans React : testées à part (raccourcis.test.ts).
 */

/** Une couche Radix (dialogue, menu, liste, bulle) est ouverte : Échap lui revient. */
const COUCHES_OUVERTES = [
  '[role="dialog"][data-state="open"]',
  '[role="alertdialog"][data-state="open"]',
  '[role="menu"]',
  '[role="listbox"]',
  "[data-radix-popper-content-wrapper]",
].join(", ");

function estChampEditable(cible: EventTarget | null): boolean {
  if (!(cible instanceof HTMLElement)) return false;
  if (cible.isContentEditable) return true;
  const balise = cible.tagName;
  return balise === "INPUT" || balise === "TEXTAREA" || balise === "SELECT";
}

/**
 * Échap ouvre le Sommaire seulement s'il ne sert à rien d'autre : pas déjà traité par la page, pas dans un champ de saisie
 * (Échap y annule une édition), et aucune couche ouverte (dialogue, menu, liste déroulante).
 */
export function echapOuvreSommaire(evenement: KeyboardEvent, racine: ParentNode = document): boolean {
  if (evenement.key !== "Escape" || evenement.defaultPrevented) return false;
  if (evenement.ctrlKey || evenement.metaKey || evenement.altKey || evenement.shiftKey) return false;
  if (estChampEditable(evenement.target)) return false;
  return racine.querySelector(COUCHES_OUVERTES) === null;
}

/**
 * Déplacement au clavier entre les modules du Sommaire : flèches haut/bas dans l'ordre de lecture, gauche/droite d'une colonne à
 * l'autre (même rang, ou le dernier de la colonne voisine), Début/Fin. Renvoie l'index à focaliser, ou null si la touche ne sert pas.
 */
export function indexSuivant(
  touche: string,
  courant: number,
  colonnes: readonly number[],
): number | null {
  const total = colonnes.reduce((s, n) => s + n, 0);
  if (total === 0) return null;
  if (touche === "Home") return 0;
  if (touche === "End") return total - 1;
  if (touche === "ArrowDown") return (courant + 1) % total;
  if (touche === "ArrowUp") return (courant - 1 + total) % total;
  if (touche !== "ArrowLeft" && touche !== "ArrowRight") return null;

  // Colonne et rang de l'élément courant.
  let debut = 0;
  let colonne = 0;
  while (colonne < colonnes.length && courant >= debut + colonnes[colonne]) {
    debut += colonnes[colonne];
    colonne += 1;
  }
  const rang = courant - debut;
  const pas = touche === "ArrowRight" ? 1 : -1;
  let cible = colonne;
  do {
    cible = (cible + pas + colonnes.length) % colonnes.length;
  } while (colonnes[cible] === 0 && cible !== colonne);
  const debutCible = colonnes.slice(0, cible).reduce((s, n) => s + n, 0);
  return debutCible + Math.min(rang, colonnes[cible] - 1);
}
