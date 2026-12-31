import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, ArrowRight, Check, ChevronDown, CircleDollarSign, Plus, Search } from "lucide-react";
import { api } from "@/lib/api";
import { effectifs, fichesAffichees, soldeDuParDevise, type FiltreFiches } from "@/lib/suiviDeviseListe";
import { etatSolde, exercicesDe, montantDevise } from "@/lib/suiviDeviseReleve";
import { cn, formatDate } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteById, useSocietes } from "@/store/data";
import { useSuiviDevise, type SuiviDeviseResume } from "@/store/suiviDevise";
import type { AlerteCoherence, SuiviDeviseSansFacture, SuiviDeviseStockClient } from "@/types";
import { CoinEtats, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Fiche } from "./Fiche";
import { SaisieFiche, type FicheInput } from "./Saisies";
import { useEcran } from "./ecran";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./devise.css";
import { parCodeClient } from "@/lib/societes/ordre";

const GRAVITE = { erreur: { libelle: "Incohérence", ton: "is-rouge" }, attention: { libelle: "À traiter", ton: "is-ambre" }, info: { libelle: "À savoir", ton: "is-gris" } } as const;

/** Ce qui ne tombe pas juste entre la banque et le suivi client devise ; chaque point mène à l'écran où le corriger. */
function Coherence({ alertes }: { alertes: AlerteCoherence[] }) {
  const [ouvert, setOuvert] = useState(false);
  const erreurs = alertes.filter((a) => a.gravite === "erreur").length;
  return (
    <section className="bq-coherence sd-coherence" aria-label="Cohérence avec les autres modules">
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        <AlertTriangle aria-hidden="true" />
        <span>
          <b>
            {alertes.length} point{alertes.length > 1 ? "s" : ""} de cohérence avec la banque
          </b>
          {erreurs > 0 && (
            <small>
              , dont {erreurs} incohérence{erreurs > 1 ? "s" : ""}
            </small>
          )}
        </span>
        <ChevronDown className="bq-fleche" aria-hidden="true" />
      </button>
      {ouvert && (
        <ul>
          {alertes.slice(0, 50).map((a, i) => (
            <li key={`${a.code}-${i}`}>
              <span className={cn("efq-ton", GRAVITE[a.gravite].ton)}>{GRAVITE[a.gravite].libelle}</span>
              <span>{a.message}</span>
              <Link className="efq-lien" to={a.lien.route}>
                {a.lien.libelle}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const compact = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
/** La fiche dont le nom ressemble au nom tapé dans le stock (« AGRIMACH » et « AGRI MACHINES ») : proposée en premier. */
function suggestion(client: string, fiches: SuiviDeviseResume[]) {
  const a = compact(client);
  if (a.length < 4) return undefined;
  return fiches.find((f) => {
    const b = compact(f.client);
    const [court, long] = a.length <= b.length ? [a, b] : [b, a];
    return court.length >= 4 && long.startsWith(court);
  });
}

/** Le n° de facture de vente, saisi sur place : il s'écrit dans le lot du stock, et la vente rejoint seule la fiche du client. */
function NumeroVente({ mouvementId, client, onEnregistre }: { mouvementId: string; client: string; onEnregistre: () => void }) {
  const [n, setN] = useState("");
  const [envoi, setEnvoi] = useState(false);
  async function enregistrer() {
    if (!n.trim()) return;
    setEnvoi(true);
    try {
      await api.patch(`/stock/mouvements/${mouvementId}`, { venteNumFacture: n.trim() });
      toast.success(`Facture ${n.trim()} enregistrée : la vente rejoint la fiche de ${client}`);
      onEnregistre();
    } catch {
      toast.error("Le n° n'a pas pu être enregistré.");
    } finally {
      setEnvoi(false);
    }
  }
  return (
    <form
      className="sd-numero"
      onSubmit={(e) => {
        e.preventDefault();
        void enregistrer();
      }}
    >
      <input aria-label={`N° de facture de vente pour ${client}`} placeholder="N° de facture" value={n} onChange={(e) => setN(e.target.value)} />
      <button type="submit" className="efq-b is-petit is-plein" disabled={envoi || !n.trim()}>
        {envoi ? "Un instant…" : "Enregistrer"}
      </button>
    </form>
  );
}

/**
 * Le suivi client devise d'une société, « le relevé » (docs/suivi-devise-releve.md) : une fiche par client, exercice et devise, avec son
 * solde ; la fiche choisie s'ouvre sur son écran, le relevé de compte du client.
 */
export function ReleveDevise() {
  const { societeId = "", suiviId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const societe = useSocieteById(societeId);
  const toutes = useSocietes();
  const { lectureSeule, canSeeSociete } = usePermissions();
  const autres = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => parCodeClient(a, b)), [toutes, canSeeSociete]);
  const nom = societe?.raisonSociale ?? "Société";
  const base = `/suivi-devise/${societeId}`;

  const list = useSuiviDevise((s) => s.list);
  const fetchList = useSuiviDevise((s) => s.fetchList);
  const clearList = useSuiviDevise((s) => s.clearList);
  const current = useSuiviDevise((s) => s.current);
  const loadingCurrent = useSuiviDevise((s) => s.loadingCurrent);
  const fetchOne = useSuiviDevise((s) => s.fetchOne);
  const clearCurrent = useSuiviDevise((s) => s.clearCurrent);
  const create = useSuiviDevise((s) => s.create);
  const fetchStockClients = useSuiviDevise((s) => s.fetchStockClients);
  const fetchStockVentes = useSuiviDevise((s) => s.fetchStockVentes);
  const reprendreDuStock = useSuiviDevise((s) => s.reprendreDuStock);
  const fetchSansFacture = useSuiviDevise((s) => s.fetchSansFacture);
  const rattacherClient = useSuiviDevise((s) => s.rattacherClient);

  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState(false);
  const [tour, setTour] = useState(0);
  const [filtre, setFiltre] = useState<FiltreFiches>("toutes");
  const [exercice, setExercice] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [clientsStock, setClientsStock] = useState<SuiviDeviseStockClient[]>([]);
  const [creation, setCreation] = useState<string | null>(null);
  const [sansFacture, setSansFacture] = useState<SuiviDeviseSansFacture[]>([]);
  const [rafraichir, setRafraichir] = useState(0);
  const [alertes, setAlertes] = useState<AlerteCoherence[]>([]);
  const { params, aller, fermer: revenir } = useEcran();
  const nouvelle = params.get("saisie") === "nouvelle" && !suiviId;
  const ouvrirNouvelle = () => aller({ saisie: "nouvelle" });
  const [encaissement, setEncaissement] = useState<string | null>((location.state as { encaissementId?: string } | null)?.encaissementId ?? null);

  useEffect(() => {
    let vivant = true;
    setCharge(false);
    setErreur(false);
    fetchList(societeId).then(
      () => vivant && setCharge(true),
      () => vivant && (setErreur(true), setCharge(true)),
    );
    return () => {
      vivant = false;
      clearList();
    };
  }, [societeId, fetchList, clearList, tour]);

  // La fiche ouverte vient de l'adresse : /suivi-devise/:societeId/:suiviId.
  useEffect(() => {
    if (!suiviId) return;
    void fetchOne(suiviId).catch(() => undefined);
    return () => clearCurrent();
  }, [suiviId, fetchOne, clearCurrent]);

  useEffect(() => {
    let actuel = true;
    fetchStockClients(societeId)
      .then((c) => actuel && setClientsStock(c))
      .catch(() => actuel && setClientsStock([]));
    fetchSansFacture(societeId)
      .then((v) => actuel && setSansFacture(v))
      .catch(() => actuel && setSansFacture([]));
    return () => {
      actuel = false;
    };
  }, [societeId, list.length, rafraichir, fetchStockClients, fetchSansFacture]);

  // Cohérence avec la banque : une seule lecture pour la société ; une facture sur-réglée ne se montre qu'avec sa fiche ouverte.
  useEffect(() => {
    let actuel = true;
    setAlertes([]);
    api.get<{ alertes: AlerteCoherence[] }>(`/banque/coherence?societeId=${societeId}`).then(
      (r) => actuel && setAlertes(r.alertes.filter((a) => a.modules.includes("devise"))),
      () => undefined, // pas de droit (compte de société) ou serveur indisponible : pas de bandeau
    );
    return () => {
      actuel = false;
    };
  }, [societeId]);
  const alertesVues = alertes.filter((a) => a.code !== "facture_surreglee" || (suiviId && a.lien.route.endsWith(`/${suiviId}`)));

  // Arrivée depuis le suivi bancaire : l'état de navigation est lu une fois.
  useEffect(() => {
    if ((location.state as { encaissementId?: string } | null)?.encaissementId) navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
    // Lecture unique à l'arrivée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const encaissementVu = useCallback(() => setEncaissement(null), []);

  const exercices = useMemo(() => exercicesDe(list), [list]);
  const dansExercice = useMemo(() => (exercice ? list.filter((f) => f.exercice === exercice) : list), [list, exercice]);
  const nombres = useMemo(() => effectifs(dansExercice), [dansExercice]);
  const dus = useMemo(() => soldeDuParDevise(dansExercice), [dansExercice]);
  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    return fichesAffichees(dansExercice, filtre, "").filter((f) => !t || [f.client, f.exercice, f.devise].some((v) => (v || "").toLowerCase().includes(t)));
  }, [dansExercice, filtre, q]);

  const basculer = (f: FiltreFiches) => setFiltre((v) => (v === f ? "toutes" : f));
  const ouvrir = (id: string) => navigate(`${base}/${id}`, { state: { sd: true } });

  async function creer(v: FicheInput) {
    const f = await create({ societeId, ...v });
    toast.success(`Fiche ${f.client} créée`);
    // La saisie laisse sa place à la fiche : la flèche du haut revient à la liste.
    navigate(`${base}/${f.id}`, { replace: true, state: { sd: true } });
  }
  const cleStock = (c: SuiviDeviseStockClient) => `${c.client}|${c.devise}|${c.exercice}`;
  /** Crée la fiche d'un client du stock et reprend d'un coup toutes ses ventes. */
  async function creerDepuisStock(c: SuiviDeviseStockClient) {
    setCreation(cleStock(c));
    try {
      const f = await create({ societeId, client: c.client, exercice: c.exercice, devise: c.devise });
      const ventes = await fetchStockVentes(f.id);
      if (ventes.length > 0) await reprendreDuStock(f.id, ventes.map((v) => v.mouvementId));
      toast.success(`Fiche ${f.client} créée, ${ventes.length} vente${ventes.length > 1 ? "s" : ""} reprise${ventes.length > 1 ? "s" : ""} du stock`);
      ouvrir(f.id);
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setCreation(null);
    }
  }

  /** Fiches auxquelles un nom de client du stock peut se rattacher : même devise, une par client (celle de l'exercice, sinon la plus récente). */
  function fichesPour(c: SuiviDeviseStockClient) {
    const parClient = new Map<string, SuiviDeviseResume>();
    for (const f of list) {
      if (f.devise !== c.devise) continue;
      const deja = parClient.get(f.client);
      if (!deja || f.exercice === c.exercice || (deja.exercice !== c.exercice && f.exercice > deja.exercice)) parClient.set(f.client, f);
    }
    return [...parClient.values()].sort((a, b) => a.client.localeCompare(b.client, "fr"));
  }
  /** Le nom tapé dans le stock désigne un client qui a déjà sa fiche : ses ventes y vont, maintenant et ensuite. */
  async function rattacher(c: SuiviDeviseStockClient, suiviId: string) {
    const f = list.find((x) => x.id === suiviId);
    if (!f) return;
    setCreation(cleStock(c));
    try {
      const n = await rattacherClient(suiviId, c.client);
      toast.success(`« ${c.client} » rattaché à ${f.client}${n > 0 ? `, ${n} vente${n > 1 ? "s" : ""} reprise${n > 1 ? "s" : ""}` : ""}`);
      setTour((t) => t + 1);
      setRafraichir((t) => t + 1);
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setCreation(null);
    }
  }

  /** Le n° saisi : la vente rejoint seule la fiche du client (rattachement côté serveur) ; la liste et le plateau se relisent. */
  const numeroEnregistre = useCallback(() => {
    setTour((t) => t + 1);
    setRafraichir((t) => t + 1);
  }, []);

  const vide = charge && !erreur && list.length === 0;

  const points = [
    ...clientsStock.map((c) => {
      const fiches = fichesPour(c);
      const propose = suggestion(c.client, fiches);
      const autres = fiches.filter((f) => f.id !== propose?.id);
      const occupe = creation !== null;
      return {
        cle: `c-${cleStock(c)}`,
        quoi: c.client,
        detail: `${c.nbFactures} vente${c.nbFactures > 1 ? "s" : ""} du stock, ${montantDevise(c.montantTotal, c.devise)} ${c.devise} ${c.exercice} : ${propose ? `est-ce ${propose.client} ?` : "pas encore de fiche."}`,
        actions: lectureSeule ? undefined : (
          <>
            {propose && (
              <button type="button" className="efq-b is-petit is-plein" disabled={occupe} onClick={() => void rattacher(c, propose.id)}>
                {creation === cleStock(c) ? "Un instant…" : "Oui, rattacher"}
              </button>
            )}
            {autres.length > 0 && (
              <select className="sd-rattacher" aria-label={`Rattacher ${c.client} à la fiche d'un client`} value="" disabled={occupe} onChange={(e) => e.target.value && void rattacher(c, e.target.value)}>
                <option value="">{propose ? "Autre client…" : "Rattacher à la fiche de…"}</option>
                {autres.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.client}
                  </option>
                ))}
              </select>
            )}
            <button type="button" className={cn("efq-b is-petit", propose ? "is-clair" : "is-plein")} disabled={occupe} onClick={() => void creerDepuisStock(c)}>
              {!propose && creation === cleStock(c) ? "Un instant…" : propose ? "Nouvelle fiche" : "Créer la fiche"}
            </button>
          </>
        ),
      };
    }),
    ...sansFacture.map((v) => ({
      cle: `v-${v.mouvementId}`,
      quoi: v.client,
      detail: `${[v.designationProduit, v.dateVente ? `vente du ${formatDate(v.dateVente)}` : "", v.montantTotal > 0 ? `${montantDevise(v.montantTotal, v.devise)} ${v.devise}` : ""].filter(Boolean).join(", ")} : sans n° de facture de vente, elle n'entre pas encore dans la fiche du client.`,
      actions: (
        <>
          {!lectureSeule && <NumeroVente mouvementId={v.mouvementId} client={v.client} onEnregistre={numeroEnregistre} />}
          <Link className="efq-lien" to={`/stock/${societeId}`} state={{ ouvrirLot: v.mouvementId }}>
            Voir le lot
          </Link>
        </>
      ),
    })),
  ];

  const coherence = alertesVues.length > 0 && <Coherence alertes={alertesVues} />;
  const rangee = (f: SuiviDeviseResume) => {
    const e = etatSolde(f.solde);
    const nb = f.nbFactures ?? 0;
    return (
      <li key={f.id} className="sd-li">
        <span className="sd-li__qui">
          <b>{f.client}</b>
          <small>
            {f.devise} · {f.exercice || "–"}
          </small>
        </span>
        <span className={cn("sd-etat", `is-${e}`)}>{e === "solde" ? "Soldée" : e === "du" ? "À encaisser" : "En avoir"}</span>
        <span className="sd-li__sous">
          {nb === 0 ? "Aucune facture" : `${nb} facture${nb > 1 ? "s" : ""}`}
          {f.dernierReglement ? ` · réglé le ${formatDate(f.dernierReglement)}` : ""}
          {(f.stockAReprendre ?? 0) > 0 && <span className="efq-ton is-ambre">{f.stockAReprendre} à reprendre</span>}
        </span>
        <span className="sd-li__mt">
          {montantDevise(Math.abs(f.solde), f.devise)} <small>{f.devise}</small>
        </span>
        <button type="button" className="efq-b is-petit sd-li__ouvrir" aria-label={`Ouvrir ${f.client}`} onClick={() => ouvrir(f.id)}>
          Ouvrir
        </button>
      </li>
    );
  };

  const ouverte = suiviId && current?.id === suiviId ? current : null;
  return (
    <div className="tt ef bq sd sd-sombre">
      <div className="tt__large">
        <CoinEtats retour={suiviId || nouvelle ? { libelle: nom, to: base } : { libelle: "Suivi devise", to: "/suivi-devise" }} />
        {suiviId ? (
          <>
            {coherence}
            {ouverte ? (
              <Fiche full={ouverte} societeId={societeId} societeNom={nom} lecture={lectureSeule} encaissementEntrant={encaissement} onEncaissementVu={encaissementVu} onSupprimee={() => navigate(base, { replace: true })} />
            ) : (
              <p className="sd-vide">{loadingCurrent ? "Le relevé arrive…" : "Cette fiche n'a pas pu être lue."}</p>
            )}
          </>
        ) : nouvelle && !lectureSeule ? (
          <SaisieFiche clientsStock={clientsStock} onFermer={() => revenir({ saisie: null })} onEnregistrer={creer} />
        ) : (
          <>
            <header className="sd-haut" data-tour="page-identity">
              <div className="sd-haut__titre">
                <h1>
                  {autres.length > 1 ? (
                    <MenuEtats
                      libelle="Changer de société"
                      texte={nom}
                      icone={ChevronDown}
                      inverse
                      classe="sd-titre-choix"
                      choix={autres.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : ArrowRight, onChoisir: () => navigate(`/suivi-devise/${s.id}`) }))}
                    />
                  ) : (
                    nom
                  )}
                </h1>
                <p>Suivi devise{societe?.code ? ` · ${societe.code}` : ""}</p>
              </div>
              {!lectureSeule && (
                <div className="sd-haut__gestes" data-tour="devise-actions">
                  <button type="button" data-tour="page-primary-action" className="efq-b is-plein" onClick={ouvrirNouvelle}>
                    <Plus aria-hidden="true" />
                    Nouvelle fiche
                  </button>
                </div>
              )}
            </header>

            {coherence}
            {charge && !erreur && (filtre === "toutes" || filtre === "stock") && points.length > 0 && (
              <section className="sd-carte sd-traiter" aria-label="À traiter" data-tour="devise-stock-clients">
                <ul>
                  {points.map((p) => (
                    <li key={p.cle}>
                      <p>
                        <b>{p.quoi}</b>
                        <span>{p.detail}</span>
                      </p>
                      {p.actions && <div className="sd-traiter__gestes">{p.actions}</div>}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {!charge ? (
              <p className="sd-vide">Les fiches clients arrivent…</p>
            ) : erreur ? (
              <div className="sd-vide">
                <p role="alert">Les fiches de {nom} n'ont pas pu être lues.</p>
                <button type="button" className="efq-b" onClick={() => setTour((n) => n + 1)}>
                  Réessayer
                </button>
              </div>
            ) : vide ? (
              <div className="sd-carte sd-vide">
                <CircleDollarSign aria-hidden="true" />
                <p>Aucune fiche client en devise.</p>
                {!lectureSeule && (
                  <button type="button" className="efq-b is-plein" onClick={ouvrirNouvelle}>
                    <Plus aria-hidden="true" />
                    Créer la première fiche
                  </button>
                )}
              </div>
            ) : (
              <div className="sd-carte">
                <div className="sd-barre" data-tour="page-recherche">
                  <div className="sd-filtres">
                    {exercices.length > 1 && (
                      <div className="ef2-choix" role="group" aria-label="Exercice">
                        <button type="button" aria-pressed={exercice === null} onClick={() => setExercice(null)}>
                          Tous
                        </button>
                        {exercices.map((x) => (
                          <button key={x} type="button" aria-pressed={exercice === x} onClick={() => setExercice(x)}>
                            {x}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="ef2-choix" role="group" aria-label="Fiches affichées">
                      {nombres.soldees > 0 && nombres.soldees < dansExercice.length && (
                        <>
                          <button type="button" aria-pressed={filtre === "du"} onClick={() => basculer("du")}>
                            À encaisser
                          </button>
                          <button type="button" aria-pressed={filtre === "soldees"} onClick={() => basculer("soldees")}>
                            Soldées
                          </button>
                        </>
                      )}
                      {nombres.stock > 0 && (
                        <button type="button" aria-pressed={filtre === "stock"} onClick={() => basculer("stock")}>
                          À reprendre du stock
                        </button>
                      )}
                    </div>
                  </div>
                  {dus.length > 0 && (
                    <p className="sd-dus">
                      Restant dû
                      {dus.map((d) => (
                        <b key={d.devise}>
                          {montantDevise(d.montant, d.devise)} <small>{d.devise}</small>
                        </b>
                      ))}
                    </p>
                  )}
                  <label className="sd-chercher">
                    <Search aria-hidden="true" />
                    <span className="sr-only">Chercher un client ou une devise</span>
                    <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Client, devise" />
                  </label>
                </div>
                {visibles.length === 0 ? (
                  <p className="sd-vide">Aucune fiche ne répond au filtre.</p>
                ) : (
                  <ol className="sd-liste" aria-label="Fiches clients" data-tour="devise-register">
                    {visibles.map(rangee)}
                  </ol>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
