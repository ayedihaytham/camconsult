import type { PdfCell, PdfSheet } from "@/lib/pdfTables";
import type { PdfTextItem } from "@/lib/pdfToTables";

/**
 * Lecture d'une balance comptable imprimée en PDF (Sage « Balance des comptes » et équivalents), commune à l'import des États
 * financiers et à la conversion PDF → Excel. Les montants sont rangés d'après leur bord droit (chiffres alignés à droite), sans
 * dépendre des titres de colonnes.
 */

/** Colonnes fixes de la balance : tout import est ramené à ces attributs. */
export const ATTRIBUTS_BALANCE = ["Numéro de compte", "Intitulé des comptes", "Mouvements Débit", "Mouvements Crédit", "Soldes Débit", "Soldes Crédit"] as const;

export const EST_NUMERO_COMPTE = /^\d{3,}[A-Za-z0-9]*$/;
/** Montant tel qu'imprimé (« 50 000,000 », « 24,411 », « 1.234,500 »). */
export const EST_MONTANT = /^[-−]?(\d{1,3}(?:[   .,]\d{3})*[,.]\d{1,3}|\d{1,3}(?:[   ]\d{3})+|\d+)$/;
const montantImprime = (t: string) => EST_MONTANT.test(t) && /[,.\s  ]/.test(t);

/** Rôle des colonnes de montants, de gauche à droite, selon leur nombre. */
export function rolesMontants(n: number): string[] | null {
  if (n === 6) return ["A nouveau Débit", "A nouveau Crédit", "Mouvements Débit", "Mouvements Crédit", "Soldes Débit", "Soldes Crédit"];
  if (n === 4) return ATTRIBUTS_BALANCE.slice(2);
  if (n === 3) return ["Débit", "Crédit", "Solde"];
  if (n === 2) return ["Débit", "Crédit"];
  if (n === 1) return ["Solde"];
  return null;
}

function lignesVisuelles(page: PdfTextItem[]): PdfTextItem[][] {
  const tries = page.filter((i) => i.str.trim() !== "").sort((a, b) => b.y - a.y || a.x - b.x);
  const lignes: PdfTextItem[][] = [];
  for (const it of tries) {
    const derniere = lignes[lignes.length - 1];
    if (derniere && Math.abs(derniere[0].y - it.y) <= Math.max(1.5, 0.5 * (it.h || 8))) derniere.push(it);
    else lignes.push([it]);
  }
  return lignes.map((l) => l.sort((a, b) => a.x - b.x));
}

/** Pages remises dans l'ordre de leur numéro imprimé (« Page : 2 »), quand toutes en ont un : un PDF fusionné peut être à l'envers. */
function pagesDansLOrdre(pages: PdfTextItem[][]): PdfTextItem[][] {
  const numeros = pages.map((p) => {
    for (const l of lignesVisuelles(p)) {
      const m = /\bpage\s*:?\s*(\d+)/i.exec(l.map((i) => i.str.trim()).join(" "));
      if (m) return Number(m[1]);
    }
    return null;
  });
  if (numeros.some((n) => n === null)) return pages;
  return pages.map((p, i) => ({ p, n: numeros[i]! })).sort((a, b) => a.n - b.n).map((x) => x.p);
}

/**
 * Balance → lignes aux attributs fixes (la première est l'en-tête). Chaque ligne commence par un numéro de compte ; une cellule vide
 * reste vide. Renvoie null si le document ne ressemble pas à une balance.
 */
export function lignesDeBalancePdf(pages: PdfTextItem[][]): string[][] | null {
  type Ligne = { compte: string; libelle: string[]; montants: { droite: number; texte: string }[] };
  const lignes: Ligne[] = [];
  for (const page of pagesDansLOrdre(pages)) {
    for (const [premier, ...reste] of lignesVisuelles(page)) {
      const m = /^(\d{3,}[A-Za-z0-9]*)(?:\s+(.*))?$/.exec(premier.str.trim());
      if (!m) continue;
      const ligne: Ligne = { compte: m[1], libelle: m[2] ? [m[2].trim()] : [], montants: [] };
      for (const it of reste) {
        const t = it.str.trim();
        if (montantImprime(t)) ligne.montants.push({ droite: it.x + it.w, texte: t });
        else if (t) ligne.libelle.push(t);
      }
      // Un compte sans aucun montant (« 89000000 Bilan d'ouverture ») est gardé : rien ne doit manquer.
      if (ligne.montants.length || (ligne.compte.length >= 6 && ligne.libelle.length)) lignes.push(ligne);
    }
  }
  if (lignes.filter((l) => l.montants.length).length < 2) return null;

  const bords = lignes.flatMap((l) => l.montants.map((m) => m.droite)).sort((a, b) => a - b);
  const groupes: number[][] = [];
  for (const b of bords) {
    const g = groupes[groupes.length - 1];
    if (g && b - g[g.length - 1] <= 20) g.push(b);
    else groupes.push([b]);
  }
  const colonnes = groupes.map((g) => g[Math.floor(g.length / 2)]);
  const roles = rolesMontants(colonnes.length);
  if (!roles) return null;

  return [
    [ATTRIBUTS_BALANCE[0], ATTRIBUTS_BALANCE[1], ...roles],
    ...lignes.map((l) => {
      const cellules = [l.compte, l.libelle.join(" "), ...roles.map(() => "")];
      for (const m of l.montants) {
        const j = colonnes.reduce((meilleur, c, i) => (Math.abs(c - m.droite) < Math.abs(colonnes[meilleur] - m.droite) ? i : meilleur), 0);
        cellules[2 + j] = m.texte;
      }
      return cellules;
    }),
  ];
}

