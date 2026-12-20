import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { feuillesDeClasseur } from "@/lib/classeurFeuilles";
import { fichierConverti, type FormatSortie } from "@/lib/conversionSortie";
import { detailPourCopie, diagnostic, diagnostiquerErreurPdf, type DiagnosticConversion } from "@/lib/diagnosticConversion";
import { ecrituresDepuisReleve, texteEcritures } from "@/lib/ecrituresReleve";

/** Sans compte saisi, le compte de banque reste à renseigner (0), comme le compte de contrepartie : aucun compte n'est supposé par défaut. */
const COMPTE_A_RENSEIGNER = "0";
import { download } from "@/lib/export";
import { lireTamponClasseur, messageImport } from "@/lib/fichierImport";
import { lirePdfParOcr, relireMontantsParColonnes } from "@/lib/ocrPdf";
import { buildTablesPdf, type PdfSheet } from "@/lib/pdfTables";
import { ecartDeControle, feuillesDePdf, lireFichierPdf, nombreDeCaracteres, type ColonnesChoisies, type PdfTextItem } from "@/lib/pdfToTables";
import { detecterTableaux } from "@/lib/tableaux";
import { texteDepuisFeuilles } from "@/lib/texteBrut";
import { useIdentiteCabinet } from "@/pages/conversions/useIdentiteCabinet";

/*
 * Conversions, « l'établi » (docs/conversions-etabli.md) : un PDF devient un classeur, un classeur devient un PDF.
 * Tout se passe dans le navigateur ; aucun fichier n'est envoyé au serveur.
 */

