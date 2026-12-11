import { qualiteReleve, type PdfTextItem } from "@/lib/pdfToTables";

/** Mot reconnu par l'OCR : position en pixels de l'image de la page (origine en haut à gauche). */
export interface MotOcr {
  text: string;
  confidence: number;
  bbox: { x0: number; y0: number; x1: number; y1: number };
}

/** Confiance minimale (0 à 100) d'un mot de trois signes ou plus : nulle, car l'OCR donne souvent 0 à des mots justes (voir motUtile). */
export const CONFIANCE_MINIMALE = 0;
/** Un signe isolé n'est gardé que s'il est lu avec une bonne confiance : c'est le plus souvent un reste de trait ou de bord de page. */
const CONFIANCE_SIGNE_ISOLE = 75;
/** Résolution de lecture : 3 pixels par point du PDF (≈ 216 ppp). Au-delà, la précision n'augmente plus et la durée si. */
export const ECHELLE_OCR = 3;
/** Un trait d'encre au moins aussi long (en part de la largeur de la page) est un filet de tableau ou un cadre, pas du texte. */
const LONGUEUR_FILET = 0.06;
const SEUIL_ENCRE = 150;

const aDuTexte = (texte: string) => /[\p{L}\p{N}]/u.test(texte);

/**
 * Prépare l'image d'une page avant la lecture : niveaux de gris, contraste étiré (photos pâles ou ombrées), puis effacement des filets
 * longs. Les traits d'un tableau collent aux chiffres et la lecture les prend pour des « | » ou fusionne les colonnes ; le texte, lui, reste intact.
 * Modifie `donnees` (RGBA) sur place.
 */
export function preparerPourOcr(donnees: Uint8ClampedArray, largeur: number, hauteur: number): void {
  const total = largeur * hauteur;
  const gris = new Uint8Array(total);
  const histogramme = new Uint32Array(256);
  for (let i = 0; i < total; i++) {
    const valeur = Math.round(0.299 * donnees[i * 4] + 0.587 * donnees[i * 4 + 1] + 0.114 * donnees[i * 4 + 2]);
    gris[i] = valeur;
    histogramme[valeur]++;
  }
  // Étirement entre les centiles 0,1 % et 95 % : le papier devient blanc, l'encre noire. Un bas plus sévère prendrait un bandeau gris (en-tête de tableau) pour de l'encre et l'effacerait.
  let cumul = 0;
  let bas = 0;
  let haut = 255;
  for (let v = 0; v < 256; v++) { cumul += histogramme[v]; if (cumul >= total * 0.001) { bas = v; break; } }
  cumul = 0;
  for (let v = 255; v >= 0; v--) { cumul += histogramme[v]; if (cumul >= total * 0.05) { haut = v; break; } }
  if (haut - bas >= 20) for (let i = 0; i < total; i++) gris[i] = Math.max(0, Math.min(255, Math.round(((gris[i] - bas) * 255) / (haut - bas))));

  // Filets : suites d'encre plus longues que LONGUEUR_FILET de la largeur, en ligne puis en colonne ; ils sont effacés avec 2 pixels de marge.
  const longueur = Math.max(20, Math.round(largeur * LONGUEUR_FILET));
  const effacer = new Uint8Array(total);
  for (let y = 0; y < hauteur; y++) {
    let debut = -1;
    for (let x = 0; x <= largeur; x++) {
      const encre = x < largeur && gris[y * largeur + x] < SEUIL_ENCRE;
      if (encre && debut < 0) debut = x;
      if (!encre && debut >= 0) {
        if (x - debut >= longueur) for (let k = Math.max(0, y - 2); k <= Math.min(hauteur - 1, y + 2); k++) effacer.fill(1, k * largeur + debut, k * largeur + x);
        debut = -1;
      }
    }
  }
  for (let x = 0; x < largeur; x++) {
    let debut = -1;
    for (let y = 0; y <= hauteur; y++) {
      const encre = y < hauteur && gris[y * largeur + x] < SEUIL_ENCRE;
      if (encre && debut < 0) debut = y;
      if (!encre && debut >= 0) {
        if (y - debut >= longueur) for (let k = Math.max(0, x - 2); k <= Math.min(largeur - 1, x + 2); k++) for (let j = debut; j < y; j++) effacer[j * largeur + k] = 1;
        debut = -1;
      }
    }
  }
  for (let i = 0; i < total; i++) {
    const valeur = effacer[i] ? 255 : gris[i];
    donnees[i * 4] = valeur;
    donnees[i * 4 + 1] = valeur;
    donnees[i * 4 + 2] = valeur;
    donnees[i * 4 + 3] = 255;
  }
}

