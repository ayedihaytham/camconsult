import { useEffect, useRef, useState } from "react";
import { Check, Copy, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { AmountInput } from "@/components/common/AmountInput";
import { cn } from "@/lib/utils";
import { readFileAsDataUrl } from "@/lib/file";
import { coursDuMois, coursParUnite } from "@/lib/coursChange";
import { fmtMontant, fmtQuantiteUnite, totauxCote, uniteCommune } from "@/lib/stockRecap";
import { useCoursChange } from "@/store/coursChange";
import type { StockMouvementInput } from "@/store/stock";
import type { StockLigne, StockMouvement } from "@/types";
import { avecTauxDouane } from "./StockMouvementFormSheet";
import { champsVidesCote, coteRenseigne, type CoteMouvement } from "@/lib/stockLot";
import { changeDe, fmtQuantite } from "@/lib/stockRecap";
import { docUrl, TITRES } from "./StockRecapTable";
import { VisionneuseDocument } from "./VisionneuseDocument";
import { Paperclip } from "lucide-react";
import { demanderConfirmation } from "@/components/common/ConfirmationGlobale";

/** Pièce jointe d'une facture : 8 Mo au plus, comme dans la fenêtre du mouvement. */
const TAILLE_MAX = 8 * 1024 * 1024;
const DEVISES = ["TND", "USD", "EUR", "GBP"];

const arrondi = (n: number) => Math.round((n || 0) * 1000) / 1000;
const ligneVide = (): StockLigne => ({ designation: "", quantite: 0, prixUnitaire: 0, montantDevise: 0, montantTnd: 0, unite: "" });
/** Montant en devise = quantité × P.U. (un montant saisi sans P.U. est gardé) ; en dinars = montant en devise × cours, quand le cours est connu. */
const recalculer = (l: StockLigne, cours: number): StockLigne => {
  const montantDevise = l.prixUnitaire ? arrondi(l.quantite * l.prixUnitaire) : l.montantDevise;
  return { ...l, montantDevise, montantTnd: cours ? arrondi(montantDevise * cours) : l.montantTnd };
};

type Patch = Partial<StockMouvementInput>;

interface EditeurProps {
  m: StockMouvement;
  /** Enregistre les champs modifiés ; une erreur laisse l'éditeur ouvert, rien n'est perdu. */
  onEnregistrer?: (patch: Patch) => Promise<void>;
  onAnnuler?: () => void;
  onRetirer?: () => void;
  /** Intégré à « Tout modifier » : pas de boutons Annuler / Enregistrer, le brouillon remonte à chaque changement. */
  integre?: boolean;
  onBrouillon?: (patch: Patch) => void;
}

/** Choix d'un fichier (PDF ou image) gardé en data URL, avec son nom. */
function useFichier(initial: string | null) {
  const [dataUrl, setDataUrl] = useState<string | null>(initial);
  const [nom, setNom] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const choisir = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > TAILLE_MAX) {
      toast.error("Fichier trop volumineux (8 Mo maximum).");
      return;
    }
    setDataUrl(await readFileAsDataUrl(f));
    setNom(f.name);
  };
  return { dataUrl, setDataUrl, nom, setNom, input, choisir };
}

function BoutonFichier({ fichier, defaut }: { fichier: ReturnType<typeof useFichier>; defaut: string }) {
  return (
    <>
      <input ref={fichier.input} type="file" accept="application/pdf,image/*" className="hidden" onChange={(e) => void fichier.choisir(e.target.files?.[0])} />
      <button type="button" className="stock-ed__fichier" onClick={() => fichier.input.current?.click()} title={fichier.nom ?? defaut}>
        <Upload aria-hidden="true" />
        <span>{fichier.nom ?? (fichier.dataUrl ? defaut : "Joindre la pièce")}</span>
      </button>
    </>
  );
}

