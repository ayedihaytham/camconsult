import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { CheckCheck, ChevronDown, ChevronRight, Mail, Plus, Upload, X } from "lucide-react";
import { TexteModifiable } from "@/components/layout/tapis/Cartes";
import { PagesRegistre } from "@/components/layout/tapis/RegistreSocietes";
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

/** Un tableau que le cabinet peut demander au client (l'état SWIFT se tient dans son module ; la souche se demande comme les autres). */
const demandable = (o: string) => {
  const d = TAB_BY_KEY[o];
  return Boolean(d) && !d.module && !d.cabinetSeul;
};

/** Hauteur d'un rang de « Les tableaux » en écran fixe (égale à classeur.css) ; la barre de pages est hors de la zone mesurée. */
const RANG_GARDE = 48;
const PIED_GARDE = 0;

/**
 * Écran fixe (ordinateur, 2026-12-21 : la collecte sans défilement) : nombre de tableaux qui tiennent dans la zone de la liste.
 * 0 quand la liste n'est pas paginée (`--pagine` absent : tablette, mobile, fenêtre basse, « Plus d'options » ouvert).
 */
function useRangsGarde() {
  const ref = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mesurer = () => setN(getComputedStyle(el).getPropertyValue("--pagine").trim() === "1" ? Math.max(1, Math.floor((el.clientHeight - PIED_GARDE) / RANG_GARDE)) : 0);
    mesurer();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(mesurer);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, parPage: n };
}

