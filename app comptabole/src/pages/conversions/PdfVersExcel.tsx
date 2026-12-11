import { useEffect, useMemo, useRef, useState } from "react";
import { CONVERSIONS_MOCK_ACTIF, fichiersPdfDemo } from "@/mocks/conversions"; // [mock]
import { toast } from "sonner";
import { CheckCircle2, ChevronDown, Columns2, Copy, Download, FileSpreadsheet, FileText, LoaderCircle, Printer, RotateCcw, TriangleAlert, Upload, X } from "lucide-react";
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
import { ZoneDepot } from "./ZoneDepot";
import { ConversionVide, ID_ENTREE_FICHIERS } from "./ConversionVide";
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
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? (mot.endsWith("au") ? "x" : "s") : ""}`;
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
export function PdfVersExcel({ onStats, demandeDemo = 0, demandeVider = 0 }: { onStats: (s: StatsConversion) => void; /** Incrémenté par le bouton « Démonstration » de la page. */ demandeDemo?: number; /** Incrémenté par le bouton « Vider » de la page. */ demandeVider?: number }) {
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
  const apercuPdf = useRef<HTMLIFrameElement>(null);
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

  // [mock] Fichiers fictifs de démonstration (développement seulement).
  function chargerDemo() {
    if (!CONVERSIONS_MOCK_ACTIF || occupe) return;
    void fichiersPdfDemo().then((f) => convertir(f));
  }
  const derniereDemande = useRef(demandeDemo);
  useEffect(() => {
    if (demandeDemo === derniereDemande.current) return;
    derniereDemande.current = demandeDemo;
    chargerDemo();
    // chargerDemo change à chaque rendu : seule la demande compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demandeDemo]);

  // « Vider » de la barre de la page : la file est remise à zéro.
  const derniereVidange = useRef(demandeVider);
  useEffect(() => {
    if (demandeVider === derniereVidange.current) return;
    derniereVidange.current = demandeVider;
    setItems([]);
    setActiveId(null);
  }, [demandeVider]);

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

  if (items.length === 0) {
    return (
      <ConversionVide
        accept=".pdf,application/pdf"
        extensions={["pdf"]}
        types=".pdf"
        occupe={occupe}
        libelleOccupe="Lecture en cours…"
        onFiles={(f) => void convertir(f)}
        onDemo={CONVERSIONS_MOCK_ACTIF ? chargerDemo : undefined}
      />
    );
  }

  const pretsListe = items.filter((i) => i.status === "ok");
  const cellule = (v: unknown) => (typeof v === "number" ? v.toLocaleString("fr-FR", { maximumFractionDigits: 6 }) : String(v ?? ""));
  const entete = feuille?.headerRow ? feuille.rows[0] ?? [] : null;
  const lignesApercu = feuille ? (feuille.headerRow ? feuille.rows.slice(1) : feuille.rows) : [];
  const nbColonnes = feuille ? Math.max(0, ...feuille.rows.map((r) => r.length)) : 0;
  const controleOk = controle ? controle.rows.slice(1).every((l) => l[4] === "OK") : false;

  return (
    <div className="conv-vide">
      <section className="conv-carte" aria-labelledby="conv-depot-titre">
        <header className="conv-carte__tete">
          <h2 id="conv-depot-titre">Dépôt &amp; File de conversion</h2>
          <span className="conv-carte__sous">{pluriel(items.length, "document")} · suppression automatique à la fermeture</span>
          <code className="conv-carte__types">.pdf</code>
        </header>
        <ul className="conv-fichiers">
          <li>
            <ZoneDepot accept=".pdf,application/pdf" extensions={["pdf"]} types=".pdf" tuile occupe={occupe} libelleOccupe="Lecture en cours…" onFiles={(f) => void convertir(f)} inputId={ID_ENTREE_FICHIERS} />
          </li>
          {items.map((item) => (
            <li key={item.id}>
              <div
                role={item.status === "ok" ? "button" : undefined}
                tabIndex={item.status === "ok" ? 0 : undefined}
                aria-pressed={item.status === "ok" ? activeId === item.id : undefined}
                onClick={() => { if (item.status === "ok") { setActiveId(item.id); setActiveSheet(0); } }}
                onKeyDown={(e) => { if (item.status === "ok" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setActiveId(item.id); setActiveSheet(0); } }}
                className={cn("conv-fichier", item.status === "ok" && "is-pret", item.status === "erreur" && "is-erreur", activeId === item.id && item.status === "ok" && "is-actif")}
              >
                <div className="conv-fichier__tete">
                  {item.status === "ok" ? <CheckCircle2 className="conv-fichier__etat is-ok" aria-hidden="true" /> : item.status === "erreur" ? <TriangleAlert className="conv-fichier__etat is-erreur" aria-hidden="true" /> : <LoaderCircle className="conv-fichier__etat animate-spin" aria-hidden="true" />}
                  <div className="min-w-0 flex-1">
                    <p className="conv-fichier__nom" title={item.name}>{item.name}</p>
                    <p className={cn("conv-fichier__detail", item.ocr && "font-semibold text-[#B45309]")}>{item.detail}</p>
                  </div>
                  <button type="button" className="conv-fichier__retirer" aria-label={`Retirer ${item.name}`} onClick={(e) => { e.stopPropagation(); retirer(item.id); }}>
                    <X aria-hidden="true" />
                  </button>
                </div>
                {item.status === "ok" && (
                  <div className="conv-fichier__actions">
                    <button type="button" className="is-marine" aria-label="Télécharger le PDF" title={`PDF de ${item.name}`} onClick={(e) => { e.stopPropagation(); void telechargerPdf(item); }}>
                      <Download aria-hidden="true" /> PDF
                    </button>
                    <button type="button" aria-label="Télécharger l'Excel" title={`Excel de ${item.name}`} onClick={(e) => { e.stopPropagation(); void telecharger(item); }}>
                      <FileSpreadsheet aria-hidden="true" /> Excel
                    </button>
                    <button type="button" aria-label="Texte brut (.txt)" title={`Texte brut de ${item.name}`} onClick={(e) => { e.stopPropagation(); telechargerTexte(item); }}>
                      <FileText aria-hidden="true" /> TXT
                    </button>
                    <button type="button" aria-label="Écritures (.txt)" title={`Écritures de ${item.name}`} onClick={(e) => { e.stopPropagation(); telechargerEcritures(item); }}>
                      <FileText aria-hidden="true" /> Écritures
                    </button>
                  </div>
                )}
                {item.status === "erreur" && (
                  <>
                    {item.diagnostic && !replies.includes(item.id) && (
                      <div className="conv-fichier__diagnostic" onClick={(e) => e.stopPropagation()}>
                        <p><b>Cause</b>{item.diagnostic.cause}</p>
                        <div>
                          <b>Que faire</b>
                          <ol>{item.diagnostic.solutions.map((solution) => <li key={solution}>{solution}</li>)}</ol>
                        </div>
                      </div>
                    )}
                    <div className="conv-fichier__actions">
                      <button type="button" onClick={(e) => { e.stopPropagation(); reessayer(item); }}>
                        <RotateCcw aria-hidden="true" /> Réessayer
                      </button>
                      {item.diagnostic && (
                        <>
                          <button type="button" aria-expanded={!replies.includes(item.id)} onClick={(e) => { e.stopPropagation(); setReplies((r) => (r.includes(item.id) ? r.filter((x) => x !== item.id) : [...r, item.id])); }}>
                            <ChevronDown className={cn("transition-transform", !replies.includes(item.id) && "rotate-180")} aria-hidden="true" />
                            {replies.includes(item.id) ? "Voir le problème" : "Masquer le problème"}
                          </button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); void copierDetail(item); }}>
                            <Copy aria-hidden="true" /> Copier le détail
                          </button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="conv-carte" aria-labelledby="conv-options-titre">
        <header className="conv-carte__tete">
          <h2 id="conv-options-titre">Options de l'Excel</h2>
          <span className="conv-carte__sous">Ce qui est repris dans le classeur produit.</span>
        </header>
        <div className="conv-options">
          <label className="conv-option">
            <Checkbox checked={tableauSeul} onCheckedChange={(c) => setTableauSeul(Boolean(c))} className="mt-0.5" />
            <span>Tableaux seulement<small>Seules les lignes du tableau sont converties (mouvements, balance, état) ; titres, adresses et pieds de page sont écartés.</small></span>
          </label>
          <label className="conv-option">
            <Checkbox checked={nombres} onCheckedChange={(c) => setNombres(Boolean(c))} className="mt-0.5" />
            <span>Convertir les montants en nombres<small>Sinon, ils restent du texte tel qu'imprimé.</small></span>
          </label>
          <label className="conv-option">
            <Checkbox checked={uneSeuleFeuille} onCheckedChange={(c) => setUneSeuleFeuille(Boolean(c))} className="mt-0.5" />
            <span>Toutes les pages dans une seule feuille<small>Sinon, une feuille par page du PDF.</small></span>
          </label>
          <label className="conv-option">
            <Checkbox checked={modele} onCheckedChange={(c) => setModele(Boolean(c))} className="mt-0.5" />
            <span>Modèle du cabinet<small>Titre, bandeau d'en-têtes bleu, lignes alternées, dates et montants formatés. Décochez pour un classeur simple dont les données commencent en A1.</small></span>
          </label>
          <label className="conv-option conv-option--champ">
            <span>Compte de banque<small>Utilisé par le fichier d'écritures (.txt).</small></span>
            <Input value={compte} onChange={(e) => setCompte(e.target.value)} className="h-9 w-36 text-sm" inputMode="numeric" />
          </label>
          {active && tableauSeul && (
            <div className="conv-option conv-option--colonnes">
              <button type="button" className="conv-bouton conv-bouton--petit" onClick={() => setColonnesOuvert(true)}>Indiquer les colonnes</button>
              {colonnesActive ? (
                <button type="button" className="conv-bouton conv-bouton--petit" onClick={() => setColonnesParId((c) => Object.fromEntries(Object.entries(c).filter(([id]) => id !== active.id)))}>
                  Revenir à la lecture automatique
                </button>
              ) : (
                <small>Une colonne mal rangée ou un en-tête non reconnu ? Indiquez ce que contient chaque colonne.</small>
              )}
            </div>
          )}
        </div>
      </section>

      <section data-tour="conversions-results" className="conv-carte" aria-labelledby="conv-apercu-titre">
        {active ? (
          <>
            <header className="conv-carte__tete conv-apercu__tete">
              <div className="min-w-0 flex-1">
                <h2 id="conv-apercu-titre" className="truncate">{active.name}</h2>
                <p>{feuilles.length > 0 ? `${pluriel(feuilles.length, "feuille")} · ${active.detail}` : active.detail}</p>
              </div>
              <div role="group" aria-label="Mode d'aperçu" className="conv-seg2">
                {([
                  { value: "xls", label: "Excel", icone: FileSpreadsheet },
                  { value: "both", label: "Côte à côte", icone: Columns2 },
                  { value: "pdf", label: "PDF", icone: FileText },
                ] as const).map((o) => (
                  <button key={o.value} type="button" aria-pressed={mode === o.value} onClick={() => setMode(o.value)}>
                    <o.icone aria-hidden="true" />
                    {o.label}
                  </button>
                ))}
              </div>
              <div className="conv-telecharger" role="group" aria-label="Télécharger le fichier affiché">
                <button type="button" aria-label="Télécharger le PDF affiché" onClick={() => void telechargerPdf(active)}>
                  <Download aria-hidden="true" className="text-[#B8862F]" /> PDF
                </button>
                <button type="button" aria-label="Télécharger l'Excel affiché" onClick={() => void telecharger(active)}>
                  <FileSpreadsheet aria-hidden="true" className="text-[#059669]" /> Excel
                </button>
                <button type="button" aria-label="Télécharger le texte brut affiché" onClick={() => telechargerTexte(active)}>
                  <FileText aria-hidden="true" /> Texte (.txt)
                </button>
                <button type="button" aria-label="Télécharger les écritures affichées" onClick={() => telechargerEcritures(active)}>
                  <FileText aria-hidden="true" /> Écritures
                </button>
              </div>
            </header>

            {feuilles.length > 0 && (
              <div className="conv-onglets">
                <div role="group" aria-label="Choisir une feuille" className="conv-onglets__liste">
                  {feuilles.map((fe, i) => (
                    <span key={fe.name} className={cn("conv-onglet", i === Math.min(activeSheet, feuilles.length - 1) && "is-actif")}>
                      <button type="button" aria-pressed={i === activeSheet} onClick={() => setActiveSheet(i)}>{fe.name}</button>
                    </span>
                  ))}
                </div>
                {feuille && <span className="conv-onglets__info">{pluriel(lignesApercu.length, "ligne")} · {nbColonnes} col.</span>}
              </div>
            )}

            <div className="conv-alertes">
              {controle && (
                <div className={cn("conv-alerte", controleOk ? "is-ok" : "is-erreur")} role="status">
                  <p className="font-semibold">{feuilles[0]?.name === "Balance"
                    ? controleOk ? "Balance contrôlée : les totaux calculés sont exactement ceux imprimés" : "Les totaux calculés ne sont pas ceux imprimés : il manque une page ou une ligne"
                    : controleOk ? "Relevé contrôlé : les totaux calculés sont exactement ceux du relevé" : "Les totaux calculés ne sont pas ceux du relevé : vérifiez les lignes concernées"}</p>
                  <ul>
                    {controle.rows.slice(1).map((l) => String(l[0]).startsWith("Lignes dont") ? (
                      <li key={String(l[0])}>{String(l[0])} : {Number(l[1]) === 0 ? "aucune ✓" : `${Number(l[1])} à vérifier`}</li>
                    ) : (
                      <li key={String(l[0])}>{String(l[0])} : {Number(l[1]).toLocaleString("fr-FR", { minimumFractionDigits: 3 })} {String(l[0]).startsWith("Ligne ") ? "attendu" : "calculé"}, {Number(l[2]).toLocaleString("fr-FR", { minimumFractionDigits: 3 })} {String(l[0]).startsWith("Ligne ") ? "lu" : feuilles[0]?.name === "Balance" ? "imprimé" : "au relevé"}{l[4] === "OK" ? " ✓" : ` — écart ${Number(l[3]).toLocaleString("fr-FR", { minimumFractionDigits: 3 })}`}</li>
                    ))}
                  </ul>
                </div>
              )}
              {!controle && tableauSeul && modeDePdf(active.pages, options) === "mouvements" && (
                <p className="conv-alerte is-attention" role="alert">
                  Non vérifiable : ce relevé n'imprime ni totaux, ni solde de départ et final, ni colonne « Solde ». Les lignes sont lues, mais aucune preuve ne confirme les montants : comparez au PDF avant de les utiliser.
                </p>
              )}
              {active.ocr && (controleOk ? (
                <p className="conv-alerte" role="status">
                  Texte lu par reconnaissance de caractères : les montants sont confirmés par les totaux et le solde du relevé. Relisez seulement les libellés.
                </p>
              ) : (
                <p className="conv-alerte is-attention" role="alert">
                  Texte lu par reconnaissance de caractères : une erreur de lecture est possible (un 5 lu comme un 6). Comparez chaque montant avec le PDF avant de l'utiliser.
                </p>
              ))}
              {tableauSeul && modeDePdf(active.pages, options) === "complet" && (
                <p className="conv-alerte is-erreur" role="alert">
                  Aucun tableau reconnu dans ce document : il est converti en entier. Décochez « Tableaux seulement » si c'est voulu.
                </p>
              )}
            </div>

            <div className={cn("conv-apercus", mode === "both" && "is-double")}>
              {mode !== "pdf" && (
                <div className="conv-xls">
                  <div className="conv-xls__tete">
                    <FileSpreadsheet aria-hidden="true" />
                    <b>Aperçu Excel{feuille ? ` · ${feuille.name}` : ""}</b>
                    <span>{pluriel(lignesApercu.length, "ligne")} · {nbColonnes} colonnes</span>
                  </div>
                  {feuille ? (
                    <div className="conv-xls__table">
                      <table>
                        {entete && (
                          <thead>
                            <tr>
                              <th className="is-num">#</th>
                              {Array.from({ length: nbColonnes }, (_, ci) => <th key={ci} className={lignesApercu.some((r) => typeof r[ci] === "number") ? "is-droite" : undefined}>{cellule(entete[ci])}</th>)}
                            </tr>
                          </thead>
                        )}
                        <tbody>
                          {lignesApercu.map((row, ri) => (
                            <tr key={ri}>
                              <td className="is-num">{ri + 1}</td>
                              {Array.from({ length: nbColonnes }, (_, ci) => (
                                <td key={ci} className={cn(typeof row[ci] === "number" && "is-montant", ci === 0 && "is-cle")}>{cellule(row[ci])}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="conv-pdf__message">Aucun tableau lu dans ce document.</p>
                  )}
                </div>
              )}
              {mode !== "xls" && (
                <div className="conv-pdf">
                  <div className="conv-pdf__barre">
                    <span className="conv-pdf__nom">{active.name}</span>
                    <button type="button" aria-label="Imprimer le PDF" disabled={!active.pdfUrl} onClick={() => apercuPdf.current?.contentWindow?.print()}>
                      <Printer aria-hidden="true" />
                    </button>
                    <button type="button" aria-label="Télécharger le PDF d'origine" onClick={() => download(active.file, active.name)}>
                      <Download aria-hidden="true" />
                    </button>
                  </div>
                  <iframe ref={apercuPdf} src={active.pdfUrl ? `${active.pdfUrl}${PARAMETRES_APERCU}` : undefined} title="Aperçu PDF" className="conv-pdf__cadre" />
                </div>
              )}
            </div>

            {ecrituresTexte && (
              <div className="conv-ecritures">
                <p>Fichier .txt des écritures — {(ecritures?.length ?? 0) / 2} mouvements, deux lignes chacun</p>
                <pre aria-label="Aperçu du fichier texte">{ecrituresTexte}</pre>
              </div>
            )}
          </>
        ) : (
          <div className="conv-apercu-vide">
            <span className="conv-apercu-vide__icone" aria-hidden="true">{occupe ? <LoaderCircle className="animate-spin" /> : <Upload />}</span>
            <h3 id="conv-apercu-titre">{occupe ? "Lecture en cours…" : "Aucun document sélectionné"}</h3>
            <p>{occupe ? "L'aperçu s'affiche dès que le premier fichier est lu." : "Cliquez sur un fichier converti ci-dessus pour voir son aperçu."}</p>
          </div>
        )}
      </section>

      {pretsListe.length > 1 && (
        <section className="conv-carte conv-groupe" aria-label="Téléchargement groupé">
          <div className="min-w-0 flex-1">
            <p className="conv-groupe__titre">{pretsListe.length} fichiers prêts</p>
            <p className="conv-groupe__aide">Téléchargement groupé : chaque fichier dans le format choisi.</p>
          </div>
          <TelechargerTout
            formats={FORMATS_PDF_VERS_EXCEL}
            valeur={formatGroupe}
            onValeur={setFormatGroupe}
            onTelecharger={() => void toutTelecharger()}
            disabled={pretsListe.length < 2}
            title="Télécharge chaque fichier dans le format choisi"
          />
          <Button type="button" variant="ghost" size="sm" onClick={() => { setItems([]); setActiveId(null); }}>Vider la liste</Button>
        </section>
      )}

      {active && (
        <ColonnesDialog open={colonnesOuvert} onOpenChange={setColonnesOuvert} pages={active.pages} onValider={(choix) => setColonnesParId((c) => ({ ...c, [active.id]: choix }))} />
      )}
    </div>
  );
}
