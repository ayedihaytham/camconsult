import type { FactureInput } from "@/store/suiviDevise";
import type { SuiviDeviseLot } from "@/types";

/**
 * Import Excel des factures d'une fiche du suivi client devise : la ligne d'en-tête est cherchée dans les dix premières lignes (Montant est
 * la seule colonne obligatoire), chaque ligne qui a un n° ou une quantité devient une facture, ajoutée à la fiche (jamais remplacée).
 */
const HEADER_KEYS: Record<string, keyof FactureInput> = {
  nfacture: "nFacture",
  numerofacture: "nFacture",
  facture: "nFacture",
  nsecondaire: "nSecondaire",
  numerosecondaire: "nSecondaire",
  datefacture: "dateFacture",
  date: "dateFacture",
  modepaiement: "modePaiement",
  modedepaiement: "modePaiement",
  designation: "designationProduit",
  designationproduit: "designationProduit",
  produit: "designationProduit",
  fournisseur: "fournisseur",
  fournisseurs: "fournisseur",
  qtt: "qteTonnes",
  qte: "qteTonnes",
  qtet: "qteTonnes",
  quantite: "qteTonnes",
  pu: "pu",
  prixunitaire: "pu",
  montant: "montantTotal",
  montanttotal: "montantTotal",
  lot: "lotId",
};

function normalize(s: string) {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function toNum(cell: unknown): number {
  if (typeof cell === "number") return Number.isFinite(cell) ? cell : 0;
  const s = String(cell ?? "").trim().replace(/\s/g, "").replace(",", ".");
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
}

function toDateStr(v: unknown): string | null {
  if (v instanceof Date) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, "0");
    const d = String(v.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const s = String(v ?? "").trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return null;
}

/** Cherche la ligne d'en-tête dans les 10 premières lignes du fichier
 * (Montant est la seule colonne vraiment obligatoire pour la reconnaître). */
export function lireFacturesClasseur(raw: unknown[][], lots: SuiviDeviseLot[]): FactureInput[] {
  let headerIdx = -1;
  let colMap: Partial<Record<keyof FactureInput, number>> = {};
  for (let i = 0; i < Math.min(raw.length, 10); i++) {
    const row = raw[i] ?? [];
    const map: Partial<Record<keyof FactureInput, number>> = {};
    row.forEach((cell, j) => {
      const key = HEADER_KEYS[normalize(String(cell ?? ""))];
      if (key) map[key] = j;
    });
    if (map.montantTotal !== undefined) {
      headerIdx = i;
      colMap = map;
      break;
    }
  }
  if (headerIdx === -1) return [];

  const lotByName = new Map(lots.map((l) => [normalize(l.libelle), l.id]));
  const cellAt = (row: unknown[], key: keyof FactureInput) =>
    colMap[key] !== undefined ? row[colMap[key] as number] : undefined;

  const out: FactureInput[] = [];
  for (let i = headerIdx + 1; i < raw.length; i++) {
    const row = raw[i] ?? [];
    const nFacture = String(cellAt(row, "nFacture") ?? "").trim();
    const qteTonnes = toNum(cellAt(row, "qteTonnes"));
    const pu = toNum(cellAt(row, "pu"));
    // Une vraie facture a un numéro ou une quantité — écarte les lignes vides,
    // les lignes « TOTAL » (montant seul) et les notes de bas de tableau.
    if (!nFacture && !qteTonnes) continue;
    // Montant = formule sans valeur en cache (fichier jamais rouvert dans
    // Excel) : retombe sur Qté × PU plutôt que d'importer 0.
    const montantLu = toNum(cellAt(row, "montantTotal"));
    const montantTotal = montantLu || Math.round(qteTonnes * pu * 1000) / 1000;
    const lotLabel = String(cellAt(row, "lotId") ?? "").trim();
    out.push({
      lotId: lotLabel ? (lotByName.get(normalize(lotLabel)) ?? null) : null,
      nFacture,
      nSecondaire: String(cellAt(row, "nSecondaire") ?? "").trim(),
      dateFacture: toDateStr(cellAt(row, "dateFacture")),
      modePaiement: String(cellAt(row, "modePaiement") ?? "").trim(),
      designationProduit: String(cellAt(row, "designationProduit") ?? "").trim(),
      fournisseur: String(cellAt(row, "fournisseur") ?? "").trim(),
      qteTonnes,
      pu,
      montantTotal,
      avoirMontant: null,
      avoirDate: null,
    });
  }
  return out;
}
