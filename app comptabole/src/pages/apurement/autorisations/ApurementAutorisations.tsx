import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, BookOpen, Check, ChevronDown, ChevronLeft, ChevronRight, FileStack, FolderOpen, IdCard, Plus, Receipt, Search, Truck, Upload, BellRing } from "lucide-react";
import { api } from "@/lib/api";
import { usePermissions } from "@/hooks/usePermissions";
import {
  compteurs,
  dateFacture,
  ETATS,
  garde,
  jour,
  montant,
  MOIS_TRIMESTRE,
  SEUIL_HAUT,
  table,
  TRIMESTRES,
  vues,
  type EtatFacture,
  type FactureVue,
  type FiltreEtat,
} from "@/lib/apurementAutorisations";
import { cn } from "@/lib/utils";
import { useSocieteById, useSocietes } from "@/store/data";
import type { ApurementRecord, Quarter } from "@/types/apurement";
import { EnteteModule, type TotalEntete } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { DeclarationBande } from "./DeclarationBande";
import { Dossier, type Onglet } from "./Dossier";
import { FicheFacture } from "./FicheFacture";
import { ImportAchats } from "./ImportAchats";
import { SaisieFacture, type AchatStock } from "./SaisieFacture";
import { annee0, trimestre0, useDossierApurement, type Ctx } from "./donnees";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./autorisations.css";

const REGISTRES: Record<string, Onglet> = { autorisations: "autorisations", bcs: "bcs", fournisseurs: "fournisseurs" };

/**
 * L'apurement TVA d'une société pour un trimestre, « les autorisations » (docs/apurement-autorisations.md) : une chemise par autorisation
 * avec la jauge de son plafond, ses BC en intercalaires et les factures du trimestre dessous ; « À affecter » d'abord. Une facture s'ouvre
 * sur place avec ce qui reste à régler et le geste qui le règle. La bande Déclaration dit où en est le trimestre et propose le geste suivant.
 * `integre` : dans le dossier du client.
 */
