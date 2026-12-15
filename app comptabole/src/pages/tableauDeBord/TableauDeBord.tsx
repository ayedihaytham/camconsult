import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, ClipboardList, FolderOpen, ListChecks, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import type { NiveauDossier } from "@/lib/dossier/portefeuille";
import { LIBELLE_ETAT, NIVEAUX, circuitLigne, construireTableauDeBord, type LigneDossier, type VueTableauDeBord } from "@/lib/dashboard/tableauDeBord";
import { jourCourt } from "@/lib/taches/boiteAFiches";
import { cn, toTitleCase } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useCollaborateurs, useTaches } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { useUi } from "@/store/ui";
import { CoinTable, JourTable } from "@/components/layout/tapis/CoinTable";
import { usePortefeuille } from "@/hooks/usePortefeuille";
import "@/components/layout/casier/casier.css";
import "@/components/layout/tapis/tapis.css";
import { useDashboardData } from "@/hooks/dashboard/useDashboardData";
import { BarreVues, VueActivite, VueATraiter, VueEcheances, VueEquipe, vuesPermises, type VueTableau } from "./VuesTableau";
import "./tableau-de-bord.css";

export function salutation(date: Date) {
  const h = date.getHours();
  return h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
}

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;
const sansAccents = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");

/**
 * Tableau de bord du cabinet (/tableau-de-bord), posé sur la table de l'accueil (docs/tableau-de-bord.md). Sur ordinateur la page tient
 * dans la fenêtre : l'en-tête, « À faire maintenant » en trois cartes, puis le tableau des dossiers, paginé à la hauteur qui reste.
 * Tout vient des données déjà chargées (portefeuille, collectes, tâches du bootstrap).
 */
export function TableauDeBord() {
  const nom = toTitleCase(useAuth((s) => s.session?.nom ?? ""));
  const prenom = nom.split(" ")[0] ?? "";
  const { employeId, canManageCollaborateurs, isAdmin } = usePermissions();
  const [params, setParams] = useSearchParams();
  const demandee = params.get("vue") as VueTableau | null;
  const vueActive: VueTableau = demandee && vuesPermises(isAdmin).some((v) => v.cle === demandee) ? demandee : "jour";
  const choisirVue = (v: VueTableau) =>
    setParams((p) => {
      const n = new URLSearchParams(p);
      if (v === "jour") n.delete("vue");
      else n.set("vue", v);
      return n;
    }, { replace: true });
  const { dossiers: tousLesDossiers, chargement, erreur, recharger } = usePortefeuille();
  const collectes = useCollectes((s) => s.list);
  const relanceNow = useCollectes((s) => s.relanceNow);
  const taches = useTaches();
  const toute = useCollaborateurs();
  // Société choisie dans la barre du haut : le tableau de bord ne montre que ce dossier (collectes, tâches et charge suivent, car
  // construireTableauDeBord ne garde que les sociétés du portefeuille reçu). L'équipe se réduit à qui la suit ou y a une tâche ouverte.
  const societe = useSocieteActive();
  const dossiers = useMemo(() => (societe ? tousLesDossiers.filter((d) => d.societe.id === societe.id) : tousLesDossiers), [tousLesDossiers, societe]);
  const equipe = useMemo(
    () =>
      societe
        ? toute.filter((e) => e.societesAssignees?.includes(societe.id) || taches.some((t) => t.societeId === societe.id && t.assigneId === e.id && t.statut !== "termine"))
        : toute,
    [toute, taches, societe],
  );
  const ajusterBandeau = useUi((s) => s.ajusterBandeauIntegre);
  const now = useMemo(() => new Date(), []);
  const [filtre, setFiltre] = useState<NiveauDossier | null>(null);
  const table = useRef<HTMLElement>(null);

  // La clôture est sur l'étiquette de l'en-tête : la bande des mois de la coque n'a rien à ajouter ici.
  useEffect(() => {
    ajusterBandeau(1);
    return () => ajusterBandeau(-1);
  }, [ajusterBandeau]);

  const vueEquipe = canManageCollaborateurs || !employeId;
  const vue = useMemo(
    () => construireTableauDeBord({ dossiers, collectes, taches, employeId: vueEquipe ? null : (employeId ?? null), equipe, now }),
    [dossiers, collectes, taches, employeId, vueEquipe, equipe, now],
  );

  const voirRetards = () => {
    setFiltre("retard");
    table.current?.querySelector<HTMLElement>("h2")?.focus();
  };

  const retards = vue.lignes.filter((l) => l.niveau === "retard").length;
  const aValider = vue.parapheur.filter((p) => p.etat === "valider").length;
  const phrase = chargement
    ? "Lecture des dossiers…"
    : vue.total === 0
      ? "Aucun dossier client n'est visible avec vos droits."
      : `${societe ? `${societe.raisonSociale} seulement : ` : ""}${pluriel(retards, "dossier")} en retard, ${pluriel(aValider, "collecte")} à valider${vueEquipe ? `, ${pluriel(vue.fiches.length, "tâche ouverte", "tâches ouvertes")} dans l'équipe` : `, ${pluriel(vue.fiches.length, "tâche ouverte", "tâches ouvertes")} pour vous`}.`;

  return (
    <div className="tt tdb">
      <div className="tt__large tdb__cadre">
        <CoinTable />
        <header className="tt-tete">
          <JourTable date={now} />
          <div className="tt-tete__texte">
            <h1>
              {salutation(now)}
              {prenom && ` ${prenom}`}
            </h1>
            <p>{phrase}</p>
          </div>
          <span className="tt-etiquette" role="img" aria-label={`Clôture ${vue.cloture.annee} dans ${pluriel(vue.cloture.joursRestants, "jour")}`}>
            Clôture {vue.cloture.annee} dans <b>{vue.cloture.joursRestants}</b> {vue.cloture.joursRestants > 1 ? "jours" : "jour"}
          </span>
        </header>

        {erreur && (
          <p role="alert" className="tdb-alerte">
            Les collectes n'ont pas pu être chargées : les retards et les validations sont incomplets.
            <button type="button" className="tt-b is-petit" onClick={recharger}>
              Réessayer
            </button>
          </p>
        )}

        <BarreVues vue={vueActive} onVue={choisirVue} admin={isAdmin} />

        {vueActive !== "jour" ? (
          <div className="tdb-vue">
            <VueDetaillee vue={vueActive} admin={isAdmin} />
          </div>
        ) : (
        <div className="tdb-plan">
          <section aria-labelledby="tdb-afaire">
            <h2 id="tdb-afaire" className="tt-titre tdb-titre-afaire">
              À faire maintenant
            </h2>
            <div className="tdb-cartes">
              <CarteRetards vue={vue} chargement={chargement} peutRelancer={canManageCollaborateurs} relancer={relanceNow} onVoir={voirRetards} />
              <CarteValider vue={vue} chargement={chargement} />
              <CarteTaches vue={vue} equipe={vueEquipe} />
            </div>
          </section>
          <TableDossiers
            refSection={table}
            vue={vue}
            chargement={chargement}
            filtre={filtre}
            onFiltre={setFiltre}
            titre={vueEquipe ? "Les dossiers" : "Mes dossiers"}
            montrerSuivi={vueEquipe}
          />
        </div>
        )}
      </div>
    </div>
  );
}

