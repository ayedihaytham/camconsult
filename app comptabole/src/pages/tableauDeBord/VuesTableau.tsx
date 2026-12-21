import { useEffect, useMemo, useState, type ReactNode, type RefObject } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronRight, Search } from "lucide-react";
import type { AttentionGroup, DashboardAttentionItem, DashboardViewModel, DeadlineBucket } from "@/lib/dashboard/dashboardData";
import { ACTION_LABELS, DAY_LABELS, buildActivityItems, dayLabel, groupConsecutive, type ActivitySource } from "@/lib/dashboard/activityFeed";
import { jourCourt } from "@/lib/taches/boiteAFiches";
import { cn } from "@/lib/utils";
import { CalendrierEcheances } from "./CalendrierEcheances";
import { PagineVue, paginer, useLignesVue } from "./paginationVue";

/**
 * Les vues du tableau de bord du cabinet, reprises d'app comptobole (onglets À traiter, Échéances, Activité, Équipe) dans le dessin de
 * la table : même présentation que le tableau des dossiers (titre, filtres avec leurs nombres, recherche, tableau sur une carte, fiches
 * sur mobile). Mêmes règles de calcul qu'app comptobole (buildDashboardData, activityFeed).
 */
export type VueTableau = "jour" | "dossiers" | "traiter" | "echeances" | "activite" | "equipe";

export const VUES: Array<{ cle: VueTableau; libelle: string; adminSeul?: boolean }> = [
  { cle: "jour", libelle: "Aujourd'hui" },
  { cle: "dossiers", libelle: "Dossiers" },
  { cle: "traiter", libelle: "À traiter" },
  { cle: "echeances", libelle: "Échéances" },
  { cle: "activite", libelle: "Activité" },
  { cle: "equipe", libelle: "Équipe", adminSeul: true },
];

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;
const sansAccents = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");
const HEURE = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const JOUR_HEURE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Les vues proposées : l'Équipe reste à l'administrateur, comme dans app comptobole. */
export function vuesPermises(admin: boolean) {
  return VUES.filter((v) => !v.adminSeul || admin);
}

/** Le choix de la vue : le sélecteur sombre des autres pages de la table. */
export function BarreVues({ vue, onVue, admin }: { vue: VueTableau; onVue: (v: VueTableau) => void; admin: boolean }) {
  return (
    <div className="tdb-vues" role="group" aria-label="Vues du tableau de bord">
      {vuesPermises(admin).map((v) => (
        <button key={v.cle} type="button" aria-pressed={vue === v.cle} onClick={() => onVue(v.cle)}>
          {v.libelle}
        </button>
      ))}
    </div>
  );
}

/** Une vue : titre et nombre, filtres avec leurs nombres, recherche, puis le tableau sur une carte (fiches sur mobile). */
function ZoneVue<F extends string>({
  id,
  titre,
  total,
  filtres,
  filtre,
  onFiltre,
  recherche,
  onRecherche,
  libelleRecherche,
  outils,
  carte = "tt-carte tdb-table tdb-table--vue",
  refCarte,
  pied,
  children,
}: {
  id: string;
  titre: string;
  total: number;
  filtres?: Array<{ cle: F; libelle: string; n: number }>;
  filtre?: F | null;
  onFiltre?: (f: F | null) => void;
  recherche?: string;
  onRecherche?: (q: string) => void;
  libelleRecherche?: string;
  outils?: ReactNode;
  /** Classes du conteneur du contenu : la carte du tableau par défaut (le calendrier a la sienne). */
  carte?: string;
  /** La carte mesurée pour la pagination (écran fixe) et sa barre de pages. */
  refCarte?: RefObject<HTMLDivElement>;
  pied?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="tdb-zone" aria-labelledby={id}>
      <header className="tdb-zone__tete">
        <h2 id={id} className="tt-titre">
          {titre}
          <small>{total}</small>
        </h2>
        {filtres && onFiltre && (
          <div className="tt-filtres" role="group" aria-label={`Filtrer : ${titre}`}>
            {filtres.map((f) => (
              <button key={f.cle} type="button" className="tt-filtre" aria-pressed={filtre === f.cle} onClick={() => onFiltre(filtre === f.cle ? null : f.cle)}>
                {f.libelle}
                <b>{f.n}</b>
              </button>
            ))}
          </div>
        )}
        {outils}
        {onRecherche && (
          <label className="tt-recherche tdb-zone__recherche">
            <Search aria-hidden="true" />
            <span className="sr-only">{libelleRecherche}</span>
            <input type="search" value={recherche} onChange={(e) => onRecherche(e.target.value)} placeholder={libelleRecherche} autoComplete="off" />
          </label>
        )}
      </header>
      <div ref={refCarte} className={carte}>
        {children}
        {pied}
      </div>
    </section>
  );
}

