import { montantCote } from "@/lib/coursStock";
import { download } from "@/lib/export";
import { changeDe, montantTndCote, quantiteEn, uniteCommune } from "@/lib/stockRecap";
import { feuilleRecapSociete, recapSociete, type RecapSociete } from "@/lib/stockRecapSociete";
import type { StockLigne, StockMouvement } from "@/types";
import type { useIdentiteCabinet } from "@/pages/conversions/useIdentiteCabinet";

/* Les exports du stock (docs/stock-fiches.md) : les lots en Excel ou CSV, une ligne par lot ; le récapitulatif en Excel du cabinet ou en PDF. */

const somme = (lignes: StockLigne[]) => {
  const unite = uniteCommune(lignes);
  return lignes.reduce((s, l) => s + quantiteEn(l, unite), 0);
};
const devise = (lignes: StockLigne[]) => lignes.reduce((s, l) => s + l.montantDevise, 0);
const produits = (lignes: StockLigne[]) => lignes.map((l) => l.designation).filter(Boolean).join(", ");

/** Les lots en Excel ou CSV : achat, vente, douane côte à côte ; les produits d'une facture agrégés en une ligne. */
export async function exporterLots(lots: StockMouvement[], societe: string, format: "xlsx" | "csv") {
  const XLSX = await import("xlsx");
  const entete = [
    "Nature", "N° mouvement", "Écart", "Unité de l'écart",
    "Achat: Date", "N° Facture", "Fournisseur", "Produits", "Quantité", "Unité", "Montant devise", "Devise", "Cours", "Montant TND", "Cours USD", "Montant USD",
    "Vente: Date", "N° Facture", "Client", "Produits", "Quantité", "Unité", "Montant devise", "Devise", "Cours", "Montant TND", "Cours USD", "Montant USD",
    "Douane: N° Déclaration", "Date", "Type de déclaration", "Taux de change", "Valeur en douane (TND)", "PTFN", "Exportateur", "Importateur",
    "Note",
  ];
  const lignes = lots.map((m) => [
    m.natureMarchandise, m.venteNumFacture, m.ecart, m.ecartUnite,
    m.achatDate ?? "", m.achatNumFacture, m.fournisseur, produits(m.achatLignes), somme(m.achatLignes), uniteCommune(m.achatLignes), devise(m.achatLignes), m.achatDevise, m.achatCours, montantTndCote(m.achatLignes, changeDe(m, "achat")), m.achatCoursUsd ?? 0, montantCote(m.achatLignes, m.achatCoursUsd, "USD"),
    m.venteDate ?? "", m.venteNumFacture, m.client, produits(m.venteLignes), somme(m.venteLignes), uniteCommune(m.venteLignes), devise(m.venteLignes), m.venteDevise, m.venteCours, montantTndCote(m.venteLignes, changeDe(m, "vente")), m.venteCoursUsd ?? 0, montantCote(m.venteLignes, m.venteCoursUsd, "USD"),
    m.douaneNumDeclaration, m.douaneDate ?? "", m.douaneTypeDeclaration, m.douaneTauxChange, m.douaneValeurTnd, m.douanePtfn, m.douaneExportateur, m.douaneImportateur,
    m.note,
  ]);
  const ws = XLSX.utils.aoa_to_sheet([entete, ...lignes]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Stock");
  XLSX.writeFile(wb, `Stock_${societe}.${format}`, { bookType: format });
}

/** Le récapitulatif des lots affichés, au modèle du cabinet (Excel) ou en PDF A3 paysage. */
export async function exporterRecap(
  lots: StockMouvement[],
  total: number,
  s: { nom: string; code: string } & Pick<ReturnType<typeof useIdentiteCabinet>, "logo" | "cabinet">,
  format: "xlsx" | "pdf",
  /** Vue « Récapitulatif » : les lignes affichées (filtres de colonnes et tri compris) et la douane affichée ou non. */
  vue?: { recap: RecapSociete; douane: boolean },
) {
  const recap = vue?.recap ?? recapSociete(lots);
  const base = `Recapitulatif-stock-${s.code}`;
  const titre = `Récapitulatif des lots, ${s.nom}`;
  const n = recap.lignes.length;
  const sousTitre = `${n} lot${n > 1 ? "s" : ""}${n < total ? ` sur ${total} (filtré)` : ""}, édité le ${new Date().toLocaleDateString("fr-FR")}`;
  const feuille = feuilleRecapSociete(recap, { douane: vue?.douane ?? true });
  if (format === "xlsx") {
    const { classeurExcelModele } = await import("@/lib/modeleExcelCabinet");
    const octets = await classeurExcelModele([feuille], { titre, sousTitre, cabinet: s.cabinet?.nom });
    download(new Blob([octets], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `${base}.xlsx`);
  } else {
    const { downloadTablesPdf } = await import("@/lib/pdfTables");
    await downloadTablesPdf({ title: titre, subtitle: sousTitre, sheets: [feuille], fileName: `${base}.pdf`, plain: true, orientation: "landscape", format: "a3", logo: s.logo, cabinet: s.cabinet });
  }
}
