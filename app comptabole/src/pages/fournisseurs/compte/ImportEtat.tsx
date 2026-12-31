import { useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Upload } from "lucide-react";
import { arrondi3 as r3 } from "../../../../shared/arrondi.js";
import { lireClasseurExcel } from "@/lib/classeurExcel";
import { lireEtatsFournisseurs, type FeuilleFournisseur } from "@/lib/etatFournisseursClasseur";
import { anomaliesLigne, rapprocherFeuille, type EtatPlan, type RapprochementFeuille } from "@/lib/etatFournisseursRapprochement";
import { MODE_LABELS } from "@/lib/fournisseurs";
import { fmtMontant } from "@/lib/stockRecap";
import { cn, formatDate } from "@/lib/utils";
import type { BilanImportEtat, ImportEtat as ImportEtatDonnees } from "@/store/fournisseurs";
import type { FactureFournisseur } from "@/types";
import { CarteSaisie } from "@/pages/etatsFinanciers/cloture/pieces";

interface FeuilleRapprochee {
  feuille: FeuilleFournisseur;
  rap: RapprochementFeuille;
}

const ETATS: Record<EtatPlan, { libelle: string; ton: string }> = {
  ok: { libelle: "Exact", ton: "is-vert" },
  partiel: { libelle: "Partiel", ton: "is-bleu" },
  excedent: { libelle: "Écart", ton: "is-ambre" },
  orphelin: { libelle: "À part", ton: "is-ambre" },
  incomplet: { libelle: "Incomplet", ton: "is-rouge" },
};

const cle = (f: number, p: number) => `${f}:${p}`;

/**
 * Importer un état fournisseur Excel (une feuille par fournisseur) : règlements et suivi des proformas sont rapprochés des factures d'achat
 * du stock ; une facture absente du stock n'est jamais inventée. La logique est celle de l'ancien écran.
 */
