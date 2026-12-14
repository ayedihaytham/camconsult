import { BORDEREAU_TYPE_LABELS, BORDEREAU_VOLET_LABELS, type Bordereau, type BordereauType } from "@/types";
import { totalBordereau } from "@/lib/bordereauxLiasse";

/** Classeur Excel des bordereaux affichés : une feuille par type, une ligne par effet, le total sous chaque bordereau. Faux si vide. */
export async function exporterBordereaux(list: Bordereau[]): Promise<boolean> {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  for (const t of Object.keys(BORDEREAU_TYPE_LABELS) as BordereauType[]) {
    const items = list.filter((b) => b.type === t);
    if (!items.length) continue;
    const aoa: (string | number)[][] = [["N° Bordereau", "Date", "Volet", "N° Ordre", "CHQ / Effet", "Tiers", "Montant", "Réf. facture", "Remarque", "Pointé"]];
    for (const b of items) {
      b.lignes.forEach((l, i) => {
        aoa.push([
          i === 0 ? b.numero : "",
          i === 0 ? (b.dateOperation ?? "") : "",
          i === 0 ? BORDEREAU_VOLET_LABELS[b.volet] : "",
          i + 1,
          l.cheque,
          l.tiers,
          Number(l.montant) || 0,
          l.facture,
          l.remarque,
          i === 0 ? (b.pointe ? "Oui" : "Non") : "",
        ]);
      });
      aoa.push(["", "", "", "", "", "TOTAL", totalBordereau(b), "", "", ""]);
      aoa.push([]);
    }
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [{ wch: 14 }, { wch: 12 }, { wch: 16 }, { wch: 9 }, { wch: 14 }, { wch: 28 }, { wch: 14 }, { wch: 18 }, { wch: 12 }, { wch: 8 }];
    XLSX.utils.book_append_sheet(wb, ws, BORDEREAU_TYPE_LABELS[t].slice(0, 31));
  }
  if (!wb.SheetNames.length) return false;
  XLSX.writeFile(wb, "Bordereaux_bancaires.xlsx");
  return true;
}
