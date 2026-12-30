import { toast } from "sonner";
import {
  controleSheet,
  downloadSectionPdf,
  downloadSingleSheetXlsx,
  exportClasseurExcel,
  exportClasseurPdf,
  financialSheet,
  fluxSheet,
  immoSheet,
  loadNotesSheet,
  registreSheet,
  sigSheet,
  syntheseSheet,
  tdrfSheet,
  type Aoa,
} from "@/lib/etatsFinanciers/exportClasseur";
import { ATTRIBUTS_BALANCE } from "@/lib/etatsFinanciers/importBalance";
import { exportToXlsx } from "@/lib/export";
import { printTable } from "@/lib/print";
import type { BalanceLigne } from "@/types";
import { resultatNet, ROWS_BILAN_ACTIF, ROWS_BILAN_PASSIF, ROWS_ETAT_RESULTAT } from "@/lib/etatsFinanciers/postes";
import type { Cloture } from "./useCloture";

/** Les feuilles de l'exercice, dans l'ordre de la liasse. */
export type CleFeuille = "actif" | "passif" | "resultat" | "flux" | "sig" | "tdrf" | "synthese" | "notes" | "immo" | "registre" | "controle";

export const NOM_FEUILLE: Record<CleFeuille, string> = {
  actif: "Bilan actif",
  passif: "Bilan passif",
  resultat: "État de résultat",
  flux: "Flux de trésorerie",
  sig: "Soldes intermédiaires de gestion",
  tdrf: "Tableau de détermination du résultat fiscal",
  synthese: "Synthèse AFFECTAT",
  notes: "Notes aux états financiers",
  immo: "Variation des immobilisations",
  registre: "Registre des immobilisations",
  controle: "Contrôles",
};

/** Noms d'onglet du classeur Excel existant (inchangés : les fichiers déjà envoyés aux clients gardent leurs onglets). */
const ONGLET: Record<CleFeuille, string> = {
  actif: "Bilan Actif",
  passif: "Bilan Passif",
  resultat: "Etat de résultat",
  sig: "SIG",
  synthese: "Synthèse AFFECTAT",
  immo: "TAB VAR Immob",
  registre: "Registre immobilisations",
  flux: "Flux",
  tdrf: "TDRF",
  controle: "Contrôle",
  notes: "Notes",
};
const AVEC_EN_TETES = new Set<CleFeuille>(["actif", "passif", "resultat", "synthese"]);

async function aoa(f: CleFeuille, c: Cloture): Promise<Aoa> {
  const p = c.postesParExercice;
  switch (f) {
    case "actif":
      return financialSheet(ROWS_BILAN_ACTIF, p, "Actif");
    case "passif":
      return financialSheet(ROWS_BILAN_PASSIF, p, "Capitaux propres et passifs", (ex) => {
        const x = p.find((e) => e.exercice === ex);
        return { resultat_exercice: x ? resultatNet(x.postes) : 0 };
      });
    case "resultat":
      return financialSheet(ROWS_ETAT_RESULTAT, p, "Etat de résultat");
    case "sig":
      return sigSheet(p);
    case "synthese":
      return syntheseSheet(p, c.grilleCodes);
    case "immo":
      return immoSheet(p, c.immoMouvements);
    case "registre":
      return registreSheet(p, c.biens, c.categories);
    case "flux":
      return fluxSheet(p, c.immoMouvements, c.financement);
    case "tdrf":
      return tdrfSheet(p, c.tdrfLignes, c.tdrfParametres);
    case "controle":
      return controleSheet(p, c.immoMouvements, c.financement, c.tdrfLignes, c.tdrfParametres);
    case "notes":
      return loadNotesSheet(c.societe?.id ?? "", c.societe?.raisonSociale ?? "", p);
  }
}

/** Une feuille en Excel ou en PDF (tous les exercices, comme le classeur). */
export async function exporterFeuille(f: CleFeuille, format: "xlsx" | "pdf", c: Cloture) {
  const nomSociete = c.societe?.raisonSociale ?? "Société";
  try {
    const t = await aoa(f, c);
    if (t.length === 0) {
      toast.info(`${NOM_FEUILLE[f]} : rien à exporter, aucune ligne saisie.`);
      return;
    }
    if (format === "xlsx") await downloadSingleSheetXlsx(t, ONGLET[f], nomSociete);
    else await downloadSectionPdf(t, ONGLET[f], nomSociete, AVEC_EN_TETES.has(f));
    toast.success(`${NOM_FEUILLE[f]} : export ${format === "xlsx" ? "Excel" : "PDF"}`);
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Export impossible");
  }
}

