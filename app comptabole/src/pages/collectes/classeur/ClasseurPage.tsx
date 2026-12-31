import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Archive, ArchiveRestore, ArrowRight, Bell, Check, Download, FileSpreadsheet, FileText, Pencil, Printer, Send, Trash2, Undo2, Upload } from "lucide-react";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { ConfirmationCarte, GrandeCarte } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { LIBELLE_ETAT_TABLEAU, dateCourte, etatTableau, pluriel } from "@/lib/collecte/enveloppes";
import { exportCollecteXlsx, printCollecteSection } from "@/lib/collecte/exportXlsx";
import { ApercuExport, type DemandeApercu } from "./ApercuExport";
import { computeManques } from "@/lib/collecte/manques";
import { sectionOuverte, sectionStatut, tableauxVisiblesClient } from "@/lib/collecte/sections";
import { TAB_BY_KEY, ordonnerTableaux } from "@/lib/collecte/tabs";
import { BoutonLogo } from "../BoutonLogo";
import { useCollectes } from "@/store/collectes";
import { useSocietes } from "@/store/data";
import { initiales } from "@/lib/initiales";
import type { CollecteFull } from "@/types";
import { TON_ETAT } from "../enveloppes/EnveloppeOuverte";
import "../enveloppes/enveloppes.css";
import { GrilleClasseur, type GrilleRef } from "./GrilleClasseur";
import { chequesDeCollecte, SoucheRecue } from "./SoucheRecue";
import { ImportGrandLivre } from "./ImportGrandLivre";
import { ModifierCollecte } from "./ModifierCollecte";
import { PageDeGarde, type VueGarde } from "./PageDeGarde";
import "./classeur.css";
import "../collectes-v2.css";

const GARDE = "garde";

/** Le même tableau vu du client : ce qu'il a à faire, pas le circuit du cabinet. */
const ETAT_CLIENT: Record<string, { lib: string; ton: string }> = {
  brouillon: { lib: "À remplir", ton: "ambre" },
  a_corriger: { lib: "À corriger", ton: "rouge" },
  transmis: { lib: "Chez le cabinet", ton: "bleu" },
  valide: { lib: "Validé", ton: "vert" },
  archive: { lib: "Archivé", ton: "gris" },
};