/**
 * Un mot de trois signes ou plus est gardé même avec une confiance nulle : l'OCR donne 0 à des mots parfaitement lus quand un reste de filet les touche
 * (« ACHAT », « 304 » d'un montant), et le bruit (taches, traits) ne forme presque jamais de mots de plusieurs lettres ou chiffres.
 * Un mot de deux signes doit être lu avec une confiance d'au moins 30, un signe seul avec 30 (chiffre) ou 75 (lettre ou symbole).
 */
const motUtile = (mot: MotOcr) => {
  const texte = mot.text.trim();
  if (!aDuTexte(texte)) return false;
  if (texte.length >= 3) return mot.confidence >= CONFIANCE_MINIMALE;
  if (texte.length === 2) return mot.confidence >= 30;
  return /\d/.test(texte) ? mot.confidence >= 30 : mot.confidence >= CONFIANCE_SIGNE_ISOLE;
};
const mediane = (valeurs: number[]) => {
  const tri = [...valeurs].sort((a, b) => a - b);
  const milieu = Math.floor(tri.length / 2);
  return tri.length % 2 ? tri[milieu] : (tri[milieu - 1] + tri[milieu]) / 2;
};

/**
 * Mots gardés d'une ligne. Un ou deux chiffres suivis d'un groupe de trois chiffres (le « 1 » de « 1 000,000 », le « 17 » de « 17 812,500 ») sont toujours gardés,
 * quelle que soit la confiance : sur certains appareils l'OCR donne une confiance basse à ce chiffre de tête, et le perdre change le montant de mille.
 */
function gardesDeLigne(ligne: MotOcr[]): MotOcr[] {
  const tries = [...ligne].sort((a, b) => a.bbox.x0 - b.bbox.x0);
  const gardes = tries.filter((mot, i) => {
    if (motUtile(mot)) return true;
    const suivant = tries[i + 1]?.text.trim() ?? "";
    // le signe du débit peut être collé à ce chiffre de tête (« -4 817,67 »)
    return /^[-−–—]?\d{1,2}$/.test(mot.text.trim()) && /^\d{3}(?:[,.]\d+)?$/.test(suivant) && (tries[i + 1].bbox.x0 - mot.bbox.x1) < (mot.bbox.y1 - mot.bbox.y0) * 1.5;
  });
  return gardes;
}

/**
 * Lignes lues par l'OCR → morceaux de texte positionnés comme ceux d'un PDF. Tous les mots d'une ligne prennent la même hauteur de base (la médiane) :
 * sans cela, un « p » ou un « g » descend plus bas que ses voisins et la reconstruction du tableau coupe une ligne en deux.
 */
export function lignesVersItems(lignes: MotOcr[][], echelle: number, hauteurPage: number): PdfTextItem[] {
  const items: PdfTextItem[] = [];
  for (const ligne of lignes) {
    const mots = gardesDeLigne(ligne);
    if (!mots.length) continue;
    const y = mediane(mots.map((mot) => hauteurPage - mot.bbox.y1 / echelle));
    const h = mediane(mots.map((mot) => (mot.bbox.y1 - mot.bbox.y0) / echelle));
    for (const mot of mots) items.push({ str: mot.text.trim(), x: mot.bbox.x0 / echelle, y, w: (mot.bbox.x1 - mot.bbox.x0) / echelle, h });
  }
  return items;
}

/** Mots de l'OCR → morceaux de texte positionnés comme ceux d'un PDF (points, origine en bas à gauche) : tout le reste de la conversion s'applique tel quel. */
export function motsVersItems(mots: MotOcr[], echelle: number, hauteurPage: number): PdfTextItem[] {
  return mots
    .filter(motUtile)
    .map((mot) => ({
      str: mot.text.trim(),
      x: mot.bbox.x0 / echelle,
      y: hauteurPage - mot.bbox.y1 / echelle,
      w: (mot.bbox.x1 - mot.bbox.x0) / echelle,
      h: (mot.bbox.y1 - mot.bbox.y0) / echelle,
    }));
}

/** Mots d'un résultat de reconnaissance, qu'ils soient à plat (`words`) ou imbriqués dans les blocs. */
export function motsDeResultat(data: unknown): MotOcr[] {
  const resultat = data as { words?: MotOcr[]; blocks?: { paragraphs?: { lines?: { words?: MotOcr[] }[] }[] }[] | null };
  if (Array.isArray(resultat?.words) && resultat.words.length) return resultat.words;
  const mots: MotOcr[] = [];
  for (const bloc of resultat?.blocks ?? []) for (const paragraphe of bloc.paragraphs ?? []) for (const ligne of paragraphe.lines ?? []) mots.push(...(ligne.words ?? []));
  return mots;
}

