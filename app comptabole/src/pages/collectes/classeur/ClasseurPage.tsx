import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Archive, ArchiveRestore, ArrowLeft, Bell, Check, Download, FileText, Mail, Printer, Send, Trash2, Undo2, Upload, X } from "lucide-react";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { ConfirmationCarte, GrandeCarte, MenuCarte, TexteModifiable, type ActionCarte } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { LIBELLE_ETAT_TABLEAU, dateCourte, etatTableau, pluriel, type EtatTableau } from "@/lib/collecte/enveloppes";
import { downloadCollecteSectionPdf, exportCollecteSectionXlsx, printCollecteSection } from "@/lib/collecte/exportXlsx";
import { computeManques } from "@/lib/collecte/manques";
import { sectionOuverte, sectionStatut, tableauxVisiblesClient } from "@/lib/collecte/sections";
import { COLLECTE_TABS, TAB_BY_KEY, ordonnerTableaux } from "@/lib/collecte/tabs";
import { formatRelative } from "@/lib/utils";
import { useCollectes } from "@/store/collectes";
import { useEmployes, useSocietes } from "@/store/data";
import type { CollecteFull } from "@/types";
import { Documents, Historique, PiecesDemandees, TON_ETAT, resume } from "../enveloppes/EnveloppeOuverte";
import { PieceADeposer } from "../enveloppes/PiecesClient";
import "../enveloppes/enveloppes.css";
import { GrilleClasseur, type GrilleRef } from "./GrilleClasseur";
import { ImportGrandLivre } from "./ImportGrandLivre";
import "./classeur.css";

const GARDE = "garde";
const TEINTE: Record<string, string> = { gris: "var(--tt-trait)", ambre: "var(--cs-kraft)", bleu: "var(--tt-vif)", rouge: "var(--tt-rouge)", vert: "hsl(var(--success))" };
const MOTIFS = ["Il manque des lignes : complétez le tableau.", "Des montants ne correspondent pas aux pièces.", "Joignez les pièces justificatives."];
/** Le même tableau vu du client : ce qu'il a à faire, pas le circuit du cabinet. */
const ETAT_CLIENT: Record<string, { lib: string; ton: string }> = {
  brouillon: { lib: "À remplir", ton: "ambre" },
  a_corriger: { lib: "À corriger", ton: "rouge" },
  transmis: { lib: "Chez le cabinet", ton: "bleu" },
  valide: { lib: "Validé", ton: "vert" },
  archive: { lib: "Archivé", ton: "gris" },
};

/**
 * L'éditeur d'une collecte : « le classeur » (docs/collectes-classeur.md). Des intercalaires sur le bord, une page de garde (ce qui part
 * au client, consigne, pièces, documents, historique), puis une page par tableau : sa grille en grand et son verdict en pied.
 * Le client y voit seulement ses tableaux et les remplit.
 */
export function ClasseurPage() {
  const { id = "" } = useParams();
  const c = useCollectes((s) => (s.current?.id === id ? s.current : null));
  const chargement = useCollectes((s) => s.loadingOne);
  const fetchOne = useCollectes((s) => s.fetchOne);
  useEffect(() => {
    void fetchOne(id);
  }, [id, fetchOne]);
  return (
    <div className="tt cl">
      <div className="tt__large">
        <CoinTable />
        {c ? <Classeur c={c} /> : <p className="cl-attente" role="status">{chargement ? "Ouverture du classeur…" : "Cette collecte n'existe pas ou n'est plus accessible."}</p>}
      </div>
    </div>
  );
}

