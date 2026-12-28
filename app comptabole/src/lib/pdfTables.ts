// Vrai fichier PDF à partir de tableaux « lignes × colonnes » (les mêmes que
// ceux des exports Excel) — téléchargé directement, sans la fenêtre
// d'impression. Charte : maquette AR (26), capsule en tête, tableau dans un cadre arrondi, en-têtes pâles, total en bande encre, montants
// « 1 200,500 » jamais coupés. jsPDF est chargé à la demande.
import type { jsPDF as JsPDF } from "jspdf";
import { BLEU, BLEU_FONCE, BLEU_PALE, CORAIL, COULEURS_GROUPES, ENCRE, ENTETE_COURANT, FILET, GRIS, MARGE, PALE, VIF_T, dessinerEntete, dessinerPages, type CabinetPdf } from "./pdfModele";
import { chargerPolicesPdf, familleTexte, police } from "./pdfPolices";

export type PdfCell = string | number;

export interface PdfSheet {
  /** titre de la partie (affiché si le document contient plusieurs parties) */
  name: string;
  rows: PdfCell[][];
  /** la 1re ligne est une ligne d'en-têtes */
  headerRow?: boolean;
  /** Nombre de lignes du début (titre et intitulés des colonnes) répétées en tête de chaque page ; par défaut 1 avec `headerRow`. */
  lignesTete?: number;
  /** Nombre de lignes finales à styler comme totaux (gras, fond gris) même en
   * mode `plain` — pour les tableaux dont la 1re colonne peut être en
   * MAJUSCULES sans être un total (ex. noms de banque). */
  totalRows?: number;
  /** Bandeaux de groupes posés au-dessus des en-têtes (ex. VENTE, ACHAT) : colonnes de `de` à `a` (indices à partir de 0, bornes comprises). */
  groupes?: { titre: string; de: number; a: number }[];
  /** Écriture des nombres, case par case (même forme que `rows`) : reprise telle quelle à la place du format à 3 décimales. */
  textes?: string[][];
  /** En mode `plain`, un libellé seul sur sa ligne (titre, mention) s'étend jusqu'au bord droit au lieu d'être tassé dans sa colonne. */
  etalerLignesSeules?: boolean;
}


/** Espaces normales : les polices PDF standard n'ont pas l'espace fine insécable. */
const clean = (s: string) => s.replace(/[  ]/g, " ");
// Séparateur des milliers : espace insécable, pour qu'un montant ne passe jamais sur deux lignes.
const fmt = (n: number) =>
  insecable(
    // jamais « -0,00 » (zéro négatif issu des calculs de signe)
    (Math.abs(n) < 0.005 ? 0 : n).toLocaleString("fr-FR", {
      minimumFractionDigits: 3,
      maximumFractionDigits: 3,
    }),
  );

const insecable = (s: string) => s.replace(/[ \u202f]/g, "\u00a0");
/** Colonnes de numéros (N°, numéro de facture, référence, code) : le nombre s'écrit tel quel, sans décimales ni séparateur. */
const estColonneNumero = (entete: unknown) => /^\s*(n\s*°|no\b|num(é|e)ro|r(é|e)f(\.|(é|e)rence)?\b|code\b|matricule)/i.test(String(entete ?? ""));

const isUpper = (s: string) => /\p{L}/u.test(s) && s === s.toLocaleUpperCase("fr");

interface TablesPdfOpts {
  title: string;
  subtitle?: string;
  sheets: PdfSheet[];
  fileName: string;
  /** Désactive la détection de bandeaux/totaux (déduite des tableaux
   * comptables du cabinet — une cellule seule en MAJUSCULES, "EXERCICE…",
   * etc.) : pour un tableur quelconque (voir la page Conversions), ces
   * heuristiques produisent des faux positifs. Tableau simple à la place. */
  plain?: boolean;
  /** Sens de la page : « auto » passe en paysage dès 6 colonnes (comportement historique). */
  orientation?: "auto" | "portrait" | "landscape";
  format?: "a4" | "a3";
  /** Faux : ni en-tête ni pied de page (titre, logo, coordonnées du cabinet). */
  entete?: boolean;
  /** Logo en data URL PNG (voir chargerLogo dans facturePdf) ; sans logo, le mot CAMCONSULT le remplace. */
  logo?: string | null;
  /** Coordonnées imprimées dans l'en-tête et le pied de page. */
  cabinet?: CabinetPdf | null;
  /** Mention sous le nom du cabinet, en haut à droite (ex. « Document converti ») ; aucune par défaut. */
  mention?: string;
  /** Document d'un client : pas le logo du cabinet en tête (ses coordonnées restent au pied). */
  sansLogo?: boolean;
  /** Document d'une société (états financiers) : ni logo ni coordonnées du cabinet, seulement le numéro de page au pied. */
  sansCabinet?: boolean;
  /** Plusieurs parties à la suite les unes des autres, sans saut de page entre elles (défaut : une partie par page). */
  enchainer?: boolean;
}