/**
 * L'éditeur d'une collecte (docs/collectes-classeur.md). Une page d'ensemble à trois onglets (tableaux, pièces demandées, suivi),
 * puis une page par tableau, seule à l'écran : sa grille et son verdict en pied.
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
  const [params, setParams] = useSearchParams();
  const societes = useSocietes();
  const relanceNow = useCollectes((s) => s.relanceNow);
  const setStatut = useCollectes((s) => s.setStatut);
  const remove = useCollectes((s) => s.remove);
  const societe = societes.find((s) => s.id === c.societeId);
  const archivee = c.statut === "archive";
  const retour = "/collectes";
  const onglets = useMemo(() => ordonnerTableaux(client ? tableauxVisiblesClient(c) : c.onglets), [c, client]);
  const manques = useMemo(() => computeManques(c), [c]);
  const grille = useRef<GrilleRef>(null);
  const [, setModifie] = useState(false);
  const vueParam = params.get("vue");
  const vue: VueGarde = vueParam === "pieces" || vueParam === "suivi" ? vueParam : "tableaux";
  const [importer, setImporter] = useState(false);
  const [modifier, setModifier] = useState(false);
  const [apercuExport, setApercuExport] = useState<DemandeApercu | null>(null);
  const [confirmer, setConfirmer] = useState<"archiver" | "supprimer" | null>(null);
  const [occupe, setOccupe] = useState(false);
  /** Souche de chèques, côté cabinet : la grille de saisie, à la demande ; d'office tant qu'aucun chèque n'est rempli. */
  const [saisieSouche, setSaisieSouche] = useState(false);

  /** Page ouverte : ?tab=…, sinon le premier tableau à traiter (à examiner pour le cabinet, à corriger puis à remplir pour le client). */
  const defaut = () => {
    if (client) return onglets.find((o) => sectionStatut(c, o) === "a_corriger") ?? onglets.find((o) => sectionStatut(c, o) === "brouillon") ?? GARDE;
    return GARDE;
  };
  const demande = params.get("tab");
  const page = demande && (demande === GARDE || onglets.includes(demande)) ? demande : defaut();
  const modifiable = useCallback(
    (o: string) => {
      const st = sectionStatut(c, o);
      if (archivee || st === "archive" || TAB_BY_KEY[o]?.module) return false;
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
    // Un tableau ouvert depuis la page de garde est une étape : la flèche de la barre du haut y revient. D'un tableau à l'autre, non.
    setParams(p, { replace: page !== GARDE });
    window.scrollTo({ top: 0 });
  }
  // Création « puis importer le grand-livre » : ?import=1 ouvre l'import dès l'arrivée.
  useEffect(() => {
    if (params.get("import") !== "1") return;
    const p = new URLSearchParams(params);
    p.delete("import");
    setParams(p, { replace: true });
    if (cabinet && !archivee) setImporter(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function ouvrirImport() {
    try {
      await grille.current?.enregistrer();
      setImporter(true);
    } catch {
      // Le store affiche l'erreur.
    }
  }
  /** Onglet de la page d'ensemble, gardé dans l'adresse. */
  function voir(v: VueGarde) {
    const p = new URLSearchParams(params);
    p.set("tab", GARDE);
    p.set("vue", v);
    setParams(p, { replace: true });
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

  const attendClient = c.onglets.some((o) => ["chez_client", "a_corriger"].includes(etatTableau(c, o))) || (c.demandesPieces ?? []).some((p) => p.statut === "en_attente");
  // Le tableau suivant à examiner, pour enchaîner sans repasser par la liste.
  const suivantAExaminer = onglets.find((o) => o !== page && etatTableau(c, o) === "transmis");
  const piecesAttendues = (c.demandesPieces ?? []).filter((p) => p.statut === "en_attente").length;
  const nom = societe?.raisonSociale ?? "Société";
  const enRetard = Boolean(c.echeance && c.statut !== "valide" && !archivee && c.echeance < new Date().toISOString().slice(0, 10));
  const def = page === GARDE ? null : TAB_BY_KEY[page];
  const soucheCabinet = page === "souche_cheques" && !client;
  const aDesCheques = soucheCabinet && chequesDeCollecte(c).length > 0;
  const vueBanques = aDesCheques && !saisieSouche;
  // Choisi à l'ouverture de la page seulement : le premier enregistrement ne doit pas refermer la grille en cours de saisie.
  useEffect(() => setSaisieSouche(soucheCabinet && !aDesCheques), [page]); // eslint-disable-line react-hooks/exhaustive-deps
  const etat = def ? etatTableau(c, page) : null;
  const vuClient = def ? ETAT_CLIENT[sectionStatut(c, page)] : null;

  if (client && page === GARDE) return <Navigate to={`${retour}?collecte=${c.id}`} replace />;

  const outilsSouche = soucheCabinet && (
    <>
      {isAdmin && (
        <Link className="sc-b" to={`/souche-cheques/${c.societeId}`}>Ouvrir la souche de {societe?.raisonSociale ?? "la société"}</Link>
      )}
      {aDesCheques && modifiable(page!) && (
        <button
          type="button"
          className="sc-b is-action"
          onClick={async () => {
            try {
              await grille.current?.enregistrer();
              setSaisieSouche((v) => !v);
            } catch {
              // L'enregistrement a échoué : la grille reste ouverte.
            }
          }}
        >
          {saisieSouche ? "Voir par banque" : "Saisir ou corriger"}
        </button>
      )}
    </>
  );

  const verdict = def && (
    <Verdict c={c} onglet={page} cabinet={cabinet} gere={gere} trous={manques.filter((m) => m.onglet === page).length} grille={grille} onSuivant={suivantAExaminer ? () => void aller(suivantAExaminer) : undefined} />
  );

  return (
    <>
      {!def && (
        <>
          <header className="cv-entete" data-tour="page-identity">
            <div className="cv-entete__qui">
              <span className="cv-mono" aria-hidden="true">{initiales(societe?.raisonSociale ?? "")}</span>
              <div>
                <h1>{client ? `Vos pièces, ${c.periode.toLowerCase()}` : nom}</h1>
                {!client && <p>{c.periode}</p>}
              </div>
              <span className={`cv-etat is-${archivee ? "bleu" : enRetard ? "rouge" : "ambre"}`}>
                {archivee ? "Archivée" : c.echeance ? `À rendre avant le ${dateCourte(c.echeance)}` : "Sans date limite"}
              </span>
            </div>
            {cabinet && (
              <div className="cv-outils">
                <div>
                  {gere && !archivee && attendClient && (
                    <button type="button" className="tt-b is-principal" disabled={occupe} onClick={() => void relancer()}><Bell aria-hidden="true" />Relancer le client</button>
                  )}
                  <button type="button" className="tt-b" onClick={() => void exportCollecteXlsx(c, societe?.raisonSociale ?? "").catch(() => toast.error("Export impossible"))}><FileSpreadsheet aria-hidden="true" />Exporter en Excel</button>
                  <BoutonLogo societeId={c.societeId} ajouter="Ajouter le logo" className="tt-b" />
                </div>
                {gere && (
                  <div>
                    {!archivee && <button type="button" className="tt-b" onClick={() => setModifier(true)}><Pencil aria-hidden="true" />Modifier</button>}
                    {archivee ? (
                      <button type="button" className="tt-b" onClick={() => void setStatut(c.id, "valide").then(() => toast.success("Collecte désarchivée : les tableaux retrouvent leur état"), () => undefined)}><ArchiveRestore aria-hidden="true" />Désarchiver</button>
                    ) : (
                      <button type="button" className="tt-b" onClick={() => setConfirmer("archiver")}><Archive aria-hidden="true" />Archiver</button>
                    )}
                    <button type="button" className="tt-b cl-danger" onClick={() => setConfirmer("supprimer")}><Trash2 aria-hidden="true" />Supprimer</button>
                  </div>
                )}
              </div>
            )}
          </header>
        </>
      )}
      {archivee && <p className="cl-bandeau">Collecte archivée : lecture seule pour tout le monde.</p>}
      {confirmer && (
        <div className={confirmer === "archiver" ? "cl-confirme is-archive" : "cl-confirme"}>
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
                  navigate("/collectes");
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

      <section className={soucheCabinet ? "cl-page is-souche" : "cl-page"} data-tour="classeur-page" key={page} aria-label={def?.label ?? "Page de la collecte"}>
        {def && etat ? (
          <>
            <header className="cl-page__tete">
              <div>
                <h2>{def.label}</h2>
                <span className={`ev-ton is-${client ? vuClient!.ton : TON_ETAT[etat]}`}>{client ? vuClient!.lib : LIBELLE_ETAT_TABLEAU[etat]}</span>
                <p className="cv-contexte">{nom}, {c.periode.toLowerCase()}</p>
              </div>
              {!client && (!def.module || (cabinet && !archivee && c.onglets.some(modifiable))) && (
                <span className="cl-outils">
                  {cabinet && !archivee && c.onglets.some(modifiable) && (
                    <button type="button" className="tt-b" onClick={() => void ouvrirImport()}><Upload aria-hidden="true" />Importer le grand-livre</button>
                  )}
                  {!def.module && (
                    <>
                      <button type="button" className="tt-b" onClick={() => setApercuExport({ format: "excel", section: page })}><Download aria-hidden="true" />Excel</button>
                      <button type="button" className="tt-b" onClick={() => setApercuExport({ format: "pdf", section: page })}><FileText aria-hidden="true" />PDF</button>
                      <button type="button" className="tt-b" onClick={() => void printCollecteSection(c, page, societe?.raisonSociale ?? "")}><Printer aria-hidden="true" />Imprimer</button>
                    </>
                  )}
                  {soucheCabinet && verdict}
                </span>
              )}
            </header>
            {sectionStatut(c, page) === "a_corriger" && c.sections.find((s) => s.onglet === page)?.motifRenvoi && (
              <p className="ev-motif"><b>{client ? "Le cabinet demande" : "Renvoyé au client"} :</b> {c.sections.find((s) => s.onglet === page)!.motifRenvoi}</p>
            )}
            {page === "souche_cheques" && client && (
              <p className="cl-souche">
                <Link className="tt-lien" to="/ma-souche">Ouvrir « Ma souche de chèques »</Link>
              </p>
            )}
            {def.module ? (
              <p className="cl-module">
                Ce tableau est tenu dans son propre module.{" "}
                {!client && <Link className="tt-lien" to={`/etat-swift/${c.societeId}`}>Ouvrir l'état SWIFT de {societe?.raisonSociale ?? "la société"}</Link>}
              </p>
            ) : (
              <>
                {soucheCabinet && !vueBanques && <div className="sc sc-bascule">{outilsSouche}</div>}
                {vueBanques ? (
                  <SoucheRecue c={c} outils={outilsSouche} />
                ) : (
                  <GrilleClasseur key={page} ref={grille} c={c} def={def} editable={modifiable(page)} client={client} onModifie={setModifie} />
                )}
              </>
            )}
            <NotesTableau c={c} onglet={page} peutEcrire={!archivee && (client || cabinet)} />
            <footer className="cl-page__pied" data-tour="classeur-pied">
              {client ? (
                <Transmettre c={c} onglet={page} actif={modifiable(page)} grille={grille} />
              ) : (
                !soucheCabinet && verdict
              )}
            </footer>
          </>
        ) : client ? (
          <>
            <ul className="cv-onglets-client">
              {onglets.map((o) => <li key={o}><button type="button" className="tt-b" onClick={() => void aller(o)}>{TAB_BY_KEY[o]?.label ?? o}</button></li>)}
            </ul>
            <PageDeGarde c={c} client cabinet={cabinet} gere={gere} onAller={(o) => void aller(o)} onImporter={() => void ouvrirImport()} />
          </>
        ) : (
          <>
            <div className="cv-onglets" role="tablist" aria-label="La collecte" data-tour="classeur-intercalaires">
              {([["tableaux", `Tableaux (${onglets.length})`], ["pieces", piecesAttendues ? `Pièces demandées (${piecesAttendues})` : "Pièces demandées"], ["suivi", "Suivi"]] as const).map(([v, lib]) => (
                <button key={v} type="button" role="tab" aria-selected={vue === v} onClick={() => voir(v)}>{lib}</button>
              ))}
            </div>
            <PageDeGarde c={c} client={false} cabinet={cabinet} gere={gere} vue={vue} onAller={(o) => void aller(o)} onImporter={() => void ouvrirImport()} />
          </>
        )}
      </section>
      <ApercuExport demande={apercuExport} c={c} societeNom={societe?.raisonSociale ?? ""} onFermer={() => setApercuExport(null)} />
      <GrandeCarte ouverte={modifier} onFermer={() => setModifier(false)} titre="Modifier la période ou la devise" className="cl-modifier-carte cl-sombre">
        {modifier && <ModifierCollecte c={c} onFermer={() => setModifier(false)} />}
      </GrandeCarte>
      <GrandeCarte ouverte={importer} onFermer={() => setImporter(false)} titre="Importer le grand-livre" teinte="var(--cs-kraft)" className="ev-grande cl-sombre">
        {importer && <ImportGrandLivre c={c} modifiable={modifiable} onFermer={() => setImporter(false)} />}
      </GrandeCarte>
    </>
  );
}

/** Le verdict du cabinet en pied de page : demander au client, retirer la demande, valider, ou renvoyer avec un motif. */
function Verdict({ c, onglet, cabinet, gere, trous, grille, onSuivant }: {
  c: CollecteFull; onglet: string; cabinet: boolean; gere: boolean; trous: number; grille: React.RefObject<GrilleRef>; onSuivant?: () => void;
}) {
  const valider = useCollectes((s) => s.validerSection);
  const renvoyer = useCollectes((s) => s.renvoyerSection);
  const demander = useCollectes((s) => s.sendRecapSection);
  const retirer = useCollectes((s) => s.closeRecapSection);
  const archiverSection = useCollectes((s) => s.archiverSection);
  const desarchiverSection = useCollectes((s) => s.desarchiverSection);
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
  if (archivee) return null;
  if (gere && (etat === "valide" || etat === "archive"))
    return (
      <div className="ev-verdict">
        <span className="ev-verdict__reste" />
        {etat === "valide" ? (
          <button type="button" className="tt-b is-petit" disabled={occupe} onClick={() => void agir(() => archiverSection(c.id, onglet), `« ${def.label} » archivé`)}><Archive aria-hidden="true" />Archiver ce tableau</button>
        ) : (
          <button type="button" className="tt-b is-petit" disabled={occupe} onClick={() => void agir(() => desarchiverSection(c.id, onglet), `« ${def.label} » désarchivé`)}><ArchiveRestore aria-hidden="true" />Désarchiver ce tableau</button>
        )}
      </div>
    );
  if (cabinet && etat === "transmis")
    return renvoi ? (
      <form className="ev-renvoi" onSubmit={(e: FormEvent) => (e.preventDefault(), motif.trim() && void agir(() => renvoyer(c.id, onglet, motif.trim()), `« ${def.label} » renvoyé au client`))}>
        <label htmlFor={`motif-${onglet}`}>Ce que le client doit corriger</label>
        <textarea id={`motif-${onglet}`} rows={2} value={motif} autoFocus onChange={(e) => setMotif(e.target.value)} placeholder="Le motif s'affiche au client au-dessus du tableau." />
        <span className="ev-verdict">
          <button type="button" className="tt-b is-petit" onClick={() => setRenvoi(false)}>Annuler</button>
          <span className="ev-verdict__reste" />
          <button type="submit" className="tt-b is-petit is-rouge-plein" disabled={!motif.trim() || occupe}><Undo2 aria-hidden="true" />Renvoyer au client</button>
        </span>
      </form>
    ) : (
      <div className="ev-verdict">
        <span className="ev-verdict__reste" />
        <button type="button" className="tt-b is-petit" onClick={() => (setRenvoi(true), setMotif(""))}><Undo2 aria-hidden="true" />Renvoyer…</button>
        <button type="button" className="tt-b is-petit is-vert" disabled={occupe} onClick={() => void agir(() => valider(c.id, onglet), `« ${def.label} » validé`)}><Check aria-hidden="true" />Valider ce tableau</button>
        {onSuivant && (
          <button type="button" className="tt-lien ev-suivant" onClick={onSuivant}>
            Suivant à examiner<ArrowRight aria-hidden="true" />
          </button>
        )}
      </div>
    );
  if (gere && etat === "pas_demande" && !def.module && !def.cabinetSeul)
    return (
      <div className="ev-verdict">
        <span className="ev-verdict__reste" />
        <button type="button" className="tt-b is-petit is-plein" disabled={occupe} onClick={() => void agir(() => demander(c.id, onglet, Math.max(1, trous)), `« ${def.label} » demandé au client`)}>
          <Send aria-hidden="true" />Demander au client
        </button>
      </div>
    );
  if (gere && etat === "chez_client")
    return (
      <div className="ev-verdict">
        <span className="ev-verdict__reste" />
        <button type="button" className="tt-lien" disabled={occupe} onClick={() => void agir(() => retirer(c.id, onglet), `Demande « ${def.label} » retirée`)}>Retirer la demande</button>
      </div>
    );
  return null;
}

/** Le client transmet son tableau au cabinet ; s'il reste des cases vides, il confirme d'abord. */
function Transmettre({ c, onglet, actif, grille }: { c: CollecteFull; onglet: string; actif: boolean; grille: React.RefObject<GrilleRef> }) {
  const transmettre = useCollectes((s) => s.transmettreSection);
  const [occupe, setOccupe] = useState(false);
  const [incomplet, setIncomplet] = useState(false);
  const def = TAB_BY_KEY[onglet];
  if (!actif) return null;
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
      <span className="ev-verdict__reste" />
      <button type="button" className="tt-b is-petit is-plein" disabled={occupe} onClick={() => void envoyer(false)}><Send aria-hidden="true" />Transmettre au cabinet</button>
    </div>
  );
}

/** Le fil d'un tableau : les questions et réponses entre le cabinet et le client, sous sa grille. */
function NotesTableau({ c, onglet, peutEcrire }: { c: CollecteFull; onglet: string; peutEcrire: boolean }) {
  const addNote = useCollectes((s) => s.addNote);
  const [texte, setTexte] = useState("");
  const [occupe, setOccupe] = useState(false);
  const notes = c.notes.filter((n) => n.kind === "note" && n.onglet === onglet);
  // À corriger, le motif est déjà en tête de page : les échanges restent repliés.
  const [ouvert, setOuvert] = useState(notes.length > 0 && sectionStatut(c, onglet) !== "a_corriger");
  if (!peutEcrire && notes.length === 0) return null;
  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!texte.trim() || occupe) return;
    setOccupe(true);
    try {
      await addNote(c.id, onglet, texte.trim());
      setTexte("");
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setOccupe(false);
    }
  }
  if (!ouvert)
    return (
      <p className="cl-fil">
        <button type="button" className="tt-lien" onClick={() => setOuvert(true)}>Échanges sur ce tableau ({notes.length})</button>
      </p>
    );
  return (
    <section className="cl-fil" aria-labelledby={`fil-${onglet}`}>
      <h3 id={`fil-${onglet}`}>Échanges sur ce tableau {notes.length > 0 && <small>{pluriel(notes.length, "message")}</small>}</h3>
      {notes.length > 0 && (
        <ul className="cl-notes">
          {notes.map((n) => <li key={n.id}><b>{n.auteurNom ?? (n.auteur === "client" ? "Client" : "Cabinet")}, {dateCourte(n.creeLe)} :</b> {n.texte}</li>)}
        </ul>
      )}
      {peutEcrire && (
        <form className="ev-demande" onSubmit={(e) => void envoyer(e)}>
          <label className="sr-only" htmlFor={`fil-saisie-${onglet}`}>Message sur ce tableau</label>
          <input id={`fil-saisie-${onglet}`} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Une question, une précision sur ce tableau" />
          <button type="submit" className="tt-b is-petit" disabled={!texte.trim() || occupe}>Envoyer</button>
        </form>
      )}
    </section>
  );
}
