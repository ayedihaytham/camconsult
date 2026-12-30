// Logo d'une société : il figure en tête des PDF de ses collectes. Sans logo, la place reste vide (jamais celui du cabinet).
import { api } from "./api";
import { tailleReduite } from "./image";

/** Le logo de la société, ou null ; ne lève jamais : un PDF sans logo reste valable. */
export async function lireLogoSociete(societeId: string): Promise<string | null> {
  try {
    return (await api.get<{ image: string | null }>(`/societes/${societeId}/logo`)).image;
  } catch {
    return null;
  }
}

/** Image choisie (PNG ou JPEG) → PNG réduit, prêt à être enregistré ; la transparence est conservée. */
export async function preparerLogo(fichier: File): Promise<string> {
  if (!/^image\/(png|jpe?g|webp)$/.test(fichier.type)) throw new Error("Choisissez une image PNG ou JPEG");
  const url = URL.createObjectURL(fichier);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const { largeur, hauteur } = tailleReduite(image.naturalWidth, image.naturalHeight, 600);
    const canvas = document.createElement("canvas");
    canvas.width = largeur;
    canvas.height = hauteur;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image illisible");
    ctx.drawImage(image, 0, 0, largeur, hauteur);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const enregistrerLogoSociete = (societeId: string, image: string) =>
  api.put<{ image: string }>(`/societes/${societeId}/logo`, { image });

/** Largeur et hauteur d'un PNG en data URL (lues dans son en-tête), pour le poser sans le déformer. */
export function dimensionsPng(dataUrl: string): { largeur: number; hauteur: number } {
  const o = atob(dataUrl.slice(dataUrl.indexOf(",") + 1, dataUrl.indexOf(",") + 33));
  const lire = (i: number) => ((o.charCodeAt(i) << 24) | (o.charCodeAt(i + 1) << 16) | (o.charCodeAt(i + 2) << 8) | o.charCodeAt(i + 3)) >>> 0;
  return { largeur: lire(16) || 1, hauteur: lire(20) || 1 };
}