/** Pagination d'une vue : la page revient à 1 quand les filtres changent. */
function usePageVue<T>(liste: T[], ...cles: unknown[]) {
  const { ref, parPage } = useLignesVue();
  const [page, setPage] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setPage(0), cles);
  const { p, pages, vues } = paginer(liste, parPage, page);
  const pied = (unite: string) =>
    parPage > 0 ? <PagineVue debut={p * parPage + 1} fin={Math.min((p + 1) * parPage, liste.length)} total={liste.length} unite={unite} p={p} pages={pages} onPage={setPage} /> : null;
  return { ref, vues, pied };
}

function LigneVide({ colonnes, children }: { colonnes: number; children: ReactNode }) {
  return (
    <tr className="is-vide">
      <td colSpan={colonnes}>{children}</td>
    </tr>
  );
}

const GROUPES: Array<{ cle: AttentionGroup; libelle: string }> = [
  { cle: "urgent", libelle: "Urgent" },
  { cle: "review", libelle: "À examiner" },
  { cle: "communication", libelle: "Messages" },
  { cle: "other", libelle: "Autres" },
];
const LIBELLE_GROUPE = Object.fromEntries(GROUPES.map((g) => [g.cle, g.libelle])) as Record<AttentionGroup, string>;
const ETAT_GRAVITE: Record<DashboardAttentionItem["severity"], string> = { critical: "is-retard", warning: "is-suivi", review: "is-action", information: "" };

/** À traiter : tout ce qui attend une action, du plus urgent au moins urgent (même file que l'onglet d'app comptobole). */
export function VueATraiter({ data, chargement }: { data: DashboardViewModel; chargement: boolean }) {
  const navigate = useNavigate();
  const [filtre, setFiltre] = useState<AttentionGroup | null>(null);
  const [recherche, setRecherche] = useState("");
  const q = sansAccents(recherche.trim());
  const items = data.attentionItems.filter((i) => (!filtre || i.group === filtre) && (!q || sansAccents(`${i.title} ${i.description}`).includes(q)));
  const filtres = GROUPES.map((g) => ({ ...g, n: data.attentionItems.filter((i) => i.group === g.cle).length })).filter((g) => g.n > 0);
  const vide = chargement && data.attentionItems.length === 0 ? "Lecture des collectes…" : data.attentionItems.length === 0 ? "Tout est à jour : rien n'attend votre action." : "Rien ne correspond.";
  const pg = usePageVue(items, filtre, recherche);
  return (
    <ZoneVue id="tdb-traiter" titre="À traiter" total={data.attentionItems.length} filtres={filtres} filtre={filtre} onFiltre={setFiltre} recherche={recherche} onRecherche={setRecherche} libelleRecherche="Chercher un client, une collecte" refCarte={pg.ref} pied={pg.pied("à traiter")}>
      <table>
        <thead>
          <tr>
            <th scope="col">Quoi</th>
            <th scope="col">Rubrique</th>
            <th scope="col">Où en est-on</th>
            <th scope="col"><span className="sr-only">Ouvrir</span></th>
          </tr>
        </thead>
        <tbody>
          {pg.vues.map((i) => (
            <tr key={i.id} onClick={() => navigate(i.route)}>
              <th scope="row">
                <Link to={i.route} onClick={(e) => e.stopPropagation()}>{i.title}</Link>
                <small>{i.description}</small>
              </th>
              <td>{LIBELLE_GROUPE[i.group]}</td>
              <td><span className={cn("tt-etat", ETAT_GRAVITE[i.severity])}>{i.badge}</span></td>
              <td className="is-fin"><ChevronRight aria-hidden="true" /></td>
            </tr>
          ))}
          {items.length === 0 && <LigneVide colonnes={4}>{vide}</LigneVide>}
        </tbody>
      </table>
      <ul className="tdb-fiches" aria-label="À traiter">
        {items.map((i) => (
          <li key={i.id}>
            <Link to={i.route}>
              <b>{i.title}</b>
              <span className={cn("tt-etat", ETAT_GRAVITE[i.severity])}>{i.badge}</span>
              <small>{i.description}</small>
            </Link>
          </li>
        ))}
        {items.length === 0 && <li className="tdb-fiches__vide">{vide}</li>}
      </ul>
    </ZoneVue>
  );
}

