import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Check, Paperclip, Plus, Send, Trash2, Undo2 } from "lucide-react";
import { ChoixTable } from "@/components/layout/tapis/ChoixTable";
import { usePermissions } from "@/hooks/usePermissions";
import { etatTableau, pluriel } from "@/lib/collecte/enveloppes";
import { largeurColonne } from "@/lib/collecte/largeurs";
import { computeManques, ligneComplete } from "@/lib/collecte/manques";
import { sectionOuverte, sectionStatut } from "@/lib/collecte/sections";
import { TAB_BY_KEY, cellNumber, estColonneMontant, type TabColumn, type TabDef, type TabRow } from "@/lib/collecte/tabs";
import { cn } from "@/lib/utils";
import { useCollectes } from "@/store/collectes";
import type { CollecteFull } from "@/types";

const MOTIFS = ["Il manque des lignes : complétez le tableau.", "Des montants ne correspondent pas aux pièces.", "Joignez les pièces justificatives."];
const montant = (n: number) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(n);
const vide = (v: unknown) => v === undefined || v === null || String(v).trim() === "";

/** Une case telle qu'on la lit : montants groupés à trois décimales, dates en jj/mm/aaaa. */
function lire(col: TabColumn, v: unknown): string {
  if (vide(v)) return "";
  if (col.type === "number") return estColonneMontant(col.key) ? montant(cellNumber(v)) : String(v);
  if (col.type === "date") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v);
  }
  return String(v);
}

/** Tableau que la saisie simple ne sait pas tenir : bordereaux à répartir, plages de numéros, module, envoi ligne à ligne. */
export function saisieAvancee(def: TabDef | undefined, c: Pick<CollecteFull, "envoiParLignes">, onglet: string): boolean {
  return !def || Boolean(def.groupe || def.plageNumeros || def.module) || onglet === "souche_cheques" || Boolean(c.envoiParLignes);
}

/**
 * Une feuille de la collecte : les lignes d'un tableau, denses, montants alignés ; une case vide demandée au client porte un « ? ».
 * Le cabinet rend son verdict (valider, renvoyer avec un motif) ou demande le tableau au client ; le client remplit et transmet.
 */
