import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, House, Search } from "lucide-react";
import { toTitleCase } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useUi } from "@/store/ui";
import { useCollectes } from "@/store/collectes";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useNavigationGroups } from "@/components/layout/sidebar/useNavigationGroups";
import { useCompteursMenu } from "@/components/layout/sidebar/useCompteursMenu";
import { OutilsCasier } from "@/components/layout/casier/OutilsCasier";
import {
  normaliser,
  phraseAccueil,
  pilesAccueil,
  prioritesDuJour,
  totalPile,
  valeurCompteur,
  type CarteModule,
  type Compteurs,
} from "@/lib/accueil/piles";
import "@/components/layout/tapis/tapis.css";
import "./accueil-modules.css";

const COURBE = "cubic-bezier(0.2, 0, 0, 1)";
const calme = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
const douceur = (): ScrollBehavior => (calme() ? "auto" : "smooth");

function salutation(date: Date) {
  const h = date.getHours();
  return h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
}

function estChampEditable(cible: EventTarget | null) {
  return cible instanceof HTMLElement && (cible.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(cible.tagName));
}

/** Conteneur qui défile autour de la page (la coque fait défiler une zone, pas la fenêtre). */
function conteneurDefilement(depart: HTMLElement | null): HTMLElement {
  for (let el = depart?.parentElement ?? null; el; el = el.parentElement) {
    const o = getComputedStyle(el).overflowY;
    if (o === "auto" || o === "scroll") return el;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

function Surligne({ texte, q }: { texte: string; q: string }) {
  const i = q ? normaliser(texte).indexOf(q) : -1;
  if (i < 0) return <>{texte}</>;
  return (
    <>
      {texte.slice(0, i)}
      <mark>{texte.slice(i, i + q.length)}</mark>
      {texte.slice(i + q.length)}
    </>
  );
}

/**
 * Accueil du cabinet, « tapis ouvert » : tous les modules du menu sont posés dès l'ouverture, une colonne de cartes par domaine.
 * La recherche filtre les cartes sur place.
 * Droits et compteurs viennent du menu (useNavigationGroups, useCompteursMenu) : aucune requête de plus.
 */
export function AccueilModules() {
  const navigate = useNavigate();
  const session = useAuth((s) => s.session);
  const groupes = useNavigationGroups();
  const { unreadMessages, compteurs: menu } = useCompteursMenu();
  const ajusterBandeau = useUi((s) => s.ajusterBandeauIntegre);
  // Téléphone : un exemple court, pour que le texte du champ ne soit jamais coupé.
  const etroit = useMediaQuery("(max-width: 640px)");
  const pileDemandee = (useLocation().state as { pile?: unknown } | null)?.pile;

  const piles = useMemo(() => pilesAccueil(groupes), [groupes]);
  const compteurs: Compteurs = { taches: menu.taches, collectes: menu.collectes, unread: unreadMessages };
  const priorites = prioritesDuJour(piles, compteurs, session?.poste === "societe_employe");

  // La pastille « Collectes » a besoin de la liste : on la charge dès l'accueil, si ce compte a le module.
  const avecCollectes = piles.some((p) => p.cartes.some((c) => c.compteur === "collectes"));
  useEffect(() => {
    if (avecCollectes) void useCollectes.getState().fetchList().catch(() => undefined);
  }, [avecCollectes]);

  const [q, setQ] = useState("");
  const [ouverture, setOuverture] = useState<CarteModule | null>(null);
  // Téléphone : un domaine par page ; l'indice suit le défilement horizontal du tapis.
  const [page, setPage] = useState(0);

  const racine = useRef<HTMLDivElement>(null);
  const tapisRef = useRef<HTMLElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const voile = useRef<HTMLDivElement>(null);
  const domaines = useRef(new Map<string, HTMLElement>());
  const departOuverture = useRef<{ source: DOMRect; zone: DOMRect } | null>(null);

  const f = normaliser(q);
  // Les cartes gardent l'ordre du menu ; la recherche ne laisse que les cartes qui correspondent.
  const tapis = piles
    .map((p) => {
      const cartes = f ? p.cartes.filter((c) => [c.nom, c.description, c.groupe].some((t) => normaliser(t).includes(f))) : p.cartes;
      return { ...p, total: totalPile(p, compteurs), cartes };
    })
    .filter((p) => p.cartes.length > 0);
  const trouvees = tapis.reduce((t, p) => t + p.cartes.length, 0);
  const totalModules = piles.reduce((t, p) => t + p.cartes.length, 0);
  const pageActive = Math.min(page, Math.max(0, tapis.length - 1));

  /** Téléphone : amène la page du domaine voisin. */
  const allerPage = (k: number) => {
    const el = tapisRef.current;
    if (!el) return;
    el.scrollTo?.({ left: k * el.clientWidth, behavior: douceur() });
    setPage(k);
  };

  // La page porte son propre en-tête : la bande d'exercice de la coque s'efface sur l'accueil.
  useEffect(() => {
    ajusterBandeau(1);
    return () => ajusterBandeau(-1);
  }, [ajusterBandeau]);



  // Ouverture d'un module : la carte s'agrandit jusqu'à couvrir la zone de travail, puis la page du module prend sa place.
  useLayoutEffect(() => {
    const d = departOuverture.current;
    if (!ouverture || !d || !voile.current) return;
    const { source: s, zone: z } = d;
    const v = voile.current;
    Object.assign(v.style, { top: `${z.top}px`, left: `${z.left}px`, width: `${z.width}px`, height: `${z.height}px` });
    const decoupe = `inset(${Math.max(0, s.top - z.top)}px ${Math.max(0, z.right - s.right)}px ${Math.max(0, z.bottom - s.bottom)}px ${Math.max(0, s.left - z.left)}px round 14px)`;
    const anim = v.animate([{ clipPath: decoupe }, { clipPath: "inset(0 0 0 0 round 0px)" }], { duration: 280, easing: COURBE, fill: "forwards" });
    let fini = false;
    const aller = () => {
      if (fini) return;
      fini = true;
      navigate(ouverture.to);
    };
    anim.finished.then(aller, aller);
  }, [ouverture, navigate]);

  const zoneDefilement = () => conteneurDefilement(racine.current);

  /** Amène un domaine en vue (chiffre au clavier, fil d'Ariane d'un module). */
  const montrer = (groupe: string) => {
    const el = domaines.current.get(groupe);
    if (!el) return;
    el.scrollIntoView?.({ behavior: douceur(), block: "nearest", inline: "nearest" });
    el.querySelector<HTMLElement>(".tp-mod__ouvrir")?.focus({ preventScroll: true });
  };

  const ouvrir = (e: MouseEvent<HTMLAnchorElement>, carte: CarteModule, source: HTMLElement | null) => {
    // Ctrl, Maj, clic du milieu : le lien garde son comportement (nouvel onglet).
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (ouverture) return;
    if (calme() || !source || !voile.current?.animate) return navigate(carte.to);
    departOuverture.current = { source: source.getBoundingClientRect(), zone: zoneDefilement().getBoundingClientRect() };
    setOuverture(carte);
  };


  // Clavier : 1 à 9 amène un domaine, « / » ou une lettre ouvre la recherche, Échap l'efface (avant que la coque n'ouvre le Sommaire).
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (useUi.getState().sommaireOpen || ouverture || e.ctrlKey || e.metaKey || e.altKey) return;
      // Une couche ouverte (dialogue, menu, bulle) garde Échap ; les autres touches ne comptent que hors d'une couche.
      if (e.target instanceof Element && e.target.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      if (e.key === "Escape") {
        if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"]')) return;
        if (f) {
          e.preventDefault();
          setQ("");
        }
        return;
      }
      if (estChampEditable(e.target)) return;
      if (e.key === "/") {
        e.preventDefault();
        champ.current?.focus();
        return;
      }
      if (/^\p{L}$/u.test(e.key)) {
        champ.current?.focus();
        return;
      }
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= piles.length) {
        setQ("");
        requestAnimationFrame(() => montrer(piles[n - 1].groupe));
      }
    };
    // Phase de capture : l'accueil voit Échap avant l'écouteur de la coque qui ouvre le Sommaire.
    window.addEventListener("keydown", touche, true);
    return () => window.removeEventListener("keydown", touche, true);
  });

  // Arrivée depuis le fil d'Ariane d'un module (« la pile du domaine ») : ce domaine est amené en vue.
  const domaineMontre = useRef(false);
  useEffect(() => {
    if (domaineMontre.current || typeof pileDemandee !== "string" || !piles.some((p) => p.groupe === pileDemandee)) return;
    domaineMontre.current = true;
    montrer(pileDemandee);
    // La demande est servie : un rechargement de l'accueil ne la rejoue pas.
    navigate(".", { replace: true, state: null });
    // Une seule fois, à l'arrivée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pileDemandee, piles]);

  const maintenant = new Date();
  const prenom = toTitleCase(session?.nom ?? "").split(" ")[0] ?? "";
  const mois = new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(maintenant);
  const jourSemaine = new Intl.DateTimeFormat("fr-FR", { weekday: "long" }).format(maintenant);


  return (
    <div ref={racine} className="tp">
      <div className="tp__large">
        {/* Le rail de verre des pages de modules (maquette S) : le fil « Accueil », puis les outils du compte (société, aide, courrier, compte). */}
        <div className="tt-coin tt-jetons tp-rail" data-tour="accueil-coin">
          <nav className="tt-fil" aria-label="Fil d'Ariane">
            <b aria-current="page">
              <House aria-hidden="true" />
              Accueil
            </b>
          </nav>
          <div className="cs-coin">
            <OutilsCasier />
          </div>
        </div>
        <header className="tp-tete">
          <time className="tp-jour" dateTime={maintenant.toISOString().slice(0, 10)}>
            <span className="tp-jour__feuille">
              <span className="tp-jour__mois">{mois}</span>
              <b>{maintenant.getDate()}</b>
              <span className="tp-jour__sem">{jourSemaine}</span>
            </span>
          </time>
          <div className="tp-accueil">
            <h1>
              {salutation(maintenant)}
              {prenom && ` ${prenom}`}
            </h1>
            <p>{phraseAccueil(priorites)}</p>
          </div>
        </header>

        <div className="tp-recherche">
          <label className="tp-pioche" data-tour="accueil-pioche">
            <Search className="size-[22px] shrink-0" aria-hidden="true" />
            <span className="sr-only">Chercher un module</span>
            <input
              ref={champ}
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={etroit ? "Chercher un module…" : "Chercher un module : paie, banque, collectes…"}
              autoComplete="off"
            />
            {f && (
              <button type="button" className="tp-pioche__effacer" onClick={() => setQ("")}>
                Effacer <kbd aria-hidden="true">Échap</kbd>
              </button>
            )}
          </label>
          {/* Le nombre de modules n'est plus affiché ; il reste annoncé aux lecteurs d'écran pendant la recherche. */}
          <p className="tp-recherche__bilan sr-only" aria-live="polite">
            {f
              ? `${trouvees} module${trouvees > 1 ? "s" : ""} sur ${totalModules}`
              : `${totalModules} module${totalModules > 1 ? "s" : ""}`}
          </p>
        </div>

        <section
          ref={tapisRef}
          className="tp-tapis"
          aria-label="Tous les modules"
          data-tour="accueil-piles"
          style={{ "--tp-n": Math.max(1, tapis.length) } as CSSProperties}
          onScroll={(e) => {
            const el = e.currentTarget;
            if (el.clientWidth > 0) setPage(Math.round(el.scrollLeft / el.clientWidth));
          }}
        >
          {tapis.length === 0 ? (
            <p className="tp-invite">Aucun module ne correspond à « {q.trim()} ». Essayez « banque », « TVA » ou « collectes ».</p>
          ) : (
            tapis.map((p, k) => (
              <section
                key={p.groupe}
                className="tp-domaine"
                aria-labelledby={`tp-domaine-${k}`}
                ref={(el) => {
                  if (el) domaines.current.set(p.groupe, el);
                  else domaines.current.delete(p.groupe);
                }}
              >
                <div className="tp-domaine__tete">
                  {/* Téléphone seulement : les domaines voisins, de part et d'autre du titre. */}
                  {k > 0 ? (
                    <button type="button" className="tp-domaine__voisin is-precedent" onClick={() => allerPage(k - 1)} aria-label={`Domaine précédent : ${tapis[k - 1].groupe}`}>
                      <ChevronLeft aria-hidden="true" />
                      {tapis[k - 1].groupe}
                    </button>
                  ) : (
                    <span />
                  )}
                  <h2 id={`tp-domaine-${k}`} className="tp-domaine__titre">
                    {p.groupe}
                    <span className="tp-domaine__compte">{p.cartes.length}</span>
                    {p.total > 0 && (
                      <span className="tp-domaine__total">
                        {p.total}
                        <span className="sr-only"> éléments en attente</span>
                      </span>
                    )}
                  </h2>
                  {k < tapis.length - 1 ? (
                    <button type="button" className="tp-domaine__voisin is-suivant" onClick={() => allerPage(k + 1)} aria-label={`Domaine suivant : ${tapis[k + 1].groupe}`}>
                      {tapis[k + 1].groupe}
                      <ChevronRight aria-hidden="true" />
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
                <ul className="tp-domaine__cartes">
                  {p.cartes.map((c) => {
                    const n = valeurCompteur(c, compteurs);
                    return (
                      <li
                        key={c.to}
                        className="tp-mod"
                      >
                        <Link to={c.to} className="tp-mod__ouvrir" title={c.description || undefined} onClick={(e) => ouvrir(e, c, e.currentTarget.closest("li"))}>
                          <Surligne texte={c.nom} q={f} />
                        </Link>
                        {n > 0 && <span className="tp-carte__n">{n}</span>}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </section>
        {tapis.length > 1 && (
          <div className="tp-pages" aria-hidden="true">
            <span className="tp-pages__points">
              {tapis.map((p, k) => (
                <i key={p.groupe} className={k === pageActive ? "is-active" : undefined} />
              ))}
            </span>
            Glissez pour changer de domaine
          </div>
        )}
      </div>

      <div ref={voile} className={`tp-voile${ouverture ? " is-visible" : ""}`} aria-hidden="true">
        {ouverture && (
          <span className="tp-voile__nom">
            <ouverture.icone aria-hidden="true" />
            {ouverture.nom}
          </span>
        )}
      </div>
    </div>
  );
}