const PANIERS: Array<{ cle: DeadlineBucket; libelle: string; etat: string }> = [
  { cle: "overdue", libelle: "En retard", etat: "is-retard" },
  { cle: "today", libelle: "Aujourd'hui", etat: "is-action" },
  { cle: "week", libelle: "Cette semaine", etat: "is-suivi" },
  { cle: "later", libelle: "Plus tard", etat: "is-calme" },
];
const PANIER = Object.fromEntries(PANIERS.map((p) => [p.cle, p])) as Record<DeadlineBucket, (typeof PANIERS)[number]>;

type PresentationEcheances = "calendrier" | "liste";
const CLE_PRESENTATION = "camconsult:tableau-de-bord:echeances";
const lirePresentation = (): PresentationEcheances => {
  try {
    return localStorage.getItem(CLE_PRESENTATION) === "liste" ? "liste" : "calendrier";
  } catch {
    return "calendrier";
  }
};

/**
 * Échéances : les collectes ouvertes, en calendrier (par défaut, comme la vue du cabinet d'app comptobole) ou en liste, de la plus en
 * retard à la plus lointaine. Le dernier choix est gardé dans ce navigateur ; filtres et recherche valent pour les deux.
 */
export function VueEcheances({ data, chargement, now = new Date() }: { data: DashboardViewModel; chargement: boolean; now?: Date }) {
  const navigate = useNavigate();
  const [presentation, setPresentation] = useState<PresentationEcheances>(lirePresentation);
  const presenter = (p: PresentationEcheances) => {
    setPresentation(p);
    try {
      localStorage.setItem(CLE_PRESENTATION, p);
    } catch {
      /* stockage indisponible : le choix vaut pour cette visite */
    }
  };
  const [filtre, setFiltre] = useState<DeadlineBucket | null>(null);
  const [recherche, setRecherche] = useState("");
  const q = sansAccents(recherche.trim());
  const items = data.deadlines.filter((d) => (!filtre || d.bucket === filtre) && (!q || sansAccents(`${d.societeName} ${d.periode}`).includes(q)));
  const filtres = PANIERS.map((p) => ({ cle: p.cle, libelle: p.libelle, n: data.deadlines.filter((d) => d.bucket === p.cle).length }));
  const vide = chargement && data.deadlines.length === 0 ? "Lecture des collectes…" : data.deadlines.length === 0 ? "Aucune collecte ouverte n'a d'échéance." : "Rien ne correspond.";
  const pg = usePageVue(items, filtre, recherche, presentation);
  return (
    <ZoneVue
      id="tdb-echeances"
      titre="Échéances"
      total={data.deadlines.length}
      filtres={filtres}
      filtre={filtre}
      onFiltre={setFiltre}
      recherche={recherche}
      onRecherche={setRecherche}
      libelleRecherche="Chercher un client"
      carte={presentation === "calendrier" ? "tt-carte tdb-cal-carte" : undefined}
      refCarte={pg.ref}
      pied={presentation === "liste" ? pg.pied(items.length > 1 ? "échéances" : "échéance") : null}
      outils={
        <div className="tdb-presentation" role="group" aria-label="Présentation des échéances">
          <button type="button" aria-pressed={presentation === "liste"} onClick={() => presenter("liste")}>Liste</button>
          <button type="button" aria-pressed={presentation === "calendrier"} onClick={() => presenter("calendrier")}>Calendrier</button>
        </div>
      }
    >
      {presentation === "calendrier" ? (
        chargement && data.deadlines.length === 0 ? (
          <p className="tdb-cal__vide tdb-cal__chargement">{vide}</p>
        ) : (
          <CalendrierEcheances echeances={items} now={now} aucune={vide} />
        )
      ) : (
        <>
      <table>
        <thead>
          <tr>
            <th scope="col">Client</th>
            <th scope="col">Collecte</th>
            <th scope="col">À rendre le</th>
            <th scope="col">Quand</th>
            <th scope="col"><span className="sr-only">Ouvrir</span></th>
          </tr>
        </thead>
        <tbody>
          {pg.vues.map((d) => (
            <tr key={d.id} onClick={() => navigate(d.route)}>
              <th scope="row">
                <Link to={d.route} onClick={(e) => e.stopPropagation()}>{d.societeName}</Link>
              </th>
              <td>{d.periode}</td>
              <td>{jourCourt(d.echeance)}</td>
              <td><span className={cn("tt-etat", PANIER[d.bucket].etat)}>{d.badge}</span></td>
              <td className="is-fin"><ChevronRight aria-hidden="true" /></td>
            </tr>
          ))}
          {items.length === 0 && <LigneVide colonnes={5}>{vide}</LigneVide>}
        </tbody>
      </table>
      <ul className="tdb-fiches" aria-label="Échéances">
        {items.map((d) => (
          <li key={d.id}>
            <Link to={d.route}>
              <b>{d.societeName}</b>
              <span className={cn("tt-etat", PANIER[d.bucket].etat)}>{d.badge}</span>
              <small>Collecte {d.periode} · {jourCourt(d.echeance)}</small>
            </Link>
          </li>
        ))}
        {items.length === 0 && <li className="tdb-fiches__vide">{vide}</li>}
      </ul>
        </>
      )}
    </ZoneVue>
  );
}

