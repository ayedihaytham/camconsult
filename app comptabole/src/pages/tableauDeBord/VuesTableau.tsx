import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { DashboardAttentionItem, DashboardDeadline, DashboardViewModel, AttentionGroup, DeadlineBucket } from "@/lib/dashboard/dashboardData";
import { ACTION_LABELS, DAY_LABELS, buildActivityItems, dayLabel, groupConsecutive, type ActivitySource } from "@/lib/dashboard/activityFeed";
import { jourCourt } from "@/lib/taches/boiteAFiches";
import { cn } from "@/lib/utils";

/**
 * Les vues du tableau de bord du cabinet, reprises d'app comptobole (onglets À traiter, Échéances, Activité, Équipe) dans le dessin de
 * la table : mêmes règles de calcul (buildDashboardData, activityFeed), présentation en cartes et listes du tableau de bord.
 */
export type VueTableau = "jour" | "traiter" | "echeances" | "activite" | "equipe";

export const VUES: Array<{ cle: VueTableau; libelle: string; adminSeul?: boolean }> = [
  { cle: "jour", libelle: "Aujourd'hui" },
  { cle: "traiter", libelle: "À traiter" },
  { cle: "echeances", libelle: "Échéances" },
  { cle: "activite", libelle: "Activité" },
  { cle: "equipe", libelle: "Équipe", adminSeul: true },
];

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;
const HEURE = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const JOUR_HEURE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Les vues proposées : l'Équipe reste à l'administrateur, comme dans app comptobole. */
export function vuesPermises(admin: boolean) {
  return VUES.filter((v) => !v.adminSeul || admin);
}

export function BarreVues({ vue, onVue, admin }: { vue: VueTableau; onVue: (v: VueTableau) => void; admin: boolean }) {
  return (
    <nav className="tt-filtres tdb-vues" aria-label="Vues du tableau de bord">
      {vuesPermises(admin).map((v) => (
        <button key={v.cle} type="button" className="tt-filtre" aria-pressed={vue === v.cle} onClick={() => onVue(v.cle)}>
          {v.libelle}
        </button>
      ))}
    </nav>
  );
}

const GROUPES: Array<{ cle: AttentionGroup; titre: string; aide: string }> = [
  { cle: "urgent", titre: "Urgent", aide: "Collectes en retard, puis renvoyées pour correction." },
  { cle: "review", titre: "À examiner", aide: "Collectes transmises par les clients, fiches à compléter." },
  { cle: "communication", titre: "Messages", aide: "Conversations avec des messages non lus." },
  { cle: "other", titre: "Autres", aide: "Notifications non lues et bordereaux à pointer." },
];

const TON: Record<DashboardAttentionItem["severity"], string> = { critical: "is-rouge", warning: "is-ambre", review: "is-bleu", information: "is-gris" };

