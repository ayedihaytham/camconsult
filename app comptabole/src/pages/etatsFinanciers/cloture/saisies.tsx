import { useRef, useState, type DragEvent } from "react";
import { toast } from "sonner";
import { AlertTriangle, Check, FileSpreadsheet, Upload } from "lucide-react";
import { lireTamponClasseur, messageImport } from "@/lib/fichierImport";
import { lireMontant, montant, pluriel } from "@/lib/etatsFinanciers/cloture";
import {
  comptesSeulement,
  lignesDeBalancePdf,
  lireBalanceClasseur,
  parseBalanceRows,
  raisonDuRefus,
  tableauDeBalancePdf,
  type BalanceImportRow,
} from "@/lib/etatsFinanciers/importBalance";
import { lirePdfParOcr } from "@/lib/ocrPdf";
import { lireFichierPdf, nombreDeCaracteres } from "@/lib/pdfToTables";
import { messageIgnoreesDate, parseRows } from "@/lib/etatsFinanciers/importBiens";
import { suggestAffectatFromCompte } from "@/lib/etatsFinanciers/pcgClassement";
import { POSTE_OPTIONS } from "@/lib/etatsFinanciers/postes";
import { cn } from "@/lib/utils";
import { useBalances } from "@/store/balances";
import { useImmobilisations, type BulkBienInput } from "@/store/immobilisations";
import type { BalanceLigne, ImmoBien } from "@/types";
import { CarteSaisie, Champ } from "./pieces";
import type { Cloture } from "./useCloture";

/* Les cartes de saisie de la clôture (docs/etats-financiers-cloture.md) : une carte au-dessus de la table, ses erreurs à côté du champ. */

const virgule = (n: number | undefined) => (n ? String(Math.round(n * 1000) / 1000).replace(".", ",") : "");
const nomPoste = (poste: string) => POSTE_OPTIONS.find((o) => o.value === poste)?.label ?? poste;

/** Lit le premier onglet d'un classeur (Excel ou CSV) en lignes brutes. */
async function lireClasseur(fichier: File, dates = false): Promise<unknown[][]> {
  const buf = await lireTamponClasseur(fichier);
  const XLSX = await import("xlsx");
  const wb = XLSX.read(buf, { type: "array", cellDates: dates });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" }) as unknown[][];
}

/** La zone de dépôt d'un fichier : glisser-déposer, ou choisir sur l'ordinateur. */
function Depot({
  titre,
  onFichier,
  alerte,
  accept = ".xlsx,.xls,.csv",
  lecture,
}: {
  titre: string;
  onFichier: (f: File) => void;
  alerte?: string;
  accept?: string;
  /** Lecture en cours (PDF, reconnaissance de caractères) : affichée à la place de l'invite, dépôt bloqué. */
  lecture?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);
  const deposer = (e: DragEvent) => {
    e.preventDefault();
    setSurvol(false);
    const f = e.dataTransfer.files?.[0];
    if (f) onFichier(f);
  };
  return (
    <div
      className={cn("ef5-depot", survol && "is-survol")}
      onDragOver={(e) => {
        e.preventDefault();
        setSurvol(true);
      }}
      onDragLeave={() => setSurvol(false)}
      onDrop={deposer}
    >
      <FileSpreadsheet aria-hidden="true" />
      <p aria-live="polite">
        {lecture || (
          <>
            <b>{titre}</b> ou choisissez-le sur l'ordinateur.
          </>
        )}
      </p>
      <button type="button" className="efq-b is-plein" disabled={Boolean(lecture)} onClick={() => ref.current?.click()}>
        <Upload aria-hidden="true" />
        Choisir un fichier
      </button>
      <input
        ref={ref}
        type="file"
        hidden
        accept={accept}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onFichier(f);
        }}
      />
      {alerte && (
        <p className="ef5-alerte">
          <AlertTriangle aria-hidden="true" />
          {alerte}
        </p>
      )}
    </div>
  );
}

