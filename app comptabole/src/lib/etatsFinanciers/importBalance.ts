import type { BalanceLigneInput } from "@/store/balances";

import { reconstruireTableau, type PdfTextItem } from "@/lib/pdfToTables";
import { ATTRIBUTS_BALANCE, EST_MONTANT, EST_NUMERO_COMPTE, rolesMontants } from "@/lib/balancePdf";

export { ATTRIBUTS_BALANCE, lignesDeBalancePdf } from "@/lib/balancePdf";

export type AmountField = "debit" | "credit";

export interface BalanceImportRow extends BalanceLigneInput {
  sourceRow: number;
  amountErrors: Partial<Record<AmountField, string>>;
  debitRaw?: string;
  creditRaw?: string;
}

export type ParsedAmount =
  | { ok: true; value: number }
  | { ok: false; value: null; raw: string };

const SPACE = /[\s\u00a0\u202f]/g;

/**
 * Parses only unambiguous decimal and grouped-decimal forms. In particular,
 * a single separator followed by three digits (e.g. 1.234) is ambiguous
 * between a decimal and a thousands separator and is rejected.
 */
export function parseBalanceAmount(input: unknown, decimale?: "," | "."): ParsedAmount {
  if (typeof input === "number") {
    return Number.isFinite(input)
      ? { ok: true, value: input }
      : { ok: false, value: null, raw: String(input) };
  }

  const raw = String(input ?? "").trim();
  if (!raw) return { ok: true, value: 0 };

  const compact = raw.replace(SPACE, " ");
  const sign = "[+-]?";
  const digits = "\\d+";
  const spaceGrouped = new RegExp(`^${sign}\\d{1,3}(?: \\d{3})+(?:[,.]\\d+)?$`);
  const frenchGrouped = new RegExp(`^${sign}\\d{1,3}(?:\\.\\d{3})+,\\d+$`);
  const usGrouped = new RegExp(`^${sign}\\d{1,3}(?:,\\d{3})+\\.\\d+$`);

  if (spaceGrouped.test(compact)) {
    const normalized = compact.replace(/ /g, "").replace(",", ".");
    const value = Number(normalized);
    return Number.isFinite(value)
      ? { ok: true, value }
      : { ok: false, value: null, raw };
  }
  if (frenchGrouped.test(raw)) {
    const value = Number(raw.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(value)
      ? { ok: true, value }
      : { ok: false, value: null, raw };
  }
  if (usGrouped.test(raw)) {
    const value = Number(raw.replace(/,/g, ""));
    return Number.isFinite(value)
      ? { ok: true, value }
      : { ok: false, value: null, raw };
  }

  const simple = new RegExp(`^${sign}${digits}(?:[.,]\\d+)?$`);
  if (!simple.test(raw)) return { ok: false, value: null, raw };

  const ambiguousGrouping = new RegExp(`^${sign}([1-9]\\d{0,2})[.,](\\d{3})$`);
  const ambigu = ambiguousGrouping.test(raw);
  // « 250,750 » : tranché seulement si le reste du fichier montre quel signe sépare les décimales (millimes tunisiens).
  if (ambigu && !decimale) return { ok: false, value: null, raw };

  const value = Number(ambigu && !raw.includes(decimale!) ? raw.replace(/[.,]/, "") : raw.replace(",", "."));
  return Number.isFinite(value)
    ? { ok: true, value }
    : { ok: false, value: null, raw };
}

/** « N° de compte » → « n de compte » : sans accents ni ponctuation. */
function normaliser(value: unknown) {
  return String(value ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[°º.'’:_/()\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const EST_COMPTE = /^((n|no|num|numero|code)( de| du)? ?)?(compte|cpte)s?( general| comptable)?$/;
const EST_LIBELLE = /^(libelle|intitule|designation|nom)s?( (du |des |de )?(comptes?|cptes?))?$/;
const EST_AFFECTAT = /^affect(at)?$/;
const GROUPE = /mouvement|mvt|solde|ouverture|cumul|total|periode|a nouveau/;
const LIGNE_DE_TOTAL = /^(total|totaux|sous[ -]?total|solde|report|a reporter|page|classe)\b/;

type Nature = "mouvement" | "solde" | "ouverture";
interface Colonnes {
  compte: number;
  libelle?: number;
  affectat?: number;
  debit: Partial<Record<Nature, number>>;
  credit: Partial<Record<Nature, number>>;
  /** Colonne « Solde » unique et signée, utilisée seulement sans colonnes Débit / Crédit. */
  soldeSigne?: number;
}

function reperer(entetes: string[]): Colonnes | null {
  const col: Colonnes = { compte: -1, debit: {}, credit: {} };
  let code = -1;
  entetes.forEach((h, j) => {
    if (!h) return;
    const sens = /\b(debit|debiteur)s?\b/.test(h) ? "debit" : /\b(credit|crediteur)s?\b/.test(h) ? "credit" : null;
    if (EST_COMPTE.test(h)) col.compte = j;
    else if (EST_LIBELLE.test(h)) col.libelle = j;
    else if (EST_AFFECTAT.test(h)) col.affectat = j;
    else if (h === "code") code = j;
    else if (sens) {
      const nature: Nature = /ouverture|initial|anterieur|a nouveau|report/.test(h) ? "ouverture" : /solde|debiteur|crediteur/.test(h) ? "solde" : "mouvement";
      col[sens][nature] ??= j;
    } else if (/^soldes?( final| fin| cloture)?$/.test(h)) col.soldeSigne = j;
  });
  // « Code » seul n'est un numéro de compte que sur une ligne qui porte aussi les montants.
  if (col.compte < 0 && code >= 0 && Object.keys(col.debit).length > 0) col.compte = code;
  return col.compte < 0 ? null : col;
}

/** En-tête sur deux lignes (« Mouvements » / « Soldes » au-dessus de « Débit » / « Crédit ») : le groupe précède chaque sous-colonne. */
function fusionner(haut: unknown[], bas: unknown[]): string[] {
  let groupe = "";
  return Array.from({ length: Math.max(haut.length, bas.length) }, (_, j) => {
    const h = normaliser(haut[j]);
    const b = normaliser(bas[j]);
    if (h) groupe = h;
    return b && GROUPE.test(groupe) ? `${groupe} ${b}` : b || h;
  });
}

const aDesMontants = (c: Colonnes) => Object.keys(c.debit).length + Object.keys(c.credit).length > 0 || c.soldeSigne !== undefined;

/** Signe décimal du fichier, quand des montants non ambigus le montrent (« 0,000 », « 1 234,500 », « 12,5 »). */
function signeDecimal(raw: unknown[][], indices: number[]): "," | "." | undefined {
  const preuve = (sep: "," | ".") => {
    const s = sep === "," ? "," : "\\.";
    const millier = sep === "," ? "\\." : ",";
    return new RegExp(`(^[+-]?0${s}\\d+$)|(\\d{4,}${s}\\d+$)|(${s}\\d{1,2}$)|(\\d[\\s\\u00a0\\u202f]\\d{3}${s}\\d+$)|(\\d${millier}\\d{3}${s}\\d+$)`);
  };
  const cellules = raw.flatMap((r) => indices.map((j) => (typeof r?.[j] === "string" ? (r[j] as string).trim() : "")));
  const virgule = cellules.some((c) => preuve(",").test(c));
  const point = cellules.some((c) => preuve(".").test(c));
  return virgule === point ? undefined : virgule ? "," : ".";
}

export function parseBalanceRows(raw: unknown[][]): {
  headerFound: boolean;
  /** false : colonne Compte trouvée mais aucune colonne de montant (importer donnerait une balance à zéro). */
  montantsTrouves: boolean;
  rows: BalanceImportRow[];
} {
  let headerIndex = -1;
  let columns: Colonnes | null = null;

  for (let i = 0; i < Math.min(raw.length, 25) && !columns; i++) {
    const ligne = raw[i] ?? [];
    const simple = reperer(Array.from(ligne, normaliser));
    if (!simple) continue;
    columns = simple;
    headerIndex = i;
    const dessous = raw[i + 1] ?? [];
    const sousEntete = !String(dessous[simple.compte] ?? "").trim() && dessous.some((c) => /\b(debit|credit|debiteur|crediteur)s?\b/.test(normaliser(c)));
    const dessus = raw[i - 1] ?? [];
    if (sousEntete) {
      columns = reperer(fusionner(ligne, dessous)) ?? simple;
      headerIndex = i + 1;
    } else if (dessus.some((c) => GROUPE.test(normaliser(c)))) {
      columns = reperer(fusionner(dessus, ligne)) ?? simple;
    }
  }

  // Pas de titres reconnus : les colonnes sont déduites du contenu (numéro de compte, intitulé, puis montants dans l'ordre du modèle).
  const sansEntete = !columns;
  if (!columns) {
    const devine = devinerEntete(raw);
    columns = devine ? reperer(devine.map(normaliser)) : null;
    headerIndex = -1;
  }
  if (!columns) return { headerFound: false, montantsTrouves: false, rows: [] };
  const col = columns;
  const decimale = signeDecimal(raw.slice(headerIndex + 1), [...Object.values(col.debit), ...Object.values(col.credit), ...(col.soldeSigne === undefined ? [] : [col.soldeSigne])]);

  const rows: BalanceImportRow[] = [];
  for (let i = headerIndex + 1; i < raw.length; i++) {
    const row = raw[i] ?? [];
    const compte = String(row[col.compte] ?? "").trim();
    if (!compte || LIGNE_DE_TOTAL.test(normaliser(compte)) || (sansEntete && !EST_NUMERO_COMPTE.test(compte))) continue;

    const amountErrors: BalanceImportRow["amountErrors"] = {};
    const illisibles: Partial<Record<AmountField, string>> = {};
    const lire = (j: number | undefined, champ: AmountField) => {
      if (j === undefined) return 0;
      const parsed = parseBalanceAmount(row[j], decimale);
      if (parsed.ok) return parsed.value;
      illisibles[champ] = parsed.raw;
      amountErrors[champ] = `Montant ${champ === "debit" ? "Débit" : "Crédit"} invalide ou ambigu.`;
      return 0;
    };
    const montant = (champ: AmountField) => {
      const { mouvement, solde, ouverture } = col[champ];
      if (mouvement !== undefined) return lire(mouvement, champ) + (solde === undefined ? lire(ouverture, champ) : 0);
      return lire(solde ?? ouverture, champ);
    };
    let debit = montant("debit");
    let credit = montant("credit");
    // Le solde de clôture fait foi : si les mouvements ne le redonnent pas (à-nouveaux à part), on prend les colonnes de solde.
    if (col.debit.mouvement !== undefined && col.debit.solde !== undefined && col.credit.solde !== undefined) {
      const sd = lire(col.debit.solde, "debit");
      const sc = lire(col.credit.solde, "credit");
      if (Math.abs(debit - credit - (sd - sc)) > 0.0005) [debit, credit] = [sd, sc];
    }
    if (!Object.keys(col.debit).length && !Object.keys(col.credit).length && col.soldeSigne !== undefined) {
      const solde = lire(col.soldeSigne, "debit");
      [debit, credit] = [Math.max(solde, 0), Math.max(-solde, 0)];
    }

    rows.push({
      compte,
      libelle: col.libelle !== undefined ? String(row[col.libelle] ?? "").trim() : "",
      debit,
      credit,
      affectat: col.affectat !== undefined ? String(row[col.affectat] ?? "").trim() : "",
      sourceRow: i + 1,
      amountErrors,
      ...(illisibles.debit === undefined ? {} : { debitRaw: illisibles.debit }),
      ...(illisibles.credit === undefined ? {} : { creditRaw: illisibles.credit }),
    });
  }

  return { headerFound: true, montantsTrouves: aDesMontants(col), rows };
}

/** Classeur sans titres de colonnes : colonne du numéro de compte, intitulé (texte), puis colonnes de montants dans l'ordre. */
function devinerEntete(raw: unknown[][]): string[] | null {
  const estCompte = (v: unknown) => (typeof v === "number" ? Number.isInteger(v) && v >= 100 : EST_NUMERO_COMPTE.test(String(v ?? "").trim()));
  const positions = new Map<number, number>();
  for (const r of raw) {
    const j = (r ?? []).findIndex((v) => String(v ?? "").trim() !== "");
    if (j >= 0 && estCompte(r[j])) positions.set(j, (positions.get(j) ?? 0) + 1);
  }
  const [compte, nb] = [...positions.entries()].sort((a, b) => b[1] - a[1])[0] ?? [-1, 0];
  if (compte < 0 || nb < 2) return null;
  const donnees = raw.filter((r) => estCompte(r?.[compte]));
  const largeur = Math.max(...donnees.map((r) => r.length));
  const nombres = Array(largeur).fill(0);
  const textes = Array(largeur).fill(0);
  for (const r of donnees)
    for (let j = compte + 1; j < largeur; j++) {
      const v = r[j];
      if (typeof v === "number" || EST_MONTANT.test(String(v ?? "").trim())) nombres[j]++;
      else if (String(v ?? "").trim()) textes[j]++;
    }
  const entete: string[] = Array(largeur).fill("");
  entete[compte] = ATTRIBUTS_BALANCE[0];
  const libelle = textes.indexOf(Math.max(...textes));
  if (textes[libelle] > 0) entete[libelle] = ATTRIBUTS_BALANCE[1];
  const montants = nombres.map((n, j) => (n > 0 && n >= textes[j] && j !== libelle ? j : -1)).filter((j) => j >= 0);
  const roles = rolesMontants(montants.length);
  if (!roles) return null;
  montants.forEach((j, i) => (entete[j] = roles[i]));
  return entete;
}

/** Fichier texte (CSV, ou export texte nommé .xls) : ni classeur Excel binaire, ni XML/HTML. */
function texteDe(octets: Uint8Array): string | null {
  const encodage = octets[0] === 0xff && octets[1] === 0xfe ? "utf-16le" : octets[0] === 0xfe && octets[1] === 0xff ? "utf-16be" : null;
  if (encodage) return new TextDecoder(encodage).decode(octets);
  if ((octets[0] === 0x50 && octets[1] === 0x4b) || (octets[0] === 0xd0 && octets[1] === 0xcf) || octets.subarray(0, 4096).includes(0)) return null;
  let texte: string;
  try {
    texte = new TextDecoder("utf-8", { fatal: true }).decode(octets);
  } catch {
    texte = new TextDecoder("windows-1252").decode(octets);
  }
  return texte.trimStart().startsWith("<") ? null : texte;
}

/**
 * Classeur Excel ou CSV → balance. Un CSV est décodé ici et ses cellules restent du texte : laissée à la bibliothèque, « 1234,500 »
 * devenait 1 234 500. Toutes les feuilles sont essayées, la balance n'étant pas toujours la première.
 */
export function lireBalanceClasseur(XLSX: typeof import("xlsx"), tampon: ArrayBuffer) {
  const octets = new Uint8Array(tampon);
  const texte = texteDe(octets);
  let wb;
  if (texte === null) wb = XLSX.read(octets, { type: "array" });
  else {
    const lignes = texte.split(/\r?\n/);
    const entete = lignes.find((l) => /compte|cpte|code/i.test(l)) ?? lignes[0] ?? "";
    const FS = [";", "\t", ","].reduce((a, b) => (entete.split(b).length > entete.split(a).length ? b : a));
    wb = XLSX.read(texte, { type: "string", raw: true, FS });
  }
  const feuilles = wb.SheetNames.map((nom) => {
    const raw = XLSX.utils.sheet_to_json(wb.Sheets[nom], { header: 1, raw: true, defval: "" }) as unknown[][];
    return { raw, ...parseBalanceRows(raw) };
  });
  return feuilles.find((f) => f.montantsTrouves && f.rows.length > 0) ?? feuilles.find((f) => f.headerFound) ?? feuilles[0];
}

/** Message de refus : dit ce qui manque et, sans colonne Compte, montre les titres réellement lus. */
export function raisonDuRefus(lu: { headerFound: boolean; montantsTrouves: boolean }, raw: unknown[][]): string {
  if (lu.headerFound && !lu.montantsTrouves) return "Colonnes de montants introuvables — il faut « Débit » et « Crédit » (ou « Solde »).";
  if (lu.headerFound) return "Aucune ligne de compte sous les titres de colonnes.";
  const titres = raw.slice(0, 25).map((r) => (r ?? []).map((c) => String(c ?? "").trim()).filter(Boolean)).find((r) => r.length >= 3);
  return `Colonne « Compte » introuvable${titres ? ` — titres lus : ${titres.slice(0, 6).join(", ")}` : ""}.`;
}

/** Décalage vertical entre deux pages (points) : bien plus grand que la hauteur d'une page, pour que les pages se suivent sans se mêler. */
const DECALAGE_PAGE = 100_000;

/**
 * Balance exportée en PDF → lignes de cellules, comme une feuille Excel. Toutes les pages sont mises bout à bout avant de repérer les
 * colonnes : elles gardent la même position d'une page à l'autre, même sur une page sans en-tête. Les en-têtes répétés, sous-totaux et
 * pieds de page restent dans le tableau : `comptesSeulement` les écarte après lecture.
 */
export function tableauDeBalancePdf(pages: PdfTextItem[][]): string[][] {
  const items = pages.flatMap((page, i) => page.map((it) => ({ ...it, y: it.y - i * DECALAGE_PAGE })));
  return reconstruireTableau(items, { nombres: false }) as string[][];
}

/** Lignes dont le compte est un numéro (un PDF répète l'en-tête et ajoute « Total classe 1 », « Page 2 »…). */
export const comptesSeulement = (rows: BalanceImportRow[]) => rows.filter((r) => /^\d/.test(r.compte));
