/*
 * Cachet et signature des factures : à partir d'une photo (encre bleue ou noire sur papier blanc), ne garder que l'encre, sur fond
 * transparent, recadrée. Le traitement reste dans le navigateur ; seule l'image détourée est envoyée au serveur.
 */

export interface Cadre {
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
}

/** Part d'encre d'un point (0 à 1) : bleu franc, ou trait sombre. Le papier gris ou ombré donne 0. */
export function opaciteEncre(r: number, g: number, b: number): number {
  const borne = (v: number) => Math.min(1, Math.max(0, v));
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return Math.max(borne((b - r - 18) / 40), borne((110 - lum) / 45));
}

/**
 * Rend le papier transparent (modifie `rgba` sur place), retire les poussières (taches isolées de moins de `minPoints` points) et
 * renvoie le cadre de l'encre restante, ou null s'il n'y en a pas.
 */
export function detourer(rgba: Uint8ClampedArray, largeur: number, hauteur: number, minPoints = 60): Cadre | null {
  const total = largeur * hauteur;
  for (let i = 0; i < total; i++) {
    const k = i * 4;
    rgba[k + 3] = Math.round(opaciteEncre(rgba[k], rgba[k + 1], rgba[k + 2]) * rgba[k + 3]);
  }
  const vu = new Uint8Array(total);
  const pile: number[] = [];
  let x0 = largeur;
  let y0 = hauteur;
  let x1 = -1;
  let y1 = -1;
  for (let depart = 0; depart < total; depart++) {
    if (vu[depart] || rgba[depart * 4 + 3] <= 40) continue;
    const tache: number[] = [];
    vu[depart] = 1;
    pile.push(depart);
    while (pile.length) {
      const p = pile.pop()!;
      tache.push(p);
      const x = p % largeur;
      const y = (p - x) / largeur;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= largeur || ny >= hauteur) continue;
          const q = ny * largeur + nx;
          if (!vu[q] && rgba[q * 4 + 3] > 40) {
            vu[q] = 1;
            pile.push(q);
          }
        }
    }
    if (tache.length < minPoints) {
      for (const p of tache) rgba[p * 4 + 3] = 0;
      continue;
    }
    for (const p of tache) {
      const x = p % largeur;
      const y = (p - x) / largeur;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, largeur: x1 - x0 + 1, hauteur: y1 - y0 + 1 };
}

const toile = (l: number, h: number) => Object.assign(document.createElement("canvas"), { width: l, height: h });

/** La photo choisie devient le PNG du cachet (700 points de large au plus). */
export async function preparerCachet(fichier: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp)$/.test(fichier.type)) throw new Error("Choisissez une image (PNG, JPG ou WebP)");
  const image = await createImageBitmap(fichier);
  const echelle = Math.min(1, 1400 / Math.max(image.width, image.height));
  const source = toile(Math.round(image.width * echelle), Math.round(image.height * echelle));
  const ctx = source.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(image, 0, 0, source.width, source.height);
  const pixels = ctx.getImageData(0, 0, source.width, source.height);
  const cadre = detourer(pixels.data, source.width, source.height);
  if (!cadre) throw new Error("Aucun cachet reconnu : photographiez-le sur du papier blanc");
  ctx.putImageData(pixels, 0, 0);
  const reduction = Math.min(1, 700 / cadre.largeur);
  const sortie = toile(Math.round(cadre.largeur * reduction), Math.round(cadre.hauteur * reduction));
  sortie.getContext("2d")!.drawImage(source, cadre.x, cadre.y, cadre.largeur, cadre.hauteur, 0, 0, sortie.width, sortie.height);
  return sortie.toDataURL("image/png");
}