export function Feuille({ c, onglet, client, onDecide, onSuivant }: { c: CollecteFull; onglet: string; client?: boolean; onDecide?: () => void; onSuivant?: () => void }) {
  const { isAdmin, isCollaborateur, canManageCollaborateurs } = usePermissions();
  const valider = useCollectes((s) => s.validerSection);
  const renvoyer = useCollectes((s) => s.renvoyerSection);
  const demander = useCollectes((s) => s.sendRecapSection);
  const retirer = useCollectes((s) => s.closeRecapSection);
  const def = TAB_BY_KEY[onglet];
  const etat = etatTableau(c, onglet);
  const section = c.sections.find((s) => s.onglet === onglet);
  const archivee = c.statut === "archive";
  const lignes = useMemo(() => c.lignes.filter((l) => l.onglet === onglet).sort((a, b) => a.ordre - b.ordre), [c.lignes, onglet]);
  const manques = useMemo(() => computeManques(c).filter((m) => m.onglet === onglet), [c, onglet]);
  const trous = new Set(manques.map((m) => `${m.ordre}:${m.col}`));
  const [renvoi, setRenvoi] = useState(false);
  const [motif, setMotif] = useState("");
  const [occupe, setOccupe] = useState(false);
  const cabinet = !client && (isAdmin || isCollaborateur);
  const gere = !client && (isAdmin || canManageCollaborateurs);
  const saisie = client && !archivee && sectionOuverte(sectionStatut(c, onglet)) && !def?.cabinetSeul;

  async function agir(f: () => Promise<unknown>, ok: string) {
    if (occupe) return;
    setOccupe(true);
    try {
      await f();
      toast.success(ok);
      onDecide?.();
    } catch {
      // Le store affiche l'erreur ; la feuille reste ouverte pour réessayer.
    } finally {
      setOccupe(false);
    }
  }

  if (!def) return <p className="ev-aide">Ce tableau n'existe plus dans le modèle de collecte.</p>;
  if (saisie) {
    return saisieAvancee(def, c, onglet) ? (
      <p className="ev-aide">
        Ce tableau se remplit dans l'éditeur complet (répartition, plage de numéros ou envoi ligne à ligne).{" "}
        <Link className="tt-lien" to={`/collectes/${c.id}?tab=${onglet}`}>Ouvrir l'éditeur</Link>
      </p>
    ) : (
      <Saisie c={c} def={def} onglet={onglet} onFait={onDecide} />
    );
  }

  const lignesAffichees = def.derive ? def.derive(lignes.map((l) => l.data)) : lignes.map((l) => l.data);
  const total = def.totalKey ? lignesAffichees.reduce((s, r) => s + cellNumber(r[def.totalKey!]), 0) : null;
  return (
    <div className="ev-feuille">
      {etat === "a_corriger" && section?.motifRenvoi && (
        <p className="ev-motif"><b>{client ? "Le cabinet demande" : "Renvoyé au client"} :</b> {section.motifRenvoi}</p>
      )}
      {def.aide && client && <p className="ev-aide">{def.aide}</p>}
      <Grille def={def} lignes={lignesAffichees} trous={client ? new Set() : trous} total={total} />
      {cabinet && !archivee && etat === "transmis" &&
        (renvoi ? (
          <form
            className="ev-renvoi"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              if (motif.trim()) void agir(() => renvoyer(c.id, onglet, motif.trim()), `« ${def.label} » renvoyé au client`);
            }}
          >
            <label htmlFor={`motif-${onglet}`}>Ce que le client doit corriger</label>
            <span className="ev-renvoi__vite">
              {MOTIFS.map((m) => (
                <button type="button" key={m} aria-pressed={motif === m} onClick={() => setMotif(m)}>{m}</button>
              ))}
            </span>
            <textarea id={`motif-${onglet}`} rows={2} value={motif} autoFocus onChange={(e) => setMotif(e.target.value)} placeholder="Le motif s'affiche au client au-dessus du tableau." />
            <span className="ev-verdict">
              <button type="button" className="tt-b is-petit" onClick={() => setRenvoi(false)}>Annuler</button>
              <span className="ev-verdict__reste" />
              <button type="submit" className="tt-b is-rouge-plein" disabled={!motif.trim() || occupe}><Undo2 aria-hidden="true" />Renvoyer au client</button>
            </span>
          </form>
        ) : (
          <div className="ev-verdict">
            <button type="button" className="tt-b" onClick={() => (setRenvoi(true), setMotif(manques.length ? `Complétez les ${pluriel(manques.length, "case vide", "cases vides")} du tableau.` : ""))}>
              <Undo2 aria-hidden="true" />Renvoyer…
            </button>
            <span className="ev-verdict__reste" />
            <button type="button" className="tt-b is-vert" disabled={occupe} onClick={() => void agir(() => valider(c.id, onglet), `« ${def.label} » validé`)}>
              <Check aria-hidden="true" />Valider ce tableau
            </button>
            {onSuivant && (
              <button type="button" className="tt-lien ev-suivant" onClick={onSuivant}>
                Suivant à examiner<ArrowRight aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
      {gere && !archivee && etat === "pas_demande" && !def.module && (
        <div className="ev-verdict">
          <span className="ev-aide">{lignes.length === 0 ? "Le tableau est vide : le client le remplira." : manques.length ? `${pluriel(manques.length, "case vide", "cases vides")} à faire compléter.` : "Le tableau est complet."}</span>
          <span className="ev-verdict__reste" />
          <button type="button" className="tt-b is-plein" disabled={occupe} onClick={() => void agir(() => demander(c.id, onglet, Math.max(1, manques.length)), `« ${def.label} » demandé au client`)}>
            <Send aria-hidden="true" />Demander au client
          </button>
        </div>
      )}
      {gere && !archivee && etat === "chez_client" && (
        <div className="ev-verdict">
          <span className="ev-aide">Demandé au client ; il le voit dans ses pièces à remplir.</span>
          <span className="ev-verdict__reste" />
          <button type="button" className="tt-lien" disabled={occupe} onClick={() => void agir(() => retirer(c.id, onglet), `Demande « ${def.label} » retirée`)}>Retirer la demande</button>
        </div>
      )}
      {!client && !archivee && (
        <Link className="tt-lien ev-editeur" to={`/collectes/${c.id}?tab=${onglet}`}>Saisir, importer ou exporter dans l'éditeur complet</Link>
      )}
    </div>
  );
}

function Grille({ def, lignes, trous, total }: { def: TabDef; lignes: TabRow[]; trous: Set<string>; total: number | null }) {
  const totalCol = def.totalKey;
  return (
    <div className="ev-cadre">
      <table className="ev-table">
        <caption className="sr-only">{def.label}</caption>
        <colgroup>{def.columns.map((col) => <col key={col.key} style={{ width: largeurColonne(col, false) }} />)}</colgroup>
        <thead>
          <tr>{def.columns.map((col) => <th key={col.key} scope="col" className={cn(col.type === "number" && "is-nombre")}>{col.label}</th>)}</tr>
        </thead>
        <tbody>
          {lignes.length === 0 && (
            <tr><td colSpan={def.columns.length} className="ev-vide">Aucune ligne saisie.</td></tr>
          )}
          {lignes.map((r, i) => (
            <tr key={i}>
              {def.columns.map((col) => {
                const trou = trous.has(`${i}:${col.key}`);
                return (
                  <td key={col.key} data-l={col.label} className={cn(col.type === "number" && "is-nombre", col.type === "date" && "is-date", trou && "is-question")}>
                    {trou ? <span className="ev-q" aria-label="À compléter">?</span> : lire(col, r[col.key])}
                    {col.piece && !vide(r[`${col.key}_fichier`]) && <Paperclip className="ev-trombone" aria-label="Pièce jointe" />}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {lignes.length > 0 && (
          <tfoot>
            <tr>
              {def.columns.map((col, j) => (
                <td key={col.key} className={cn(col.type === "number" && "is-nombre")}>
                  {j === 0 ? pluriel(lignes.length, "ligne") : col.key === totalCol && total !== null ? montant(total) : ""}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** La saisie du client : une ligne par opération, enregistrée puis transmise au cabinet. */
function Saisie({ c, def, onglet, onFait }: { c: CollecteFull; def: TabDef; onglet: string; onFait?: () => void }) {
  const saveLignes = useCollectes((s) => s.saveLignes);
  const transmettre = useCollectes((s) => s.transmettreSection);
  const depart = () =>
    c.lignes
      .filter((l) => l.onglet === onglet)
      .sort((a, b) => a.ordre - b.ordre)
      .map((l) => ({ id: l.id as string | undefined, data: { ...l.data } as TabRow }));
  const [rows, setRows] = useState(depart);
  const [modifie, setModifie] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [incomplet, setIncomplet] = useState(false);
  // Rechargement de la collecte (autre poste, enregistrement) : on repart du serveur tant que rien n'est en cours de saisie.
  useEffect(() => {
    if (!modifie) setRows(depart());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.lignes]);
  const derives = def.derive ? def.derive(rows.map((r) => r.data)) : rows.map((r) => r.data);
  const saisissables = def.columns.filter((col) => !col.computed);
  const nonVides = rows.filter((r) => def.columns.some((col) => !col.computed && !vide(r.data[col.key]) && r.data[col.key] !== col.defaut));
  const aCompleter = nonVides.filter((r) => !ligneComplete(def, r.data)).length;
  const changer = (i: number, k: string, v: string) => {
    setModifie(true);
    setRows((l) => l.map((r, j) => (j === i ? { ...r, data: { ...r.data, [k]: v } } : r)));
  };
  const ajouter = () => {
    setModifie(true);
    setRows((l) => [...l, { id: undefined, data: Object.fromEntries(def.columns.filter((col) => col.defaut).map((col) => [col.key, col.defaut])) }]);
  };
  async function enregistrer() {
    const garder = rows.filter((r) => nonVides.includes(r));
    const donnees = def.derive ? def.derive(garder.map((r) => r.data)) : garder.map((r) => r.data);
    await saveLignes(c.id, onglet, garder.map((r, ordre) => ({ id: r.id, data: donnees[ordre], ordre })));
    setModifie(false);
  }
  async function agir(transmis: boolean) {
    if (occupe) return;
    if (transmis && aCompleter > 0 && !incomplet) return setIncomplet(true);
    setOccupe(true);
    try {
      await enregistrer();
      if (transmis) {
        await transmettre(c.id, onglet, aCompleter > 0);
        toast.success(`« ${def.label} » transmis au cabinet`);
        onFait?.();
      } else toast.success(`« ${def.label} » enregistré`);
    } catch {
      // Le store affiche l'erreur ; la saisie reste à l'écran.
    } finally {
      setOccupe(false);
      setIncomplet(false);
    }
  }
  const section = c.sections.find((s) => s.onglet === onglet);
  return (
    <div className="ev-feuille">
      {section?.statut === "a_corriger" && section.motifRenvoi && <p className="ev-motif"><b>Le cabinet demande :</b> {section.motifRenvoi}</p>}
      {def.aide && <p className="ev-aide">{def.aide}</p>}
      <div className="ev-cadre">
        <table className="ev-table is-saisie">
          <caption className="sr-only">{def.label}, à remplir</caption>
          <colgroup>
            {def.columns.map((col) => <col key={col.key} style={{ width: largeurColonne(col, !col.computed) }} />)}
            <col className="ev-col-retirer" />
          </colgroup>
          <thead>
            <tr>
              {def.columns.map((col) => <th key={col.key} scope="col" className={cn(col.type === "number" && "is-nombre")}>{col.label}</th>)}
              <th scope="col"><span className="sr-only">Retirer</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={def.columns.length + 1} className="ev-vide">Aucune ligne pour l'instant : ajoutez la première.</td></tr>}
            {rows.map((r, i) => (
              <tr key={r.id ?? `n${i}`}>
                {def.columns.map((col) => {
                  const v = r.data[col.key];
                  const lib = `${col.label}, ligne ${i + 1}`;
                  if (col.computed) return <td key={col.key} data-l={col.label} className={cn(col.type === "number" && "is-nombre")}>{lire(col, derives[i]?.[col.key])}</td>;
                  const manque = nonVides.includes(r) && vide(v) && !(col.piece && !vide(r.data[`${col.key}_fichier`]));
                  return (
                    <td key={col.key} data-l={col.label} className={cn(col.type === "number" && "is-nombre", col.type === "date" && "is-date", manque && "is-question")}>
                      {col.type === "select" && col.options ? (
                        <ChoixTable aria-label={lib} value={String(v ?? "")} onChange={(x) => changer(i, col.key, x)} placeholder="Choisir" options={col.options.map((o) => ({ value: o, label: o }))} />
                      ) : (
                        <input
                          aria-label={lib}
                          type={col.type === "date" ? "date" : "text"}
                          inputMode={col.type === "number" ? "decimal" : undefined}
                          value={String(v ?? "")}
                          placeholder={manque ? "?" : undefined}
                          onChange={(e) => changer(i, col.key, e.target.value)}
                        />
                      )}
                    </td>
                  );
                })}
                <td>
                  <button type="button" className="ev-retirer" aria-label={`Retirer la ligne ${i + 1}`} onClick={() => (setModifie(true), setRows((l) => l.filter((_, j) => j !== i)))}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {saisissables.length > 0 && (
        <div className="ev-verdict">
          <button type="button" className="tt-b is-petit" onClick={ajouter}><Plus aria-hidden="true" />Ajouter une ligne</button>
          <button type="button" className="tt-b is-petit" disabled={!modifie || occupe} onClick={() => void agir(false)}>Enregistrer</button>
          <span className="ev-verdict__reste" />
          <button type="button" className="tt-b is-plein" disabled={nonVides.length === 0 || occupe} onClick={() => void agir(true)}>
            <Send aria-hidden="true" />Transmettre au cabinet
          </button>
        </div>
      )}
      {incomplet && (
        <div className="ct-confirme" role="alertdialog" aria-label="Transmettre un tableau incomplet ?">
          <b>{pluriel(aCompleter, "ligne a", "lignes ont")} encore des cases vides.</b>
          <p>Vous pouvez transmettre quand même : le cabinet verra ce qui manque.</p>
          <div className="ct-confirme__boutons">
            <button type="button" className="tt-b is-petit" autoFocus onClick={() => setIncomplet(false)}>Compléter d'abord</button>
            <button type="button" className="tt-b is-petit is-plein" onClick={() => void agir(true)}>Transmettre quand même</button>
          </div>
        </div>
      )}
    </div>
  );
}
