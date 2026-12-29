import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { avecMesure, claudeAvailable, claudeExtractPage, champsByTypeFromClaude, corrigerDossier } from "./claudeExtract.js";
import {
  RuspinaReviewRequired,
  ruspinaApplies,
  ruspinaChampsPourType,
  ruspinaProcess,
  ruspinaVersPages,
} from "./ruspinaOcr.js";

/**
 * Extraction des pièces du module Gestion de stock (facture d'achat, facture
 * de vente, déclaration douanière). Trois moteurs, dans cet ordre :
 *
 *  1. le moteur RUSPINA (conteneur dédié, voir ruspinaOcr.js) pour les
 *     sociétés qu'il couvre ;
 *  2. Claude (API Anthropic, vision) si ANTHROPIC_API_KEY est configurée ;
 *  3. rien d'autre : sans moteur disponible, l'extraction échoue avec un
 *     message clair (`ExtractionUnavailableError`) au lieu de produire une
 *     lecture approximative. Il n'y a plus d'OCR ni de règles locales.
 *
 * Le résultat est toujours proposé à l'utilisateur pour confirmation avant
 * d'être appliqué (voir StockMouvementFormSheet).
 */

/** Aucun moteur d'extraction n'a pu lire le document. */
export class ExtractionUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = "ExtractionUnavailableError";
    this.code = "EXTRACTION_UNAVAILABLE";
  }
}

const AUCUN_MOTEUR =
  "Aucun moteur d'extraction n'est configuré pour cette société. Renseignez la clé ANTHROPIC_API_KEY (ou activez le moteur RUSPINA), ou saisissez la pièce à la main.";

const execFileAsync = promisify(execFile);
// Pages lues par fichier (OCR_MAX_PAGES pour ajuster). Un fichier plus long est coupé et l'écran en est prévenu.
export const MAX_PAGES = Number(process.env.OCR_MAX_PAGES) || 60;
// Pages envoyées en même temps au modèle : au-delà, les limites de débit du service font échouer des pages.
const CONCURRENCE = Number(process.env.OCR_CONCURRENCE) || 4;
// Plus grand côté (pixels) des pages rendues pour le modèle. Au-delà de ~1568 px
// l'API réduit elle-même l'image : envoyer plus gros ne lit pas mieux et coûte
// beaucoup plus de jetons. PAGE_MAX_PX (environnement) pour ajuster.
const PAGE_MAX_PX = Number(process.env.PAGE_MAX_PX) || 1568;

/** Exécute `travail` sur chaque élément, `limite` à la fois, en gardant l'ordre des résultats. */
export async function enParallele(elements, limite, travail) {
  const resultats = new Array(elements.length);
  let suivant = 0;
  const ouvriers = Array.from({ length: Math.max(1, Math.min(limite, elements.length)) }, async () => {
    for (;;) {
      const i = suivant++;
      if (i >= elements.length) return;
      resultats[i] = await travail(elements[i], i);
    }
  });
  await Promise.all(ouvriers);
  return resultats;
}

/** Nombre de pages d'un PDF, 0 si illisible. */
export async function nombrePagesPdf(buffer) {
  try {
    const pdfParse = (await import("pdf-parse")).default;
    const r = await pdfParse(buffer, { max: 1 });
    return Number(r.numpages) || 0;
  } catch {
    return 0;
  }
}

/** Phrase montrée à l'écran quand une page n'a pas pu être lue (le détail technique reste dans le journal). */
export function messageErreurPage(err) {
  if (err?.code === "REPONSE_TRONQUEE") return "page trop dense pour être lue en une fois : à saisir à la main";
  const statut = Number(err?.status) || 0;
  if (statut === 429 || statut === 529 || statut >= 500) return "service d'extraction surchargé ou indisponible : relancez la lecture";
  return "lecture impossible : à saisir à la main ou à relancer";
}

function aiAvailable() {
  return claudeAvailable();
}

