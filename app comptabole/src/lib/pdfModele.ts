// Modèle commun des PDF de tableaux du cabinet, maquette AR « Capsule claire » (26) : la capsule des modules en tête de page (pastille
// encre avec son icône, titre en Big Shoulders, type et sous-titre), le logo du cabinet à droite, une capsule réduite en tête des pages
// suivantes, puis au pied les coordonnées, la date d'édition et la page dans une pastille encre. Papier blanc : le document s'imprime.
import type { jsPDF as JsPDF } from "jspdf";
import { police } from "./pdfPolices";

export type Rvb = [number, number, number];
export const ENCRE: Rvb = [27, 33, 41];
export const VIF: Rvb = [115, 137, 245];
export const VIF_T: Rvb = [63, 85, 201];
export const CORAIL: Rvb = [239, 125, 102];
export const AMBRE: Rvb = [200, 150, 46];
export const VERT: Rvb = [47, 158, 110];
export const GRIS: Rvb = [95, 102, 114];
export const FILET: Rvb = [228, 231, 236];
export const PALE: Rvb = [244, 246, 249];
/** Couleurs des groupes de colonnes (Vente, Achat, Contrôle…), dans l'ordre. */
export const COULEURS_GROUPES: Rvb[] = [VIF, CORAIL, AMBRE, VERT];
/** Le bleu du bulletin de paie : totaux, pastille et numéro de page de tous les PDF. */
export const BLEU: Rvb = [47, 79, 184];
export const BLEU_PALE: Rvb = [238, 242, 251];
export const BLEU_FONCE: Rvb = [29, 52, 134];
/** Ancienne couleur (or) : gardée pour les appelants qui l'importent encore. */
export const DORE: Rvb = FILET;
export const MARGE = 36;
/** Hauteur réservée en haut des pages suivantes pour l'en-tête courant (capsule réduite). */
export const ENTETE_COURANT = 78;

/** Espaces normales : les polices PDF standard n'ont pas l'espace fine insécable. */
export const nettoyer = (s: string) => s.replace(/[  ]/g, " ");

export interface CabinetPdf {
  nom?: string;
  adresse?: string;
  matriculeFiscal?: string;
  telephone?: string;
  email?: string;
}

export interface ModelePdf {
  titre: string;
  sousTitre?: string;
  /** Logo en data URL PNG ; sans logo (ou illisible), le nom du cabinet le remplace. */
  logo?: string | null;
  cabinet?: CabinetPdf | null;
  /** Type du document, sur la petite ligne de la capsule (ex. « Document converti »). */
  mention?: string;
  /** Document d'une société (états financiers) : ni logo ni coordonnées du cabinet ; au pied, seulement le numéro de page. */
  sansCabinet?: boolean;
  /** Au pied, la numérotation des pages seulement : ni coordonnées du cabinet ni date d'édition. */
  piedNumeroSeul?: boolean;
  /** Document d'un client : pas le logo du cabinet en tête (ses coordonnées restent au pied). */
  sansLogo?: boolean;
}

const nomDuCabinet = (m: ModelePdf) => nettoyer((m.cabinet?.nom ?? "").trim()) || "CAMCONSULT";

/** Pose le logo calé à droite, à la hauteur voulue ; renvoie sa largeur, ou 0 s'il est absent ou illisible. */
function poserLogo(doc: JsPDF, logo: string | null | undefined, hauteur: number, droite: number, haut: number): number {
  if (!logo) return 0;
  try {
    const p = doc.getImageProperties(logo);
    const l = Math.min(150, (p.width / p.height) * hauteur);
    const h = (l / p.width) * p.height;
    doc.addImage(logo, "PNG", droite - l, haut + (hauteur - h) / 2, l, h, undefined, "FAST");
    return l;
  } catch {
    return 0;
  }
}

/** La marque à droite : le logo, ou le nom du cabinet en Big Shoulders. */
function poserMarque(doc: JsPDF, m: ModelePdf, hauteur: number, droite: number, haut: number, taille: number) {
  if (m.sansCabinet || m.sansLogo) return;
  if (poserLogo(doc, m.logo, hauteur, droite, haut) > 0) return;
  police(doc, "titre");
  doc.setFontSize(taille);
  doc.setTextColor(...ENCRE);
  doc.text(nomDuCabinet(m), droite, haut + hauteur / 2 + taille * 0.35, { align: "right", maxWidth: 160 });
}

/** Les mesures du modèle sont en points : ramenées à l'unité du document (points, ou millimètres pour la paie). */
const enUnite = (doc: JsPDF) => {
  const k = (doc.internal as unknown as { scaleFactor?: number }).scaleFactor ?? 1;
  return (v: number) => v / k;
};

/** La pastille encre et son icône (un document), au centre (cx, cy), rayon r dans l'unité du document. */
export function pastille(doc: JsPDF, cx: number, cy: number, r: number) {
  doc.setFillColor(...BLEU);
  doc.circle(cx, cy, r, "F");
  const k = r / 16;
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(1.3 * k);
  doc.roundedRect(cx - 5.5 * k, cy - 7 * k, 11 * k, 14 * k, 1.6 * k, 1.6 * k, "S");
  doc.line(cx - 3 * k, cy - 1 * k, cx + 3 * k, cy - 1 * k);
  doc.line(cx - 3 * k, cy + 2.6 * k, cx + 1.5 * k, cy + 2.6 * k);
}

