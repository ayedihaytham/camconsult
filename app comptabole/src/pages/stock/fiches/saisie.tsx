import { useEffect, useId, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, ChevronDown, Copy, Eye, FileSearch, Loader2, Plus, Trash2, Upload, X } from "lucide-react";
import type { CoursAuto } from "@/lib/coursStock";
import { coursDuMois, coursParUnite } from "@/lib/coursChange";
import { formatAmountInput, parseAmount, sanitizeAmountInput } from "@/lib/amount";
import { readFileAsDataUrl } from "@/lib/file";
import { alleger } from "@/lib/image";
import { coteRenseigne, type CoteMouvement } from "@/lib/stockLot";
import { fmtMontant, fmtQuantiteUnite, totauxCote, uniteCommune } from "@/lib/stockRecap";
import {
  appliquerChamps,
  avecCoursDeRepli,
  avecMontantsTnd,
  avecTauxDouane,
  bilanLot,
  commeLot,
  NOM_COTE,
  PIECE_COTE,
  recalculerLigne,
} from "@/lib/stock/fiches";
import { champsVidesCote } from "@/lib/stockLot";
import { valeursTiers } from "@/lib/stockFiltres";
import { cn } from "@/lib/utils";
import { useCoursChange } from "@/store/coursChange";
import { useStock, type StockMouvementInput } from "@/store/stock";
import type { StockLigne } from "@/types";
import { MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Document } from "./pieces";

/* La saisie d'un lot, sur place dans sa fiche (docs/stock-fiches.md) : un côté à la fois, ou tout le lot. */

const TAILLE_MAX = 8 * 1024 * 1024;
const DEVISES = ["TND", "USD", "EUR", "GBP"];
const UNITES: [string, string][] = [["T", "Tonnes"], ["KG", "Kilos"], ["", "Unités"]];
const ligneVide = (): StockLigne => ({ designation: "", quantite: 0, prixUnitaire: 0, montantDevise: 0, montantTnd: 0, unite: "" });
const DOC: Record<CoteMouvement, "achatDocDataUrl" | "venteDocDataUrl" | "douaneDocDataUrl"> = { achat: "achatDocDataUrl", vente: "venteDocDataUrl", douane: "douaneDocDataUrl" };

/** Un nombre saisi au clavier : « , » ou « . », texte libre pendant la frappe, nombre propre remonté à chaque frappe. */
export function ChampNombre({ valeur, onChange, decimales = 3, libelle, desactive, className }: { valeur: number; onChange: (n: number) => void; decimales?: number; libelle: string; desactive?: boolean; className?: string }) {
  const [texte, setTexte] = useState(() => formatAmountInput(valeur, decimales));
  // La virgule est le séparateur décimal saisi ici : normalisée avant d'être lue (sinon « 2,99 » vaudrait 2).
  const lire = (t: string) => parseAmount(sanitizeAmountInput(t, { decimals: decimales }));
  useEffect(() => {
    setTexte((t) => (lire(t) === valeur ? t : formatAmountInput(valeur, decimales)));
  }, [valeur, decimales]);
  return (
    <input
      className={cn("sk-nombre", className)}
      inputMode="decimal"
      aria-label={libelle}
      disabled={desactive}
      value={texte}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        setTexte(e.target.value);
        onChange(lire(e.target.value));
      }}
      onBlur={() => setTexte(formatAmountInput(valeur, decimales))}
    />
  );
}

export function useTables() {
  const fetch = useCoursChange((s) => s.fetch);
  const cours = useCoursChange((s) => s.cours);
  const devises = useCoursChange((s) => s.devises);
  const coursUsd = useCoursChange((s) => s.coursUsd);
  useEffect(() => {
    void fetch();
  }, [fetch]);
  return { cours, devises, coursUsd };
}

export interface EditeurLotProps {
  /** Le lot tel qu'il est (ou un lot vide pour un nouveau). */
  depart: StockMouvementInput;
  /** Un seul côté, ou tout le lot (marchandise, note et les trois côtés). */
  portee: CoteMouvement | "tout";
  societeId: string;
  titre: string;
  onAnnuler: () => void;
  /** Enregistre la saisie ; une erreur laisse l'éditeur ouvert, rien n'est perdu. */
  onEnregistrer: (saisie: StockMouvementInput) => Promise<void>;
}