/** Pages de l'activité : chaque page tient `parPage` lignes, l'en-tête d'un jour compris (répété en haut de page). 0 : une seule page. */
function decouperJours<G>(jours: Array<{ j: string; groupes: G[] }>, parPage: number): Array<Array<{ j: string; groupes: G[] }>> {
  if (!parPage) return [jours];
  const pages: Array<Array<{ j: string; groupes: G[] }>> = [];
  let page: Array<{ j: string; groupes: G[] }> = [];
  let place = parPage;
  for (const { j, groupes } of jours) {
    let reste = groupes;
    while (reste.length > 0) {
      if (place < 2) {
        pages.push(page);
        page = [];
        place = parPage;
      }
      const n = Math.min(reste.length, Math.max(1, place - 1));
      page.push({ j, groupes: reste.slice(0, n) });
      place -= n + 1;
      reste = reste.slice(n);
    }
  }
  if (page.length > 0 || pages.length === 0) pages.push(page);
  return pages;
}

const SOURCES: ActivitySource[] = ["Fichier", "Message", "Journal"];
const LIBELLE_SOURCE: Record<ActivitySource, string> = { Fichier: "Fichiers", Message: "Messages", Journal: "Journal" };
const ETAT_ACTION = { crea: "is-calme", modi: "is-action", supp: "is-retard", neutre: "" } as const;