/** Lignes d'un résultat de reconnaissance, chacune avec ses mots ; à défaut de structure, chaque mot est sa propre ligne. */
export function lignesDeResultat(data: unknown): MotOcr[][] {
  const resultat = data as { blocks?: { paragraphs?: { lines?: { words?: MotOcr[] }[] }[] }[] | null };
  const lignes: MotOcr[][] = [];
  for (const bloc of resultat?.blocks ?? []) for (const paragraphe of bloc.paragraphs ?? []) for (const ligne of paragraphe.lines ?? []) if (ligne.words?.length) lignes.push(ligne.words);
  return lignes.length ? lignes : motsDeResultat(data).map((mot) => [mot]);
}

const DATE_OPERATION = /^\d{2}[-/.]\d{2}[-/.]\d{4}$/;
const MONTANT_VALIDE = /(?<![\d,.])(?:\d{1,3}(?: \d{3})+|\d+)[,.]\d{2,3}(?!\d)/g;
/** Un « groupe de milliers » qui commence par un zéro (« 000,000 ») n'existe pas : le début du montant a été perdu. */
const MONTANT_TRONQUE = /(?<![\d,. ])0\d{2}[,.]\d{2,3}(?!\d)/;

/** Une rangée du tableau (une ligne de date et ce qui l'entoure) est-elle complète : au moins deux montants intacts et un libellé ? */
export function rangeeComplete(texte: string): boolean {
  if (MONTANT_TRONQUE.test(texte)) return false;
  const montants = texte.match(MONTANT_VALIDE)?.length ?? 0;
  const libelle = texte.replace(/\d{2}[-/.]\d{2}[-/.]\d{4}/g, " ").replace(MONTANT_VALIDE, " ");
  return montants >= 2 && (libelle.match(/\p{L}{3,}/gu)?.length ?? 0) >= 1;
}

/**
 * Bandes de la page à relire : les rangées d'un tableau de mouvements (une date en première colonne) auxquelles il manque un montant ou le libellé.
 * Cela ne s'applique que si la plupart des rangées de la page sont complètes (un relevé à colonnes Débit et Crédit) : sur un autre document, rien n'est relu.
 */
export function bandesASurveiller(mots: MotOcr[], largeur: number): { y0: number; y1: number }[] {
  const dates = mots.filter((m) => DATE_OPERATION.test(m.text.trim()) && m.bbox.x0 < largeur * 0.22);
  if (dates.length < 3) return [];
  const rangees = dates.map((d) => {
    const h = d.bbox.y1 - d.bbox.y0;
    const centre = (d.bbox.y0 + d.bbox.y1) / 2;
    const dansLaRangee = mots.filter((m) => Math.abs((m.bbox.y0 + m.bbox.y1) / 2 - centre) <= h * 0.9).sort((a, b) => a.bbox.x0 - b.bbox.x0);
    return { y0: d.bbox.y0 - h * 0.9, y1: d.bbox.y1 + h * 0.9, complete: rangeeComplete(dansLaRangee.map((m) => m.text).join(" ")) };
  });
  if (rangees.filter((r) => r.complete).length < rangees.length * 0.5) return [];
  return rangees.filter((r) => !r.complete).map(({ y0, y1 }) => ({ y0, y1 }));
}

export interface ColonnesMontants {
  debit: number;
  credit: number;
  demi: number;
}

/** Centres (en points) des colonnes Débit et Crédit, d'après les intitulés lus sur la première page qui les porte ; null si le document n'a pas ces deux colonnes. */
export function colonnesMontants(pages: PdfTextItem[][]): ColonnesMontants | null {
  for (const items of pages) {
    const debit = items.find((i) => /^d[ée]bit$/i.test(i.str.trim()));
    const credit = items.find((i) => /^cr[ée]dit$/i.test(i.str.trim()));
    if (debit && credit) {
      const [cd, cc] = [debit.x + debit.w / 2, credit.x + credit.w / 2];
      return { debit: cd, credit: cc, demi: Math.abs(cc - cd) / 2 };
    }
  }
  return null;
}

const MONTANT_RELU = /^\d{1,3}(?: \d{3})*[,.]\d{2,3}$|^\d+[,.]\d{2,3}$/;

/** Montants relus dans une colonne : ils remplacent, sur leur rangée, ce que la première lecture avait mis dans cette colonne (un montant perdu ou abîmé). */
export function fusionnerMontantsRelus(items: PdfTextItem[], relus: PdfTextItem[], colonne: { x0: number; x1: number }): PdfTextItem[] {
  const dansLaColonne = (i: PdfTextItem) => i.x + i.w / 2 >= colonne.x0 && i.x + i.w / 2 <= colonne.x1;
  const rangeeDe = (i: PdfTextItem) => i.y + i.h / 2;
  const valides = relus.filter((r) => MONTANT_RELU.test(r.str));
  const restants = items.filter((i) => !(dansLaColonne(i) && valides.some((r) => Math.abs(rangeeDe(i) - rangeeDe(r)) <= 0.8 * Math.max(i.h, r.h))));
  return [...restants, ...valides];
}