/** Une vue détaillée (À traiter, Échéances, Activité, Équipe) : ses données (journal, bordereaux, messages) ne se chargent qu'à l'ouverture. */
function VueDetaillee({ vue, admin }: { vue: VueTableau; admin: boolean }) {
  const { data, canUseMessaging, collectesLoading, collectesError, retryCollectes, adminDataError, retryAdminData, now } = useDashboardData();
  return (
    <>
      {(collectesError || adminDataError) && (
        <p role="alert" className="tdb-alerte">
          {collectesError ? "Les collectes n'ont pas pu être chargées : la vue est incomplète." : "Le journal ou les bordereaux n'ont pas pu être chargés."}
          <button type="button" className="tt-b is-petit" onClick={() => (collectesError ? void retryCollectes() : retryAdminData())}>
            Réessayer
          </button>
        </p>
      )}
      {vue === "traiter" && <VueATraiter data={data} chargement={collectesLoading} />}
      {vue === "echeances" && <VueEcheances data={data} chargement={collectesLoading} now={now} />}
      {vue === "activite" && <VueActivite data={data} canUseMessaging={canUseMessaging} now={now} admin={admin} />}
      {vue === "equipe" && admin && <VueEquipe data={data} />}
    </>
  );
}

function CarteRetards({
  vue,
  chargement,
  peutRelancer,
  relancer,
  onVoir,
}: {
  vue: VueTableauDeBord;
  chargement: boolean;
  peutRelancer: boolean;
  relancer: (id: string) => Promise<void>;
  onVoir: () => void;
}) {
  const liste = vue.lignes.filter((l) => l.niveau === "retard").sort((a, b) => (b.pireRetard ?? 0) - (a.pireRetard ?? 0));
  const [envoi, setEnvoi] = useState(false);
  const aRelancer = vue.aRelancer.length;
  async function relancerTout() {
    if (envoi || aRelancer === 0) return;
    setEnvoi(true);
    // Une relance par collecte en retard, comme le bouton « Relancer » de la collecte (le serveur vérifie les droits et l'échéance).
    for (const id of vue.aRelancer) await relancer(id);
    setEnvoi(false);
    toast.success(aRelancer > 1 ? `${aRelancer} relances envoyées` : "Relance envoyée");
  }
  return (
    <article className={cn("tt-carte tdb-carte is-large", liste.length > 0 && "is-retard")} aria-labelledby="tdb-c-retards" data-tour="accueil-portefeuille">
      <header>
        <FolderOpen aria-hidden="true" />
        <h3 id="tdb-c-retards">Dossiers en retard</h3>
        <span className={cn("tt-compteur", liste.length > 0 && "is-rouge")}>{chargement ? "…" : liste.length}</span>
      </header>
      {liste.length === 0 ? (
        <p className="tdb-carte__vide">{chargement ? "Lecture des collectes…" : "Aucun dossier en retard. Les échéances sont tenues."}</p>
      ) : (
        <ul className="tdb-liste">
          {liste.map((l) => (
            <li key={l.societeId}>
              <Link to={l.chemin}>
                <b>{l.nom}</b>
                <small>{circuitLigne(l)}</small>
              </Link>
              {l.pireRetard !== null && (
                <em aria-label={`${pluriel(l.pireRetard, "jour")} de retard`}>
                  {l.pireRetard} j
                </em>
              )}
            </li>
          ))}
        </ul>
      )}
      <footer>
        {peutRelancer && liste.length > 0 && (
          <button type="button" className="tt-b is-plein" disabled={envoi || aRelancer === 0} onClick={() => void relancerTout()}>
            <Send aria-hidden="true" />
            {envoi ? "Envoi…" : aRelancer === 0 ? "Relancés aujourd'hui" : `Relancer ${aRelancer > 1 ? `les ${aRelancer} collectes` : "la collecte"}`}
          </button>
        )}
        {!peutRelancer && liste.length > 0 && <span className="tt-doux">Les relances partent du responsable.</span>}
        {liste.length > 0 && (
          <button type="button" className="tt-lien" onClick={onVoir}>
            Voir dans le tableau
          </button>
        )}
      </footer>
    </article>
  );
}