/** L'éditeur d'un lot, posé dans sa fiche : ce qu'on modifie reste sous les yeux, à l'endroit où on l'a demandé. */
export function EditeurLot({ depart, portee, societeId, titre, onAnnuler, onEnregistrer }: EditeurLotProps) {
  const tables = useTables();
  const [v, setV] = useState<StockMouvementInput>(depart);
  // Un cours vide suit encore son repli (douane, cours du mois) ; un cours saisi à la main n'est plus remplacé.
  const auto = useRef<CoursAuto>({ achat: !depart.achatCours, vente: !depart.venteCours, achatUsd: !depart.achatCoursUsd, venteUsd: !depart.venteCoursUsd });
  const lot = commeLot(depart);
  const [presents, setPresents] = useState<Record<CoteMouvement, boolean>>(() =>
    portee === "tout"
      ? { achat: coteRenseigne(lot, "achat"), vente: coteRenseigne(lot, "vente"), douane: coteRenseigne(lot, "douane") }
      : { achat: portee === "achat", vente: portee === "vente", douane: portee === "douane" },
  );
  const [enCours, setEnCours] = useState(false);
  const racine = useRef<HTMLElement>(null);
  useEffect(() => {
    racine.current?.querySelector<HTMLInputElement>("input:not([disabled])")?.focus({ preventScroll: true });
  }, []);

  const changer = (patch: Partial<StockMouvementInput>) => setV((x) => ({ ...x, ...patch }));
  const cotes = (["vente", "achat", "douane"] as const).filter((c) => (portee === "tout" ? presents[c] : c === portee));

  async function enregistrer() {
    if (portee === "tout" && !v.natureMarchandise.trim()) {
      toast.error("Indiquez la marchandise du lot.");
      return;
    }
    if (portee === "tout" && !presents.achat && !presents.vente && !presents.douane) {
      toast.error("Un lot garde au moins une pièce : achat, vente ou douane.");
      return;
    }
    let saisie: StockMouvementInput = { ...v };
    if (portee === "tout") for (const c of ["achat", "vente", "douane"] as const) if (!presents[c] && !coteRenseigne(lot, c)) saisie = { ...saisie, ...champsVidesCote(c) };
    for (const c of ["achat", "vente"] as const) {
      const cours = c === "achat" ? saisie.achatCours : saisie.venteCours;
      const devise = c === "achat" ? saisie.achatDevise : saisie.venteDevise;
      const coursEffectif = devise === "TND" ? 1 : cours;
      const lignes = (c === "achat" ? saisie.achatLignes : saisie.venteLignes)
        .filter((l) => l.designation.trim() || l.quantite || l.prixUnitaire || l.montantDevise)
        .map((l) => recalculerLigne(l, coursEffectif));
      saisie = c === "achat" ? { ...saisie, achatCours: coursEffectif, achatLignes: lignes } : { ...saisie, venteCours: coursEffectif, venteLignes: lignes };
    }
    saisie = avecCoursDeRepli(avecTauxDouane(saisie, saisie.douaneTauxChange, auto.current), auto.current, tables);
    setEnCours(true);
    try {
      await onEnregistrer(saisie);
    } catch {
      // Le store a déjà affiché l'erreur ; la saisie reste à l'écran.
    } finally {
      setEnCours(false);
    }
  }

  const apercu = bilanLot(commeLot(v));

  return (
    <section ref={racine} className="sk-editeur" aria-label={titre} onKeyDown={(e) => e.key === "Escape" && !enCours && (e.stopPropagation(), onAnnuler())}>
      <header className="sk-editeur__tete">
        <h4>{titre}</h4>
        <button type="button" className="efq-menu__bouton" aria-label="Annuler la modification" onClick={onAnnuler} disabled={enCours}>
          <X aria-hidden="true" />
        </button>
      </header>
      {portee === "tout" && (
        <div className="sk-editeur__lot">
          <label className="ef5-champ is-large">
            <span>Marchandise</span>
            <input value={v.natureMarchandise} onChange={(e) => changer({ natureMarchandise: e.target.value })} />
          </label>
          <label className="ef5-champ is-large">
            <span>Note du lot (facultative)</span>
            <input value={v.note} onChange={(e) => changer({ note: e.target.value })} />
          </label>
          <div className="sk-editeur__cotes" role="group" aria-label="Pièces du lot">
            {(["vente", "achat", "douane"] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={presents[c]}
                disabled={presents[c] && coteRenseigne(lot, c)}
                title={presents[c] && coteRenseigne(lot, c) ? "Pour retirer une pièce déjà saisie, utilisez son bouton « Supprimer » sur la fiche." : undefined}
                onClick={() => setPresents((p) => ({ ...p, [c]: !p[c] }))}
              >
                {presents[c] ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
                {presents[c] ? NOM_COTE[c] : `Ajouter ${c === "douane" ? "la douane" : c === "achat" ? "l'achat" : "la vente"}`}
              </button>
            ))}
          </div>
        </div>
      )}
      {cotes.map((c) =>
        c === "douane" ? (
          <SaisieDouane key={c} v={v} changer={changer} setV={setV} auto={auto} tables={tables} societeId={societeId} seul={portee !== "tout"} />
        ) : (
          <SaisieFacture key={c} cote={c} v={v} changer={changer} setV={setV} auto={auto} tables={tables} societeId={societeId} seul={portee !== "tout"} />
        ),
      )}
      <footer className="sk-editeur__pied">
        <p className="sk-editeur__apercu" aria-live="polite">
          {apercu.achat && <span>Acheté {fmtQuantiteUnite(apercu.achat.quantite, apercu.unite || "u.")}</span>}
          {apercu.vente && <span>Vendu {fmtQuantiteUnite(apercu.vente.quantite, apercu.unite || "u.")}</span>}
          {apercu.marge !== null && <span>Marge {apercu.marge > 0 ? "+" : ""}{fmtMontant(apercu.marge)} TND</span>}
        </p>
        <button type="button" className="efq-b" onClick={onAnnuler} disabled={enCours}>
          Annuler
        </button>
        <button type="button" className="efq-b is-plein" onClick={() => void enregistrer()} disabled={enCours}>
          {enCours ? <Loader2 className="sk-tourne" aria-hidden="true" /> : <Check aria-hidden="true" />}
          {enCours ? "Enregistrement…" : "Enregistrer"}
        </button>
      </footer>
    </section>
  );
}