type Zone = { x0: number; y0: number; x1: number; y1: number };

/** Une date d'opération plausible (jour 1 à 31, mois 1 à 12) : « 09/14/26 » est une date mal lue. */
export const dateLue = (texte: string) => /^(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](\d{2}|\d{4})$/.test(texte.trim());
const DATE_A_PEU_PRES = /^\d{2}[-/.]\d{2}[-/.](\d{2}|\d{4})$/;
const dansLaZone = (m: MotOcr, z: Zone) => {
  const x = (m.bbox.x0 + m.bbox.x1) / 2;
  const y = (m.bbox.y0 + m.bbox.y1) / 2;
  return x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1;
};

/**
 * Relevé à colonnes « Date · Libellé · Valeur » dont la date est écrite à mi-hauteur d'un libellé sur deux lignes : la lecture de la page
 * mélange alors la date et le libellé, et l'opération entière serait perdue. La date de valeur, isolée, reste lisible : elle donne la place
 * de chaque opération. Renvoie les cases « Date » à relire une à une et la colonne des libellés à relire seule ; null si tout est lisible.
 */
export function zonesARelire(mots: MotOcr[]): { dates: Zone[]; libelles: Zone } | null {
  const titre = (modele: RegExp) => mots.find((m) => modele.test(m.text.trim()));
  const date = titre(/^date$/i);
  const libelle = titre(/^libell[ée]$/i);
  const valeur = titre(/^valeur$/i);
  if (!date || !libelle || !valeur) return null;
  const cx = (m: MotOcr) => (m.bbox.x0 + m.bbox.x1) / 2;
  const cy = (m: MotOcr) => (m.bbox.y0 + m.bbox.y1) / 2;
  const hTitre = date.bbox.y1 - date.bbox.y0;
  if (Math.abs(cy(libelle) - cy(date)) > hTitre * 2 || Math.abs(cy(valeur) - cy(date)) > hTitre * 2) return null;
  const sous = mots.filter((m) => m.bbox.y0 > valeur.bbox.y1);
  const valeurs = sous.filter((m) => DATE_A_PEU_PRES.test(m.text.trim()) && Math.abs(cx(m) - cx(valeur)) <= (valeur.bbox.x1 - valeur.bbox.x0));
  if (valeurs.length < 3) return null;
  const h = mediane(valeurs.map((m) => m.bbox.y1 - m.bbox.y0));
  const dates = sous.filter((m) => dateLue(m.text) && Math.abs(cx(m) - cx(date)) < (cx(libelle) - cx(date)) / 2);
  if (valeurs.every((v) => dates.some((d) => Math.abs(cy(d) - cy(v)) < h))) return null;
  const x0 = Math.max(0, Math.min(date.bbox.x0, ...dates.map((m) => m.bbox.x0)) - h);
  const x1 = Math.max(date.bbox.x1, ...dates.map((m) => m.bbox.x1)) + h * 0.5;
  return {
    dates: valeurs.map((v) => ({ x0, x1, y0: v.bbox.y0 - h * 0.5, y1: v.bbox.y1 + h * 0.5 })),
    libelles: { x0: x1, x1: Math.min(...valeurs.map((m) => m.bbox.x0)) - h * 0.5, y0: Math.max(date.bbox.y1, libelle.bbox.y1, valeur.bbox.y1) + h, y1: Math.max(...valeurs.map((m) => m.bbox.y1)) + h * 3 },
  };
}

/** Une relecture d'un montant : la case (page et rectangle en points, origine en bas à gauche) et ce qui y a été lu. */
export interface CaseRelue {
  page: number;
  x0: number;
  x1: number;
  y: number;
  h: number;
  texte: string;
}

const milieu = (i: PdfTextItem) => ({ x: i.x + i.w / 2, y: i.y + i.h / 2 });
const dansLaCase = (i: PdfTextItem, c: CaseRelue) => milieu(i).x >= c.x0 && milieu(i).x <= c.x1 && Math.abs(milieu(i).y - (c.y + c.h / 2)) <= c.h * 0.8;

/**
 * Applique les relectures une par une. Une relecture n'est gardée que si le relevé la prouve : le solde d'une ligne se referme, ou les totaux
 * tombent juste au centime. Réduire l'écart global ne suffit pas : un montant faux peut le réduire aussi.
 */
