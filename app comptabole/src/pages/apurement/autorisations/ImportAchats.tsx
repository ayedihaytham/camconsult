import { useState } from "react";
import { toast } from "sonner";
import { Check, Download, FileCheck2, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { inputRate } from "@/lib/apurement";
import { importReviewIssues, importWarning, rowReviewRequired, sourceReviewRequired, type ImportPreview, type ImportRow } from "@/lib/apurementImport";
import { jour, montant, somme } from "@/lib/apurementAutorisations";
import { cn } from "@/lib/utils";
import { CarteSaisie } from "@/pages/etatsFinanciers/cloture/pieces";
import type { ApurementRecord, Quarter } from "@/types/apurement";
import { lireFichier, messageErreur } from "./donnees";

const PAGE = 15;

/**
 * Importer des achats (Excel au modèle Factures, ou BCD reconnu) : aperçu sans écriture, choix des lignes, décision motivée pour les
 * doublons, les TVA différentes et les mises à jour, puis confirmation. Un même fichier réimporté ne crée aucun doublon.
 */
export function ImportAchats({
  societeId,
  societeNom,
  annee,
  trimestre,
  bcs,
  onFermer,
  onImporte,
}: {
  societeId: string;
  societeNom?: string;
  annee: number;
  trimestre: Quarter;
  bcs: ApurementRecord[];
  onFermer: () => void;
  onImporte: () => void;
}) {
  const [fichier, setFichier] = useState<File | null>(null);
  const [taux, setTaux] = useState("19");
  const [apercu, setApercu] = useState<ImportPreview | null>(null);
  const [choisies, setChoisies] = useState<number[]>([]);
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [cibles, setCibles] = useState<Record<number, string>>({});
  const [bcLigne, setBcLigne] = useState<Record<number, string>>({});
  const [noteSource, setNoteSource] = useState("");
  const [identite, setIdentite] = useState(false);
  const [noteGroupe, setNoteGroupe] = useState("");
  const [page, setPage] = useState(0);
  const [rapport, setRapport] = useState<unknown>(null);
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  const bcParNumero = (n: string) => bcs.find((b) => (b.numero ?? "").trim().toLowerCase() === n.trim().toLowerCase());
  const mapping = Object.fromEntries(Object.entries(bcLigne).map(([k, n]) => [k, bcParNumero(n)?.id ?? ""]).filter(([, id]) => id)) as Record<number, string>;
  const points = apercu ? importReviewIssues(apercu, choisies, notes, cibles, mapping, noteSource, identite) : [];
  const fige = occupe || Boolean(apercu?.alreadyCommitted);
  const ecartIdentite = apercu?.warnings.some((w) => w.code === "IDENTITE_DECLARANT_DIFFERENTE");
  const lignes = apercu?.rows ?? [];
  const htChoisi = somme(lignes.filter((r) => choisies.includes(r.row)).map((r) => r.montantHtMillimes));

  async function previsualiser() {
    if (!fichier) return;
    setOccupe(true);
    setErreur("");
    try {
      if (fichier.size > 10 * 1024 * 1024) throw new Error("Fichier limité à 10 Mo.");
      const contenuBase64 = (await lireFichier(fichier)).split(",")[1];
      const p = await api.post<ImportPreview>("/apurement/imports/preview", { societeId, annee, trimestre, nom: fichier.name, contenuBase64, tauxTvaBps: inputRate(taux) });
      setApercu(p);
      setChoisies([]);
      setNotes({});
      setCibles({});
      setBcLigne({});
      setNoteSource("");
      setIdentite(false);
      setRapport(null);
      setPage(0);
    } catch (e) {
      setErreur(messageErreur(e, "Le fichier n'a pas pu être lu."));
    } finally {
      setOccupe(false);
    }
  }

  async function confirmer() {
    if (!apercu || fige) return;
    if (points.length) {
      setErreur(points[0].message);
      return;
    }
    setOccupe(true);
    setErreur("");
    try {
      const r = await api.post(`/apurement/imports/${apercu.batchId}/commit`, {
        previewHash: apercu.previewHash,
        motifEcartPied: noteSource,
        rows: choisies.map((row) => ({
          row,
          ...(mapping[row] ? { bcId: mapping[row] } : {}),
          ...(cibles[row] ? { updateFactureId: cibles[row], expectedVersion: apercu.rows.find((x) => x.row === row)?.matches?.find((m) => m.id === cibles[row])?.version } : {}),
          motif: notes[row] ?? "",
        })),
      });
      setRapport(r);
      setApercu({ ...apercu, alreadyCommitted: true });
      toast.success(`${choisies.length} ligne${choisies.length > 1 ? "s" : ""} importée${choisies.length > 1 ? "s" : ""}`);
      onImporte();
    } catch (e) {
      setErreur(messageErreur(e, "Import non effectué ; vos choix sont conservés."));
    } finally {
      setOccupe(false);
    }
  }

  const basculer = (r: ImportRow) => setChoisies((s) => (s.includes(r.row) ? s.filter((x) => x !== r.row) : [...s, r.row]));

  const pied = apercu?.alreadyCommitted ? (
    <>
      {rapport != null && (
        <button
          type="button"
          className="efq-lien"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([JSON.stringify(rapport, null, 2)], { type: "application/json" }));
            const a = document.createElement("a");
            a.href = url;
            a.download = "rapport-import-apurement.json";
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
          }}
        >
          <Download aria-hidden="true" />
          Rapport d'import
        </button>
      )}
      <span className="ap-espace" />
      <button type="button" className="efq-b is-plein" onClick={onFermer}>
        Revenir aux factures
      </button>
    </>
  ) : apercu ? (
    <>
      <span className="ap-import__compte">
        <b>
          {choisies.length} ligne{choisies.length > 1 ? "s" : ""}
        </b>{" "}
        HT {montant(htChoisi)}
      </span>
      <span className="ap-espace" />
      <button type="button" className="efq-b" onClick={onFermer}>
        Annuler
      </button>
      <button type="button" className="efq-b is-plein" disabled={occupe || points.length > 0} onClick={() => void confirmer()}>
        {occupe ? "Import…" : `Importer ${choisies.length} ligne${choisies.length > 1 ? "s" : ""}`}
      </button>
    </>
  ) : (
    <>
      <a className="efq-lien" href="/apurement-aide/modele-achats.xlsx" download>
        <Download aria-hidden="true" />
        Modèle Excel vierge
      </a>
      <span className="ap-espace" />
      <button type="button" className="efq-b" onClick={onFermer}>
        Annuler
      </button>
      <button type="button" className="efq-b is-plein" disabled={!fichier || !taux.trim() || occupe} onClick={() => void previsualiser()}>
        {occupe ? "Lecture…" : "Voir l'aperçu"}
      </button>
    </>
  );

  return (
    <CarteSaisie className="ap ap-sombre ap-fen" titre="Importer des achats" sous={`${societeNom ?? "La société"}, ${trimestre} ${annee}. Rien n'est écrit avant la confirmation.`} onFermer={onFermer} large pied={pied}>
      <div className="ap-import" data-tour="apurement-import">
        <div className="ap-import__fichier">
          <label className={cn("efq-b ap-fichier", fige && "is-occupe")}>
            <Upload aria-hidden="true" />
            <span className="ap-fichier__nom">{fichier ? fichier.name : "Choisir le fichier (XLS, XLSX, BCD)"}</span>
            <input
              type="file"
              className="sr-only"
              disabled={fige}
              onChange={(e) => {
                setFichier(e.target.files?.[0] ?? null);
                setApercu(null);
                setRapport(null);
                setErreur("");
              }}
            />
          </label>
          <label className="ef5-champ is-court">
            <span>Taux de TVA (%)</span>
            <input className="ap-chiffre" inputMode="decimal" value={taux} disabled={occupe || Boolean(apercu)} onChange={(e) => setTaux(e.target.value)} />
          </label>
          {apercu && !apercu.alreadyCommitted && (
            <button type="button" className="efq-lien" disabled={occupe} onClick={() => void previsualiser()}>
              Relire le fichier
            </button>
          )}
        </div>
        <p className="ap-doux">10 Mo maximum. Le taux sert au calcul provisoire ; les montants du fichier ne sont pas modifiés.</p>

        {erreur && (
          <p role="alert" className="ap-erreur">
            {erreur}
          </p>
        )}

        {apercu && (
          <>
            <div className="ap-import__resume">
              <FileCheck2 aria-hidden="true" />
              <p>
                <b>
                  {lignes.length} ligne{lignes.length > 1 ? "s" : ""} reconnue{lignes.length > 1 ? "s" : ""}
                </b>
                , {lignes.filter((r) => r.errors.length).length} invalide(s), {lignes.filter((r) => r.duplicate).length} doublon(s) possible(s).
                {apercu.profil?.raisonSociale && ` Déclarant du fichier : ${apercu.profil.raisonSociale}, MF ${apercu.profil.matriculeFiscal || "non indiqué"}.`}
              </p>
            </div>

            {apercu.alreadyCommitted && (
              <p role="status" className="ap-ok">
                <Check aria-hidden="true" />
                {rapport != null ? "Import validé." : "Ce fichier a déjà été importé."} Aucun doublon n'est créé par un réimport. Vérifiez ensuite les matricules et les dates.
              </p>
            )}

            {!!apercu.warnings.length && (
              <div className="ap-import__revue">
                <h5>À revoir avant l'import</h5>
                {apercu.warnings.map((w, i) => (
                  <p key={i}>
                    {w.message}
                    {w.tva ? ` Écart de TVA : ${montant(w.tva)}.` : ""}
                  </p>
                ))}
                {ecartIdentite && (
                  <button type="button" className="ap-bascule" aria-pressed={identite} disabled={fige} onClick={() => setIdentite((v) => !v)}>
                    <Check aria-hidden="true" />
                    Ce fichier appartient bien à {societeNom ?? "cette société"}
                  </button>
                )}
                {sourceReviewRequired(apercu) && (
                  <label className="ef5-champ is-large">
                    <span>Explication des écarts du fichier</span>
                    <textarea rows={2} value={noteSource} disabled={fige} onChange={(e) => setNoteSource(e.target.value)} placeholder="Vérifications faites et traitement retenu ; rien n'est corrigé automatiquement." />
                  </label>
                )}
              </div>
            )}

            {!apercu.alreadyCommitted && (
              <div className="ap-import__outils">
                <button type="button" className="efq-b is-petit" disabled={occupe} onClick={() => setChoisies(lignes.filter((r) => !r.errors.length && !r.duplicate).map((r) => r.row))}>
                  Choisir les lignes valides sans doublon
                </button>
                <button type="button" className="efq-lien" disabled={!choisies.length} onClick={() => setChoisies([])}>
                  Ne rien choisir
                </button>
                <form
                  className="ap-mini"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (noteGroupe.trim()) setNotes((n) => ({ ...n, ...Object.fromEntries(choisies.map((r) => [r, noteGroupe.trim()])) }));
                  }}
                >
                  <label className="sr-only" htmlFor="ap-note-groupe">
                    Justification pour les lignes choisies
                  </label>
                  <input id="ap-note-groupe" value={noteGroupe} onChange={(e) => setNoteGroupe(e.target.value)} placeholder="Une justification pour toutes les lignes choisies" />
                  <button type="submit" className="efq-b is-petit" disabled={!noteGroupe.trim() || !choisies.length}>
                    Appliquer
                  </button>
                </form>
              </div>
            )}

            <ul className="ap-import__lignes">
              {lignes.slice(page * PAGE, (page + 1) * PAGE).map((r) => {
                const choisie = choisies.includes(r.row);
                const note = rowReviewRequired(r, cibles[r.row], mapping[r.row]);
                return (
                  <li key={r.row} className={cn(choisie && "is-choisie", r.errors.length > 0 && "is-invalide")}>
                    <button type="button" className="ap-import__choix" aria-pressed={choisie} disabled={fige || r.errors.length > 0} onClick={() => basculer(r)} aria-label={`Importer la ligne ${r.row}, facture ${r.numeroFacture}`}>
                      <Check aria-hidden="true" />
                    </button>
                    <div className="ap-import__faits">
                      <b>{r.numeroFacture || `Ligne ${r.row}`}</b>
                      <small>
                        {r.fournisseur}, {r.dateFacture ? jour(r.dateFacture) : r.dateBrute || "date absente"}, BC {r.bcNumero || "absent"}
                      </small>
                    </div>
                    <span className="ap-chiffre">
                      {montant(r.montantHtMillimes)}
                      <small>TVA {montant(r.tvaSuspendueMillimes)}</small>
                    </span>
                    <div className="ap-import__decision">
                      {r.errors.map((s, i) => (
                        <p key={i} className="ap-erreur">
                          {s}
                        </p>
                      ))}
                      {r.warnings.map((s) => (
                        <p key={s} className="ap-doux">
                          {importWarning(s)}
                        </p>
                      ))}
                      {!!r.matches?.length && (
                        <div className="ef2-choix" role="group" aria-label={`Ligne ${r.row} : facture déjà présente`}>
                          <button type="button" aria-pressed={!cibles[r.row]} disabled={fige} onClick={() => setCibles((t) => ({ ...t, [r.row]: "" }))}>
                            Facture distincte
                          </button>
                          {r.matches.map((m) => (
                            <button key={m.id} type="button" aria-pressed={cibles[r.row] === m.id} disabled={fige} onClick={() => setCibles((t) => ({ ...t, [r.row]: m.id }))}>
                              Mettre à jour ({m.date ? jour(m.date) : "date incomplète"}, HT {montant(m.ht)})
                            </button>
                          ))}
                        </div>
                      )}
                      {note && (
                        <label className="ef5-champ is-large">
                          <span>Justification</span>
                          <input value={notes[r.row] ?? ""} disabled={fige} onChange={(e) => setNotes((n) => ({ ...n, [r.row]: e.target.value }))} placeholder="La décision, après vérification" />
                        </label>
                      )}
                      <details className="ap-import__brut">
                        <summary>BC et valeurs du fichier</summary>
                        <label className="ef5-champ">
                          <span>Bon de commande existant</span>
                          <input value={bcLigne[r.row] ?? ""} list="ap-import-bcs" disabled={fige} onChange={(e) => setBcLigne((m) => ({ ...m, [r.row]: e.target.value }))} placeholder={`sinon : créer ou rapprocher ${r.bcNumero}`} />
                        </label>
                        <pre>{JSON.stringify(r.raw, null, 2)}</pre>
                      </details>
                    </div>
                  </li>
                );
              })}
            </ul>
            <datalist id="ap-import-bcs">
              {bcs.map((b) => (
                <option key={b.id} value={b.numero} />
              ))}
            </datalist>
            {lignes.length > PAGE && (
              <div className="ap-import__pages">
                <button type="button" className="efq-lien" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  Précédentes
                </button>
                <span>
                  {page * PAGE + 1}–{Math.min((page + 1) * PAGE, lignes.length)} sur {lignes.length}
                </span>
                <button type="button" className="efq-lien" disabled={(page + 1) * PAGE >= lignes.length} onClick={() => setPage((p) => p + 1)}>
                  Suivantes
                </button>
              </div>
            )}
            {!apercu.alreadyCommitted && points.length > 0 && (
              <div className="ap-import__points" aria-live="polite">
                <p>Avant d'importer :</p>
                <ul>
                  {points.slice(0, 4).map((p, i) => (
                    <li key={i}>{p.message}</li>
                  ))}
                </ul>
                {points.length > 4 && <p>Et {points.length - 4} autre(s) point(s).</p>}
              </div>
            )}
          </>
        )}
      </div>
    </CarteSaisie>
  );
}