function CarteValider({ vue, chargement }: { vue: VueTableauDeBord; chargement: boolean }) {
  const liste = vue.parapheur.filter((p) => p.etat === "valider");
  const aCorriger = vue.parapheur.length - liste.length;
  return (
    <article className="tt-carte tdb-carte" aria-labelledby="tdb-c-valider" data-tour="accueil-file">
      <header>
        <ClipboardList aria-hidden="true" />
        <h3 id="tdb-c-valider">Collectes à valider</h3>
        <span className="tt-compteur">{chargement ? "…" : liste.length}</span>
      </header>
      {liste.length === 0 ? (
        <p className="tdb-carte__vide">{chargement ? "Lecture des collectes…" : "Rien à valider. Les collectes transmises par les clients arriveront ici."}</p>
      ) : (
        <ul className="tdb-liste is-compacte">
          {liste.map((p) => (
            <li key={p.id}>
              <Link to={p.chemin}>
                <b>{p.societe}</b>
                <small>Collecte {p.libelle}</small>
              </Link>
              <span className="tdb-liste__depuis">{p.jours === null ? "" : p.jours <= 0 ? "aujourd'hui" : p.jours === 1 ? "hier" : `${p.jours} j`}</span>
            </li>
          ))}
        </ul>
      )}
      <footer>
        {liste[0] && (
          <Link className="tt-b" to={liste[0].chemin}>
            Examiner la plus ancienne
          </Link>
        )}
        {aCorriger > 0 && <span className="tt-doux">{pluriel(aCorriger, "renvoyée")} au client pour correction</span>}
      </footer>
    </article>
  );
}

