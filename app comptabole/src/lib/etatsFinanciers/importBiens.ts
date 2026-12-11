import { dateCalendrier } from "@/lib/dateBien";
import type { BulkBienInput } from "@/store/immobilisations";
import type { ImmoMasseCategorie } from "@/types";

/* Lecture d'un fichier de biens (Excel ou CSV) pour le registre des immobilisations : en-têtes reconnus, dates relues. */

const HEADER_KEYS: Record<string, keyof BulkBienInput> = {
  categorie: "categorieNom",
  "catégorie": "categorieNom",
  masse: "masse",
  libelle: "libelle",
  "libellé": "libelle",
  "date d'acquisition": "dateAcquisition",
  dateacquisition: "dateAcquisition",
  cout: "coutAcquisition",
  "coût": "coutAcquisition",
  "cout d'acquisition": "coutAcquisition",
  "coût d'acquisition": "coutAcquisition",
  taux: "taux",
};

function normalize(s: string) {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

function toNum(cell: unknown): number {
  if (typeof cell === "number") return Number.isFinite(cell) ? cell : 0;
  const s = String(cell ?? "").trim().replace(/\s/g, "").replace(",", ".");
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

/** `ignoreesDate` : lignes dont la catégorie est renseignée mais dont la date d'acquisition est absente, illisible ou inexistante
 * (chaque ligne comptée une seule fois). Les lignes sans catégorie (vides, totaux) ne sont pas comptées. */
export function parseRows(raw: unknown[][]): { biens: BulkBienInput[]; ignoreesDate: number } {
  let headerIdx = -1;
  let colMap: Partial<Record<keyof BulkBienInput, number>> = {};
  for (let i = 0; i < Math.min(raw.length, 10); i++) {
    const row = raw[i] ?? [];
    const map: Partial<Record<keyof BulkBienInput, number>> = {};
    row.forEach((cell, j) => {
      const key = HEADER_KEYS[normalize(String(cell ?? ""))];
      if (key) map[key] = j;
    });
    if (map.categorieNom !== undefined && map.dateAcquisition !== undefined) {
      headerIdx = i;
      colMap = map;
      break;
    }
  }
  if (headerIdx === -1) return { biens: [], ignoreesDate: 0 };

  const out: BulkBienInput[] = [];
  let ignoreesDate = 0;
  for (let i = headerIdx + 1; i < raw.length; i++) {
    const row = raw[i] ?? [];
    const categorieNom = String(row[colMap.categorieNom!] ?? "").trim();
    const dateAcquisition = dateCalendrier(row[colMap.dateAcquisition!]);
    if (!categorieNom) continue;
    if (!dateAcquisition) {
      ignoreesDate++;
      continue;
    }
    const masseRaw = normalize(String(colMap.masse !== undefined ? row[colMap.masse] : ""));
    const masse: ImmoMasseCategorie = masseRaw.startsWith("incorp") ? "incorporelle" : "corporelle";
    out.push({
      categorieNom,
      masse,
      libelle: colMap.libelle !== undefined ? String(row[colMap.libelle] ?? "").trim() : "",
      dateAcquisition,
      coutAcquisition: colMap.coutAcquisition !== undefined ? toNum(row[colMap.coutAcquisition]) : 0,
      taux: colMap.taux !== undefined ? toNum(row[colMap.taux]) : 0,
    });
  }
  return { biens: out, ignoreesDate };
}

export const messageIgnoreesDate = (n: number) => `${n} ligne(s) ignorée(s) : date d’acquisition invalide.`;
