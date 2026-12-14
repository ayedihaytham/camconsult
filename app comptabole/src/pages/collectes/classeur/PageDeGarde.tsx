import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCheck, Mail, Plus, Upload, X } from "lucide-react";
import { TexteModifiable } from "@/components/layout/tapis/Cartes";
import { checklistRows, type ChecklistRow } from "@/lib/collecte/checklist";
import { LIBELLE_ETAT_TABLEAU, dateCourte, etatTableau, pluriel } from "@/lib/collecte/enveloppes";
import { computeManques } from "@/lib/collecte/manques";
import { COLLECTE_TABS, TAB_BY_KEY, cellNumber, familleTableau, ordonnerTableaux } from "@/lib/collecte/tabs";
import { useCollectes } from "@/store/collectes";
import type { CollecteFull } from "@/types";
import { Documents, Historique, PiecesDemandees, TON_ETAT } from "../enveloppes/EnveloppeOuverte";
import { PieceADeposer } from "../enveloppes/PiecesClient";

const nf = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const DEVISE: Record<string, string> = { TND: "DT" };

/** Un tableau que le cabinet peut demander au client (la souche et l'état SWIFT se tiennent dans leur module). */
const demandable = (o: string) => {
  const d = TAB_BY_KEY[o];
  return Boolean(d) && !d.module && !d.cabinetSeul && o !== "souche_cheques";
};

/**
 * La page de garde du classeur. Pour le cabinet : le tableau de suivi (ce qui part au client, l'état de chaque tableau, la pièce reçue,
 * la date de suivi, le total et le commentaire, comme la checklist d'app comptabole), ce que reçoit le client, les pièces, les documents,
 * les notes et l'historique, puis la barre d'envoi. Pour le client (ou l'aperçu client) : le mot du cabinet, ses pièces, ses documents.
 */
export function PageDeGarde({ c, client, apercu, cabinet, gere, onAller, onImporter }: {
  c: CollecteFull;
  client: boolean;
  apercu: boolean;
  cabinet: boolean;
  gere: boolean;
  onAller: (o: string) => void;
  onImporter: () => void;
}) {
  if (client) {
    const pieces = (c.demandesPieces ?? []).filter((p) => p.statut === "en_attente");
    return (
      <div className="cl-garde">
        <h2 className="cl-garde__titre">Page de garde</h2>
        {c.consigne && <p className="ev-mot"><b>Le mot du cabinet</b>{c.consigne}</p>}
        {pieces.length > 0 && (
          <section aria-labelledby="cl-pieces">
            <h3 id="cl-pieces">Pièces à déposer</h3>
            {apercu ? (
              <ul className="cl-notes">{pieces.map((p) => <li key={p.id}>{p.texte}</li>)}</ul>
            ) : (
              <ul className="ev-taches">{pieces.map((p, k) => <PieceADeposer key={p.id} c={c} p={p} k={k} />)}</ul>
            )}
          </section>
        )}
        <Documents c={c} />
      </div>
    );
  }
  return <GardeCabinet c={c} cabinet={cabinet} gere={gere} onAller={onAller} onImporter={onImporter} />;
}