/**
 * La page de garde du classeur. Pour le cabinet, une page simple : une phrase qui dit où en est la collecte, la liste des tableaux
 * (case d'envoi, état en un mot, une action) avec le bouton d'envoi, les pièces demandées, le délai ; le reste (message au client,
 * envoi par lignes, suivi papier de la checklist, grand-livre, documents, notes, historique) est rangé sous « Plus d'options ». Pour le client (ou l'aperçu client) : le mot du cabinet, ses pièces, ses documents.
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
  const [plus, setPlus] = useState(false);
  const { ref: refListe, parPage } = useRangsGarde();
  const [page, setPage] = useState(0);
  useEffect(() => setCoches((l) => l.filter((o) => aDemander.includes(o))), [c.sections]); // eslint-disable-line react-hooks/exhaustive-deps
  const notes = c.notes.filter((n) => n.kind === "note" && !n.onglet);
  const absents = COLLECTE_TABS.filter((t) => !c.onglets.includes(t.key));
  const enAttente = lignes.filter((r) => !r.recu).map((r) => r.onglet);
  const devise = DEVISE[c.devise] ?? c.devise;
  const envoi = gere && !archivee && aDemander.length > 0;

  // La phrase du haut : où en est la collecte, en un coup d'œil.
  const compte = (etats: string[]) => lignes.filter((r) => etats.includes(etatTableau(c, r.onglet))).length;
  const resume = [
    [aDemander.length, pluriel(aDemander.length, "tableau à envoyer", "tableaux à envoyer")],
    [compte(["chez_client", "a_corriger"]), `${compte(["chez_client", "a_corriger"])} chez le client`],
    [compte(["repondu", "transmis"]), `${compte(["repondu", "transmis"])} à examiner`],
    [compte(["valide"]), pluriel(compte(["valide"]), "validé", "validés")],
  ].filter(([n]) => Number(n) > 0).map(([, t]) => String(t));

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

  const pageVue = parPage ? Math.min(page, Math.max(0, Math.ceil(lignes.length / parPage) - 1)) : 0;
  const cadences = [...new Set([1, 2, 3, 5, 7, 10, 15, 30, c.relanceCadenceJours])].sort((a, b) => a - b);

  return (
    <div className="cl-garde gd">
      <div className="gd-principal">
        <p className="gd-resume">
          {resume.length === 0 ? "Aucun tableau pour l'instant." : (
            <>
              <b>{resume[0]}</b>
              {resume.length > 1 && `, ${resume.slice(1).join(", ")}`}.
            </>
          )}
        </p>

        <section className="gd-bloc" aria-labelledby="gd-tableaux">
          <header>
            <h2 id="gd-tableaux">Les tableaux</h2>
            {envoi && <p>Cochez ceux à envoyer, puis « Envoyer ».</p>}
          </header>
          <div className="gd-zone" ref={refListe}>
            <ul className="gd-liste">
              {lignes.length === 0 && <li className="gd-vide">Aucun tableau : ajoutez-en un.</li>}
              {(parPage ? lignes.slice(pageVue * parPage, (pageVue + 1) * parPage) : lignes).map((r) => (
                <Rang
                  key={r.onglet}
                  c={c}
                  r={r}
                  envoyable={gere && modifiable && aDemander.includes(r.onglet)}
                  coche={coches.includes(r.onglet)}
                  onCocher={(v) => setCoches((l) => (v ? [...l, r.onglet] : l.filter((x) => x !== r.onglet)))}
                  retirable={gere && modifiable && etatTableau(c, r.onglet) === "pas_demande" && r.nbLignes === 0}
                  placeRetrait={gere && modifiable}
                  onAller={onAller}
                />
              ))}
            </ul>
          </div>
          {parPage > 0 && <PagesRegistre page={pageVue} total={lignes.length} parPage={parPage} unite="tableaux" onPage={setPage} />}
          {(envoi || (gere && modifiable && absents.length > 0)) && (
            <div className="gd-envoi" role="region" aria-label="Envoi au client">
              {envoi && (
                <button type="button" className="tt-b is-plein" disabled={!coches.length || occupe} onClick={() => void envoyer()}>
                  <Mail aria-hidden="true" />
                  {occupe ? "Envoi…" : coches.length ? `Envoyer ${pluriel(coches.length, "tableau")} au client` : "Cochez un tableau à envoyer"}
                </button>
              )}
              {gere && modifiable && absents.length > 0 && (
                <button type="button" className="tt-b" aria-expanded={ajout} onClick={() => setAjout((v) => !v)}><Plus aria-hidden="true" />Ajouter un tableau</button>
              )}
            </div>
          )}
          {ajout && gere && modifiable && (
            <div className="gd-ajouts" role="group" aria-labelledby="gd-ajouts-titre">
              <header>
                <b id="gd-ajouts-titre">Choisissez le tableau à ajouter</b>
                <button type="button" className="tt-lien" onClick={() => setAjout(false)}>Fermer</button>
              </header>
              <ul>
                {absents.map((t) => (
                  <li key={t.key}>
                    <button
                      type="button"
                      className="gd-ajout"
                      aria-label={`Ajouter « ${t.label} »`}
                      onClick={() => void update(c.id, { onglets: ordonnerTableaux([...c.onglets, t.key]) }).then(() => (toast.success(`« ${t.label} » ajouté`), setAjout(false)), () => undefined)}
                    >
                      <span>
                        <b>{t.label}</b>
                        <small>{familleTableau(t.key)}</small>
                      </span>
                      <span className="gd-ajout__geste" aria-hidden="true"><Plus />Ajouter</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="gd-plus" aria-labelledby="gd-plus">
          <button type="button" id="gd-plus" className="gd-plus__bouton" aria-expanded={plus} onClick={() => setPlus((v) => !v)}>
            <span>
              <b>Plus d'options</b>
              <small>Message au client, suivi papier, grand-livre, documents, notes, historique</small>
            </span>
            <ChevronDown aria-hidden="true" />
          </button>
          {plus && (
            <div className="gd-plus__corps">
              <section className="gd-sous" aria-labelledby="gd-message">
                <h3 id="gd-message">Message au client</h3>
                <p className="ev-consigne">
                  <TexteModifiable
                    valeur={c.consigne ?? ""}
                    libelle="Consigne au client"
                    vide="Aucun ; cliquez pour en écrire un"
                    modifiable={gere && !archivee}
                    onEnregistrer={(v) => update(c.id, { consigne: v.trim() }).then(() => toast.success(v.trim() ? "Consigne enregistrée : le client la voit" : "Consigne retirée"))}
                  />
                </p>
                <label className="ev-case">
                  <input type="checkbox" checked={Boolean(c.envoiParLignes)} disabled={!gere || archivee} onChange={(e) => void update(c.id, { envoiParLignes: e.target.checked }).then(() => toast.success(e.target.checked ? "Le client enverra chaque ligne complète" : "Envoi par lignes désactivé"), () => undefined)} />
                  Envoi ligne par ligne : le client envoie chaque ligne complète sans attendre la fin du tableau
                </label>
              </section>

              <section className="gd-sous" aria-labelledby="gd-papier">
                <h3 id="gd-papier">Suivi papier</h3>
                {modifiable && (
                  <span className="cl-outils">
                    <button type="button" className="tt-b is-petit" onClick={onImporter}><Upload aria-hidden="true" />Importer le grand-livre</button>
                    {enAttente.length > 0 && <button type="button" className="tt-b is-petit" onClick={() => void toutRecu()}><CheckCheck aria-hidden="true" />Tout marquer reçu</button>}
                  </span>
                )}
                <div className="cl-cadre cl-suivi__cadre">
                  <table className="cl-table cl-suivi__table gd-papier">
                    <caption className="sr-only">Le suivi papier des tableaux</caption>
                    <thead>
                      <tr>
                        <th scope="col">Tableau</th>
                        <th scope="col" className="is-nombre">Lignes</th>
                        <th scope="col" className="is-nombre">Total {devise}</th>
                        <th scope="col">Reçu</th>
                        <th scope="col">Suivi le</th>
                        <th scope="col">Commentaire</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lignes.length === 0 && <tr><td colSpan={6} className="cl-vide">Aucun tableau.</td></tr>}
                      {lignes.map((r) => <LigneSuivi key={r.onglet} c={c} r={r} modifiable={modifiable} />)}
                    </tbody>
                  </table>
                </div>
              </section>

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
            </div>
          )}
        </section>
      </div>
      {/* Colonne de gauche : les pièces demandées et le délai, en cartes (2026-12-21). */}
      <aside className="gd-cote" aria-label="Pièces demandées et délai">
        <div className="gd-bloc gd-pieces">
          <PiecesDemandees c={c} cabinet={cabinet} gere={gere} />
        </div>

        <section className="gd-bloc" aria-labelledby="gd-delai">
          <header><h2 id="gd-delai">Délai</h2></header>
          <div className="gd-delai">
            <label className="ev-champ">
              À rendre avant le
              <input
                type="date"
                value={c.echeance ?? ""}
                disabled={!gere || archivee}
                onChange={(e) => void update(c.id, { echeance: e.target.value || null }).then(() => toast.success(e.target.value ? "Échéance enregistrée" : "Échéance retirée"), () => undefined)}
              />
            </label>
            <label className="ev-champ">
              Relancer le client
              <select
                value={c.relanceCadenceJours}
                disabled={!gere || archivee || !c.echeance}
                title={c.echeance ? undefined : "Fixez d'abord la date à rendre"}
                onChange={(e) => {
                  const n = Math.min(30, Math.max(1, Number(e.target.value) || 3));
                  if (n !== c.relanceCadenceJours) void update(c.id, { relanceCadenceJours: n }).then(() => toast.success(`Relance tous les ${pluriel(n, "jour")} après l'échéance`), () => undefined);
                }}
              >
                {cadences.map((n) => <option key={n} value={n}>{n === 1 ? "Tous les jours" : `Tous les ${n} jours`}</option>)}
              </select>
            </label>
          </div>
        </section>

      </aside>
    </div>
  );
}