async function aiExtractPage(params) {
  try {
    return await claudeExtractPage(params);
  } catch (err) {
    console.error(`[ocr] Claude en échec : ${err.message}`);
    throw err;
  }
}

/** Log explicite du fournisseur réellement utilisé : sans lui, une clé absente
 * ou un appel en échec seraient indiscernables d'un import réussi. */
function logProvider() {
  console.log(aiAvailable() ? "[ocr] extraction via Claude" : "[ocr] aucun modèle de vision configuré");
}

function decodeDataUrl(dataUrl) {
  const m = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (!m) throw new Error("Fichier invalide");
  return { mime: m[1], buffer: Buffer.from(m[2], "base64") };
}

const estPdf = (mime) => mime === "application/pdf";
const estPriseEnCharge = (mime) => estPdf(mime) || mime.startsWith("image/");

// ── Lecture des fichiers (aucun OCR : texte numérique d'un PDF et rendu image) ──

/** Texte par page d'un PDF numérique (pas de rendu image nécessaire). */
export async function tryPdfTextPages(buffer) {
  try {
    const pdfParse = (await import("pdf-parse")).default;
    const pages = [];
    await pdfParse(buffer, {
      max: MAX_PAGES,
      pagerender: async (pageData) => {
        const content = await pageData.getTextContent();
        const texte = content.items.map((it) => it.str).join(" ");
        pages.push(texte);
        return texte;
      },
    });
    return pages;
  } catch (err) {
    console.error("[ocr] lecture du texte du PDF impossible", err.message);
    return [];
  }
}