function GardeCabinet({ c, cabinet, gere, onAller, onImporter }: { c: CollecteFull; cabinet: boolean; gere: boolean; onAller: (o: string) => void; onImporter: () => void }) {
  const update = useCollectes((s) => s.update);
  const demander = useCollectes((s) => s.sendRecapSection);
  const addNote = useCollectes((s) => s.addNote);
  const marquerRecu = useCollectes((s) => s.marquerRecu);
  const archivee = c.statut === "archive";
  const modifiable = cabinet && !archivee;
  const manques = useMemo(() => computeManques(c), [c]);
  const lignes = useMemo(() => checklistRows(c), [c]);
  const aDemander = ordonnerTableaux(c.onglets).filter((o) => demandable(o) && etatTableau(c, o) === "pas_demande");
  const [coches, setCoches] = useState<string[]>(aDemander);
  const [occupe, setOccupe] = useState(false);
  const [note, setNote] = useState("");
  const [ajout, setAjout] = useState(false);
  useEffect(() => setCoches((l) => l.filter((o) => aDemander.includes(o))), [c.sections]); // eslint-disable-line react-hooks/exhaustive-deps
  const notes = c.notes.filter((n) => n.kind === "note" && !n.onglet);
  const absents = COLLECTE_TABS.filter((t) => !c.onglets.includes(t.key));
  const enAttente = lignes.filter((r) => !r.recu).map((r) => r.onglet);
  const devise = DEVISE[c.devise] ?? c.devise;
  const vides = coches.filter((o) => !c.lignes.some((l) => l.onglet === o)).length;

  async function envoyer() {
    if (occupe || coches.length === 0) return;
    setOccupe(true);
    try {
      for (const o of coches) await demander(c.id, o, Math.max(1, manques.filter((m) => m.onglet === o).length));
      toast.success(`${pluriel(coches.length, "tableau envoyé", "tableaux envoyés")} au client`);
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setOccupe(false);
    }
  }
  async function toutRecu() {
    try {
      await marquerRecu(c.id, enAttente, true);
      toast.success(`${pluriel(enAttente.length, "pièce marquée reçue", "pièces marquées reçues")}`);
    } catch {
      // Le store affiche l'erreur.
    }
  }

  return (
    <div className="cl-garde is-cabinet">
      <section className="cl-suivi" aria-labelledby="cl-suivi">
        <header className="cl-suivi__tete">
          <div>
            <h2 id="cl-suivi" className="cl-garde__titre">Tableau de suivi</h2>
            <p className="ev-aide">Cochez ce qui part chez le client ; « Préparer » ouvre le tableau pour le remplir d'abord.</p>
          </div>
          {modifiable && (
            <span className="cl-outils">
              <button type="button" className="tt-b is-petit" onClick={onImporter}><Upload aria-hidden="true" />Importer le grand-livre</button>
              {enAttente.length > 0 && <button type="button" className="tt-b is-petit" onClick={() => void toutRecu()}><CheckCheck aria-hidden="true" />Tout marquer reçu</button>}
              {gere && absents.length > 0 && (
                <button type="button" className="tt-b is-petit" aria-expanded={ajout} onClick={() => setAjout((v) => !v)}><Plus aria-hidden="true" />Ajouter un tableau</button>
              )}
            </span>
          )}
        </header>
        {ajout && gere && modifiable && (
          <span className="ev-choix" role="group" aria-label="Tableaux à ajouter">
            {absents.map((t) => (
              <button key={t.key} type="button" onClick={() => void update(c.id, { onglets: ordonnerTableaux([...c.onglets, t.key]) }).then(() => (toast.success(`« ${t.label} » ajouté`), setAjout(false)), () => undefined)}>
                {t.label}
              </button>
            ))}
          </span>
        )}
        <div className="cl-cadre cl-suivi__cadre">
          <table className="cl-table cl-suivi__table">
            <caption className="sr-only">Les tableaux de la collecte</caption>
            <thead>
              <tr>
                <th scope="col" className="cl-act"><span className="sr-only">À envoyer</span></th>
                <th scope="col">Tableau</th>
                <th scope="col">État</th>
                <th scope="col" className="is-nombre">Lignes</th>
                <th scope="col" className="is-nombre">Total {devise}</th>
                <th scope="col">Reçu</th>
                <th scope="col">Suivi le</th>
                <th scope="col">Commentaire</th>
                <th scope="col" className="cl-act"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {lignes.length === 0 && <tr><td colSpan={9} className="cl-vide">Aucun tableau : ajoutez-en un.</td></tr>}
              {lignes.map((r) => (
                <LigneSuivi
                  key={r.onglet}
                  c={c}
                  r={r}
                  modifiable={modifiable}
                  envoyable={gere && modifiable && aDemander.includes(r.onglet)}
                  coche={coches.includes(r.onglet)}
                  onCocher={(v) => setCoches((l) => (v ? [...l, r.onglet] : l.filter((x) => x !== r.onglet)))}
                  retirable={gere && modifiable && etatTableau(c, r.onglet) === "pas_demande" && r.nbLignes === 0}
                  onAller={onAller}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <aside className="cl-garde__cote">
        <section className="ev-bloc" aria-labelledby="cl-recoit">
          <h3 id="cl-recoit">Ce que reçoit le client</h3>
          <p className="ev-consigne">
            <b>Consigne :</b>{" "}
            <TexteModifiable
              valeur={c.consigne ?? ""}
              libelle="Consigne au client"
              vide="Aucune ; cliquez pour en écrire une"
              modifiable={gere && !archivee}
              onEnregistrer={(v) => update(c.id, { consigne: v.trim() }).then(() => toast.success(v.trim() ? "Consigne enregistrée : le client la voit" : "Consigne retirée"))}
            />
          </p>
          <div className="cl-reglages">
            <label className="ev-champ">
              À rendre avant le
              <input
                type="date"
                value={c.echeance ?? ""}
                disabled={!gere || archivee}
                onChange={(e) => void update(c.id, { echeance: e.target.value || null }).then(() => toast.success(e.target.value ? "Échéance enregistrée" : "Échéance retirée"), () => undefined)}
              />
            </label>
            {c.echeance && (
              <label className="ev-champ">
                Relance automatique tous les (jours)
                <input
                  type="number"
                  min={1}
                  max={30}
                  defaultValue={c.relanceCadenceJours}
                  key={c.relanceCadenceJours}
                  disabled={!gere || archivee}
                  onBlur={(e) => {
                    const n = Math.min(30, Math.max(1, Number(e.target.value) || 3));
                    if (n !== c.relanceCadenceJours) void update(c.id, { relanceCadenceJours: n }).then(() => toast.success(`Relance tous les ${pluriel(n, "jour")} après l'échéance`), () => undefined);
                  }}
                />
              </label>
            )}
            <label className="ev-case">
              <input type="checkbox" checked={Boolean(c.envoiParLignes)} disabled={!gere || archivee} onChange={(e) => void update(c.id, { envoiParLignes: e.target.checked }).then(() => toast.success(e.target.checked ? "Le client enverra chaque ligne complète" : "Envoi par lignes désactivé"), () => undefined)} />
              Envoi par lignes : le client envoie chaque ligne complète sans attendre la fin du tableau
            </label>
          </div>
        </section>
        <PiecesDemandees c={c} cabinet={cabinet} gere={gere} />
        <Documents c={c} modifiable={cabinet} />
        {cabinet && (
          <section className="ev-bloc" aria-labelledby="cl-notes">
            <h3 id="cl-notes">Notes du cabinet</h3>
            {notes.length === 0 && <p className="ev-aide">Aucune note.</p>}
            <ul className="cl-notes">
              {notes.map((n) => <li key={n.id}><b>{n.auteurNom ?? (n.auteur === "client" ? "Client" : "Cabinet")}, {dateCourte(n.creeLe)} :</b> {n.texte}</li>)}
            </ul>
            {!archivee && (
              <form className="ev-demande" onSubmit={(e) => (e.preventDefault(), note.trim() && void addNote(c.id, "", note.trim()).then(() => setNote(""), () => undefined))}>
                <label className="sr-only" htmlFor="cl-note">Nouvelle note</label>
                <input id="cl-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Une note sur la collecte" />
                <button type="submit" className="tt-b is-petit" disabled={!note.trim()}>Ajouter</button>
              </form>
            )}
          </section>
        )}
        {cabinet && <Historique id={c.id} />}
      </aside>

      {gere && !archivee && aDemander.length > 0 && (
        <div className="cl-envoi" role="region" aria-label="Envoi au client">
          <p>
            <b>{coches.length ? pluriel(coches.length, "tableau coché", "tableaux cochés") : "Aucun tableau coché"}</b>
            {coches.length > 0 && (vides === coches.length ? " · vides : le client les remplira entièrement" : vides ? ` · dont ${vides} vide${vides > 1 ? "s" : ""}` : " · préparés : le client complète les « ? »")}
          </p>
          <button type="button" className="tt-b is-plein" disabled={!coches.length || occupe} onClick={() => void envoyer()}>
            <Mail aria-hidden="true" />
            {occupe ? "Envoi…" : `Envoyer ${pluriel(coches.length, "tableau")} au client`}
          </button>
        </div>
      )}
    </div>
  );
}

/** Une ligne du tableau de suivi : envoi, état, avancement, pièce reçue, date de suivi, total et commentaire, enregistrés aussitôt. */
function LigneSuivi({ c, r, modifiable, envoyable, coche, onCocher, retirable, onAller }: {
  c: CollecteFull;
  r: ChecklistRow;
  modifiable: boolean;
  envoyable: boolean;
  coche: boolean;
  onCocher: (v: boolean) => void;
  retirable: boolean;
  onAller: (o: string) => void;
}) {
  const update = useCollectes((s) => s.update);
  const saveSuivi = useCollectes((s) => s.saveSuivi);
  const saveComment = useCollectes((s) => s.saveComment);
  const [commentaire, setCommentaire] = useState(r.commentaire);
  useEffect(() => setCommentaire(r.commentaire), [r.commentaire]);
  const etat = etatTableau(c, r.onglet);
  const def = TAB_BY_KEY[r.onglet];
  const aPreparer = etat === "pas_demande" && envoyable;
  const saisieManuelle = modifiable && r.recu && !r.recuAuto;
  const action = aPreparer ? "Préparer" : etat === "transmis" ? "Examiner" : "Voir";
  const sous = def?.module ? "Tenu dans son module" : r.onglet === "souche_cheques" ? "Saisie par le cabinet ou transmise par le client" : familleTableau(r.onglet);

  return (
    <tr className={coche ? "is-coche" : undefined}>
      <td className="cl-act">
        {envoyable && <input type="checkbox" className="cl-coche" checked={coche} onChange={(e) => onCocher(e.target.checked)} aria-label={`Envoyer « ${r.tabLabel} » au client`} />}
      </td>
      <td className="cl-libelle" data-l="Tableau">
        <b>{r.tabLabel}</b>
        <small>{sous}</small>
      </td>
      <td data-l="État"><span className={`ev-ton is-${aPreparer ? "bleu" : TON_ETAT[etat]}`}>{aPreparer ? "À préparer" : LIBELLE_ETAT_TABLEAU[etat]}</span></td>
      <td className="is-nombre" data-l="Lignes">{r.nbLignes}</td>
      <td className="is-nombre" data-l="Total">
        {saisieManuelle ? (
          <input
            className="cl-suivi__champ is-nombre"
            inputMode="decimal"
            aria-label={`Total de « ${r.tabLabel} »`}
            defaultValue={r.total === null ? "" : String(r.total)}
            key={String(r.total)}
            placeholder="—"
            onBlur={(e) => {
              const brut = e.target.value.trim();
              const n = brut === "" ? null : cellNumber(brut);
              if (n !== r.total) void saveSuivi(c.id, r.onglet, { totalSaisi: n }).catch(() => undefined);
            }}
          />
        ) : r.total !== null ? nf.format(r.total) : "—"}
      </td>
      <td data-l="Reçu">
        <input
          type="checkbox"
          className="cl-coche"
          checked={r.recu}
          disabled={!modifiable || r.recuAuto}
          title={r.recuAuto ? "Reçu d'office : le tableau a des lignes" : undefined}
          aria-label={`Pièce « ${r.pieceLabel} » reçue`}
          onChange={(e) => void saveSuivi(c.id, r.onglet, { recuManuel: e.target.checked }).catch(() => undefined)}
        />
      </td>
      <td data-l="Suivi le">
        {saisieManuelle ? (
          <input
            type="date"
            className="cl-suivi__champ"
            aria-label={`Date de suivi de « ${r.tabLabel} »`}
            value={r.dateSuivi ?? ""}
            onChange={(e) => void saveSuivi(c.id, r.onglet, { dateSuivi: e.target.value || null }).catch(() => undefined)}
          />
        ) : (
          r.dateReception ?? "—"
        )}
      </td>
      <td data-l="Commentaire">
        {modifiable ? (
          <input
            className="cl-suivi__champ is-large"
            aria-label={`Commentaire sur « ${r.tabLabel} »`}
            value={commentaire}
            placeholder="Ajouter…"
            onChange={(e) => setCommentaire(e.target.value)}
            onBlur={() => commentaire.trim() !== r.commentaire && void saveComment(c.id, r.onglet, commentaire.trim()).catch(() => undefined)}
          />
        ) : (
          r.commentaire || "—"
        )}
      </td>
      <td className="cl-act">
        <span className="cl-suivi__actions">
          <button type="button" className="tt-lien" onClick={() => onAller(r.onglet)} aria-label={`${action} « ${r.tabLabel} »`}>{action} →</button>
          {retirable && (
            <button
              type="button"
              className="cl-mini"
              aria-label={`Retirer « ${r.tabLabel} » de la collecte`}
              onClick={() => void update(c.id, { onglets: c.onglets.filter((x) => x !== r.onglet) }).then(() => toast.success("Tableau retiré"), () => undefined)}
            >
              <X aria-hidden="true" />
            </button>
          )}
        </span>
      </td>
    </tr>
  );
}