export function retenirCorrections(pages: PdfTextItem[][], relues: CaseRelue[]): PdfTextItem[][] {
  let courantes = pages;
  let qualite = qualiteReleve(courantes);
  for (const c of relues) {
    if (qualite.ecart === null || qualite.ecart <= 0.005) break;
    const item: PdfTextItem = { str: c.texte, x: c.x0 + (c.x1 - c.x0) * 0.25, y: c.y, w: (c.x1 - c.x0) * 0.5, h: c.h };
    const essai = courantes.map((items, i) => (i === c.page ? [...items.filter((it) => !dansLaCase(it, c)), item] : items));
    const apres = qualiteReleve(essai);
    const soldeReferme = apres.suspectes !== null && qualite.suspectes !== null && apres.suspectes < qualite.suspectes;
    if (apres.ecart !== null && apres.lignes >= qualite.lignes && (soldeReferme || apres.ecart <= 0.005)) {
      courantes = essai;
      qualite = apres;
    }
  }
  return courantes;
}

/** Cases « Débit » et « Crédit » de chaque rangée d'opération (repérée par son solde ou ses montants), hors lignes de totaux et de soldes. */
export function casesDeMontants(pages: PdfTextItem[][]): Omit<CaseRelue, "texte">[] {
  const colonnes = colonnesMontants(pages);
  if (!colonnes) return [];
  const solde = pages.flat().find((i) => /^solde$/i.test(i.str.trim()));
  return pages.flatMap((items, page) => {
    const titre = items.find((i) => /^d[ée]bit$/i.test(i.str.trim()));
    const montants = items.filter((i) => {
      if (!/\d[,.]\d{2,3}$/.test(i.str.trim()) || (titre && i.y >= titre.y)) return false;
      const x = milieu(i).x;
      const dansSolde = solde ? Math.abs(x - milieu(solde).x) <= colonnes.demi : false;
      return dansSolde || Math.abs(x - colonnes.debit) <= colonnes.demi || Math.abs(x - colonnes.credit) <= colonnes.demi;
    });
    const rangees: PdfTextItem[] = [];
    for (const m of montants) {
      const ligne = items.filter((i) => Math.abs(i.y - m.y) <= m.h * 0.8).map((i) => i.str).join(" ");
      if (!/\b(tota(l|ux)|solde)\b/i.test(ligne) && !rangees.some((r) => Math.abs(r.y - m.y) <= m.h * 0.8)) rangees.push(m);
    }
    return rangees.flatMap((r) => [colonnes.debit, colonnes.credit].map((centre) => ({ page, x0: centre - colonnes.demi * 0.95, x1: centre + colonnes.demi * 0.95, y: r.y, h: r.h })));
  });
}

/** Relit seules, agrandies, les cases de montants d'un relevé dont les totaux ne tombent pas juste (un « 4 » de tête perdu change tout). */
async function corrigerMontants(fichier: File, pages: PdfTextItem[][]): Promise<PdfTextItem[][]> {
  const ecart = qualiteReleve(pages).ecart;
  const cases = ecart !== null && ecart > 0.005 ? casesDeMontants(pages) : [];
  if (!cases.length) return pages;
  const [pdfjs, worker, tesseract] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url"), import("tesseract.js")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise;
  const lecteur = await tesseract.createWorker("fra", 1, ADRESSES());
  const relues: CaseRelue[] = [];
  try {
    await lecteur.setParameters({ tessedit_pageseg_mode: "7" as never, tessedit_char_whitelist: "0123456789, -" });
    for (const n of new Set(cases.map((c) => c.page))) {
      const page = await doc.getPage(n + 1);
      const vue = page.getViewport({ scale: ECHELLE_OCR });
      const canevas = document.createElement("canvas");
      canevas.width = Math.ceil(vue.width);
      canevas.height = Math.ceil(vue.height);
      const contexte = canevas.getContext("2d");
      if (!contexte) continue;
      await page.render({ canvasContext: contexte, viewport: vue }).promise;
      const image = contexte.getImageData(0, 0, canevas.width, canevas.height);
      preparerPourOcr(image.data, canevas.width, canevas.height);
      contexte.putImageData(image, 0, 0);
      for (const c of cases.filter((x) => x.page === n)) {
        const x0 = c.x0 * ECHELLE_OCR;
        const y0 = (vue.height / ECHELLE_OCR - c.y - c.h * 1.5) * ECHELLE_OCR;
        const largeur = (c.x1 - c.x0) * ECHELLE_OCR;
        const hauteur = c.h * 2 * ECHELLE_OCR;
        const decoupe = document.createElement("canvas");
        decoupe.width = Math.round(largeur * 2);
        decoupe.height = Math.round(hauteur * 2);
        decoupe.getContext("2d")?.drawImage(canevas, x0, y0, largeur, hauteur, 0, 0, decoupe.width, decoupe.height);
        const { data } = await lecteur.recognize(decoupe, {}, { blocks: true });
        const texte = lignesDeResultat(data).flat().map((m) => m.text.trim()).join(" ").replace(/^[-\s]+/, "").trim();
        if (MONTANT_RELU.test(texte)) relues.push({ ...c, texte });
      }
      canevas.width = 0;
      canevas.height = 0;
    }
  } finally {
    await lecteur.terminate();
    await doc.destroy();
  }
  return retenirCorrections(pages, relues);
}

