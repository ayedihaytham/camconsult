// Charte des PDF produits par le serveur, maquette AR « Capsule claire » (26), la même que src/lib/pdfModele.ts côté navigateur :
// capsule en tête (pastille encre, titre en Big Shoulders, petite ligne), tableaux à en-têtes pâles dans un cadre arrondi, page dans
// une pastille encre. Les polices sont lues dans dist/fonts/pdf (image de production) ou public/fonts/pdf (développement) ; sinon
// Helvetica. Toutes les mesures sont en millimètres.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ICI = dirname(fileURLToPath(import.meta.url));
export const ENCRE = [27, 33, 41];
export const VIF = [115, 137, 245];
export const GRIS = [95, 102, 114];
export const FILET = [228, 231, 236];
export const PALE = [244, 246, 249];
const FICHIERS = [
  ["familjen-grotesk-400.ttf", "FamiljenGrotesk", "normal"],
  ["familjen-grotesk-700.ttf", "FamiljenGrotesk", "bold"],
  ["big-shoulders-display-800.ttf", "BigShoulders", "bold"],
];

let polices;
function lirePolices() {
  if (polices !== undefined) return polices;
  const dossier = [join(ICI, "..", "dist", "fonts", "pdf"), join(ICI, "..", "public", "fonts", "pdf")].find((d) => existsSync(join(d, FICHIERS[0][0])));
  try {
    polices = dossier ? FICHIERS.map(([f]) => readFileSync(join(dossier, f)).toString("base64")) : null;
  } catch {
    polices = null;
  }
  return polices;
}

/** Ajoute les polices de l'application au document ; renvoie vrai si elles sont en place. */
export function chargerPolices(doc) {
  const p = lirePolices();
  if (!p) return false;
  try {
    FICHIERS.forEach(([f, famille, style], i) => {
      doc.addFileToVFS(f, p[i]);
      doc.addFont(f, famille, style);
    });
    return true;
  } catch {
    return false;
  }
}

export function police(doc, app, genre) {
  if (genre === "titre") doc.setFont(app ? "BigShoulders" : "helvetica", "bold");
  else doc.setFont(app ? "FamiljenGrotesk" : "helvetica", genre === "fort" ? "bold" : "normal");
}

/** La capsule en tête de page ; renvoie son bas. */
export function capsule(doc, app, x, y, largeur, titre, ligne) {
  const r = 6.3;
  const texteX = x + 2 + 2 * r + 3.5;
  const texteL = largeur - (texteX - x) - 5;
  police(doc, app, "titre");
  doc.setFontSize(20);
  const lt = doc.splitTextToSize(titre, texteL);
  police(doc, app, "texte");
  doc.setFontSize(7.5);
  const lp = ligne ? doc.splitTextToSize(ligne, texteL) : [];
  const hautTexte = lt.length * 6.7 + (lp.length ? 1 + lp.length * 3.2 : 0);
  const h = Math.max(2 * r + 4, hautTexte + 7.5);
  doc.setFillColor(...PALE).setDrawColor(...FILET).setLineWidth(0.26);
  doc.roundedRect(x, y, largeur, h, Math.min(h / 2, 7.8), Math.min(h / 2, 7.8), "FD");
  const cx = x + 2 + r;
  const cy = y + h / 2;
  doc.setFillColor(...ENCRE).circle(cx, cy, r, "F");
  const k = r / 16;
  doc.setDrawColor(...VIF).setLineWidth(1.3 * k);
  doc.roundedRect(cx - 5.5 * k, cy - 7 * k, 11 * k, 14 * k, 1.6 * k, 1.6 * k, "S");
  doc.line(cx - 3 * k, cy - k, cx + 3 * k, cy - k);
  doc.line(cx - 3 * k, cy + 2.6 * k, cx + 1.5 * k, cy + 2.6 * k);
  const haut = y + (h - hautTexte) / 2;
  police(doc, app, "titre");
  doc.setFontSize(20).setTextColor(...ENCRE);
  lt.forEach((l, i) => doc.text(l, texteX, haut + 5.6 + i * 6.7));
  if (lp.length) {
    police(doc, app, "texte");
    doc.setFontSize(7.5).setTextColor(...GRIS);
    lp.forEach((l, i) => doc.text(l, texteX, haut + lt.length * 6.7 + 3.3 + i * 3.2));
  }
  return y + h;
}

/** Options jspdf-autotable de la charte, avec le relevé des bornes pour le cadre arrondi. */
export function stylesTableau(app, cadres) {
  return {
    theme: "plain",
    styles: { font: app ? "FamiljenGrotesk" : "helvetica", fontSize: 7.5, cellPadding: { top: 1.6, bottom: 1.6, left: 2, right: 2 }, textColor: ENCRE, lineColor: FILET, lineWidth: { bottom: 0.18 } },
    headStyles: { fillColor: PALE, textColor: GRIS, fontStyle: "bold", lineWidth: 0 },
    didDrawCell: (d) => {
      const c = cadres.get(d.pageNumber);
      cadres.set(d.pageNumber, c ? { haut: Math.min(c.haut, d.cell.y), bas: Math.max(c.bas, d.cell.y + d.cell.height) } : { haut: d.cell.y, bas: d.cell.y + d.cell.height });
    },
  };
}

/** Dessine les cadres arrondis relevés, puis remet le document sur sa dernière page. */
export function cadrer(doc, cadres, marge) {
  const L = doc.internal.pageSize.getWidth();
  doc.setDrawColor(...FILET).setLineWidth(0.26);
  for (const [page, c] of cadres) {
    doc.setPage(page);
    doc.roundedRect(marge - 2, c.haut - 2, L - 2 * marge + 4, c.bas - c.haut + 4, 3.5, 3.5, "S");
  }
  cadres.clear();
  doc.setPage(doc.getNumberOfPages());
}

/** La pastille « Page x / y » au pied de chaque page. */
export function paginer(doc, app, marge) {
  const n = doc.getNumberOfPages();
  const L = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  for (let p = 1; p <= n; p++) {
    doc.setPage(p);
    const t = `Page ${p} / ${n}`;
    police(doc, app, "fort");
    doc.setFontSize(7.5);
    const l = doc.getTextWidth(t) + 6.4;
    doc.setFillColor(...ENCRE).roundedRect(L - marge - l, H - 11, l, 5.3, 2.65, 2.65, "F");
    doc.setTextColor(255, 255, 255).text(t, L - marge - l / 2, H - 7.4, { align: "center" });
  }
}
