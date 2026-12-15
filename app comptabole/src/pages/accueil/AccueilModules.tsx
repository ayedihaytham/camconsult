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
  chercherCartes,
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
/** Petite inclinaison stable par module, pour que les cartes ne volent pas toutes pareil. */
const inclinaison = (to: string) => ([...to].reduce((t, c) => t + c.charCodeAt(0), 0) % 15) - 7;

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
 * Accueil du cabinet : les modules du menu en piles de cartes, une par domaine. Un appui sur une pile verrouille les piles en haut,
 * descend vers la table et y distribue les modules ; taper un mot fait venir les cartes de toutes les piles ; « Mes cartes » garde
 * les modules favoris. Droits et compteurs viennent du menu (useNavigationGroups, useCompteursMenu) : aucune requête de plus.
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

  const [pile, setPile] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [gardees, setGardees] = useState<string[]>(() => lireMesCartes(cleStockage, piles));
  const [glisse, setGlisse] = useState<string | null>(null);
  const [survol, setSurvol] = useState(false);
  const [ouverture, setOuverture] = useState<CarteModule | null>(null);

  const racine = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const nav = useRef<HTMLElement>(null);
  const table = useRef<HTMLElement>(null);
  const voile = useRef<HTMLDivElement>(null);
  const dos = useRef(new Map<string, HTMLElement>());
  const cartes = useRef(new Map<string, HTMLElement>());
  const minis = useRef(new Map<string, HTMLElement>());
  const deja = useRef(new Set<string>());
  const occupe = useRef(false);
  const vol = useRef<{ to: string; rect?: DOMRect } | null>(null);
  const sourceGlisse = useRef<HTMLElement | null>(null);
  const departOuverture = useRef<{ source: DOMRect; zone: DOMRect } | null>(null);

  const f = normaliser(q);
  const main = f ? chercherCartes(piles, q) : (piles.find((p) => p.groupe === pile)?.cartes ?? []);
  const cleMain = main.map((c) => c.to).join("|");
  const mesCartes = mesCartesVisibles(gardees, piles);
  const compactes = Boolean(pile || f || enCours);

  // La page porte son propre en-tête : la bande d'exercice de la coque s'efface sur l'accueil.
  useEffect(() => {
    ajusterBandeau(1);
    return () => ajusterBandeau(-1);
  }, [ajusterBandeau]);

  useEffect(() => ecrireMesCartes(cleStockage, gardees), [cleStockage, gardees]);

  const ecart = (el: HTMLElement, groupe: string) => {
    const a = dos.current.get(groupe)?.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    return a ? { dx: a.left + a.width / 2 - (b.left + b.width / 2), dy: a.top + a.height / 2 - (b.top + b.height / 2) } : { dx: 0, dy: 0 };
  };

  // Distribution : chaque nouvelle carte part de sa pile et vole jusqu'à sa place.
  useLayoutEffect(() => {
    const neuves = main.filter((c) => !deja.current.has(c.to));
    deja.current = new Set(main.map((c) => c.to));
    if (calme()) return;
    neuves.forEach((c, i) => {
      const el = cartes.current.get(c.to);
      if (!el?.animate) return;
      const { dx, dy } = ecart(el, c.groupe);
      el.animate(
        [{ transform: `translate(${dx}px, ${dy}px) rotate(${inclinaison(c.to)}deg) scale(.55)`, opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: "none", opacity: 1 }],
        { duration: 380, delay: i * 35, easing: COURBE, fill: "backwards" },
      );
    });
    // Seule la composition de la main déclenche la distribution.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cleMain]);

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

  const descendre = (groupe?: string) => {
    const zone = zoneDefilement();
    const el = groupe ? dos.current.get(groupe)?.parentElement : null;
    // Sur un écran étroit, la pile choisie revient au centre du bandeau (instantané : deux défilements doux simultanés s'annulent).
    if (el && nav.current) nav.current.scrollLeft = el.offsetLeft - (nav.current.clientWidth - el.offsetWidth) / 2;
    if (!table.current || !nav.current) return;
    // Bureau : la page ne défile pas, la table défile en dedans ; on la ramène en haut pour la nouvelle main.
    if (getComputedStyle(table.current).overflowY === "auto") return table.current.scrollTo({ top: 0 });
    const haut = table.current.getBoundingClientRect().top - zone.getBoundingClientRect().top + zone.scrollTop - nav.current.offsetHeight - 14;
    zone.scrollTo({ top: Math.max(0, haut), behavior: douceur() });
  };

  // Ramasser : les cartes retournent dans leur pile, puis la table se vide.
  const ramasser = (ensuite: () => void) => {
    const els = [...cartes.current.entries()];
    if (calme() || els.length === 0 || !els[0][1].animate) return ensuite();
    occupe.current = true;
    const groupeDe = new Map(main.map((c) => [c.to, c.groupe]));
    const anims = els.map(([to, el], i) => {
      const { dx, dy } = ecart(el, groupeDe.get(to) ?? "");
      return el.animate(
        [{ transform: "none", opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${inclinaison(to)}deg) scale(.55)`, opacity: 0 }],
        { duration: 220, delay: (els.length - 1 - i) * 18, easing: "cubic-bezier(0.4, 0, 1, 1)", fill: "forwards" },
      ).finished;
    });
    void Promise.allSettled(anims).then(() => {
      occupe.current = false;
      ensuite();
    });
  };

  const toutRamasser = () =>
    ramasser(() => {
      setQ("");
      setPile(null);
      setEnCours(null);
      zoneDefilement().scrollTo({ top: 0, behavior: douceur() });
    });

  const choisir = (groupe: string) => {
    if (occupe.current || enCours) return;
    if (pile === groupe && !f) return toutRamasser();
    if (main.length > 0)
      return ramasser(() => {
        setQ("");
        setPile(groupe);
        requestAnimationFrame(() => descendre(groupe));
      });
    // Premier appui : les piles se verrouillent en haut, la page descend vers la table, puis les cartes sont distribuées.
    setQ("");
    setEnCours(groupe);
    requestAnimationFrame(() => {
      descendre(groupe);
      window.setTimeout(() => {
        setPile(groupe);
        setEnCours(null);
      }, calme() ? 0 : 380);
    });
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

  // Clavier : 1 à 9 distribue une pile, « / » ou une lettre ouvre la recherche, Échap ramasse (avant que la coque n'ouvre le Sommaire).
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (useUi.getState().sommaireOpen || ouverture || e.ctrlKey || e.metaKey || e.altKey) return;
      // Une couche ouverte (dialogue, menu, bulle) garde Échap ; les autres touches ne comptent que hors d'une couche.
      if (e.target instanceof Element && e.target.closest('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return;
      if (e.key === "Escape") {
        if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"]')) return;
        if (f || pile) {
          e.preventDefault();
          toutRamasser();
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
      if (Number.isInteger(n) && n >= 1 && n <= piles.length) choisir(piles[n - 1].groupe);
    };
    // Phase de capture : l'accueil voit Échap avant l'écouteur de la coque qui ouvre le Sommaire.
    window.addEventListener("keydown", touche, true);
    return () => window.removeEventListener("keydown", touche, true);
  });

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

  // Arrivée depuis le fil d'Ariane d'un module (« la pile du domaine ») : cette pile est distribuée.
  const pileDistribuee = useRef(false);
  useEffect(() => {
    if (pileDistribuee.current || typeof pileDemandee !== "string" || !piles.some((p) => p.groupe === pileDemandee)) return;
    pileDistribuee.current = true;
    choisir(pileDemandee);
    // La demande est servie : un rechargement de l'accueil ne redistribue pas la pile.
    navigate(".", { replace: true, state: null });
    // Une seule fois, à l'arrivée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pileDemandee, piles]);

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

        <label className="tp-pioche" data-tour="accueil-pioche">
          <Search className="size-[22px] shrink-0" aria-hidden="true" />
          <span className="sr-only">Chercher un module</span>
          <input
            ref={champ}
            type="text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              if (pile) setPile(null);
            }}
            placeholder="Piocher une carte : banque, TVA, collectes…"
            autoComplete="off"
          />
          <span className="tp-pioche__aide">Tapez n'importe où</span>
        </label>

        <nav ref={nav} className={`tp-piles${compactes ? " is-compactes" : ""}`} aria-label="Domaines" data-tour="accueil-piles" style={{ "--tp-n": piles.length } as CSSProperties}>
          {piles.map((p, k) => {
            const total = totalPile(p, compteurs);
            const active = (pile === p.groupe || enCours === p.groupe) && !f;
            return (
              <button
                key={p.groupe}
                type="button"
                className={`tp-pile${active ? " is-active" : ""}`}
                aria-pressed={active}
                aria-keyshortcuts={k < 9 ? String(k + 1) : undefined}
                onClick={() => choisir(p.groupe)}
              >
                {p.cartes.slice(0, 4).map((c, i) => {
                  const Icone = c.icone;
                  return (
                    <span key={c.to} className="tp-fantome" style={{ "--i": i, zIndex: 4 - i } as CSSProperties} aria-hidden="true">
                      <Icone />
                      {c.nom}
                    </span>
                  );
                })}
                <span
                  className="tp-dos"
                  ref={(el) => {
                    if (el) dos.current.set(p.groupe, el);
                    else dos.current.delete(p.groupe);
                  }}
                >
                  <span className="tp-dos__nom">{p.groupe}</span>
                  <span className="tp-dos__compte">
                    {p.cartes.length} module{p.cartes.length > 1 ? "s" : ""}
                  </span>
                  {total > 0 && (
                    <span className="tp-dos__total">
                      {total}
                      <span className="sr-only"> éléments en attente</span>
                    </span>
                  )}
                  <span className="tp-dos__bas">
                    <span>{active ? "Ramasser" : "Distribuer"}</span>
                    {k < 9 && <kbd aria-hidden="true">{k + 1}</kbd>}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>

        <section ref={table} className="tp-table" aria-labelledby="tp-table-titre" aria-live="polite">
          {main.length > 0 ? (
            <>
              <div className="tp-table__tete">
                <h2 id="tp-table-titre">{f ? `« ${q.trim()} »` : pile}</h2>
                <span>
                  {main.length} module{main.length > 1 ? "s" : ""}
                  {f ? (main.length > 1 ? " trouvés dans les piles" : " trouvé dans les piles") : ""}
                </span>
                <button type="button" className="tp-ramasser" onClick={toutRamasser}>
                  Ramasser <kbd aria-hidden="true">Échap</kbd>
                </button>
              </div>
              <ul className="tp-main">
                {main.map((c) => {
                  const Icone = c.icone;
                  const garde = gardees.includes(c.to);
                  const n = valeurCompteur(c, compteurs);
                  return (
                    <li
                      key={c.to}
                      ref={(el) => {
                        if (el) cartes.current.set(c.to, el);
                        else cartes.current.delete(c.to);
                      }}
                      className={`tp-carte${glisse === c.to ? " is-glissee" : ""}`}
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
                      <span className="tp-carte__ligne">
                        <Icone aria-hidden="true" />
                        <Link to={c.to} className="tp-carte__ouvrir" draggable={false} onClick={(e) => ouvrir(e, c, e.currentTarget.closest("li"))}>
                          <Surligne texte={c.nom} q={f} />
                        </Link>
                        {n > 0 && <span className="tp-carte__n">{n}</span>}
                      </span>
                      {c.description && <p className="tp-carte__info">{c.description}</p>}
                      <div className="tp-carte__pied">
                        <span className="tp-carte__groupe">{c.groupe}</span>
                        <button
                          type="button"
                          className="tp-carte__garder"
                          aria-pressed={garde}
                          aria-label={garde ? `Retirer ${c.nom} de mes cartes` : `Garder ${c.nom} dans mes cartes`}
                          onClick={(e) => (garde ? retirer(c.to) : garder(c.to, e.currentTarget.closest("li")))}
                        >
                          {garde ? <PinOff className="size-3.5" aria-hidden="true" /> : <Pin className="size-3.5" aria-hidden="true" />}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="tp-invite">
              <h2 id="tp-table-titre" className="sr-only">
                Modules distribués
              </h2>
              <p>
                {f
                  ? `Aucun module ne correspond à « ${q.trim()} ». Essayez « banque », « TVA » ou « collectes ».`
                  : "Appuyez sur une pile pour distribuer ses modules, ou tapez un mot pour faire venir les cartes de toutes les piles."}
              </p>
              <span className="tp-invite__touches">
                <span>
                  <kbd>1</kbd> à <kbd>{Math.min(piles.length, 9)}</kbd> distribuer
                </span>
                <span>
                  <kbd>/</kbd> chercher
                </span>
                <span>
                  <kbd>Échap</kbd> ramasser
                </span>
              </span>
            </div>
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