function CarteTaches({ vue, equipe }: { vue: VueTableauDeBord; equipe: boolean }) {
  const enCours = vue.fiches.filter((f) => f.statut === "en_cours");
  const aFaire = vue.fiches.length - enCours.length;
  const max = Math.max(1, ...vue.charge.map((c) => c.ouvertes));
  return (
    <article className="tt-carte tdb-carte" aria-labelledby="tdb-c-taches" data-tour="accueil-taches">
      <header>
        <ListChecks aria-hidden="true" />
        <h3 id="tdb-c-taches">{equipe ? "Tâches de l'équipe" : "Mes tâches"}</h3>
        <span className="tt-compteur">{vue.fiches.length}</span>
      </header>
      <p className="tdb-carte__chiffre">
        {enCours.length} en cours, {aFaire} à faire
      </p>
      {equipe ? (
        vue.charge.length > 0 && (
          <ul className="tdb-charge" aria-label="Tâches ouvertes par personne">
            {vue.charge.map((c) => (
              <li key={c.id}>
                <Link to={`/taches?personne=${encodeURIComponent(c.id)}`} aria-label={`${c.nom} : ${pluriel(c.ouvertes, "tâche ouverte", "tâches ouvertes")}`}>
                  <span>{c.nom.split(" ")[0]}</span>
                  <i aria-hidden="true" style={{ width: `${(c.ouvertes / max) * 100}%` }} />
                  <b>{c.ouvertes}</b>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : enCours.length === 0 ? (
        <p className="tdb-carte__vide">{vue.fiches.length === 0 ? "Aucune tâche ouverte ne vous est confiée." : "Rien en cours : commencez une tâche à faire."}</p>
      ) : (
        <ul className="tdb-liste is-compacte">
          {enCours.map((f) => (
            <li key={f.id}>
              <Link to="/taches">
                <b>{f.titre}</b>
                <small>{f.societe}</small>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <footer>
        <Link className="tt-lien" to="/taches">
          Ouvrir {equipe ? "les tâches" : "Mes tâches"}
        </Link>
      </footer>
    </article>
  );
}

/** Hauteur d'une ligne du tableau en écran fixe (doit rester égale à la hauteur posée par tableau-de-bord.css). */
const LIGNE = 45;
const PIED = 48;

/** Nombre de lignes qui tiennent dans la carte du tableau ; 0 quand le tableau n'est pas paginé (tablette, mobile, fenêtre basse). */
function useLignesParPage(ref: RefObject<HTMLDivElement>) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mesurer = () => {
      if (getComputedStyle(el).getPropertyValue("--pagine").trim() !== "1") return setN(0);
      const entete = el.querySelector("thead")?.getBoundingClientRect().height ?? 40;
      setN(Math.max(1, Math.floor((el.clientHeight - entete - PIED) / LIGNE)));
    };
    mesurer();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(mesurer);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return n;
}

function TableDossiers({
  refSection,
  vue,
  chargement,
  filtre,
  onFiltre,
  titre,
  montrerSuivi,
}: {
  refSection: RefObject<HTMLElement>;
  vue: VueTableauDeBord;
  chargement: boolean;
  filtre: NiveauDossier | null;
  onFiltre: (n: NiveauDossier | null) => void;
  titre: string;
  montrerSuivi: boolean;
}) {
  const navigate = useNavigate();
  const [recherche, setRecherche] = useState("");
  const [page, setPage] = useState(0);
  const carte = useRef<HTMLDivElement>(null);
  const parPage = useLignesParPage(carte);
  const q = sansAccents(recherche.trim());
  const lignes = vue.lignes.filter((l) => (!filtre || l.niveau === filtre) && (!q || sansAccents(`${l.nom} ${l.code} ${l.ville ?? ""}`).includes(q)));
  const pages = parPage ? Math.max(1, Math.ceil(lignes.length / parPage)) : 1;
  const p = Math.min(page, pages - 1);
  const vues = parPage ? lignes.slice(p * parPage, (p + 1) * parPage) : lignes;
  useEffect(() => setPage(0), [filtre, recherche]);
  const colonnes = montrerSuivi ? 8 : 7;
  const vider = () => {
    onFiltre(null);
    setRecherche("");
  };

  return (
    <section ref={refSection} className="tdb-zone" aria-labelledby="tdb-dossiers">
      <header className="tdb-zone__tete">
        <h2 id="tdb-dossiers" className="tt-titre" tabIndex={-1}>
          {titre}
          <small>{chargement ? "…" : vue.total}</small>
        </h2>
        <div className="tt-filtres" role="group" aria-label="Filtrer les dossiers par état" data-tour="accueil-chiffres">
          {NIVEAUX.map((n) => (
            <button key={n} type="button" className="tt-filtre" aria-pressed={filtre === n} onClick={() => onFiltre(filtre === n ? null : n)}>
              {LIBELLE_ETAT[n]}
              <b>{chargement ? "…" : vue.compteurs[n]}</b>
            </button>
          ))}
        </div>
        <label className="tt-recherche tdb-zone__recherche">
          <Search aria-hidden="true" />
          <span className="sr-only">Chercher un client</span>
          <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un client" autoComplete="off" />
        </label>
      </header>
      <div className="tt-carte tdb-table" ref={carte}>
        <table>
          <thead>
            <tr>
              <th scope="col">Client</th>
              <th scope="col">État</th>
              <th scope="col">Collectes ouvertes</th>
              <th scope="col" className="is-num">
                Retard
              </th>
              <th scope="col">Prochaine échéance</th>
              {montrerSuivi && <th scope="col">Suivi par</th>}
              <th scope="col" className="is-num">
                Tâches
              </th>
              <th scope="col">
                <span className="sr-only">Ouvrir</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {vues.map((l) => (
              <tr key={l.societeId} onClick={() => navigate(l.chemin)}>
                <th scope="row">
                  <Link to={l.chemin} onClick={(e) => e.stopPropagation()}>
                    {l.nom}
                  </Link>
                  <small>{[l.code, l.ville].filter(Boolean).join(", ")}</small>
                </th>
                <td>
                  <span className={cn("tt-etat", `is-${l.niveau}`)}>{LIBELLE_ETAT[l.niveau]}</span>
                </td>
                <td className="is-coupe">{circuitLigne(l)}</td>
                <td className="is-num">{l.pireRetard !== null ? <b className="tdb-rouge">{l.pireRetard} j</b> : <span className="tt-doux">–</span>}</td>
                <td>{l.prochaine ? jourCourt(l.prochaine.echeance) : <span className="tt-doux">Aucune</span>}</td>
                {montrerSuivi && <td>{l.suivi.length ? <Suivi suivi={l.suivi} /> : <span className="tt-doux">Personne</span>}</td>}
                <td className="is-num">{l.tachesOuvertes || <span className="tt-doux">0</span>}</td>
                <td className="is-fin">
                  <ChevronRight aria-hidden="true" />
                </td>
              </tr>
            ))}
            {lignes.length === 0 && (
              <tr className="is-vide">
                <td colSpan={colonnes}>
                  {chargement ? (
                    "Lecture des dossiers…"
                  ) : vue.total === 0 ? (
                    "Aucun dossier client n'est visible avec vos droits."
                  ) : (
                    <>
                      Aucun dossier ne correspond.{" "}
                      <button type="button" className="tt-lien" onClick={vider}>
                        Tout afficher
                      </button>
                    </>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <ul className="tdb-fiches" aria-label={titre}>
          {lignes.map((l) => (
            <li key={l.societeId}>
              <Link to={l.chemin}>
                <b>{l.nom}</b>
                <span className={cn("tt-etat", `is-${l.niveau}`)}>{LIBELLE_ETAT[l.niveau]}</span>
                <small>
                  {circuitLigne(l)}
                  {l.pireRetard !== null && <em>, {pluriel(l.pireRetard, "jour")} de retard</em>}
                </small>
              </Link>
            </li>
          ))}
        </ul>
        {parPage > 0 && lignes.length > 0 && (
          <footer className="tdb-pagine">
            <span>
              {p * parPage + 1} à {Math.min((p + 1) * parPage, lignes.length)} sur {pluriel(lignes.length, "dossier")}
            </span>
            {pages > 1 && (
              <span className="tdb-pagine__pages" role="group" aria-label="Pages du tableau">
                <button type="button" onClick={() => setPage(p - 1)} disabled={p === 0} aria-label="Page précédente">
                  <ChevronLeft aria-hidden="true" />
                </button>
                {Array.from({ length: pages }, (_, i) => (
                  <button key={i} type="button" aria-current={i === p ? "page" : undefined} aria-label={`Page ${i + 1}`} onClick={() => setPage(i)}>
                    {i + 1}
                  </button>
                ))}
                <button type="button" onClick={() => setPage(p + 1)} disabled={p === pages - 1} aria-label="Page suivante">
                  <ChevronRight aria-hidden="true" />
                </button>
              </span>
            )}
          </footer>
        )}
      </div>
    </section>
  );
}

function Suivi({ suivi }: { suivi: LigneDossier["suivi"] }) {
  return (
    <span className="tdb-suivi">
      {suivi.slice(0, 3).map((s) => (
        <span key={s.id} className="tdb-ini" title={s.nom}>
          <span aria-hidden="true">{s.initiales}</span>
          <span className="sr-only">{s.nom}</span>
        </span>
      ))}
      {suivi.length > 3 && <span className="tt-doux">+{suivi.length - 3}</span>}
    </span>
  );
}