function Actions({ enCours, onAnnuler, onEnregistrer, sombre = false }: { enCours: boolean; onAnnuler: () => void; onEnregistrer: () => void; sombre?: boolean }) {
  return (
    <span className="stock-ed__actions">
      <button type="button" className={cn("stock-ed__annuler", sombre && "is-sombre")} onClick={onAnnuler} disabled={enCours}>Annuler</button>
      <button type="button" className="stock-ed__enregistrer" onClick={onEnregistrer} disabled={enCours}>
        <Check aria-hidden="true" />
        {enCours ? "Enregistrement…" : "Enregistrer"}
      </button>
    </span>
  );
}

/** Modification d'une facture (vente ou achat) directement dans sa carte. */
export function EditeurFacture({ m, cote, onEnregistrer, onAnnuler, onRetirer, integre = false, onBrouillon }: EditeurProps & { cote: "vente" | "achat" }) {
  const v = cote === "vente";
  const [tiers, setTiers] = useState(v ? m.client : m.fournisseur);
  const [numero, setNumero] = useState(v ? m.venteNumFacture : m.achatNumFacture);
  const [date, setDate] = useState((v ? m.venteDate : m.achatDate) ?? "");
  const [devise, setDevise] = useState((v ? m.venteDevise : m.achatDevise) || "TND");
  const [cours, setCours] = useState(v ? m.venteCours : m.achatCours);
  const [lignes, setLignes] = useState<StockLigne[]>(() => {
    const l = v ? m.venteLignes : m.achatLignes;
    return l.length > 0 ? l.map((x) => ({ ...x })) : [ligneVide()];
  });
  const [note, setNote] = useState(m.note);
  const fichier = useFichier(v ? m.venteDocDataUrl : m.achatDocDataUrl);
  const [enCours, setEnCours] = useState(false);

  // Cours moyen du mois (page « Cours de change »), proposé à côté du cours.
  const fetchCours = useCoursChange((s) => s.fetch);
  const tousCours = useCoursChange((s) => s.cours);
  const devises = useCoursChange((s) => s.devises);
  useEffect(() => {
    void fetchCours();
  }, [fetchCours]);
  const trouve = devise !== "TND" ? coursDuMois(tousCours, devise, date || null) : undefined;
  const suggere = trouve ? coursParUnite(trouve, devises) : null;

  const coursEffectif = devise === "TND" ? 1 : cours;
  const lignesCalculees = lignes.map((l) => recalculer(l, coursEffectif));
  const t = totauxCote(lignesCalculees, undefined, { cours: coursEffectif, devise });
  const unite = uniteCommune(lignesCalculees) || "u.";
  const changerLigne = (i: number, patch: Partial<StockLigne>) => setLignes((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const choixDevises = DEVISES.includes(devise) ? DEVISES : [...DEVISES, devise];

  function copierAutre() {
    const source = v ? m.achatLignes : m.venteLignes;
    if (source.length === 0) {
      toast.info(v ? "La facture d'achat n'a pas encore de produit." : "La facture de vente n'a pas encore de produit.");
      return;
    }
    setLignes(source.map((l) => ({ ...l, id: undefined })));
    setDevise((v ? m.achatDevise : m.venteDevise) || devise);
    setCours(v ? m.achatCours : m.venteCours);
  }

  function construirePatch(): Patch {
    const utiles = lignesCalculees.filter((l) => l.designation.trim() || l.quantite || l.prixUnitaire);
    const commun = integre ? {} : { note };
    return v
      ? { client: tiers.trim(), venteNumFacture: numero.trim(), venteDate: date || null, venteDevise: devise, venteCours: coursEffectif, venteLignes: utiles, venteDocDataUrl: fichier.dataUrl, ...commun }
      : { fournisseur: tiers.trim(), achatNumFacture: numero.trim(), achatDate: date || null, achatDevise: devise, achatCours: coursEffectif, achatLignes: utiles, achatDocDataUrl: fichier.dataUrl, ...commun };
  }
  useEffect(() => {
    if (integre) onBrouillon?.(construirePatch());
    // Le brouillon suit la saisie.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [integre, tiers, numero, date, devise, cours, lignes, fichier.dataUrl]);

  async function enregistrer() {
    if (!onEnregistrer) return;
    const patch = construirePatch();
    setEnCours(true);
    try {
      await onEnregistrer(patch);
    } catch {
      // Le store a déjà affiché l'erreur ; l'éditeur reste ouvert.
    } finally {
      setEnCours(false);
    }
  }

  return (
    <article className={cn("stock-ed", integre && "is-integre", v ? "is-vente" : "is-achat")} aria-label={`Modification · ${v ? "Facture de vente" : "Facture d'achat"}`}>
      <header className="stock-ed__tete">
        <h3>
          {integre ? (v ? "Facture de vente" : "Facture d'achat") : `Modification · ${v ? "Facture de vente" : "Facture d'achat"}`}
          <span className="stock-ed__resume">
            {fmtQuantiteUnite(t.quantite, unite)} · {fmtMontant(t.montantDevise)} {devise}
            {devise !== "TND" && t.montantTnd ? ` (${fmtMontant(t.montantTnd)} TND)` : ""}
          </span>
        </h3>
        <span className="stock-ed__actions">
          <button type="button" className="stock-ed__copier" onClick={copierAutre}>
            <Copy aria-hidden="true" />
            Copier {v ? "l'achat" : "la vente"}
          </button>
          {integre && <BoutonFichier fichier={fichier} defaut={numero ? `${numero}.pdf` : "Pièce jointe"} />}
          {integre && onRetirer && <button type="button" className="stock-ed__annuler" onClick={onRetirer}>Retirer</button>}
          {!integre && onAnnuler && <Actions enCours={enCours} onAnnuler={onAnnuler} onEnregistrer={() => void enregistrer()} sombre />}
        </span>
      </header>
      {!integre && <div className="stock-ed__barre">
        <span className="stock-ed__titre-pieces">Pièce et suppression</span>
        <span className="stock-ed__actions">
          <BoutonFichier fichier={fichier} defaut={numero ? `${numero}.pdf` : "Pièce jointe"} />
          {onRetirer && (
            <button type="button" className="stock-ed__annuler" onClick={onRetirer}>
              Supprimer {v ? "la vente" : "l'achat"}
            </button>
          )}
        </span>
      </div>}
      <div className="stock-ed__champs">
        <label className="stock-ed__champ stock-ed__champ--large">
          <span>{v ? "Client" : "Fournisseur"}</span>
          <input value={tiers} onChange={(e) => setTiers(e.target.value)} className="uppercase" />
        </label>
        <label className="stock-ed__champ">
          <span>N° facture</span>
          <input value={numero} onChange={(e) => setNumero(e.target.value)} className="font-mono" />
        </label>
        <label className="stock-ed__champ">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="font-mono" />
        </label>
        <div className="stock-ed__champ">
          <span id={`devise-${cote}`}>Devise</span>
          <div role="group" aria-labelledby={`devise-${cote}`} className="stock-ed__devises">
            {choixDevises.map((d) => (
              <button key={d} type="button" aria-pressed={devise === d} onClick={() => setDevise(d)}>{d}</button>
            ))}
          </div>
        </div>
        <div className="stock-ed__champ">
          <span>Cours (TND)</span>
          <div className="flex gap-1.5">
            <AmountInput value={coursEffectif} decimals={4} disabled={devise === "TND"} onValueChange={setCours} aria-label="Cours (TND)" className="stock-ed__input font-mono" />
            {suggere !== null && (
              <button type="button" className="stock-ed__suggere" onClick={() => setCours(suggere)} title={`Cours moyen ${devise} du mois : appliquer`}>
                {suggere.toLocaleString("fr-FR", { maximumFractionDigits: 4 })}
              </button>
            )}
          </div>
        </div>
      </div>
      <table className="stock-ed__lignes">
        <thead>
          <tr>
            <th className="text-left">Produit</th>
            <th>Qté</th>
            <th>P.U. ({devise})</th>
            <th>Montant ({devise})</th>
            <th>Total TND</th>
            <th aria-label="Retirer" />
          </tr>
        </thead>
        <tbody>
          {lignesCalculees.map((l, i) => (
            <tr key={i}>
              <td className="text-left">
                <input value={l.designation} onChange={(e) => changerLigne(i, { designation: e.target.value })} aria-label={`Produit ${i + 1}`} />
              </td>
              <td><AmountInput value={l.quantite} decimals={3} onValueChange={(n) => changerLigne(i, { quantite: n })} aria-label={`Quantité ${i + 1}`} className="stock-ed__input text-right font-mono" /></td>
              <td><AmountInput value={l.prixUnitaire} decimals={5} onValueChange={(n) => changerLigne(i, { prixUnitaire: n })} aria-label={`Prix unitaire ${i + 1}`} className="stock-ed__input text-right font-mono" /></td>
              <td className="font-mono font-semibold">{fmtMontant(l.montantDevise)}</td>
              <td className="font-mono font-bold">{fmtMontant(l.montantTnd)}</td>
              <td>
                <button type="button" className="stock-ed__retirer" onClick={() => void demanderConfirmation({ titre: "Supprimer ce produit ?", message: `La ligne ${i + 1} sera retirée de la facture.` }).then((ok) => { if (ok) setLignes((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : [ligneVide()])); })} aria-label={`Retirer la ligne ${i + 1}`}>
                  <Trash2 aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <footer className="stock-ed__pied">
        <button type="button" className="stock-ed__ajouter" onClick={() => setLignes((ls) => [...ls, ligneVide()])}>
          <Plus aria-hidden="true" />
          Ajouter une ligne
        </button>
        {!integre && <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note du lot (optionnelle)…" aria-label="Note du lot" className="stock-ed__note" />}
        {!integre && onAnnuler && <Actions enCours={enCours} onAnnuler={onAnnuler} onEnregistrer={() => void enregistrer()} />}
      </footer>
    </article>
  );
}

/** Modification de la déclaration douanière directement dans sa carte. */
export function EditeurDouane({ m, onEnregistrer, onAnnuler, onRetirer, integre = false, onBrouillon }: EditeurProps) {
  const [numero, setNumero] = useState(m.douaneNumDeclaration);
  const [date, setDate] = useState(m.douaneDate ?? "");
  const [taux, setTaux] = useState(m.douaneTauxChange);
  const [valeur, setValeur] = useState(m.douaneValeurTnd);
  const [ptfn, setPtfn] = useState(m.douanePtfn);
  const [type, setType] = useState(m.douaneTypeDeclaration);
  const [exportateur, setExportateur] = useState(m.douaneExportateur);
  const [importateur, setImportateur] = useState(m.douaneImportateur);
  const fichier = useFichier(m.douaneDocDataUrl);
  const [enCours, setEnCours] = useState(false);

  const champsDouane = (): Patch => ({ douaneNumDeclaration: numero.trim(), douaneDate: date || null, douaneTauxChange: taux, douaneValeurTnd: valeur, douanePtfn: ptfn, douaneTypeDeclaration: type.trim(), douaneExportateur: exportateur.trim(), douaneImportateur: importateur.trim(), douaneDocDataUrl: fichier.dataUrl });
  useEffect(() => {
    if (integre) onBrouillon?.(champsDouane());
    // Le brouillon suit la saisie.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [integre, numero, date, taux, valeur, ptfn, type, exportateur, importateur, fichier.dataUrl]);

  async function enregistrer() {
    if (!onEnregistrer) return;
    const base: StockMouvementInput = { ...m, douaneNumDeclaration: numero.trim(), douaneDate: date || null, douaneValeurTnd: valeur, douanePtfn: ptfn, douaneTypeDeclaration: type.trim(), douaneExportateur: exportateur.trim(), douaneImportateur: importateur.trim(), douaneDocDataUrl: fichier.dataUrl };
    // Même règle que la fenêtre du mouvement : le taux de la douane remplace un cours vide ou qui le suivait déjà.
    const suite = avecTauxDouane(base, taux);
    const patch: Patch = {
      douaneNumDeclaration: suite.douaneNumDeclaration, douaneDate: suite.douaneDate, douaneTauxChange: suite.douaneTauxChange, douaneValeurTnd: suite.douaneValeurTnd, douanePtfn: suite.douanePtfn,
      douaneTypeDeclaration: suite.douaneTypeDeclaration, douaneExportateur: suite.douaneExportateur, douaneImportateur: suite.douaneImportateur, douaneDocDataUrl: suite.douaneDocDataUrl,
      achatCours: suite.achatCours, achatLignes: suite.achatLignes, venteCours: suite.venteCours, venteLignes: suite.venteLignes,
    };
    setEnCours(true);
    try {
      await onEnregistrer(patch);
    } catch {
      // Le store a déjà affiché l'erreur ; l'éditeur reste ouvert.
    } finally {
      setEnCours(false);
    }
  }

  return (
    <article className={cn("stock-ed stock-ed--douane", integre && "is-integre")} aria-label="Modification · Douane">
      <header className="stock-ed__tete">
        <h3 className="stock-ed__tete-douane">{integre ? "Douane · déclaration" : "Modification · Douane"}</h3>
        <span className="stock-ed__actions">
          <BoutonFichier fichier={fichier} defaut={numero ? `${numero.replace(/\s+/g, "_")}.pdf` : "Pièce jointe"} />
          {onRetirer && <button type="button" className={cn("stock-ed__annuler", !integre && "is-sombre")} onClick={onRetirer}>Retirer</button>}
          {!integre && onAnnuler && <Actions enCours={enCours} onAnnuler={onAnnuler} onEnregistrer={() => void enregistrer()} sombre />}
        </span>
      </header>
      <div className="stock-ed__champs stock-ed__champs--douane">
        <label className="stock-ed__champ stock-ed__champ--large">
          <span>N° déclaration</span>
          <input value={numero} onChange={(e) => setNumero(e.target.value)} className="font-mono" />
        </label>
        <label className="stock-ed__champ">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="font-mono" />
        </label>
        <div className="stock-ed__champ">
          <span>Cours douane</span>
          <AmountInput value={taux} decimals={5} onValueChange={setTaux} aria-label="Cours douane" className="stock-ed__input font-mono" />
        </div>
        <div className="stock-ed__champ">
          <span>Val. douane (TND)</span>
          <AmountInput value={valeur} decimals={3} onValueChange={setValeur} aria-label="Valeur en douane (TND)" className="stock-ed__input font-mono" />
        </div>
        <div className="stock-ed__champ">
          <span>PTFN (TND)</span>
          <AmountInput value={ptfn} decimals={3} onValueChange={setPtfn} aria-label="PTFN (TND)" className="stock-ed__input font-mono" />
        </div>
        <label className="stock-ed__champ">
          <span>Type</span>
          <input value={type} onChange={(e) => setType(e.target.value)} />
        </label>
        <label className="stock-ed__champ stock-ed__champ--large">
          <span>Exportateur</span>
          <input value={exportateur} onChange={(e) => setExportateur(e.target.value)} />
        </label>
        <label className="stock-ed__champ stock-ed__champ--large">
          <span>Importateur</span>
          <input value={importateur} onChange={(e) => setImportateur(e.target.value)} />
        </label>
      </div>
    </article>
  );
}

/** Champs d'un lot que l'on renvoie au serveur (le reste est calculé par lui). */
function versSaisie(m: StockMouvementInput & Partial<StockMouvement>): StockMouvementInput {
  const { id: _id, ordre: _ordre, ecart: _ecart, ecartUnite: _ecartUnite, ecartParDesignation: _ecartParDesignation, creeLe: _creeLe, majLe: _majLe, ...saisie } = m as StockMouvement;
  return saisie;
}

/** « Tout modifier » : la marchandise, les deux factures et la douane dans une seule page, enregistrées ensemble. */
export function EditionComplete({ m, societeNom, onEnregistrer, onAnnuler, onFenetre }: { m: StockMouvement; societeNom?: string; onEnregistrer: (patch: Partial<StockMouvementInput>) => Promise<void>; onAnnuler: () => void; /** Ouvre la fenêtre du mouvement (import de PDF, cours en USD). */ onFenetre?: () => void }) {
  const [nature, setNature] = useState(m.natureMarchandise);
  const [note, setNote] = useState(m.note);
  const [presents, setPresents] = useState<Record<CoteMouvement, boolean>>(() => ({
    vente: coteRenseigne(m, "vente"),
    achat: coteRenseigne(m, "achat"),
    douane: coteRenseigne(m, "douane"),
  }));
  const brouillons = useRef<Partial<Record<CoteMouvement, Patch>>>({});
  const [, rafraichir] = useState(0);
  const recevoir = (cote: CoteMouvement) => (p: Patch) => {
    brouillons.current[cote] = p;
    rafraichir((n) => n + 1);
  };
  const [cotePiece, setCotePiece] = useState<CoteMouvement | null>(null);
  const [enCours, setEnCours] = useState(false);

  /** Le lot tel qu'il sera enregistré : la saisie de chaque carte, les côtés décochés vidés, puis le taux de la douane appliqué. */
  function assembler(): StockMouvementInput {
    let base: StockMouvementInput = { ...versSaisie(m), natureMarchandise: nature.trim(), note };
    for (const cote of ["vente", "achat"] as const) base = presents[cote] ? { ...base, ...brouillons.current[cote] } : { ...base, ...champsVidesCote(cote) };
    if (presents.douane) {
      const d = brouillons.current.douane ?? {};
      base = avecTauxDouane({ ...base, ...d }, d.douaneTauxChange ?? base.douaneTauxChange);
    } else base = { ...base, ...champsVidesCote("douane") };
    return base;
  }

  const apercu = assembler();
  const qAchat = totauxCote(apercu.achatLignes, undefined, changeDe(apercu as StockMouvement, "achat"));
  const qVente = totauxCote(apercu.venteLignes, undefined, changeDe(apercu as StockMouvement, "vente"));
  const unite = uniteCommune([...apercu.achatLignes, ...apercu.venteLignes]) || "u.";
  const reste = qAchat.quantite - qVente.quantite;
  const marge = qVente.montantTnd - qAchat.montantTnd;

  async function enregistrer() {
    if (!nature.trim()) {
      toast.error("Indiquez la marchandise du lot.");
      return;
    }
    if (!presents.vente && !presents.achat && !presents.douane) {
      toast.error("Un lot garde au moins une pièce : vente, achat ou douane.");
      return;
    }
    setEnCours(true);
    try {
      await onEnregistrer(assembler());
    } catch {
      // Le store a déjà affiché l'erreur ; la saisie reste à l'écran.
    } finally {
      setEnCours(false);
    }
  }

  const piecesDispo = (["vente", "achat", "douane"] as const).filter((c) => docUrl(m, c));
  const pieceAffichee = cotePiece && docUrl(m, cotePiece) ? cotePiece : null;

  return (
    <div className={cn("stock-tout", pieceAffichee && "avec-piece")}>
      <div className="stock-tout__colonne">
        <div className="stock-tout__bandeau">
          <p><b>Modification complète du lot :</b> modifiez la marchandise et les factures ci-dessous puis cliquez sur Enregistrer.</p>
          {onFenetre && <button type="button" className="stock-tout__fenetre" onClick={onFenetre}>Import PDF et cours USD…</button>}
          <button type="button" className="stock-ed__enregistrer" onClick={() => void enregistrer()} disabled={enCours}>
            <Check aria-hidden="true" />
            {enCours ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>

        <section className="stock-tout__infos" aria-label="Informations du lot">
          <header>
            <h3>Informations du lot</h3>
            <span className="stock-ed__actions">
              {(["vente", "achat", "douane"] as const).map((c) => (
                <button key={c} type="button" aria-pressed={presents[c]} className="stock-tout__cote" onClick={() => setPresents((p) => ({ ...p, [c]: !p[c] }))}>
                  {presents[c] ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
                  {c === "vente" ? "Vente" : c === "achat" ? "Achat" : "Douane"}
                </button>
              ))}
              <button
                type="button"
                className="stock-tout__cote"
                aria-pressed={Boolean(pieceAffichee)}
                disabled={piecesDispo.length === 0}
                title={piecesDispo.length === 0 ? "Aucune pièce jointe à ce lot" : undefined}
                onClick={() => setCotePiece(pieceAffichee ? null : piecesDispo[0])}
              >
                <Paperclip aria-hidden="true" />
                {pieceAffichee ? "Masquer la pièce" : "Voir pièce à côté"}
              </button>
            </span>
          </header>
          <div className="stock-ed__champs stock-tout__champs">
            <label className="stock-ed__champ stock-ed__champ--large">
              <span>Marchandise *</span>
              <input value={nature} onChange={(e) => setNature(e.target.value)} />
            </label>
            <div className="stock-ed__champ">
              <span>Société</span>
              <p className="stock-tout__fixe">{societeNom ?? "—"}</p>
            </div>
            <label className="stock-ed__champ stock-ed__champ--large">
              <span>Note du lot</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note éventuelle…" />
            </label>
          </div>
        </section>

        {presents.vente && <EditeurFacture m={m} cote="vente" integre onBrouillon={recevoir("vente")} onRetirer={() => setPresents((p) => ({ ...p, vente: false }))} />}
        {presents.achat && <EditeurFacture m={m} cote="achat" integre onBrouillon={recevoir("achat")} onRetirer={() => setPresents((p) => ({ ...p, achat: false }))} />}
        {presents.douane && <EditeurDouane m={m} integre onBrouillon={recevoir("douane")} onRetirer={() => setPresents((p) => ({ ...p, douane: false }))} />}

        <div className="stock-bilan" aria-label="Bilan du lot modifié">
          <dl>
            <div>
              <dt>Achat · vente</dt>
              <dd>{fmtQuantiteUnite(qAchat.quantite, unite)} · {fmtQuantiteUnite(qVente.quantite, unite)}</dd>
            </div>
            <div>
              <dt>Reste en stock</dt>
              <dd className={reste === 0 ? "is-ok" : "is-alerte"}>{fmtQuantite(reste)}{reste === 0 ? " (Soldé)" : ""}</dd>
            </div>
            {presents.vente && presents.achat && (
              <div>
                <dt>Marge TND</dt>
                <dd className={marge >= 0 ? "is-ok" : "is-alerte"}>{marge > 0 ? "+" : ""}{fmtMontant(marge)} TND</dd>
              </div>
            )}
          </dl>
          <div className="stock-bilan__actions">
            <button type="button" className="stock-bilan__supprimer" onClick={onAnnuler} disabled={enCours}>Annuler</button>
            <button type="button" className="stock-ed__enregistrer stock-tout__enregistrer" onClick={() => void enregistrer()} disabled={enCours}>
              <Check aria-hidden="true" />
              {enCours ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </div>
      </div>

      {pieceAffichee && (
        <aside className="stock-tout__piece" aria-label="Pièce jointe">
          <div role="group" aria-label="Pièce à afficher" className="stock-lot__pieces">
            {piecesDispo.map((c) => (
              <button key={c} type="button" aria-pressed={pieceAffichee === c} onClick={() => setCotePiece(c)}>
                {c === "vente" ? "Vente" : c === "achat" ? "Achat" : "Douane"}
              </button>
            ))}
          </div>
          <VisionneuseDocument dataUrl={docUrl(m, pieceAffichee) as string} titre={TITRES[pieceAffichee]} className="h-[calc(100vh-12rem)] min-h-80" />
        </aside>
      )}
    </div>
  );
}