export interface ProgressionOcr {
  page: number;
  pages: number;
}

/** Adresses des fichiers de l'OCR : tous servis par l'application elle-même (jamais depuis un site tiers), pour que le PDF ne quitte jamais l'appareil. */
const ADRESSES = () => ({
  workerPath: new URL("/ocr/worker.min.js", window.location.origin).href,
  corePath: new URL("/ocr/core", window.location.origin).href,
  langPath: new URL("/ocr/lang", window.location.origin).href,
});

/** Nombre de lecteurs de caractères qui travaillent en même temps : la moitié des cœurs, entre 1 et 6, sans dépasser le nombre de pages. */
export const nombreDeLecteurs = (pages: number, coeurs: number = typeof navigator === "undefined" ? 4 : navigator.hardwareConcurrency || 4) => Math.max(1, Math.min(pages, 6, Math.floor(coeurs / 2)));

/**
 * Lit un PDF sans texte (scan, photo) par reconnaissance de caractères, dans le navigateur : chaque page est dessinée, préparée puis lue ; le résultat a
 * la forme d'un PDF avec texte. Plusieurs lecteurs travaillent en parallèle, chacun prenant la page suivante dès qu'il a fini la sienne.
 */
export async function lirePdfParOcr(fichier: File, options: { onProgression?: (p: ProgressionOcr) => void; signal?: AbortSignal } = {}): Promise<PdfTextItem[][]> {
  return corrigerMontants(fichier, await lireLeReleve(fichier, options));
}

async function lireLeReleve(fichier: File, options: { onProgression?: (p: ProgressionOcr) => void; signal?: AbortSignal }): Promise<PdfTextItem[][]> {
  const premiere = await lireLesPages(fichier, options, false);
  // Relevé dont des dates sont illisibles, et à qui il manque des dates ou dont les totaux ne tombent pas juste : relecture des dates et des
  // libellés, colonne par colonne. Elle n'est gardée que si elle fait mieux sans rien perdre : une lecture complète et exacte n'est jamais touchée.
  if (!premiere.datesIllisibles) return premiere.pages;
  const avant = qualiteReleve(premiere.pages);
  const ecart = (q: { ecart: number | null }) => q.ecart ?? 0;
  if (avant.sansDate === 0 && ecart(avant) <= 0.005) return premiere.pages;
  const seconde = await lireLesPages(fichier, options, true);
  const apres = qualiteReleve(seconde.pages);
  const rienDePerdu = apres.lignes >= avant.lignes && ecart(apres) <= ecart(avant) + 0.005 && apres.sansDate <= avant.sansDate;
  const mieux = apres.lignes > avant.lignes || ecart(apres) < ecart(avant) - 0.005 || apres.sansDate < avant.sansDate;
  return rienDePerdu && mieux ? seconde.pages : premiere.pages;
}