/** Ligne de bandeaux de groupes de l'en-tête : une cellule par groupe (sur ses colonnes), des cellules vides ailleurs. */
function ligneGroupes(groupes: NonNullable<PdfSheet["groupes"]>, cols: number): { content: string; colSpan?: number }[] {
  const ligne: { content: string; colSpan?: number }[] = [];
  for (let i = 0; i < cols; i++) {
    const g = groupes.find((x) => x.de === i);
    if (g) {
      ligne.push({ content: g.titre, colSpan: g.a - g.de + 1 });
      i = g.a;
    } else ligne.push({ content: "" });
  }
  return ligne;
}

/** Construit le document sans le télécharger — pour un aperçu (iframe,
 * blob URL) avant de laisser l'utilisateur déclencher lui-même le
 * téléchargement (voir src/pages/conversions/etabli/useConversions.ts). `downloadTablesPdf`
 * ci-dessous reste le raccourci "construire + télécharger" pour les
 * appelants qui n'ont pas besoin d'aperçu. */
export async function buildTablesPdf(input: TablesPdfOpts): Promise<JsPDF> {
  // Sans logo ni coordonnées fournis par l'appelant, tous les PDF de tableaux reçoivent le modèle du cabinet.
  const identite = !input.sansCabinet && input.logo === undefined && input.cabinet === undefined && input.entete !== false ? (await import("./pdfIdentite")).identiteCabinetPdf() : null;
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const opts = identite ? { ...input, ...(await identite) } : input;
  const maxCols = Math.max(1, ...opts.sheets.flatMap((s) => s.rows.map((r) => r.length)));
  const orientation = opts.orientation ?? "auto";
  const doc = new jsPDF({
    orientation: orientation === "auto" ? (maxCols >= 6 ? "landscape" : "portrait") : orientation,
    unit: "pt",
    format: opts.format ?? "a4",
  });
  await chargerPolicesPdf(doc);
  const hauteur = doc.internal.pageSize.getHeight();
  const entete = opts.entete !== false;

  // Modèle du cabinet (logo, coordonnées, en-tête courant, pied de page) dès que l'identité est connue ; sinon la mise en page historique.
  // Le modèle du cabinet dès qu'il y a un en-tête : sans identité connue, le nom par défaut et la date suffisent.
  const complet = entete;
  const hautPages = complet ? ENTETE_COURANT : MARGE;
  const modele = { titre: opts.title, sousTitre: opts.subtitle, logo: opts.logo, cabinet: opts.cabinet, mention: opts.mention, sansCabinet: opts.sansCabinet, sansLogo: opts.sansLogo };

  let y = MARGE;
  if (complet) {
    y = dessinerEntete(doc, modele);
  }

  const multi = opts.sheets.length > 1;
  opts.sheets.forEach((sheet, idx) => {
    if (multi) {
      // Plusieurs parties : une par page, ou à la suite (`enchainer`) tant qu'il reste de la place pour un titre et quelques lignes.
      if (idx > 0 && (!opts.enchainer || y > hauteur - MARGE - 110)) {
        doc.addPage();
        y = hautPages;
      }
      police(doc, "titre");
      doc.setFontSize(14);
      doc.setTextColor(...ENCRE);
      doc.text(clean(sheet.name), MARGE, y + 12, { maxWidth: doc.internal.pageSize.getWidth() - 2 * MARGE });
      y += 22;
    }
    const cols = Math.max(1, ...sheet.rows.map((r) => r.length));
    const nTete = sheet.lignesTete ?? (sheet.headerRow ? 1 : 0);
    const numeros = Array.from({ length: cols }, (_, i) => nTete > 0 && estColonneNumero(sheet.rows[nTete - 1]?.[i]));
    const pad = (r: PdfCell[]) => {
      const textes = sheet.textes?.[sheet.rows.indexOf(r)];
      return Array.from({ length: cols }, (_, i) => {
        const v = r[i];
        if (typeof v !== "number") return clean(String(v ?? ""));
        // espaces insécables : un montant ne doit pas se couper entre les milliers ni avant sa devise
        if (textes?.[i]) return insecable(textes[i]);
        return numeros[i] && Number.isInteger(v) ? String(v) : fmt(v);
      });
    };
    const src = sheet.rows.slice(nTete);
    // Un libellé seul sur sa ligne (titre, mention) s'étend jusqu'au bord droit.
    const etale = (r: PdfCell[]) => {
      const filled = r.filter((v) => v !== "" && v != null);
      const seule = sheet.etalerLignesSeules && filled.length === 1 && typeof filled[0] === "string" ? r.indexOf(filled[0]) : -1;
      return seule >= 0 ? [...Array<string>(seule).fill(""), { content: clean(String(filled[0])), colSpan: cols - seule }] : pad(r);
    };
    const tete = sheet.rows.slice(0, nTete).filter((r, i) => nTete === 1 || i === nTete - 1 || r.some((v) => v !== "" && v != null));

    // Styles de ligne déduits du contenu (mêmes tableaux que l'Excel) :
    // une seule cellule en MAJUSCULES = bandeau de section ; « EXERCICE … » =
    // bandeau bleu ; une seule cellule en minuscules = libellé pleine largeur ;
    // libellé en MAJUSCULES avec des montants = ligne de total (gras).
    // 3 cellules de texte ou plus, sans aucun montant = sous-en-têtes (ex.
    // « Produits | Montant | Charges | Montant » du SIG) — pas les paires
    // libellé / valeur des Notes (« Forme juridique | SARL »).
    type Kind = "band" | "exercice" | "line" | "total" | "subhead" | "normal";
    const kinds: Kind[] = [];
    const body: unknown[] = [];
    src.forEach((r, i) => {
      const filled = r.filter((v) => v !== "" && v != null);
      if (filled.length === 0) return;
      if (opts.plain) {
        kinds.push(i >= src.length - (sheet.totalRows ?? 0) ? "total" : "normal");
        body.push(etale(r));
        return;
      }
      const first = String(r[0] ?? "");
      if (filled.length === 1 && r[0] !== "" && r[0] != null) {
        const kind: Kind = /^EXERCICE\b/.test(first) ? "exercice" : isUpper(first) ? "band" : "line";
        kinds.push(kind);
        body.push([{ content: clean(first), colSpan: cols }]);
        return;
      }
      kinds.push(
        isUpper(first)
          ? "total"
          : filled.length >= 3 && filled.every((v) => typeof v === "string")
            ? "subhead"
            : "normal",
      );
      body.push(pad(r));
    });
    const numericCol = Array.from({ length: cols }, (_, i) => src.some((r) => typeof r[i] === "number"));
    const negatifs = src.filter((r) => r.some((v) => v !== "" && v != null)).map((r) => r.map((v) => typeof v === "number" && v < -0.0005));
    // Le cadre arrondi autour du tableau, page par page : bornes relevées pendant le dessin des cases.
    const cadres = new Map<number, { haut: number; bas: number }>();
    const releve = (page: number, haut: number, bas: number) => {
      const c = cadres.get(page);
      cadres.set(page, c ? { haut: Math.min(c.haut, haut), bas: Math.max(c.bas, bas) } : { haut, bas });
    };

    autoTable(doc, {
      startY: y,
      margin: { ...(complet ? { top: hautPages } : {}), left: MARGE, right: MARGE, bottom: complet ? MARGE + 24 : MARGE + 14 },
      head: nTete ? [...(sheet.groupes?.length ? [ligneGroupes(sheet.groupes, cols)] : []), ...(tete.length ? tete.map(etale) : [pad([])])] : undefined,
      body: body.length ? (body as never) : [[{ content: "Aucune donnée.", colSpan: cols }]],
      styles: { font: familleTexte(doc), fontSize: 8, cellPadding: { top: 4, bottom: 4, left: 4, right: 4 }, lineColor: FILET, lineWidth: { top: 0, right: 0, bottom: 0.5, left: 0 }, textColor: ENCRE, valign: "top" },
      headStyles: { fillColor: PALE, textColor: GRIS, fontStyle: "bold", fontSize: 7.5, valign: "bottom" },
      alternateRowStyles: { fillColor: [255, 255, 255] },
      columnStyles: Object.fromEntries(numericCol.map((n, i) => [i, { halign: n && !numeros[i] ? "right" : "left" }])),
      didParseCell: (d) => {
        if (d.section === "head" && sheet.groupes?.length && d.row.index === 0) {
          // Bandeau de groupe : point de couleur, libellé, filet (dessinés dans didDrawCell) sur fond blanc.
          const g = sheet.groupes.findIndex((x) => x.de === d.column.index);
          d.cell.styles.fillColor = [255, 255, 255];
          d.cell.styles.textColor = ENCRE;
          d.cell.styles.halign = "left";
          d.cell.styles.lineWidth = 0;
          d.cell.styles.cellPadding = { top: 2, bottom: 5, left: g < 0 ? 4 : 14, right: 4 };
          d.cell.styles.fontSize = 8;
          return;
        }
        if (d.section === "head") {
          d.cell.styles.halign = d.cell.colSpan === 1 && numericCol[d.column.index] && !numeros[d.column.index] ? "right" : "left";
          return;
        }
        if (d.section !== "body") return;
        const k = kinds[d.row.index];
        if (k === "band") {
          d.cell.styles.fontStyle = "bold";
          d.cell.styles.fillColor = PALE;
          d.cell.styles.textColor = ENCRE;
        } else if (k === "exercice") {
          d.cell.styles.fontStyle = "bold";
          d.cell.styles.fillColor = BLEU_PALE;
          d.cell.styles.textColor = BLEU_FONCE;
        } else if (k === "line") {
          d.cell.styles.fontStyle = String(d.cell.raw ?? "").length <= 80 ? "bold" : "normal";
          d.cell.styles.halign = "left";
        } else if (k === "total") {
          d.cell.styles.fontStyle = "bold";
          d.cell.styles.fillColor = BLEU_PALE;
          d.cell.styles.textColor = BLEU_FONCE;
          d.cell.styles.lineColor = BLEU;
          d.cell.styles.lineWidth = { top: 0.75, right: 0, bottom: 0.75, left: 0 };
        } else if (k === "subhead") {
          d.cell.styles.fontStyle = "bold";
          d.cell.styles.textColor = VIF_T;
          d.cell.styles.fillColor = [238, 241, 252];
        } else if (negatifs[d.row.index]?.[d.column.index]) {
          d.cell.styles.textColor = CORAIL;
          d.cell.styles.fontStyle = "bold";
        }
      },
      didDrawCell: (d) => {
        // La page du document : d.pageNumber repart à 1 à chaque tableau, les cadres des parties suivantes tombaient sur la page 1.
        releve(doc.getCurrentPageInfo().pageNumber, d.cell.y, d.cell.y + d.cell.height);
        // Le liseré bleu à gauche des totaux, comme la barre du net à payer du bulletin.
        if (d.section === "body" && d.column.index === 0 && (kinds[d.row.index] === "total" || kinds[d.row.index] === "exercice")) {
          doc.setFillColor(...BLEU);
          doc.rect(d.cell.x, d.cell.y, 3, d.cell.height, "F");
        }
        if (d.section === "head" && sheet.groupes?.length && d.row.index === 0) {
          const g = sheet.groupes.findIndex((x) => x.de === d.column.index);
          if (g < 0) return;
          const c = COULEURS_GROUPES[g % COULEURS_GROUPES.length];
          const milieu = d.cell.y + d.cell.height / 2 - 1.5;
          doc.setFillColor(...c);
          doc.circle(d.cell.x + 7, milieu, 2.6, "F");
          police(doc, "fort");
          doc.setFontSize(8);
          const fin = d.cell.x + 14 + doc.getTextWidth(clean(sheet.groupes[g].titre)) + 6;
          doc.setDrawColor(...FILET);
          doc.setLineWidth(0.6);
          if (fin < d.cell.x + d.cell.width - 6) doc.line(fin, milieu, d.cell.x + d.cell.width - 6, milieu);
        }
      },
    });
    doc.setDrawColor(...FILET);
    doc.setLineWidth(0.75);
    for (const [page, c] of cadres) {
      doc.setPage(page);
      doc.roundedRect(MARGE - 6, c.haut - 6, doc.internal.pageSize.getWidth() - 2 * MARGE + 12, c.bas - c.haut + 12, 10, 10, "S");
    }
    doc.setPage(doc.getNumberOfPages());
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
  });

  if (complet) dessinerPages(doc, modele);
  else {
    const pages = doc.getNumberOfPages();
    for (let p = 1; p <= pages; p++) {
      doc.setPage(p);
      police(doc, "texte");
      doc.setFontSize(7);
      doc.setTextColor(...GRIS);
      doc.text(`Page ${p} / ${pages}`, doc.internal.pageSize.getWidth() - MARGE, hauteur - MARGE / 2, { align: "right" });
    }
  }
  return doc;
}

export async function downloadTablesPdf(opts: TablesPdfOpts): Promise<void> {
  const doc = await buildTablesPdf(opts);
  doc.save(opts.fileName.endsWith(".pdf") ? opts.fileName : `${opts.fileName}.pdf`);
}