/* ---------- Une ligne de balance ---------- */
export function FormLigne({ c, ligne, onFermer }: { c: Cloture; ligne?: BalanceLigne; onFermer: () => void }) {
  const addLigne = useBalances((s) => s.addLigne);
  const updateLigne = useBalances((s) => s.updateLigne);
  const [v, setV] = useState(() => ({
    compte: ligne?.compte ?? "",
    code: ligne?.affectat ?? "",
    dossier: false,
    libelle: ligne?.libelle ?? "",
    debit: virgule(ligne?.debit),
    credit: virgule(ligne?.credit),
  }));
  const [essai, setEssai] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const d = lireMontant(v.debit);
  const cr = lireMontant(v.credit);
  const code = v.code.trim().toUpperCase();
  const connu = code ? c.codes.get(code) : undefined;
  const err = {
    compte: !/^\d{3,12}$/.test(v.compte.trim())
      ? "Un numéro de 3 à 12 chiffres."
      : c.lignes.some((l) => l.compte === v.compte.trim() && l.id !== ligne?.id)
        ? "Ce compte est déjà dans la balance."
        : "",
    montant: d === null || cr === null ? "Montant illisible : chiffres et virgule seulement." : "",
  };
  const ok = !err.compte && !err.montant;
  const suggere = suggestAffectatFromCompte(v.compte.trim());
  const proposes = [suggere, ...c.grilleCodes.filter((g) => g.poste && g.code !== suggere && famille(g.poste) === familleCompte(v.compte)).slice(0, 5).map((g) => g.code)]
    .filter((x): x is string => Boolean(x && c.codes.get(x)?.poste));
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setV((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const enregistrer = async () => {
    setEssai(true);
    if (!ok || !c.balance || occupe) return;
    setOccupe(true);
    const data = { compte: v.compte.trim(), libelle: v.libelle.trim(), debit: d ?? 0, credit: cr ?? 0, affectat: code, scopeSociete: v.dossier };
    try {
      if (ligne) await updateLigne(c.balance.id, ligne.id, data);
      else await addLigne(c.balance.id, data);
      c.rafraichirPostes();
      toast.success(ligne ? `Ligne ${data.compte} modifiée` : `Ligne ${data.compte} ajoutée`);
      onFermer();
    } catch {
      setOccupe(false);
    }
  };

  return (
    <CarteSaisie
      titre={ligne ? `Ligne ${ligne.compte}` : "Nouvelle ligne de balance"}
      sous={`Balance ${c.exercice}`}
      onFermer={onFermer}
      pied={
        <>
          <span className="ef5-solde-calc">
            Solde : <b>{d !== null && cr !== null ? montant(d - cr) : "–"}</b>
          </span>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="button" className="efq-b is-plein" disabled={occupe} onClick={() => void enregistrer()}>
            {ligne ? "Enregistrer" : "Ajouter la ligne"}
          </button>
        </>
      }
    >
      <div className="ef5-grille">
        <Champ libelle="N° de compte" erreur={essai ? err.compte : null}>
          <input inputMode="numeric" value={v.compte} onChange={set("compte")} placeholder="411000" autoFocus />
        </Champ>
        <Champ
          libelle="Code AFFECTAT"
          aide={
            !code
              ? "Facultatif ; sans code, la ligne attend son affectation."
              : !connu
                ? "Code absent de la grille : la ligne restera sans poste."
                : connu.poste
                  ? `${connu.libelle}, poste « ${nomPoste(connu.poste)} »`
                  : `${connu.libelle} : ce code n'a pas encore de poste.`
          }
        >
          <input value={v.code} onChange={set("code")} placeholder="AC32" />
        </Champ>
        {proposes.length > 0 && (
          <div className="ef5-proposes is-large" role="group" aria-label="Codes proposés pour cette classe de compte">
            {proposes.map((k) => (
              <button key={k} type="button" aria-pressed={code === k} onClick={() => setV((x) => ({ ...x, code: k }))}>
                <b>{k}</b>
                {c.codes.get(k)?.libelle}
              </button>
            ))}
          </div>
        )}
        <label className="ef5-case is-large">
          <input type="checkbox" checked={v.dossier} onChange={set("dossier")} />
          <span>Limiter ce code à ce dossier : le classement de ce compte ne change pas pour les autres sociétés.</span>
        </label>
        <Champ libelle="Intitulé du compte" large>
          <input value={v.libelle} onChange={set("libelle")} placeholder="Clients et comptes rattachés" />
        </Champ>
        <Champ libelle="Mouvements débit" erreur={essai ? err.montant : null}>
          <input inputMode="decimal" value={v.debit} onChange={set("debit")} placeholder="0,000" />
        </Champ>
        <Champ libelle="Mouvements crédit">
          <input inputMode="decimal" value={v.credit} onChange={set("credit")} placeholder="0,000" />
        </Champ>
      </div>
    </CarteSaisie>
  );
}
const famille = (poste: string) => (poste.startsWith("cpc.") ? "cpc" : "bilan");
const familleCompte = (compte: string) => (/^[67]/.test(compte.trim()) ? "cpc" : "bilan");

/* ---------- Import de la balance ---------- */
interface LigneLue extends BalanceImportRow {
  devine: boolean;
  dossier: boolean;
}

export function FormImport({ c, onFermer }: { c: Cloture; onFermer: () => void }) {
  const grilleComptes = useBalances((s) => s.grilleComptes);
  const grilleComptesSociete = useBalances((s) => s.grilleComptesSociete);
  const replaceLignes = useBalances((s) => s.replaceLignes);
  const [rows, setRows] = useState<LigneLue[] | null>(null);
  const [nomFichier, setNomFichier] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [lecture, setLecture] = useState("");

  const lire = async (f: File) => {
    const estPdf = /\.pdf$/i.test(f.name);
    try {
      let parsed: ReturnType<typeof parseBalanceRows> & { raw: unknown[][] };
      if (estPdf) {
        // Lu dans le navigateur : le PDF n'est jamais envoyé au serveur. Un PDF scanné (sans texte) passe par la reconnaissance de caractères.
        setLecture("Lecture du PDF…");
        let pages = await lireFichierPdf(f);
        if (nombreDeCaracteres(pages) === 0) {
          pages = await lirePdfParOcr(f, { onProgression: ({ page, pages: total }) => setLecture(`Reconnaissance de caractères : page ${page} sur ${total}…`) });
          if (nombreDeCaracteres(pages) === 0) {
            toast.error("Aucun texte reconnu sur ce scan : image trop floue, trop sombre ou de travers.");
            return;
          }
        }
        const raw = lignesDeBalancePdf(pages) ?? tableauDeBalancePdf(pages);
        const lu = parseBalanceRows(raw);
        parsed = { raw, ...lu, rows: comptesSeulement(lu.rows) };
      } else {
        parsed = lireBalanceClasseur(await import("xlsx"), await lireTamponClasseur(f));
      }
      if (!parsed.montantsTrouves || parsed.rows.length === 0) {
        toast.error(raisonDuRefus(parsed, parsed.raw));
        return;
      }
      // Code par priorité : appris pour ce dossier, appris pour le cabinet, puis deviné d'après la classe du compte (à relire).
      const propre = new Map(grilleComptesSociete.map((x) => [x.compte, x.affectatCode]));
      const appris = new Map(grilleComptes.map((x) => [x.compte, x.affectatCode]));
      setRows(
        parsed.rows.map((l) => {
          if (l.affectat) return { ...l, devine: false, dossier: false };
          const p = propre.get(l.compte);
          if (p) return { ...l, affectat: p, devine: false, dossier: true };
          const a = appris.get(l.compte);
          if (a) return { ...l, affectat: a, devine: false, dossier: false };
          const g = suggestAffectatFromCompte(l.compte);
          return { ...l, affectat: g ?? "", devine: Boolean(g), dossier: false };
        }),
      );
      setNomFichier(f.name);
    } catch (e) {
      toast.error(messageImport(e, estPdf ? "PDF illisible : essayez l'export Excel de la balance." : "Fichier illisible : export Excel (.xlsx, .xls) ou CSV attendu."));
    } finally {
      setLecture("");
    }
  };
  const maj = (i: number, k: "affectat" | "dossier", val: string | boolean) =>
    setRows((rs) => rs && rs.map((r, j) => (j === i ? { ...r, [k]: val, ...(k === "affectat" ? { devine: false } : {}) } : r)));

  const td = rows?.reduce((t, r) => t + r.debit, 0) ?? 0;
  const tc = rows?.reduce((t, r) => t + r.credit, 0) ?? 0;
  const tsd = rows?.reduce((t, r) => t + Math.max(r.debit - r.credit, 0), 0) ?? 0;
  const tsc = rows?.reduce((t, r) => t + Math.max(r.credit - r.debit, 0), 0) ?? 0;
  const devines = rows?.filter((r) => r.devine).length ?? 0;
  const sansPoste = rows?.filter((r) => !c.codes.get(r.affectat.trim().toUpperCase())?.poste).length ?? 0;
  const illisibles = rows?.filter((r) => Object.keys(r.amountErrors).length > 0).length ?? 0;
  const equilibre = Math.abs(td - tc) < 0.01;

  const importer = async () => {
    if (!rows || !c.balance || illisibles || occupe) return;
    setOccupe(true);
    try {
      await replaceLignes(
        c.balance.id,
        rows.map((r) => ({
          compte: r.compte,
          libelle: r.libelle,
          debit: r.debit,
          credit: r.credit,
          affectat: r.affectat.trim().toUpperCase(),
          scopeSociete: r.dossier,
        })),
        c.societe?.id,
      );
      c.rafraichirPostes();
      toast.success(`${pluriel(rows.length, "ligne importée", "lignes importées")} dans la balance ${c.exercice}`);
      onFermer();
    } catch {
      setOccupe(false);
    }
  };

  return (
    <CarteSaisie
      large
      titre={`Importer la balance ${c.exercice}`}
      sous="Colonnes de la balance : Numéro de compte, Intitulé des comptes, Mouvements débit et crédit, Soldes débit et crédit (recalculés), Affectat. Sans titres de colonnes, elles sont reconnues d'après leur contenu."
      onFermer={onFermer}
      pied={
        rows && (
          <>
            <span className="ef5-solde-calc">
              {pluriel(rows.length, "ligne")}, débit {montant(td)}, crédit {montant(tc)}
            </span>
            <button type="button" className="efq-b" onClick={() => setRows(null)}>
              Changer de fichier
            </button>
            <button type="button" className="efq-b is-plein" disabled={illisibles > 0 || occupe} onClick={() => void importer()}>
              Importer {pluriel(rows.length, "ligne")}
            </button>
          </>
        )
      }
    >
      {!rows ? (
        <Depot
          titre="Déposez la balance : export Excel (.xlsx, .xls), CSV ou PDF (texte ou scanné)"
          onFichier={(f) => void lire(f)}
          accept=".xlsx,.xls,.csv,.pdf,application/pdf"
          lecture={lecture}
          alerte={c.lignes.length ? `L'import remplace les ${pluriel(c.lignes.length, "ligne")} actuelles de la balance ${c.exercice}.` : undefined}
        />
      ) : (
        <>
          <p className={cn("ef5-verif", equilibre && !illisibles ? "is-ok" : "is-ko")}>
            {equilibre && !illisibles ? <Check aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}
            {nomFichier} : {equilibre ? "débit = crédit." : `écart de ${montant(td - tc)} entre débit et crédit.`}{" "}
            {illisibles ? `${pluriel(illisibles, "montant illisible", "montants illisibles")} : corrigez le fichier puis relisez-le. ` : ""}
            {devines ? `${pluriel(devines, "code deviné", "codes devinés")} d'après la classe du compte, à relire. ` : ""}
            {sansPoste ? `${pluriel(sansPoste, "ligne")} sans poste reconnu.` : ""}
          </p>
          <div className="ef-defile ef5-apercu">
            <table className="ef-balance is-dense">
              <caption className="sr-only">Aperçu de l'import</caption>
              <thead>
                <tr>
                  <th scope="col">Numéro de compte</th>
                  <th scope="col">Intitulé des comptes</th>
                  <th scope="col">Mouvements débit</th>
                  <th scope="col">Mouvements crédit</th>
                  <th scope="col">Soldes débit</th>
                  <th scope="col">Soldes crédit</th>
                  <th scope="col">Code</th>
                  <th scope="col">Ce dossier seulement</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.sourceRow}-${r.compte}`} className={cn(r.devine && "is-devine", Object.keys(r.amountErrors).length > 0 && "is-libre")}>
                    <td className="ef-compte" data-libelle="Compte">{r.compte}</td>
                    <td data-libelle="Intitulé">{r.libelle}</td>
                    <td data-libelle="Mouvements débit">{r.amountErrors.debit ? <span className="efq-ton is-rouge">{r.debitRaw}</span> : montant(r.debit)}</td>
                    <td data-libelle="Mouvements crédit">{r.amountErrors.credit ? <span className="efq-ton is-rouge">{r.creditRaw}</span> : montant(r.credit)}</td>
                    <td data-libelle="Solde débit">{r.debit > r.credit ? montant(r.debit - r.credit) : ""}</td>
                    <td data-libelle="Solde crédit">{r.credit > r.debit ? montant(r.credit - r.debit) : ""}</td>
                    <td data-libelle="Code">
                      <input
                        className="ef5-code"
                        aria-label={`Code AFFECTAT du compte ${r.compte}`}
                        value={r.affectat}
                        onChange={(e) => maj(i, "affectat", e.target.value)}
                      />
                      {r.devine && <small className="ef5-devine">Deviné, à relire</small>}
                    </td>
                    <td data-libelle="Ce dossier seulement">
                      <input
                        type="checkbox"
                        aria-label={`Limiter le code du compte ${r.compte} à ce dossier`}
                        checked={r.dossier}
                        onChange={(e) => maj(i, "dossier", e.target.checked)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>Totaux</th>
                  <td data-libelle="Mouvements débit">{montant(td)}</td>
                  <td data-libelle="Mouvements crédit">{montant(tc)}</td>
                  <td data-libelle="Soldes débit">{montant(tsd)}</td>
                  <td data-libelle="Soldes crédit">{montant(tsc)}</td>
                  <td colSpan={2}>{equilibre ? "Équilibrée" : <span className="efq-ton is-rouge">Écart {montant(td - tc)}</span>}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </CarteSaisie>
  );
}

/* ---------- Nouvel exercice ---------- */
export function FormExercice({ c, onFermer, onCree }: { c: Cloture; onFermer: () => void; onCree: (balanceId: string) => void }) {
  const create = useBalances((s) => s.create);
  const annees = c.exercices.map((x) => Number(x.exercice)).filter(Number.isFinite);
  const [annee, setAnnee] = useState(String(annees.length ? Math.max(...annees) + 1 : new Date().getFullYear() - 1));
  const [note, setNote] = useState("");
  const [essai, setEssai] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const a = annee.trim();
  const err = !/^\d{4}$/.test(a) ? "Une année sur quatre chiffres, par exemple 2027." : c.exercices.some((x) => x.exercice === a) ? `L'exercice ${a} existe déjà.` : "";
  const creer = async () => {
    setEssai(true);
    if (err || !c.societe || occupe) return;
    setOccupe(true);
    try {
      const b = await create(c.societe.id, a, note.trim());
      toast.success(`Exercice ${a} créé : importez sa balance`);
      onCree(b.id);
    } catch {
      setOccupe(false);
    }
  };
  return (
    <CarteSaisie
      titre="Nouvel exercice"
      sous="L'exercice s'ouvre vide ; sa balance s'importe ensuite."
      onFermer={onFermer}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="button" className="efq-b is-plein" disabled={occupe} onClick={() => void creer()}>
            Créer l'exercice
          </button>
        </>
      }
    >
      <div className="ef5-grille">
        <Champ libelle="Exercice" erreur={essai ? err : null}>
          <input inputMode="numeric" value={annee} onChange={(e) => setAnnee(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void creer()} autoFocus />
        </Champ>
        <Champ libelle="Note" aide="Facultative, par exemple « balance provisoire »." large>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </Champ>
      </div>
    </CarteSaisie>
  );
}

/* ---------- Un bien du registre ---------- */
const aujourdhui = () => new Date().toISOString().slice(0, 10);

export function FormBien({ c, bien, onFermer }: { c: Cloture; bien?: ImmoBien; onFermer: () => void }) {
  const addBien = useImmobilisations((s) => s.addBien);
  const updateBien = useImmobilisations((s) => s.updateBien);
  const [v, setV] = useState(() => ({
    cat: bien?.categorieId ?? c.categories[0]?.id ?? "",
    libelle: bien?.libelle ?? "",
    date: bien?.dateAcquisition ?? aujourdhui(),
    taux: virgule(bien?.taux ?? c.categories[0]?.taux),
    cout: virgule(bien?.coutAcquisition),
  }));
  const [essai, setEssai] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  const cout = lireMontant(v.cout);
  const taux = lireMontant(v.taux);
  const err = {
    cat: v.cat ? "" : "Choisissez une catégorie.",
    libelle: v.libelle.trim() ? "" : "Le libellé est obligatoire.",
    date: /^\d{4}-\d{2}-\d{2}$/.test(v.date) ? "" : "Une date d'acquisition.",
    cout: cout !== null && cout > 0 ? "" : "Un coût supérieur à zéro.",
    taux: taux !== null && taux > 0 && taux <= 100 ? "" : "Un taux entre 0 et 100.",
  };
  const ok = Object.values(err).every((x) => !x);
  const enregistrer = async () => {
    setEssai(true);
    if (!ok || !c.societe || occupe) return;
    setOccupe(true);
    const data = { categorieId: v.cat, libelle: v.libelle.trim(), dateAcquisition: v.date, coutAcquisition: cout ?? 0, taux: taux ?? 0 };
    try {
      if (bien) await updateBien(bien.id, data);
      else await addBien(c.societe.id, { ...data, dateCession: null, valeurCession: 0 });
      toast.success(bien ? `${data.libelle} modifié` : `${data.libelle} ajouté au registre`);
      onFermer();
    } catch {
      setOccupe(false);
    }
  };
  return (
    <CarteSaisie
      titre={bien ? bien.libelle : "Nouveau bien"}
      sous="Registre des immobilisations"
      onFermer={onFermer}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="button" className="efq-b is-plein" disabled={occupe} onClick={() => void enregistrer()}>
            {bien ? "Enregistrer" : "Ajouter le bien"}
          </button>
        </>
      }
    >
      <div className="ef5-grille">
        {c.categories.length ? (
          <div className="ef5-proposes is-large" role="group" aria-label="Catégorie">
            {c.categories.map((k) => (
              <button key={k.id} type="button" aria-pressed={v.cat === k.id} onClick={() => setV((x) => ({ ...x, cat: k.id, taux: virgule(k.taux) }))}>
                <b>{k.nom}</b>
                {k.masse}, {virgule(k.taux)} %
              </button>
            ))}
          </div>
        ) : (
          <p className="ef5-alerte is-large">
            <AlertTriangle aria-hidden="true" />
            Aucune catégorie d'immobilisation : l'administrateur les crée dans les paramètres.
          </p>
        )}
        {essai && err.cat && <small className="ef5-erreur is-large">{err.cat}</small>}
        <Champ libelle="Libellé" large erreur={essai ? err.libelle : null}>
          <input value={v.libelle} onChange={set("libelle")} placeholder="Camion de livraison" autoFocus />
        </Champ>
        <Champ libelle="Date d'acquisition" erreur={essai ? err.date : null}>
          <input type="date" value={v.date} onChange={set("date")} />
        </Champ>
        <Champ libelle="Taux (%)" erreur={essai ? err.taux : null}>
          <input inputMode="decimal" value={v.taux} onChange={set("taux")} />
        </Champ>
        <Champ libelle="Coût d'acquisition (DT)" erreur={essai ? err.cout : null}>
          <input inputMode="decimal" value={v.cout} onChange={set("cout")} placeholder="0,000" />
        </Champ>
      </div>
    </CarteSaisie>
  );
}

export function FormCession({ bien, onFermer }: { bien: ImmoBien; onFermer: () => void }) {
  const updateBien = useImmobilisations((s) => s.updateBien);
  const [date, setDate] = useState(bien.dateCession ?? aujourdhui());
  const [valeur, setValeur] = useState(virgule(bien.valeurCession));
  const [essai, setEssai] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const x = lireMontant(valeur);
  const err = {
    date: !/^\d{4}-\d{2}-\d{2}$/.test(date) ? "Une date de cession." : date < bien.dateAcquisition ? "La cession suit l'acquisition." : "",
    valeur: x === null || x < 0 ? "Un montant positif, ou vide." : "",
  };
  const enregistrer = async () => {
    setEssai(true);
    if (err.date || err.valeur || occupe) return;
    setOccupe(true);
    try {
      await updateBien(bien.id, { dateCession: date, valeurCession: x ?? 0 });
      toast.success(`Cession de ${bien.libelle} enregistrée`);
      onFermer();
    } catch {
      setOccupe(false);
    }
  };
  return (
    <CarteSaisie
      titre={`Céder ${bien.libelle}`}
      sous="Le bien sort du registre à cette date ; ses amortissements s'arrêtent."
      onFermer={onFermer}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="button" className="efq-b is-plein" disabled={occupe} onClick={() => void enregistrer()}>
            Enregistrer la cession
          </button>
        </>
      }
    >
      <div className="ef5-grille">
        <Champ libelle="Date de cession" erreur={essai ? err.date : null}>
          <input type="date" value={date} min={bien.dateAcquisition} onChange={(e) => setDate(e.target.value)} autoFocus />
        </Champ>
        <Champ libelle="Valeur de cession (DT)" erreur={essai ? err.valeur : null} aide="Vide si le bien sort sans prix.">
          <input inputMode="decimal" value={valeur} onChange={(e) => setValeur(e.target.value)} placeholder="0,000" />
        </Champ>
      </div>
    </CarteSaisie>
  );
}

export function FormImportBiens({ c, onFermer }: { c: Cloture; onFermer: () => void }) {
  const bulkAddBiens = useImmobilisations((s) => s.bulkAddBiens);
  const fetchCategories = useImmobilisations((s) => s.fetchCategories);
  const [lus, setLus] = useState<BulkBienInput[] | null>(null);
  const [ignorees, setIgnorees] = useState(0);
  const [occupe, setOccupe] = useState(false);
  const lire = async (f: File) => {
    try {
      const { biens, ignoreesDate } = parseRows(await lireClasseur(f, true));
      if (!biens.length) {
        toast.error(ignoreesDate ? messageIgnoreesDate(ignoreesDate) : "Aucun bien reconnu : il faut au moins les colonnes Catégorie et Date d'acquisition.");
        return;
      }
      setLus(biens);
      setIgnorees(ignoreesDate);
    } catch (e) {
      toast.error(messageImport(e, "Fichier illisible : export Excel (.xlsx) ou CSV attendu."));
    }
  };
  const importer = async () => {
    if (!lus || !c.societe || occupe) return;
    setOccupe(true);
    try {
      const n = await bulkAddBiens(c.societe.id, lus);
      void fetchCategories();
      toast.success(`${pluriel(n, "bien importé", "biens importés")}`);
      onFermer();
    } catch {
      setOccupe(false);
    }
  };
  return (
    <CarteSaisie
      titre="Importer des biens"
      sous="Colonnes reconnues : Catégorie, Masse, Libellé, Date d'acquisition, Coût, Taux. Une catégorie inconnue est créée."
      onFermer={onFermer}
      pied={
        lus && (
          <>
            <button type="button" className="efq-b" onClick={() => setLus(null)}>
              Changer de fichier
            </button>
            <button type="button" className="efq-b is-plein" disabled={occupe} onClick={() => void importer()}>
              Importer {pluriel(lus.length, "bien")}
            </button>
          </>
        )
      }
    >
      {!lus ? (
        <Depot titre="Déposez le fichier Excel des immobilisations" onFichier={(f) => void lire(f)} />
      ) : (
        <>
          {ignorees > 0 && (
            <p className="ef5-alerte">
              <AlertTriangle aria-hidden="true" />
              {messageIgnoreesDate(ignorees)}
            </p>
          )}
          <ul className="ef5-lus">
            {lus.map((b, i) => (
              <li key={i}>
                <b>{b.libelle || b.categorieNom}</b>
                <span>
                  {b.categorieNom}, {new Date(`${b.dateAcquisition}T00:00:00`).toLocaleDateString("fr-FR")}, {montant(b.coutAcquisition)}, {virgule(b.taux)} %
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </CarteSaisie>
  );
}