export function ApurementAutorisations({ integre = false }: { integre?: boolean }) {
  const { societeId = "", factureId, bcId, declarationId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const societe = useSocieteById(societeId);
  const toutes = useSocietes();
  const { canSeeSociete, canManageCollaborateurs, lectureSeule } = usePermissions();
  const autres = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => a.raisonSociale.localeCompare(b.raisonSociale, "fr")), [toutes, canSeeSociete]);
  const nom = societe?.raisonSociale ?? "Société";

  const annee = Number(params.get("annee")) || annee0();
  const trimestre = (TRIMESTRES.includes(params.get("trimestre") as Quarter) ? params.get("trimestre") : trimestre0()) as Quarter;
  const periode = (a: number, t: Quarter) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.set("annee", String(a));
        n.set("trimestre", t);
        return n;
      },
      { replace: true },
    );

  const { refs, factures, controles, plafonds, charge, erreur, recharger } = useDossierApurement(societeId, annee, trimestre);

  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<FiltreEtat>(null);
  const [ouverte, setOuverte] = useState<string | null>(factureId ?? params.get("facture"));
  const [edition, setEdition] = useState<string | null>(null);
  const [nouveau, setNouveau] = useState<{ bcId?: string; stock?: AchatStock } | null>(null);
  const [importer, setImporter] = useState(location.pathname.endsWith("/imports"));
  const [dossier, setDossier] = useState<{ onglet: Onglet; ouvert?: string | null } | null>(() =>
    bcId ? { onglet: "bcs", ouvert: bcId } : params.get("vue") === "registre" && REGISTRES[params.get("registre") ?? ""] ? { onglet: REGISTRES[params.get("registre") ?? ""] } : null,
  );
  const [version, setVersion] = useState<string | null>(declarationId ?? params.get("declaration"));
  const haut = useRef<HTMLDivElement>(null);
  const deplie = useRef(false);

  // Lien profond vers une facture sans trimestre : on le lit sur la facture.
  useEffect(() => {
    const id = factureId ?? params.get("facture");
    if (!id || params.get("annee")) return;
    let vivant = true;
    api.get<ApurementRecord>(`/apurement/factures/${id}`).then(
      (f) => vivant && f.annee && f.trimestre && periode(f.annee, f.trimestre),
      () => undefined,
    );
    return () => {
      vivant = false;
    };
    // Lecture unique à l'arrivée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Arrivée depuis Stock (« Voir dans l'apurement TVA ») : la facture déjà liée à cet achat s'ouvre ; sinon la saisie, préremplie avec l'achat.
  const stockId = params.get("stockId");
  const stockVu = useRef<string | null>(null);
  useEffect(() => {
    if (!stockId || !societeId || !charge || stockVu.current === stockId) return;
    stockVu.current = stockId;
    const liee = factures.find((f) => f.stockMouvementId === stockId);
    if (liee) {
      setOuverte(liee.id);
      deplie.current = false;
      return;
    }
    api.get<AchatStock>(`/apurement/stock/${stockId}`).then(
      (s) => {
        setEdition(null);
        setNouveau({ stock: s });
      },
      () => undefined,
    );
  }, [stockId, societeId, charge, factures]);

  // Une facture ouverte par lien se montre au milieu de l'écran, une fois la table posée.
  useEffect(() => {
    if (!charge || !ouverte || deplie.current) return;
    deplie.current = true;
    requestAnimationFrame(() => document.getElementById(`ap-f-${ouverte}`)?.scrollIntoView({ block: "center" }));
  }, [charge, ouverte]);

  const toutesVues = useMemo(() => vues(factures, refs, controles), [factures, refs, controles]);
  const autorisationsMap = useMemo(() => new Map(refs.autorisations.map((a) => [a.id, a])), [refs.autorisations]);
  const filtrant = Boolean(q.trim() || filtre);
  const visibles = useMemo(() => toutesVues.filter((v) => garde(v, q, filtre, autorisationsMap) || v.f.id === edition), [toutesVues, q, filtre, autorisationsMap, edition]);
  const { aAffecter, chemises } = useMemo(() => table(visibles, refs, plafonds, filtrant), [visibles, refs, plafonds, filtrant]);
  const cpt = useMemo(() => compteurs(toutesVues), [toutesVues]);
  const vide = charge && !erreur && factures.length === 0 && refs.autorisations.length === 0 && refs.bcs.length === 0;

  const ctx: Ctx = {
    societeId,
    refs,
    manager: canManageCollaborateurs,
    recharger,
    ouvrirDossier: (onglet, id) => {
      setDossier({ onglet, ouvert: id });
      requestAnimationFrame(() => haut.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
    },
  };

  const choisirFiltre = (e: EtatFacture) => setFiltre((v) => (v === e ? null : e));
  const toutAfficher = () => (setQ(""), setFiltre(null));
  const ouvrirNouveau = (bc?: string) => {
    setEdition(null);
    setNouveau({ bcId: bc });
  };
  const apresSaisie = (f: ApurementRecord) => {
    setNouveau(null);
    setEdition(null);
    setOuverte(f.id);
    if (stockId)
      setParams(
        (p) => {
          const n = new URLSearchParams(p);
          n.delete("stockId");
          n.delete("vue");
          n.delete("registre");
          return n;
        },
        { replace: true },
      );
    if (f.annee && f.trimestre && (f.annee !== annee || f.trimestre !== trimestre)) periode(f.annee, f.trimestre);
    else void recharger();
  };
  const ouvrirFacture = (id: string, a: number, t: Quarter) => {
    setDossier(null);
    setOuverte(id);
    deplie.current = false;
    if (a !== annee || t !== trimestre) periode(a, t);
  };

  const phrase = "Une chemise par autorisation, ses bons de commande en intercalaires, les factures du trimestre dessous. Une facture s'ouvre sur ce qu'il reste à régler.";
  const totaux: TotalEntete[] = vide
    ? []
    : [
        { cle: "corriger", valeur: cpt.corriger, libelle: "à corriger", alerte: cpt.corriger > 0, actif: filtre === "corriger", onChoisir: () => choisirFiltre("corriger") },
        { cle: "revoir", valeur: cpt.revoir, libelle: "à faire revoir", actif: filtre === "revoir", onChoisir: () => choisirFiltre("revoir") },
        { cle: "pretes", valeur: cpt.pretes, libelle: cpt.pretes > 1 ? "prêtes" : "prête", actif: filtre === "prete", onChoisir: () => choisirFiltre("prete") },
        { cle: "tva", valeur: montant(cpt.tva), libelle: "TND de TVA suspendue" },
      ];

  const sombre = !integre;
  const choixPeriode = (
    <div className={cn("ap-periode", sombre && "is-sombre")} data-tour="apurement-periode">
      <button type="button" className={sombre ? "efq-lien-sombre" : "efq-lien"} aria-label={`Année ${annee - 1}`} onClick={() => periode(annee - 1, trimestre)}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <span>{annee}</span>
      <button type="button" className={sombre ? "efq-lien-sombre" : "efq-lien"} aria-label={`Année ${annee + 1}`} onClick={() => periode(annee + 1, trimestre)}>
        <ChevronRight aria-hidden="true" />
      </button>
      <div className={cn("ef2-choix", sombre && "is-sombre")} role="group" aria-label="Trimestre">
        {TRIMESTRES.map((t) => (
          <button key={t} type="button" aria-pressed={t === trimestre} onClick={() => periode(annee, t)}>
            {t}
          </button>
        ))}
      </div>
    </div>
  );
  const outils = (
    <>
      {choixPeriode}
      {factures.length > 0 && (
        <label className={integre ? "ef5-cherche-sombre" : "tt-recherche"}>
          <Search aria-hidden="true" />
          <span className="sr-only">Chercher une facture</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Facture, fournisseur, BC" />
        </label>
      )}
      {filtrant && (
        <button type="button" className={integre ? "efq-lien" : "efq-lien-sombre"} onClick={toutAfficher}>
          Tout afficher
        </button>
      )}
    </>
  );

  const bouton = integre ? "efq-b is-petit" : "em-b";
  const ouvrirOnglet = (onglet: Onglet) => () => setDossier({ onglet });
  const actions = (
    <>
      <MenuEtats
        libelle="Dossier de la société"
        texte="Dossier"
        icone={FolderOpen}
        classe={bouton}
        choix={[
          { libelle: "Autorisations", icone: FileStack, onChoisir: ouvrirOnglet("autorisations") },
          { libelle: "Bons de commande", icone: Receipt, onChoisir: ouvrirOnglet("bcs") },
          { libelle: "Fournisseurs", icone: Truck, onChoisir: ouvrirOnglet("fournisseurs") },
          { libelle: "Profil fiscal déclarant", icone: IdCard, onChoisir: ouvrirOnglet("profil") },
          { libelle: "Rappel du trimestre", icone: BellRing, onChoisir: ouvrirOnglet("rappels") },
          { libelle: "Guide du module", icone: BookOpen, onChoisir: ouvrirOnglet("guide") },
        ]}
      />
      {!lectureSeule && (
        <button type="button" className={bouton} onClick={() => setImporter(true)} data-tour="apurement-import">
          <Upload aria-hidden="true" />
          Importer des achats
        </button>
      )}
      {!lectureSeule && (
        <button type="button" data-tour="page-primary-action" className={cn(bouton, "is-plein")} onClick={() => ouvrirNouveau()}>
          <Plus aria-hidden="true" />
          Ajouter une facture
        </button>
      )}
    </>
  );

  const saisie = (props: { f?: ApurementRecord; bcInitial?: ApurementRecord; stock?: AchatStock | null; onFermer: () => void }) => (
    <SaisieFacture ctx={ctx} annee={annee} trimestre={trimestre} onEnregistre={apresSaisie} {...props} />
  );

  const ligne = (v: FactureVue) => {
    const { f } = v;
    const ouv = ouverte === f.id;
    const e = ETATS[v.etat];
    const reste = v.controles.filter((c) => c.severity === "blocage" || !c.ack).length;
    if (edition === f.id)
      return (
        <li key={f.id} id={`ap-f-${f.id}`} className="ap-ligne is-edition">
          {saisie({ f, onFermer: () => setEdition(null) })}
        </li>
      );
    return (
      <li key={f.id} id={`ap-f-${f.id}`} className={cn("ap-ligne", `is-${v.etat}`, ouv && "is-ouvert")}>
        <div className="ap-ligne__tete">
          <span className="ap-ligne__date" title={dateFacture(f)}>{f.datePrecision === "day" && f.dateFacture ? jour(f.dateFacture) : f.dateBrute || "date ?"}</span>
          <span className="ap-ligne__qui">
            <h4>
              <button type="button" aria-expanded={ouv} aria-controls={`ap-fiche-${f.id}`} onClick={() => setOuverte(ouv ? null : f.id)}>
                {f.numeroFacture}
              </button>
            </h4>
            <small>{v.fournisseur?.raisonSociale ?? "Fournisseur inconnu"}</small>
          </span>
          <span className="ap-mt">
            {montant(f.montantHtMillimes)}
            <small>HT</small>
          </span>
          <span className="ap-mt is-tva">
            {montant(f.tvaSuspendueMillimes)}
            <small>TVA</small>
          </span>
          <span className="ap-ligne__etat">
            <span className={cn("efq-ton", e.ton)}>{e.libelle}</span>
            {reste > 0 && <small>{reste === 1 ? "1 point" : `${reste} points`}</small>}
          </span>
          <ChevronDown aria-hidden="true" className="ap-fleche" />
        </div>
        {ouv && (
          <div id={`ap-fiche-${f.id}`}>
            <FicheFacture vue={v} ctx={ctx} onModifier={() => (setNouveau(null), setEdition(f.id))} />
          </div>
        )}
      </li>
    );
  };

  const nouveauSur = (bc?: string) => nouveau && !nouveau.stock && nouveau.bcId === bc;

  return (
    <div className={cn(!integre && "tt", "ef bq ap", integre && "is-integre")}>
      <div className={cn(!integre && "tt__large")}>
        {!integre && <CoinEtats retour={{ libelle: "Apurement", to: `/apurement?annee=${annee}&trimestre=${trimestre}` }} />}
        {integre ? (
          <>
            <header className="efu-tete is-integre" data-tour="page-identity">
              <div>
                <h3 className="ef-titre-integre">Apurement TVA</h3>
                <p>{phrase}</p>
              </div>
              <span className="efu-tete__actions">{actions}</span>
            </header>
            <div className="ef5-filtres" data-tour="apurement-filtres">
              {totaux
                .filter((t) => t.onChoisir && t.valeur)
                .map((t) => (
                  <button key={t.cle} type="button" className="efq-b is-petit" aria-pressed={t.actif ?? undefined} onClick={t.onChoisir}>
                    {t.valeur} {t.libelle}
                  </button>
                ))}
              {outils}
            </div>
          </>
        ) : (
          <EnteteModule
            dataTour="page-identity"
            surtitre={`${societe?.code ? `${societe.code}, ` : ""}achats en suspension de TVA, ${MOIS_TRIMESTRE[trimestre]} ${annee}`}
            titre={
              autres.length > 1 ? (
                <MenuEtats
                  libelle="Changer de société"
                  texte={nom}
                  icone={ChevronDown}
                  inverse
                  choix={autres.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : ArrowRight, onChoisir: () => navigate(`/apurement/${s.id}?annee=${annee}&trimestre=${trimestre}`) }))}
                />
              ) : (
                nom
              )
            }
            titreReplie={`${nom}, ${trimestre} ${annee}`}
            phrase={phrase}
            libelleTotaux={`Les factures du ${trimestre} ${annee}`}
            chargement={!charge}
            totaux={totaux}
            tours={{ outils: "apurement-filtres", actions: "apurement-actions" }}
            outils={outils}
            actions={actions}
          />
        )}

        <div ref={haut} className="ap-haut" />
        {dossier && (
          <Dossier
            ctx={ctx}
            plafonds={plafonds}
            annee={annee}
            trimestre={trimestre}
            onglet={dossier.onglet}
            ouvert={dossier.ouvert}
            onOnglet={(o) => setDossier({ onglet: o })}
            onFermer={() => setDossier(null)}
            onFacture={ouvrirFacture}
          />
        )}

        {!charge ? (
          <p className={cn("bq-attente", !integre && "is-sombre")}>Les autorisations arrivent sur la table…</p>
        ) : erreur ? (
          <div className="ef5-rien">
            <p role="alert">{erreur}</p>
            <button type="button" className="efq-b is-petit" onClick={() => void recharger()}>
              Réessayer
            </button>
          </div>
        ) : (
          <>
            <DeclarationBande
              ctx={ctx}
              annee={annee}
              trimestre={trimestre}
              aCorriger={cpt.corriger}
              aRevoir={cpt.revoir}
              declarationId={version ?? undefined}
              onVersion={setVersion}
            />

            {vide && !nouveau ? (
              <div className="bq-vide">
                <FileStack aria-hidden="true" />
                <h2>Rien encore pour {nom}</h2>
                <p>Saisissez une facture d'achat en suspension, ou importez le fichier du trimestre : chaque autorisation devient une chemise, chaque bon de commande un intercalaire.</p>
                {!lectureSeule && (
                  <span className="ap-vide__gestes">
                    <button type="button" className="efq-b" onClick={() => setImporter(true)}>
                      <Upload aria-hidden="true" />
                      Importer des achats
                    </button>
                    <button type="button" className="efq-b is-plein" onClick={() => ouvrirNouveau()}>
                      <Plus aria-hidden="true" />
                      Ajouter une facture
                    </button>
                  </span>
                )}
              </div>
            ) : (
              <div className="ap-table" data-tour="apurement-table">
                {nouveau && (nouveau.stock || !nouveau.bcId) && (
                  <section className="ap-chemise is-nouveau" aria-label="Nouvelle facture">
                    <ol className="ap-lignes">
                      <li className="ap-ligne is-edition">{saisie({ stock: nouveau.stock ?? null, onFermer: () => setNouveau(null) })}</li>
                    </ol>
                  </section>
                )}

                {filtrant && aAffecter.length === 0 && chemises.every((c) => c.intercalaires.length === 0) && (
                  <div className="ef5-rien">
                    <p>Aucune facture ne répond à ces filtres.</p>
                    <button type="button" className="efq-b is-petit" onClick={toutAfficher}>
                      Tout afficher
                    </button>
                  </div>
                )}

                {aAffecter.length > 0 && (
                  <section className="ap-chemise is-affecter" aria-labelledby="ap-ch-affecter">
                    <header className="ap-chemise__couv">
                      <div>
                        <h2 id="ap-ch-affecter">À affecter</h2>
                        <small>
                          {aAffecter.length} facture{aAffecter.length > 1 ? "s" : ""} sans bon de commande : rattachez chacune à son BC pour qu'elle compte sur une autorisation.
                        </small>
                      </div>
                    </header>
                    <ol className="ap-lignes">{aAffecter.map(ligne)}</ol>
                  </section>
                )}

                {chemises.map((c, i) => {
                  const a = c.autorisation;
                  const validite = a.dateDebut || a.dateFin ? `valable ${a.dateDebut ? `du ${jour(a.dateDebut)} ` : ""}${a.dateFin ? `au ${jour(a.dateFin)}` : ""}` : "validité non renseignée";
                  return (
                    <section key={a.id || "inconnue"} className={cn("ap-chemise", (a.statutInterne === "fermee" || a.statutInterne === "annulee") && "is-close")} aria-labelledby={`ap-ch-${i}`}>
                      <header className="ap-chemise__couv">
                        <div>
                          <h2 id={`ap-ch-${i}`}>{a.id ? `Autorisation ${a.numero}` : a.numero}</h2>
                          <small>
                            {a.id ? validite : "Des bons de commande renvoient à une autorisation introuvable."}
                            {a.statutInterne === "annulee" ? ", annulée" : a.statutInterne === "fermee" ? ", fermée" : a.statutInterne === "brouillon" ? ", à compléter" : ""}
                          </small>
                        </div>
                        {a.id && (
                          <div className="ap-plafond">
                            {c.pctHt != null ? (
                              <>
                                <p>
                                  <b>{c.pctHt} %</b> du plafond HT consommé
                                  <small>
                                    {montant(c.consommeHt)} sur {montant(a.plafondHtMillimes)}
                                  </small>
                                </p>
                                <span className="ap-plafond__barre" role="img" aria-label={`${c.pctHt} % du plafond HT consommé`}>
                                  <span className={cn(c.pctHt >= SEUIL_HAUT && "is-haut")} style={{ width: `${Math.min(c.pctHt, 100)}%` }} />
                                </span>
                                {c.pctTva != null && <small className={cn(c.pctTva >= SEUIL_HAUT && "is-haut")}>TVA : {c.pctTva} % du plafond</small>}
                              </>
                            ) : (
                              <button type="button" className="efq-lien" onClick={() => ctx.ouvrirDossier("autorisations", a.id)}>
                                Plafond à renseigner
                              </button>
                            )}
                          </div>
                        )}
                      </header>
                      {c.intercalaires.map((it) => (
                        <div key={it.bc.id} className="ap-bc">
                          <p className="ap-bc__onglet">
                            <span>{it.bc.numero}</span>
                            <small>
                              {it.fournisseur?.raisonSociale ?? "fournisseur inconnu"}
                              {it.bc.dateBc ? `, du ${jour(it.bc.dateBc)}` : ", non daté"}
                            </small>
                          </p>
                          <ol className="ap-lignes">
                            {it.factures.map(ligne)}
                            {nouveauSur(it.bc.id) && <li className="ap-ligne is-edition">{saisie({ bcInitial: it.bc, onFermer: () => setNouveau(null) })}</li>}
                          </ol>
                          {!lectureSeule && !nouveauSur(it.bc.id) && (
                            <button type="button" className="ap-ajout" onClick={() => ouvrirNouveau(it.bc.id)}>
                              <Plus aria-hidden="true" />
                              Facture suivante sur {it.bc.numero}
                            </button>
                          )}
                        </div>
                      ))}
                      {c.bcsSansFacture.length > 0 && (
                        <p className="ap-bc__vide">
                          {c.intercalaires.length ? "Aussi " : ""}
                          {c.bcsSansFacture.length} BC sans facture ce trimestre :{" "}
                          {c.bcsSansFacture.slice(0, 6).map((b, j) => (
                            <span key={b.id}>
                              {j > 0 && ", "}
                              {lectureSeule ? (
                                b.numero
                              ) : (
                                <button type="button" className="efq-lien" onClick={() => ouvrirNouveau(b.id)} aria-label={`Ajouter une facture sur ${b.numero}`}>
                                  {b.numero}
                                </button>
                              )}
                            </span>
                          ))}
                          {c.bcsSansFacture.length > 6 && `, et ${c.bcsSansFacture.length - 6} autres`}
                        </p>
                      )}
                      {c.bcsSansFacture.map(
                        (b) =>
                          nouveauSur(b.id) && (
                            <div key={b.id} className="ap-bc">
                              <p className="ap-bc__onglet">
                                <span>{b.numero}</span>
                              </p>
                              <ol className="ap-lignes">
                                <li className="ap-ligne is-edition">{saisie({ bcInitial: b, onFermer: () => setNouveau(null) })}</li>
                              </ol>
                            </div>
                          ),
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {importer && (
        <ImportAchats
          societeId={societeId}
          societeNom={nom}
          annee={annee}
          trimestre={trimestre}
          bcs={refs.bcs}
          onFermer={() => {
            setImporter(false);
            if (location.pathname.endsWith("/imports")) navigate(`/apurement/${societeId}?annee=${annee}&trimestre=${trimestre}`, { replace: true });
          }}
          onImporte={() => void recharger()}
        />
      )}
    </div>
  );
}
