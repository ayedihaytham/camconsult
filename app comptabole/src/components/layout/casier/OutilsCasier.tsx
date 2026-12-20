import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, Building2, ChevronDown, Mail, MailOpen, Trash2, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { listerSessions, revoquerSession, type SessionAppareil } from "@/lib/appareils";
import { usePageTour } from "@/components/tour/TourProvider";
import { usePermissions } from "@/hooks/usePermissions";
import { useChoisirSociete, useSocieteActive } from "@/hooks/useSocieteActive";
import { CHOIX_PALETTE_VISIBLE, THEMES, type ThemeId } from "@/lib/theme";
import { cn, formatRelative, toTitleCase } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useData, useNotifications, useSocietes } from "@/store/data";
import { useDossiersOuverts } from "@/store/dossiersOuverts";
import { CATEGORIES_NOTIFICATION, typeNotificationActif, useNotificationPrefs } from "@/store/notificationPrefs";
import { sectionDe, useReprise } from "@/store/reprise";
import { useUi } from "@/store/ui";
import { fluxEnDirectVivant } from "@/lib/liveEvents";
import type { AppNotification } from "@/types";
import { labelDeChemin } from "../breadcrumbs";
import "./casier.css";

type IdVolet = "societe" | "aide" | "courrier" | "compte";

/**
 * Un seul volet ouvert à la fois. Échap ou un clic ailleurs le ferme et rend le focus à son bouton. Le volet porte role="dialog" et
 * data-state="open" : tant qu'il est ouvert, Échap ne rouvre pas le Sommaire (src/components/layout/shell/raccourcis.ts).
 */
function useVolets(zone: RefObject<HTMLElement>) {
  const [ouvert, setOuvert] = useState<IdVolet | null>(null);
  const declencheur = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!ouvert) return;
    const fermer = (rendreFocus: boolean) => {
      setOuvert(null);
      if (rendreFocus) declencheur.current?.focus();
    };
    const clic = (e: MouseEvent) => {
      if (zone.current && !zone.current.contains(e.target as Node)) fermer(false);
    };
    const touche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      fermer(true);
    };
    document.addEventListener("mousedown", clic);
    window.addEventListener("keydown", touche, true);
    return () => {
      document.removeEventListener("mousedown", clic);
      window.removeEventListener("keydown", touche, true);
    };
  }, [ouvert, zone]);
  return {
    ouvert,
    basculer: (id: IdVolet, bouton: HTMLElement) => {
      declencheur.current = bouton;
      setOuvert((o) => (o === id ? null : id));
    },
    ouvrir: (id: IdVolet) => setOuvert(id),
    fermer: () => setOuvert(null),
  };
}

function Volet({ id, titre, children }: { id: string; titre: string; children: ReactNode }) {
  return (
    <section id={id} className="cs-volet" role="dialog" aria-label={titre} data-state="open">
      {children}
    </section>
  );
}

/**
 * Les outils du casier : la société active (et les dossiers ouverts), l'aide de la page, le courrier (notifications) et le compte.
 * Les mêmes dans la barre des modules et dans le coin de l'accueil. Toute la logique vient des stores existants ; rien n'est inventé.
 */