export function ImportEtat({ societeId, factures, onFermer, onImporter }: { societeId: string; factures: FactureFournisseur[]; onFermer: () => void; onImporter: (data: ImportEtatDonnees) => Promise<BilanImportEtat> }) {
  const [nomFichier, setNomFichier] = useState("");
  const [lues, setLues] = useState<FeuilleRapprochee[]>([]);
  const [ignorees, setIgnorees] = useState<string[]>([]);
  const [erreur, setErreur] = useState("");
  const [lecture, setLecture] = useState(false);
  const [saving, setSaving] = useState(false);
  const [survol, setSurvol] = useState(false);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [avecSuivi, setAvecSuivi] = useState(true);
  const [bilan, setBilan] = useState<BilanImportEtat | null>(null);
  const entree = useRef<HTMLInputElement>(null);

  async function choisir(file: File | undefined) {
    if (!file) return;
    setLecture(true);
    setErreur("");
    setBilan(null);
    try {
      const { feuilles, ignorees: sans } = lireEtatsFournisseurs(await lireClasseurExcel(file));
      if (feuilles.length === 0) throw new Error("Aucun état fournisseur reconnu (colonnes N° facture, Mont fact, Mode de règlement…).");
      const rapprochees = feuilles.map((feuille) => ({ feuille, rap: rapprocherFeuille(feuille, factures) }));
      setNomFichier(file.name);
      setLues(rapprochees);
      setIgnorees(sans);
      // Par défaut : les règlements exacts et partiels. Les écarts se cochent à la main.
      const initial = new Set<string>();
      rapprochees.forEach(({ rap }, f) =>
        rap.importables.forEach(({ plan }) => {
          if (plan.etat === "ok" || plan.etat === "partiel") initial.add(cle(f, plan.index));
        }),
      );
      setSelection(initial);
    } catch (err) {
      setLues([]);
      setErreur(err instanceof Error ? err.message : "Fichier illisible.");
    } finally {
      setLecture(false);
    }
  }

  const importables = useMemo(() => new Set(lues.flatMap(({ rap }, f) => rap.importables.map(({ plan }) => cle(f, plan.index)))), [lues]);
  const nbLignes = lues.reduce((s, { feuille }) => s + feuille.factures.length, 0);
  const nbRetrouvees = lues.reduce((s, { rap }) => s + rap.lignes.filter((l) => l.mouvements.length > 0 && l.manquants.length === 0 && l.ambigus.length === 0).length, 0);
  const nbSuivis = lues.reduce((s, { rap }) => s + rap.lignes.filter((l) => l.mouvements.length > 0 && (l.facture.proforma || l.facture.numTitre || l.facture.etatChargement || l.facture.vuPasse)).length, 0);
  const nbChoisis = selection.size;

  async function importer() {
    setSaving(true);
    try {
      const payload: ImportEtatDonnees = { societeId, suivis: [], reglements: [] };
      lues.forEach(({ feuille, rap }, f) => {
        for (const imp of rap.importables) {
          if (!selection.has(cle(f, imp.plan.index))) continue;
          const r = imp.plan.reglement;
          const affecte = r3(imp.affectations.reduce((s, a) => s + a.montant, 0));
          const rs = Math.min(r.rsMontant, affecte);
          payload.reglements.push({
            fournisseurCle: imp.fournisseurCle,
            dateReglement: r.date,
            mode: r.mode,
            reference: r.reference,
            banque: r.banque,
            devise: imp.devise,
            rsNumero: r.rsNumero,
            rsTaux: affecte > 0 ? r3((rs / affecte) * 100) : 0,
            rsMontant: rs,
            note: `Importé de l'état « ${feuille.nom} »`,
            affectations: imp.affectations,
          });
        }
        if (avecSuivi) {
          for (const l of rap.lignes) {
            const p = l.facture.proforma;
            if (l.mouvements.length === 0 || !(p || l.facture.numTitre || l.facture.etatChargement || l.facture.vuPasse)) continue;
            for (const m of l.mouvements) {
              payload.suivis.push({
                mouvementId: m.id,
                numProforma: p?.num ?? "",
                dateProforma: p?.date ?? null,
                montantProforma: p?.montant ?? 0,
                qteProforma: p?.qte ?? 0,
                etatProforma: p?.etat ?? "",
                numTitre: l.facture.numTitre,
                etatChargement: l.facture.etatChargement,
                vuPasse: l.facture.vuPasse,
              });
            }
          }
        }
      });
      setBilan(await onImporter(payload));
    } catch {
      // erreur déjà affichée par le store
    } finally {
      setSaving(false);
    }
  }

  const basculer = (k: string) =>
    setSelection((s) => {
      const suite = new Set(s);
      if (!suite.delete(k)) suite.add(k);
      return suite;
    });

  return (
    <CarteSaisie
      titre="Importer un état fournisseur"
      large
      sous={
        bilan
          ? "Ce qui a été repris de l'état."
          : "Classeur Excel de vos états, une feuille par fournisseur. Les factures sont retrouvées par leur n° dans le stock ; une facture absente du stock n'est pas créée."
      }
      onFermer={onFermer}
      pied={
        bilan ? (
          <button type="button" className="efq-b is-plein" onClick={onFermer}>
            Fermer
          </button>
        ) : (
          <>
            <button type="button" className="efq-b" onClick={onFermer}>
              Annuler
            </button>
            {lues.length > 0 && (
              <button type="button" className="efq-b is-plein" disabled={saving || lues.length === 0 || (nbChoisis === 0 && !(avecSuivi && nbSuivis > 0))} onClick={() => void importer()}>
                {saving ? "Import…" : `Importer ${nbChoisis} règlement${nbChoisis > 1 ? "s" : ""}`}
              </button>
            )}
          </>
        )
      }
    >
      {!bilan && (
        <div
          className={cn("ef5-depot", survol && "is-survol")}
          onDragOver={(e) => (e.preventDefault(), setSurvol(true))}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSurvol(false);
            void choisir(e.dataTransfer.files?.[0]);
          }}
        >
          <Upload aria-hidden="true" />
          <p>{lecture ? "Lecture en cours…" : nomFichier ? <>Lu : <b>{nomFichier}</b>. Déposez-en un autre pour le remplacer.</> : <><b>Déposez l'état ici</b> ou choisissez-le.</>}</p>
          <button type="button" className="efq-b is-petit" disabled={lecture || saving} onClick={() => entree.current?.click()}>
            Choisir un fichier
          </button>
          <input
            ref={entree}
            type="file"
            hidden
            aria-label="État fournisseur à importer"
            accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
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

      {lues.length > 0 && !bilan && (
        <>
          <p className="bq-resume">
            <b>{lues.length}</b> feuille{lues.length > 1 ? "s" : ""}, <b>{nbRetrouvees}</b> ligne{nbRetrouvees > 1 ? "s" : ""} de facture retrouvée{nbRetrouvees > 1 ? "s" : ""} sur <b>{nbLignes}</b>,{" "}
            <b>{importables.size}</b> règlement{importables.size > 1 ? "s" : ""} importable{importables.size > 1 ? "s" : ""}
            {ignorees.length > 0 && <small> ; feuille(s) ignorée(s) : {ignorees.join(", ")}</small>}
          </p>
          {nbRetrouvees === 0 && (
            <p role="alert" className="bq-note">
              Aucune facture du classeur n'a été retrouvée dans le stock de cette société. Les factures d'achat y sont lues par leur n° : enregistrez-les d'abord dans le stock.
            </p>
          )}
          {lues.map(({ feuille, rap }, f) => {
            const manquantes = rap.lignes.filter((l) => l.manquants.length > 0 || l.ambigus.length > 0);
            const anomalies = rap.lignes.flatMap((l) => anomaliesLigne(l, factures).map((a) => `${l.facture.texteNumero || "ligne " + l.facture.ligne} : ${a}`));
            return (
              <section key={feuille.nom} className="fo-feuille" aria-label={`Feuille ${feuille.nom}`}>
                <header>
                  <h3>{feuille.nom}</h3>
                  <small>
                    {rap.lignes.length - manquantes.length} facture{rap.lignes.length - manquantes.length > 1 ? "s" : ""} retrouvée{rap.lignes.length - manquantes.length > 1 ? "s" : ""} sur {rap.lignes.length},{" "}
                    {rap.importables.length} règlement{rap.importables.length > 1 ? "s" : ""} importable{rap.importables.length > 1 ? "s" : ""} sur {rap.plans.length}
                  </small>
                </header>
                {rap.plans.length > 0 && (
                  <div className="ef-defile">
                    <table className="bq-table">
                      <caption className="sr-only">Règlements de la feuille {feuille.nom}</caption>
                      <thead>
                        <tr>
                          <th scope="col">
                            <span className="sr-only">Importer</span>
                          </th>
                          <th scope="col">Date</th>
                          <th scope="col">Règlement</th>
                          <th scope="col">Banque</th>
                          <th scope="col">N° RS</th>
                          <th scope="col" className="is-n">
                            Total réglé
                          </th>
                          <th scope="col">État</th>
                          <th scope="col">Remarque</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rap.plans.map((plan) => {
                          const k = cle(f, plan.index);
                          const possible = importables.has(k);
                          const r = plan.reglement;
                          return (
                            <tr key={k} className={cn(!possible && "fo-gris")}>
                              <td>
                                <input
                                  type="checkbox"
                                  className="bq-case-seule"
                                  checked={selection.has(k)}
                                  disabled={!possible}
                                  aria-label={`Importer le règlement du ${r.date ? formatDate(r.date) : "sans date"} (${r.reference || MODE_LABELS[r.mode]})`}
                                  onChange={() => basculer(k)}
                                />
                              </td>
                              <td>{r.date ? formatDate(r.date) : "–"}</td>
                              <th scope="row">
                                {MODE_LABELS[r.mode]}
                                {r.reference && <small> {r.reference}</small>}
                              </th>
                              <td>{r.banque || "–"}</td>
                              <td>{r.rsNumero || "–"}</td>
                              <td className="is-n">{fmtMontant(plan.brut)}</td>
                              <td>
                                <span className={cn("efq-ton", ETATS[plan.etat].ton)}>{ETATS[plan.etat].libelle}</span>
                              </td>
                              <td>{plan.note}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {manquantes.length > 0 && (
                  <p className="efq-doux">
                    {manquantes.length} ligne{manquantes.length > 1 ? "s" : ""} du classeur sans facture correspondante dans le stock (par exemple{" "}
                    {manquantes
                      .slice(0, 4)
                      .map((l) => l.manquants[0] ?? l.ambigus[0])
                      .join(", ")}
                    ).
                  </p>
                )}
                {anomalies.length > 0 && (
                  <details className="fo-details">
                    <summary>
                      <AlertTriangle aria-hidden="true" />
                      {anomalies.length} différence{anomalies.length > 1 ? "s" : ""} avec le stock
                    </summary>
                    <ul>
                      {anomalies.slice(0, 8).map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                      {anomalies.length > 8 && <li>Et {anomalies.length - 8} autres.</li>}
                    </ul>
                  </details>
                )}
                {feuille.avertissements.length > 0 && <p className="efq-doux">{feuille.avertissements.slice(0, 3).join(" ")}</p>}
              </section>
            );
          })}
          {nbSuivis > 0 && (
            <label className="bq-case">
              <input type="checkbox" checked={avecSuivi} onChange={(e) => setAvecSuivi(e.target.checked)} />
              Reprendre aussi la proforma, le titre, l'état de chargement et « vu passé » de {nbSuivis} facture{nbSuivis > 1 ? "s" : ""} retrouvée{nbSuivis > 1 ? "s" : ""}
            </label>
          )}
        </>
      )}

      {bilan && (
        <div role="status" className="bq-controle is-ok">
          <h4>
            <CheckCircle2 aria-hidden="true" />
            Import terminé
          </h4>
          <ul>
            <li>
              {bilan.crees} règlement{bilan.crees > 1 ? "s" : ""} créé{bilan.crees > 1 ? "s" : ""}
            </li>
            {bilan.ignores > 0 && (
              <li>
                {bilan.ignores} déjà présent{bilan.ignores > 1 ? "s" : ""}, non recréé{bilan.ignores > 1 ? "s" : ""}
              </li>
            )}
            {bilan.suivisMaj > 0 && (
              <li>
                {bilan.suivisMaj} suivi{bilan.suivisMaj > 1 ? "s" : ""} de facture mis à jour
              </li>
            )}
            {bilan.refuses.length > 0 && (
              <li className="is-rouge">
                {bilan.refuses.length} refusé{bilan.refuses.length > 1 ? "s" : ""} : {bilan.refuses.slice(0, 3).map((x) => x.raison).join(" ; ")}
              </li>
            )}
          </ul>
        </div>
      )}
    </CarteSaisie>
  );
}
