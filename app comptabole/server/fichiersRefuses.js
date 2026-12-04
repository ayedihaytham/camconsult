// Contrôle commun des pièces jointes envoyées en data URL (collectes, messagerie).
// Types qu'un navigateur exécuterait ou qui n'ont rien à faire dans une pièce (script, page, exécutable) : refusés même déguisés.
const TYPES_REFUSES = /^(text\/html|application\/xhtml\+xml|image\/svg\+xml|text\/javascript|application\/(x-)?javascript|application\/x-msdownload|application\/x-dosexec|application\/x-sh|application\/x-msdos-program)$/i;
export const EXTENSIONS_REFUSEES = /\.(html?|xhtml|svg|js|mjs|exe|dll|bat|cmd|com|msi|scr|sh|ps1|vbs|jar)$/i;

/** Nom réduit à son nom de base, sans caractère de contrôle, 255 caractères au plus. */
export const nomDeFichier = (brut) => String(brut).replace(/[\u0000-\u001f\u007f]/g, "").split(/[\\/]/).pop().trim().slice(0, 255);

/** Renvoie le message de refus d'une pièce (contenu illisible ou type refusé), ou null si elle est acceptable. */
export function refusDataUrl(dataUrl, nom) {
  const m = /^data:([\w.+-]+\/[\w.+-]+)(?:;[\w=.+-]+)*;base64,/i.exec(dataUrl);
  if (!m) return "Fichier illisible";
  if (TYPES_REFUSES.test(m[1]) || EXTENSIONS_REFUSEES.test(nom)) return "Ce type de fichier n'est pas accepté";
  return null;
}
