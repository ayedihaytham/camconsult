import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Archive, ArchiveRestore, ArrowLeft, ArrowRight, Bell, Check, Download, Eye, FileSpreadsheet, FileText, Pencil, Printer, Send, Trash2, Undo2, Upload } from "lucide-react";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { ConfirmationCarte, GrandeCarte, MenuCarte, type ActionCarte } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { LIBELLE_ETAT_TABLEAU, circuitCollecte, dateCourte, etatTableau, pluriel, type EtatTableau } from "@/lib/collecte/enveloppes";
import { exportCollecteXlsx, printCollecteSection } from "@/lib/collecte/exportXlsx";
import { ApercuExport, type DemandeApercu } from "./ApercuExport";
import { computeManques } from "@/lib/collecte/manques";
import { sectionOuverte, sectionStatut, tableauxVisiblesClient } from "@/lib/collecte/sections";
import { TAB_BY_KEY, ordonnerTableaux } from "@/lib/collecte/tabs";
import { formatRelative } from "@/lib/utils";
import { useCollectes } from "@/store/collectes";
import { useEmployes, useSocietes } from "@/store/data";
import type { CollecteFull } from "@/types";
import { TON_ETAT, resume } from "../enveloppes/EnveloppeOuverte";
import "../enveloppes/enveloppes.css";
import { GrilleClasseur, type GrilleRef } from "./GrilleClasseur";
import { ImportGrandLivre } from "./ImportGrandLivre";
import { ModifierCollecte } from "./ModifierCollecte";
import { PageDeGarde } from "./PageDeGarde";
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
  // Aperçu client : le cabinet voit la collecte comme le client, en lecture seule.
  const [apercu, setApercu] = useState(false);
  const client = poste === "societe_employe" || apercu;
  const cabinet = !client && (isAdmin || isCollaborateur);
  const gere = !client && (isAdmin || canManageCollaborateurs);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const societes = useSocietes();
  const employes = useEmployes();
  const relanceNow = useCollectes((s) => s.relanceNow);
  const setStatut = useCollectes((s) => s.setStatut);
  const remove = useCollectes((s) => s.remove);
  const societe = societes.find((s) => s.id === c.societeId);
  const archivee = c.statut === "archive";
  const retour = "/collectes";
  const onglets = useMemo(() => ordonnerTableaux(client ? tableauxVisiblesClient(c) : c.onglets), [c, client]);
  const manques = useMemo(() => computeManques(c), [c]);
  const grille = useRef<GrilleRef>(null);
  const [modifie, setModifie] = useState(false);
  const [importer, setImporter] = useState(false);
  const [modifier, setModifier] = useState(false);
  const [apercuExport, setApercuExport] = useState<DemandeApercu | null>(null);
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
      if (apercu || archivee || st === "archive" || TAB_BY_KEY[o]?.module) return false;
      return client ? sectionOuverte(st) && !TAB_BY_KEY[o]?.cabinetSeul : cabinet;
    },
    [c, archivee, client, cabinet, apercu],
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
  const actions: ActionCarte[] = [
    ...(cabinet
      ? [
          { libelle: "Aperçu client", icone: Eye, onChoisir: () => setApercu(true) },
          { libelle: "Exporter la collecte (Excel)", icone: FileSpreadsheet, onChoisir: () => void exportCollecteXlsx(c, societe?.raisonSociale ?? "").catch(() => toast.error("Export impossible")) },
        ]
      : []),
    ...(gere
      ? [
          ...(archivee ? [] : [{ libelle: "Modifier la période ou la devise", icone: Pencil, onChoisir: () => setModifier(true) }]),
          archivee
            ? { libelle: "Désarchiver", icone: ArchiveRestore, onChoisir: () => void setStatut(c.id, "valide").then(() => toast.success("Collecte désarchivée"), () => undefined) }
            : { libelle: "Archiver la collecte", icone: Archive, onChoisir: () => setConfirmer("archiver") },
          ...(isAdmin ? [{ libelle: "Supprimer la collecte", icone: Trash2, rouge: true, onChoisir: () => setConfirmer("supprimer") }] : []),
        ]
      : []),
  ];
  // Le circuit de la collecte, vu du cabinet : où en est chaque tableau qui se demande au client (le même que l'enveloppe ouverte).
  const { etapes: circuit, courante: etape } = useMemo(() => circuitCollecte(c), [c]);
  const rangCourant = circuit.findIndex((e) => e.cle === etape);
  // Le tableau suivant à examiner, pour enchaîner sans repasser par les intercalaires.
  const suivantAExaminer = onglets.find((o) => o !== page && etatTableau(c, o) === "transmis");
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
            Les collectes
          </Link>
        }
        titre={
          <>
            <span className="cl-code">{societe?.code}</span> {client ? `Vos pièces, ${c.periode.toLowerCase()}` : `${societe?.raisonSociale ?? "Société"}, ${c.periode.toLowerCase()}`}
          </>
        }
        titreReplie={client ? `Vos pièces, ${c.periode.toLowerCase()}` : `${societe?.raisonSociale ?? "Société"}, ${c.periode.toLowerCase()}`}
        phrase={
          client ? (
            c.echeance ? `À rendre avant le ${dateCourte(c.echeance)}.` : "Sans date limite."
          ) : (
            <>
              {resume(c)}
              {/* Les repères de la collecte en étiquettes : échéance, relance, suivi, interlocuteur. */}
              <span className="cl-puces">
                <span className={c.echeance && c.statut !== "valide" && c.echeance < new Date().toISOString().slice(0, 10) ? "is-rouge" : undefined}>
                  {c.echeance ? `À rendre avant le ${dateCourte(c.echeance)}` : "Sans échéance"}
                </span>
                <span>{c.derniereRelanceLe ? `Relancé ${formatRelative(c.derniereRelanceLe)}` : "Jamais relancé"}</span>
                {suivi.length > 0 && <span>Suivie par {suivi.map((e) => `${e.prenom} ${e.nom}`).join(", ")}</span>}
                {contact && <span>Interlocuteur : {contact.prenom} {contact.nom}</span>}
              </span>
            </>
          )
        }
        actions={
          !apercu && ((gere && !archivee && attendClient) || actions.length > 0) && (
            <>
              {gere && !archivee && attendClient && (
                <button type="button" className="em-b is-plein" disabled={occupe} onClick={() => void relancer()}><Bell aria-hidden="true" />Relancer</button>
              )}
              {actions.length > 0 && <MenuCarte sombre libelle="Autres actions sur la collecte" actions={actions} />}
            </>
          )
        }
      />
      {apercu && (
        <p className="cl-bandeau cl-apercu" role="status">
          <Eye aria-hidden="true" />
          Aperçu client : la collecte telle que le client la voit, en lecture seule.
          <button type="button" className="tt-b is-petit" onClick={() => setApercu(false)}>Quitter l'aperçu</button>
        </p>
      )}
      {!client && !archivee && (
        <ol className="cl-circuit" aria-label="Circuit de la collecte">
          {circuit.map((e, k) => (
            <li key={e.cle} aria-current={etape === e.cle ? "step" : undefined}>
              <button type="button" onClick={() => void aller(e.cle === "preparer" || !e.onglets.length ? GARDE : e.onglets[0])}>
                <span className={`cl-circuit__n${k < rangCourant && !e.onglets.length ? " is-fait" : ""}`} aria-hidden="true">
                  {k < rangCourant && !e.onglets.length ? <Check /> : k + 1}
                </span>
                <span>
                  <b>{e.titre}</b>
                  <small>{e.aide}</small>
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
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
                        { libelle: "Classeur Excel", icone: Download, onChoisir: () => setApercuExport({ format: "excel", section: page }) },
                        { libelle: "PDF", icone: FileText, onChoisir: () => setApercuExport({ format: "pdf", section: page }) },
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
              {page === "souche_cheques" && (
                <p className="ev-aide">
                  {client
                    ? "Remplissez votre souche ici (ou dans « Ma souche de chèques »), puis transmettez-la au cabinet."
                    : "La souche se saisit ici par le cabinet, ou le responsable de la société la remplit et la transmet ; elle se reprend ensuite dans « État des chèques émis »."}{" "}
                  {client && <Link className="tt-lien" to="/ma-souche">Ouvrir « Ma souche de chèques »</Link>}
                  {!client && isAdmin && <Link className="tt-lien" to={`/souche-cheques/${c.societeId}`}>Ouvrir la souche de {societe?.raisonSociale ?? "la société"}</Link>}
                </p>
              )}
              {def.module ? (
                <p className="cl-module">
                  Ce tableau est tenu dans son propre module.{" "}
                  {!client && <Link className="tt-lien" to={`/etat-swift/${c.societeId}`}>Ouvrir l'état SWIFT de {societe?.raisonSociale ?? "la société"}</Link>}
                </p>
              ) : (
                <GrilleClasseur key={`${page}:${apercu}`} ref={grille} c={c} def={def} editable={modifiable(page)} client={client} onModifie={setModifie} />
              )}
              <NotesTableau c={c} onglet={page} peutEcrire={!apercu && !archivee && (client || cabinet)} />
              <footer className="cl-page__pied" data-tour="classeur-pied">
                {apercu ? (
                  <p className="ev-aide">Aperçu : le client transmet ce tableau d'ici quand il l'a rempli.</p>
                ) : client ? (
                  <Transmettre c={c} onglet={page} actif={modifiable(page)} grille={grille} />
                ) : (
                  <Verdict c={c} onglet={page} cabinet={cabinet} gere={gere} trous={manques.filter((m) => m.onglet === page).length} modifie={modifie} grille={grille} onSuivant={suivantAExaminer ? () => void aller(suivantAExaminer) : undefined} />
                )}
              </footer>
            </>
          ) : (
            <PageDeGarde c={c} client={client} apercu={apercu} cabinet={cabinet} gere={gere} onAller={(o) => void aller(o)} onImporter={() => void ouvrirImport()} />
          )}
        </section>
      </div>
      <ApercuExport demande={apercuExport} c={c} societeNom={societe?.raisonSociale ?? ""} onFermer={() => setApercuExport(null)} />
      <GrandeCarte ouverte={modifier} onFermer={() => setModifier(false)} titre="Modifier la période ou la devise" className="cl-modifier-carte">
        {modifier && <ModifierCollecte c={c} onFermer={() => setModifier(false)} />}
      </GrandeCarte>
      <GrandeCarte ouverte={importer} onFermer={() => setImporter(false)} titre="Importer le grand-livre" teinte="var(--cs-kraft)" className="ev-grande">
        {importer && <ImportGrandLivre c={c} modifiable={modifiable} onFermer={() => setImporter(false)} />}
      </GrandeCarte>
    </>
  );
}

/** Le verdict du cabinet en pied de page : demander au client, retirer la demande, valider, ou renvoyer avec un motif. */
function Verdict({ c, onglet, cabinet, gere, trous, modifie, grille, onSuivant }: {
  c: CollecteFull; onglet: string; cabinet: boolean; gere: boolean; trous: number; modifie: boolean; grille: React.RefObject<GrilleRef>; onSuivant?: () => void;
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
  if (archivee) return <p className="ev-aide">Archivé : lecture seule.</p>;
  if (gere && (etat === "valide" || etat === "archive"))
    return (
      <div className="ev-verdict">
        <span className="ev-aide">{etat === "valide" ? "Validé : le client ne peut plus le modifier." : "Tableau archivé : lecture seule."}</span>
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

/** Le fil d'un tableau : les questions et réponses entre le cabinet et le client, sous sa grille. */
function NotesTableau({ c, onglet, peutEcrire }: { c: CollecteFull; onglet: string; peutEcrire: boolean }) {
  const addNote = useCollectes((s) => s.addNote);
  const [texte, setTexte] = useState("");
  const [occupe, setOccupe] = useState(false);
  const notes = c.notes.filter((n) => n.kind === "note" && n.onglet === onglet);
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