/** À traiter : tout ce qui attend une action, groupé par urgence (même file que l'onglet « À traiter » d'app comptobole). */
export function VueATraiter({ data, chargement }: { data: DashboardViewModel; chargement: boolean }) {
  const groupes = GROUPES.map((g) => ({ ...g, items: data.attentionItems.filter((i) => i.group === g.cle) })).filter((g) => g.items.length > 0);
  if (chargement && data.attentionItems.length === 0) return <p className="tdb-carte__vide">Lecture des collectes…</p>;
  if (groupes.length === 0) return <p className="tt-carte tdb-vue__vide">Tout est à jour : rien n'attend votre action.</p>;
  return (
    <div className="tdb-colonnes">
      {groupes.map((g) => (
        <section key={g.cle} className="tt-carte tdb-carte" aria-labelledby={`tdb-at-${g.cle}`}>
          <header>
            <h3 id={`tdb-at-${g.cle}`}>{g.titre}</h3>
            <span className={cn("tt-compteur", g.cle === "urgent" && "is-rouge")}>{g.items.length}</span>
          </header>
          <p className="tdb-carte__texte">{g.aide}</p>
          <ul className="tdb-liste tdb-marques">
            {g.items.map((i) => (
              <li key={i.id} className={TON[i.severity]}>
                <Link to={i.route}>
                  <b>{i.title}</b>
                  <small>{i.description}</small>
                </Link>
                <span className="tdb-liste__depuis">{i.badge}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const PANIERS: Array<{ cle: DeadlineBucket; titre: string }> = [
  { cle: "overdue", titre: "En retard" },
  { cle: "today", titre: "Aujourd'hui" },
  { cle: "week", titre: "Cette semaine" },
  { cle: "later", titre: "Plus tard" },
];

/** Échéances : les collectes ouvertes rangées par date limite (en retard, aujourd'hui, cette semaine, plus tard). */
export function VueEcheances({ data, chargement }: { data: DashboardViewModel; chargement: boolean }) {
  const paniers = PANIERS.map((p) => ({ ...p, items: data.deadlines.filter((d) => d.bucket === p.cle) }));
  if (chargement && data.deadlines.length === 0) return <p className="tdb-carte__vide">Lecture des collectes…</p>;
  if (data.deadlines.length === 0) return <p className="tt-carte tdb-vue__vide">Aucune collecte ouverte n'a d'échéance.</p>;
  return (
    <div className="tdb-colonnes">
      {paniers.map((p) => (
        <section key={p.cle} className={cn("tt-carte tdb-carte", p.cle === "overdue" && p.items.length > 0 && "is-retard")} aria-labelledby={`tdb-ec-${p.cle}`}>
          <header>
            <h3 id={`tdb-ec-${p.cle}`}>{p.titre}</h3>
            <span className={cn("tt-compteur", p.cle === "overdue" && p.items.length > 0 && "is-rouge")}>{p.items.length}</span>
          </header>
          {p.items.length === 0 ? (
            <p className="tdb-carte__vide">Aucune échéance.</p>
          ) : (
            <ul className="tdb-liste">
              {p.items.map((d: DashboardDeadline) => (
                <li key={d.id}>
                  <Link to={d.route}>
                    <b>{d.societeName}</b>
                    <small>
                      Collecte {d.periode} · {jourCourt(d.echeance)}
                    </small>
                  </Link>
                  <span className={cn("tdb-liste__depuis", d.bucket === "overdue" && "tdb-rouge")}>{d.badge}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

const SOURCES: ActivitySource[] = ["Fichier", "Message", "Journal"];
const LIBELLE_SOURCE: Record<ActivitySource, string> = { Fichier: "Fichiers", Message: "Messages", Journal: "Journal" };

/** Activité : fichiers déposés, messages et (administrateur) journal, les plus récents d'abord, par jour. */
export function VueActivite({ data, canUseMessaging, now, admin }: { data: DashboardViewModel; canUseMessaging: boolean; now: Date; admin: boolean }) {
  const [source, setSource] = useState<ActivitySource | null>(null);
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  const items = useMemo(() => buildActivityItems(data, canUseMessaging), [data, canUseMessaging]);
  const sources = SOURCES.filter((s) => (s !== "Message" || canUseMessaging) && (s !== "Journal" || admin));
  const vus = source ? items.filter((i) => i.source === source) : items;
  const jours = DAY_LABELS.map((j) => ({ j, groupes: groupConsecutive(vus.filter((i) => dayLabel(i.at, now) === j)) })).filter((x) => x.groupes.length > 0);
  return (
    <section className="tt-carte tdb-carte tdb-activite" aria-labelledby="tdb-activite">
      <header>
        <h3 id="tdb-activite">Activité récente</h3>
        <span className="tt-compteur">{items.length}</span>
        {admin && (
          <Link className="tt-lien" to="/journal">
            Journal complet
          </Link>
        )}
      </header>
      <div className="tt-filtres" role="group" aria-label="Filtrer l'activité par source">
        {sources.map((s) => (
          <button key={s} type="button" className="tt-filtre" aria-pressed={source === s} onClick={() => setSource(source === s ? null : s)}>
            {LIBELLE_SOURCE[s]}
            <b>{items.filter((i) => i.source === s).length}</b>
          </button>
        ))}
      </div>
      {jours.length === 0 ? (
        <p className="tdb-carte__vide">Aucune activité récente.</p>
      ) : (
        jours.map(({ j, groupes }) => (
          <div key={j} className="tdb-jour">
            <h4>{j}</h4>
            <ul className="tdb-liste">
              {groupes.map((g) => {
                const premier = g.items[0];
                const plusieurs = g.items.length > 1;
                const action = premier.action ? ACTION_LABELS[premier.action] : null;
                const ouvert = ouverts.has(g.key);
                const date = j === "Aujourd'hui" || j === "Hier" ? HEURE.format(new Date(premier.at)) : JOUR_HEURE.format(new Date(premier.at));
                const corps = (
                  <>
                    <b>
                      {premier.title}
                      {action && <span className={cn("tdb-action", `is-${action.tone}`)}>{plusieurs ? `${g.items.length} ${action.plural}` : action.label}</span>}
                      {premier.unread ? <span className="tdb-action is-modi">{pluriel(premier.unread, "non lu", "non lus")}</span> : null}
                    </b>
                    <small>{plusieurs && !ouvert ? g.items.map((i) => i.description).join(" · ") : premier.description}</small>
                  </>
                );
                return (
                  <li key={g.key} className="tdb-evenement">
                    <time dateTime={premier.at}>{date}</time>
                    <span className={cn("tdb-source", `is-${premier.source.toLowerCase()}`)}>{premier.source}</span>
                    {premier.route ? <Link to={premier.route}>{corps}</Link> : <span className="tdb-evenement__corps">{corps}</span>}
                    {plusieurs && (
                      <button
                        type="button"
                        className="tt-lien"
                        aria-expanded={ouvert}
                        onClick={() => setOuverts((o) => {
                          const n = new Set(o);
                          if (n.has(g.key)) n.delete(g.key);
                          else n.add(g.key);
                          return n;
                        })}
                      >
                        {ouvert ? "Replier" : "Détail"}
                      </button>
                    )}
                    {plusieurs && ouvert && (
                      <ul className="tdb-evenement__detail">
                        {g.items.map((i) => (
                          <li key={i.id}>
                            {HEURE.format(new Date(i.at))} · {i.description}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

/** Équipe (administrateur) : la charge de chaque collaborateur, en cours et à faire, à l'échelle du plus chargé. */
export function VueEquipe({ data }: { data: DashboardViewModel }) {
  const equipe = [...data.team].sort((a, b) => a.name.localeCompare(b.name, "fr"));
  const max = Math.max(1, ...equipe.map((m) => m.open));
  if (equipe.length === 0) return <p className="tt-carte tdb-vue__vide">Aucun collaborateur dans le cabinet.</p>;
  return (
    <section className="tt-carte tdb-carte" aria-labelledby="tdb-equipe">
      <header>
        <h3 id="tdb-equipe">Charge de l'équipe</h3>
        <span className="tt-compteur">{equipe.length}</span>
      </header>
      <ul className="tdb-equipe">
        {equipe.map((m) => (
          <li key={m.id} className={cn(!m.active && "is-inactif")}>
            <Link to={`/taches?personne=${encodeURIComponent(m.id)}`} aria-label={`${m.name} : ${m.enCours} en cours, ${m.aFaire} à faire, ${m.done} terminées`}>
              <span className="tdb-ini" aria-hidden="true">
                {m.initials}
                {m.online && <i className="tdb-presence" />}
              </span>
              <span className="tdb-equipe__nom">
                <b>{m.name}</b>
                <small>
                  {m.enCours} en cours · {m.aFaire} à faire · {pluriel(m.done, "terminée")}
                  {!m.active && " · compte inactif"}
                </small>
              </span>
              <span className="tdb-equipe__barre" aria-hidden="true">
                <i className="is-cours" style={{ width: `${(m.enCours / max) * 100}%` }} />
                <i className="is-faire" style={{ width: `${(m.aFaire / max) * 100}%` }} />
              </span>
              <b className="tdb-equipe__n">{m.open}</b>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
