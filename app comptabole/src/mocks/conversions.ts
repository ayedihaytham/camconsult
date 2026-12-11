/**
 * Fichiers FICTIFS de la page « Conversions » — pour tester la conversion sans avoir de vrais documents sous la main.
 *
 * Disponibles en développement seulement (jamais dans un build de production) : un bouton « Fichiers de démonstration »
 * apparaît sous la zone de dépôt. Les fichiers sont fabriqués dans le navigateur puis passent par la même conversion
 * que des fichiers déposés : rien n'est envoyé au serveur.
 * Suppression définitive : effacer ce fichier et les lignes marquées « [mock] » dans src/pages/conversions/etabli/EtabliPage.tsx.
 */
import type { PdfCell } from "@/lib/pdfTables";

export const CONVERSIONS_MOCK_ACTIF: boolean = import.meta.env.DEV;

const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];

const BALANCE: PdfCell[][] = [
  ["Compte", "Intitulé", "Débit", "Crédit", "Solde"],
  ["101000", "Capital social", 0, 50000, -50000],
  ["164000", "Emprunts bancaires", 0, 120000, -120000],
  ["215000", "Installations techniques", 86500, 0, 86500],
  ["311000", "Stock de matières premières", 42300.5, 0, 42300.5],
  ["401000", "Fournisseurs", 18250, 61420.75, -43170.75],
  ["411000", "Clients", 97840.2, 35210, 62630.2],
  ["436700", "TVA à reverser", 0, 14980.4, -14980.4],
  ["512000", "Banque BIAT", 154320.8, 128765.3, 25555.5],
  ["531000", "Caisse", 4200, 3120.5, 1079.5],
  ["601000", "Achats de matières", 212450, 0, 212450],
  ["641000", "Salaires", 96300, 0, 96300],
  ["701000", "Ventes de produits finis", 0, 298764.55, -298764.55],
];

const STOCK: PdfCell[][] = [
  ["Lot", "Marchandise", "Quantité achetée", "Quantité vendue", "Reste", "Devise", "Cours"],
  ["VT-2026-017", "Coton écru 160 g", 30000, 30000, 0, "USD", 2.991],
  ["LOT-TEX-108", "Fil coton peigné 30/1", 1600, 1400, 200, "EUR", 3.315],
  ["LOT-TEX-094", "Tissu denim stretch 12 oz", 2500, 2500, 0, "EUR", 3.308],
  ["EXP-AG-301", "Bouteilles verre 750 ml + bouchons", 5000, 5000, 0, "EUR", 3.31],
  ["EXP-AG-318", "Huile d'olive extra vierge (fûts)", 1200, 900, 300, "USD", 3.004],
];

const HONORAIRES: PdfCell[][] = [
  ["Mois", "Déclaré (DT)", "Honoraires (DT)", "Règlements (DT)", "Solde (DT)"],
  ...MOIS.slice(0, 10).map((m, i): PdfCell[] => {
    const declare = 1320 + i * 85;
    const honoraire = 80 + (i % 3) * 20;
    const regle = i < 8 ? declare + honoraire : 0;
    return [m, declare, honoraire, regle, declare + honoraire - regle];
  }),
];

/** Deux classeurs Excel fictifs (plusieurs feuilles), pour « Excel vers PDF ». */
export async function fichiersExcelDemo(): Promise<File[]> {
  const XLSX = await import("xlsx");
  const classeur = (feuilles: [string, PdfCell[][]][]) => {
    const wb = XLSX.utils.book_new();
    for (const [nom, lignes] of feuilles) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lignes), nom);
    return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
  };
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  return [
    new File([classeur([["Balance", BALANCE], ["Honoraires", HONORAIRES]])], "Demo_Balance_2026.xlsx", { type }),
    new File([classeur([["Stock", STOCK]])], "Demo_Etat_stock_2026.xlsx", { type }),
  ];
}

/** Deux PDF fictifs contenant des tableaux de texte, pour « PDF vers Excel ». */
export async function fichiersPdfDemo(): Promise<File[]> {
  const { buildTablesPdf } = await import("@/lib/pdfTables");
  const pdf = async (titre: string, nom: string, lignes: PdfCell[][]) => {
    const doc = await buildTablesPdf({ title: titre, sheets: [{ name: nom, rows: lignes, headerRow: true }], fileName: nom, plain: true, entete: false });
    return doc.output("blob");
  };
  return [
    new File([await pdf("Balance générale (démonstration)", "Balance", BALANCE)], "Demo_Balance_2026.pdf", { type: "application/pdf" }),
    new File([await pdf("État du stock (démonstration)", "Stock", STOCK)], "Demo_Etat_stock_2026.pdf", { type: "application/pdf" }),
  ];
}