/** Au-delà, la conversion locale devient pénible pour le navigateur. */
export const MAX_FICHIERS = 20;
export const pluriel = (n: number, mot: string, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;

type Etat = "cours" | "ok" | "erreur";

export interface FichierPdf {
  sorte: "pdf";
  id: string;
  ordre: number;
  file: File;
  name: string;
  baseName: string;
  status: Etat;
  detail: string;
  /** Texte positionné de chaque page : le tableau se recalcule quand un réglage change. */
  pages: PdfTextItem[][];
  pdfUrl: string | null;
  /** Lu par reconnaissance de caractères (PDF sans texte) : chaque chiffre est à vérifier. */
  ocr?: boolean;
  diagnostic?: DiagnosticConversion;
}

export interface FichierClasseur {
  sorte: "xls";
  id: string;
  ordre: number;
  file: File;
  name: string;
  baseName: string;
  status: Etat;
  detail: string;
  sheets: PdfSheet[];
  /** Tableaux repérés dans les feuilles (titres, adresses et mentions écartés). */
  tableaux: PdfSheet[];
  /** Tableaux ou feuilles écartés du PDF. */
  exclues: string[];
}

export type Fichier = FichierPdf | FichierClasseur;

export interface ReglagesPdf {
  tableauSeul: boolean;
  nombres: boolean;
  uneSeuleFeuille: boolean;
  modele: boolean;
  compte: string;
}
export interface ReglagesClasseur {
  seulementTableaux: boolean;
  modele: boolean;
}

const sorteDe = (f: File): "pdf" | "xls" | null => {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  return ext === "pdf" ? "pdf" : ext === "xlsx" || ext === "xls" ? "xls" : null;
};

/** Trie un dépôt : PDF d'un côté, classeurs de l'autre ; le reste est refusé, et au-delà de MAX_FICHIERS on s'arrête. */
export function trierDepot(liste: File[]): { pdf: File[]; xls: File[]; refuses: number; coupes: number } {
  const valides = liste.filter((f) => sorteDe(f));
  const retenus = valides.slice(0, MAX_FICHIERS);
  return {
    pdf: retenus.filter((f) => sorteDe(f) === "pdf"),
    xls: retenus.filter((f) => sorteDe(f) === "xls"),
    refuses: liste.length - valides.length,
    coupes: valides.length - retenus.length,
  };
}

/** Les tableaux de toutes les feuilles, nommés par leur titre (précédé de la feuille quand il y en a plusieurs) et uniques. */
function construireTableaux(sheets: PdfSheet[]): PdfSheet[] {
  const pris = new Set<string>();
  return sheets.flatMap((sheet) =>
    detecterTableaux(sheet.rows).map((t) => {
      const base = sheets.length > 1 ? `${sheet.name}, ${t.nom}` : t.nom;
      let nom = base;
      for (let i = 2; pris.has(nom); i++) nom = `${base} (${i})`;
      pris.add(nom);
      // Les nombres tels que le classeur les affiche, pour l'aperçu et le PDF.
      const textes = sheet.textes?.slice(t.debut, t.fin + 1).map((r) => t.colonnes.map((c) => r[c] ?? ""));
      return { name: nom, rows: t.rows, headerRow: true, textes };
    }),
  );
}

/** Ce qui peut aller dans le PDF : les tableaux repérés, ou les feuilles entières. */
export const unitesClasseur = (i: FichierClasseur, seulementTableaux: boolean) => (seulementTableaux && i.tableaux.length > 0 ? i.tableaux : i.sheets);
export const retenuesClasseur = (i: FichierClasseur, seulementTableaux: boolean) => unitesClasseur(i, seulementTableaux).filter((s) => !i.exclues.includes(s.name));

let compteur = 0;
const prochain = () => ++compteur;

/** L'établi : les fichiers déposés, leurs réglages et leurs téléchargements. */
export function useConversions() {
  const [fichiers, setFichiers] = useState<Fichier[]>([]);
  const [reglagesPdf, setReglagesPdf] = useState<ReglagesPdf>({ tableauSeul: true, nombres: true, uneSeuleFeuille: false, modele: true, compte: "" });
  // Tout le classeur est converti ; « les tableaux » reste un choix (sans les titres, adresses ni mentions autour).
  const [reglagesClasseur, setReglagesClasseur] = useState<ReglagesClasseur>({ seulementTableaux: false, modele: true });
  /** Colonnes indiquées à la main, par PDF (relevé dont l'en-tête n'est pas reconnu). */
  const [colonnes, setColonnes] = useState<Record<string, ColonnesChoisies>>({});
  const [ouvert, setOuvert] = useState<string | null>(null);
  const { logo, cabinet } = useIdentiteCabinet();
  const identite = useMemo(() => ({ logo, cabinet }), [logo, cabinet]);

  // Les adresses temporaires des PDF d'origine vivent tant que la page est ouverte.
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const liste = urls.current;
    return () => liste.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const maj = useCallback((id: string, patch: Partial<Fichier>) => setFichiers((prev) => prev.map((f) => (f.id === id ? ({ ...f, ...patch } as Fichier) : f))), []);

  async function lirePdf(n: FichierPdf): Promise<Partial<FichierPdf>> {
    try {
      const pages = await lireFichierPdf(n.file);
      if (nombreDeCaracteres(pages) > 0) {
        const pdfUrl = URL.createObjectURL(n.file);
        urls.current.push(pdfUrl);
        return { status: "ok", pages, pdfUrl, detail: `${pluriel(pages.length, "page")} lue${pages.length > 1 ? "s" : ""}` };
      }
      // PDF sans texte (scan, photo) : lu par reconnaissance de caractères au lieu d'être refusé.
      maj(n.id, { detail: "PDF sans texte : lecture par reconnaissance de caractères…" });
      const lues = await lirePdfParOcr(n.file, { onProgression: ({ page, pages: total }) => maj(n.id, { detail: `Reconnaissance de caractères : page ${page} sur ${total}…` }) });
      if (nombreDeCaracteres(lues) === 0) {
        const d = {
          ...diagnostic("scanne"),
          resume: "Aucun texte reconnu sur ce scan",
          cause: "La reconnaissance de caractères n'a trouvé aucun texte exploitable : image trop floue, trop sombre ou de travers.",
          solutions: ["Refaire le scan à plat, bien éclairé et net, puis le déposer à nouveau.", "Demander à l'émetteur le PDF d'origine (il se convertit sans erreur)."],
        };
        return { status: "erreur", detail: d.resume, diagnostic: d };
      }
      // Totaux du relevé faux : les colonnes de montants sont relues seules ; la relecture n'est gardée que si elle réduit l'écart.
      let finales = lues;
      const avant = ecartDeControle(lues);
      if (avant !== null && avant > 0.005) {
        maj(n.id, { detail: "Totaux du relevé non confirmés : relecture des colonnes de montants…" });
        try {
          const relues = await relireMontantsParColonnes(n.file, lues, { onProgression: ({ page, pages: total }) => maj(n.id, { detail: `Relecture des montants : page ${page} sur ${total}…` }) });
          const apres = ecartDeControle(relues);
          if (apres !== null && apres < avant) finales = relues;
        } catch {
          // La première lecture reste valable : le contrôle montrera l'écart.
        }
      }
      const pdfUrl = URL.createObjectURL(n.file);
      urls.current.push(pdfUrl);
      return { status: "ok", pages: finales, pdfUrl, ocr: true, detail: `${pluriel(finales.length, "page")} lue${finales.length > 1 ? "s" : ""} par reconnaissance de caractères, à vérifier` };
    } catch (erreur) {
      const d = diagnostiquerErreurPdf(erreur);
      return { status: "erreur", detail: d.resume, diagnostic: d };
    }
  }

  async function lireClasseur(n: FichierClasseur): Promise<Partial<FichierClasseur>> {
    try {
      const sheets = await feuillesDeClasseur(await lireTamponClasseur(n.file, { formats: ["xlsx", "xls"] }));
      if (sheets.length === 0) return { status: "erreur", detail: "Classeur vide" };
      const tableaux = construireTableaux(sheets);
      return {
        status: "ok",
        sheets,
        tableaux,
        detail: tableaux.length > 0 ? `${pluriel(tableaux.length, "tableau", "tableaux")} dans ${pluriel(sheets.length, "feuille")}` : `${pluriel(sheets.length, "feuille")}, aucun tableau repéré`,
      };
    } catch (err) {
      return { status: "erreur", detail: messageImport(err, "Classeur illisible : un export Excel (.xlsx) est attendu") };
    }
  }

  /** Dépose des fichiers : chacun devient une fiche, lue l'une après l'autre ; la première lue s'ouvre. */
  async function deposer(liste: File[]) {
    const { pdf, xls, refuses, coupes } = trierDepot(liste);
    if (refuses > 0) toast.error(`${pluriel(refuses, "fichier")} laissé${refuses > 1 ? "s" : ""} de côté : seuls les PDF et les classeurs Excel se convertissent`);
    if (coupes > 0) toast.error(`${MAX_FICHIERS} fichiers au plus à la fois : les ${coupes} derniers sont laissés de côté`);
    const nouveaux: Fichier[] = [
      ...pdf.map((file): FichierPdf => ({ sorte: "pdf", id: crypto.randomUUID(), ordre: prochain(), file, name: file.name, baseName: file.name.replace(/\.pdf$/i, ""), status: "cours", detail: "Lecture du PDF…", pages: [], pdfUrl: null })),
      ...xls.map((file): FichierClasseur => ({ sorte: "xls", id: crypto.randomUUID(), ordre: prochain(), file, name: file.name, baseName: file.name.replace(/\.xlsx?$/i, ""), status: "cours", detail: "Lecture du classeur…", sheets: [], tableaux: [], exclues: [] })),
    ];
    if (nouveaux.length === 0) return;
    setFichiers((prev) => [...nouveaux, ...prev]);
    let premier: string | null = null;
    let echecs = 0;
    for (const n of nouveaux) {
      const resultat = n.sorte === "pdf" ? await lirePdf(n) : await lireClasseur(n);
      if (resultat.status === "ok") premier ??= n.id;
      else echecs++;
      maj(n.id, resultat);
    }
    if (premier) setOuvert(premier);
    if (echecs > 0) toast.error(`${pluriel(echecs, "fichier")} non converti${echecs > 1 ? "s" : ""} : la raison est sur sa fiche`);
  }

  function retirer(id: string) {
    setFichiers((prev) => prev.filter((f) => f.id !== id));
    setOuvert((o) => (o === id ? null : o));
  }
  function reessayer(f: Fichier) {
    retirer(f.id);
    void deposer([f.file]);
  }
  function vider() {
    setFichiers([]);
    setOuvert(null);
  }
  function basculerTableau(f: FichierClasseur, nom: string) {
    maj(f.id, { exclues: f.exclues.includes(nom) ? f.exclues.filter((n) => n !== nom) : [...f.exclues, nom] });
  }

  /* PDF → Excel */
  const optionsPdf = (f: FichierPdf, tableauSeul = reglagesPdf.tableauSeul) => ({ nombres: reglagesPdf.nombres, uneSeuleFeuille: reglagesPdf.uneSeuleFeuille, tableauSeul, harmoniserLibelles: f.ocr, colonnes: colonnes[f.id] });
  const feuillesPdf = (f: FichierPdf) => feuillesDePdf(f.pages, optionsPdf(f));
  const ecrituresPdf = (f: FichierPdf) => {
    const feuille = feuillesDePdf(f.pages, optionsPdf(f, true))[0];
    return feuille ? ecrituresDepuisReleve(feuille.rows, reglagesPdf.compte.trim() || COMPTE_A_RENSEIGNER) : null;
  };

  async function telechargerPdf(f: FichierPdf, format: FormatSortie | "ecritures") {
    if (format === "ecritures") {
      const lignes = ecrituresPdf(f);
      if (!lignes) return void toast.error("Aucun mouvement bancaire reconnu : le fichier d'écritures n'a pas pu être créé");
      return download(new Blob([texteEcritures(lignes)], { type: "text/plain;charset=utf-8" }), `${f.baseName}-ecritures.txt`);
    }
    if (format === "txt") {
      // Le texte brut reprend tout le contenu lu, pas seulement les tableaux.
      const tout = feuillesDePdf(f.pages, { ...optionsPdf(f), tableauSeul: false });
      if (tout.length === 0) return void toast.error("Aucun texte à enregistrer");
      return download(new Blob([texteDepuisFeuilles(tout)], { type: "text/plain;charset=utf-8" }), `${f.baseName}.txt`);
    }
    const feuilles = feuillesPdf(f);
    if (feuilles.length === 0) return void toast.error("Aucun tableau à enregistrer");
    try {
      const { blob, nom } = await fichierConverti(format, feuilles, f.baseName, format === "xlsx" ? { modele: reglagesPdf.modele, identite } : { identite, unite: reglagesPdf.tableauSeul ? "tableau" : "feuille" });
      download(blob, nom);
    } catch {
      toast.error(format === "xlsx" ? "L'Excel n'a pas pu être créé" : "Le PDF n'a pas pu être créé");
    }
  }

  /* Classeur → PDF */
  const pdfDeClasseurs = useCallback(
    async (entrees: FichierClasseur[]) => {
      const multi = entrees.length > 1;
      const sheets = entrees.flatMap((e) => retenuesClasseur(e, reglagesClasseur.seulementTableaux).map((s) => ({ ...s, name: multi ? `${e.baseName}, ${s.name}` : s.name })));
      if (sheets.length === 0) return null;
      return buildTablesPdf({
        title: multi ? "Conversions regroupées" : entrees[0].baseName,
        subtitle: `${pluriel(sheets.length, reglagesClasseur.seulementTableaux ? "tableau" : "feuille", reglagesClasseur.seulementTableaux ? "tableaux" : "feuilles")}, converti le ${new Date().toLocaleDateString("fr-FR")}`,
        enchainer: true,
        sheets,
        // Au-delà de 14 colonnes, le A4 tasse les nombres : A3.
        format: sheets.some((sh) => sh.rows.some((r) => r.length > 14)) ? "a3" : "a4",
        fileName: `${multi ? "conversions" : entrees[0].baseName}.pdf`,
        plain: true,
        logo,
        cabinet,
        mention: "Document converti",
      });
    },
    [reglagesClasseur.seulementTableaux, logo, cabinet],
  );

  async function telechargerClasseur(f: FichierClasseur, format: FormatSortie) {
    const feuilles = retenuesClasseur(f, reglagesClasseur.seulementTableaux);
    if (feuilles.length === 0) return void toast.error("Rien à convertir : gardez au moins un tableau");
    if (format === "txt") return download(new Blob([texteDepuisFeuilles(feuilles)], { type: "text/plain;charset=utf-8" }), `${f.baseName}.txt`);
    try {
      if (format === "pdf") {
        const doc = await pdfDeClasseurs([f]);
        doc?.save(`${f.baseName}.pdf`);
      } else {
        const { blob, nom } = await fichierConverti("xlsx", feuilles, f.baseName, { modele: reglagesClasseur.modele, identite });
        download(blob, nom);
      }
    } catch {
      toast.error(format === "pdf" ? "Le PDF n'a pas pu être créé" : "L'Excel n'a pas pu être créé");
    }
  }

  /** Téléchargement groupé (comme app comptabole) : chaque fichier prêt dans son format naturel, ou tout en Excel, en PDF ou en texte brut. */
  async function toutTelecharger(quoi: "naturel" | FormatSortie) {
    for (const f of fichiers) {
      if (f.status !== "ok") continue;
      if (f.sorte === "pdf") await telechargerPdf(f, quoi === "naturel" ? "xlsx" : quoi);
      else if (retenuesClasseur(f, reglagesClasseur.seulementTableaux).length > 0) await telechargerClasseur(f, quoi === "naturel" ? "pdf" : quoi);
    }
  }

  async function copierDetail(f: FichierPdf) {
    if (!f.diagnostic) return;
    try {
      await navigator.clipboard.writeText(detailPourCopie(f.name, f.file.size, f.diagnostic));
      toast.success("Détail du problème copié");
    } catch {
      toast.error("Copie impossible : sélectionnez le texte à la main");
    }
  }

  return {
    fichiers,
    ouvert,
    setOuvert,
    deposer,
    retirer,
    reessayer,
    vider,
    reglagesPdf,
    setReglagesPdf,
    reglagesClasseur,
    setReglagesClasseur,
    colonnes,
    setColonnes,
    basculerTableau,
    feuillesPdf,
    ecrituresPdf,
    telechargerPdf,
    pdfDeClasseurs,
    telechargerClasseur,
    toutTelecharger,
    copierDetail,
  };
}

export type Etabli = ReturnType<typeof useConversions>;