interface SaisieProps {
  v: StockMouvementInput;
  changer: (patch: Partial<StockMouvementInput>) => void;
  setV: (f: (x: StockMouvementInput) => StockMouvementInput) => void;
  auto: React.MutableRefObject<CoursAuto>;
  tables: ReturnType<typeof useTables>;
  societeId: string;
  /** Un seul côté modifié : son titre est déjà celui de l'éditeur. */
  seul: boolean;
}

/** La pièce d'un côté : la joindre, la lire (les champs se remplissent), la voir à côté de la saisie. */
function PieceCote({ cote, v, setV, auto, tables, societeId, onVoir, vue }: Omit<SaisieProps, "changer" | "seul"> & { cote: CoteMouvement; onVoir: () => void; vue: boolean }) {
  const extract = useStock((s) => s.extract);
  const entree = useRef<HTMLInputElement>(null);
  const [lecture, setLecture] = useState(false);
  const original = useRef<string | null>(null);
  const url = v[DOC[cote]];

  async function choisir(f: File | undefined) {
    if (!f) return;
    if (f.size > TAILLE_MAX) {
      toast.error("Fichier trop volumineux (8 Mo maximum).");
      return;
    }
    const dataUrl = await readFileAsDataUrl(f);
    original.current = dataUrl;
    // La pièce gardée est allégée ; la lecture reçoit l'original, plus net.
    const garde = dataUrl.startsWith("data:image/") ? await alleger(dataUrl) : dataUrl;
    setV((x) => ({ ...x, [DOC[cote]]: garde }));
  }

  async function lire() {
    const source = original.current ?? url;
    if (!source) return;
    setLecture(true);
    try {
      const { champs, source: moteur } = await extract(cote, source, societeId);
      setV((x) => appliquerChamps(x, cote, champs, auto.current, tables));
      for (const a of champs.avertissements ?? []) toast.warning(a, { duration: 20_000 });
      toast.success(`${PIECE_COTE[cote]} lue par ${moteur === "ruspina" ? "le moteur RUSPINA" : "l'IA"} : comparez avec la pièce avant d'enregistrer.`);
    } catch {
      // Le store affiche déjà l'erreur.
    } finally {
      setLecture(false);
    }
  }

  return (
    <div className="sk-piece">
      <input ref={entree} type="file" accept="application/pdf,image/*" hidden onChange={(e) => void choisir(e.target.files?.[0])} />
      <button type="button" className="efq-b is-petit" onClick={() => entree.current?.click()}>
        <Upload aria-hidden="true" />
        {url ? "Remplacer la pièce" : "Joindre la pièce"}
      </button>
      {url && (
        <>
          <button type="button" className="efq-b is-petit" onClick={() => void lire()} disabled={lecture}>
            {lecture ? <Loader2 className="sk-tourne" aria-hidden="true" /> : <FileSearch aria-hidden="true" />}
            {lecture ? "Lecture…" : "Lire la pièce"}
          </button>
          <button type="button" className="efq-b is-petit" aria-pressed={vue} onClick={onVoir}>
            <Eye aria-hidden="true" />
            {vue ? "Masquer la pièce" : "Voir la pièce"}
          </button>
        </>
      )}
    </div>
  );
}