function Classeur({ c }: { c: CollecteFull }) {
  const { isAdmin, isCollaborateur, canManageCollaborateurs, poste } = usePermissions();
  const client = poste === "societe_employe";
  const cabinet = !client && (isAdmin || isCollaborateur);
  const gere = !client && (isAdmin || canManageCollaborateurs);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  const societes = useSocietes();
  const employes = useEmployes();
  const relanceNow = useCollectes((s) => s.relanceNow);
  const setStatut = useCollectes((s) => s.setStatut);
  const remove = useCollectes((s) => s.remove);
  const societe = societes.find((s) => s.id === c.societeId);
  const archivee = c.statut === "archive";
  const dansDossier = pathname.startsWith("/dossiers/");
  const retour = dansDossier ? `/dossiers/${c.societeId}/collectes` : `/collectes?collecte=${c.id}`;
  const onglets = useMemo(() => ordonnerTableaux(client ? tableauxVisiblesClient(c) : c.onglets), [c, client]);
  const manques = useMemo(() => computeManques(c), [c]);
  const grille = useRef<GrilleRef>(null);
  const [modifie, setModifie] = useState(false);
  const [importer, setImporter] = useState(false);
  const [confirmer, setConfirmer] = useState<"archiver" | "supprimer" | null>(null);
  const [occupe, setOccupe] = useState(false);

  /** Page ouverte : ?tab=…, sinon le premier tableau à traiter (à examiner pour le cabinet, à corriger puis à remplir pour le client). */
  const defaut = () => {
    if (client) return onglets.find((o) => sectionStatut(c, o) === "a_corriger") ?? onglets.find((o) => sectionStatut(c, o) === "brouillon") ?? GARDE;
    return onglets.find((o) => etatTableau(c, o) === "transmis") ?? GARDE;
  };
  const demande = params.get("tab");
  const page = demande && (demande === GARDE || onglets.includes(demande)) ? demande : defaut();
  const modifiable = useCallback(
    (o: string) => {
      const st = sectionStatut(c, o);
      if (archivee || st === "archive" || o === "souche_cheques" || TAB_BY_KEY[o]?.module) return false;
      return client ? sectionOuverte(st) && !TAB_BY_KEY[o]?.cabinetSeul : cabinet;
    },
    [c, archivee, client, cabinet],
  );

  async function aller(o: string) {
    if (o === page) return;
    try {
      await grille.current?.enregistrer();
    } catch {
      return; // l'enregistrement a échoué : on reste sur la page pour ne rien perdre.
    }
    const p = new URLSearchParams(params);
    p.set("tab", o);
    setParams(p, { replace: true });
    window.scrollTo({ top: 0 });
  }
  async function ouvrirImport() {
    try {
      await grille.current?.enregistrer();
      setImporter(true);
    } catch {
      // Le store affiche l'erreur.
    }
  }
  async function relancer() {
    setOccupe(true);
    try {
      await relanceNow(c.id);
      toast.success("Relance envoyée au client");
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setOccupe(false);
    }
  }

  const contact = employes.find((e) => e.role === "societe_employe" && e.societeId === c.societeId && e.statut !== "inactif");
  const suivi = employes.filter((e) => e.role !== "societe_employe" && e.statut !== "inactif" && e.societesAssignees.includes(c.societeId));
  const attendClient = c.onglets.some((o) => ["chez_client", "a_corriger"].includes(etatTableau(c, o))) || (c.demandesPieces ?? []).some((p) => p.statut === "en_attente");
  const actions: ActionCarte[] = gere
    ? [
        archivee
          ? { libelle: "Désarchiver", icone: ArchiveRestore, onChoisir: () => void setStatut(c.id, "valide").then(() => toast.success("Collecte désarchivée"), () => undefined) }
          : { libelle: "Archiver la collecte", icone: Archive, onChoisir: () => setConfirmer("archiver") },
        ...(isAdmin ? [{ libelle: "Supprimer la collecte", icone: Trash2, rouge: true, onChoisir: () => setConfirmer("supprimer") }] : []),
      ]
    : [];
  const def = page === GARDE ? null : TAB_BY_KEY[page];
  const etat = def ? etatTableau(c, page) : null;
  const vuClient = def ? ETAT_CLIENT[sectionStatut(c, page)] : null;

  return (
    <>
      <EnteteModule
        dataTour="page-identity"
        surtitre={
          <Link className="cl-retour" to={retour}>
            <ArrowLeft aria-hidden="true" />
            {dansDossier ? "Le dossier" : "Les collectes"}
          </Link>
        }
        titre={
          <>
            <span className="cl-code">{societe?.code}</span> {client ? `Vos pièces, ${c.periode.toLowerCase()}` : `${societe?.raisonSociale ?? "Société"}, ${c.periode.toLowerCase()}`}
          </>
        }
        titreReplie={client ? `Vos pièces, ${c.periode.toLowerCase()}` : `${societe?.raisonSociale ?? "Société"}, ${c.periode.toLowerCase()}`}
        phrase={
          <>
                {client ? (c.echeance ? `À rendre avant le ${dateCourte(c.echeance)}.` : "Sans date limite.") : resume(c)}
                {!client && (
                  <>
                    {" "}{c.echeance ? `À rendre avant le ${dateCourte(c.echeance)}` : "Sans échéance"} ; {c.derniereRelanceLe ? `relancé ${formatRelative(c.derniereRelanceLe)}` : "jamais relancé"}.
                    {suivi.length > 0 && ` Suivie par ${suivi.map((e) => `${e.prenom} ${e.nom}`).join(", ")}.`}
                    {contact && ` Interlocuteur : ${contact.prenom} ${contact.nom}.`}
                  </>
                )}
          </>
        }
        actions={
          ((gere && !archivee && attendClient) || actions.length > 0) && (
            <>
              {gere && !archivee && attendClient && (
                <button type="button" className="em-b is-plein" disabled={occupe} onClick={() => void relancer()}><Bell aria-hidden="true" />Relancer</button>
              )}
              {actions.length > 0 && <MenuCarte sombre libelle="Autres actions sur la collecte" actions={actions} />}
            </>
          )
        }
      />
      {archivee && <p className="cl-bandeau">Collecte archivée : lecture seule pour tout le monde.</p>}
      {confirmer && (
        <div className="cl-confirme">
          <ConfirmationCarte
            titre={confirmer === "archiver" ? "Archiver cette collecte ?" : "Supprimer cette collecte ?"}
            confirmer={confirmer === "archiver" ? "Archiver" : "Supprimer définitivement"}
            occupe={occupe}
            onAnnuler={() => setConfirmer(null)}
            onConfirmer={async () => {
              setOccupe(true);
              try {
                if (confirmer === "archiver") {
                  await setStatut(c.id, "archive");
                  toast.success("Collecte archivée");
                } else {
                  await remove(c.id);
                  toast.success("Collecte supprimée");
                  navigate(dansDossier ? `/dossiers/${c.societeId}/collectes` : "/collectes");
                }
              } catch {
                // Le store affiche l'erreur.
              } finally {
                setOccupe(false);
                setConfirmer(null);
              }
            }}
          >
            <p>{confirmer === "archiver" ? "Elle passe en lecture seule pour tout le monde ; vous pourrez la désarchiver." : "Ses tableaux, ses lignes et ses documents disparaissent, sans retour possible."}</p>
          </ConfirmationCarte>
        </div>
      )}

      <div className="cl-classeur">
        <nav className="cl-intercalaires" data-tour="classeur-intercalaires" aria-label="Pages du classeur">
          <button type="button" className="is-garde" aria-current={page === GARDE ? "page" : undefined} onClick={() => void aller(GARDE)}>
            <b>Page de garde</b>
            <small>{client ? "Le mot du cabinet, vos pièces" : "Récap, consigne, pièces"}</small>
          </button>
          {onglets.map((o) => {
            const e = etatTableau(c, o);
            const st = sectionStatut(c, o);
            const ton = client ? ETAT_CLIENT[st].ton : TON_ETAT[e];
            const n = c.lignes.filter((l) => l.onglet === o).length;
            const trous = manques.filter((m) => m.onglet === o && m.ordre !== null).length;
            return (
              <button key={o} type="button" aria-current={page === o ? "page" : undefined} style={{ "--cl-onglet": TEINTE[ton] } as CSSProperties} onClick={() => void aller(o)}>
                <b>{TAB_BY_KEY[o]?.label ?? o}</b>
                <small>
                  {client ? ETAT_CLIENT[st].lib : LIBELLE_ETAT_TABLEAU[e]}
                  {n ? `, ${pluriel(n, "ligne")}` : ""}
                  {trous && !client ? `, ${trous} ?` : ""}
                </small>
              </button>
            );
          })}
        </nav>

        <section className="cl-page" data-tour="classeur-page" key={page} aria-label={def?.label ?? "Page de garde"}>
          {def && etat ? (
            <>
              <header className="cl-page__tete">
                <div>
                  <h2>{def.label}</h2>
                  <span className={`ev-ton is-${client ? vuClient!.ton : TON_ETAT[etat]}`}>{client ? vuClient!.lib : LIBELLE_ETAT_TABLEAU[etat]}</span>
                </div>
                <span className="cl-outils">
                  {cabinet && !archivee && c.onglets.some(modifiable) && (
                    <button type="button" className="tt-b is-petit" onClick={() => void ouvrirImport()}><Upload aria-hidden="true" />Importer le grand-livre</button>
                  )}
                  {!client && !def.module && (
                    <MenuCarte
                      libelle="Exporter ce tableau"
                      actions={[
                        { libelle: "Classeur Excel", icone: Download, onChoisir: () => void exportCollecteSectionXlsx(c, page, societe?.raisonSociale ?? "").catch(() => toast.error("Export impossible")) },
                        { libelle: "PDF", icone: FileText, onChoisir: () => void downloadCollecteSectionPdf(c, page, societe?.raisonSociale ?? "").catch(() => toast.error("Export impossible")) },
                        { libelle: "Imprimer", icone: Printer, onChoisir: () => printCollecteSection(c, page, societe?.raisonSociale ?? "") },
                      ]}
                    />
                  )}
                </span>
              </header>
              {sectionStatut(c, page) === "a_corriger" && c.sections.find((s) => s.onglet === page)?.motifRenvoi && (
                <p className="ev-motif"><b>{client ? "Le cabinet demande" : "Renvoyé au client"} :</b> {c.sections.find((s) => s.onglet === page)!.motifRenvoi}</p>
              )}
              {client && def.aide && <p className="ev-aide">{def.aide}</p>}
              {page === "souche_cheques" && <p className="ev-aide">La souche se remplit dans « Souche de chèques » ; elle se lit ici.</p>}
              {def.module ? (
                <p className="cl-module">
                  Ce tableau est tenu dans son propre module.{" "}
                  {!client && <Link className="tt-lien" to={`/etat-swift/${c.societeId}`}>Ouvrir l'état SWIFT de {societe?.raisonSociale ?? "la société"}</Link>}
                </p>
              ) : (
                <GrilleClasseur ref={grille} c={c} def={def} editable={modifiable(page)} client={client} onModifie={setModifie} />
              )}
              <footer className="cl-page__pied" data-tour="classeur-pied">
                {client ? (
                  <Transmettre c={c} onglet={page} actif={modifiable(page)} grille={grille} />
                ) : (
                  <Verdict c={c} onglet={page} cabinet={cabinet} gere={gere} trous={manques.filter((m) => m.onglet === page).length} modifie={modifie} grille={grille} />
                )}
              </footer>
            </>
          ) : (
            <PageDeGarde c={c} client={client} cabinet={cabinet} gere={gere} onAller={(o) => void aller(o)} />
          )}
        </section>
      </div>
      <GrandeCarte ouverte={importer} onFermer={() => setImporter(false)} titre="Importer le grand-livre" teinte="var(--cs-kraft)" className="ev-grande">
        {importer && <ImportGrandLivre c={c} modifiable={modifiable} onFermer={() => setImporter(false)} />}
      </GrandeCarte>
    </>
  );
}

/** Le verdict du cabinet en pied de page : demander au client, retirer la demande, valider, ou renvoyer avec un motif. */
function Verdict({ c, onglet, cabinet, gere, trous, modifie, grille }: {
  c: CollecteFull; onglet: string; cabinet: boolean; gere: boolean; trous: number; modifie: boolean; grille: React.RefObject<GrilleRef>;
}) {
  const valider = useCollectes((s) => s.validerSection);
  const renvoyer = useCollectes((s) => s.renvoyerSection);
  const demander = useCollectes((s) => s.sendRecapSection);
  const retirer = useCollectes((s) => s.closeRecapSection);
  const [renvoi, setRenvoi] = useState(false);
  const [motif, setMotif] = useState("");
  const [occupe, setOccupe] = useState(false);
  const def = TAB_BY_KEY[onglet];
  const etat = etatTableau(c, onglet);
  const archivee = c.statut === "archive";
  async function agir(f: () => Promise<unknown>, ok: string) {
    if (occupe) return;
    setOccupe(true);
    try {
      await grille.current?.enregistrer();
      await f();
      toast.success(ok);
      setRenvoi(false);
    } catch {
      // Le store affiche l'erreur ; la page reste en l'état.
    } finally {
      setOccupe(false);
    }
  }
  if (archivee) return <p className="ev-aide">Archivé : lecture seule.</p>;
  if (cabinet && etat === "transmis")
    return renvoi ? (
      <form className="ev-renvoi" onSubmit={(e: FormEvent) => (e.preventDefault(), motif.trim() && void agir(() => renvoyer(c.id, onglet, motif.trim()), `« ${def.label} » renvoyé au client`))}>
        <label htmlFor={`motif-${onglet}`}>Ce que le client doit corriger</label>
        <span className="ev-renvoi__vite">{MOTIFS.map((m) => <button type="button" key={m} aria-pressed={motif === m} onClick={() => setMotif(m)}>{m}</button>)}</span>
        <textarea id={`motif-${onglet}`} rows={2} value={motif} autoFocus onChange={(e) => setMotif(e.target.value)} placeholder="Le motif s'affiche au client au-dessus du tableau." />
        <span className="ev-verdict">
          <button type="button" className="tt-b is-petit" onClick={() => setRenvoi(false)}>Annuler</button>
          <span className="ev-verdict__reste" />
          <button type="submit" className="tt-b is-petit is-rouge-plein" disabled={!motif.trim() || occupe}><Undo2 aria-hidden="true" />Renvoyer au client</button>
        </span>
      </form>
    ) : (
      <div className="ev-verdict">
        <span className="ev-aide">{trous ? `${pluriel(trous, "case vide", "cases vides")} : le client les complétera si vous renvoyez.` : "Tableau complet."}</span>
        <span className="ev-verdict__reste" />
        <button type="button" className="tt-b is-petit" onClick={() => (setRenvoi(true), setMotif(trous ? `Complétez les ${pluriel(trous, "case vide", "cases vides")} du tableau.` : ""))}><Undo2 aria-hidden="true" />Renvoyer…</button>
        <button type="button" className="tt-b is-petit is-vert" disabled={occupe} onClick={() => void agir(() => valider(c.id, onglet), `« ${def.label} » validé`)}><Check aria-hidden="true" />Valider ce tableau</button>
      </div>
    );
  if (gere && etat === "pas_demande" && !def.module && !def.cabinetSeul && onglet !== "souche_cheques")
    return (
      <div className="ev-verdict">
        <span className="ev-aide">{trous ? `${pluriel(trous, "case vide")} : ce sont les « ? » que le client complétera.` : "Prêt à être demandé au client."}{modifie ? " Il sera enregistré avant l'envoi." : ""}</span>
        <span className="ev-verdict__reste" />
        <button type="button" className="tt-b is-petit is-plein" disabled={occupe} onClick={() => void agir(() => demander(c.id, onglet, Math.max(1, trous)), `« ${def.label} » demandé au client`)}>
          <Send aria-hidden="true" />Demander au client
        </button>
      </div>
    );
  if (gere && etat === "chez_client")
    return (
      <div className="ev-verdict">
        <span className="ev-aide">Chez le client : il le voit dans ses pièces à remplir.</span>
        <span className="ev-verdict__reste" />
        <button type="button" className="tt-lien" disabled={occupe} onClick={() => void agir(() => retirer(c.id, onglet), `Demande « ${def.label} » retirée`)}>Retirer la demande</button>
      </div>
    );
  return <p className="ev-aide">{etat === "valide" ? "Validé : le client ne peut plus le modifier." : etat === "a_corriger" ? "Renvoyé : le client corrige." : etat === "cabinet" ? "Tenu par le cabinet : le client le consulte." : LIBELLE_ETAT_TABLEAU[etat as EtatTableau]}</p>;
}

/** Le client transmet son tableau au cabinet ; s'il reste des cases vides, il confirme d'abord. */
function Transmettre({ c, onglet, actif, grille }: { c: CollecteFull; onglet: string; actif: boolean; grille: React.RefObject<GrilleRef> }) {
  const transmettre = useCollectes((s) => s.transmettreSection);
  const [occupe, setOccupe] = useState(false);
  const [incomplet, setIncomplet] = useState(false);
  const st = sectionStatut(c, onglet);
  const def = TAB_BY_KEY[onglet];
  if (!actif) return <p className="ev-aide">{st === "transmis" ? "Transmis : le cabinet l'examine, il ne se modifie plus." : st === "valide" ? "Validé par le cabinet." : def?.cabinetSeul ? "Tenu par le cabinet : vous le consultez." : "Lecture seule."}</p>;
  async function envoyer(confirme: boolean) {
    if (occupe) return;
    setOccupe(true);
    try {
      await grille.current?.enregistrer();
      const reste = computeManques(useCollectes.getState().current ?? c).filter((m) => m.onglet === onglet).length;
      if (reste > 0 && !confirme) return setIncomplet(true);
      await transmettre(c.id, onglet, reste > 0);
      toast.success(`« ${def.label} » transmis au cabinet`);
      setIncomplet(false);
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setOccupe(false);
    }
  }
  return incomplet ? (
    <div className="ct-confirme cl-incomplet" role="alertdialog" aria-label="Transmettre un tableau incomplet ?">
      <b>Des cases sont encore vides.</b>
      <p>Vous pouvez transmettre quand même : le cabinet verra ce qui manque.</p>
      <div className="ct-confirme__boutons">
        <button type="button" className="tt-b is-petit" autoFocus onClick={() => setIncomplet(false)}>Compléter d'abord</button>
        <button type="button" className="tt-b is-petit is-plein" disabled={occupe} onClick={() => void envoyer(true)}>Transmettre quand même</button>
      </div>
    </div>
  ) : (
    <div className="ev-verdict">
      <span className="ev-aide">Une fois transmis, le tableau ne se modifie plus pendant l'examen.</span>
      <span className="ev-verdict__reste" />
      <button type="button" className="tt-b is-petit is-plein" disabled={occupe} onClick={() => void envoyer(false)}><Send aria-hidden="true" />Transmettre au cabinet</button>
    </div>
  );
}

/** La page de garde : ce qui part au client, la consigne et l'échéance, les tableaux de la collecte, les notes, les pièces, les documents. */
function PageDeGarde({ c, client, cabinet, gere, onAller }: { c: CollecteFull; client: boolean; cabinet: boolean; gere: boolean; onAller: (o: string) => void }) {
  const update = useCollectes((s) => s.update);
  const demander = useCollectes((s) => s.sendRecapSection);
  const addNote = useCollectes((s) => s.addNote);
  const archivee = c.statut === "archive";
  const manques = useMemo(() => computeManques(c), [c]);
  const aDemander = ordonnerTableaux(c.onglets).filter((o) => {
    const d = TAB_BY_KEY[o];
    return d && !d.module && !d.cabinetSeul && o !== "souche_cheques" && etatTableau(c, o) === "pas_demande";
  });
  const [coches, setCoches] = useState<string[]>(aDemander);
  const [occupe, setOccupe] = useState(false);
  const [note, setNote] = useState("");
  const [ajout, setAjout] = useState(false);
  useEffect(() => setCoches((l) => l.filter((o) => aDemander.includes(o))), [c.sections]); // eslint-disable-line react-hooks/exhaustive-deps
  const notes = c.notes.filter((n) => n.kind === "note" && !n.onglet);

  if (client) {
    const pieces = (c.demandesPieces ?? []).filter((p) => p.statut === "en_attente");
    return (
      <div className="cl-garde">
        <h2 className="cl-garde__titre">Page de garde</h2>
        {c.consigne && <p className="ev-mot"><b>Le mot du cabinet</b>{c.consigne}</p>}
        {pieces.length > 0 && (
          <section aria-labelledby="cl-pieces">
            <h3 id="cl-pieces">Pièces à déposer</h3>
            <ul className="ev-taches">{pieces.map((p, k) => <PieceADeposer key={p.id} c={c} p={p} k={k} />)}</ul>
          </section>
        )}
        <Documents c={c} />
      </div>
    );
  }

  async function envoyer() {
    setOccupe(true);
    try {
      for (const o of coches) await demander(c.id, o, Math.max(1, manques.filter((m) => m.onglet === o).length));
      toast.success(`${pluriel(coches.length, "tableau demandé", "tableaux demandés")} au client`);
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setOccupe(false);
    }
  }
  const absents = COLLECTE_TABS.filter((t) => !c.onglets.includes(t.key));
  return (
    <div className="cl-garde">
      <h2 className="cl-garde__titre">Page de garde</h2>
      {gere && !archivee && (
        <section aria-labelledby="cl-envoi">
          <h3 id="cl-envoi">À envoyer au client</h3>
          {aDemander.length === 0 ? (
            <p className="ev-aide">Tous les tableaux sont déjà demandés.</p>
          ) : (
            <>
              <ul className="cl-coches">
                {aDemander.map((o) => {
                  const n = manques.filter((m) => m.onglet === o).length;
                  const lignes = c.lignes.filter((l) => l.onglet === o).length;
                  return (
                    <li key={o}>
                      <label>
                        <input type="checkbox" className="cl-coche" checked={coches.includes(o)} onChange={(e) => setCoches((l) => (e.target.checked ? [...l, o] : l.filter((x) => x !== o)))} />
                        <span><b>{TAB_BY_KEY[o].label}</b><small>{lignes ? `${pluriel(lignes, "ligne préparée", "lignes préparées")}${n ? `, ${pluriel(n, "case")} à compléter` : ""}` : "À remplir entièrement"}</small></span>
                      </label>
                      <button type="button" className="tt-lien" onClick={() => onAller(o)}>Voir</button>
                    </li>
                  );
                })}
              </ul>
              <button type="button" className="tt-b is-plein" disabled={!coches.length || occupe} onClick={() => void envoyer()}>
                <Mail aria-hidden="true" />Envoyer {pluriel(coches.length, "tableau")} au client
              </button>
            </>
          )}
        </section>
      )}
      <section aria-labelledby="cl-consigne">
        <h3 id="cl-consigne">Consigne et échéance</h3>
        <p className="ev-consigne cl-large">
          <b>Consigne au client :</b>{" "}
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
          <label className="ev-case">
            <input type="checkbox" checked={c.envoiParLignes} disabled={!gere || archivee} onChange={(e) => void update(c.id, { envoiParLignes: e.target.checked }).then(() => toast.success(e.target.checked ? "Le client enverra chaque ligne complète" : "Envoi par lignes désactivé"), () => undefined)} />
            Envoi par lignes : le client envoie chaque ligne complète sans attendre la fin du tableau
          </label>
        </div>
      </section>
      {gere && !archivee && (
        <section aria-labelledby="cl-tableaux">
          <h3 id="cl-tableaux">Les tableaux de la collecte</h3>
          <span className="ev-choix">
            {ordonnerTableaux(c.onglets).map((o) => {
              const retirable = etatTableau(c, o) === "pas_demande" && !c.lignes.some((l) => l.onglet === o);
              return (
                <span key={o} className="cl-pastille">
                  {TAB_BY_KEY[o]?.label ?? o}
                  {retirable && (
                    <button type="button" aria-label={`Retirer ${TAB_BY_KEY[o]?.label ?? o}`} onClick={() => void update(c.id, { onglets: c.onglets.filter((x) => x !== o) }).then(() => toast.success("Tableau retiré"), () => undefined)}>
                      <X aria-hidden="true" />
                    </button>
                  )}
                </span>
              );
            })}
            {!ajout && absents.length > 0 && <button type="button" className="tt-lien" onClick={() => setAjout(true)}>Ajouter un tableau</button>}
          </span>
          {ajout && (
            <span className="ev-choix">
              {absents.map((t) => (
                <button key={t.key} type="button" onClick={() => void update(c.id, { onglets: [...c.onglets, t.key] }).then(() => (toast.success(`« ${t.label} » ajouté`), setAjout(false)), () => undefined)}>
                  {t.label}
                </button>
              ))}
            </span>
          )}
        </section>
      )}
      {cabinet && (
        <section aria-labelledby="cl-notes">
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
      <PiecesDemandees c={c} cabinet={cabinet} gere={gere} />
      <Documents c={c} />
      {cabinet && <Historique id={c.id} />}
    </div>
  );
}
