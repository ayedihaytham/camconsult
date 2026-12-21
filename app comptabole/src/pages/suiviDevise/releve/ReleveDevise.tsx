import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, ArrowRight, Check, ChevronDown, CircleDollarSign, Package, Plus, Search } from "lucide-react";
import { api } from "@/lib/api";
import { effectifs, fichesAffichees, partSoldee, soldeDuParDevise, type FiltreFiches } from "@/lib/suiviDeviseListe";
import { etatSolde, exercicesDe, LIBELLE_SOLDE, montantDevise } from "@/lib/suiviDeviseReleve";
import { cn, formatDate } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteById, useSocietes } from "@/store/data";
import { useSuiviDevise, type SuiviDeviseResume } from "@/store/suiviDevise";
import type { AlerteCoherence, SuiviDeviseSansFacture, SuiviDeviseStockClient } from "@/types";
import { PlateauATraiter } from "@/components/layout/tapis/Plateau";
import { EnteteModule, type TotalEntete } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Fiche } from "./Fiche";
import { SaisieFiche, type FicheInput } from "./Saisies";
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
 * solde ; la fiche choisie s'ouvre à sa place dans la liste, sur le relevé de compte du client.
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
  const [nouvelle, setNouvelle] = useState(false);
  const [clientsStock, setClientsStock] = useState<SuiviDeviseStockClient[]>([]);
  const [creation, setCreation] = useState<string | null>(null);
  const [sansFacture, setSansFacture] = useState<SuiviDeviseSansFacture[]>([]);
  const [rafraichir, setRafraichir] = useState(0);
  const [alertes, setAlertes] = useState<AlerteCoherence[]>([]);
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
    requestAnimationFrame(() => document.getElementById(`sd-f-${suiviId}`)?.scrollIntoView({ block: "start" }));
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
    if ((location.state as { encaissementId?: string } | null)?.encaissementId) navigate(location.pathname, { replace: true, state: null });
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
    // Le n° d'une facture de la fiche ouverte se cherche aussi.
    const parFacture = (f: SuiviDeviseResume) => Boolean(t && current?.id === f.id && current.factures.some((x) => x.nFacture.toLowerCase().includes(t)));
    const affichees = fichesAffichees(dansExercice, filtre, "").filter((f) => !t || [f.client, f.exercice, f.devise].some((v) => (v || "").toLowerCase().includes(t)) || parFacture(f));
    // La fiche ouverte reste à sa place, même hors du filtre.
    return suiviId && !affichees.some((f) => f.id === suiviId) ? [...affichees, ...list.filter((f) => f.id === suiviId)] : affichees;
  }, [dansExercice, filtre, q, suiviId, list, current]);

  const basculer = (f: FiltreFiches) => setFiltre((v) => (v === f ? "toutes" : f));
  const ouvrir = (id: string | null) => navigate(id ? `${base}/${id}` : base, { replace: Boolean(suiviId) });

  async function creer(v: FicheInput) {
    const f = await create({ societeId, ...v });
    toast.success(`Fiche ${f.client} créée`);
    setNouvelle(false);
    ouvrir(f.id);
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

  const aReprendre = nombres.stock + sansFacture.length + clientsStock.length;
  const vide = charge && !erreur && list.length === 0;
  const totaux: TotalEntete[] = vide
    ? []
    : [
        ...(dus.length ? dus.slice(0, 3).map((d) => ({ cle: `du-${d.devise}`, valeur: montantDevise(d.montant, d.devise), libelle: `${d.devise} restant dus`, actif: filtre === "du", onChoisir: () => basculer("du") })) : [{ cle: "du", valeur: 0, libelle: "fiche avec un solde dû" }]),
        { cle: "soldees", valeur: nombres.soldees, libelle: nombres.soldees > 1 ? "fiches soldées ou en avoir" : "fiche soldée ou en avoir", actif: filtre === "soldees", onChoisir: () => basculer("soldees") },
        { cle: "stock", valeur: aReprendre, libelle: aReprendre > 1 ? "reprises du stock à faire" : "reprise du stock à faire", alerte: aReprendre > 0, actif: filtre === "stock", onChoisir: () => basculer("stock") },
      ];

  const bouton = "em-b";
  const phrase = "Une fiche par client, exercice et devise. Ouverte, c'est le relevé de compte du client : ce qu'il doit, ce qui le diminue, le solde ligne à ligne.";
  const outils = list.length > 0 && (
    <>
      {exercices.length > 1 && (
        <div className="ef2-choix is-sombre" role="group" aria-label="Exercice">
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
      <label className="tt-recherche">
        <Search aria-hidden="true" />
        <span className="sr-only">Chercher un client, une devise ou une facture</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Client, devise, n° de facture" />
      </label>
      {(filtre !== "toutes" || q.trim()) && (
        <button type="button" className="efq-lien-sombre" onClick={() => (setFiltre("toutes"), setQ(""))}>
          Tout afficher
        </button>
      )}
    </>
  );
  const actions = !lectureSeule && (
    <button type="button" data-tour="page-primary-action" className={cn(bouton, "is-plein")} onClick={() => setNouvelle(true)}>
      <Plus aria-hidden="true" />
      Nouvelle fiche
    </button>
  );

  const rangee = (f: SuiviDeviseResume) => {
    const ouverte = suiviId === f.id;
    const e = etatSolde(f.solde);
    const part = partSoldee(f);
    const fiche = ouverte && current?.id === f.id ? current : null;
    return (
      <li key={f.id} id={`sd-f-${f.id}`} className={cn("sd-fiche", `is-${e}`, ouverte && "is-ouvert")}>
        <div className="sd-fiche__tete">
          <h2>
            <button type="button" aria-expanded={ouverte} aria-controls={`sd-c-${f.id}`} onClick={() => ouvrir(ouverte ? null : f.id)}>
              {f.client}
            </button>
          </h2>
          <span className="sd-fiche__dev">
            {f.devise}
            <small>{f.exercice || "–"}</small>
          </span>
          <span className="sd-fiche__sous">
            {f.nbFactures ?? 0} facture{(f.nbFactures ?? 0) > 1 ? "s" : ""}
            {f.dernierReglement ? `, dernier règlement le ${formatDate(f.dernierReglement)}` : ", aucun règlement"}
            {(f.stockAReprendre ?? 0) > 0 && (
              <span className="efq-ton is-ambre">
                <Package aria-hidden="true" />
                {f.stockAReprendre} à reprendre
              </span>
            )}
          </span>
          <span className="sd-fiche__part" role={part === null ? undefined : "img"} aria-label={part === null ? undefined : `${part} % des ventes réglées`}>
            {part !== null && <span style={{ width: `${part}%` }} />}
          </span>
          <span className={cn("sd-fiche__solde", `is-${e}`)}>
            {e === "solde" ? (
              "Soldée"
            ) : (
              <>
                {montantDevise(Math.abs(f.solde), f.devise)}
                <small>{LIBELLE_SOLDE[e]}</small>
              </>
            )}
          </span>
          <ChevronDown className="sd-fleche" aria-hidden="true" />
        </div>
        {ouverte && (
          <div id={`sd-c-${f.id}`} className="sd-fiche__corps">
            {fiche ? (
              <Fiche
                full={fiche}
                societeId={societeId}
                societeNom={nom}
                lecture={lectureSeule}
                encaissementEntrant={encaissement}
                onEncaissementVu={encaissementVu}
                onSupprimee={() => ouvrir(null)}
              />
            ) : (
              <p className="bq-attente">{loadingCurrent ? "Le relevé arrive…" : "Cette fiche n'a pas pu être lue."}</p>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="tt ef bq sd">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Suivi devise", to: "/suivi-devise" }} />
        <EnteteModule
          className="sd-entete"
          dataTour="page-identity"
          leger
          surtitre={`${societe?.code ? `${societe.code} · ` : ""}ventes en devises`}
          titre={
            autres.length > 1 ? (
              <MenuEtats
                libelle="Changer de société"
                texte={nom}
                icone={ChevronDown}
                inverse
                choix={autres.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : ArrowRight, onChoisir: () => navigate(`/suivi-devise/${s.id}`) }))}
              />
            ) : (
              nom
            )
          }
          titreReplie={`${nom}, suivi devise`}
          phrase={phrase}
          libelleTotaux="Ce que les clients doivent"
          chargement={!charge}
          totaux={totaux}
          tours={{ outils: "page-recherche", actions: "devise-actions" }}
          outils={outils || undefined}
          actions={actions || undefined}
        />

        {alertesVues.length > 0 && <Coherence alertes={alertesVues} />}
        {charge && !erreur && (filtre === "toutes" || filtre === "stock") && (
          <PlateauATraiter
            dataTour="devise-stock-clients"
            points={[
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
            ]}
          />
        )}
        {nouvelle && (
          <div className="sd-nouvelle is-fiche">
            <SaisieFiche clientsStock={clientsStock} onFermer={() => setNouvelle(false)} onEnregistrer={creer} />
          </div>
        )}

        {!charge ? (
          <p className="bq-attente is-sombre">Les fiches clients arrivent sur la table…</p>
        ) : erreur ? (
          <div className="ef5-rien">
            <p role="alert">Les fiches de {nom} n'ont pas pu être lues.</p>
            <button type="button" className="efq-b is-petit" onClick={() => setTour((n) => n + 1)}>
              Réessayer
            </button>
          </div>
        ) : vide && !nouvelle ? (
          <div className="bq-vide">
            <CircleDollarSign aria-hidden="true" />
            <h2>Aucune fiche client en devise</h2>
            <p>Une fiche suit les ventes export d'un client sur un exercice et dans une devise : factures, lettres de crédit, règlements reçus, et ce qu'il doit encore.</p>
            {!lectureSeule && (
              <button type="button" className="efq-b is-plein" onClick={() => setNouvelle(true)}>
                <Plus aria-hidden="true" />
                Créer la première fiche
              </button>
            )}
          </div>
        ) : (
          <>
            {visibles.length === 0 && list.length > 0 && <p className="bq-attente is-sombre">Aucune fiche ne répond au filtre.</p>}
            <ol className="sd-fiches" data-tour="devise-register">
              {visibles.map(rangee)}
            </ol>
            {dus.length > 1 && (
              <p className="sd-dus">
                Restant dû, devise par devise :{" "}
                {dus.map((d, i) => (
                  <b key={d.devise}>
                    {i > 0 ? " ; " : ""}
                    {montantDevise(d.montant, d.devise)} {d.devise}
                  </b>
                ))}
              </p>
            )}
          </>
        )}

      </div>
    </div>
  );
}