export function OutilsCasier({ className }: { className?: string }) {
  const zone = useRef<HTMLDivElement>(null);
  const v = useVolets(zone);
  const { lectureSeule } = usePermissions();
  const idSociete = useId();
  const idAide = useId();
  const idCourrier = useId();
  const idCompte = useId();
  const active = useSocieteActive();
  const ouvrirDossier = useDossiersOuverts((s) => s.ouvrir);

  // Toute société rendue active (volet, adresse, palette) devient un dossier ouvert.
  useEffect(() => {
    if (active) ouvrirDossier(active.id);
  }, [active, ouvrirDossier]);

  const { tour, contextTour, invitation, dismissInvitation, start, startContext } = usePageTour();
  const boutonAide = useRef<HTMLButtonElement>(null);
  const boutonCompte = useRef<HTMLButtonElement>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // « Module précédent » à la place de l'Aide (20/12/2026) ; la visite guidée passe dans le menu du compte.
  const modulePrecedent = useReprise((s) => s.module);
  const retourModule = modulePrecedent && sectionDe(modulePrecedent) !== sectionDe(pathname) ? modulePrecedent : null;
  const sommaireOpen = useUi((s) => s.sommaireOpen);
  // Première visite d'une page qui a une visite guidée : le volet d'aide s'ouvre de lui-même, une fois.
  useEffect(() => {
    if (invitation && !sommaireOpen) v.ouvrir("aide");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invitation, sommaireOpen]);
  const lancerVisite = () => {
    v.fermer();
    const declencheur = boutonAide.current ?? boutonCompte.current;
    if (contextTour) startContext(declencheur);
    else start(declencheur);
  };

  const notifications = useCourrier();
  const { session } = useAuth();
  const nom = toTitleCase(session?.nom ?? "Utilisateur");
  const initiales =
    nom
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0])
      .join("")
      .toUpperCase() || "?";

  return (
    <div ref={zone} className={cn("cs-outils", className)} role="group" aria-label="Société active, module précédent, courrier et compte">
      {!lectureSeule && (
        <button
          type="button"
          className={cn("cs-etiquette", active && "is-active")}
          aria-expanded={v.ouvert === "societe"}
          aria-controls={v.ouvert === "societe" ? idSociete : undefined}
          aria-label={active ? `Société active : ${active.raisonSociale}. Changer de société` : "Choisir la société sur laquelle travailler"}
          onClick={(e) => v.basculer("societe", e.currentTarget)}
        >
          <i aria-hidden="true" />
          <Building2 className="cs-etiquette__icone" aria-hidden="true" />
          <span>{active ? active.raisonSociale : "Toutes les sociétés"}</span>
          <ChevronDown className="cs-etiquette__chevron" aria-hidden="true" />
        </button>
      )}
      {retourModule && (
        <button
          ref={boutonAide}
          type="button"
          className="cs-plaque cs-precedent"
          aria-label={`Revenir au module précédent : ${labelDeChemin(retourModule)}`}
          title={`Revenir à ${labelDeChemin(retourModule)}`}
          onClick={() => {
            v.fermer();
            navigate(retourModule);
          }}
        >
          <Undo2 className="cs-plaque__icone" aria-hidden="true" />
          <span>{labelDeChemin(retourModule)}</span>
        </button>
      )}
      <button
        type="button"
        className="cs-plaque"
        aria-expanded={v.ouvert === "courrier"}
        aria-controls={v.ouvert === "courrier" ? idCourrier : undefined}
        aria-label={`Courrier, ${notifications.nonLues} non ${notifications.nonLues > 1 ? "lues" : "lue"}`}
        onClick={(e) => {
          notifications.demanderPermission();
          v.basculer("courrier", e.currentTarget);
        }}
      >
        <span className="cs-enveloppe" aria-hidden="true" />
        <Bell className="cs-plaque__icone" aria-hidden="true" />
        <span>Courrier</span>
        {notifications.nonLues > 0 && <b aria-hidden="true">{notifications.nonLues > 99 ? "99+" : notifications.nonLues}</b>}
      </button>
      <button
        type="button"
        ref={boutonCompte}
        className="cs-cachet-compte"
        aria-expanded={v.ouvert === "compte"}
        aria-controls={v.ouvert === "compte" ? idCompte : undefined}
        aria-label={`Compte de ${nom}`}
        onClick={(e) => v.basculer("compte", e.currentTarget)}
      >
        {initiales}
      </button>

      {v.ouvert === "societe" && (
        <Volet id={idSociete} titre="Société active">
          <VoletSociete onFini={v.fermer} />
        </Volet>
      )}
      {v.ouvert === "aide" && tour && (
        <Volet id={idAide} titre="Découvrir cette page">
          <h2>Découvrir cette page</h2>
          <p>Une courte visite montre les commandes utiles de « {tour.title} ».</p>
          <div className="cs-actions">
            <button type="button" className="cs-bouton is-plein" onClick={lancerVisite} autoFocus>
              Lancer la visite
            </button>
            <button
              type="button"
              className="cs-bouton"
              onClick={() => {
                dismissInvitation();
                v.fermer();
              }}
            >
              Plus tard
            </button>
          </div>
        </Volet>
      )}
      {v.ouvert === "courrier" && (
        <Volet id={idCourrier} titre="Le courrier">
          <VoletCourrier courrier={notifications} onFini={v.fermer} />
        </Volet>
      )}
      {v.ouvert === "compte" && (
        <Volet id={idCompte} titre="Compte">
          <VoletCompte nom={nom} initiales={initiales} onFini={v.fermer} onVisite={tour ? lancerVisite : undefined} />
        </Volet>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- Société active et dossiers ouverts */

function VoletSociete({ onFini }: { onFini: () => void }) {
  const { canSeeSociete } = usePermissions();
  const societes = useSocietes();
  const active = useSocieteActive();
  const choisir = useChoisirSociete();
  const ids = useDossiersOuverts((s) => s.ids);
  const fermerDossier = useDossiersOuverts((s) => s.fermer);
  const [recherche, setRecherche] = useState("");

  const visibles = useMemo(
    () => societes.filter((s) => canSeeSociete(s.id)).sort((a, b) => a.raisonSociale.localeCompare(b.raisonSociale, "fr", { numeric: true })),
    // canSeeSociete change à chaque rendu : la liste ne dépend que des sociétés.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [societes],
  );
  const ouverts = ids.map((id) => visibles.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => Boolean(s));
  const q = recherche.trim().toLocaleLowerCase("fr");
  const resultats = q ? visibles.filter((s) => `${s.raisonSociale} ${s.code}`.toLocaleLowerCase("fr").includes(q)) : visibles;
  const prendre = (id: string | null) => {
    choisir(id);
    onFini();
  };

  return (
    <>
      <h2>Société active</h2>
      <input
        className="cs-recherche"
        type="search"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && resultats[0]) prendre(resultats[0].id);
        }}
        placeholder="Rechercher une société"
        aria-label="Rechercher une société"
        autoFocus
      />
      {!q && (
        <button type="button" className="cs-ligne" aria-current={!active} onClick={() => prendre(null)}>
          Toutes les sociétés
        </button>
      )}
      {!q && ouverts.length > 0 && (
        <>
          <h3>Dossiers ouverts</h3>
          <ul aria-label="Dossiers ouverts">
            {ouverts.map((s) => (
              <li key={s.id} className="cs-ouvert">
                <button type="button" className="cs-ligne" aria-current={active?.id === s.id} onClick={() => prendre(s.id)}>
                  {s.raisonSociale}
                </button>
                <button type="button" className="cs-ouvert__fermer" aria-label={`Fermer le dossier ${s.raisonSociale}`} onClick={() => fermerDossier(s.id)}>
                  <X size={15} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <h3>Toutes les sociétés</h3>
        </>
      )}
      <ul aria-label="Sociétés">
        {resultats.map((s) => (
          <li key={s.id}>
            <button type="button" className="cs-ligne" aria-current={active?.id === s.id} onClick={() => prendre(s.id)}>
              <span>
                {s.raisonSociale}
                {s.code && <small> {s.code}</small>}
              </span>
            </button>
          </li>
        ))}
        {resultats.length === 0 && (
          <li>
            <p>Aucune société ne correspond à « {recherche.trim()} ».</p>
          </li>
        )}
      </ul>
    </>
  );
}

/* ---------------------------------------------------------------- Courrier (notifications) */

const ETAT_NOTIFICATION: Record<string, "retard" | "action" | "suivi"> = { collecte: "action", apurement: "action", tache_assignee: "retard", tache_statut: "suivi", tache_modifiee: "suivi" };

function useCourrier() {
  const toutes = useNotifications();
  const refresh = useData((s) => s.refreshNotifications);
  const typesMasques = useNotificationPrefs((s) => s.typesMasques);
  useEffect(() => {
    // Sondage de secours toutes les 20 s, seulement si le flux en direct s'est tu ; le retour sur l'onglet est rattrapé par src/lib/liveEvents.ts.
    const id = setInterval(() => {
      if (!fluxEnDirectVivant()) void refresh();
    }, 20_000);
    return () => clearInterval(id);
  }, [refresh]);
  const liste = useMemo(() => toutes.filter((n) => typeNotificationActif(n.type, typesMasques)), [toutes, typesMasques]);
  return {
    liste,
    nonLues: liste.filter((n) => !n.lu).length,
    // Les notifications du navigateur se demandent sur un geste (ouverture du courrier), jamais au chargement.
    demanderPermission: () => {
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
        try {
          void Notification.requestPermission().catch(() => {});
        } catch {
          /* navigateur sans cette API */
        }
      }
    },
  };
}

function VoletCourrier({ courrier, onFini }: { courrier: ReturnType<typeof useCourrier>; onFini: () => void }) {
  const navigate = useNavigate();
  const markRead = useData((s) => s.markNotificationsRead);
  const markUnread = useData((s) => s.markNotificationsUnread);
  const supprimer = useData((s) => s.deleteNotification);
  const effacerLues = useData((s) => s.clearReadNotifications);
  const typesMasques = useNotificationPrefs((s) => s.typesMasques);
  const basculerCategorie = useNotificationPrefs((s) => s.basculerCategorie);
  const toutActiver = useNotificationPrefs((s) => s.toutActiver);
  const societes = useSocietes();
  const [reglages, setReglages] = useState(false);
  const [filtre, setFiltre] = useState<"toutes" | "non_lues">("toutes");
  const [aSupprimer, setASupprimer] = useState<string | null>(null);
  const lues = courrier.liste.length - courrier.nonLues;
  const montrees = filtre === "non_lues" ? courrier.liste.filter((n) => !n.lu) : courrier.liste;
  const groupes = useMemo(() => {
    const jour = new Date().toDateString();
    const duJour = montrees.filter((n) => new Date(n.creeLe).toDateString() === jour);
    const avant = montrees.filter((n) => new Date(n.creeLe).toDateString() !== jour);
    return [
      { titre: "Aujourd'hui", items: duJour },
      { titre: "Plus tôt", items: avant },
    ].filter((g) => g.items.length > 0);
  }, [montrees]);
  /** « Atlas Conseil SARL, Collectes » : la société citée dans le lien, si on la connaît, et le module de destination. */
  const contexte = (n: AppNotification) => {
    const chemin = (n.lien || "").split("?")[0];
    const societe = chemin.split("/").filter(Boolean).map((seg) => societes.find((x) => x.id === seg)?.raisonSociale).find(Boolean);
    return [societe, n.lien ? labelDeChemin(n.lien) : null].filter(Boolean).join(", ");
  };

  const ouvrir = (n: AppNotification) => {
    if (!n.lu) void markRead([n.id]);
    onFini();
    navigate(n.lien || "/taches");
  };

  if (reglages)
    return (
      <>
        <h2>
          Ce que je reçois
          <button type="button" className="cs-lien-texte" onClick={() => setReglages(false)}>
            Revenir au courrier
          </button>
        </h2>
        <button type="button" className="cs-lien-texte" disabled={typesMasques.length === 0} onClick={toutActiver}>
          Tout activer
        </button>
        <ul>
          {CATEGORIES_NOTIFICATION.map((c) => (
            <li key={c.cle}>
              <label className="cs-choix">
                <input type="checkbox" checked={!c.types.some((t) => typesMasques.includes(t))} onChange={(e) => basculerCategorie(c.cle, e.target.checked)} />
                <span>
                  {c.libelle}
                  <small>{c.description}</small>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </>
    );

  return (
    <>
      <h2>
        Le courrier
        {courrier.nonLues > 0 && (
          <button type="button" className="cs-lien-texte" onClick={() => void markRead()}>
            Tout marquer comme lu
          </button>
        )}
      </h2>
      {courrier.liste.length > 0 && (
        <div className="cs-filtre" role="group" aria-label="Filtrer le courrier">
          <button type="button" aria-pressed={filtre === "toutes"} onClick={() => setFiltre("toutes")}>Tout ({courrier.liste.length})</button>
          <button type="button" aria-pressed={filtre === "non_lues"} onClick={() => setFiltre("non_lues")}>Non lues ({courrier.nonLues})</button>
        </div>
      )}
      {courrier.liste.length === 0 ? (
        <p>Aucun courrier. Les tâches assignées, les collectes transmises et les messages arriveront ici.</p>
      ) : montrees.length === 0 ? (
        <p>Tout est lu.</p>
      ) : (
        groupes.map((g) => (
          <section key={g.titre} aria-label={g.titre}>
            <h3>{g.titre}</h3>
            <ul>
              {g.items.slice(0, 60).map((n) => (
                <li key={n.id} className="cs-lettre-ligne">
                  <button type="button" className={cn("cs-lettre", n.lu && "is-lue")} onClick={() => ouvrir(n)}>
                    <span className={cn("cs-enveloppe", `is-${ETAT_NOTIFICATION[n.type] ?? "suivi"}`)} aria-hidden="true" />
                    <span>
                      <b>
                        {!n.lu && <span className="sr-only">Non lu : </span>}
                        {n.titre}
                      </b>
                      {n.corps && <span>{n.corps}</span>}
                      <small>
                        {formatRelative(n.creeLe)}
                        {contexte(n) ? `, ${contexte(n)}` : ""}
                      </small>
                    </span>
                  </button>
                  {aSupprimer === n.id ? (
                    <span className="cs-lettre-actions" role="group" aria-label="Supprimer cette notification ?">
                      <button type="button" className="cs-lien-texte is-rouge" onClick={() => (void supprimer(n.id), setASupprimer(null))}>Supprimer</button>
                      <button type="button" className="cs-lien-texte" onClick={() => setASupprimer(null)}>Annuler</button>
                    </span>
                  ) : (
                    <span className="cs-lettre-actions">
                      {n.lu ? (
                        <button type="button" className="cs-mini" aria-label="Marquer comme non lu" title="Marquer comme non lu" onClick={() => void markUnread([n.id])}><Mail aria-hidden="true" /></button>
                      ) : (
                        <button type="button" className="cs-mini" aria-label="Marquer comme lu" title="Marquer comme lu" onClick={() => void markRead([n.id])}><MailOpen aria-hidden="true" /></button>
                      )}
                      <button type="button" className="cs-mini" aria-label="Supprimer la notification" title="Supprimer" onClick={() => setASupprimer(n.id)}><Trash2 aria-hidden="true" /></button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      <div className="cs-actions">
        <button type="button" className="cs-lien-texte" onClick={() => setReglages(true)}>
          Choisir ce que je reçois
        </button>
        {lues > 0 && (
          <button type="button" className="cs-lien-texte" onClick={() => void effacerLues()}>
            Effacer les {lues} lues
          </button>
        )}
      </div>
    </>
  );
}

/* ---------------------------------------------------------------- Compte */

function VoletCompte({ nom, initiales, onFini, onVisite }: { nom: string; initiales: string; onFini: () => void; onVisite?: () => void }) {
  const [vue, setVue] = useState<"menu" | "appareils" | "autres">("menu");
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const reprise = useReprise((s) => s.chemin);
  const isAdmin = session?.role === "admin";
  const role = isAdmin ? "Administrateur du cabinet" : (session?.fonction ?? "");
  const aller = (chemin: string) => {
    onFini();
    navigate(chemin);
  };

  async function seDeconnecter() {
    await logout();
    toast.success("Vous êtes déconnecté");
    navigate("/login", { replace: true });
  }

  if (vue === "appareils") return <VoletAppareils onRetour={() => setVue("menu")} />;
  if (vue === "autres") return <VoletAutres onRetour={() => setVue("menu")} onFini={onFini} />;

  return (
    <>
      <div className="cs-identite">
        <span className="cs-cachet-compte" aria-hidden="true">
          {initiales}
        </span>
        <div>
          <b>{nom}</b>
          {role && <span>{role}</span>}
        </div>
      </div>
      <div className="cs-menu">
        {pathname !== "/" && (
          <Link to="/" onClick={onFini}>
            Revenir à l'accueil
          </Link>
        )}
        {reprise && reprise.split("?")[0] !== pathname && (
          <button type="button" onClick={() => aller(reprise)}>
            Reprendre : {labelDeChemin(reprise)}
          </button>
        )}
        {isAdmin && (
          <button type="button" onClick={() => aller("/parametres")}>
            Mon profil
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            onFini();
            useUi.getState().setPaletteOpen(true);
          }}
        >
          Aller à une page <kbd>Ctrl K</kbd>
        </button>
        {onVisite && (
          <button type="button" onClick={onVisite}>
            Découvrir cette page
          </button>
        )}
        <button type="button" onClick={() => setVue("appareils")}>
          Sécurité et appareils
        </button>
        <button type="button" onClick={() => setVue("autres")}>
          Déconnecter mes autres appareils
        </button>
      </div>
      {CHOIX_PALETTE_VISIBLE && (
        <>
          <h3>Palette de l'application</h3>
          <div className="cs-palettes" role="group" aria-label="Palette de l'application">
            {THEMES.map((t) => (
              <button key={t.id} type="button" className="cs-palette" aria-pressed={theme === t.id} onClick={() => setTheme(t.id as ThemeId)}>
                <i aria-hidden="true">
                  {t.apercu.map((c) => (
                    <span key={c} style={{ background: c }} />
                  ))}
                </i>
                {t.label}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="cs-menu">
        <button type="button" className="is-sortie" onClick={() => void seDeconnecter()}>
          Se déconnecter
        </button>
      </div>
    </>
  );
}

const depuis = (iso: string) => new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Mes appareils connectés, dans le volet du compte : un appareil inconnu ou perdu se déconnecte d'ici. */
function VoletAppareils({ onRetour }: { onRetour: () => void }) {
  const deconnecterAutres = useAuth((s) => s.deconnecterAutresAppareils);
  const [sessions, setSessions] = useState<SessionAppareil[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const [enCours, setEnCours] = useState<string | null>(null);
  const recharger = useCallback(async () => {
    try {
      setSessions((await listerSessions()).sort((x, y) => Number(y.courante) - Number(x.courante)));
      setErreur(false);
    } catch {
      setErreur(true);
    }
  }, []);
  useEffect(() => {
    void recharger();
  }, [recharger]);

  async function fermer(s: SessionAppareil) {
    setEnCours(s.id);
    try {
      await revoquerSession(s.id);
      toast.success("Appareil déconnecté");
    } catch {
      toast.error("Déconnexion impossible.");
    }
    setEnCours(null);
    await recharger();
  }
  async function fermerAutres() {
    setEnCours("autres");
    const r = await deconnecterAutres();
    if (r.ok) toast.success("Vos autres appareils sont déconnectés");
    else toast.error(r.error ?? "Action impossible");
    setEnCours(null);
    await recharger();
  }

  return (
    <>
      <h2>
        Mes appareils
        <button type="button" className="cs-lien-texte" onClick={onRetour}>
          Revenir au compte
        </button>
      </h2>
      <p>Les ordinateurs et téléphones où votre compte est ouvert. Déconnectez celui que vous ne reconnaissez pas.</p>
      {erreur ? (
        <p role="alert" className="cs-erreur">
          La liste n'a pas pu être chargée.{" "}
          <button type="button" className="cs-lien-texte" onClick={() => void recharger()}>
            Réessayer
          </button>
        </p>
      ) : !sessions ? (
        <p className="cs-appareils__attente">Chargement…</p>
      ) : (
        <ul className="cs-appareils" aria-label="Appareils connectés">
          {sessions.map((s) => (
            <li key={s.id}>
              <span>
                <b>{s.appareil}</b>
                {s.courante && <em>Cet appareil</em>}
                <small>
                  {s.adresse || "Adresse inconnue"}, connecté le {depuis(s.creeLe)}, actif {formatRelative(s.derniereActivite)}
                </small>
              </span>
              {!s.courante && (
                <button type="button" className="cs-bouton" disabled={enCours !== null} onClick={() => void fermer(s)} aria-label={`Déconnecter ${s.appareil}`}>
                  Déconnecter
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {sessions?.some((s) => !s.courante) && (
        <div className="cs-actions">
          <button type="button" className="cs-bouton is-plein" disabled={enCours !== null} onClick={() => void fermerAutres()}>
            Déconnecter tous les autres
          </button>
        </div>
      )}
    </>
  );
}

/** Déconnecter mes autres appareils : la confirmation se fait dans le volet. */
function VoletAutres({ onRetour, onFini }: { onRetour: () => void; onFini: () => void }) {
  const deconnecterAutres = useAuth((s) => s.deconnecterAutresAppareils);
  const [enCours, setEnCours] = useState(false);
  async function confirmer() {
    setEnCours(true);
    const r = await deconnecterAutres();
    setEnCours(false);
    if (!r.ok) return void toast.error(r.error ?? "Action impossible");
    toast.success("Vos autres appareils sont déconnectés");
    onFini();
  }
  return (
    <>
      <h2>Déconnecter mes autres appareils ?</h2>
      <p>Toutes vos autres sessions (autres ordinateurs, téléphones, navigateurs) seront fermées : il faudra s'y reconnecter. Cette session reste ouverte.</p>
      <div className="cs-actions">
        <button type="button" className="cs-bouton is-plein" disabled={enCours} onClick={() => void confirmer()} autoFocus>
          Déconnecter les autres
        </button>
        <button type="button" className="cs-bouton" onClick={onRetour}>
          Annuler
        </button>
      </div>
    </>
  );
}
