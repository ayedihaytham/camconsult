import { useEffect, useMemo, useRef, useState } from "react";
import { CONVERSIONS_MOCK_ACTIF, fichiersPdfDemo } from "@/mocks/conversions"; // [mock]
import { FlaskConical } from "lucide-react"; // [mock]
import { toast } from "sonner";
import { CheckCircle2, ChevronDown, Copy, Download, FileSpreadsheet, FileText, LoaderCircle, RotateCcw, TriangleAlert, X } from "lucide-react";
import { LedgerSheet } from "@/components/ledger/LedgerSheet";
import { LedgerSegmented } from "@/components/ledger/LedgerSegmented";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { download } from "@/lib/export";
import { fichierConverti, type FormatSortie } from "@/lib/conversionSortie";
import { COMPTE_BANQUE, ecrituresDepuisReleve, texteEcritures } from "@/lib/ecrituresReleve";
import {
  modeDePdf,
  type ColonnesChoisies,
  feuillesDePdf,
  lireFichierPdf,
  nombreDeCaracteres,
  type PdfTextItem,
} from "@/lib/pdfToTables";
import { texteDepuisFeuilles } from "@/lib/texteBrut";
import { detailPourCopie, diagnostic, diagnostiquerErreurPdf, type DiagnosticConversion } from "@/lib/diagnosticConversion";
import { lirePdfParOcr, relireMontantsParColonnes } from "@/lib/ocrPdf";
import { cn } from "@/lib/utils";
import { TelechargerTout } from "./TelechargerTout";
import { EtapeEntete } from "./EtapeEntete";
import { ZoneDepot } from "./ZoneDepot";
import { ColonnesDialog } from "./ColonnesDialog";
import { useIdentiteCabinet } from "./useIdentiteCabinet";
import type { StatsConversion } from "./types";

type Mode = "pdf" | "both" | "xls";

interface PdfItem {
  id: string;
  file: File;
  name: string;
  baseName: string;
  status: "cours" | "ok" | "erreur";
  detail: string;
  /** Texte positionné de chaque page : permet de recalculer le tableau quand une option change. */
  pages: PdfTextItem[][];
  pdfUrl: string | null;
  /** Texte lu par reconnaissance de caractères (PDF sans texte) : chaque chiffre doit être vérifié. */
  ocr?: boolean;
  /** Cause et solutions quand le fichier n'a pas pu être converti. */
  diagnostic?: DiagnosticConversion;
}

const PARAMETRES_APERCU = "#navpanes=0&view=FitH";
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
/** Formats du téléchargement groupé de ce sens : l'Excel d'abord, puis le PDF et le texte brut. */
const FORMATS_PDF_VERS_EXCEL: { valeur: FormatSortie; nom: string }[] = [{ valeur: "xlsx", nom: "Excel" }, { valeur: "pdf", nom: "PDF" }, { valeur: "txt", nom: "Texte brut (.txt)" }];

/** Somme des écarts du contrôle de relevé (0 = les totaux du relevé tombent juste) ; null si le document n'imprime pas de totaux à comparer. */
function ecartDeControle(pages: PdfTextItem[][]): number | null {
  const controle = feuillesDePdf(pages, { tableauSeul: true, nombres: true, harmoniserLibelles: true }).find((f) => f.name === "Contrôle");
  return controle ? controle.rows.slice(1).reduce((somme, ligne) => somme + Math.abs(Number(ligne[3]) || 0), 0) : null;
}

/** Conversion PDF vers Excel ou texte : lecture du texte du PDF dans le navigateur, reconstruction des lignes et
 * colonnes d'après la position du texte, puis export .xlsx ou .txt. Un PDF scanné (image) n'a pas de texte : il
 * est refusé avec un message clair plutôt que converti en classeur vide. */