/** La capsule : fond pâle arrondi, pastille, titre et petite ligne (aucun texte coupé : la capsule grandit). Renvoie son bas. */
export function capsule(doc: JsPDF, x: number, y: number, largeur: number, titre: string, ligne: string, reduite: boolean): number {
  const u = enUnite(doc);
  const r = u(reduite ? 10 : 18);
  const taille = reduite ? 11 : 22;
  const texteX = x + u(6) + 2 * r + u(10);
  const texteL = largeur - (texteX - x) - u(16);
  police(doc, "titre");
  doc.setFontSize(taille);
  const lignesTitre: string[] = doc.splitTextToSize(nettoyer(titre), texteL);
  police(doc, "texte");
  doc.setFontSize(7.5);
  const lignesPetites: string[] = ligne ? doc.splitTextToSize(nettoyer(ligne), texteL) : [];
  const pas = u(taille * 0.95);
  const hautTexte = lignesTitre.length * pas + (lignesPetites.length ? u(3 + lignesPetites.length * 9) : 0);
  const h = Math.max(2 * r + u(12), hautTexte + u(reduite ? 10 : 22));
  doc.setFillColor(...PALE);
  doc.setDrawColor(...FILET);
  doc.setLineWidth(u(0.75));
  doc.roundedRect(x, y, largeur, h, Math.min(h / 2, u(22)), Math.min(h / 2, u(22)), "FD");
  pastille(doc, x + u(6) + r, y + h / 2, r);
  const haut = y + (h - hautTexte) / 2;
  police(doc, "titre");
  doc.setFontSize(taille);
  doc.setTextColor(...ENCRE);
  lignesTitre.forEach((l, i) => doc.text(l, texteX, haut + u(taille * 0.8) + i * pas));
  if (lignesPetites.length) {
    police(doc, "texte");
    doc.setFontSize(7.5);
    doc.setTextColor(...GRIS);
    const base = haut + lignesTitre.length * pas + u(3);
    lignesPetites.forEach((l, i) => doc.text(l, texteX, base + u(7 + i * 9)));
  }
  return y + h;
}

/** En-tête de la première page ; renvoie l'ordonnée où commence le contenu. */
export function dessinerEntete(doc: JsPDF, m: ModelePdf): number {
  const largeur = doc.internal.pageSize.getWidth();
  const utile = largeur - 2 * MARGE;
  const ligne = [m.mention, m.sousTitre].filter((v) => v && v.trim()).join(" · ");
  const bas = capsule(doc, MARGE, MARGE, m.sansCabinet || m.sansLogo ? utile : utile - 176, m.titre, ligne, false);
  poserMarque(doc, m, 34, largeur - MARGE, MARGE + (bas - MARGE - 34) / 2, 15);
  return Math.max(m.sousTitre ? MARGE + 90 : MARGE + 74, bas + 24);
}

/** Sur chaque page : capsule réduite (pages suivantes), puis au pied les coordonnées du cabinet, la date d'édition et « Page x / y ». */
export function dessinerPages(doc: JsPDF, m: ModelePdf): void {
  const largeur = doc.internal.pageSize.getWidth();
  const utile = largeur - 2 * MARGE;
  const cab = m.cabinet ?? null;
  const edite = nettoyer(new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(new Date()));
  const coordonnees = nettoyer(
    [cab?.nom, cab?.adresse, cab?.matriculeFiscal && `MF ${cab.matriculeFiscal}`, cab?.telephone && `Tél. ${cab.telephone}`, cab?.email]
      .filter((v) => v && String(v).trim())
      .join("  ·  "),
  );
  const pied = m.sansCabinet || m.piedNumeroSeul ? "" : coordonnees ? `${coordonnees}  ·  Édité le ${edite}` : `Édité le ${edite}`;
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    if (p > 1) {
      const haut = MARGE - 14;
      const bas = capsule(doc, MARGE, haut, m.sansCabinet || m.sansLogo ? utile : utile - 136, m.titre, "", true);
      poserMarque(doc, m, 20, largeur - MARGE, haut + (bas - haut - 20) / 2, 11);
    }
    piedDePage(doc, pied, `Page ${p} / ${pages}`);
  }
}

/** Le pied d'une page : le texte à gauche (sur plusieurs lignes au besoin), la pastille encre de la page à droite. */
export function piedDePage(doc: JsPDF, texte: string, page: string, marge = MARGE) {
  const u = enUnite(doc);
  const largeur = doc.internal.pageSize.getWidth();
  const hauteur = doc.internal.pageSize.getHeight();
  const utile = largeur - 2 * marge;
  police(doc, "fort");
  doc.setFontSize(7.5);
  const lp = doc.getTextWidth(page) + u(18);
  doc.setFillColor(...BLEU);
  doc.roundedRect(largeur - marge - lp, hauteur - u(31), lp, u(15), u(7.5), u(7.5), "F");
  doc.setTextColor(255, 255, 255);
  doc.text(page, largeur - marge - lp / 2, hauteur - u(21), { align: "center" });
  if (!texte) return;
  police(doc, "texte");
  doc.setFontSize(7);
  doc.setTextColor(...GRIS);
  const lignes: string[] = doc.splitTextToSize(texte, utile - lp - u(20));
  lignes.forEach((l, i) => doc.text(l, marge, hauteur - u(21) - (lignes.length - 1 - i) * u(8.5)));
}
