import type { PdfCell, PdfSheet } from "@/lib/pdfTables";
import { detecterTableaux } from "@/lib/tableaux";
import { controleReleve, debitsSansSigne, feuilleControle, harmoniserLibelles, soldesImprimes } from "@/lib/controleReleve";
import { feuillesDeBalance } from "@/lib/balancePdf";

/** Un morceau de texte d'une page PDF avec sa position (origine en bas à gauche, en points). */
export interface PdfTextItem {
  str: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface OptionsConversion {
  /** Convertit « 1 234,50 » ou « 3,2842 » en vrais nombres Excel (sinon tout reste du texte). */
  nombres?: boolean;
}

interface Cellule {
  x: number;
  w: number;
  h: number;
  texte: string;
}

/** Écart (en fraction de la hauteur du texte) au-delà duquel deux morceaux sont deux cellules. */
const SEUIL_CELLULE = 0.7;
/** Tolérance verticale (fraction de la hauteur) pour qu'un morceau appartienne à la même ligne. */
const TOLERANCE_LIGNE = 0.5;
/** Écart horizontal (points) sous lequel deux zones de texte forment la même colonne. */
const TOLERANCE_COLONNE = 2;

// ── Nombres ───────────────────────────────────────────────────────────────

/** Nombre contenu dans un texte, ou null si ce n'est pas un nombre sans ambiguïté.
 *
 *  Reconnu : « 1 234 567,89 », « 1.234.567,89 », « 1,234,567.89 », « 3,2842 », « 170778.400 »,
 *  « -12,5 », « (12,5) » (négatif). Un seul séparateur est lu comme une virgule décimale
 *  (les montants en dinars ont 3 décimales) ; plusieurs séparateurs identiques comme des milliers.
 *  Restent du texte : « 0123 » (zéro initial : code ou compte), plus de 15 chiffres, dates, mélanges. */
export function convertirNombre(texte: string): number | null {
  const brut = texte.trim().replace(/[  ]/g, " ");
  if (!brut) return null;
  const parentheses = /^\(.*\)$/.test(brut);
  let t = parentheses ? brut.slice(1, -1).trim() : brut;
  let negatif = parentheses;
  if (/^[-−–]/.test(t)) {
    negatif = true;
    t = t.slice(1).trim();
  }
  if (!/^\d[\d .,]*$/.test(t) || /[ .,]$/.test(t)) return null;

  let entier: string;
  let decimales = "";
  if (t.includes(" ")) {
    // Milliers séparés par des espaces : « 1 234 567,89 » (le dernier groupe n'a que 3 chiffres).
    const [partieEntiere, ...reste] = t.split(/[,.]/);
    if (reste.length > 1 || !/^\d{1,3}( \d{3})+$/.test(partieEntiere)) return null;
    entier = partieEntiere.replace(/ /g, "");
    decimales = reste[0] ?? "";
  } else {
    const points = (t.match(/\./g) ?? []).length;
    const virgules = (t.match(/,/g) ?? []).length;
    if (points && virgules) {
      const decimal = t.lastIndexOf(".") > t.lastIndexOf(",") ? "." : ",";
      const milliers = decimal === "." ? "," : ".";
      const morceaux = t.split(decimal);
      if (morceaux.length !== 2 || !new RegExp(`^\\d{1,3}(\\${milliers}\\d{3})+$`).test(morceaux[0])) return null;
      entier = morceaux[0].split(milliers).join("");
      decimales = morceaux[1];
    } else if (points > 1 || virgules > 1) {
      const sep = points > 1 ? "." : ",";
      if (!new RegExp(`^\\d{1,3}(\\${sep}\\d{3})+$`).test(t)) return null;
      entier = t.split(sep).join("");
    } else if (points || virgules) {
      [entier, decimales] = t.split(points ? "." : ",");
    } else {
      entier = t;
    }
  }
  if (!/^\d+$/.test(entier) || (decimales !== "" && !/^\d+$/.test(decimales))) return null;
  if (entier.length > 1 && entier.startsWith("0")) return null;
  if ((entier + decimales).length > 15) return null;
  const valeur = Number(decimales ? `${entier}.${decimales}` : entier);
  return negatif ? -valeur : valeur;
}

// ── Reconstruction du tableau ─────────────────────────────────────────────

/** Regroupe les morceaux de texte en lignes visuelles, de haut en bas, chacune triée de gauche à droite. */
function grouperLignes(items: PdfTextItem[]): PdfTextItem[][] {
  const tries = items.filter((i) => i.str.trim() !== "").sort((a, b) => b.y - a.y || a.x - b.x);
  const lignes: { y: number; h: number; items: PdfTextItem[] }[] = [];
  for (const it of tries) {
    const h = it.h || 8;
    const derniere = lignes[lignes.length - 1];
    if (derniere && Math.abs(derniere.y - it.y) <= Math.max(1.5, TOLERANCE_LIGNE * Math.min(h, derniere.h))) {
      derniere.items.push(it);
    } else {
      lignes.push({ y: it.y, h, items: [it] });
    }
  }
  return lignes.map((l) => l.items.sort((a, b) => a.x - b.x));
}

/** Fusionne les morceaux voisins d'une ligne : un mot coupé en plusieurs morceaux reste une cellule,
 * un grand espace sépare deux cellules. */
function fusionnerCellules(ligne: PdfTextItem[]): Cellule[] {
  const cellules: Cellule[] = [];
  for (const it of ligne) {
    const h = it.h || 8;
    const derniere = cellules[cellules.length - 1];
    const ecart = derniere ? it.x - (derniere.x + derniere.w) : Infinity;
    if (derniere && ecart < SEUIL_CELLULE * Math.max(derniere.h, h)) {
      const espace = ecart > 0.12 * Math.max(derniere.h, h) && !derniere.texte.endsWith(" ") && !it.str.startsWith(" ");
      derniere.texte += (espace ? " " : "") + it.str;
      derniere.w = it.x + it.w - derniere.x;
      derniere.h = Math.max(derniere.h, h);
    } else {
      cellules.push({ x: it.x, w: it.w, h, texte: it.str });
    }
  }
  return cellules.map((c) => ({ ...c, texte: c.texte.replace(/\s+/g, " ").trim() })).filter((c) => c.texte !== "");
}

type Bande = { debut: number; fin: number };

/** Zones horizontales occupées par du texte, fusionnées quand l'écart qui les sépare est inférieur à `tolerance`. */
function fusionnerZones(lignes: Cellule[][], tolerance: number): Bande[] {
  const zones = lignes
    .flat()
    .map((c) => ({ debut: c.x, fin: c.x + c.w }))
    .sort((a, b) => a.debut - b.debut);
  const fusion: Bande[] = [];
  for (const z of zones) {
    const derniere = fusion[fusion.length - 1];
    if (derniere && z.debut <= derniere.fin + tolerance) derniere.fin = Math.max(derniere.fin, z.fin);
    else fusion.push({ ...z });
  }
  return fusion;
}

/** Deux cellules d'une même ligne tombent-elles dans la même colonne ? (colonnes trop larges) */
function aUnConflit(ligne: Cellule[], bandes: Bande[]): boolean {
  const index = ligne.map((c) => bandes.findIndex((b) => c.x + c.w / 2 >= b.debut && c.x + c.w / 2 <= b.fin));
  return new Set(index).size < index.length;
}

/** Un montant tel qu'imprimé, avec ses décimales (« 50 000,000 », « 1.234,50 »). */
const MONTANT_IMPRIME = /^[-−(]?\d[\d \u00a0\u202f.,]*[,.]\d{2,3}\)?$/;

/** Colonnes d'un tableau : zones horizontales occupées par le texte, séparées par des vides.
 *
 *  - Seules les lignes qui ont à peu près autant de cellules que la plupart des lignes du tableau
 *    comptent : un titre, une ligne de pied de page (« Édité le… / Page 1 ») ne fusionnent pas des colonnes.
 *  - Les en-têtes sont souvent centrés alors que les montants sont alignés à droite : on part donc d'une
 *    tolérance large et on la réduit tant que deux cellules d'une même ligne se retrouvent dans la même colonne. */
function colonnes(lignes: Cellule[][]): Bande[] {
  const multi = lignes.filter((l) => l.length >= 2);
  if (multi.length === 0) return [];
  const frequences = new Map<number, number>();
  for (const l of multi) frequences.set(l.length, (frequences.get(l.length) ?? 0) + 1);
  const habituel = [...frequences.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
  const retenues = multi.filter((l) => l.length >= Math.ceil(habituel * 0.6));
  const cellules = retenues.flat();
  const hauteur = cellules.reduce((s, c) => s + c.h, 0) / cellules.length;

  const essayer = (corps: Cellule[][]) => {
    for (const facteur of [1.8, 1.3, 0.9, 0.6, 0.35]) {
      const bandes = fusionnerZones(corps, facteur * hauteur);
      if (!corps.some((l) => aUnConflit(l, bandes))) return bandes;
    }
    return null;
  };
  const direct = essayer(retenues);
  if (direct) return direct;
  // Un en-tête qui chevauche plusieurs colonnes les ferait toutes coller (montants restés en texte) : le corps du tableau, c'est-à-dire
  // les lignes qui portent des montants, fixe alors les colonnes ; les titres sont rangés ensuite dans la colonne la plus recouverte.
  const chiffrees = retenues.filter((l) => l.some((c) => MONTANT_IMPRIME.test(c.texte)));
  const corps = chiffrees.length >= 3 ? chiffrees : retenues;
  return essayer(corps) ?? fusionnerZones(corps, TOLERANCE_COLONNE);
}

/** Colonne d'une cellule : celle qu'elle recouvre le plus, sinon la plus proche. */
function indexColonne(c: Cellule, cols: Bande[]): number {
  let meilleur = 0;
  let recouvrement = -Infinity;
  cols.forEach((col, i) => {
    const r = Math.min(col.fin, c.x + c.w) - Math.max(col.debut, c.x);
    const score = r > 0 ? r : -Math.min(Math.abs(c.x - col.fin), Math.abs(c.x + c.w - col.debut));
    if (score > recouvrement) {
      recouvrement = score;
      meilleur = i;
    }
  });
  return meilleur;
}

/** Tableau (lignes de cellules) d'une page PDF à partir de la position de son texte. */
export function reconstruireTableau(items: PdfTextItem[], options: OptionsConversion = {}): PdfCell[][] {
  const lignes = grouperLignes(items).map(fusionnerCellules).filter((l) => l.length > 0);
  if (lignes.length === 0) return [];
  const cols = colonnes(lignes);
  const nb = Math.max(1, cols.length);

  // Page où texte et tableau se mélangent : toutes les zones se confondent en une seule colonne.
  // On garde alors chaque cellule séparée, dans l'ordre de la ligne, plutôt que de les coller.
  const sansColonnes = cols.length <= 1 && lignes.some((l) => l.length >= 2);
  const largeur = sansColonnes ? Math.max(...lignes.map((l) => l.length)) : nb;

  const grille: string[][] = lignes.map((cellules) => {
    const ligne = Array.from({ length: largeur }, () => "");
    cellules.forEach((c, rang) => {
      const i = sansColonnes ? rang : cols.length ? indexColonne(c, cols) : 0;
      ligne[i] = ligne[i] ? `${ligne[i]} ${c.texte}` : c.texte;
    });
    return ligne;
  });

  // Colonnes entièrement vides (zones créées par une cellule isolée) : supprimées.
  const utiles = Array.from({ length: largeur }, (_, i) => i).filter((i) => grille.some((l) => l[i] !== ""));
  return grille.map((l) =>
    utiles.map((i) => {
      if (!options.nombres) return l[i];
      const n = convertirNombre(l[i]);
      return n === null ? l[i] : n;
    }),
  );
}

const MOIS = "janv?|f[ée]vr?|mars?|avr|mai|juin|juil|ao[uû]t?|sept?|oct|nov|d[ée]c|jan|feb|mar|apr|may|jun|jul|aug|sep|dec";
/** Une date de relevé : 01/09/26, 01-09-2026, 2026-09-01, 01 SEP 26, 1 sept. 2026, 01SEP2026. */
const DATE = new RegExp(
  String.raw`^(\d{1,2}[/.\-]\d{1,2}([/.\-]\d{2,4})?|\d{4}[/.\-]\d{1,2}[/.\-]\d{1,2}|\d{1,2}[ /.\-]?(${MOIS})[a-zéû]*\.?([ /.\-]?\d{2,4})?)$`,
  "i",
);
const NUM_MOIS: Record<string, number> = { jan: 1, fev: 2, feb: 2, mar: 3, avr: 4, apr: 4, mai: 5, may: 5, jun: 6, jui: 6, aou: 8, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/** Une date écrite avec le nom du mois (« 01 SEP 26 ») devient JJ/MM/AAAA, que Excel reconnaît ; les autres dates restent telles quelles. */
function dateLisible(texte: string): string {
  const m = /^(\d{1,2})[ /.\-]?([a-zéû]+)\.?(?:[ /.\-]?(\d{2,4}))?$/i.exec(texte.trim());
  if (!m) return texte;
  const nom = m[2].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").slice(0, 3);
  // « juil » / « jul » : juillet ; « jun » / « juin » : juin.
  const mois = nom === "jui" ? (/^jui(l|ll)/i.test(m[2]) ? 7 : 6) : nom === "jul" ? 7 : NUM_MOIS[nom];
  if (!mois || !m[3]) return texte;
  const an = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${m[1].padStart(2, "0")}/${String(mois).padStart(2, "0")}/${an}`;
}
const ARABE = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]+/g;

/** Colonnes d'un relevé, reconnues par leur intitulé (le premier motif qui correspond l'emporte). */
const COLONNES = [
  { nom: "Date de valeur", re: /valeur|^date de$/i },
  { nom: "Date", re: /^date( (d')?op[ée]ration)?$/i },
  { nom: "Libellé de l'opération", re: /libell|d[ée]signation|intitul[ée]|d[ée]tails?|description|nature|particulars|narration/i },
  { nom: "Débit", re: /d[ée]bit|retrait|withdrawal|sorties?/i },
  { nom: "Crédit", re: /cr[ée]dit|versement|deposit|entr[ée]es?/i },
  { nom: "Solde", re: /^solde$/i },
  { nom: "Référence", re: /^(r[ée]f|n[°o] ?(op|pi[èe]ce))/i },
];
const DATE_COL = 1;
const LIBELLE_COL = 2;

interface Ancre {
  nom: string;
  centre: number;
}

const categorie = (texte: string) => COLONNES.findIndex((c) => c.re.test(texte.trim()));

/** Colonnes du relevé d'après la ligne d'en-tête (Date, Libellé, Date de valeur, Débit, Crédit…), qui peut
 * tenir sur deux lignes : on garde le centre de chaque intitulé, les valeurs étant alignées dessous. */
function trouverEnTete(lignes: Cellule[][]): { ancres: Ancre[]; fin: number } | null {
  // Un mot du texte courant (« détaillé », « nature ») peut ressembler à l'intitulé du libellé : on essaie chaque ligne candidate jusqu'à trouver un vrai en-tête.
  for (let i = 0; i < lignes.length; i++) {
    if (!lignes[i].some((c) => COLONNES[LIBELLE_COL].re.test(c.texte))) continue;
    const trouve = enTeteAutour(lignes, i);
    if (trouve) return trouve;
  }
  return null;
}

function enTeteAutour(lignes: Cellule[][], i: number): { ancres: Ancre[]; fin: number } | null {
  const sommes = new Map<number, number[]>();
  let fin = i;
  const entetes: Cellule[][] = [];
  for (let j = Math.max(0, i - 1); j <= Math.min(lignes.length - 1, i + 1); j++) {
    const cellules = lignes[j];
    if (cellules.some((c) => DATE.test(c.texte)) || !cellules.some((c) => categorie(c.texte) >= 0)) continue;
    fin = Math.max(fin, j);
    entetes.push(cellules);
  }
  // Un intitulé sur deux lignes (« Date » puis « opération » dessous, « Date » puis « valeur ») : on lit le texte complet de la colonne.
  const complets = entetes.flatMap((cellules, rang) =>
    cellules.map((c) => {
      const centre = c.x + c.w / 2;
      const dessous = entetes[rang + 1]?.find((d) => Math.abs(d.x + d.w / 2 - centre) < Math.max(14, c.w / 2));
      return { c, texte: dessous && categorie(`${c.texte} ${dessous.texte}`) >= 0 ? `${c.texte} ${dessous.texte}` : c.texte };
    }),
  );
  const rattaches = new Set(complets.filter((x) => x.texte !== x.c.texte).map((x) => x.c));
  for (const { c, texte } of complets) {
    const k = categorie(texte);
    // « valeur » seul sous un « Date » déjà rattaché n'est pas une seconde colonne.
    if (k >= 0 && !(texte === c.texte && !rattaches.has(c) && /^valeur$/i.test(texte) && complets.some((x) => x.texte !== x.c.texte && Math.abs(x.c.x - c.x) < 14))) {
      sommes.set(k, [...(sommes.get(k) ?? []), c.x + c.w / 2]);
    }
  }
  if (sommes.size < 3) return null;
  const ancres = [...sommes.entries()]
    .map(([k, xs]) => ({ nom: COLONNES[k].nom, centre: xs.reduce((a, b) => a + b, 0) / xs.length }))
    .sort((a, b) => a.centre - b.centre);
  return { ancres, fin };
}

/** Lignes du tableau des mouvements d'un relevé : de l'en-tête des colonnes jusqu'à la dernière opération,
 * sur toutes les pages. Chaque morceau de texte est rangé dans la colonne dont l'intitulé est le plus proche.
 * Le texte arabe, les titres, adresses, pieds de page et en-têtes répétés sont écartés ; une ligne sans
 * date qui complète un libellé est rattachée à l'opération la plus proche (au-dessus ou en dessous). Renvoie null sans en-tête reconnu. */
export function extraireMouvements(pages: PdfTextItem[][]): string[][] | null {
  let ancres: Ancre[] | null = null;
  const lignes: string[][] = [];
  for (const items of pages) {
    const propres = items.map((it) => ({ ...it, str: it.str.replace(ARABE, " ") })).filter((it) => it.str.trim() !== "");
    const visuelles = grouperLignes(propres);
    const cellules = visuelles.map(fusionnerCellules);
    const entete = trouverEnTete(cellules);
    if (entete && !ancres) ancres = entete.ancres;
    if (!ancres) continue;
    const courantes = entete?.ancres ?? ancres;
    const dateIdx = courantes.findIndex((a) => a.nom === COLONNES[DATE_COL].nom);
    const libelleIdx = courantes.findIndex((a) => a.nom === COLONNES[LIBELLE_COL].nom);
    // Une opération et les lignes de libellé sans date qui l'entourent : sur certains relevés le libellé tient sur plusieurs
    // lignes centrées sur la ligne de la date, donc une partie se trouve au-dessus, une autre en dessous.
    const operations: { y: number; h: number; r: string[]; suites: { y: number; texte: string }[] }[] = [];
    const orphelines: { y: number; h: number; texte: string }[] = [];
    for (let n = entete ? entete.fin + 1 : 0; n < cellules.length; n++) {
      const ligne = cellules[n];
      const y = visuelles[n][0].y;
      const h = Math.max(...ligne.map((c) => c.h));
      const r = courantes.map(() => "");
      for (const c of ligne) {
        const centre = c.x + c.w / 2;
        let k = 0;
        courantes.forEach((a, i) => {
          if (Math.abs(a.centre - centre) < Math.abs(courantes[k].centre - centre)) k = i;
        });
        // Un mot sans aucun chiffre n'est pas une date : « VIREMENT », détaché du libellé par un double espace, tombe plus près du titre « Date ».
        if (k === dateIdx && libelleIdx >= 0 && centre > courantes[k].centre && /^\p{L}{4,}/u.test(c.texte) && !/\d/.test(c.texte)) k = libelleIdx;
        r[k] = r[k] ? `${r[k]} ${c.texte}` : c.texte;
      }
      const daté = dateIdx >= 0 ? DATE.test(r[dateIdx]) : r.some((c) => DATE.test(c));
      // Une opération dont la date est illisible mais qui porte une date de valeur et un montant n'est jamais jetée : elle sort sans date.
      const iValeur = courantes.findIndex((a) => a.nom === COLONNES[0].nom);
      const sansDate = !daté && iValeur >= 0 && DATE.test(r[iValeur]) && courantes.some((a, i) => /d[ée]bit|cr[ée]dit/i.test(a.nom) && /\d[,.]\d{2}/.test(r[i]));
      if (sansDate && dateIdx >= 0) r[dateIdx] = "";
      if (daté || sansDate) operations.push({ y, h, r, suites: [] });
      else if (libelleIdx >= 0 && r[libelleIdx] && r.filter(Boolean).length === 1 && r[libelleIdx].length <= 60) {
        orphelines.push({ y, h, texte: r[libelleIdx] });
      }
    }
    for (const o of orphelines) {
      const proche = operations.reduce<(typeof operations)[number] | null>((m, op) => (!m || Math.abs(op.y - o.y) < Math.abs(m.y - o.y) ? op : m), null);
      if (proche && Math.abs(proche.y - o.y) <= 2.2 * Math.max(o.h, proche.h)) proche.suites.push({ y: o.y, texte: o.texte });
    }
    for (const op of operations) {
      if (op.suites.length && libelleIdx >= 0) {
        const morceaux = [...op.suites, ...(op.r[libelleIdx] ? [{ y: op.y, texte: op.r[libelleIdx] }] : [])].sort((a, b) => b.y - a.y);
        op.r[libelleIdx] = morceaux.map((m) => m.texte).join(" ");
      }
      if (dateIdx >= 0 && op.r[dateIdx]) op.r[dateIdx] = dateLisible(op.r[dateIdx]);
      lignes.push(op.r);
    }
  }
  if (!ancres) return null;
  // En-tête reconnu mais aucune opération lue : ce n'est pas un relevé que cette méthode sait lire, on laisse les autres méthodes essayer.
  if (lignes.length === 0) return null;
  // La date de valeur sert à ranger le texte dans la bonne colonne, mais n'est pas reprise dans le tableau.
  const gardees = ancres.map((a, i) => ({ nom: a.nom, i })).filter((a) => a.nom !== COLONNES[0].nom);
  return [gardees.map((a) => a.nom), ...lignes.map((l) => gardees.map((a) => l[a.i] ?? ""))];
}

// ── Colonnes indiquées à la main (relevé dont l'en-tête n'est pas reconnu) ───────────────

export type RoleColonne = "" | "date" | "libelle" | "reference" | "debit" | "credit" | "solde";
export const ROLES_COLONNES: { valeur: RoleColonne; nom: string }[] = [
  { valeur: "", nom: "Ignorer" },
  { valeur: "date", nom: "Date" },
  { valeur: "libelle", nom: "Libellé de l'opération" },
  { valeur: "reference", nom: "Référence" },
  { valeur: "debit", nom: "Débit" },
  { valeur: "credit", nom: "Crédit" },
  { valeur: "solde", nom: "Solde" },
];
/** Colonnes d'un relevé : la zone horizontale (en points PDF) de chacune et le rôle que l'utilisateur lui a donné. */
export interface ColonnesChoisies {
  bandes: { debut: number; fin: number }[];
  roles: RoleColonne[];
}
export interface ApercuColonnes {
  bandes: { debut: number; fin: number }[];
  /** Quelques lignes du tableau, cellule par colonne, pour que l'utilisateur reconnaisse ses colonnes. */
  exemple: string[][];
}

const cellulesDePage = (items: PdfTextItem[]) => grouperLignes(items.filter((i) => i.str.trim() !== "")).map(fusionnerCellules).filter((l) => l.length > 0);

/** Colonnes de la première page qui contient des lignes datées, avec un échantillon de lignes, pour l'assistant « Indiquer les colonnes ». */
export function apercuColonnes(pages: PdfTextItem[][]): ApercuColonnes | null {
  for (const items of pages) {
    const lignes = cellulesDePage(items);
    if (lignes.filter((l) => l.some((c) => DATE.test(c.texte))).length < 2) continue;
    const bandes = colonnes(lignes);
    if (bandes.length < 2) continue;
    const grille = lignes.map((cellules) => {
      const ligne = bandes.map(() => "");
      for (const c of cellules) {
        const i = indexColonne(c, bandes);
        ligne[i] = ligne[i] ? `${ligne[i]} ${c.texte}` : c.texte;
      }
      return ligne;
    });
    const premiere = grille.findIndex((l) => l.some((c) => DATE.test(c)));
    return { bandes: bandes.map((b) => ({ debut: b.debut, fin: b.fin })), exemple: grille.slice(Math.max(0, premiere - 1), Math.max(0, premiere - 1) + 7) };
  }
  return null;
}

/** Mouvements d'un relevé d'après les colonnes indiquées : chaque ligne dont la colonne « Date » contient une date est une opération ; une ligne
 * sans date qui n'a que du libellé complète l'opération précédente. Renvoie null sans colonne « Date » ou sans opération. */
export function extraireAvecColonnes(pages: PdfTextItem[][], choix: ColonnesChoisies): string[][] | null {
  const iDate = choix.roles.indexOf("date");
  const iLibelle = choix.roles.indexOf("libelle");
  if (iDate < 0) return null;
  const gardees = choix.roles.map((role, i) => ({ role, i })).filter((c) => c.role !== "");
  const lignes: string[][] = [];
  for (const items of pages) {
    for (const cellules of cellulesDePage(items)) {
      const r = choix.bandes.map(() => "");
      for (const c of cellules) {
        const i = indexColonne(c, choix.bandes);
        r[i] = r[i] ? `${r[i]} ${c.texte}` : c.texte;
      }
      if (DATE.test(r[iDate])) {
        r[iDate] = dateLisible(r[iDate]);
        lignes.push(r);
      } else if (iLibelle >= 0 && lignes.length > 0 && r[iLibelle] && r.filter(Boolean).length === 1 && r[iLibelle].length <= 60) {
        const derniere = lignes[lignes.length - 1];
        derniere[iLibelle] = `${derniere[iLibelle]} ${r[iLibelle]}`.trim();
      }
    }
  }
  if (lignes.length === 0) return null;
  const nom = (role: RoleColonne) => ROLES_COLONNES.find((x) => x.valeur === role)?.nom ?? role;
  return [gardees.map((c) => nom(c.role)), ...lignes.map((l) => gardees.map((c) => l[c.i] ?? ""))];
}

/** Une feuille par page (les pages sans texte sont ignorées), ou toutes les pages dans une seule feuille.
 * Avec `tableauSeul`, seules les lignes du tableau des mouvements d'un relevé sont gardées (une feuille). */
export function feuillesDePdf(
  pages: PdfTextItem[][],
  options: OptionsConversion & { uneSeuleFeuille?: boolean; tableauSeul?: boolean; harmoniserLibelles?: boolean; colonnes?: ColonnesChoisies } = {},
): PdfSheet[] {
  return lireTableauxPdf(pages, options).feuilles;
}

/** Les soldes et totaux imprimés autour des opérations d'un relevé (solde de départ, de fin, disponible) : ils ne sont pas des mouvements,
 * mais ne doivent pas disparaître du classeur. */
function feuilleSoldes(pages: PdfTextItem[][], options: OptionsConversion): PdfSheet | null {
  const lignes = pages.flatMap((p) => reconstruireTableau(p, { nombres: false })).flatMap((ligne) => {
    const cellules = ligne.map((c) => String(c).trim()).filter(Boolean);
    const montants = cellules.filter((c) => MONTANT_IMPRIME.test(c));
    const libelle = cellules
      .filter((c) => !MONTANT_IMPRIME.test(c))
      .join(" ")
      // entre la date et « CREDITEUR », la reconnaissance de caractères lit l'intitulé arabe en lettres sans suite
      .replace(/^(solde au \d{2}\/\d{2}\/\d{4}) .*?(cr[ée]diteur|d[ée]biteur)$/i, "$1 $2");
    if (montants.length === 0 || DATE.test(cellules[0]) || !/\b(solde|total|totaux)\b/i.test(libelle)) return [];
    return [[libelle, ...montants.map((m) => (options.nombres ? (convertirNombre(m) ?? m) : m))]];
  });
  if (lignes.length === 0) return null;
  const largeur = Math.max(...lignes.map((l) => l.length));
  const entete = ["Mention du relevé", ...Array.from({ length: largeur - 1 }, (_, i) => (i === 0 ? "Montant" : `Montant ${i + 1}`))];
  return { name: "Soldes", headerRow: true, rows: [entete, ...lignes.map((l) => [...l, ...Array<string>(largeur - l.length).fill("")])] };
}

/** Ce que « tableaux seulement » a retenu : les mouvements d'un relevé bancaire, des tableaux repérés dans les pages, ou (rien de reconnu)
 * le document complet. */
export type ModeDePdf = "mouvements" | "tableaux" | "complet";

type OptionsFeuilles = OptionsConversion & { uneSeuleFeuille?: boolean; tableauSeul?: boolean; harmoniserLibelles?: boolean; colonnes?: ColonnesChoisies };

function lireTableauxPdf(pages: PdfTextItem[][], options: OptionsFeuilles): { mode: ModeDePdf; feuilles: PdfSheet[] } {
  if (options.tableauSeul) {
    // Balance comptable : colonnes fixes, toutes les pages à la suite, contrôle des totaux imprimés.
    const balance = options.colonnes ? null : feuillesDeBalance(pages, options.nombres ? convertirNombre : null);
    if (balance) return { mode: "tableaux", feuilles: balance };
    const bruts = (options.colonnes ? extraireAvecColonnes(pages, options.colonnes) : null) ?? extraireMouvements(pages);
    const lus = bruts && debitsSansSigne(bruts, soldesImprimes(pages)?.depart);
    // Texte lu par OCR : les libellés abîmés sont ramenés au libellé que le relevé répète le plus souvent (jamais les montants).
    const mouvements = lus && options.harmoniserLibelles ? harmoniserLibelles(lus) : lus;
    if (mouvements) {
      const rows = options.nombres
        ? mouvements.map((l, i) => l.map((c) => (i === 0 ? c : (convertirNombre(c) ?? c))))
        : mouvements;
      // Contrôle d'un relevé qui imprime ses totaux : les sommes des colonnes doivent être celles du relevé.
      const controle = controleReleve(pages, mouvements);
      const soldes = feuilleSoldes(pages, options);
      return { mode: "mouvements", feuilles: [{ name: "Mouvements", rows, headerRow: true }, ...(controle ? [feuilleControle(controle)] : []), ...(soldes ? [soldes] : [])] };
    }
    // Pas un relevé bancaire : on cherche les tableaux de chaque page (au moins 3 colonnes et 3 lignes), le reste du texte est écarté.
    const trouves = pages.flatMap((p, i) => {
      const detectes = detecterTableaux(reconstruireTableau(p, options), { minColonnes: 3, minLignes: 3 });
      return detectes.map((t) => ({ name: detectes.length > 1 ? `Page ${i + 1} · ${t.nom}` : `Page ${i + 1}`, rows: t.rows, headerRow: true }));
    });
    if (trouves.length > 0) {
      if (options.uneSeuleFeuille && trouves.length > 1) {
        return { mode: "tableaux", feuilles: [{ name: "Tous les tableaux", rows: trouves.flatMap((f, i) => (i === 0 ? f.rows : [[], ...f.rows])), headerRow: true }] };
      }
      return { mode: "tableaux", feuilles: trouves };
    }
  }
  const tableaux = pages.map((p) => reconstruireTableau(p, options));
  const feuilles = tableaux.map((rows, i) => ({ name: `Page ${i + 1}`, rows })).filter((f) => f.rows.length > 0);
  if (options.uneSeuleFeuille && feuilles.length > 1) {
    return { mode: "complet", feuilles: [{ name: "Toutes les pages", rows: feuilles.flatMap((f) => f.rows) }] };
  }
  return { mode: "complet", feuilles };
}

export interface QualiteReleve {
  /** Somme des écarts du contrôle (0 = les totaux imprimés tombent juste) ; null si le document n'imprime rien à comparer. */
  ecart: number | null;
  /** Nombre d'opérations lues, et parmi elles celles dont la date manque ou est abîmée. */
  lignes: number;
  sansDate: number;
  /** Opérations dont le solde imprimé ne suit pas ; null sans colonne « Solde ». */
  suspectes: number | null;
}

/** Ce que vaut la lecture d'un relevé : sert à choisir entre deux lectures par reconnaissance de caractères. */
export function qualiteReleve(pages: PdfTextItem[][]): QualiteReleve {
  const { mode, feuilles } = lireTableauxPdf(pages, { tableauSeul: true, nombres: true, harmoniserLibelles: true });
  const controle = feuilles.find((f) => f.name === "Contrôle");
  const mouvements = mode === "mouvements" ? feuilles[0].rows.slice(1) : [];
  const chaine = controle?.rows.find((l) => String(l[0]).startsWith("Lignes dont"));
  return {
    suspectes: chaine ? Number(chaine[1]) : null,
    ecart: controle ? controle.rows.slice(1).reduce((somme, ligne) => somme + Math.abs(Number(ligne[3]) || 0), 0) : null,
    lignes: mouvements.length,
    // une date convertie en nombre Excel est une date lue
    sansDate: mouvements.filter((l) => typeof l[0] !== "number" && !/\d{1,2}[ /.-](\d{1,2}|\p{L}{3,4})[ /.-]\d{2}/u.test(String(l[0]))).length,
  };
}

/** Somme des écarts du contrôle d'un relevé ; null si le document n'imprime rien à comparer. */
export const ecartDeControle = (pages: PdfTextItem[][]): number | null => qualiteReleve(pages).ecart;

/** Comment « tableaux seulement » lit ce PDF (pour prévenir quand aucun tableau n'est reconnu). */
export function modeDePdf(pages: PdfTextItem[][], options: OptionsFeuilles = {}): ModeDePdf {
  return lireTableauxPdf(pages, { ...options, tableauSeul: true }).mode;
}

/** Vrai si le PDF contient un tableau de mouvements reconnaissable. */
export function aUnTableauDeMouvements(pages: PdfTextItem[][]): boolean {
  return extraireMouvements(pages) !== null;
}

/** Nombre de caractères lus dans l'ensemble des pages : 0 pour un PDF scanné (une image sans texte). */
export const nombreDeCaracteres = (pages: PdfTextItem[][]) =>
  pages.reduce((s, p) => s + p.reduce((t, i) => t + i.str.trim().length, 0), 0);

// ── Lecture d'un fichier PDF ──────────────────────────────────────────────

/** Sous-ensemble de pdfjs-dist utilisé ici (permet de le remplacer dans les tests). */
interface PdfJs {
  getDocument: (src: { data: Uint8Array }) => {
    promise: Promise<{
      numPages: number;
      getPage: (n: number) => Promise<{
        getTextContent: () => Promise<{ items: unknown[] }>;
      }>;
      destroy?: () => Promise<void>;
    }>;
  };
}

/** Morceaux de texte de chaque page d'un PDF, avec leur position. */
export async function lireTextePdf(pdfjs: PdfJs, donnees: ArrayBuffer): Promise<PdfTextItem[][]> {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(donnees) }).promise;
  const pages: PdfTextItem[][] = [];
  try {
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const contenu = await page.getTextContent();
      pages.push(
        contenu.items
          .filter((i): i is { str: string; transform: number[]; width: number; height: number } => typeof (i as { str?: unknown }).str === "string")
          .map((i) => ({
            str: i.str,
            x: i.transform[4],
            y: i.transform[5],
            w: i.width,
            h: i.height || Math.abs(i.transform[3]) || 8,
          })),
      );
    }
  } finally {
    await doc.destroy?.();
  }
  return pages;
}

/** Lit un PDF dans le navigateur (le fichier n'est jamais envoyé au serveur). */
export async function lireFichierPdf(fichier: File): Promise<PdfTextItem[][]> {
  const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?url")]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return lireTextePdf(pdfjs as unknown as PdfJs, await fichier.arrayBuffer());
}

// ── Classeur Excel ────────────────────────────────────────────────────────

/** Noms de feuilles valides pour Excel : 31 caractères au plus, sans \ / ? * [ ] :, uniques. */
export function nomsDeFeuilles(noms: string[]): string[] {
  const pris = new Set<string>();
  return noms.map((nom) => {
    const base = (nom.replace(/[\\/?*[\]:]/g, " ").trim() || "Feuille").slice(0, 31);
    let candidat = base;
    for (let i = 2; pris.has(candidat.toLowerCase()); i++) candidat = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
    pris.add(candidat.toLowerCase());
    return candidat;
  });
}

/** Classeur .xlsx (octets) : une feuille par tableau, largeur de colonne ajustée au contenu. */
export async function classeurExcel(feuilles: PdfSheet[]): Promise<Uint8Array<ArrayBuffer>> {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const noms = nomsDeFeuilles(feuilles.map((f) => f.name));
  feuilles.forEach((f, i) => {
    // Une cellule vide n'est pas écrite (pas de texte vide parasite dans le classeur).
    const ws = XLSX.utils.aoa_to_sheet(f.rows.map((r) => r.map((c) => (c === "" ? null : c))));
    const nbCols = Math.max(0, ...f.rows.map((r) => r.length));
    ws["!cols"] = Array.from({ length: nbCols }, (_, c) => ({
      wch: Math.min(60, Math.max(8, ...f.rows.map((r) => String(r[c] ?? "").length + 2))),
    }));
    XLSX.utils.book_append_sheet(wb, ws, noms[i]);
  });
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}