export function PdfVersExcel({ onStats }: { onStats: (s: StatsConversion) => void }) {
  const [items, setItems] = useState<PdfItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeSheet, setActiveSheet] = useState(0);
  const [mode, setMode] = useState<Mode>("both");
  const [nombres, setNombres] = useState(true);
  const [uneSeuleFeuille, setUneSeuleFeuille] = useState(false);
  const [tableauSeul, setTableauSeul] = useState(true);
  const [compte, setCompte] = useState(COMPTE_BANQUE);
  const [modele, setModele] = useState(true);
  /** Colonnes indiquées à la main, par fichier (relevé dont l'en-tête n'est pas reconnu). */
  const [colonnesParId, setColonnesParId] = useState<Record<string, ColonnesChoisies>>({});
  const [colonnesOuvert, setColonnesOuvert] = useState(false);
  const [formatGroupe, setFormatGroupe] = useState<FormatSortie>("xlsx");
  /** Fichiers en erreur dont le détail du problème est replié (il est ouvert par défaut). */
  const [replies, setReplies] = useState<string[]>([]);
  const { logo, cabinet } = useIdentiteCabinet();
  const occupe = items.some((i) => i.status === "cours");

  // Les adresses temporaires des PDF d'origine vivent tant que la page est ouverte, puis sont libérées.
  const urlsRef = useRef<string[]>([]);
  useEffect(() => {
    const urls = urlsRef.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  useEffect(() => {
    const ok = items.filter((i) => i.status === "ok");
    onStats({ fichiers: items.length, convertis: ok.length, erreurs: items.filter((i) => i.status === "erreur").length, elements: ok.reduce((n, i) => n + i.pages.length, 0), libelleElements: "Pages lues" });
  }, [items, onStats]);

  const options = useMemo(() => ({ nombres, uneSeuleFeuille, tableauSeul }), [nombres, uneSeuleFeuille, tableauSeul]);
  const active = items.find((i) => i.id === activeId && i.status === "ok") ?? null;
  const optionsPour = (item: PdfItem) => ({ ...options, harmoniserLibelles: item.ocr, colonnes: colonnesParId[item.id] });
  const colonnesActive = active ? colonnesParId[active.id] : undefined;
  const feuilles = useMemo(() => (active ? feuillesDePdf(active.pages, { ...options, harmoniserLibelles: active.ocr, colonnes: colonnesActive }) : []), [active, options, colonnesActive]);
  /** Contrôle du relevé (feuille « Contrôle ») : les totaux calculés comparés à ceux que le relevé imprime. */
  const controle = feuilles.find((f) => f.name === "Contrôle") ?? null;
  const feuille = feuilles[Math.min(activeSheet, Math.max(0, feuilles.length - 1))] ?? null;

  /** Version texte du relevé converti : les écritures (deux lignes par mouvement), recalculée quand le tableau ou le compte change. */
  const ecritures = useMemo(() => (tableauSeul && feuilles[0] ? ecrituresDepuisReleve(feuilles[0].rows, compte.trim() || COMPTE_BANQUE) : null), [tableauSeul, feuilles, compte]);
  const ecrituresTexte = useMemo(() => (ecritures ? texteEcritures(ecritures) : null), [ecritures]);

  async function convertir(fichiers: File[]) {
    const nouveaux: PdfItem[] = fichiers.map((file) => ({
      id: crypto.randomUUID(), file, name: file.name, baseName: file.name.replace(/\.pdf$/i, ""), status: "cours", detail: "Lecture du PDF…", pages: [], pdfUrl: null,
    }));
    setItems((prev) => [...nouveaux, ...prev]);
    let premier: string | null = null;
    let echecs = 0;
    for (const n of nouveaux) {
      let maj: Partial<PdfItem>;
      try {
        const pages = await lireFichierPdf(n.file);
        if (nombreDeCaracteres(pages) === 0) {
          // PDF sans texte (scan, photo) : il est lu par reconnaissance de caractères au lieu d'être refusé.
          setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, detail: "PDF sans texte : lecture par reconnaissance de caractères…" } : i)));
          const lues = await lirePdfParOcr(n.file, { onProgression: ({ page, pages: total }) => setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, detail: `Reconnaissance de caractères : page ${page} sur ${total}…` } : i))) });
          if (nombreDeCaracteres(lues) === 0) {
            const d = { ...diagnostic("scanne"), resume: "Aucun texte reconnu sur ce scan", cause: "La reconnaissance de caractères n'a trouvé aucun texte exploitable : image trop floue, trop sombre ou de travers.", solutions: ["Refaire le scan à plat, bien éclairé et net, puis le déposer à nouveau.", "Demander à l'émetteur le PDF d'origine (il se convertit sans erreur)."] };
            maj = { status: "erreur", detail: d.resume, diagnostic: d };
          } else {
            // Relevé dont les totaux ne tombent pas juste : les colonnes Débit et Crédit sont relues seules (chiffres uniquement) ; la relecture n'est gardée que si elle réduit l'écart.
            let finales = lues;
            const avant = ecartDeControle(lues);
            if (avant !== null && avant > 0.005) {
              setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, detail: "Totaux du relevé non confirmés : relecture des colonnes de montants…" } : i)));
              try {
                const relues = await relireMontantsParColonnes(n.file, lues, { onProgression: ({ page, pages: total }) => setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, detail: `Relecture des montants : page ${page} sur ${total}…` } : i))) });
                const apres = ecartDeControle(relues);
                if (apres !== null && apres < avant) finales = relues;
              } catch {
                // La première lecture reste valable : le contrôle affichera l'écart.
              }
            }
            const pdfUrl = URL.createObjectURL(n.file);
            urlsRef.current.push(pdfUrl);
            maj = { status: "ok", pages: finales, pdfUrl, ocr: true, detail: `${pluriel(finales.length, "page")} lue${finales.length > 1 ? "s" : ""} par reconnaissance de caractères — à vérifier` };
          }
        } else {
          const pdfUrl = URL.createObjectURL(n.file);
          urlsRef.current.push(pdfUrl);
          maj = { status: "ok", pages, pdfUrl, detail: `${pluriel(pages.length, "page")} lue${pages.length > 1 ? "s" : ""}` };
        }
      } catch (erreur) {
        const d = diagnostiquerErreurPdf(erreur);
        maj = { status: "erreur", detail: d.resume, diagnostic: d };
      }
      if (maj.status === "ok") premier ??= n.id;
      else echecs++;
      setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, ...maj } : i)));
    }
    if (premier) {
      setActiveId(premier);
      setActiveSheet(0);
    }
    if (echecs > 0) toast.error(`${pluriel(echecs, "fichier")} non converti${echecs > 1 ? "s" : ""} : le problème est détaillé dans la file de conversion`);
  }

  async function copierDetail(item: PdfItem) {
    if (!item.diagnostic) return;
    try {
      await navigator.clipboard.writeText(detailPourCopie(item.name, item.file.size, item.diagnostic));
      toast.success("Détail du problème copié");
    } catch {
      toast.error("Copie impossible : sélectionnez le texte à la main");
    }
  }

  function reessayer(item: PdfItem) {
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    void convertir([item.file]);
  }

  function retirer(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    if (activeId === id) setActiveId(null);
  }

  async function telecharger(item: PdfItem) {
    const f = feuillesDePdf(item.pages, optionsPour(item));
    if (f.length === 0) {
      toast.error("Aucun tableau à enregistrer");
      return;
    }
    try {
      const { blob, nom } = await fichierConverti("xlsx", f, item.baseName, { modele, identite: { logo, cabinet } });
      download(blob, nom);
    } catch {
      toast.error("Excel impossible");
    }
  }

  /** Texte brut du PDF : tout le contenu lu (pas seulement les mouvements bancaires), colonnes séparées par une tabulation. */
  function telechargerTexte(item: PdfItem) {
    const f = feuillesDePdf(item.pages, { ...options, tableauSeul: false });
    if (f.length === 0) {
      toast.error("Aucun texte à enregistrer");
      return;
    }
    download(new Blob([texteDepuisFeuilles(f)], { type: "text/plain;charset=utf-8" }), `${item.baseName}.txt`);
  }

  /** Le même contenu (tableaux, ou document entier) mis en page en PDF aux couleurs du cabinet. */
  async function telechargerPdf(item: PdfItem) {
    const f = feuillesDePdf(item.pages, optionsPour(item));
    if (f.length === 0) {
      toast.error("Aucun tableau à enregistrer");
      return;
    }
    try {
      const { blob, nom } = await fichierConverti("pdf", f, item.baseName, { identite: { logo, cabinet }, unite: tableauSeul ? "tableau" : "feuille" });
      download(blob, nom);
    } catch {
      toast.error("Le PDF n'a pas pu être créé");
    }
  }

  async function telechargerFormat(item: PdfItem, format: FormatSortie) {
    if (format === "xlsx") await telecharger(item);
    else if (format === "pdf") await telechargerPdf(item);
    else telechargerTexte(item);
  }

  async function toutTelecharger() {
    for (const p of items.filter((i) => i.status === "ok")) await telechargerFormat(p, formatGroupe);
  }

  function telechargerEcritures(item: PdfItem) {
    const f = feuillesDePdf(item.pages, { ...optionsPour(item), tableauSeul: true });
    const lignes = f[0] ? ecrituresDepuisReleve(f[0].rows, compte.trim() || COMPTE_BANQUE) : null;
    if (!lignes) {
      toast.error("Aucun mouvement bancaire reconnu : le fichier d'écritures n'a pas pu être créé");
      return;
    }
    download(new Blob([texteEcritures(lignes)], { type: "text/plain;charset=utf-8" }), `${item.baseName}-ecritures.txt`);
  }

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-stretch">
      <div className="grid min-w-0 gap-4 lg:grid-rows-[auto_1fr]">
        <LedgerSheet>
          <EtapeEntete numero={1} titre="Déposer les fichiers" aide="Tous les PDF sont acceptés : le texte est lu directement, et un PDF scanné ou photographié est lu par reconnaissance de caractères (à vérifier)." />
          <div className="p-[18px]">
            <ZoneDepot accept=".pdf,application/pdf" extensions={["pdf"]} types=".pdf" compact={items.length > 0} occupe={occupe} libelleOccupe="Lecture en cours…" onFiles={(f) => void convertir(f)} />
            {/* [mock] Fichiers fictifs pour tester (développement seulement). */}
            {CONVERSIONS_MOCK_ACTIF && items.length === 0 && (
              <button type="button" disabled={occupe} onClick={() => void fichiersPdfDemo().then((f) => convertir(f))} className="mt-3 inline-flex h-9 items-center gap-2 rounded-[10px] border border-dashed border-[#CBD5E1] bg-white px-3.5 text-[13px] font-semibold text-[#0D2142] hover:border-[#B8862F] hover:bg-[#FFFBF2] disabled:opacity-50">
                <FlaskConical className="size-4 text-[#B8862F]" aria-hidden="true" />
                Fichiers de démonstration
              </button>
            )}
          </div>
        {items.length > 0 && (
          <div className="conv-file border-t border-border">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-[18px] py-3">
              <h2 className="text-[0.86rem] font-bold text-foreground">File de conversion <span className="font-normal text-muted-foreground">· {items.length}</span></h2>
            </div>
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li key={item.id}>
                  <div
                    role={item.status === "ok" ? "button" : undefined}
                    tabIndex={item.status === "ok" ? 0 : undefined}
                    onClick={() => { if (item.status === "ok") { setActiveId(item.id); setActiveSheet(0); } }}
                    onKeyDown={(e) => { if (item.status === "ok" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setActiveId(item.id); setActiveSheet(0); } }}
                    className={cn("flex flex-wrap items-center gap-3 border-l-4 px-[18px] py-2.5", item.status === "ok" ? "cursor-pointer border-l-success hover:bg-accent/10" : item.status === "erreur" ? "border-l-destructive" : "border-l-accent", activeId === item.id && "bg-accent/15")}
                  >
                    {item.status === "ok" ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" /> : item.status === "erreur" ? <TriangleAlert className="h-4 w-4 shrink-0 text-destructive" aria-hidden="true" /> : <LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{item.name}</p>
                      <p className={cn("text-xs", item.status === "erreur" ? "text-destructive" : item.ocr ? "font-medium text-foreground" : "text-muted-foreground")}>{item.detail}</p>
                    </div>
                    {item.status === "ok" && (
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); telechargerEcritures(item); }}>
                          <FileText className="h-3.5 w-3.5" /> Écritures (.txt)
                        </Button>
                        <Button type="button" variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); telechargerTexte(item); }}>
                          <FileText className="h-3.5 w-3.5" /> Texte brut (.txt)
                        </Button>
                        <Button type="button" variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); void telechargerPdf(item); }}>
                          <Download className="h-3.5 w-3.5" /> Télécharger le PDF
                        </Button>
                        <Button type="button" variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); void telecharger(item); }}>
                          <FileSpreadsheet className="h-3.5 w-3.5" /> Télécharger l'Excel
                        </Button>
                      </div>
                    )}
                    {item.status === "erreur" && item.diagnostic && (
                      <Button type="button" variant="ghost" size="sm" aria-expanded={!replies.includes(item.id)} onClick={(e) => { e.stopPropagation(); setReplies((r) => (r.includes(item.id) ? r.filter((x) => x !== item.id) : [...r, item.id])); }}>
                        {replies.includes(item.id) ? "Voir le problème" : "Masquer le problème"}
                        <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", !replies.includes(item.id) && "rotate-180")} aria-hidden="true" />
                      </Button>
                    )}
                    {item.status === "erreur" && (
                      <Button type="button" variant="outline" size="sm" onClick={(e) => { e.stopPropagation(); reessayer(item); }}>
                        <RotateCcw className="h-3.5 w-3.5" /> Réessayer
                      </Button>
                    )}
                    <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Retirer ${item.name}`} onClick={(e) => { e.stopPropagation(); retirer(item.id); }}>
                      <X className="h-4 w-4" />
                    </Button>
                    {item.status === "erreur" && item.diagnostic && !replies.includes(item.id) && (
                      <div className="grid basis-full gap-3 rounded-lg border border-destructive/25 bg-destructive/5 p-3 text-xs sm:ml-7 sm:basis-[calc(100%-1.75rem)]" onClick={(e) => e.stopPropagation()}>
                        <div>
                          <p className="font-semibold text-foreground">Cause</p>
                          <p className="mt-0.5 text-muted-foreground">{item.diagnostic.cause}</p>
                        </div>
                        <div>
                          <p className="font-semibold text-foreground">Que faire</p>
                          <ol className="mt-0.5 list-decimal space-y-1 pl-4 text-muted-foreground">{item.diagnostic.solutions.map((solution) => <li key={solution}>{solution}</li>)}</ol>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" variant="outline" size="sm" onClick={() => void copierDetail(item)}>
                            <Copy className="h-3.5 w-3.5" /> Copier le détail
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        </LedgerSheet>

        <LedgerSheet>
          <EtapeEntete numero={2} titre="Options de l'Excel" aide="Ce qui est repris dans le classeur produit." />
          <div className="grid gap-4 p-[18px] text-sm">
            <label className="flex cursor-pointer items-start gap-2.5">
              <Checkbox checked={tableauSeul} onCheckedChange={(c) => setTableauSeul(Boolean(c))} className="mt-0.5" />
              <span>Tableaux seulement<span className="block text-xs text-muted-foreground">Seul le nécessaire est converti : les lignes du tableau (mouvements d'un relevé, balance, état). Titres, adresses, en-têtes et pieds de page sont écartés.</span></span>
            </label>
            {active && tableauSeul && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Button type="button" variant="outline" size="sm" onClick={() => setColonnesOuvert(true)}>
                  Indiquer les colonnes
                </Button>
                {colonnesActive ? (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setColonnesParId((c) => Object.fromEntries(Object.entries(c).filter(([id]) => id !== active.id)))}>
                    Revenir à la lecture automatique
                  </Button>
                ) : (
                  <span className="text-muted-foreground">Une colonne mal rangée ou un en-tête non reconnu ? Indiquez ce que contient chaque colonne.</span>
                )}
              </div>
            )}
            <label className="flex cursor-pointer items-start gap-2.5">
              <Checkbox checked={nombres} onCheckedChange={(c) => setNombres(Boolean(c))} className="mt-0.5" />
              <span>Convertir les montants en nombres<span className="block text-xs text-muted-foreground">Sinon, ils restent du texte tel qu'imprimé.</span></span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5">
              <Checkbox checked={uneSeuleFeuille} onCheckedChange={(c) => setUneSeuleFeuille(Boolean(c))} className="mt-0.5" />
              <span>Toutes les pages dans une seule feuille<span className="block text-xs text-muted-foreground">Sinon, une feuille par page du PDF.</span></span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5">
              <Checkbox checked={modele} onCheckedChange={(c) => setModele(Boolean(c))} className="mt-0.5" />
              <span>Modèle du cabinet<span className="block text-xs text-muted-foreground">Titre, bandeau d'en-têtes bleu, lignes alternées, dates et montants formatés, comme les tableaux de Collecte. Décochez pour un classeur simple dont les données commencent en A1.</span></span>
            </label>
            <label className="flex flex-wrap items-center justify-between gap-2">
              <span>Compte de banque <span className="block text-xs text-muted-foreground">Utilisé par le fichier d'écritures (.txt).</span></span>
              <Input value={compte} onChange={(e) => setCompte(e.target.value)} className="h-8 w-36 text-sm" inputMode="numeric" />
            </label>
          </div>
        </LedgerSheet>
      </div>

      <div className="min-w-0 lg:self-stretch">
      <LedgerSheet data-tour="conversions-results" className="min-w-0 lg:h-full">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-[#FBF8F1] px-[18px] py-3">
          <div className="flex items-center gap-3"><span className="conv-etape__num" aria-hidden="true">3</span><h2 className="conv-etape__titre">Aperçu</h2></div>
          <div role="group" aria-label="Mode d'aperçu" className="conv-seg">{[{ value: "pdf", label: "PDF" }, { value: "both", label: "Côte à côte" }, { value: "xls", label: "Excel" }].map((o) => <button key={o.value} type="button" aria-pressed={mode === o.value} onClick={() => setMode(o.value as Mode)}>{o.label}</button>)}</div>
        </div>
        {active && (
          <div className="flex flex-wrap items-center gap-2 border-b border-border bg-[#FBF8F1] px-[18px] py-2.5" role="group" aria-label="Télécharger le fichier affiché">
            <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Télécharger</span>
            <Button type="button" variant="outline" size="sm" aria-label="Télécharger l'Excel affiché" onClick={() => void telecharger(active)}>
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
            </Button>
            <Button type="button" variant="outline" size="sm" aria-label="Télécharger le PDF affiché" onClick={() => void telechargerPdf(active)}>
              <Download className="h-3.5 w-3.5" /> PDF
            </Button>
            <Button type="button" variant="outline" size="sm" aria-label="Télécharger les écritures affichées" onClick={() => telechargerEcritures(active)}>
              <FileText className="h-3.5 w-3.5" /> Écritures (.txt)
            </Button>
            <Button type="button" variant="outline" size="sm" aria-label="Télécharger le texte brut affiché" onClick={() => telechargerTexte(active)}>
              <FileText className="h-3.5 w-3.5" /> Texte brut (.txt)
            </Button>
          </div>
        )}
        {active && feuille ? (
          <>
            {controle && (
              <div className={cn("mx-[18px] mt-3 rounded-lg border px-3 py-2 text-xs", controle.rows.slice(1).every((l) => l[4] === "OK") ? "border-success/40 bg-success/10 text-foreground" : "border-destructive/30 bg-destructive/5 text-destructive")} role="status">
                <p className="font-semibold">{controle.rows.slice(1).every((l) => l[4] === "OK") ? "Relevé contrôlé : les totaux calculés sont exactement ceux du relevé" : "Les totaux calculés ne sont pas ceux du relevé : vérifiez les lignes concernées"}</p>
                <ul className="mt-1 space-y-0.5 text-foreground">
                  {controle.rows.slice(1).map((l) => String(l[0]).startsWith("Lignes dont") ? (
                    <li key={String(l[0])}>{String(l[0])} : {Number(l[1]) === 0 ? "aucune ✓" : `${Number(l[1])} à vérifier`}</li>
                  ) : (
                    <li key={String(l[0])}>{String(l[0])} : {Number(l[1]).toLocaleString("fr-FR", { minimumFractionDigits: 3 })} {String(l[0]).startsWith("Ligne ") ? "attendu" : "calculé"}, {Number(l[2]).toLocaleString("fr-FR", { minimumFractionDigits: 3 })} {String(l[0]).startsWith("Ligne ") ? "lu" : "au relevé"}{l[4] === "OK" ? " ✓" : ` — écart ${Number(l[3]).toLocaleString("fr-FR", { minimumFractionDigits: 3 })}`}</li>
                  ))}
                </ul>
              </div>
            )}
            {!controle && tableauSeul && modeDePdf(active.pages, options) === "mouvements" && (
              <p className="mx-[18px] mt-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs font-medium text-foreground" role="alert">
                Non vérifiable : ce relevé n'imprime ni totaux, ni solde de départ et final, ni colonne « Solde ». Les lignes sont lues, mais aucune preuve ne confirme les montants : comparez au PDF avant de les utiliser.
              </p>
            )}
            {active.ocr && (controle && controle.rows.slice(1).every((l) => l[4] === "OK") ? (
              <p className="mx-[18px] mt-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-foreground" role="status">
                Texte lu par reconnaissance de caractères : les montants sont confirmés par les totaux et le solde du relevé. Relisez seulement les libellés.
              </p>
            ) : (
              <p className="mx-[18px] mt-3 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs font-medium text-foreground" role="alert">
                Texte lu par reconnaissance de caractères : une erreur de lecture est possible (un 5 lu comme un 6). Comparez chaque montant avec le PDF avant de l'utiliser.
              </p>
            ))}
            {tableauSeul && modeDePdf(active.pages, options) === "complet" && (
              <p className="mx-[18px] mt-3 rounded-lg border border-destructive/30 px-3 py-2 text-xs font-medium text-destructive" role="alert">
                Aucun tableau reconnu dans ce document : il est converti en entier. Décochez « Tableaux seulement » si c'est voulu.
              </p>
            )}
            {feuilles.length > 1 && (
              <div className="px-[18px] pt-3">
                <LedgerSegmented value={String(activeSheet)} onChange={(v) => setActiveSheet(Number(v))} options={feuilles.map((f, i) => ({ value: String(i), label: f.name }))} ariaLabel="Choisir une feuille" />
              </div>
            )}
            <div className={cn("grid gap-3 p-[18px]", mode === "both" && "xl:grid-cols-2")}>
              {mode !== "xls" && (
                <div className="min-w-0">
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Aperçu PDF</p>
                  <iframe src={active.pdfUrl ? `${active.pdfUrl}${PARAMETRES_APERCU}` : undefined} title="Aperçu PDF" className="h-[560px] w-full rounded-lg border border-border bg-muted" />
                </div>
              )}
              {mode !== "pdf" && (
                <div className="min-w-0">
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Aperçu Excel — {pluriel(feuille.rows.length, "ligne")}</p>
                  <div className="max-h-[560px] overflow-auto rounded-lg border border-border">
                    <table className="w-full border-collapse text-xs">
                      <tbody>
                        {feuille.rows.map((row, ri) => (
                          <tr key={ri}>
                            {row.map((cell, ci) => (
                              <td key={ci} className={cn("whitespace-nowrap border border-border px-2 py-1", typeof cell === "number" && "text-right tabular-nums",)}>
                                {typeof cell === "number" ? cell.toLocaleString("fr-FR", { maximumFractionDigits: 6 }) : String(cell ?? "")}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
            {ecrituresTexte && (
              <div className="border-t border-border p-[18px]">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Fichier .txt des écritures — {(ecritures?.length ?? 0) / 2} mouvements, deux lignes chacun
                </p>
                <pre aria-label="Aperçu du fichier texte" className="max-h-[320px] overflow-auto rounded-lg border border-border bg-secondary/30 p-3 font-mono text-[0.7rem] [tab-size:6]">
                  {ecrituresTexte}
                </pre>
              </div>
            )}
          </>
        ) : (
          <p className="p-8 text-center text-sm text-muted-foreground">Ajoutez un fichier, puis cliquez sur sa ligne pour voir l'aperçu.</p>
        )}
      </LedgerSheet>
      </div>
      {items.length > 0 && (
        <LedgerSheet className="conv-pied lg:col-span-2">
          <div className="flex flex-wrap items-center gap-3 px-[18px] py-3.5">
            <div className="min-w-0 flex-1 basis-48">
              <p className="text-sm font-bold text-primary">{items.filter((i) => i.status === "ok").length} fichier{items.filter((i) => i.status === "ok").length > 1 ? "s" : ""} prêt{items.filter((i) => i.status === "ok").length > 1 ? "s" : ""}</p>
              <p className="text-xs text-muted-foreground">{items.length} dans la file · format du téléchargement groupé</p>
            </div>
            <TelechargerTout
            formats={FORMATS_PDF_VERS_EXCEL}
            valeur={formatGroupe}
            onValeur={setFormatGroupe}
            onTelecharger={() => void toutTelecharger()}
            disabled={items.filter((i) => i.status === "ok").length < 2}
            title={items.filter((i) => i.status === "ok").length < 2 ? "Disponible à partir de deux fichiers convertis" : "Télécharge chaque fichier dans le format choisi"}
            />
            <Button type="button" variant="ghost" size="sm" onClick={() => { setItems([]); setActiveId(null); }}>Vider la liste</Button>
          </div>
        </LedgerSheet>
      )}

      {active && (
        <ColonnesDialog open={colonnesOuvert} onOpenChange={setColonnesOuvert} pages={active.pages} onValider={(choix) => setColonnesParId((c) => ({ ...c, [active.id]: choix }))} />
      )}
    </div>
  );
}
