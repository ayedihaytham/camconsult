import { useRef, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Upload, XCircle } from "lucide-react";
import { TYPE_LABELS, type MouvementImport } from "@/lib/banque";
import { lireClasseurBancaire, lignesVersMouvements, type EcartSociete, type ResumeFeuille, type SoldeDate } from "@/lib/banqueClasseur";
import { lireClasseurExcel } from "@/lib/classeurExcel";
import { controleReleve, harmoniserLibelles, totauxImprimes, type ControleReleve } from "@/lib/controleReleve";
import { lirePdfParOcr, relireMontantsParColonnes } from "@/lib/ocrPdf";
import { extraireMouvements, lireFichierPdf, nombreDeCaracteres, type PdfTextItem } from "@/lib/pdfToTables";
import { soldeMensuelDePdf } from "@/lib/releveMensuelPdf";
import { fmtMontant } from "@/lib/stockRecap";
import { cn, formatDate } from "@/lib/utils";
import { verifierImport } from "@/lib/verifierImport";
import type { ImportMensuel } from "@/store/banque";
import type { CompteBancaire, MouvementBancaire } from "@/types";
import { CarteSaisie } from "@/pages/etatsFinanciers/cloture/pieces";

interface Releve {
  nom: string;
  mouvements: MouvementImport[];
  ignorees: number;
  ouverture: SoldeDate | null;
  soldeReel: SoldeDate | null;
  feuilles: ResumeFeuille[];
  feuillesIgnorees: string[];
  avertissements: string[];
  ecartsSociete: EcartSociete[];
  /** PDF : totaux et solde calculés comparés à ceux que le relevé imprime ; null pour un classeur ou un relevé sans totaux. */
  controle: ControleReleve | null;
  /** PDF sans texte (image) lu par reconnaissance de caractères. */
  ocr: boolean;
  pagesPdf: PdfTextItem[][];
  /** PDF : solde final imprimé, rattaché au mois du relevé quand toutes ses opérations sont du même mois. */
  releveMensuel: { mois: string; soldeReel: number } | null;
}

/** Ce que l'import peut aussi mettre à jour sur le compte : solde de départ et solde réel du relevé. */
export interface MiseAJourCompte {
  ouverture: SoldeDate | null;
  soldeReel: SoldeDate | null;
}

const ecartTotal = (c: ControleReleve | null) => (c ? c.lignes.reduce((t, l) => t + Math.abs(l.ecart), 0) : null);
const nombre = (n: number) => fmtMontant(n);

/** Mouvements d'un PDF déjà lu (texte natif ou OCR), avec le contrôle de ses totaux. */
function releveDePdf(nom: string, pages: PdfTextItem[][], ocr: boolean, connus: string[] = []): Releve {
  let tableau = extraireMouvements(pages);
  if (ocr && tableau) tableau = harmoniserLibelles(tableau, connus);
  const controle = tableau ? controleReleve(pages, tableau) : null;
  const r = tableau && lignesVersMouvements(tableau);
  if (!r) {
    throw new Error(
      ocr
        ? "Le scan est trop peu net pour reconnaître le tableau des opérations. Refaites le scan à plat et net (300 dpi), ou déposez le PDF d'origine de la banque."
        : "Aucun tableau de mouvements reconnu (en-tête Date / Libellé / Débit / Crédit).",
    );
  }
  const imprimes = totauxImprimes(pages);
  const soldeFinal = imprimes && imprimes.soldeCredit !== undefined && imprimes.soldeDebit !== undefined ? imprimes.soldeCredit - imprimes.soldeDebit : null;
  const mensuel = soldeMensuelDePdf(r.mouvements, soldeFinal);
  return {
    nom,
    mouvements: r.mouvements,
    ignorees: r.ignorees,
    ouverture: r.soldeOuverture,
    soldeReel: mensuel ? { date: mensuel.date, montant: mensuel.soldeReel } : null,
    feuilles: [],
    feuillesIgnorees: [],
    avertissements: [],
    ecartsSociete: [],
    controle,
    ocr,
    pagesPdf: pages,
    releveMensuel: mensuel ? { mois: mensuel.mois, soldeReel: mensuel.soldeReel } : null,
  };
}

