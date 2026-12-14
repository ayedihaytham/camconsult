import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, FileText, Paperclip, Pencil, Plus, Send, Trash2, Upload, Wallet } from "lucide-react";
import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import { formatTnd } from "@/lib/facturation";
import { downloadDataUrl, readFileAsDataUrl } from "@/lib/file";
import { lireTamponClasseur, messageImport } from "@/lib/fichierImport";
import { ligneOuverte, responsablesDe, totauxCompte } from "@/lib/honoraires/compte";
import { buildEtatClientPdf } from "@/lib/honoraires/etatClientPdf";
import { parseRows, type HonoraireImportLigne } from "@/lib/honoraires/importRows";
import { cn, formatDate } from "@/lib/utils";
import { useData } from "@/store/data";
import { useHonoraires, type HonoraireLigneInput } from "@/store/honoraires";
import { HONORAIRE_TYPE_LABELS, type HonoraireLigne } from "@/types";
import { CarteSaisie, Champ, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { LigneSaisie } from "./LigneSaisie";

const aujourdhui = () => new Date().toISOString().slice(0, 10);
const mt = (n: number) => (Math.abs(n) < 0.0005 ? "–" : formatTnd(n));

/** Un règlement reçu, à part : montant et date ; il réduit le solde. */
function Reglement({ solde, societeId, onEnregistrer, onFermer }: { solde: number; societeId: string; onEnregistrer: (data: HonoraireLigneInput) => Promise<void>; onFermer: () => void }) {
  const [montant, setMontant] = useState(solde > 0.0005 ? formatTnd(solde) : "");
  const [date, setDate] = useState(aujourdhui());
  const [note, setNote] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const lu = lireMontant(montant);
  async function enregistrer() {
    if (!lu || lu <= 0) return;
    setEnvoi(true);
    try {
      await onEnregistrer({ societeId, type: "autre", nature: "", periode: "", libelle: "Règlement reçu", cnss: "", numQuittance: "", montantDeclaration: 0, honoraire: 0, reglement: lu, dateReglement: date, note: note.trim() });
      onFermer();
    } catch {
      // Message déjà affiché.
    } finally {
      setEnvoi(false);
    }
  }
  return (
    <form
      className="hb-regl"
      aria-label="Règlement reçu"
      onSubmit={(e) => {
        e.preventDefault();
        void enregistrer();
      }}
    >
      <Wallet aria-hidden="true" />
      <Champ libelle="Montant reçu (TND)" erreur={lu === null ? "Montant illisible." : null}>
        <input inputMode="decimal" className="hb-n" value={montant} onChange={(e) => setMontant(e.target.value)} />
      </Champ>
      <Champ libelle="Reçu le">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Champ>
      <Champ libelle="Comment (chèque, virement…)">
        <input value={note} onChange={(e) => setNote(e.target.value)} />
      </Champ>
      <span className="hb-regl__reste">
        Reste après : <b>{formatTnd(solde - (lu ?? 0))}</b> TND
      </span>
      <span className="hb-regl__pied">
        <button type="button" className="efq-b is-petit" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-petit is-plein" disabled={!lu || lu <= 0 || envoi}>
          {envoi ? "Enregistrement…" : "Enregistrer le règlement"}
        </button>
      </span>
    </form>
  );
}

/** L'état part au responsable de la société, et à lui seul ; le message est prêt, rien ne part sans le bouton. */
function Envoi({ societeId, societeNom, lignes, onFermer }: { societeId: string; societeNom: string; lignes: HonoraireLigne[]; onFermer: () => void }) {
  const employes = useData((s) => s.employes);
  const addMessage = useData((s) => s.addMessage);
  const responsables = responsablesDe(employes, societeId);
  const [dest, setDest] = useState(responsables.length === 1 ? responsables[0].id : "");
  const t = totauxCompte(lignes);
  const depuis = ligneOuverte(lignes);
  const [texte, setTexte] = useState(
    `Bonjour,\n\nVous trouverez ci-joint l'état de ${societeNom} au ${formatDate(aujourdhui())} : le solde dû au cabinet est de ${formatTnd(t.solde)} TND${depuis ? `, depuis la ligne « ${depuis.libelle} »` : ""}.\n\nCordialement,`,
  );
  const [pdf, setPdf] = useState<{ nom: string; dataUrl: string; taille: number } | null | "erreur">(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const { doc, fileName } = await buildEtatClientPdf(lignes, societeNom);
        const blob = doc.output("blob");
        const dataUrl = await readFileAsDataUrl(new File([blob], fileName, { type: "application/pdf" }));
        if (!annule) setPdf({ nom: fileName, dataUrl, taille: blob.size });
      } catch {
        if (!annule) setPdf("erreur");
      }
    })();
    return () => {
      annule = true;
    };
    // L'état joint est celui du moment où l'envoi s'ouvre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function envoyer() {
    if (!pdf || pdf === "erreur" || !dest) return;
    setEnvoi(true);
    try {
      await addMessage({
        conversationId: `conv-${dest}`,
        auteurId: "me",
        contenu: texte.trim(),
        envoyeLe: new Date().toISOString(),
        statut: "envoye",
        pieceJointe: { libelle: pdf.nom, dataUrl: pdf.dataUrl, mime: "application/pdf", tailleOctets: pdf.taille },
      });
      const r = responsables.find((x) => x.id === dest);
      toast.success(`État envoyé à ${r ? `${r.prenom} ${r.nom}` : "la société"} par la messagerie`);
      onFermer();
    } catch {
      // addMessage affiche l'erreur ; l'envoi reste ouvert.
    } finally {
      setEnvoi(false);
    }
  }

  if (responsables.length === 0)
    return (
      <div className="hb-envoi">
        <p className="hb-note">
          <AlertTriangle aria-hidden="true" />
          {societeNom} n'a aucun responsable actif : ajoutez-en un depuis la fiche de la société pour lui envoyer son état.
        </p>
        <span className="hb-envoi__pied">
          <Link className="efq-lien" to={`/societes`}>
            Ouvrir les sociétés
          </Link>
          <button type="button" className="efq-b is-petit" onClick={onFermer}>
            Fermer
          </button>
        </span>
      </div>
    );

  return (
    <form
      className="hb-envoi"
      aria-label="Envoyer l'état au responsable"
      onSubmit={(e) => {
        e.preventDefault();
        void envoyer();
      }}
    >
      <header>
        <Send aria-hidden="true" />
        {responsables.length === 1 ? (
          <span>
            À <b>{`${responsables[0].prenom} ${responsables[0].nom}`}</b>, responsable de {societeNom}
          </span>
        ) : (
          <span className="hb-dest">
            <span id={`hb-dest-${societeId}`}>À</span>
            <span className="hb-choix" role="group" aria-labelledby={`hb-dest-${societeId}`}>
              {responsables.map((r) => (
                <button key={r.id} type="button" aria-pressed={dest === r.id} onClick={() => setDest(r.id)}>
                  {r.prenom} {r.nom}
                </button>
              ))}
            </span>
          </span>
        )}
        <span className="efq-ton is-gris">
          <FileText aria-hidden="true" />
          {pdf === null ? "PDF en préparation…" : pdf === "erreur" ? "Le PDF n'a pas pu être préparé" : pdf.nom}
        </span>
      </header>
      <label className="sr-only" htmlFor={`hb-msg-${societeId}`}>
        Message
      </label>
      <textarea id={`hb-msg-${societeId}`} rows={6} value={texte} onChange={(e) => setTexte(e.target.value)} />
      <span className="hb-envoi__pied">
        <small>Rien ne part avant le clic sur « Envoyer ».</small>
        <button type="button" className="efq-b is-petit" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-petit is-plein" disabled={envoi || !dest || !pdf || pdf === "erreur"}>
          <Send aria-hidden="true" />
          {envoi ? "Envoi…" : "Envoyer par la messagerie"}
        </button>
      </span>
    </form>
  );
}