/** Rastérise chaque page du PDF (poppler) en PNG, jusqu'à MAX_PAGES. */
export async function rasterizeAllPages(buffer) {
  const dir = await mkdtemp(join(tmpdir(), "stock-pages-"));
  try {
    const pdfPath = join(dir, "doc.pdf");
    await writeFile(pdfPath, buffer);
    await execFileAsync("pdftoppm", [
      "-png", "-scale-to", String(PAGE_MAX_PX), "-f", "1", "-l", String(MAX_PAGES),
      pdfPath, join(dir, "page"),
    ]);
    const files = (await readdir(dir))
      .filter((f) => f.startsWith("page") && f.endsWith(".png"))
      .sort();
    const pages = [];
    for (let i = 0; i < files.length; i++) {
      pages.push({ index: i, png: await readFile(join(dir, files[i])) });
    }
    return pages;
  } catch (err) {
    console.error("[ocr] rasterisation PDF impossible", err.message);
    return [];
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Découpe le haut d'une page de déclaration douanière en deux zones, rendues
 * en grand : les cases de la grille TTN (taux, valeur, PTFN, exportateur…) y sont
 * minuscules, et une page entière réduite à ~1568 px ne les rend pas lisibles.
 * Chaque zone (1300 x 1550 px) est envoyée sans réduction : lecture ~2x plus fine.
 * Les 45 % du haut contiennent tous les champs recherchés. Zones qui se
 * recouvrent un peu pour ne couper aucune case. */
async function rasterizeCrops(buffer, pageNum) {
  const dir = await mkdtemp(join(tmpdir(), "stock-crop-"));
  try {
    const pdfPath = join(dir, "doc.pdf");
    await writeFile(pdfPath, buffer);
    const zones = [
      ["gauche", 0],
      ["droite", 1100],
    ];
    const images = await Promise.all(
      zones.map(async ([nom, x]) => {
        await execFileAsync("pdftoppm", [
          "-png", "-scale-to-x", "2400", "-scale-to-y", "3400", "-f", String(pageNum), "-l", String(pageNum),
          "-x", String(x), "-y", "0", "-W", "1300", "-H", "1550",
          pdfPath, join(dir, nom),
        ]);
        const fichier = (await readdir(dir)).find((f) => f.startsWith(nom) && f.endsWith(".png"));
        return fichier ? readFile(join(dir, fichier)) : null;
      }),
    );
    return images.filter(Boolean);
  } catch (err) {
    console.error("[ocr] découpe de la page impossible", err.message);
    return [];
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Sépare un PDF de `nombre` pages en PDF d'une page (poppler `pdfseparate`), dans l'ordre. */
async function separerPages(buffer, nombre) {
  const dir = await mkdtemp(join(tmpdir(), "stock-split-"));
  try {
    const pdfPath = join(dir, "doc.pdf");
    await writeFile(pdfPath, buffer);
    await execFileAsync("pdfseparate", ["-f", "1", "-l", String(Math.min(nombre, MAX_PAGES)), pdfPath, join(dir, "p-%d.pdf")]);
    const files = (await readdir(dir))
      .filter((f) => /^p-\d+\.pdf$/.test(f))
      .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
    const pages = [];
    for (const f of files) pages.push(await readFile(join(dir, f)));
    return pages;
  } catch (err) {
    console.error("[ocr] séparation des pages impossible", err.message);
    return [];
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Modèle plus fort pour relire les déclarations douanières incomplètes
 * (CLAUDE_FALLBACK_MODEL, Sonnet 5.5 par défaut). */
const MODELE_RENFORT = process.env.CLAUDE_FALLBACK_MODEL || "claude-sonnet-5-5";
const CHAMPS_DOUANE = ["numDeclaration", "date", "typeDeclaration", "tauxChange", "valeurTnd", "ptfn", "exportateur", "importateur"];
/** Valeur en douane = PTFN (devise) x taux de change, à 0,1 % près (arrondis de
 * la déclaration). Un écart signale un chiffre mal lu ; sans l'un des trois
 * montants, on ne peut rien conclure. Quand la déclaration porte fret ou
 * assurance, l'écart déclenche seulement une relecture plus fine, jamais un rejet. */
export const douaneCoherente = (l) =>
  !l.ptfn || !l.tauxChange || !l.valeurTnd || Math.abs(l.ptfn * l.tauxChange - l.valeurTnd) <= l.valeurTnd * 0.001;
export const douaneIncomplete = (l) => !l.numDeclaration || !l.tauxChange || !l.valeurTnd || !l.ptfn || !douaneCoherente(l);

/** Fusion des lectures d'une douane : première valeur lue pour chaque champ (dans
 * l'ordre donné), la plus longue pour exportateur / importateur (cadres de
 * plusieurs lignes). */
function fusionnerDouane(lectures) {
  const fusion = { ...lectures[lectures.length - 1] };
  for (const c of CHAMPS_DOUANE) {
    const candidates = lectures.map((l) => l[c]).filter(Boolean);
    if (candidates.length === 0) continue;
    fusion[c] =
      c === "exportateur" || c === "importateur"
        ? candidates.reduce((a, b) => (String(b).length > String(a).length ? b : a))
        : candidates[0];
  }
  return fusion;
}

const NOTE_ZONE =
  "This image is a zoomed crop of the upper part of a customs declaration (a page may show only part of the form). Read every field of the schema that is visible in this crop; leave the others null.";

/** Lit les zones agrandies avec un modèle (celui par défaut si `model` est absent). */
async function lireZones(zones, raisonSociale, model) {
  const lectures = await Promise.all(
    zones.map((png) =>
      aiExtractPage({ imageDataUrl: toPngUrl(png), raisonSociale, model, note: NOTE_ZONE }).catch((err) => {
        console.error(`[ocr] relecture douane en échec : ${err.message}`);
        return null;
      }),
    ),
  );
  return lectures.filter(Boolean);
}

/** Complète une lecture de douane avec les zones agrandies de la page, lues par le
 *  modèle plus fort (CLAUDE_FALLBACK_MODEL) : ses valeurs priment sur celles de la
 *  première lecture. Les chiffres de la grille (taux, valeur, PTFN) sont mal lus par
 *  le modèle économique deux fois sur trois : l'essayer d'abord coûte autant que
 *  de passer directement au modèle fort, en plus lent.
 *  DOUANE_ECONOMIQUE=true rétablit l'essai économique d'abord, le modèle fort
 *  n'intervenant alors que si des champs manquent ou si les montants sont incohérents. */
async function completerDouane(lecture, zones, raisonSociale) {
  if (zones.length === 0) return lecture;
  const avant = CHAMPS_DOUANE.filter((c) => lecture[c]).length;
  const nombre = (l) => CHAMPS_DOUANE.filter((c) => l[c]).length;
  const montants = (l) => `ptfn ${l.ptfn || "-"} x taux ${l.tauxChange || "-"} / valeur ${l.valeurTnd || "-"}`;
  const duree = (t0) => `${((Date.now() - t0) / 1000).toFixed(1)} s`;

  const t0 = Date.now();
  let economiques = [];
  if (process.env.DOUANE_ECONOMIQUE === "true") {
    economiques = await lireZones(zones, raisonSociale);
    const fusion = fusionnerDouane([...economiques, lecture]);
    if (!douaneIncomplete(fusion)) {
      console.log(`[ocr] douane relue sur ${zones.length} zones par le modèle économique (${avant} -> ${nombre(fusion)} champs, ${duree(t0)})`);
      return fusion;
    }
    console.log(`[ocr] douane : lecture économique non retenue (${montants(fusion)}), relecture par ${MODELE_RENFORT}`);
  }

  const forts = await lireZones(zones, raisonSociale, MODELE_RENFORT);
  const fusion = fusionnerDouane([...forts, ...economiques, lecture]);
  console.log(`[ocr] douane relue par ${MODELE_RENFORT} sur ${zones.length} zones (${avant} -> ${nombre(fusion)} champs, ${montants(fusion)}${douaneCoherente(fusion) ? "" : ", montants à vérifier"}, ${duree(t0)})`);
  return fusion;
}

const toPngUrl = (png) => `data:image/png;base64,${png.toString("base64")}`;

// ── Pièce seule ───────────────────────────────────────────────────────────

/** Fusionne les lectures des pages d'une même pièce : en-tête = première valeur
 * lue, lignes de produits = celles de toutes les pages. */
function fusionner(lectures) {
  const premier = (champ) => lectures.map((l) => l[champ]).find((v) => v) ?? null;
  // Le total des marchandises est au bas de la dernière page du tableau.
  const dernier = (champ) => lectures.map((l) => l[champ]).findLast((v) => v) ?? null;
  return {
    type: lectures[0].type,
    confidence: lectures[0].confidence,
    date: premier("date"),
    numFacture: premier("numFacture"),
    partie: premier("partie"),
    devise: premier("devise"),
    numDeclaration: premier("numDeclaration"),
    typeDeclaration: premier("typeDeclaration"),
    tauxChange: premier("tauxChange"),
    valeurTnd: premier("valeurTnd"),
    ptfn: premier("ptfn"),
    exportateur: premier("exportateur"),
    importateur: premier("importateur"),
    lignes: lectures.flatMap((l) => l.lignes ?? []),
    totalLignes: dernier("totalLignes"),
  };
}

/**
 * Import d'une seule pièce (« facture d'achat », « facture de vente » ou
 * « déclaration douanière ») : toutes les pages du fichier appartiennent au
 * même document.
 */
export async function extractDocument(dataUrl, type, raisonSociale) {
  const { buffer, mime } = decodeDataUrl(dataUrl);
  if (!estPriseEnCharge(mime)) {
    throw new Error("Type de fichier non pris en charge (PDF ou image attendu)");
  }

  if (ruspinaApplies(raisonSociale)) {
    try {
      const data = await ruspinaProcess(buffer, mime);
      const champs = ruspinaChampsPourType(data, type);
      if (champs) return { source: "ruspina", texte: "", champs };
      console.error(`[ocr] moteur RUSPINA : aucun groupe « ${type} » reconnu`);
    } catch (err) {
      logRuspinaEchec(err);
    }
  }

  if (!aiAvailable()) throw new ExtractionUnavailableError(AUCUN_MOTEUR);
  logProvider();

  let lectures;
  if (mime.startsWith("image/")) {
    lectures = [await aiExtractPage({ imageDataUrl: dataUrl, raisonSociale })];
  } else {
    const textPages = await tryPdfTextPages(buffer);
    if (textPages.some((t) => t.trim().length > 20)) {
      lectures = await Promise.all(
        textPages.filter((t) => t.trim().length >= 20).map((texte) => aiExtractPage({ texte, raisonSociale })),
      );
    } else {
      lectures = await Promise.all(
        (await rasterizeAllPages(buffer)).map(({ png }) => aiExtractPage({ imageDataUrl: toPngUrl(png), raisonSociale })),
      );
    }
  }
  if (lectures.length === 0) throw new Error("Aucune page lisible dans ce document");

  const champs = champsByTypeFromClaude(fusionner(lectures))[type];
  return { source: "ia", texte: "", champs };
}

// ── Document complet (plusieurs pièces) ───────────────────────────────────

function logRuspinaEchec(err) {
  if (err instanceof RuspinaReviewRequired) {
    console.error("[ocr] moteur RUSPINA : revue de routage demandée");
  } else {
    console.error(`[ocr] moteur RUSPINA indisponible : ${err.message}`);
  }
}

/**
 * Associe aux groupes du moteur RUSPINA l'image de la page physique
 * correspondante (aperçu et pièce jointe du mouvement). Le service répond par
 * groupe (producteur / RUSPINA / douane) sans numéro de page, et ignore
 * l'ordre des pages. On le requiert donc page par page : chaque page est
 * renvoyée seule au service (ses pages déjà lues sont en cache, la réponse est
 * rapide) et le groupe qu'il remplit dit de quelle pièce il s'agit.
 */
async function imagesPourPagesRuspina(preparation, buffer, mime, dataUrl, pages, data) {
  if (mime.startsWith("image/")) {
    return pages.length === 1 ? [dataUrl] : pages.map(() => null);
  }
  const rastered = await preparation;
  if (rastered.length === 0) return pages.map(() => null);

  // Rang (dans `pages`) de chaque groupe présent dans la réponse complète.
  const groupes = ["page1", "page2", "page3"].filter((g) => data[g]);
  const rangDuGroupe = new Map(groupes.map((g, rang) => [g, rang]));

  const parRang = new Map();
  const unePage = rastered.length > 1 ? await separerPages(buffer, rastered.length) : [];
  for (let physique = 0; physique < unePage.length && physique < rastered.length; physique++) {
    try {
      const seule = await ruspinaProcess(unePage[physique], "application/pdf");
      const remplis = groupes.filter((g) => seule[g]);
      if (remplis.length === 1 && !parRang.has(rangDuGroupe.get(remplis[0]))) {
        parRang.set(rangDuGroupe.get(remplis[0]), physique);
      }
    } catch (err) {
      console.error(`[ocr] page ${physique + 1} non identifiée seule : ${err.message}`);
    }
  }
  // Par élimination : un seul groupe et une seule page restent -> ils vont ensemble.
  const utilisees = new Set(parRang.values());
  const rangsRestants = pages.map((_, rang) => rang).filter((rang) => !parRang.has(rang));
  const pagesRestantes = rastered.map((_, physique) => physique).filter((physique) => !utilisees.has(physique));
  if (parRang.size > 0 && rangsRestants.length === 1 && pagesRestantes.length === 1) {
    parRang.set(rangsRestants[0], pagesRestantes[0]);
  }
  // Un PDF d'une seule page ne contient qu'une pièce : pas d'ambiguïté.
  if (rastered.length === 1 && pages.length === 1) parRang.set(0, 0);

  return pages.map((_, rang) => {
    const physique = parRang.get(rang);
    return physique === undefined ? null : toPngUrl(rastered[physique].png);
  });
}

async function extractPagesRuspina(buffer, mime, dataUrl) {
  // Rendu des pages pendant que le moteur lit le dossier.
  const preparation = estPdf(mime)
    ? rasterizeAllPages(buffer).catch(() => [])
    : Promise.resolve([]);
  const data = await ruspinaProcess(buffer, mime);
  const pages = ruspinaVersPages(data);
  if (pages.length === 0) throw new Error("aucun groupe de pages reconnu");
  const images = await imagesPourPagesRuspina(preparation, buffer, mime, dataUrl, pages, data);
  return pages.map((page, index) => ({ ...page, index, imageDataUrl: images[index] }));
}

const lectureVide = () => ({
  type: null,
  confidence: "faible",
  date: null,
  numFacture: null,
  partie: null,
  lignes: [],
  totalLignes: null,
  devise: null,
  poidsNet: null,
  numDeclaration: null,
  typeDeclaration: null,
  tauxChange: null,
  valeurTnd: null,
  ptfn: null,
  exportateur: null,
  importateur: null,
});

/** Page lue par un modèle de vision, au format attendu par l'écran. */
function pageIA(index, imageDataUrl, lecture, erreur) {
  return {
    index,
    imageDataUrl,
    champsByType: champsByTypeFromClaude(lecture),
    type: lecture.type,
    confidence: lecture.confidence,
    lecture,
    ...(erreur ? { erreur } : {}),
  };
}

/** Relit le type des factures d'un dossier d'après leur enchaînement (voir corrigerDossier). */
function resoudreDossier(pages, raisonSociale) {
  const lectures = corrigerDossier(pages.map((p) => p.lecture ?? null), raisonSociale);
  return pages.map((p, i) => (lectures[i] === p.lecture ? p : pageIA(p.index, p.imageDataUrl, lectures[i], p.erreur)));
}

/**
 * Import « document complet » : un fichier regroupant plusieurs pièces (ex.
 * facture d'achat + facture de vente + déclaration douanière scannées
 * ensemble). Chaque page est lue séparément (jamais concaténée, sinon les
 * champs des différentes pièces se mélangent) et son type est déterminé.
 */
export async function extractPages(dataUrl, raisonSociale) {
  return (await extractPagesDetaillees(dataUrl, raisonSociale)).pages;
}

/** Comme `extractPages`, avec les avertissements de lecture (fichier coupé faute de pages, par exemple). */
export async function extractPagesDetaillees(dataUrl, raisonSociale) {
  const debut = Date.now();
  const avertissements = [];
  const { valeur: pages, mesure } = await avecMesure(() => lirePages(dataUrl, raisonSociale, avertissements));
  console.log(resumeImport(pages.length, Date.now() - debut, mesure));
  return { pages, avertissements };
}

/** Ligne de synthèse d'un import : pages, durée, appels au modèle, jetons et coût estimé. */
export function resumeImport(pages, dureeMs, mesure) {
  const cout = mesure.appels === 0 ? "aucun appel au modèle" : mesure.coutInconnu ? "coût inconnu" : `≈ $${mesure.cout.toFixed(4)}`;
  return `[ocr] import terminé : ${pages} page${pages > 1 ? "s" : ""} en ${(dureeMs / 1000).toFixed(1)} s — ${mesure.appels} appel${mesure.appels > 1 ? "s" : ""}, ${mesure.entree} jetons entrée / ${mesure.sortie} sortie, ${cout}`;
}

async function lirePages(dataUrl, raisonSociale, avertissements = []) {
  const { buffer, mime } = decodeDataUrl(dataUrl);
  if (!estPriseEnCharge(mime)) {
    throw new Error("Type de fichier non pris en charge (PDF ou image attendu)");
  }

  if (ruspinaApplies(raisonSociale)) {
    try {
      return await extractPagesRuspina(buffer, mime, dataUrl);
    } catch (err) {
      logRuspinaEchec(err);
    }
  }

  if (!aiAvailable()) throw new ExtractionUnavailableError(AUCUN_MOTEUR);
  logProvider();

  if (mime.startsWith("image/")) {
    const lecture = await aiExtractPage({ imageDataUrl: dataUrl, raisonSociale });
    return [pageIA(0, dataUrl, lecture)];
  }

  // Les pages sont lues quelques-unes à la fois (CONCURRENCE, un appel Claude par page) : plus vite qu'une par une, sans dépasser
  // les limites de débit du service.
  const totalPages = estPdf(mime) ? await nombrePagesPdf(buffer) : 0;
  if (totalPages > MAX_PAGES) {
    avertissements.push(`Ce fichier compte ${totalPages} pages : seules les ${MAX_PAGES} premières ont été lues. Découpez-le pour lire le reste.`);
  }
  const textPages = await tryPdfTextPages(buffer);
  if (textPages.some((t) => t.trim().length > 20)) {
    let premiereErreurTexte = null;
    const lues = await enParallele(textPages, CONCURRENCE, async (texte, index) => {
      if (texte.trim().length < 20) return pageIA(index, null, lectureVide());
      try {
        return pageIA(index, null, await aiExtractPage({ texte, raisonSociale }));
      } catch (err) {
        premiereErreurTexte ??= err;
        console.error(`[ocr] extraction en échec (page ${index + 1}) :`, err.message);
        return pageIA(index, null, lectureVide(), messageErreurPage(err));
      }
    });
    if (premiereErreurTexte && lues.every((p) => !p.type)) throw premiereErreurTexte;
    return resoudreDossier(lues, raisonSociale);
  }

  // PDF scanné : une image par page. Une page en échec (quota épuisé, panne…)
  // reste vide à compléter à la main ; les autres gardent leur résultat.
  const debut = Date.now();
  const rastered = await rasterizeAllPages(buffer);
  if (rastered.length === 0) throw new Error("Aucune page lisible dans ce document");
  const rendu = Date.now() - debut;
  let premiereErreur = null;
  const pages = await enParallele(
    rastered,
    CONCURRENCE,
    async ({ index, png }) => {
      const imageDataUrl = toPngUrl(png);
      // Zones agrandies préparées pendant la lecture de la page : si c'est une
      // douane incomplète, elles sont déjà prêtes (gain de quelques secondes).
      const zonesPrechargees = rasterizeCrops(buffer, index + 1);
      try {
        let lecture = await aiExtractPage({ imageDataUrl, raisonSociale });
        let image = imageDataUrl;
        // Déclaration douanière (grille serrée, petits caractères) dont des champs
        // clés manquent : le haut de la page est relu en deux zones agrandies par
        // un modèle plus fort, et les champs trouvés complètent la première lecture.
        if (lecture.type === "douane" && douaneIncomplete(lecture)) {
          lecture = await completerDouane(lecture, await zonesPrechargees, raisonSociale);
        }
        return pageIA(index, image, lecture);
      } catch (err) {
        premiereErreur ??= err;
        console.error(`[ocr] extraction en échec (page ${index + 1}) :`, err.message);
        return pageIA(index, imageDataUrl, lectureVide(), messageErreurPage(err));
      }
    },
  );
  console.log(`[ocr] dossier de ${rastered.length} pages lu en ${((Date.now() - debut) / 1000).toFixed(1)} s (rendu des pages ${(rendu / 1000).toFixed(1)} s)`);
  // Aucune page lue : on le dit plutôt que d'afficher des pages vides.
  if (premiereErreur && pages.every((p) => !p.type)) throw premiereErreur;
  return resoudreDossier(pages, raisonSociale);
}
