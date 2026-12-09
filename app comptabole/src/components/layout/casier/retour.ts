const sectionDe = (chemin: string) => chemin.split("?")[0].split("/").filter(Boolean)[0] ?? "";

/** Page « de second niveau » d'une section : un chemin à plusieurs segments (ex. /stock/:id, /collectes/:id)
 * ou la vue d'une société dans Collectes (/collectes?societe=…). */
export function estPageSecondaire(pathname: string, search: string): boolean {
  if (pathname.split("/").filter(Boolean).length >= 2) return true;
  return pathname === "/collectes" && new URLSearchParams(search).has("societe");
}

/** Cible du lien « Retour » du porte-étiquette : la page précédente si elle est dans la même section, sinon la liste de la section ;
 * rien hors d'une page de second niveau. */
export function cibleRetour(pathname: string, search: string, precedente: string | null | undefined): string | null {
  if (!estPageSecondaire(pathname, search)) return null;
  const section = sectionDe(pathname);
  return precedente && sectionDe(precedente) === section && precedente !== pathname + search ? precedente : `/${section}`;
}
