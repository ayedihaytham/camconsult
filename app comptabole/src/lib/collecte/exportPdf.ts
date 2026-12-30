// Vrai fichier PDF (téléchargé, sans passer par l'impression), maquette AR « Capsule claire » (26) comme les autres PDF : capsule en tête,
// tableau dans un cadre arrondi, en-têtes pâles, ligne de total en bande encre. Module chargé à la demande (jsPDF est lourd).
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { lireLogoSociete } from "../logoSociete";
import { identiteCabinetPdf } from "../pdfIdentite";
import { BLEU, BLEU_FONCE, BLEU_PALE, ENCRE, ENTETE_COURANT, FILET, MARGE, dessinerEntete, dessinerPages } from "../pdfModele";
import { chargerPolicesPdf, familleTexte } from "../pdfPolices";
import type { SectionReport } from "./exportXlsx";

async function construirePdf(rep: SectionReport, societeId: string) {
  // Tableaux larges (7 colonnes et plus) : paysage, sinon portrait.
  const doc = new jsPDF({
    orientation: rep.header.length >= 7 ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
  });
  await chargerPolicesPdf(doc);
  // En tête, le logo de la société, ou rien tant qu'elle n'en a pas ; au pied, la seule numérotation des pages.
  const [{ cabinet }, logo] = await Promise.all([identiteCabinetPdf(), lireLogoSociete(societeId)]);
  const modele = { titre: rep.title, sousTitre: rep.subtitle, logo, sansLogo: !logo, cabinet, mention: "Collecte de pièces", piedNumeroSeul: true };
  const debut = dessinerEntete(doc, modele);

  const dernier = rep.rows.length - 1;
  const cadres = new Map<number, { haut: number; bas: number }>();
  autoTable(doc, {
    startY: debut,
    margin: { top: ENTETE_COURANT, left: MARGE, right: MARGE, bottom: MARGE + 24 },
    head: [rep.header],
    body: rep.rows.length ? rep.rows : [[{ content: "Aucune ligne saisie.", colSpan: rep.header.length }]],
    theme: "plain",
    styles: { font: familleTexte(doc), fontSize: 8, cellPadding: 4, lineColor: FILET, lineWidth: { bottom: 0.5 }, textColor: ENCRE },
    headStyles: { fillColor: BLEU_PALE, textColor: BLEU_FONCE, fontStyle: "bold", fontSize: 7.5, valign: "bottom", lineWidth: 0 },
    columnStyles: Object.fromEntries(rep.align.map((a, i) => [i, { halign: a }])),
    didParseCell: (d) => {
      if (d.section === "head") d.cell.styles.halign = rep.align[d.column.index] ?? "left";
      if (rep.totalRow && d.section === "body" && d.row.index === dernier) {
        d.cell.styles.fontStyle = "bold";
        d.cell.styles.fillColor = BLEU_PALE;
        d.cell.styles.textColor = BLEU_FONCE;
        d.cell.styles.lineColor = BLEU;
      }
    },
    didDrawCell: (d) => {
      const c = cadres.get(d.pageNumber);
      cadres.set(d.pageNumber, c ? { haut: Math.min(c.haut, d.cell.y), bas: Math.max(c.bas, d.cell.y + d.cell.height) } : { haut: d.cell.y, bas: d.cell.y + d.cell.height });
    },
  });
  doc.setDrawColor(...FILET).setLineWidth(0.75);
  for (const [page, c] of cadres) {
    doc.setPage(page);
    doc.roundedRect(MARGE - 6, c.haut - 6, doc.internal.pageSize.getWidth() - 2 * MARGE + 12, c.bas - c.haut + 12, 10, 10, "S");
  }

  dessinerPages(doc, modele);
  return doc;
}

export async function downloadReportPdf(rep: SectionReport, societeId: string): Promise<void> {
  const doc = await construirePdf(rep, societeId);
  doc.save(`${rep.fileBase}.pdf`);
}

/** Le même PDF, sous forme d'URL de données, pour l'afficher avant de le télécharger. */
export async function apercuReportPdf(rep: SectionReport, societeId: string): Promise<string> {
  const doc = await construirePdf(rep, societeId);
  const brut = doc.output("datauristring");
  return `data:application/pdf;base64,${brut.slice(brut.indexOf("base64,") + 7)}`;
}