async function lireLesPages(fichier: File, options: { onProgression?: (p: ProgressionOcr) => void; signal?: AbortSignal }, relireLesColonnes: boolean): Promise<{ pages: PdfTextItem[][]; datesIllisibles: boolean }> {
  let datesIllisibles = false;
  const [pdfjs, worker, tesseract] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url"), import("tesseract.js")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise;
  const lecteurs = await Promise.all(Array.from({ length: nombreDeLecteurs(doc.numPages) }, () => tesseract.createWorker("fra", 1, ADRESSES())));
  const pages: PdfTextItem[][] = new Array(doc.numPages);
  let suivante = 1;
  let terminees = 0;
  try {
    await Promise.all(
      lecteurs.map(async (lecteur) => {
        for (;;) {
          if (options.signal?.aborted) throw new DOMException("Lecture annulée", "AbortError");
          const n = suivante++;
          if (n > doc.numPages) return;
          const page = await doc.getPage(n);
          const vue = page.getViewport({ scale: ECHELLE_OCR });
          const canevas = document.createElement("canvas");
          canevas.width = Math.ceil(vue.width);
          canevas.height = Math.ceil(vue.height);
          const contexte = canevas.getContext("2d");
          if (!contexte) throw new Error("Dessin de la page impossible");
          await page.render({ canvasContext: contexte, viewport: vue }).promise;
          const image = contexte.getImageData(0, 0, canevas.width, canevas.height);
          preparerPourOcr(image.data, canevas.width, canevas.height);
          contexte.putImageData(image, 0, 0);
          const { data } = await lecteur.recognize(canevas, {}, { blocks: true });
          let lignes = lignesDeResultat(data);
          // Rangées de relevé incomplètes (montant ou libellé perdu) : la bande est relue seule, à plus grande échelle, et remplace la lecture d'origine si elle est complète.
          for (const bande of bandesASurveiller(lignes.flat(), canevas.width)) {
            const hauteurBande = Math.max(8, Math.round(bande.y1 - bande.y0));
            const y0 = Math.max(0, Math.round(bande.y0));
            const relue = document.createElement("canvas");
            relue.width = Math.round(canevas.width * 1.5);
            relue.height = Math.round(hauteurBande * 1.5);
            relue.getContext("2d")?.drawImage(canevas, 0, y0, canevas.width, hauteurBande, 0, 0, relue.width, relue.height);
            await lecteur.setParameters({ tessedit_pageseg_mode: "6" as never });
            const { data: donneesBande } = await lecteur.recognize(relue, {}, { blocks: true });
            await lecteur.setParameters({ tessedit_pageseg_mode: "3" as never });
            const lignesBande = lignesDeResultat(donneesBande).map((ligne) => ligne.map((mot) => ({ ...mot, bbox: { x0: mot.bbox.x0 / 1.5, x1: mot.bbox.x1 / 1.5, y0: mot.bbox.y0 / 1.5 + y0, y1: mot.bbox.y1 / 1.5 + y0 } })));
            if (!rangeeComplete(lignesBande.map((l) => l.map((m) => m.text).join(" ")).join(" "))) continue;
            lignes = [...lignes.filter((l) => { const centre = l.reduce((t, m) => t + (m.bbox.y0 + m.bbox.y1) / 2, 0) / l.length; return centre < bande.y0 || centre > bande.y1; }), ...lignesBande];
          }
          const zones = zonesARelire(lignes.flat());
          if (zones) datesIllisibles = true;
          if (zones && relireLesColonnes) {
            // Une zone de la page, lue seule (agrandie), ses mots replacés aux coordonnées de la page.
            const lireZone = async (z: Zone, agrandissement: number, mode: string, caracteres: string) => {
              const decoupe = document.createElement("canvas");
              decoupe.width = Math.round((z.x1 - z.x0) * agrandissement);
              decoupe.height = Math.round((z.y1 - z.y0) * agrandissement);
              decoupe.getContext("2d")?.drawImage(canevas, z.x0, z.y0, z.x1 - z.x0, z.y1 - z.y0, 0, 0, decoupe.width, decoupe.height);
              await lecteur.setParameters({ tessedit_pageseg_mode: mode as never, tessedit_char_whitelist: caracteres });
              const { data: relu } = await lecteur.recognize(decoupe, {}, { blocks: true });
              return lignesDeResultat(relu).map((ligne) => ligne.map((mot) => ({ ...mot, bbox: { x0: mot.bbox.x0 / agrandissement + z.x0, x1: mot.bbox.x1 / agrandissement + z.x0, y0: mot.bbox.y0 / agrandissement + z.y0, y1: mot.bbox.y1 / agrandissement + z.y0 } })));
            };
            const sans = (z: Zone) => (lignes = lignes.map((l) => l.filter((m) => !dansLaZone(m, z))).filter((l) => l.length > 0));
            const libelles = await lireZone(zones.libelles, 1, "6", "");
            if (libelles.length) {
              sans(zones.libelles);
              lignes.push(...libelles);
            }
            for (const z of zones.dates) {
              const mots = (await lireZone(z, 2, "7", "0123456789/")).flat();
              const texte = mots.map((m) => m.text.trim()).join("");
              if (!dateLue(texte)) continue;
              sans(z);
              lignes.push([{ text: texte, confidence: 100, bbox: { x0: Math.min(...mots.map((m) => m.bbox.x0)), x1: Math.max(...mots.map((m) => m.bbox.x1)), y0: Math.min(...mots.map((m) => m.bbox.y0)), y1: Math.max(...mots.map((m) => m.bbox.y1)) } }]);
            }
            await lecteur.setParameters({ tessedit_pageseg_mode: "3" as never, tessedit_char_whitelist: "" });
          }
          pages[n - 1] = lignesVersItems(lignes, ECHELLE_OCR, vue.height / ECHELLE_OCR);
          canevas.width = 0;
          canevas.height = 0;
          options.onProgression?.({ page: ++terminees, pages: doc.numPages });
        }
      }),
    );
  } finally {
    await Promise.all(lecteurs.map((l) => l.terminate()));
    await doc.destroy();
  }
  return { pages, datesIllisibles };
}

