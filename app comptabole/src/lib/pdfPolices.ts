// Polices de l'application dans les PDF (maquette AR, 26) : Familjen Grotesk pour le texte, Big Shoulders Display pour les titres et les
// grands montants. Les fichiers TTF (public/fonts/pdf, licence OFL) sont lus une fois, à la demande ; s'ils manquent (hors ligne, tests),
// le document garde Helvetica et reste complet.
import type { jsPDF as JsPDF } from "jspdf";

const FICHIERS = [
  { fichier: "familjen-grotesk-400.ttf", famille: "FamiljenGrotesk", style: "normal" },
  { fichier: "familjen-grotesk-700.ttf", famille: "FamiljenGrotesk", style: "bold" },
  { fichier: "big-shoulders-display-800.ttf", famille: "BigShoulders", style: "bold" },
] as const;

let lecture: Promise<string[] | null> | null = null;

function enBase64(octets: ArrayBuffer): string {
  const t = new Uint8Array(octets);
  let s = "";
  for (let i = 0; i < t.length; i += 0x8000) s += String.fromCharCode(...t.subarray(i, i + 0x8000));
  return btoa(s);
}

function lirePolices(origine: string): Promise<string[] | null> {
  lecture ??= Promise.all(
    FICHIERS.map(async ({ fichier }) => {
      const r = await fetch(`${origine}/fonts/pdf/${fichier}`);
      if (!r.ok) throw new Error(fichier);
      return enBase64(await r.arrayBuffer());
    }),
  ).catch(() => {
    lecture = null; // nouvel essai au prochain PDF
    return null;
  });
  return lecture;
}

const POLICES = new WeakSet<JsPDF>();

/** Ajoute les polices de l'application au document ; sans elles, Helvetica reste en place. */
export async function chargerPolicesPdf(doc: JsPDF, origine = ""): Promise<void> {
  const donnees = await lirePolices(origine);
  if (!donnees) return;
  try {
    FICHIERS.forEach(({ fichier, famille, style }, i) => {
      doc.addFileToVFS(fichier, donnees[i]);
      doc.addFont(fichier, famille, style);
    });
    POLICES.add(doc);
  } catch {
    // police refusée par jsPDF : Helvetica
  }
}

/** Vrai si le document a reçu les polices de l'application. */
export const aLesPolices = (doc: JsPDF) => POLICES.has(doc);

/** Famille du texte courant (pour jspdf-autotable). */
export const familleTexte = (doc: JsPDF) => (POLICES.has(doc) ? "FamiljenGrotesk" : "helvetica");

/** Choisit la police : « texte » (normal), « fort » (gras) ou « titre » (Big Shoulders, à défaut Helvetica gras). */
export function police(doc: JsPDF, genre: "texte" | "fort" | "titre"): void {
  const app = POLICES.has(doc);
  if (genre === "titre") doc.setFont(app ? "BigShoulders" : "helvetica", "bold");
  else doc.setFont(app ? "FamiljenGrotesk" : "helvetica", genre === "fort" ? "bold" : "normal");
}
