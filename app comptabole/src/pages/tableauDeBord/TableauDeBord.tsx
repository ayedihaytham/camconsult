import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { demanderConfirmation } from "@/components/common/ConfirmationGlobale";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import type { NiveauDossier } from "@/lib/dossier/portefeuille";
import { LIBELLE_ETAT, NIVEAUX, circuitLigne, construireTableauDeBord, delaiEcheance, type LigneDossier, type VueTableauDeBord } from "@/lib/dashboard/tableauDeBord";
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

  // Filtre le tableau des dossiers (ou le remet à tout) et ouvre l'onglet « Dossiers » : « Voir les N dossiers », les nombres du volet.
  const voirTable = (n: NiveauDossier | null) => {
    setFiltre(n);
    choisirVue("dossiers");
  };
  useEffect(() => {
    if (vueActive === "dossiers") table.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }, [vueActive, filtre]);
  const voirRetards = () => voirTable("retard");

  const retards = vue.lignes.filter((l) => l.niveau === "retard").length;
  const aValider = vue.parapheur.filter((p) => p.etat === "valider").length;
  const phrase = chargement
    ? "Lecture des dossiers…"
    : vue.total === 0
      ? "Aucun dossier client n'est visible avec vos droits."
      : `${societe ? `${societe.raisonSociale} seulement : ` : ""}${pluriel(retards, "dossier")} en retard, ${pluriel(aValider, "collecte")} à valider${vueEquipe ? `, ${pluriel(vue.fiches.length, "tâche ouverte", "tâches ouvertes")} dans l'équipe` : `, ${pluriel(vue.fiches.length, "tâche ouverte", "tâches ouvertes")} pour vous`}.`;

  return (
    <div className={cn("tt tdb tdb-cab", vueActive === "jour" && "is-file")}>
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

        {vueActive === "dossiers" ? (
          // Le tableau des dossiers a son onglet (21/12/2026) : « Aujourd'hui » tient ainsi dans l'écran, et le tableau prend toute la hauteur.
          <div className="tdb-vue">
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
        ) : vueActive !== "jour" ? (
          <div className="tdb-vue">
            <VueDetaillee vue={vueActive} admin={isAdmin} />
          </div>
        ) : (
        <div className="tdb-plan">
          {/* La file du jour (maquette AN) : les retards, les collectes à valider et les échéances de la semaine, par moment ;
              le portefeuille et les tâches dans le volet. Le tableau des dossiers est dans l'onglet « Dossiers ». */}
          <div className="tdb-file">
            <section className="tdb-file__liste" aria-labelledby="tdb-afaire">
              <h2 id="tdb-afaire" className="sr-only">
                À faire maintenant
              </h2>
              <CarteRetards vue={vue} chargement={chargement} peutRelancer={canManageCollaborateurs} relancer={relanceNow} onVoir={voirRetards} />
              <CarteValider vue={vue} chargement={chargement} />
              <CarteSemaine vue={vue} chargement={chargement} now={now} />
            </section>
            <aside className="tdb-volet" aria-labelledby="tdb-portefeuille">
              <h2 id="tdb-portefeuille">Le portefeuille</h2>
              <ul className="tdb-volet__etats">
                {NIVEAUX.map((n) => (
                  <li key={n}>
                    <button type="button" className={`is-${n}`} onClick={() => voirTable(n)}>
                      <b>{chargement ? "…" : vue.compteurs[n]}</b>
                      <small>{LIBELLE_ETAT[n].toLocaleLowerCase("fr")}</small>
                    </button>
                  </li>
                ))}
              </ul>
              <CarteTaches vue={vue} equipe={vueEquipe} />
              <div className="tdb-volet__liens">
                <Link className="tt-lien" to="/taches">
                  Ouvrir {vueEquipe ? "les tâches" : "Mes tâches"}
                </Link>
                <button type="button" className="tt-lien" onClick={() => voirTable(null)}>
                  Voir {vue.total > 1 ? `les ${vue.total} dossiers` : "le dossier"}
                </button>
              </div>
            </aside>
          </div>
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

/** Un moment de la file : son point de couleur, son titre, ce qu'il compte et ses gestes d'ensemble. */
function TeteMoment({ titre, compte, children }: { titre: string; compte: string; children?: ReactNode }) {
  return (
    <header className="tdb-moment__tete">
      <i aria-hidden="true" />
      <h3>{titre}</h3>
      <small>{compte}</small>
      {children && <span className="tdb-moment__gestes">{children}</span>}
    </header>
  );
}

/** Une liste coupée à ses premières lignes, le reste à la demande : le tableau de bord tient dans l'écran. */
function ListeCourte({ children, visibles, className, label }: { children: ReactNode[]; visibles: number; className: string; label?: string }) {
  const [tout, setTout] = useState(false);
  const reste = children.length - visibles;
  return (
    <>
      <ul className={className} aria-label={label}>
        {tout || reste <= 0 ? children : children.slice(0, visibles)}
      </ul>
      {reste > 0 && (
        <button type="button" className="tdb-moment__plus" aria-expanded={tout} onClick={() => setTout((t) => !t)}>
          {tout ? "Réduire" : reste > 1 ? `Voir les ${reste} autres` : "Voir l'autre"}
        </button>
      )}
    </>
  );
}

function ListeMoment({ children }: { children: ReactNode[] }) {
  return (
    <ListeCourte visibles={3} className="tdb-moment__liste">
      {children}
    </ListeCourte>
  );
}

/** Une ligne de la file : le client, ce qui l'amène, le retard et le geste (la ligne entière ouvre le dossier). */
function LigneFile({ to, nom, detail, droite, geste }: { to: string; nom: string; detail: string; droite?: ReactNode; geste: string }) {
  return (
    <li>
      <Link to={to} className="tdb-ligne">
        <b>{nom}</b>
        <small>{detail}</small>
        {droite || <span />}
        <span className="tdb-ligne__geste">{geste}</span>
      </Link>
    </li>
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
    const accord = await demanderConfirmation({
      titre: aRelancer > 1 ? `Relancer les ${aRelancer} collectes ?` : "Relancer la collecte ?",
      message: aRelancer > 1 ? "Chaque client concerné reçoit une relance tout de suite." : "Le client reçoit la relance tout de suite.",
      confirmer: aRelancer > 1 ? `Envoyer ${aRelancer} relances` : "Envoyer la relance",
    });
    if (!accord) return;
    setEnvoi(true);
    // Une relance par collecte en retard, comme le bouton « Relancer » de la collecte (le serveur vérifie les droits et l'échéance).
    let envoyees = 0;
    for (const id of vue.aRelancer) {
      try {
        await relancer(id);
        envoyees++;
      } catch {
        // Le magasin a déjà dit pourquoi ; les autres relances partent quand même.
      }
    }
    setEnvoi(false);
    const echecs = aRelancer - envoyees;
    if (envoyees > 0) toast.success(envoyees > 1 ? `${envoyees} relances envoyées` : "Relance envoyée");
    if (echecs > 0) toast.error(echecs > 1 ? `${echecs} relances ne sont pas parties` : "Une relance n'est pas partie");
  }
  return (
    <article className="tdb-moment is-maintenant" aria-label="Dossiers en retard" data-tour="accueil-portefeuille">
      <TeteMoment titre="Maintenant" compte={chargement ? "…" : `${pluriel(liste.length, "dossier")} en retard`}>
        {peutRelancer && liste.length > 0 && (
          <button type="button" className="tt-b is-plein tdb-corail" disabled={envoi || aRelancer === 0} onClick={() => void relancerTout()}>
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
      </TeteMoment>
      {liste.length === 0 ? (
        <p className="tdb-moment__vide">{chargement ? "Lecture des collectes…" : "Aucun dossier en retard. Les échéances sont tenues."}</p>
      ) : (
        <ListeMoment>
          {liste.map((l) => (
            <LigneFile
              key={l.societeId}
              to={l.chemin}
              nom={l.nom}
              detail={circuitLigne(l) === "Aucune" ? "Aucune collecte ouverte" : circuitLigne(l)}
              droite={
                l.pireRetard !== null && (
                  <em className="tdb-ligne__jours" aria-label={`${pluriel(l.pireRetard, "jour")} de retard`}>
                    {l.pireRetard} j
                  </em>
                )
              }
              geste="Ouvrir"
            />
          ))}
        </ListeMoment>
      )}
    </article>
  );
}

function CarteValider({ vue, chargement }: { vue: VueTableauDeBord; chargement: boolean }) {
  const liste = vue.parapheur.filter((p) => p.etat === "valider");
  const aCorriger = vue.parapheur.length - liste.length;
  return (
    <article className="tdb-moment is-jour" aria-label="Collectes à valider" data-tour="accueil-file">
      <TeteMoment titre="Aujourd'hui" compte={chargement ? "…" : `${pluriel(liste.length, "collecte")} à valider`}>
        {aCorriger > 0 && <span className="tt-doux">{pluriel(aCorriger, "renvoyée")} au client pour correction</span>}
        {liste[0] && (
          <Link className="tt-b" to={liste[0].chemin}>
            Examiner la plus ancienne
          </Link>
        )}
      </TeteMoment>
      {liste.length === 0 ? (
        <p className="tdb-moment__vide">{chargement ? "Lecture des collectes…" : "Rien à valider. Les collectes transmises par les clients arriveront ici."}</p>
      ) : (
        <ListeMoment>
          {liste.map((p) => (
            <LigneFile
              key={p.id}
              to={p.chemin}
              nom={p.societe}
              detail={`Collecte ${p.libelle} à valider${p.jours === null ? "" : p.jours <= 0 ? ", transmise aujourd'hui" : p.jours === 1 ? ", transmise hier" : ` depuis ${p.jours} j`}`}
              geste="Examiner"
            />
          ))}
        </ListeMoment>
      )}
    </article>
  );
}

/** Jours entre aujourd'hui et une échéance (date du calendrier, « AAAA-MM-JJ »). */
function joursAvant(iso: string, now: Date) {
  const [a, m, j] = iso.slice(0, 10).split("-").map(Number);
  const jour = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((new Date(a, m - 1, j).getTime() - jour.getTime()) / 86_400_000);
}

/** Cette semaine : les prochaines échéances des dossiers qui tombent dans les sept jours (la colonne « Prochaine échéance » du tableau). */
function CarteSemaine({ vue, chargement, now }: { vue: VueTableauDeBord; chargement: boolean; now: Date }) {
  const liste = vue.lignes
    .flatMap((l) => (l.prochaine ? [{ l, p: l.prochaine, j: joursAvant(l.prochaine.echeance, now) }] : []))
    .filter((e) => e.j >= 0 && e.j <= 7)
    .sort((a, b) => a.j - b.j);
  return (
    <article className="tdb-moment is-semaine" aria-label="Échéances de la semaine">
      <TeteMoment titre="Cette semaine" compte={chargement ? "…" : pluriel(liste.length, "échéance")} />
      {liste.length === 0 ? (
        <p className="tdb-moment__vide">{chargement ? "Lecture des collectes…" : "Aucune échéance dans les sept prochains jours."}</p>
      ) : (
        <ListeMoment>
          {liste.map(({ l, p, j }) => (
            <LigneFile
              key={l.societeId}
              to={l.chemin}
              nom={l.nom}
              detail={`Collecte ${p.libelle}, échéance ${delaiEcheance(j)} (${jourCourt(p.echeance)})`}
              geste="Ouvrir"
            />
          ))}
        </ListeMoment>
      )}
    </article>
  );
}

function CarteTaches({ vue, equipe }: { vue: VueTableauDeBord; equipe: boolean }) {
  const enCours = vue.fiches.filter((f) => f.statut === "en_cours");
  const aFaire = vue.fiches.length - enCours.length;
  const max = Math.max(1, ...vue.charge.map((c) => c.ouvertes));
  return (
    <article className="tdb-volet__taches" aria-label={equipe ? "Tâches de l'équipe" : "Mes tâches"} data-tour="accueil-taches">
      <h3>
        {equipe ? "Tâches de l'équipe" : "Mes tâches"} : {enCours.length} en cours, {aFaire} à faire
      </h3>
      {equipe ? (
        vue.charge.length > 0 && (
          <ListeCourte visibles={6} className="tdb-charge" label="Tâches ouvertes par personne">
            {vue.charge.map((c) => (
              <li key={c.id}>
                <Link to={`/taches?personne=${encodeURIComponent(c.id)}`} aria-label={`${c.nom} : ${pluriel(c.ouvertes, "tâche ouverte", "tâches ouvertes")}`}>
                  <span>{c.nom}</span>
                  <i aria-hidden="true" style={{ width: `${(c.ouvertes / max) * 100}%` }} />
                  <b>{c.ouvertes}</b>
                </Link>
              </li>
            ))}
          </ListeCourte>
        )
      ) : enCours.length === 0 ? (
        <p className="tdb-moment__vide">{vue.fiches.length === 0 ? "Aucune tâche ouverte ne vous est confiée." : "Rien en cours : commencez une tâche à faire."}</p>
      ) : (
        <ListeCourte visibles={4} className="tdb-volet__fiches">
          {enCours.map((f) => (
            <li key={f.id}>
              <Link to="/taches">
                <b>{f.titre}</b>
                <small>{f.societe}</small>
              </Link>
            </li>
          ))}
        </ListeCourte>
      )}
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