/** Une ligne de la liste : la case d'envoi, le nom, l'état en un mot et une seule action. */
function Rang({ c, r, envoyable, coche, onCocher, retirable, placeRetrait, onAller }: {
  c: CollecteFull;
  r: ChecklistRow;
  envoyable: boolean;
  coche: boolean;
  onCocher: (v: boolean) => void;
  retirable: boolean;
  /** Réserve la place du « × » sur les lignes qui n'en ont pas, pour que les actions restent alignées. */
  placeRetrait?: boolean;
  onAller: (o: string) => void;
}) {
  const update = useCollectes((s) => s.update);
  const etat = etatTableau(c, r.onglet);
  const aPreparer = etat === "pas_demande" && envoyable;
  const action = aPreparer ? "Préparer" : etat === "transmis" ? "Examiner" : "Voir";
  return (
    <li className={coche ? "is-coche" : undefined}>
      <span className="gd-case">
        {envoyable && <input type="checkbox" className="cl-coche" checked={coche} onChange={(e) => onCocher(e.target.checked)} aria-label={`Envoyer « ${r.tabLabel} » au client`} />}
      </span>
      <b className="gd-nom">{r.tabLabel}</b>
      <span className="gd-etat">
        <span className={`ev-ton is-${aPreparer ? "gris" : TON_ETAT[etat]}`}>{aPreparer ? "Pas encore envoyé" : LIBELLE_ETAT_TABLEAU[etat]}</span>
      </span>
      <span className="gd-action">
        <button
          type="button"
          className={action === "Examiner" ? "tt-b is-petit gd-examiner" : "tt-lien"}
          onClick={() => onAller(r.onglet)}
          aria-label={`${action} « ${r.tabLabel} »`}
        >
          {action}{action !== "Examiner" && <ChevronRight aria-hidden="true" />}
        </button>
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
        {!retirable && placeRetrait && <span className="cl-mini is-place" aria-hidden="true" />}
      </span>
    </li>
  );
}

/** Une ligne du suivi papier : avancement, total, pièce reçue, date de suivi et commentaire, enregistrés aussitôt. */
function LigneSuivi({ c, r, modifiable }: { c: CollecteFull; r: ChecklistRow; modifiable: boolean }) {
  const saveSuivi = useCollectes((s) => s.saveSuivi);
  const saveComment = useCollectes((s) => s.saveComment);
  const [commentaire, setCommentaire] = useState(r.commentaire);
  useEffect(() => setCommentaire(r.commentaire), [r.commentaire]);
  const def = TAB_BY_KEY[r.onglet];
  const saisieManuelle = modifiable && r.recu && !r.recuAuto;
  const sous = def?.module ? "Tenu dans son module" : r.onglet === "souche_cheques" ? "Saisie par le cabinet ou transmise par le client" : familleTableau(r.onglet);

  return (
    <tr>
      <td className="cl-libelle" data-l="Tableau">
        <b>{r.tabLabel}</b>
        <small>{sous}</small>
      </td>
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
    </tr>
  );
}