/**
 * Relecture ciblée des colonnes Débit et Crédit d'un relevé : chaque colonne est découpée sur toute la hauteur du tableau et lue seule, avec pour seuls
 * caractères possibles les chiffres, l'espace et la virgule. C'est la lecture la plus fiable d'un montant ; elle sert quand les totaux du relevé ne tombent pas juste.
 */
export async function relireMontantsParColonnes(fichier: File, pages: PdfTextItem[][], options: { onProgression?: (p: ProgressionOcr) => void } = {}): Promise<PdfTextItem[][]> {
  const colonnes = colonnesMontants(pages);
  if (!colonnes) return pages;
  const [pdfjs, worker, tesseract] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url"), import("tesseract.js")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) }).promise;
  const lecteur = await tesseract.createWorker("fra", 1, ADRESSES());
  const resultat = pages.map((items) => [...items]);
  try {
    await lecteur.setParameters({ tessedit_pageseg_mode: "6" as never, tessedit_char_whitelist: "0123456789, " });
    for (let n = 1; n <= doc.numPages && n <= pages.length; n++) {
      options.onProgression?.({ page: n, pages: doc.numPages });
      const items = pages[n - 1];
      const entetes = items.filter((i) => /^(d[ée]bit|cr[ée]dit)$/i.test(i.str.trim()));
      const dates = items.filter((i) => /^\d{2}[-/.]\d{2}[-/.]\d{4}$/.test(i.str.trim()));
      if (!dates.length) continue;
      const page = await doc.getPage(n);
      const vue = page.getViewport({ scale: ECHELLE_OCR });
      const hauteurPage = vue.height / ECHELLE_OCR;
      const canevas = document.createElement("canvas");
      canevas.width = Math.ceil(vue.width);
      canevas.height = Math.ceil(vue.height);
      const contexte = canevas.getContext("2d");
      if (!contexte) continue;
      await page.render({ canvasContext: contexte, viewport: vue }).promise;
      const image = contexte.getImageData(0, 0, canevas.width, canevas.height);
      preparerPourOcr(image.data, canevas.width, canevas.height);
      contexte.putImageData(image, 0, 0);
      // Du bas de l'en-tête à la dernière opération de la page : ni le pied de page ni l'en-tête ne sont lus.
      const haut = entetes.length ? Math.max(...entetes.map((i) => i.y)) : Math.max(...dates.map((i) => i.y)) + 40;
      const derniere = dates.reduce((m, i) => (i.y < m.y ? i : m), dates[0]);
      const y0 = Math.max(0, Math.round((hauteurPage - haut) * ECHELLE_OCR + 4));
      const y1 = Math.min(canevas.height, Math.round((hauteurPage - (derniere.y - derniere.h * 2.2)) * ECHELLE_OCR));
      if (y1 - y0 < 20) continue;
      for (const centre of [colonnes.debit, colonnes.credit]) {
        const x0 = Math.max(0, Math.round((centre - colonnes.demi * 0.95) * ECHELLE_OCR));
        const x1 = Math.min(canevas.width, Math.round((centre + colonnes.demi * 0.95) * ECHELLE_OCR));
        const bande = document.createElement("canvas");
        bande.width = x1 - x0;
        bande.height = y1 - y0;
        bande.getContext("2d")?.drawImage(canevas, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
        const { data } = await lecteur.recognize(bande, {}, { blocks: true });
        const relus: PdfTextItem[] = lignesDeResultat(data).flatMap((ligne) => {
          const mots = ligne.filter((m) => m.text.trim());
          if (!mots.length) return [];
          const bx0 = Math.min(...mots.map((m) => m.bbox.x0));
          const bx1 = Math.max(...mots.map((m) => m.bbox.x1));
          const by0 = Math.min(...mots.map((m) => m.bbox.y0));
          const by1 = Math.max(...mots.map((m) => m.bbox.y1));
          return [{ str: mots.map((m) => m.text.trim()).join(" "), x: (x0 + bx0) / ECHELLE_OCR, y: hauteurPage - (y0 + by1) / ECHELLE_OCR, w: (bx1 - bx0) / ECHELLE_OCR, h: (by1 - by0) / ECHELLE_OCR }];
        });
        resultat[n - 1] = fusionnerMontantsRelus(resultat[n - 1], relus, { x0: x0 / ECHELLE_OCR, x1: x1 / ECHELLE_OCR });
        bande.width = 0;
        bande.height = 0;
      }
      canevas.width = 0;
      canevas.height = 0;
    }
  } finally {
    await lecteur.terminate();
    await doc.destroy();
  }
  return resultat;
}