/** Activité : fichiers déposés, messages et (administrateur) journal, les plus récents d'abord, rangés par jour. */
export function VueActivite({ data, canUseMessaging, now, admin }: { data: DashboardViewModel; canUseMessaging: boolean; now: Date; admin: boolean }) {
  const [source, setSource] = useState<ActivitySource | null>(null);
  const [recherche, setRecherche] = useState("");
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  const items = useMemo(() => buildActivityItems(data, canUseMessaging), [data, canUseMessaging]);
  const q = sansAccents(recherche.trim());
  const vus = items.filter((i) => (!source || i.source === source) && (!q || sansAccents(`${i.title} ${i.description}`).includes(q)));
  const filtres = SOURCES.filter((s) => (s !== "Message" || canUseMessaging) && (s !== "Journal" || admin)).map((s) => ({ cle: s, libelle: LIBELLE_SOURCE[s], n: items.filter((i) => i.source === s).length }));
  const jours = DAY_LABELS.map((j) => ({ j, groupes: groupConsecutive(vus.filter((i) => dayLabel(i.at, now) === j)) })).filter((x) => x.groupes.length > 0);
  const basculer = (cle: string) =>
    setOuverts((o) => {
      const n = new Set(o);
      if (n.has(cle)) n.delete(cle);
      else n.add(cle);
      return n;
    });
  const vide = items.length === 0 ? "Aucune activité récente." : "Rien ne correspond.";
  const { ref: refCarte, parPage } = useLignesVue();
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [source, recherche]);
  const pagesJours = useMemo(() => decouperJours(jours, parPage), [jours, parPage]);
  const p = Math.min(page, pagesJours.length - 1);
  const joursVus = pagesJours[p] ?? [];
  const nbGroupes = (js: Array<{ groupes: unknown[] }>) => js.reduce((t, x) => t + x.groupes.length, 0);
  const total = nbGroupes(jours);
  const avant = nbGroupes(pagesJours.slice(0, p).flat());
  const pied = parPage > 0 ? <PagineVue debut={avant + 1} fin={avant + nbGroupes(joursVus)} total={total} unite={total > 1 ? "lignes" : "ligne"} p={p} pages={pagesJours.length} onPage={setPage} /> : null;
  return (
    <ZoneVue
      id="tdb-activite"
      refCarte={refCarte}
      pied={pied}
      titre="Activité"
      total={items.length}
      filtres={filtres}
      filtre={source}
      onFiltre={setSource}
      recherche={recherche}
      onRecherche={setRecherche}
      libelleRecherche="Chercher dans l'activité"
      outils={admin && <Link className="tt-lien" to="/journal">Journal complet</Link>}
    >
      <table>
        <thead>
          <tr>
            <th scope="col">Quand</th>
            <th scope="col">Source</th>
            <th scope="col">Qui ou quoi</th>
            <th scope="col">Détail</th>
          </tr>
        </thead>
        {jours.length === 0 ? (
          <tbody>
            <LigneVide colonnes={4}>{vide}</LigneVide>
          </tbody>
        ) : (
          joursVus.map(({ j, groupes }) => (
            <tbody key={j}>
              <tr className="tdb-table__jour">
                <th scope="colgroup" colSpan={4}>{j}</th>
              </tr>
              {groupes.map((g) => {
                const premier = g.items[0];
                const plusieurs = g.items.length > 1;
                const action = premier.action ? ACTION_LABELS[premier.action] : null;
                const recent = j === "Aujourd'hui" || j === "Hier";
                return (
                  <tr key={g.key} className="is-statique">
                    <td><time dateTime={premier.at}>{(recent ? HEURE : JOUR_HEURE).format(new Date(premier.at))}</time></td>
                    <td><span className="tt-etat">{premier.source}</span></td>
                    <th scope="row">
                      {premier.route ? <Link to={premier.route}>{premier.title}</Link> : <b>{premier.title}</b>}
                      {action && <span className={cn("tt-etat tdb-table__action", ETAT_ACTION[action.tone])}>{plusieurs ? `${g.items.length} ${action.plural}` : action.label}</span>}
                      {premier.unread ? <span className="tt-etat is-action tdb-table__action">{pluriel(premier.unread, "non lu", "non lus")}</span> : null}
                    </th>
                    <td className="is-coupe">
                      {plusieurs && ouverts.has(g.key) ? (
                        <ul className="tdb-table__detail">{g.items.map((i) => <li key={i.id}>{HEURE.format(new Date(i.at))} · {i.description}</li>)}</ul>
                      ) : plusieurs ? g.items.map((i) => i.description).join(" · ") : premier.description}
                      {plusieurs && (
                        <button type="button" className="tt-lien tdb-table__plus" aria-expanded={ouverts.has(g.key)} onClick={() => basculer(g.key)}>
                          {ouverts.has(g.key) ? "Replier" : "Détail"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))
        )}
      </table>
      <ul className="tdb-fiches" aria-label="Activité">
        {vus.map((i) => (
          <li key={i.id}>
            {i.route ? (
              <Link to={i.route}>
                <b>{i.title}</b>
                <span className="tt-etat">{i.source}</span>
                <small>{dayLabel(i.at, now)}, {HEURE.format(new Date(i.at))} · {i.description}</small>
              </Link>
            ) : (
              <span className="tdb-fiches__ligne">
                <b>{i.title}</b>
                <span className="tt-etat">{i.source}</span>
                <small>{dayLabel(i.at, now)}, {HEURE.format(new Date(i.at))} · {i.description}</small>
              </span>
            )}
          </li>
        ))}
        {vus.length === 0 && <li className="tdb-fiches__vide">{vide}</li>}
      </ul>
    </ZoneVue>
  );
}

/** Équipe (administrateur) : la charge de chaque collaborateur, en cours et à faire, à l'échelle du plus chargé. */
export function VueEquipe({ data }: { data: DashboardViewModel }) {
  const navigate = useNavigate();
  const [recherche, setRecherche] = useState("");
  const q = sansAccents(recherche.trim());
  const equipe = [...data.team].sort((a, b) => a.name.localeCompare(b.name, "fr")).filter((m) => !q || sansAccents(m.name).includes(q));
  const max = Math.max(1, ...data.team.map((m) => m.open));
  const lien = (id: string) => `/taches?personne=${encodeURIComponent(id)}`;
  const vide = data.team.length === 0 ? "Aucun collaborateur dans le cabinet." : "Personne ne correspond.";
  const pg = usePageVue(equipe, recherche);
  return (
    <ZoneVue id="tdb-equipe" titre="Équipe" total={data.team.length} recherche={recherche} onRecherche={setRecherche} libelleRecherche="Chercher un collaborateur" refCarte={pg.ref} pied={pg.pied("collaborateurs")}>
      <table>
        <thead>
          <tr>
            <th scope="col">Collaborateur</th>
            <th scope="col" className="is-num">En cours</th>
            <th scope="col" className="is-num">À faire</th>
            <th scope="col" className="is-num">Terminées</th>
            <th scope="col">Charge</th>
            <th scope="col"><span className="sr-only">Ouvrir</span></th>
          </tr>
        </thead>
        <tbody>
          {pg.vues.map((m) => (
            <tr key={m.id} className={cn(!m.active && "is-inactif")} onClick={() => navigate(lien(m.id))}>
              <th scope="row">
                <span className="tdb-collab">
                  <span className="tdb-ini" aria-hidden="true">
                    {m.initials}
                    {m.online && <i className="tdb-presence" />}
                  </span>
                  <span>
                    <Link to={lien(m.id)} onClick={(e) => e.stopPropagation()} aria-label={`${m.name} : ${m.enCours} en cours, ${m.aFaire} à faire, ${m.done} terminées`}>{m.name}</Link>
                    <small>{m.online ? "En ligne" : m.active ? "Hors ligne" : "Compte inactif"}</small>
                  </span>
                </span>
              </th>
              <td className="is-num">{m.enCours}</td>
              <td className="is-num">{m.aFaire}</td>
              <td className="is-num">{m.done}</td>
              <td>
                <span className="tdb-barre" aria-hidden="true">
                  <i className="is-cours" style={{ width: `${(m.enCours / max) * 100}%` }} />
                  <i className="is-faire" style={{ width: `${(m.aFaire / max) * 100}%` }} />
                </span>
              </td>
              <td className="is-fin"><ChevronRight aria-hidden="true" /></td>
            </tr>
          ))}
          {equipe.length === 0 && <LigneVide colonnes={6}>{vide}</LigneVide>}
        </tbody>
      </table>
      <ul className="tdb-fiches" aria-label="Équipe">
        {equipe.map((m) => (
          <li key={m.id}>
            <Link to={lien(m.id)}>
              <b>{m.name}</b>
              <span className="tt-etat">{m.open} ouvertes</span>
              <small>{m.enCours} en cours · {m.aFaire} à faire · {pluriel(m.done, "terminée")}</small>
            </Link>
          </li>
        ))}
        {equipe.length === 0 && <li className="tdb-fiches__vide">{vide}</li>}
      </ul>
    </ZoneVue>
  );
}
