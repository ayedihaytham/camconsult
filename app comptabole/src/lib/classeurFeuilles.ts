import type { PdfSheet } from "@/lib/pdfTables";

/** « 2026-10-19 » -> « 19/10/2026 » à partir des composantes UTC (SheetJS place les dates à minuit UTC). */
const jjmmaaaa = (d: Date) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;

/**
 * Un nombre tel que sa case l'affiche dans Excel (décimales, devise, pourcentage), écrit à la française : « 1,012,566.790 TND » devient
 * « 1 012 566,790 TND ». Un numéro de compte ou une année reste sans séparateur, comme dans le classeur.
 */
export function nombreAffiche(valeur: number, affiche: string | undefined): string {
  const w = (affiche ?? "").trim();
  // pas de texte lisible (colonne trop étroite, notation scientifique) : la valeur complète
  if (w === "" || /#|\dE[+-]\d/.test(w)) return String(Number(valeur.toPrecision(15))).replace(".", ",");
  return w.replace(/\d[\d,]*(\.\d+)?/g, (m) => m.replace(/,/g, " ").replace(".", ",")).replace(/\s+/g, " ");
}

/**
 * Toutes les feuilles non vides d'un classeur Excel, ligne par ligne. Les dates restent des dates (« 24/01/2026 », comme Excel les affiche) :
 * lues sans cette précaution, elles deviennent des numéros de série (46 024,000) dans le PDF ou le texte. Les nombres restent des nombres,
 * accompagnés de leur écriture dans Excel (`textes`). Les colonnes entièrement vides et les lignes vides du début et de la fin sont retirées :
 * une mise en forme étendue jusqu'à la 140e colonne donnait des centaines de pages.
 */
export async function feuillesDeClasseur(buf: ArrayBuffer | Uint8Array): Promise<PdfSheet[]> {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buf, { type: "array", cellDates: true, cellNF: true });
  const remplie = (v: unknown) => v != null && String(v).trim() !== "";
  return wb.SheetNames.flatMap((name) => {
    const ws = wb.Sheets[name];
    const debut = ws["!ref"] ? XLSX.utils.decode_range(ws["!ref"]).s : { r: 0, c: 0 };
    const textes: string[][] = [];
    const lues = (XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" }) as unknown[][]).map((ligne, i) =>
      ligne.map((v, j) => {
        const case_ = () => ws[XLSX.utils.encode_cell({ r: debut.r + i, c: debut.c + j })] as { w?: string; z?: string; v?: unknown } | undefined;
        const w = () => case_()?.w;
        if (typeof v === "number") (textes[i] ??= [])[j] = nombreAffiche(v, w());
        if (!(v instanceof Date)) return v as string | number;
        // texte tel qu'Excel l'affiche (format de la case), à défaut jj/mm/aaaa. La « date courte » (m/d/yy) suit les réglages de
        // l'ordinateur : reprise à l'américaine, le 2 janvier se lirait 1er février.
        const t = /^m{1,2}\/d{1,2}\/yy/i.test(String(case_()?.z ?? "")) ? "" : w();
        // la date de la case, pas celle de la ligne lue : cette dernière est décalée du fuseau (le 2 janvier devient le 1er à Tunis)
        const exacte = case_()?.v;
        return typeof t === "string" && t.trim() !== "" ? t : jjmmaaaa(exacte instanceof Date ? exacte : v);
      }),
    );
    const premiere = lues.findIndex((r) => r.some(remplie));
    if (premiere < 0) return [];
    let fin = lues.length;
    while (!lues[fin - 1].some(remplie)) fin--;
    const largeur = Math.max(...lues.map((r) => r.length));
    const colonnes = Array.from({ length: largeur }, (_, c) => c).filter((c) => lues.some((r) => remplie(r[c])));
    const rows = lues.slice(premiere, fin).map((r) => colonnes.map((c) => r[c] ?? ""));
    // la 1re ligne sert d'en-tête seulement si elle en a l'air : plusieurs intitulés, aucun montant
    const tete = rows[0].filter(remplie);
    const intitules = (r: (string | number)[]) => r.filter(remplie).length >= 2 && r.filter(remplie).every((v) => typeof v === "string");
    // Sous un titre, la ligne des intitulés (suivie de chiffres) est répétée avec lui sur chaque page du PDF : sans cela la page suivante
    // commence sur une ligne de chiffres, qu'une relecture prend pour des en-têtes.
    const entetes = rows.slice(0, 8).findIndex((r, i) => intitules(r) && (rows[i + 1] ?? []).some((v) => typeof v === "number"));
    return [{
      name,
      headerRow: tete.length >= 2 && tete.every((v) => typeof v === "string"),
      rows,
      textes: rows.map((_, i) => colonnes.map((c) => textes[premiere + i]?.[c] ?? "")),
      etalerLignesSeules: true,
      ...(entetes > 0 ? { lignesTete: entetes + 1 } : {}),
    }];
  });
}
