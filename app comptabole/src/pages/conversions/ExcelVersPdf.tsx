import { useEffect, useMemo, useRef, useState } from "react";
import { CONVERSIONS_MOCK_ACTIF, fichiersExcelDemo } from "@/mocks/conversions"; // [mock]
import { toast } from "sonner";
import { CheckCircle2, Columns2, Download, FileSpreadsheet, FileText, LoaderCircle, Printer, RotateCcw, TriangleAlert, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { feuillesDeClasseur } from "@/lib/classeurFeuilles";
import { download } from "@/lib/export";
import { fichierConverti, FORMATS_SORTIE, type FormatSortie } from "@/lib/conversionSortie";
import { lireTamponClasseur, messageImport } from "@/lib/fichierImport";
import { texteDepuisFeuilles } from "@/lib/texteBrut";
import { buildTablesPdf, type PdfSheet } from "@/lib/pdfTables";
import { detecterTableaux } from "@/lib/tableaux";
import { cn } from "@/lib/utils";
import { TelechargerTout } from "./TelechargerTout";
import { ZoneDepot } from "./ZoneDepot";
import { ConversionVide, ID_ENTREE_FICHIERS } from "./ConversionVide";
import type { StatsConversion } from "./types";
import { useIdentiteCabinet } from "./useIdentiteCabinet";

type Mode = "pdf" | "both" | "xls";

interface ConvItem {
  id: string;
  file: File;
  name: string;
  baseName: string;
  status: "cours" | "ok" | "erreur";
  detail: string;
  sheets: PdfSheet[];
  /** Tableaux repérés dans les feuilles (titres, adresses, mentions et lignes isolées écartés). */
  tableaux: PdfSheet[];
  /** Noms des tableaux ou feuilles écartés de la conversion. */
  exclues: string[];
}

/** Le PDF s'ouvre sans volet de miniatures, ajusté à la largeur de la zone d'aperçu. */
const PARAMETRES_APERCU = "#navpanes=0&view=FitH";

/** Lit toutes les feuilles d'un classeur Excel (contrôle commun de lireTamponClasseur, puis lecture qui garde les dates). */
async function readSheets(file: File): Promise<PdfSheet[]> {
  return feuillesDeClasseur(await lireTamponClasseur(file, { formats: ["xlsx", "xls"] }));
}

/** Les tableaux de toutes les feuilles, nommés par leur titre (précédé du nom de la feuille quand il y en a plusieurs) et uniques. */
function construireTableaux(sheets: PdfSheet[]): PdfSheet[] {
  const pris = new Set<string>();
  return sheets.flatMap((sheet) =>
    detecterTableaux(sheet.rows).map((t) => {
      const base = sheets.length > 1 ? `${sheet.name} · ${t.nom}` : t.nom;
      let nom = base;
      for (let i = 2; pris.has(nom); i++) nom = `${base} (${i})`;
      pris.add(nom);
      const textes = sheet.textes?.slice(t.debut, t.fin + 1).map((r) => t.colonnes.map((c) => r[c] ?? ""));
      return { name: nom, rows: t.rows, headerRow: true, textes };
    }),
  );
}

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? (mot.endsWith("au") ? "x" : "s") : ""}`;
/** Ce qui peut être converti : les tableaux repérés, ou les feuilles entières (aucun tableau reconnu, ou mode « feuilles entières »). */
const unites = (i: ConvItem, seulementTableaux: boolean) => (seulementTableaux && i.tableaux.length > 0 ? i.tableaux : i.sheets);
const retenues = (i: ConvItem, seulementTableaux: boolean) => unites(i, seulementTableaux).filter((s) => !i.exclues.includes(s.name));

/** Excel vers PDF : lecture locale du classeur, options du PDF, aperçu qui suit les options, téléchargement par fichier ou regroupé. */
export function ExcelVersPdf({ onStats, demandeDemo = 0, demandeVider = 0 }: { onStats: (s: StatsConversion) => void; /** Incrémenté par le bouton « Démonstration » de la page. */ demandeDemo?: number; /** Incrémenté par le bouton « Vider » de la page. */ demandeVider?: number }) {
  const [items, setItems] = useState<ConvItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeSheet, setActiveSheet] = useState(0);
  const [mode, setMode] = useState<Mode>("both");
  // Tout le classeur est converti ; « Tableaux seulement » reste un choix (sans les titres, adresses ni mentions autour des tableaux).
  const [seulementTableaux, setSeulementTableaux] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfErreur, setPdfErreur] = useState(false);
  const [formatGroupe, setFormatGroupe] = useState<FormatSortie>("pdf");
  const [modele, setModele] = useState(true);
  const occupe = items.some((i) => i.status === "cours");

  const active = items.find((i) => i.id === activeId && i.status === "ok") ?? null;
  const unitesActives = active ? unites(active, seulementTableaux) : [];
  const activeSheetData = unitesActives[Math.min(activeSheet, unitesActives.length - 1)] ?? null;
  const aucunTableau = Boolean(active) && seulementTableaux && active!.tableaux.length === 0;
  const { logo, cabinet } = useIdentiteCabinet();
  const optionsPdf = useMemo(() => ({ logo, cabinet, mention: "Document converti" }), [logo, cabinet]);

  useEffect(() => {
    const ok = items.filter((i) => i.status === "ok");
    onStats({ fichiers: items.length, convertis: ok.length, erreurs: items.filter((i) => i.status === "erreur").length, elements: ok.reduce((n, i) => n + retenues(i, seulementTableaux).length, 0), libelleElements: seulementTableaux ? "Tableaux" : "Feuilles" });
  }, [items, onStats, seulementTableaux]);

  async function fabriquer(entrees: ConvItem[]) {
    const multi = entrees.length > 1;
    const sheets = entrees.flatMap((e) => retenues(e, seulementTableaux).map((s) => ({ ...s, name: multi ? `${e.baseName} · ${s.name}` : s.name })));
    if (sheets.length === 0) return null;
    return buildTablesPdf({
      title: multi ? "Conversions regroupées" : entrees[0].baseName,
      subtitle: `${pluriel(sheets.length, seulementTableaux ? "tableau" : "feuille")} · converti le ${new Date().toLocaleDateString("fr-FR")}`,
      enchainer: true,
      sheets,
      format: sheets.some((s) => s.rows.some((r) => r.length > 14)) ? "a3" : "a4",
      fileName: `${multi ? "conversions" : entrees[0].baseName}.pdf`,
      plain: true,
      ...optionsPdf,
    });
  }

  // L'aperçu PDF est reconstruit à chaque changement d'option, de fichier ou de feuille retenue.
  useEffect(() => {
    if (!active) {
      setPdfUrl(null);
      return;
    }
    let annule = false;
    let courante: string | null = null;
    setPdfErreur(false);
    void fabriquer([active])
      .then((doc) => {
        if (annule) return;
        if (!doc) {
          setPdfUrl(null);
          return;
        }
        courante = URL.createObjectURL(doc.output("blob"));
        setPdfUrl(courante);
      })
      .catch(() => !annule && setPdfErreur(true));
    return () => {
      annule = true;
      if (courante) URL.revokeObjectURL(courante);
    };
    // fabriquer ne dépend que de optionsPdf et de l'élément actif
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, optionsPdf, seulementTableaux]);

  // [mock] Fichiers fictifs de démonstration (développement seulement).
  function chargerDemo() {
    if (!CONVERSIONS_MOCK_ACTIF || occupe) return;
    void fichiersExcelDemo().then((f) => convertir(f));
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
  const apercuPdf = useRef<HTMLIFrameElement>(null);

  async function convertir(fichiers: File[]) {
    const nouveaux: ConvItem[] = fichiers.map((file) => ({
      id: crypto.randomUUID(), file, name: file.name, baseName: file.name.replace(/\.xlsx?$/i, ""), status: "cours", detail: "Lecture du classeur…", sheets: [], tableaux: [], exclues: [],
    }));
    setItems((prev) => [...nouveaux, ...prev]);
    let premier: string | null = null;
    let echecs = 0;
    for (const n of nouveaux) {
      let maj: Partial<ConvItem>;
      try {
        const sheets = await readSheets(n.file);
        const tableaux = construireTableaux(sheets);
        maj = sheets.length === 0
          ? { status: "erreur", detail: "Fichier vide" }
          : { status: "ok", sheets, tableaux, detail: tableaux.length > 0 ? `${pluriel(tableaux.length, "tableau")} reconnu${tableaux.length > 1 ? "s" : ""} dans ${pluriel(sheets.length, "feuille")}` : `${pluriel(sheets.length, "feuille")} lue${sheets.length > 1 ? "s" : ""} · aucun tableau reconnu` };
      } catch (err) {
        maj = { status: "erreur", detail: messageImport(err, "Fichier illisible — export Excel (.xlsx) attendu") };
      }
      if (maj.status === "ok") premier ??= n.id;
      else echecs++;
      setItems((prev) => prev.map((i) => (i.id === n.id ? { ...i, ...maj } : i)));
    }
    if (premier) {
      setActiveId(premier);
      setActiveSheet(0);
    }
    if (echecs > 0) toast.error(`${pluriel(echecs, "fichier")} non converti${echecs > 1 ? "s" : ""}`);
  }

  function reessayer(item: ConvItem) {
    setItems((prev) => prev.filter((i) => i.id !== item.id));
    void convertir([item.file]);
  }

  function retirer(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    if (activeId === id) setActiveId(null);
  }

  function basculerFeuille(item: ConvItem, nom: string) {
    setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, exclues: i.exclues.includes(nom) ? i.exclues.filter((n) => n !== nom) : [...i.exclues, nom] } : i)));
  }

  async function telecharger(entrees: ConvItem[]) {
    try {
      const doc = await fabriquer(entrees);
      if (!doc) {
        toast.error("Rien à convertir : cochez au moins un tableau");
        return;
      }
      doc.save(entrees.length > 1 ? "conversions.pdf" : `${entrees[0].baseName}.pdf`);
    } catch {
      toast.error("Le PDF n'a pas pu être créé");
    }
  }

  function telechargerTexte(item: ConvItem) {
    const feuilles = retenues(item, seulementTableaux);
    if (feuilles.length === 0) {
      toast.error("Rien à convertir : cochez au moins un tableau");
      return;
    }
    download(new Blob([texteDepuisFeuilles(feuilles)], { type: "text/plain;charset=utf-8" }), `${item.baseName}.txt`);
  }

  /** Le même contenu (les tableaux retenus) en Excel : un classeur, une feuille par tableau. */
  async function telechargerExcel(item: ConvItem) {
    const feuilles = retenues(item, seulementTableaux);
    if (feuilles.length === 0) {
      toast.error("Rien à convertir : cochez au moins un tableau");
      return;
    }
    try {
      const { blob, nom } = await fichierConverti("xlsx", feuilles, item.baseName, { modele, identite: { logo, cabinet } });
      download(blob, nom);
    } catch {
      toast.error("Le fichier Excel n'a pas pu être créé");
    }
  }

  async function telechargerFormat(item: ConvItem, format: FormatSortie) {
    if (format === "pdf") await telecharger([item]);
    else if (format === "xlsx") await telechargerExcel(item);
    else telechargerTexte(item);
  }

  async function toutTelecharger() {
    const prets = items.filter((i) => i.status === "ok" && retenues(i, seulementTableaux).length > 0);
    for (const p of prets) await telechargerFormat(p, formatGroupe);
  }

  const prets = items.filter((i) => i.status === "ok");
  const feuilleVisible = active ? retenues(active, seulementTableaux).length > 0 : false;

  if (items.length === 0) {
    return (
      <ConversionVide
        accept=".xlsx,.xls"
        extensions={["xlsx", "xls"]}
        types=".xlsx / .xls"
        occupe={occupe}
        libelleOccupe="Conversion en cours…"
        onFiles={(f) => void convertir(f)}
        onDemo={CONVERSIONS_MOCK_ACTIF ? chargerDemo : undefined}
      />
    );
  }

  /** Valeur lisible d'une cellule : les nombres comme le classeur les affiche, à défaut en format français. */
  const cellule = (v: unknown, texte?: string) => (typeof v === "number" ? texte || v.toLocaleString("fr-FR", { maximumFractionDigits: 3 }) : String(v ?? ""));
  const estNombre = (v: unknown) => typeof v === "number";
  const entete = activeSheetData?.headerRow ? activeSheetData.rows[0] ?? [] : null;
  const lignesApercu = activeSheetData ? (activeSheetData.headerRow ? activeSheetData.rows.slice(1) : activeSheetData.rows) : [];
  const nbColonnes = activeSheetData ? Math.max(0, ...activeSheetData.rows.map((r) => r.length)) : 0;

  return (
    <div className="conv-vide">
      <section className="conv-carte" aria-labelledby="conv-depot-titre">
        <header className="conv-carte__tete">
          <h2 id="conv-depot-titre">Dépôt &amp; File de conversion</h2>
          <span className="conv-carte__sous">{pluriel(items.length, "document")} · suppression automatique à la fermeture</span>
          <code className="conv-carte__types">.xlsx / .xls</code>
        </header>
        <ul className="conv-fichiers">
          <li>
            <ZoneDepot accept=".xlsx,.xls" extensions={["xlsx", "xls"]} types=".xlsx / .xls" tuile occupe={occupe} libelleOccupe="Conversion en cours…" onFiles={(f) => void convertir(f)} inputId={ID_ENTREE_FICHIERS} />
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
                    <p className="conv-fichier__detail">{item.detail}</p>
                  </div>
                  <button type="button" className="conv-fichier__retirer" aria-label={`Retirer ${item.name}`} onClick={(e) => { e.stopPropagation(); retirer(item.id); }}>
                    <X aria-hidden="true" />
                  </button>
                </div>
                {item.status === "ok" && (
                  <div className="conv-fichier__actions">
                    <button type="button" className="is-marine" aria-label="Télécharger le PDF" title={`PDF de ${item.name}`} onClick={(e) => { e.stopPropagation(); void telecharger([item]); }}>
                      <Download aria-hidden="true" /> PDF
                    </button>
                    <button type="button" aria-label="Télécharger l'Excel" title={`Excel de ${item.name}`} onClick={(e) => { e.stopPropagation(); void telechargerExcel(item); }}>
                      <FileSpreadsheet aria-hidden="true" /> Excel
                    </button>
                    <button type="button" aria-label="Texte (.txt)" title={`Texte de ${item.name}`} onClick={(e) => { e.stopPropagation(); telechargerTexte(item); }}>
                      <FileText aria-hidden="true" /> TXT
                    </button>
                  </div>
                )}
                {item.status === "erreur" && (
                  <div className="conv-fichier__actions">
                    <button type="button" onClick={(e) => { e.stopPropagation(); reessayer(item); }}>
                      <RotateCcw aria-hidden="true" /> Réessayer
                    </button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="conv-carte" aria-labelledby="conv-options-titre">
        <header className="conv-carte__tete">
          <h2 id="conv-options-titre">Options de conversion</h2>
          <span className="conv-carte__sous">Tout le contenu du classeur est converti, les nombres tels qu'Excel les affiche.</span>
        </header>
        <div className="conv-options">
          <label className="conv-option">
            <Checkbox checked={seulementTableaux} onCheckedChange={(c) => setSeulementTableaux(Boolean(c))} className="mt-0.5" />
            <span>Tableaux seulement<small>Cochez pour écarter les titres, adresses et mentions qui entourent les tableaux.</small></span>
          </label>
          <label className="conv-option">
            <Checkbox checked={modele} onCheckedChange={(c) => setModele(Boolean(c))} className="mt-0.5" />
            <span>Modèle du cabinet pour l'Excel<small>Titre, bandeau d'en-têtes bleu, lignes alternées, dates et montants formatés. Décochez pour un classeur simple.</small></span>
          </label>
          {aucunTableau && <p className="conv-option__alerte" role="status">Aucun tableau reconnu dans ce fichier : les feuilles entières sont converties.</p>}
        </div>
      </section>

      <section data-tour="conversions-results" className="conv-carte" aria-labelledby="conv-apercu-titre">
        {active ? (
          <>
            <header className="conv-carte__tete conv-apercu__tete">
              <div className="min-w-0 flex-1">
                <h2 id="conv-apercu-titre" className="truncate">{active.name}</h2>
                <p>{active.detail}</p>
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
                <button type="button" aria-label="Télécharger le PDF affiché" onClick={() => void telecharger([active])}>
                  <Download aria-hidden="true" className="text-[#B8862F]" /> PDF
                </button>
                <button type="button" aria-label="Télécharger l'Excel affiché" onClick={() => void telechargerExcel(active)}>
                  <FileSpreadsheet aria-hidden="true" className="text-[#059669]" /> Excel
                </button>
                <button type="button" aria-label="Télécharger le texte affiché" onClick={() => telechargerTexte(active)}>
                  <FileText aria-hidden="true" /> Texte (.txt)
                </button>
              </div>
            </header>

            {unitesActives.length > 0 && (
              <div className="conv-onglets">
                <div role="group" aria-label="Choisir un tableau" className="conv-onglets__liste">
                  {unitesActives.map((u, i) => {
                    const incluse = !active.exclues.includes(u.name);
                    return (
                      <span key={u.name} className={cn("conv-onglet", i === Math.min(activeSheet, unitesActives.length - 1) && "is-actif", !incluse && "is-exclu")}>
                        {unitesActives.length > 1 && (
                          <Checkbox checked={incluse} onCheckedChange={() => basculerFeuille(active, u.name)} aria-label={`Inclure ${u.name}`} />
                        )}
                        <button type="button" aria-pressed={i === activeSheet} onClick={() => setActiveSheet(i)}>{u.name}</button>
                      </span>
                    );
                  })}
                </div>
                {activeSheetData && <span className="conv-onglets__info">{pluriel(lignesApercu.length, "ligne")} · {nbColonnes} col.</span>}
              </div>
            )}

            {activeSheetData && (
              <div className={cn("conv-apercus", mode === "both" && "is-double")}>
                {mode !== "pdf" && (
                  <div className="conv-xls">
                    <div className="conv-xls__tete">
                      <FileSpreadsheet aria-hidden="true" />
                      <b>Aperçu Excel · {activeSheetData.name}</b>
                      <span>{pluriel(lignesApercu.length, "ligne")} · {nbColonnes} colonnes</span>
                    </div>
                    <div className="conv-xls__table">
                      <table>
                        {entete && (
                          <thead>
                            <tr>
                              <th className="is-num">#</th>
                              {Array.from({ length: nbColonnes }, (_, ci) => <th key={ci} className={lignesApercu.some((r) => estNombre(r[ci])) ? "is-droite" : undefined}>{cellule(entete[ci], activeSheetData.textes?.[0]?.[ci])}</th>)}
                            </tr>
                          </thead>
                        )}
                        <tbody>
                          {lignesApercu.map((row, ri) => (
                            <tr key={ri}>
                              <td className="is-num">{ri + 1}</td>
                              {Array.from({ length: nbColonnes }, (_, ci) => (
                                <td key={ci} className={cn(estNombre(row[ci]) && "is-montant", ci === 0 && "is-cle")}>{cellule(row[ci], activeSheetData.textes?.[ri + (activeSheetData.headerRow ? 1 : 0)]?.[ci])}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                {mode !== "xls" && (
                  <div className="conv-pdf">
                    <div className="conv-pdf__barre">
                      <span className="conv-pdf__nom">{active.baseName}.pdf</span>
                      <button type="button" aria-label="Imprimer le PDF" disabled={!pdfUrl} onClick={() => apercuPdf.current?.contentWindow?.print()}>
                        <Printer aria-hidden="true" />
                      </button>
                      <button type="button" aria-label="Télécharger ce PDF" onClick={() => void telecharger([active])}>
                        <Download aria-hidden="true" />
                      </button>
                    </div>
                    {pdfErreur ? (
                      <p className="conv-pdf__message is-erreur" role="alert">L'aperçu n'a pas pu être préparé.</p>
                    ) : !feuilleVisible ? (
                      <p className="conv-pdf__message">Rien à convertir : cochez au moins un tableau.</p>
                    ) : pdfUrl ? (
                      <iframe ref={apercuPdf} src={`${pdfUrl}${PARAMETRES_APERCU}`} title="Aperçu PDF" className="conv-pdf__cadre" />
                    ) : (
                      <p className="conv-pdf__message"><LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> Préparation de l'aperçu…</p>
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="conv-apercu-vide">
            <span className="conv-apercu-vide__icone" aria-hidden="true">{occupe ? <LoaderCircle className="animate-spin" /> : <Upload />}</span>
            <h3 id="conv-apercu-titre">{occupe ? "Conversion en cours…" : "Aucun document sélectionné"}</h3>
            <p>{occupe ? "L'aperçu s'affiche dès que le premier fichier est lu." : "Cliquez sur un fichier converti ci-dessus pour voir son aperçu."}</p>
          </div>
        )}
      </section>

      {prets.length > 1 && (
        <section className="conv-carte conv-groupe" aria-label="Téléchargement groupé">
          <div className="min-w-0 flex-1">
            <p className="conv-groupe__titre">{prets.length} fichiers prêts</p>
            <p className="conv-groupe__aide">Téléchargement groupé : chaque fichier dans le format choisi.</p>
          </div>
          <TelechargerTout
            formats={FORMATS_SORTIE}
            valeur={formatGroupe}
            onValeur={setFormatGroupe}
            onTelecharger={() => void toutTelecharger()}
            disabled={prets.length < 2}
            title="Télécharge chaque fichier dans le format choisi"
          />
          <Button type="button" variant="ghost" size="sm" onClick={() => { setItems([]); setActiveId(null); }}>
            Vider la liste
          </Button>
        </section>
      )}
    </div>
  );
}