function SaisieFacture({ cote, v, changer, setV, auto, tables, societeId, seul }: SaisieProps & { cote: "achat" | "vente" }) {
  const a = cote === "achat";
  // Noms déjà connus dans le stock de la société : choisis dans la liste, ils s'écrivent toujours pareil (les ventes rejoignent la bonne fiche client).
  const mouvements = useStock((s) => s.list);
  const connus = useMemo(() => valeursTiers(mouvements, a ? "fournisseur" : "client").map((x) => x.nom), [mouvements, a]);
  const idConnus = useId();
  const devise = (a ? v.achatDevise : v.venteDevise) || "TND";
  const cours = a ? v.achatCours : v.venteCours;
  const coursUsd = (a ? v.achatCoursUsd : v.venteCoursUsd) ?? 0;
  const date = a ? v.achatDate : v.venteDate;
  const lignes = a ? v.achatLignes : v.venteLignes;
  const [vue, setVue] = useState(false);
  const coursEffectif = devise === "TND" ? 1 : cours;
  const calculees = (lignes.length ? lignes : [ligneVide()]).map((l) => recalculerLigne(l, coursEffectif));
  const t = totauxCote(calculees, undefined, { cours: coursEffectif, devise });
  const unite = uniteCommune(calculees);
  const trouve = devise !== "TND" ? coursDuMois(tables.cours, devise, date) : undefined;
  const suggere = trouve ? coursParUnite(trouve, tables.devises) : null;
  const k = (champ: "Date" | "NumFacture" | "Devise" | "Cours" | "CoursUsd" | "Lignes") => `${cote}${champ}` as keyof StockMouvementInput;
  const setLignes = (f: (ls: StockLigne[]) => StockLigne[]) => setV((x) => ({ ...x, [k("Lignes")]: f(((a ? x.achatLignes : x.venteLignes).length ? (a ? x.achatLignes : x.venteLignes) : [ligneVide()]).map((l) => ({ ...l }))) }));
  const changerLigne = (i: number, patch: Partial<StockLigne>) => setLignes((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const choixDevises = DEVISES.includes(devise) ? DEVISES : [...DEVISES, devise];

  function copierAutre() {
    const source = a ? v.venteLignes : v.achatLignes;
    if (source.length === 0) {
      toast.info(a ? "La vente n'a pas encore de produit." : "L'achat n'a pas encore de produit.");
      return;
    }
    changer({ [k("Lignes")]: source.map((l) => ({ ...l, id: undefined })), [k("Devise")]: (a ? v.venteDevise : v.achatDevise) || devise, [k("Cours")]: a ? v.venteCours : v.achatCours } as Partial<StockMouvementInput>);
  }

  return (
    <section className={cn("sk-saisie", vue && "avec-piece")} aria-label={PIECE_COTE[cote]}>
      <div className="sk-saisie__col">
        <header className="sk-saisie__tete">
          {!seul && <h5>{PIECE_COTE[cote]}</h5>}
          <PieceCote cote={cote} v={v} setV={setV} auto={auto} tables={tables} societeId={societeId} vue={vue} onVoir={() => setVue((x) => !x)} />
        </header>
        <div className="ef5-grille is-trois">
          <label className="ef5-champ">
            <span>{a ? "Fournisseur" : "Client"}</span>
            <input list={connus.length ? idConnus : undefined} autoComplete="off" value={a ? v.fournisseur : v.client} onChange={(e) => changer(a ? { fournisseur: e.target.value } : { client: e.target.value })} />
            {connus.length > 0 && (
              <datalist id={idConnus}>
                {connus.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            )}
          </label>
          <label className="ef5-champ">
            <span>N° de facture</span>
            <input value={a ? v.achatNumFacture : v.venteNumFacture} onChange={(e) => changer({ [k("NumFacture")]: e.target.value } as Partial<StockMouvementInput>)} />
          </label>
          <label className="ef5-champ">
            <span>Date</span>
            <input type="date" value={date ?? ""} onChange={(e) => {
              const d = e.target.value || null;
              setV((x) => avecCoursDeRepli({ ...x, [k("Date")]: d }, auto.current, tables));
            }} />
          </label>
          <div className="ef5-champ">
            <span id={`sk-devise-${cote}`}>Devise</span>
            <div className="ef2-choix sk-devises" role="group" aria-labelledby={`sk-devise-${cote}`}>
              {choixDevises.map((d) => (
                <button key={d} type="button" aria-pressed={devise === d} onClick={() => {
                  if (d === devise) return;
                  // Le cours de l'ancienne devise ne vaut rien pour la nouvelle : il est repris (facture, douane, cours du mois), sinon vidé.
                  auto.current[cote] = true;
                  auto.current[a ? "achatUsd" : "venteUsd"] = true;
                  setV((x) => avecCoursDeRepli({ ...x, [k("Devise")]: d, [k("Cours")]: 0, [k("CoursUsd")]: 0, [k("Lignes")]: avecMontantsTnd(a ? x.achatLignes : x.venteLignes, 0) } as typeof x, auto.current, tables));
                }}>
                  {d}
                </button>
              ))}
            </div>
          </div>
          <div className="ef5-champ">
            <span>Cours (TND pour 1 {devise})</span>
            <span className="sk-cours">
              <ChampNombre valeur={coursEffectif} decimales={5} libelle={`Cours en dinars, ${NOM_COTE[cote].toLowerCase()}`} desactive={devise === "TND"} onChange={(n) => {
                auto.current[cote] = n === 0;
                changer({ [k("Cours")]: n } as Partial<StockMouvementInput>);
              }} />
              {suggere !== null && Math.abs(suggere - cours) > 1e-9 && (
                <button type="button" className="efq-b is-petit" title={`Cours moyen ${devise} du mois : appliquer`} onClick={() => {
                  auto.current[cote] = false;
                  changer({ [k("Cours")]: suggere } as Partial<StockMouvementInput>);
                }}>
                  {suggere.toLocaleString("fr-FR", { maximumFractionDigits: 4 })}
                </button>
              )}
            </span>
            <small>{devise === "TND" ? "Facture en dinars." : "La facture, sinon la douane, sinon le cours moyen du mois."}</small>
          </div>
          {devise !== "TND" && devise !== "USD" && (
            <div className="ef5-champ">
              <span>Cours USD (USD pour 1 {devise})</span>
              <ChampNombre valeur={coursUsd} decimales={6} libelle={`Cours en dollars, ${NOM_COTE[cote].toLowerCase()}`} onChange={(n) => {
                auto.current[a ? "achatUsd" : "venteUsd"] = n === 0;
                changer({ [k("CoursUsd")]: n } as Partial<StockMouvementInput>);
              }} />
            </div>
          )}
        </div>
        <div className="sk-defile">
          <table className="sk-lignes">
            <caption className="sr-only">Produits, {NOM_COTE[cote].toLowerCase()}</caption>
            <thead>
              <tr>
                <th scope="col">Produit</th>
                <th scope="col" className="is-n">Quantité</th>
                <th scope="col">Unité</th>
                <th scope="col" className="is-n">P.U. ({devise})</th>
                <th scope="col" className="is-n">Montant ({devise})</th>
                <th scope="col" className="is-n">Total TND</th>
                <th scope="col"><span className="sr-only">Retirer</span></th>
              </tr>
            </thead>
            <tbody>
              {calculees.map((l, i) => (
                <tr key={i}>
                  <td data-l="Produit"><input className="sk-texte" value={l.designation} aria-label={`Produit ${i + 1}`} onChange={(e) => changerLigne(i, { designation: e.target.value })} /></td>
                  <td data-l="Quantité"><ChampNombre valeur={l.quantite} libelle={`Quantité ${i + 1}`} onChange={(n) => changerLigne(i, { quantite: n })} /></td>
                  <td data-l="Unité">
                    <MenuEtats
                      libelle={`Unité ${i + 1}`}
                      texte={l.unite || "u."}
                      icone={ChevronDown}
                      inverse
                      choix={UNITES.map(([u, nom]) => ({ libelle: nom, icone: (l.unite ?? "") === u ? Check : ChevronDown, onChoisir: () => changerLigne(i, { unite: u }) }))}
                    />
                  </td>
                  <td data-l={`P.U. (${devise})`}><ChampNombre valeur={l.prixUnitaire} decimales={5} libelle={`Prix unitaire ${i + 1}`} onChange={(n) => changerLigne(i, { prixUnitaire: n })} /></td>
                  <td data-l={`Montant (${devise})`} className="is-n">{l.prixUnitaire ? fmtMontant(l.montantDevise) : <ChampNombre valeur={l.montantDevise} libelle={`Montant ${i + 1}`} onChange={(n) => changerLigne(i, { montantDevise: n })} />}</td>
                  <td data-l="Total TND" className="is-n"><b>{l.montantTnd ? fmtMontant(l.montantTnd) : "–"}</b></td>
                  <td>
                    <button type="button" className="efq-menu__bouton" aria-label={`Retirer le produit ${i + 1}`} onClick={() => setLignes((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : [ligneVide()]))}>
                      <Trash2 aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td data-l="Quantité" className="is-n">{fmtQuantiteUnite(t.quantite, unite)}</td>
                <td />
                <td />
                <td data-l={`Montant (${devise})`} className="is-n">{fmtMontant(t.montantDevise)}</td>
                <td data-l="Total TND" className="is-n">{t.montantTnd ? fmtMontant(t.montantTnd) : "–"}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="sk-saisie__gestes">
          <button type="button" className="efq-lien" onClick={() => setLignes((ls) => [...ls, ligneVide()])}>
            <Plus aria-hidden="true" />
            Ajouter un produit
          </button>
          <button type="button" className="efq-lien" onClick={copierAutre}>
            <Copy aria-hidden="true" />
            Reprendre les produits {a ? "de la vente" : "de l'achat"}
          </button>
        </div>
      </div>
      {vue && v[DOC[cote]] && <Document dataUrl={v[DOC[cote]] as string} titre={PIECE_COTE[cote]} />}
    </section>
  );
}

function SaisieDouane({ v, changer, setV, auto, tables, societeId, seul }: SaisieProps) {
  const [vue, setVue] = useState(false);
  const texte = (cle: "douaneNumDeclaration" | "douaneTypeDeclaration" | "douaneExportateur" | "douaneImportateur", libelle: string, large?: boolean) => (
    <label className={cn("ef5-champ", large && "is-large")}>
      <span>{libelle}</span>
      <input value={v[cle]} onChange={(e) => changer({ [cle]: e.target.value } as Partial<StockMouvementInput>)} />
    </label>
  );
  return (
    <section className={cn("sk-saisie", vue && "avec-piece")} aria-label={PIECE_COTE.douane}>
      <div className="sk-saisie__col">
        <header className="sk-saisie__tete">
          {!seul && <h5>{PIECE_COTE.douane}</h5>}
          <PieceCote cote="douane" v={v} setV={setV} auto={auto} tables={tables} societeId={societeId} vue={vue} onVoir={() => setVue((x) => !x)} />
        </header>
        <div className="ef5-grille is-trois">
          {texte("douaneNumDeclaration", "N° de déclaration")}
          <label className="ef5-champ">
            <span>Date</span>
            <input type="date" value={v.douaneDate ?? ""} onChange={(e) => changer({ douaneDate: e.target.value || null })} />
          </label>
          {texte("douaneTypeDeclaration", "Type de déclaration")}
          <div className="ef5-champ">
            <span>Taux de change</span>
            <ChampNombre valeur={v.douaneTauxChange} decimales={5} libelle="Taux de change de la douane" onChange={(n) => setV((x) => avecTauxDouane(x, n, auto.current))} />
            <small>Il devient le cours de l'achat et de la vente quand ceux-ci ne sont pas saisis à la main.</small>
          </div>
          <div className="ef5-champ">
            <span>Valeur en douane (TND)</span>
            <ChampNombre valeur={v.douaneValeurTnd} libelle="Valeur en douane (TND)" onChange={(n) => changer({ douaneValeurTnd: n })} />
          </div>
          <div className="ef5-champ">
            <span>PTFN (TND)</span>
            <ChampNombre valeur={v.douanePtfn} libelle="PTFN (TND)" onChange={(n) => changer({ douanePtfn: n })} />
          </div>
          {texte("douaneExportateur", "Exportateur")}
          {texte("douaneImportateur", "Importateur")}
        </div>
      </div>
      {vue && v.douaneDocDataUrl && <Document dataUrl={v.douaneDocDataUrl} titre={PIECE_COTE.douane} />}
    </section>
  );
}