/** Tout le classeur (toutes les feuilles, tous les exercices). */
export async function exporterClasseur(format: "xlsx" | "pdf", c: Cloture) {
  if (!c.societe) return;
  try {
    await (format === "xlsx" ? exportClasseurExcel : exportClasseurPdf)(c.societe.id, c.societe.raisonSociale);
    toast.success(format === "xlsx" ? "Classeur exporté en Excel" : "Classeur enregistré en PDF");
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Export impossible");
  }
}

/** Soldes d'une ligne, côté débit ou crédit (modèle « Balance des comptes », Sage). */
export const soldeDebit = (l: BalanceLigne) => Math.max(l.debit - l.credit, 0);
export const soldeCredit = (l: BalanceLigne) => Math.max(l.credit - l.debit, 0);

const fmt3 = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/** La balance de l'exercice seule : Excel, PDF (avec totaux) ou impression, colonnes du modèle Sage. */
export async function exporterBalance(format: "xlsx" | "pdf" | "imprimer", c: Cloture) {
  const tri = [...c.lignes].sort((a, b) => a.compte.localeCompare(b.compte));
  const nomSociete = c.societe?.raisonSociale ?? "Société";
  const libelle = `Balance ${c.exercice ?? ""} — ${nomSociete}`;
  const fichier = libelle.replace(/[\\/:*?"<>|]/g, "").trim();
  const ecart = tri.reduce((t, l) => t + l.debit - l.credit, 0);
  if (format === "xlsx") {
    await exportToXlsx(fichier, tri, [
      { header: "Numéro de compte", value: (l) => l.compte },
      { header: "Intitulé des comptes", value: (l) => l.libelle },
      { header: "Mouvements Débit", value: (l) => l.debit || "" },
      { header: "Mouvements Crédit", value: (l) => l.credit || "" },
      { header: "Soldes Débit", value: (l) => soldeDebit(l) || "" },
      { header: "Soldes Crédit", value: (l) => soldeCredit(l) || "" },
      { header: "Affectat", value: (l) => l.affectat || "" },
    ], "Balance");
    return;
  }
  if (format === "imprimer") {
    printTable({
      title: libelle,
      subtitle: `Écart : ${fmt3(ecart)}`,
      rows: tri,
      columns: [
        { header: "Numéro de compte", value: (l) => l.compte },
        { header: "Intitulé des comptes", value: (l) => l.libelle },
        { header: "Mouvements Débit", value: (l) => (l.debit ? fmt3(l.debit) : ""), align: "right" },
        { header: "Mouvements Crédit", value: (l) => (l.credit ? fmt3(l.credit) : ""), align: "right" },
        { header: "Soldes Débit", value: (l) => (soldeDebit(l) ? fmt3(soldeDebit(l)) : ""), align: "right" },
        { header: "Soldes Crédit", value: (l) => (soldeCredit(l) ? fmt3(soldeCredit(l)) : ""), align: "right" },
        { header: "Affectat", value: (l) => l.affectat || "" },
      ],
    });
    return;
  }
  const somme = (f: (l: BalanceLigne) => number) => Math.round(tri.reduce((t, l) => t + (f(l) || 0), 0) * 1000) / 1000;
  try {
    const { downloadTablesPdf } = await import("@/lib/pdfTables");
    await downloadTablesPdf({
      title: `BALANCE ${c.exercice ?? ""}`.trim(),
      subtitle: `${nomSociete} · ${tri.length} comptes · Écart : ${fmt3(ecart)}`,
      sansCabinet: true,
      sheets: [
        {
          name: "Balance",
          headerRow: true,
          rows: [
            [...ATTRIBUTS_BALANCE, "Affectat"],
            ...tri.map((l) => [l.compte, l.libelle, l.debit || "", l.credit || "", soldeDebit(l) || "", soldeCredit(l) || "", l.affectat || ""]),
            ["TOTAL", "", somme((l) => l.debit), somme((l) => l.credit), somme(soldeDebit), somme(soldeCredit), ""],
          ],
        },
      ],
      fileName: fichier,
    });
  } catch {
    toast.error("PDF impossible");
  }
}