/** Lit un relevé PDF (texte, ou image lue par reconnaissance de caractères) ou un classeur Excel du cabinet (une feuille par mois). */
async function lireReleve(file: File, etat: (texte: string) => void, connus: string[] = []): Promise<Releve> {
  const nom = file.name;
  if (/\.pdf$/i.test(nom)) {
    let pages = await lireFichierPdf(file);
    let ocr = false;
    if (nombreDeCaracteres(pages) === 0) {
      etat("PDF sans texte : lecture par reconnaissance de caractères…");
      pages = await lirePdfParOcr(file, { onProgression: ({ page, pages: total }) => etat(`Reconnaissance de caractères : page ${page} sur ${total}…`) });
      if (nombreDeCaracteres(pages) === 0) throw new Error("Aucun texte reconnu sur ce scan : image trop floue, trop sombre ou de travers.");
      ocr = true;
    }
    return releveDePdf(nom, pages, ocr, connus);
  }
  const feuilles = await lireClasseurExcel(file);
  const lu = lireClasseurBancaire(feuilles);
  if (lu.mouvements.length === 0) throw new Error("Aucun tableau de mouvements reconnu (en-tête Date / Description / Débit / Crédit).");
  return { nom, ...lu, controle: null, ocr: false, pagesPdf: [], releveMensuel: null };
}

/**
 * Importer un relevé : PDF (texte ou scan) ou classeur Excel du cabinet. Avant l'import, les totaux lus sont comparés à ceux que le relevé imprime ;
 * après, ce qui est enregistré est comparé au fichier. Les lignes déjà présentes ne sont pas recréées.
 */
