import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Pin, PinOff, Search, X } from "lucide-react";
import { toTitleCase } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useUi } from "@/store/ui";
import { useNavigationGroups } from "@/components/layout/sidebar/useNavigationGroups";
import { useCompteursMenu } from "@/components/layout/sidebar/useCompteursMenu";
import { OutilsCasier } from "@/components/layout/casier/OutilsCasier";
import { exerciceDuJour } from "@/lib/dashboard/exercice";
import {
  ecrireMesCartes,
  lireMesCartes,
  mesCartesVisibles,
  normaliser,
  phraseAccueil,
  pilesAccueil,
  prioritesDuJour,
  totalPile,
  valeurCompteur,
  type CarteModule,
  type Compteurs,
} from "@/lib/accueil/piles";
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
 * La recherche filtre les cartes sur place ; l'épingle garde un module dans « Mes cartes » et le place en tête de son domaine.
 * Droits et compteurs viennent du menu (useNavigationGroups, useCompteursMenu) : aucune requête de plus.
 */
export function AccueilModules() {
  const navigate = useNavigate();
  const session = useAuth((s) => s.session);
  const groupes = useNavigationGroups();
  const { unreadMessages, compteurs: menu } = useCompteursMenu();
  const ajusterBandeau = useUi((s) => s.ajusterBandeauIntegre);
  const pileDemandee = (useLocation().state as { pile?: unknown } | null)?.pile;

  const piles = useMemo(() => pilesAccueil(groupes), [groupes]);
  const compteurs: Compteurs = { taches: menu.taches, collectes: menu.collectes, unread: unreadMessages };
  const priorites = prioritesDuJour(piles, compteurs, session?.poste === "societe_employe");
  const cleStockage = `camconsult:accueil:mes-cartes:${session?.employeId ?? session?.adminId ?? session?.identifiant ?? "compte"}`;

  const [q, setQ] = useState("");
  const [gardees, setGardees] = useState<string[]>(() => lireMesCartes(cleStockage, piles));
  const [glisse, setGlisse] = useState<string | null>(null);
  const [survol, setSurvol] = useState(false);
  const [ouverture, setOuverture] = useState<CarteModule | null>(null);

  const racine = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const voile = useRef<HTMLDivElement>(null);
  const domaines = useRef(new Map<string, HTMLElement>());
  const minis = useRef(new Map<string, HTMLElement>());
  const vol = useRef<{ to: string; rect?: DOMRect } | null>(null);
  const sourceGlisse = useRef<HTMLElement | null>(null);
  const departOuverture = useRef<{ source: DOMRect; zone: DOMRect } | null>(null);

  const f = normaliser(q);
  // Chaque domaine garde ses cartes épinglées en tête ; la recherche ne laisse que les cartes qui correspondent.
  const tapis = piles
    .map((p) => {
      const cartes = f ? p.cartes.filter((c) => [c.nom, c.description, c.groupe].some((t) => normaliser(t).includes(f))) : p.cartes;
      const rang = (c: CarteModule) => (gardees.includes(c.to) ? 0 : 1);
      return { ...p, total: totalPile(p, compteurs), cartes: [...cartes].sort((a, b) => rang(a) - rang(b)) };
    })
    .filter((p) => p.cartes.length > 0);
  const trouvees = tapis.reduce((t, p) => t + p.cartes.length, 0);
  const totalModules = piles.reduce((t, p) => t + p.cartes.length, 0);
  const mesCartes = mesCartesVisibles(gardees, piles);

  // La page porte son propre en-tête : la bande d'exercice de la coque s'efface sur l'accueil.
  useEffect(() => {
    ajusterBandeau(1);
    return () => ajusterBandeau(-1);
  }, [ajusterBandeau]);

  useEffect(() => ecrireMesCartes(cleStockage, gardees), [cleStockage, gardees]);

  // Une carte gardée rejoint « Mes cartes » depuis l'endroit où on l'a lâchée.
  useLayoutEffect(() => {
    const v = vol.current;
    vol.current = null;
    const el = v && minis.current.get(v.to);
    if (!el?.animate || !v?.rect || calme()) return;
    const b = el.getBoundingClientRect();
    el.animate(
      [{ transform: `translate(${v.rect.left - b.left}px, ${v.rect.top - b.top}px) scale(${v.rect.width / b.width}, ${v.rect.height / b.height})`, opacity: 0.6 }, { transform: "none", opacity: 1 }],
      { duration: 280, easing: COURBE },
    );
  }, [gardees]);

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

  const garder = (to: string, source?: HTMLElement | null) => {
    if (!to || gardees.includes(to)) return;
    vol.current = { to, rect: source?.getBoundingClientRect() };
    setGardees((l) => [...l, to]);
  };
  const retirer = (to: string) => setGardees((l) => l.filter((x) => x !== to));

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
  const cloture = exerciceDuJour(maintenant);
  const prenom = toTitleCase(session?.nom ?? "").split(" ")[0] ?? "";
  const mois = new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(maintenant);
  const jourSemaine = new Intl.DateTimeFormat("fr-FR", { weekday: "long" }).format(maintenant);

  const deposer = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setSurvol(false);
    garder(e.dataTransfer.getData("text/plain"), sourceGlisse.current);
  };

  return (
    <div ref={racine} className="tp">
      <div className="tp__large">
        {/* Pas de barre sur l'accueil : une plaque d'encre au coin porte les outils (société, aide, courrier, compte). */}
        <div className="tp-coin cs-coin">
          <OutilsCasier />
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
            <ul className="tp-etiquettes">
              <li>
                <span className="tp-etiquette">
                  Clôture {cloture.annee} dans <b>{cloture.joursRestants}</b> {cloture.joursRestants > 1 ? "jours" : "jour"}
                </span>
              </li>
              <li>
                <Link to="/tableau-de-bord" className="tp-etiquette is-papier">
                  Ouvrir le tableau de bord
                </Link>
              </li>
            </ul>
          </div>
          {priorites.length > 0 && (
            <ul className="tp-priorites" aria-label="Priorités du jour" data-tour="accueil-priorites">
              {priorites.map(({ carte, valeur, libelle }, k) => {
                const Icone = carte.icone;
                const r = priorites.length === 1 ? 0 : (k - (priorites.length - 1) / 2) * 7;
                return (
                  <li key={carte.to}>
                    <Link
                      to={carte.to}
                      className="tp-prio"
                      style={{ "--k": k, "--r": `${r}deg`, "--y": `${r === 0 && priorites.length > 1 ? -6 : 0}px` } as CSSProperties}
                      onClick={(e) => ouvrir(e, carte, e.currentTarget)}
                    >
                      <span className="tp-prio__chiffre">{valeur}</span>
                      <Icone aria-hidden="true" />
                      <span className="tp-prio__lib">{libelle}</span>
                      <span className="tp-prio__miroir" aria-hidden="true">
                        {valeur}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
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
              placeholder="Chercher un module : paie, banque, collectes…"
              autoComplete="off"
            />
            {f ? (
              <button type="button" className="tp-pioche__effacer" onClick={() => setQ("")}>
                Effacer <kbd aria-hidden="true">Échap</kbd>
              </button>
            ) : (
              <span className="tp-pioche__aide">Tapez n'importe où</span>
            )}
          </label>
          <p className="tp-recherche__bilan" aria-live="polite">
            {f
              ? `${trouvees} module${trouvees > 1 ? "s" : ""} sur ${totalModules}`
              : `${totalModules} module${totalModules > 1 ? "s" : ""} · l'épingle garde une carte en tête de son domaine`}
          </p>
        </div>

        <section className="tp-tapis" aria-label="Tous les modules" data-tour="accueil-piles" style={{ "--tp-n": Math.max(1, tapis.length) } as CSSProperties}>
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
                <ul className="tp-domaine__cartes">
                  {p.cartes.map((c) => {
                    const Icone = c.icone;
                    const garde = gardees.includes(c.to);
                    const n = valeurCompteur(c, compteurs);
                    return (
                      <li
                        key={c.to}
                        className={`tp-mod${glisse === c.to ? " is-glissee" : ""}${garde ? " is-gardee" : ""}`}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", c.to);
                          e.dataTransfer.effectAllowed = "copy";
                          sourceGlisse.current = e.currentTarget;
                          setGlisse(c.to);
                        }}
                        onDragEnd={() => {
                          setGlisse(null);
                          setSurvol(false);
                        }}
                      >
                        <span className="tp-mod__icone" aria-hidden="true">
                          <Icone />
                        </span>
                        <span className="tp-mod__texte">
                          <Link to={c.to} className="tp-mod__ouvrir" title={c.description || undefined} draggable={false} onClick={(e) => ouvrir(e, c, e.currentTarget.closest("li"))}>
                            <Surligne texte={c.nom} q={f} />
                          </Link>
                          {c.description && <span className="tp-mod__info">{c.description}</span>}
                        </span>
                        <span className="tp-mod__cote">
                        <button
                          type="button"
                          className="tp-mod__garder"
                          aria-pressed={garde}
                          aria-label={garde ? `Retirer ${c.nom} de mes cartes` : `Garder ${c.nom} dans mes cartes`}
                          onClick={(e) => (garde ? retirer(c.to) : garder(c.to, e.currentTarget.closest("li")))}
                        >
                          {garde ? <PinOff className="size-3.5" aria-hidden="true" /> : <Pin className="size-3.5" aria-hidden="true" />}
                        </button>
                        {n > 0 && <span className="tp-carte__n">{n}</span>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </section>
      </div>

      <aside
        className={`tp-plateau${glisse ? " is-attente" : ""}${survol ? " is-survol" : ""}`}
        aria-labelledby="tp-mes-cartes"
        data-tour="accueil-mes-cartes"
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          if (!survol) setSurvol(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSurvol(false);
        }}
        onDrop={deposer}
      >
        <h2 id="tp-mes-cartes">Mes cartes</h2>
        <ul>
          {mesCartes.map((c) => {
            const Icone = c.icone;
            const n = valeurCompteur(c, compteurs);
            return (
              <li
                key={c.to}
                ref={(el) => {
                  if (el) minis.current.set(c.to, el);
                  else minis.current.delete(c.to);
                }}
              >
                <Link to={c.to} className="tp-mini" onClick={(e) => ouvrir(e, c, e.currentTarget.parentElement)}>
                  <Icone aria-hidden="true" />
                  {c.nom}
                  {n > 0 && <span className="tp-carte__n">{n}</span>}
                </Link>
                <button type="button" className="tp-retirer" aria-label={`Retirer ${c.nom} de mes cartes`} onClick={() => retirer(c.to)}>
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
        {(glisse || mesCartes.length === 0) && <p className="tp-plateau__indice">{glisse ? "Lâchez la carte ici pour la garder" : "Glissez une carte ici, ou touchez son épingle, pour la garder sous la main"}</p>}
      </aside>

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