/** Importer des lignes d'un classeur : elles s'ajoutent aux lignes existantes, ne les remplacent pas. */
function ImportLignes({ societeId, societeNom, onFermer }: { societeId: string; societeNom: string; onFermer: () => void }) {
  const importLignes = useHonoraires((s) => s.importLignes);
  const [lignes, setLignes] = useState<HonoraireImportLigne[] | null>(null);
  const [nom, setNom] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const champ = useRef<HTMLInputElement>(null);

  async function lire(file: File | undefined) {
    if (!file) return;
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await lireTamponClasseur(file), { type: "array" });
      const brut = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" }) as unknown[][];
      const lues = parseRows(brut);
      if (!lues.length) return void toast.error("Aucune ligne reconnue : il faut au moins une colonne Montant déclaration, Honoraire ou Règlement.");
      setLignes(lues);
      setNom(file.name);
    } catch (err) {
      toast.error(messageImport(err, "Fichier illisible : un export Excel (.xlsx) ou CSV est attendu."));
    }
  }

  return (
    <CarteSaisie
      titre="Importer des lignes"
      sous={`Dans l'état de ${societeNom}. Colonnes reconnues : type, période, nature, libellé, réf. CNSS, n° de quittance, montant déclaration, honoraire, règlement reçu, note. Elles s'ajoutent aux lignes existantes.`}
      onFermer={onFermer}
      large={Boolean(lignes)}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          {lignes && (
            <button
              type="button"
              className="efq-b is-plein"
              disabled={envoi}
              onClick={async () => {
                setEnvoi(true);
                try {
                  await importLignes(societeId, lignes);
                  toast.success(`${lignes.length} ligne${lignes.length > 1 ? "s" : ""} importée${lignes.length > 1 ? "s" : ""}`);
                  onFermer();
                } catch {
                  setEnvoi(false);
                }
              }}
            >
              {envoi ? "Import…" : `Importer ${lignes.length} ligne${lignes.length > 1 ? "s" : ""}`}
            </button>
          )}
        </>
      }
    >
      <input ref={champ} type="file" accept=".xlsx,.xls,.csv" className="sr-only" aria-label="Fichier à importer" onChange={(e) => (void lire(e.target.files?.[0]), (e.target.value = ""))} />
      {!lignes ? (
        <button type="button" className="ef5-depot hb-depot" onClick={() => champ.current?.click()}>
          <Upload aria-hidden="true" />
          <b>Choisir le fichier</b>
          <small>Excel (.xlsx) ou CSV.</small>
        </button>
      ) : (
        <>
          <p className="efq-doux">
            {nom} : {lignes.length} ligne{lignes.length > 1 ? "s" : ""} reconnue{lignes.length > 1 ? "s" : ""}.{" "}
            <button type="button" className="efq-lien" onClick={() => champ.current?.click()}>
              Choisir un autre fichier
            </button>
          </p>
          <div className="ef-defile">
            <table className="bq-table">
              <caption className="sr-only">Lignes lues dans {nom}</caption>
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Libellé</th>
                  <th scope="col">Quittance</th>
                  <th scope="col" className="is-n">
                    Déclaré
                  </th>
                  <th scope="col" className="is-n">
                    Honoraire
                  </th>
                  <th scope="col" className="is-n">
                    Reçu
                  </th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l, i) => (
                  <tr key={i}>
                    <td>{HONORAIRE_TYPE_LABELS[l.type]}</td>
                    <th scope="row">{l.libelle || "–"}</th>
                    <td>{l.numQuittance || "–"}</td>
                    <td className="is-n">{mt(l.montantDeclaration)}</td>
                    <td className="is-n">{mt(l.honoraire)}</td>
                    <td className="is-n">{mt(l.reglement)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </CarteSaisie>
  );
}

type Geste = "ligne" | "regl" | "envoi";

/**
 * Le compte d'un client : en tête les gestes (nouvelle déclaration, règlement reçu, envoyer l'état), un seul ouvert à la fois sous les
 * boutons ; puis ses lignes dans l'ordre avec le solde qui court. Une ligne se modifie dans sa rangée. `lecture` : rien ne se modifie.
 */
export function Compte({
  societeId,
  societeNom,
  lecture,
  onChange,
}: {
  societeId: string;
  societeNom: string;
  lecture: boolean;
  /** Après un enregistrement (le récapitulatif des clients se relit). */
  onChange?: () => void;
}) {
  const list = useHonoraires((s) => s.list);
  const loading = useHonoraires((s) => s.loading);
  const create = useHonoraires((s) => s.create);
  const update = useHonoraires((s) => s.update);
  const remove = useHonoraires((s) => s.remove);
  const fetchPiece = useHonoraires((s) => s.fetchPiece);
  const [geste, setGeste] = useState<Geste | null>(null);
  const [edition, setEdition] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<HonoraireLigne | null>(null);
  const [importer, setImporter] = useState(false);
  const [pdf, setPdf] = useState(false);

  const lignes = list.filter((l) => l.societeId === societeId);
  const t = totauxCompte(lignes);
  const depuis = ligneOuverte(lignes);

  async function ajouter(data: HonoraireLigneInput) {
    await create(data);
    toast.success(data.libelle === "Règlement reçu" ? `Règlement de ${formatTnd(data.reglement)} TND enregistré` : `Ligne « ${data.libelle} » ajoutée`);
    onChange?.();
  }

  async function ouvrirPiece(l: HonoraireLigne) {
    try {
      const { nom, dataUrl } = await fetchPiece(l.id);
      downloadDataUrl(dataUrl, nom || "piece");
    } catch {
      // Message déjà affiché.
    }
  }

  async function telechargerPdf() {
    setPdf(true);
    try {
      const { doc, fileName } = await buildEtatClientPdf(lignes, societeNom);
      doc.save(fileName);
    } catch {
      toast.error("Le PDF de l'état n'a pas pu être préparé");
    } finally {
      setPdf(false);
    }
  }

  const basculer = (g: Geste) => setGeste(geste === g ? null : g);

  // Taux de recouvrement (app comptabole) : part du total dû (déclarations + honoraires) déjà réglée, bornée à 100 %.
  const totalDu = t.declare + t.honoraires;
  const recouvrement = totalDu > 0 ? Math.min(100, Math.max(0, Math.round((t.reglements / totalDu) * 100))) : 0;

  return (
    <div className="hb-compte">
      {lignes.length > 0 && (
        <p className="hb-recouvrement">
          Recouvrement <b>{recouvrement} %</b>
          <span role="progressbar" aria-label="Taux de recouvrement" aria-valuenow={recouvrement} aria-valuemin={0} aria-valuemax={100}>
            <i style={{ width: `${recouvrement}%` }} />
          </span>
          <small>{formatTnd(t.reglements)} TND réglés sur {formatTnd(totalDu)} TND</small>
        </p>
      )}
      <div className="hb-gestes-compte">
        {!lecture && (
          <>
            <button type="button" className="efq-b is-petit is-plein" aria-expanded={geste === "ligne"} onClick={() => basculer("ligne")}>
              <Plus aria-hidden="true" />
              Nouvelle déclaration
            </button>
            <button type="button" className="efq-b is-petit" aria-expanded={geste === "regl"} onClick={() => basculer("regl")}>
              <Wallet aria-hidden="true" />
              Règlement reçu
            </button>
            <button type="button" className="efq-b is-petit" aria-expanded={geste === "envoi"} disabled={!lignes.length} onClick={() => basculer("envoi")}>
              <Send aria-hidden="true" />
              Envoyer l'état
            </button>
          </>
        )}
        {lecture ? (
          <button type="button" className="efq-b is-petit" disabled={!lignes.length || pdf} onClick={() => void telechargerPdf()}>
            <FileText aria-hidden="true" />
            {pdf ? "PDF…" : "Enregistrer en PDF"}
          </button>
        ) : (
          <MenuEtats
            libelle={`Autres gestes sur l'état de ${societeNom}`}
            choix={[
              { libelle: pdf ? "PDF en préparation…" : "Enregistrer l'état en PDF", icone: FileText, onChoisir: () => void telechargerPdf(), desactive: !lignes.length || pdf },
              { libelle: "Importer des lignes", icone: Upload, onChoisir: () => setImporter(true) },
            ]}
          />
        )}
        {depuis && (
          <span className="hb-depuis">
            Doit depuis « <b>{depuis.libelle}</b> »
          </span>
        )}
      </div>
      {geste === "ligne" && <LigneSaisie societeId={societeId} onEnregistrer={ajouter} onFermer={() => setGeste(null)} />}
      {geste === "regl" && <Reglement solde={t.solde} societeId={societeId} onEnregistrer={ajouter} onFermer={() => setGeste(null)} />}
      {geste === "envoi" && <Envoi societeId={societeId} societeNom={societeNom} lignes={lignes} onFermer={() => setGeste(null)} />}

      {loading && !lignes.length ? (
        <p className="efq-doux">Le compte arrive…</p>
      ) : !lignes.length ? (
        <p className="ef5-vide">{lecture ? "Aucune déclaration n'est encore enregistrée pour votre société." : "Aucune ligne : ajoutez la première déclaration traitée pour ce client (TVA, CNSS, acompte, IS…)."}</p>
      ) : (
        <div className="ef-defile">
          <table className="bq-table hb-table">
            <caption className="sr-only">État de {societeNom}</caption>
            <thead>
              <tr>
                <th scope="col">Période</th>
                <th scope="col">Libellé</th>
                <th scope="col">Quittance</th>
                <th scope="col" className="is-n">
                  Déclaré
                </th>
                <th scope="col" className="is-n">
                  Honoraire
                </th>
                <th scope="col" className="is-n">
                  Reçu
                </th>
                <th scope="col" className="is-n">
                  Solde
                </th>
                <th scope="col">
                  <span className="sr-only">Pièce et gestes</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => {
                if (edition === l.id)
                  return (
                    <tr key={l.id} className="hb-edit">
                      <td colSpan={8}>
                        <LigneSaisie
                          societeId={societeId}
                          ligne={l}
                          onOuvrirPiece={(x) => void ouvrirPiece(x)}
                          onEnregistrer={async (data) => {
                            await update(l.id, data);
                            toast.success("Ligne modifiée");
                            onChange?.();
                          }}
                          onFermer={() => setEdition(null)}
                        />
                      </td>
                    </tr>
                  );
                const regl = l.reglement > 0.0005 && l.total < 0.0005;
                return (
                  <tr key={l.id} className={cn(regl && "is-regl", depuis?.id === l.id && "is-depuis")}>
                    <td>{regl && l.dateReglement ? formatDate(l.dateReglement) : l.periode || "–"}</td>
                    <th scope="row">
                      {l.libelle || "Sans libellé"}
                      <small>
                        {[!regl && HONORAIRE_TYPE_LABELS[l.type], l.nature && !l.libelle.includes(l.nature) && l.nature, l.cnss && `CNSS ${l.cnss}`, !regl && l.reglement > 0.0005 && l.dateReglement && `reçu le ${formatDate(l.dateReglement)}`, l.note]
                          .filter(Boolean)
                          .join(", ")}
                      </small>
                    </th>
                    <td>{l.numQuittance || "–"}</td>
                    <td className="is-n">{mt(l.montantDeclaration)}</td>
                    <td className="is-n">{mt(l.honoraire)}</td>
                    <td className="is-n hb-recu">{mt(l.reglement)}</td>
                    <td className={cn("is-n hb-solde", l.solde > 0.0005 && "is-du")}>{formatTnd(l.solde)}</td>
                    <td className="hb-gestes">
                      {l.aPiece && (
                        <button type="button" className="efq-menu__bouton" aria-label={`Télécharger la pièce ${l.pieceNom || "jointe"}`} title={l.pieceNom} onClick={() => void ouvrirPiece(l)}>
                          <Paperclip aria-hidden="true" />
                        </button>
                      )}
                      {!lecture && (
                        <MenuEtats
                          libelle={`Gestes sur la ligne ${l.libelle || "sans libellé"}`}
                          choix={[
                            { libelle: l.aPiece ? "Modifier" : "Modifier ou joindre une pièce", icone: Pencil, onChoisir: () => setEdition(l.id) },
                            { libelle: "Supprimer", icone: Trash2, rouge: true, onChoisir: () => setASupprimer(l) },
                          ]}
                        />
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={3}>
                  Au {formatDate(aujourdhui())}
                </th>
                <td className="is-n">{mt(t.declare)}</td>
                <td className="is-n">{mt(t.honoraires)}</td>
                <td className="is-n">{mt(t.reglements)}</td>
                <td className={cn("is-n hb-solde", t.solde > 0.0005 && "is-du")}>{formatTnd(t.solde)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {importer && (
        <ImportLignes
          societeId={societeId}
          societeNom={societeNom}
          onFermer={() => {
            setImporter(false);
            onChange?.();
          }}
        />
      )}
      {aSupprimer && (
        <Confirmer
          titre={`Supprimer la ligne « ${aSupprimer.libelle || "sans libellé"} » ?`}
          texte={`La ligne${aSupprimer.aPiece ? " et sa pièce jointe disparaissent" : " disparaît"} ; le solde des lignes suivantes est recalculé (${formatTnd(Math.abs(aSupprimer.total - aSupprimer.reglement))} TND de ${aSupprimer.total - aSupprimer.reglement >= 0 ? "moins" : "plus"}).`}
          action="Supprimer la ligne"
          onFermer={() => setASupprimer(null)}
          onOui={async () => {
            await remove(aSupprimer.id);
            toast.success("Ligne supprimée");
            onChange?.();
          }}
        />
      )}
    </div>
  );
}