export function ImportReleve({
  compte,
  mouvementsCompte,
  onFermer,
  onImport,
}: {
  compte: CompteBancaire;
  /** Mouvements du compte, relus après l'import pour vérifier qu'ils sont bien ceux du fichier. */
  mouvementsCompte: MouvementBancaire[];
  onFermer: () => void;
  onImport: (mouvements: MouvementImport[], maj: MiseAJourCompte, mensuel: ImportMensuel) => Promise<void>;
}) {
  const devise = compte.devise;
  const proposerSoldeDepart = mouvementsCompte.length === 0;
  const [releve, setReleve] = useState<Releve | null>(null);
  const [erreur, setErreur] = useState("");
  const [lecture, setLecture] = useState(false);
  const [etatLecture, setEtatLecture] = useState("");
  const [importe, setImporte] = useState(false);
  const [forcer, setForcer] = useState(false);
  const [survol, setSurvol] = useState(false);
  const fichierRef = useRef<File | null>(null);
  const entree = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [avecOuverture, setAvecOuverture] = useState(true);
  const [avecSoldeReel, setAvecSoldeReel] = useState(true);
  const [avecMensuel, setAvecMensuel] = useState(true);

  async function choisir(file: File | undefined) {
    if (!file) return;
    setLecture(true);
    setEtatLecture("");
    setErreur("");
    setForcer(false);
    setReleve(null);
    try {
      fichierRef.current = file;
      setReleve(await lireReleve(file, setEtatLecture, mouvementsCompte.map((m) => m.libelle)));
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Fichier illisible.");
    } finally {
      setLecture(false);
    }
  }

  /** Relecture à la demande des colonnes de montants d'un scan dont les totaux ne tombent pas juste (plus lente que la première lecture). */
  async function relireMontants() {
    if (!releve || !fichierRef.current) return;
    setLecture(true);
    setEtatLecture("Relecture des montants…");
    try {
      const relues = await relireMontantsParColonnes(fichierRef.current, releve.pagesPdf, { onProgression: ({ page, pages: total }) => setEtatLecture(`Relecture des montants : page ${page} sur ${total}…`) });
      const autre = releveDePdf(releve.nom, relues, true, mouvementsCompte.map((m) => m.libelle));
      if ((ecartTotal(autre.controle) ?? Infinity) < (ecartTotal(releve.controle) ?? Infinity)) {
        setReleve(autre);
        toast.success(autre.controle?.ok ? "Relecture réussie : les totaux sont maintenant exacts" : "Relecture : l'écart avec les totaux du relevé a diminué");
      } else toast.info("La relecture n'améliore pas les totaux : la première lecture est conservée");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Relecture impossible");
    } finally {
      setLecture(false);
    }
  }

  const debit = releve ? Math.round(releve.mouvements.reduce((s, m) => s + m.debit, 0) * 1000) / 1000 : 0;
  const credit = releve ? Math.round(releve.mouvements.reduce((s, m) => s + m.credit, 0) * 1000) / 1000 : 0;
  const proposerOuverture = Boolean(proposerSoldeDepart && releve?.ouverture?.date);
  const n = releve?.mouvements.length ?? 0;
  const mensuel: ImportMensuel = {
    releves: [
      ...(releve?.feuilles ?? []).filter((f) => f.mois && f.soldeBanque !== null).map((f) => ({ mois: f.mois!, soldeReel: f.soldeBanque })),
      ...(releve?.releveMensuel ? [releve.releveMensuel] : []),
    ],
    enCours: (releve?.feuilles ?? []).flatMap((f) => (f.mois ? f.enCours.map((o) => ({ mois: f.mois!, ...o })) : [])),
  };
  const lignesPerdues = (releve?.feuilles ?? []).flatMap((f) => f.lignesIgnorees.map((l) => ({ ...l, feuille: f.nom.trim() })));
  const bloque = Boolean(releve?.controle && !releve.controle.ok && !forcer);

  async function importer() {
    if (!releve) return;
    setSaving(true);
    try {
      await onImport(
        releve.mouvements,
        { ouverture: proposerOuverture && avecOuverture ? releve.ouverture : null, soldeReel: avecSoldeReel ? releve.soldeReel : null },
        avecMensuel ? mensuel : { releves: [], enCours: [] },
      );
      setImporte(true);
    } catch {
      // erreur déjà affichée par le store
    } finally {
      setSaving(false);
    }
  }

  return (
    <CarteSaisie
      titre="Importer un relevé"
      large
      sous={
        importe
          ? "Ce que le compte contient maintenant, comparé au fichier."
          : releve
            ? "Vérifiez les lignes lues : celles déjà dans le compte ne sont pas recréées."
            : `Relevé de ${compte.banque} ${devise} en PDF (texte ou scan) ou classeur Excel, une feuille par mois.`
      }
      onFermer={onFermer}
      pied={
        importe ? (
          <button type="button" className="efq-b is-plein" onClick={onFermer}>
            Fermer
          </button>
        ) : (
          <>
            <button type="button" className="efq-b" onClick={onFermer}>
              Annuler
            </button>
            {releve && (
              <button type="button" className="efq-b is-plein bq-imp-valider" disabled={saving || n === 0 || bloque} onClick={() => void importer()}>
              {saving ? "Import…" : `Importer ${n} ligne${n > 1 ? "s" : ""}`}
            </button>
            )}
          </>
        )
      }
    >
      {!importe && (
        <div
          className={cn("ef5-depot", releve && !lecture && "bq-imp-fichier", survol && "is-survol")}
          onDragOver={(e) => (e.preventDefault(), setSurvol(true))}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSurvol(false);
            void choisir(e.dataTransfer.files?.[0]);
          }}
        >
          {releve && !lecture ? (
            <>
              <span className="bq-imp-fichier__type" aria-hidden="true">
                {/\.pdf$/i.test(releve.nom) ? "PDF" : "XLS"}
              </span>
              <p>
                <b>{releve.nom}</b>
                <small>Lu · déposez un autre fichier ici pour le remplacer</small>
              </p>
              <button type="button" className="efq-b is-petit" onClick={() => entree.current?.click()}>
                Remplacer le fichier
              </button>
            </>
          ) : (
            <>
              <Upload aria-hidden="true" />
              <p>{lecture ? etatLecture || "Lecture en cours…" : <><b>Déposez le relevé ici</b> ou choisissez-le. Les soldes de fin de mois d'un classeur sont repris avec les lignes.</>}</p>
              <button type="button" className="efq-b is-petit" disabled={lecture} onClick={() => entree.current?.click()}>
                Choisir un fichier
              </button>
            </>
          )}
          <input
            ref={entree}
            type="file"
            hidden
            aria-label="Relevé à importer"
            accept=".pdf,application/pdf,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              void choisir(f);
            }}
          />
        </div>
      )}

      {erreur && (
        <p role="alert" className="bq-alerte">
          {erreur}
        </p>
      )}

      {releve && importe && <Verification releve={releve} devise={devise} enregistres={mouvementsCompte} />}

      {releve && !importe && (
        <>
          {releve.ocr && <p className="bq-note">PDF image lu par reconnaissance de caractères : une lecture automatique peut se tromper, d'où le contrôle ci-dessous.</p>}
          {releve.controle && <Controle controle={releve.controle} devise={devise} />}
          {releve.controle && !releve.controle.ok && (
            <label className="bq-case">
              <input type="checkbox" checked={forcer} onChange={(e) => setForcer(e.target.checked)} />
              Importer malgré l'écart (je vérifierai les lignes ensuite)
            </label>
          )}
          {releve.ocr && releve.controle && !releve.controle.ok && (
            <button type="button" className="efq-b is-petit" disabled={lecture} onClick={() => void relireMontants()}>
              {lecture ? etatLecture : "Relire les montants (plus lent)"}
            </button>
          )}
          <Chiffres n={n} debit={debit} credit={credit} devise={devise} controle={releve.controle} />
          {releve.ignorees > 0 && (
            <p className="bq-imp-note">
              {releve.ignorees} ligne{releve.ignorees > 1 ? "s" : ""} ignorée{releve.ignorees > 1 ? "s" : ""} (totaux, lignes vides)
            </p>
          )}

          {releve.feuilles.length > 0 && (
            <div className="ef-defile">
              <table className="bq-table bq-imp-feuilles" aria-label="Feuilles du classeur">
                <thead>
                  <tr>
                    <th scope="col">Feuille</th>
                    <th scope="col" className="is-n">Lignes</th>
                    <th scope="col" className="is-n">Départ</th>
                    <th scope="col" className="is-n">Débit</th>
                    <th scope="col" className="is-n">Crédit</th>
                    <th scope="col" className="is-n">Calculé</th>
                    <th scope="col" className="is-n">Réel (banque)</th>
                    <th scope="col" className="is-n">Écart</th>
                    <th scope="col" className="is-n">En cours</th>
                  </tr>
                </thead>
                <tbody>
                  {releve.feuilles.map((f) => {
                    const ecart = f.soldeBanque == null || f.cloture == null ? null : Math.round((f.soldeBanque - f.cloture) * 1000) / 1000;
                    return (
                      <tr key={f.nom}>
                        <th scope="row">{f.nom}</th>
                        <td className="is-n" data-l="Lignes">{f.nbMouvements}</td>
                        <td className="is-n" data-l="Départ">{f.ouverture == null ? "–" : nombre(f.ouverture)}</td>
                        <td className="is-n" data-l="Débit">{nombre(f.debit)}</td>
                        <td className="is-n" data-l="Crédit">{nombre(f.credit)}</td>
                        <td className="is-n" data-l="Calculé">{f.cloture == null ? "–" : nombre(f.cloture)}</td>
                        <td className="is-n" data-l="Réel (banque)">{f.soldeBanque == null ? "–" : nombre(f.soldeBanque)}</td>
                        <td className={cn("is-n bq-fort", ecart ? "is-rouge" : "bq-vert")} data-l="Écart">{ecart === null ? "–" : nombre(ecart)}</td>
                        <td className="is-n" data-l="En cours">{f.enCours.length || "–"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {(releve.avertissements.length > 0 || releve.feuillesIgnorees.length > 0 || releve.ecartsSociete.length > 0 || lignesPerdues.length > 0) && (
            <div role="alert" className="bq-pistes">
              <h4>
                <AlertTriangle aria-hidden="true" />À vérifier avant d'importer
              </h4>
              <ul>
                {releve.avertissements.map((a) => (
                  <li key={a}>{a}</li>
                ))}
                {lignesPerdues.slice(0, 8).map((l) => (
                  <li key={`${l.feuille}-${l.ligne}`}>
                    Ligne non importée, « {l.feuille} » ligne {l.ligne} : {l.texte} ({l.raison}).
                  </li>
                ))}
                {lignesPerdues.length > 8 && <li>Et {lignesPerdues.length - 8} autres lignes non importées.</li>}
                {releve.feuillesIgnorees.length > 0 && <li>Feuille(s) sans relevé reconnu, ignorée(s) : {releve.feuillesIgnorees.join(", ")}.</li>}
                {releve.ecartsSociete.length > 0 && (
                  <li>
                    {releve.ecartsSociete.length} ligne{releve.ecartsSociete.length > 1 ? "s" : ""} où le montant « société » diffère du montant « banque » (frais bancaires probables) : les montants de la banque sont
                    importés. Exemple : {releve.ecartsSociete[0].libelle}, société {nombre(releve.ecartsSociete[0].societe)}, banque {nombre(releve.ecartsSociete[0].banque)}.
                  </li>
                )}
              </ul>
            </div>
          )}

          <div className="bq-imp-titre">
            <b>Les lignes lues</b>
            <small>{n > 200 ? `200 premières affichées sur ${n}` : `${n} ligne${n > 1 ? "s" : ""}`}</small>
          </div>
          <div className="ef-defile bq-apercu bq-imp-table">
            <table className="bq-table">
              <caption className="sr-only">Lignes lues dans le relevé</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Libellé</th>
                  <th scope="col">Pièce</th>
                  <th scope="col">Type</th>
                  <th scope="col" className="is-n">Débit</th>
                  <th scope="col" className="is-n">Crédit</th>
                </tr>
              </thead>
              <tbody>
                {releve.mouvements.slice(0, 200).map((m, i) => (
                  <tr key={i}>
                    <td>{formatDate(m.dateOp)}</td>
                    <th scope="row">
                      {m.libelle}
                      {m.cours ? <small> cours {m.cours}</small> : null}
                    </th>
                    <td>{m.numPiece || "–"}</td>
                    <td>
                      <span className="bq-imp-type">{TYPE_LABELS[m.type]}</span>
                    </td>
                    <td className="is-n">{m.debit ? nombre(m.debit) : ""}</td>
                    <td className="is-n bq-imp-credit">{m.credit ? nombre(m.credit) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {n > 200 && <p className="efq-doux">Et {n - 200} autres lignes.</p>}
          </div>
          <ul className="bq-imp-liste" aria-label="Lignes lues dans le relevé">
            {releve.mouvements.slice(0, 200).map((m, i) => (
              <li key={i}>
                <b>{m.libelle}</b>
                <b className={m.credit ? "is-credit" : undefined}>{m.credit ? `+ ${nombre(m.credit)}` : `− ${nombre(m.debit)}`}</b>
                <small>
                  {formatDate(m.dateOp)} · {TYPE_LABELS[m.type]}
                  {m.numPiece ? ` · n° ${m.numPiece}` : ""}
                </small>
              </li>
            ))}
            {n > 200 && <li className="efq-doux">Et {n - 200} autres lignes.</li>}
          </ul>

          {proposerOuverture && releve.ouverture?.date && (
            <label className="bq-case">
              <input type="checkbox" checked={avecOuverture} onChange={(e) => setAvecOuverture(e.target.checked)} />
              Prendre « solde au {formatDate(releve.ouverture.date)} : {nombre(releve.ouverture.montant)} {devise} » comme solde de départ du compte
            </label>
          )}
          {(mensuel.releves.length > 0 || mensuel.enCours.length > 0) && (
            <label className="bq-case">
              <input type="checkbox" checked={avecMensuel} onChange={(e) => setAvecMensuel(e.target.checked)} />
              Enregistrer le solde réel de {mensuel.releves.length} mois
              {mensuel.enCours.length > 0 ? ` et ${mensuel.enCours.length} opération${mensuel.enCours.length > 1 ? "s" : ""} en cours` : ""} {releve.feuilles.length > 0 ? "du classeur" : "du relevé"}
            </label>
          )}
          {releve.soldeReel && (
            <label className="bq-case">
              <input type="checkbox" checked={avecSoldeReel} onChange={(e) => setAvecSoldeReel(e.target.checked)} />
              Enregistrer le solde réel du relevé : {nombre(releve.soldeReel.montant)} {devise}
              {releve.soldeReel.date ? ` au ${formatDate(releve.soldeReel.date)}` : ""}
            </label>
          )}
        </>
      )}
    </CarteSaisie>
  );
}

/** Totaux et solde du PDF comparés à ceux que le relevé imprime : avant l'import, la preuve que chaque montant a été lu juste. */
function Controle({ controle, devise }: { controle: ControleReleve; devise: string }) {
  return (
    <div role="status" className={cn("bq-imp-controle", controle.ok ? "is-ok" : "is-ecart")}>
      <h4>
        {controle.ok ? <CheckCircle2 aria-hidden="true" /> : <XCircle aria-hidden="true" />}
        {controle.ok ? "Relevé contrôlé : chaque total est celui que la banque imprime." : "Les totaux calculés ne sont pas ceux que le relevé imprime : vérifiez les lignes avant d'importer"}
      </h4>
      {!controle.ok && (
      <ul>
        {controle.lignes.map((l) => (
          <li key={l.libelle}>
            {l.libelle} : {nombre(l.calcule)} calculé, {nombre(l.releve)} au relevé {devise}
            {l.ok ? ", juste" : `, écart ${nombre(l.ecart)}`}
          </li>
        ))}
      </ul>
      )}
    </div>
  );
}

/** Ce qui a été lu, en quatre chiffres : lignes, débit, crédit, et le solde final comparé à celui que le relevé imprime. */
function Chiffres({ n, debit, credit, devise, controle }: { n: number; debit: number; credit: number; devise: string; controle: ControleReleve | null | undefined }) {
  const solde = controle?.lignes.find((l) => l.libelle.startsWith("Solde final"));
  return (
    <dl className="bq-imp-chiffres">
      <div>
        <dt>Lignes lues</dt>
        <dd>{n}</dd>
      </div>
      <div>
        <dt>Débit</dt>
        <dd>{nombre(debit)}</dd>
        <small>{devise}</small>
      </div>
      <div>
        <dt>Crédit</dt>
        <dd>{nombre(credit)}</dd>
        <small>{devise}</small>
      </div>
      {solde && (
        <div className={solde.ok ? "is-ok" : "is-ecart"}>
          <dt>Solde final</dt>
          <dd>{nombre(solde.calcule)}</dd>
          <small>{solde.ok ? "✓ juste au relevé" : `écart ${nombre(solde.ecart)} avec le relevé`}</small>
        </div>
      )}
    </dl>
  );
}

/** Après l'import : le fichier, ce qui en a été extrait et ce qui est enregistré dans le compte, côte à côte. */
function Verification({ releve, devise, enregistres }: { releve: Releve; devise: string; enregistres: MouvementBancaire[] }) {
  const v = verifierImport(releve.mouvements, enregistres, releve.controle);
  const valeur = (l: { libelle: string }, x: number) => (l.libelle === "Nombre de lignes" ? String(x) : nombre(x));
  return (
    <div role="status" className="bq-verif">
      <div className={cn("bq-controle", v.ok ? "is-ok" : "is-ecart")}>
        <h4>
          {v.ok ? <CheckCircle2 aria-hidden="true" /> : <XCircle aria-hidden="true" />}
          {v.ok ? "Import exact : le compte contient exactement les lignes du fichier, et leurs totaux sont ceux du relevé" : "Import à vérifier : le compte ne correspond pas exactement au fichier"}
        </h4>
      </div>
      <div className="ef-defile">
        <table className="bq-table" aria-label="Vérification de l'import">
          <thead>
            <tr>
              <th scope="col">Contrôle ({devise})</th>
              <th scope="col" className="is-n">Relevé imprimé</th>
              <th scope="col" className="is-n">Extrait du fichier</th>
              <th scope="col" className="is-n">Enregistré</th>
              <th scope="col" className="is-n">Résultat</th>
            </tr>
          </thead>
          <tbody>
            {v.lignes.map((l) => (
              <tr key={l.libelle}>
                <th scope="row">{l.libelle}</th>
                <td className="is-n">{l.releve === null ? "–" : valeur(l, l.releve)}</td>
                <td className="is-n">{valeur(l, l.fichier)}</td>
                <td className="is-n">{valeur(l, l.compte)}</td>
                <td className={cn("is-n bq-fort", l.ok ? "bq-vert" : "is-rouge")}>{l.ok ? "Exact" : "Écart"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {v.manquantes.length > 0 && (
        <div className="bq-pistes">
          <h4>
            {v.manquantes.length} ligne{v.manquantes.length > 1 ? "s" : ""} du fichier introuvable{v.manquantes.length > 1 ? "s" : ""} dans le compte
          </h4>
          <ul>
            {v.manquantes.slice(0, 10).map((m, i) => (
              <li key={i}>
                {formatDate(m.dateOp)}, {m.libelle}, {m.debit ? `débit ${nombre(m.debit)}` : `crédit ${nombre(m.credit)}`}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