/** Débit et crédit d'une ligne de totaux imprimée (les deux premiers montants après l'intitulé). */
function totauxImprimes(pages: PdfTextItem[][], intitule: RegExp, nombre: (t: string) => number | null): [number, number][] {
  const trouves: [number, number][] = [];
  for (const page of pages) {
    for (const l of lignesVisuelles(page)) {
      if (!intitule.test(l[0].str.trim())) continue;
      const m = l.slice(1).map((i) => i.str.trim()).filter(montantImprime).map(nombre);
      if (m.length >= 2 && m[0] !== null && m[1] !== null) trouves.push([m[0], m[1]]);
    }
  }
  return trouves;
}

const arrondi = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Feuilles Excel d'une balance : « Balance » (colonnes fixes, toutes les pages, ligne TOTAL) et, quand le document imprime ses totaux,
 * « Contrôle » qui les compare aux sommes des lignes lues. `nombre` convertit les montants ; null : ils restent tels qu'imprimés.
 */
export function feuillesDeBalance(pages: PdfTextItem[][], nombre: ((t: string) => number | null) | null): PdfSheet[] | null {
  const texte = pages.flat().map((i) => i.str).join(" ");
  if (!/balance\s+(des\s+comptes|g[ée]n[ée]rale|comptable)|totaux\s+de\s+la\s+balance/i.test(texte)) return null;
  const lignes = lignesDeBalancePdf(pages);
  if (!lignes) return null;
  const [entete, ...corps] = lignes;
  // Les sommes servent au contrôle même quand les cellules restent en texte.
  const valeur = (t: string) => {
    const compact = t.replace(/[   ]/g, "");
    const n = Number(/,\d+$/.test(compact) ? compact.replace(/\./g, "").replace(",", ".") : compact.replace(/,/g, ""));
    return Number.isFinite(n) ? n : 0;
  };
  const totaux = entete.slice(2).map((_, j) => arrondi(corps.reduce((s, l) => s + (l[2 + j] ? valeur(l[2 + j]) : 0), 0)));
  const rows: PdfCell[][] = [
    entete,
    ...corps.map((l) => l.map((c, j) => (j < 2 || !c || !nombre ? c : (nombre(c) ?? c)))),
    ["TOTAL", "", ...totaux],
  ];
  const feuilles: PdfSheet[] = [{ name: "Balance", rows, headerRow: true, totalRows: 1 }];

  const iDebit = entete.findIndex((c) => c === "Mouvements Débit" || c === "Débit");
  const iCredit = entete.findIndex((c) => c === "Mouvements Crédit" || c === "Crédit");
  const lire = (t: string) => valeur(t);
  const ordre = pagesDansLOrdre(pages);
  let attendu = totauxImprimes(ordre, /^totaux de la balance/i, lire)[0];
  if (!attendu) {
    // Balance partielle : « A reporter » de la dernière page, moins le « Report » de la première.
    const fin = totauxImprimes(ordre.slice(-1), /^[àa] reporter/i, lire)[0];
    const debut = totauxImprimes(ordre.slice(0, 1), /^report\b/i, lire)[0] ?? [0, 0];
    if (fin) attendu = [arrondi(fin[0] - debut[0]), arrondi(fin[1] - debut[1])];
  }
  if (attendu && iDebit >= 0 && iCredit >= 0) {
    const ligne = (libelle: string, calcule: number, imprime: number): PdfCell[] => {
      const ecart = arrondi(calcule - imprime);
      return [libelle, calcule, imprime, ecart, Math.abs(ecart) < 0.0005 ? "OK" : "À vérifier"];
    };
    feuilles.push({
      name: "Contrôle",
      headerRow: true,
      rows: [["Contrôle", "Calculé", "Relevé", "Écart", "Résultat"], ligne("Total des débits", totaux[iDebit - 2], attendu[0]), ligne("Total des crédits", totaux[iCredit - 2], attendu[1])],
    });
  }
  return feuilles;
}
