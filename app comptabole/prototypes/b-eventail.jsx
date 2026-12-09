import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowLeft, Pin, PinOff, Search, X } from "lucide-react";
import { GROUPES, JETONS, MODULES, parGroupe, salutation } from "./modules.jsx";

/* Piles en éventail, version 2 : on survole une pile pour voir ses cartes dépasser, on clique (ou 1 à 5)
   pour les distribuer sur la table, on tape un mot pour faire venir les cartes de toutes les piles,
   on glisse une carte dans « Mes cartes » pour la garder, et une carte ouverte s'agrandit jusqu'au module. */

const EASE = "cubic-bezier(.2,0,0,1)";
const calme = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const norm = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const rot = (id) => ([...id].reduce((t, c) => t + c.charCodeAt(0), 0) % 17) - 8;
const module = (id) => MODULES.find((m) => m.id === id);

const CLE = "maquette-mes-cartes";
const DEFAUT = ["collectes", "taches", "messagerie"];
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)) ?? DEFAUT; } catch { return DEFAUT; } };

const RESUME = [["taches", "tâches ouvertes"], ["messagerie", "messages non lus"], ["collectes", "collectes à examiner"]];

const css = `${JETONS}
  :root { --clair: #A9C2B7; --tapis: #123A31; }
  body { background: radial-gradient(130% 90% at 50% 0%, #1D4A3E 0%, #123A31 55%, #0C2A23 100%) fixed; color: #fff; }
  .page { min-height: 100vh; padding: 32px clamp(16px, 4vw, 48px) 120px; }
  .large { max-width: 1180px; margin: 0 auto; }

  /* En-tête : la date est une carte, les priorités du jour sont une main de trois cartes, la recherche est une ligne d'écriture. */
  .tete { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 20px 30px; }
  .jour { width: 76px; overflow: hidden; border-radius: 10px; background: var(--carte); color: var(--encre); text-align: center; box-shadow: 0 18px 28px -20px rgba(0,0,0,.9); transform: rotate(-4deg); animation: donne 520ms ${EASE} both; }
  .jour .mois { display: block; background: var(--lime); font: 700 12px/24px var(--sans); }
  .jour b { display: block; padding-top: 8px; font: 500 40px/1 var(--serif); font-variant-numeric: lining-nums; }
  .jour .sem { display: block; padding: 3px 0 9px; color: var(--doux); font-size: 12px; }
  .accueil h1 { margin: 0; font: 500 46px/1.05 var(--serif); font-variation-settings: "opsz" 60; letter-spacing: -.01em; }
  .accueil p { margin: 10px 0 0; color: var(--clair); font-size: 15px; }
  .priorites { display: flex; margin: 0; padding: 0 14px 0 0; list-style: none; }
  .priorites li:last-child .prio { margin-right: 0; }
  .prio {
    position: relative; display: flex; flex-direction: column; justify-content: flex-start; width: 108px; height: 144px; margin-right: -24px; padding: 10px 11px; border: 0; border-radius: 12px; background: var(--carte); color: var(--encre);
    text-align: left; cursor: pointer; box-shadow: -8px 14px 26px -18px rgba(0,0,0,.9); transform: rotate(var(--r)) translateY(var(--y)); transform-origin: 50% 130%;
    transition: transform 280ms ${EASE}, margin 280ms ${EASE}; animation: donne 520ms ${EASE} both; animation-delay: calc(140ms + var(--k) * 90ms);
  }
  .priorites:hover .prio, .priorites:focus-within .prio { margin-right: 10px; transform: none; }
  .priorites .prio:hover { transform: translateY(-8px); }
  .prio:focus-visible { outline: 3px solid var(--lime); outline-offset: 3px; }
  .prio .chiffre { display: block; font: 600 30px/1 var(--serif); font-variant-numeric: tabular-nums; }
  .prio svg { position: absolute; top: 12px; right: 11px; width: 17px; height: 17px; color: var(--doux); }
  .prio .lib { position: absolute; left: 11px; right: 30px; bottom: 11px; font: 600 12.5px/1.25 var(--sans); }
  .prio .miroir { position: absolute; right: 9px; bottom: 9px; transform: rotate(180deg); color: var(--doux); font: 600 14px/1 var(--serif); }
  @keyframes donne { from { opacity: 0; translate: 0 -36px; } }
  .pioche { display: flex; align-items: center; gap: 14px; height: 58px; margin-top: 26px; border-bottom: 1px solid #3A6457; color: var(--clair); transition: box-shadow 160ms; }
  .pioche:focus-within { box-shadow: inset 0 -2px 0 var(--lime); }
  .pioche input { flex: 1; min-width: 0; height: 100%; border: 0; background: none; color: #fff; font: 400 23px var(--serif); outline: none; }
  .pioche input::placeholder { color: #8FAAA0; }
  .pioche .aide { font-size: 13px; white-space: nowrap; }
  kbd { display: inline-grid; place-items: center; min-width: 22px; height: 22px; padding: 0 5px; border: 1px solid #3A6457; border-radius: 5px; color: var(--clair); font: 11px var(--mono); }

  /* Les piles */
  .piles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: clamp(12px, 2vw, 28px); margin-top: 18px; padding-top: 104px; }
  .pile { position: relative; display: block; width: 100%; height: 232px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .fantome {
    position: absolute; inset: 0; display: flex; align-items: center; gap: 7px; height: 100%; padding: 0 12px; align-items: flex-start; padding-top: 5px;
    border-radius: 14px; background: var(--carte); color: var(--encre); font: 600 12.5px/16px var(--sans); white-space: nowrap; overflow: hidden;
    box-shadow: 0 -1px 0 rgba(18,58,49,.15); transform: translateY(calc(var(--i) * -3px)); transition: transform 300ms ${EASE}, opacity 200ms;
  }
  .fantome svg { width: 14px; height: 14px; flex-shrink: 0; color: var(--doux); }
  .pile:hover .fantome, .pile:focus-visible .fantome { transform: translateY(calc((var(--i) + 1) * -24px)) rotate(calc((var(--i) - 1.5) * 1.6deg)); transition-delay: calc(var(--i) * 35ms); }
  .pile.active .fantome { opacity: 0; transform: translateY(10px); }
  .dos {
    position: absolute; inset: 0; z-index: 10; display: flex; flex-direction: column; padding: 18px; border: 1px solid #2F5A4D; border-radius: 14px;
    background: repeating-linear-gradient(0deg, transparent 0 23px, rgba(211,235,94,.07) 23px 24px), #163F35;
    box-shadow: 0 22px 36px -26px rgba(0,0,0,.9); transition: transform 200ms ${EASE}, border-color 160ms;
  }
  .pile:hover .dos { transform: translateY(-2px); }
  .pile:focus-visible { outline: none; } .pile:focus-visible .dos { outline: 3px solid var(--lime); outline-offset: 4px; }
  .pile.active .dos { border-color: var(--lime); background: #1D4A3E; }
  .dos .nom { font: 500 23px/1.15 var(--serif); }
  .dos .compte { margin-top: 6px; color: var(--clair); font-size: 13px; }
  .dos .total { align-self: flex-start; margin-top: 14px; padding: 0 9px; border-radius: 99px; background: var(--lime); color: var(--encre); font: 700 13px/24px var(--sans); }
  .dos .bas { display: flex; align-items: center; justify-content: space-between; margin-top: auto; color: var(--clair); font-size: 13px; }

  /* La table */
  .table { margin-top: 30px; min-height: 220px; }
  .table-tete { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 14px; margin-bottom: 14px; }
  .table-tete h2 { margin: 0; font: 500 26px var(--serif); }
  .table-tete span { color: var(--clair); font-size: 14px; }
  .ramasser { margin-left: auto; display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px; border: 1px solid #3A6457; border-radius: 8px; background: none; color: #fff; font: 500 13px var(--sans); cursor: pointer; }
  .ramasser:hover { border-color: var(--lime); }
  .main { display: grid; grid-template-columns: repeat(auto-fill, minmax(236px, 1fr)); gap: 12px; margin: 0; padding: 0; list-style: none; }
  .carte {
    position: relative; display: flex; flex-direction: column; gap: 6px; min-height: 172px; padding: 16px; border-radius: 14px; background: var(--carte); color: var(--encre);
    box-shadow: 0 20px 32px -26px rgba(0,0,0,.9); cursor: grab; transition: transform 180ms ${EASE}, box-shadow 180ms, opacity 160ms;
  }
  .carte:hover { transform: translateY(-3px) rotate(-.5deg); box-shadow: 0 0 0 1px var(--encre), 0 24px 36px -26px rgba(0,0,0,.9); }
  .carte.glisse { opacity: .35; }
  .carte:has(.ouvrir:focus-visible) { box-shadow: 0 0 0 3px var(--lime); }
  .ligne { display: flex; align-items: center; gap: 10px; }
  .ligne > svg { width: 19px; height: 19px; flex-shrink: 0; color: var(--doux); }
  .ouvrir { padding: 0; border: 0; background: none; color: inherit; font: 600 16px/1.25 var(--sans); text-align: left; cursor: pointer; }
  .ouvrir::after { content: ""; position: absolute; inset: 0; border-radius: 14px; }
  .ouvrir:focus-visible { outline: none; }
  .ouvrir mark { background: var(--lime); color: var(--encre); border-radius: 2px; }
  .n { margin-left: auto; min-width: 26px; padding: 0 8px; border-radius: 99px; background: var(--encre); color: var(--lime); font: 700 12.5px/22px var(--sans); text-align: center; }
  .info { margin: 0 0 0 29px; color: var(--doux); font-size: 13px; line-height: 1.4; }
  .actions { position: relative; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: auto; padding: 10px 0 0 29px; }
  .actions button { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border: 1px solid var(--regle); border-radius: 7px; background: none; color: inherit; font: 500 13px var(--sans); cursor: pointer; }
  .actions button:hover { background: rgba(211,235,94,.35); border-color: transparent; }
  .actions .epingle { margin-left: auto; width: 30px; padding: 0; justify-content: center; }
  .actions .epingle[aria-pressed="true"] { background: var(--lime); border-color: var(--lime); }
  .actions :focus-visible { outline: 2px solid var(--encre); outline-offset: 1px; }
  .invite { display: grid; place-items: center; gap: 12px; min-height: 200px; padding: 24px; border: 1px dashed #3A6457; border-radius: 16px; color: var(--clair); text-align: center; }
  .invite p { margin: 0; max-width: 56ch; line-height: 1.5; }
  .invite .touches { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 20px; font-size: 13px; }

  /* Mes cartes */
  .plateau { position: fixed; left: 0; right: 0; bottom: 0; z-index: 30; display: flex; align-items: center; gap: 14px; min-height: 68px; padding: 12px clamp(16px, 4vw, 48px); background: #0B2620; border-top: 1px solid #2F5A4D; transition: background 160ms, box-shadow 160ms; }
  .plateau.attente { box-shadow: inset 0 2px 0 rgba(211,235,94,.5); }
  .plateau.survol { background: #1D4A3E; box-shadow: inset 0 2px 0 var(--lime); }
  .plateau h2 { margin: 0; color: var(--clair); font: 600 13px var(--sans); white-space: nowrap; }
  .plateau ul { display: flex; flex: 1; gap: 8px; min-width: 0; margin: 0; padding: 2px; overflow-x: auto; list-style: none; scrollbar-width: thin; }
  .plateau li { display: flex; flex-shrink: 0; align-items: center; border-radius: 10px; background: var(--carte); color: var(--encre); transform-origin: 0 0; }
  .mini { display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 4px 0 12px; border: 0; background: none; color: inherit; font: 600 13.5px var(--sans); cursor: pointer; }
  .mini svg { width: 16px; height: 16px; color: var(--doux); }
  .mini .n { margin-left: 2px; }
  .retirer { display: grid; place-items: center; width: 32px; height: 40px; border: 0; border-radius: 0 10px 10px 0; background: none; color: var(--doux); cursor: pointer; }
  .retirer:hover { color: var(--retard); }
  .plateau button:focus-visible { outline: 2px solid var(--lime); outline-offset: 1px; border-radius: 8px; }
  .indice { margin: 0; color: var(--clair); font-size: 13px; }

  /* Piles verrouillées : une fois une pile distribuée, les piles se compactent et restent en haut de l'écran pendant qu'on descend vers les modules. */
  .piles.compactes {
    position: sticky; top: 0; z-index: 20; padding-top: 10px; padding-bottom: 10px; margin-top: 18px;
    background: #143D33; box-shadow: 0 0 0 100vmax #143D33; clip-path: inset(0 -100vmax); animation: verrouille 280ms ${EASE};
  }
  @keyframes verrouille { from { opacity: .4; translate: 0 -10px; } }
  .piles.compactes { grid-template-columns: repeat(5, max-content); gap: 10px; overflow-x: auto; scrollbar-width: none; }
  .compactes .pile { height: 56px; }
  .compactes .fantome { display: none; }
  .compactes .dos { position: relative; height: 100%; flex-direction: row; align-items: center; gap: 10px; padding: 0 14px; background: #163F35; }
  .compactes .pile:hover .dos { transform: none; border-color: #4E7A6C; }
  .compactes .dos .nom { font-size: 17px; white-space: nowrap; }
  .compactes .dos .compte, .compactes .dos .bas > span:first-child { display: none; }
  .compactes .dos .total { flex-shrink: 0; margin-top: 0; }
  .compactes .dos .bas { margin: 0 0 0 auto; }
  .compactes + .table { min-height: calc(100vh - 110px); }

  /* Module ouvert */
  .module { position: fixed; inset: 0; z-index: 50; overflow: auto; background: var(--papier); color: var(--encre); }
  .module .barre { position: sticky; top: 0; display: flex; align-items: center; gap: 14px; padding: 12px clamp(16px, 4vw, 48px); border-bottom: 1px solid var(--regle); background: var(--carte); }
  .retour { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 14px 0 10px; border: 1px solid var(--regle); border-radius: 8px; background: none; color: inherit; font: 600 14px var(--sans); cursor: pointer; }
  .retour:hover { border-color: var(--encre); } .retour:focus-visible { outline: 3px solid var(--lime); outline-offset: 2px; }
  .barre kbd { border-color: var(--regle); color: var(--doux); }
  .chemin { color: var(--doux); font-size: 14px; }
  .corps { max-width: 1100px; margin: 0 auto; padding: 36px clamp(16px, 4vw, 48px); }
  .corps h1 { display: flex; align-items: center; gap: 14px; margin: 0 0 6px; font-size: 40px; }
  .corps h1 svg { width: 30px; height: 30px; color: var(--doux); }
  .corps > p { margin: 0; color: var(--doux); }
  .corps .action { display: inline-block; margin-top: 18px; padding: 6px 12px; border-radius: 8px; background: var(--lime); font-weight: 600; }
  .squelette { display: grid; gap: 10px; margin-top: 32px; }
  .squelette span { height: 44px; border-radius: 8px; background: linear-gradient(90deg, #E3EAE0 0 30%, #EBF0E8 30% 100%); }
  .squelette span:nth-child(odd) { opacity: .7; }

  @media (max-width: 1180px) { .compactes .dos .bas { display: none; } }

  /* Tablette : les cinq piles tiennent sur une ligne, pas d'aperçu au survol si l'écran est tactile, cartes sur 2 ou 3 colonnes. */
  @media (min-width: 641px) and (max-width: 1023px) {
    .accueil h1 { font-size: 36px; }
    .priorites { padding-right: 10px; } .prio { width: 94px; height: 126px; margin-right: -18px; }
    .piles { gap: 12px; padding-top: 84px; }
    .pile { height: 196px; }
    .dos { padding: 14px; } .dos .nom { font-size: 19px; }
    .main { grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); }
  }
  @media (hover: none) and (min-width: 641px) { .piles:not(.compactes) { padding-top: 20px; } .fantome { display: none; } }

  /* Téléphone */
  @media (max-width: 640px) {
    .tete { grid-template-columns: auto minmax(0, 1fr); gap: 16px 18px; }
    .jour { width: 62px; } .jour b { font-size: 32px; }
    .accueil h1 { font-size: 30px; } .accueil p { font-size: 14px; }
    .priorites { grid-column: 1 / -1; }
    .prio { width: 96px; height: 124px; margin-right: 8px; transform: none; }
    .pioche input { font-size: 18px; } .pioche .aide { display: none; }
    .piles { grid-template-columns: repeat(5, 148px); overflow-x: auto; padding: 4px 2px 10px; margin: 18px -4px 0; scroll-snap-type: x mandatory; scrollbar-width: none; }
    .pile { height: 164px; scroll-snap-align: start; }
    .fantome { display: none; }
    .dos { padding: 14px; } .dos .nom { font-size: 19px; } .dos .bas kbd { display: none; }
    .main { grid-template-columns: 1fr; }
    .carte { min-height: 0; cursor: default; }
    .plateau h2 { display: none; }
    .piles.compactes { gap: 8px; }
    .compactes .pile { height: 46px; }
    .compactes .dos { padding: 0 12px; } .compactes .dos .nom { font-size: 15px; }
  }
  @media (max-width: 400px) {
    .pioche input { font-size: 16px; }
  }
  @media (hover: none) { .pile:hover .fantome { transform: translateY(calc(var(--i) * -3px)); } .carte:hover { transform: none; } }
`;

function Nom({ texte, q }) {
  const i = q ? norm(texte).indexOf(q) : -1;
  if (i < 0) return texte;
  return <>{texte.slice(0, i)}<mark>{texte.slice(i, i + q.length)}</mark>{texte.slice(i + q.length)}</>;
}

function Module({ etat, fermer, enregistrer }) {
  const ref = useRef(null);
  const retour = useRef(null);
  const { m, action } = etat;
  const Icone = m.icone;
  const decoupe = (r) => (r ? `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 14px)` : "inset(45% 45% 45% 45% round 14px)");
  const source = () => (etat.source?.isConnected ? etat.source.getBoundingClientRect() : etat.rect);

  const parti = useRef(false);
  const partir = () => {
    if (parti.current) return;
    parti.current = true;
    if (calme()) return fermer();
    ref.current.animate([{ clipPath: "inset(0 0 0 0 round 0px)" }, { clipPath: decoupe(source()) }], { duration: 300, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }).finished.catch(() => {}).then(fermer);
  };

  useLayoutEffect(() => {
    enregistrer(partir);
    document.body.style.overflow = "hidden";
    retour.current.focus({ preventScroll: true });
    if (!calme()) {
      ref.current.animate([{ clipPath: decoupe(etat.rect) }, { clipPath: "inset(0 0 0 0 round 0px)" }], { duration: 400, easing: EASE });
      ref.current.querySelector(".corps").animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 260, delay: 180, easing: EASE, fill: "backwards" });
    }
    return () => { enregistrer(null); document.body.style.overflow = ""; };
  }, []);

  return (
    <div ref={ref} className="module" role="dialog" aria-modal="true" aria-labelledby="t-module">
      <div className="barre">
        <button ref={retour} type="button" className="retour" onClick={partir}><ArrowLeft size={18} aria-hidden="true" />Retour aux piles</button>
        <kbd>Échap</kbd>
        <span className="chemin">{m.groupe}</span>
      </div>
      <div className="corps">
        <h1 id="t-module"><Icone aria-hidden="true" />{m.nom}</h1>
        <p>{m.n ? `${m.n} ${m.unite}. ` : ""}{m.info}</p>
        {action && <span className="action">{action}</span>}
        <div className="squelette" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <span key={i} />)}</div>
      </div>
    </div>
  );
}

function Page() {
  const [pile, setPile] = useState(null);
  const [q, setQ] = useState("");
  const [epingles, setEpingles] = useState(lire);
  const [ouvert, setOuvert] = useState(null);
  const [glisse, setGlisse] = useState(null);
  const [survol, setSurvol] = useState(false);
  const [enCours, setEnCours] = useState(null); // pile choisie, le temps de descendre jusqu'à la table
  const ouvreRef = useRef(false);
  const nav = useRef(null);
  const table = useRef(null);

  const champ = useRef(null);
  const piles = useRef({});
  const cartes = useRef(new Map());
  const minis = useRef(new Map());
  const deja = useRef(new Set());
  const occupe = useRef(false);
  const vol = useRef(null);
  const fermerModule = useRef(null);
  const sourceGlisse = useRef(null);

  const f = norm(q.trim());
  const main = f
    ? MODULES.filter((m) => [m.nom, m.groupe, m.info, ...m.actions].some((t) => norm(t).includes(f)))
    : pile ? parGroupe(pile) : [];
  const cle = main.map((m) => m.id).join();

  useEffect(() => localStorage.setItem(CLE, JSON.stringify(epingles)), [epingles]);

  const ecart = (el, g) => {
    const a = piles.current[g]?.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    return a ? { dx: a.left + a.width / 2 - (b.left + b.width / 2), dy: a.top + a.height / 2 - (b.top + b.height / 2) } : { dx: 0, dy: 0 };
  };

  // Distribution : chaque nouvelle carte part de sa pile et vole jusqu'à sa place.
  useLayoutEffect(() => {
    const neuves = main.filter((m) => !deja.current.has(m.id));
    deja.current = new Set(main.map((m) => m.id));
    if (calme()) return;
    neuves.forEach((m, i) => {
      const el = cartes.current.get(m.id);
      if (!el) return;
      const { dx, dy } = ecart(el, m.groupe);
      el.animate(
        [{ transform: `translate(${dx}px, ${dy}px) rotate(${rot(m.id)}deg) scale(.55)`, opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: "none", opacity: 1 }],
        { duration: 480, delay: i * 45, easing: EASE, fill: "backwards" },
      );
    });
  }, [cle]);

  // Une carte gardée arrive dans « Mes cartes » depuis l'endroit où on l'a lâchée.
  useLayoutEffect(() => {
    const v = vol.current;
    vol.current = null;
    const el = v && minis.current.get(v.id);
    if (!el || !v.rect || calme()) return;
    const b = el.getBoundingClientRect();
    el.animate(
      [{ transform: `translate(${v.rect.left - b.left}px, ${v.rect.top - b.top}px) scale(${v.rect.width / b.width}, ${v.rect.height / b.height})`, opacity: 0.6 }, { transform: "none", opacity: 1 }],
      { duration: 420, easing: EASE },
    );
  }, [epingles]);

  // Ramasser : les cartes retournent dans leur pile, puis la table se vide.
  const ramasser = (ensuite) => {
    const els = [...cartes.current.entries()];
    if (calme() || !els.length) return ensuite();
    occupe.current = true;
    const anims = els.map(([id, el], i) => {
      const { dx, dy } = ecart(el, module(id).groupe);
      return el.animate(
        [{ transform: "none", opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) rotate(${rot(id)}deg) scale(.55)`, opacity: 0 }],
        { duration: 260, delay: (els.length - 1 - i) * 20, easing: "cubic-bezier(.4,0,1,1)", fill: "forwards" },
      );
    });
    Promise.allSettled(anims.map((a) => a.finished)).then(() => { occupe.current = false; ensuite(); });
  };

  const doux = () => (calme() ? "auto" : "smooth");
  const descendre = (g) => {
    if (!table.current || !nav.current) return;
    const el = g && piles.current[g]?.parentElement; // sur mobile, la pile choisie revient au centre du bandeau
    if (el) nav.current.scrollLeft = el.offsetLeft - (nav.current.clientWidth - el.offsetWidth) / 2; // instantané : deux défilements doux simultanés s’annulent
    scrollTo({ top: Math.max(0, table.current.getBoundingClientRect().top + scrollY - nav.current.offsetHeight - 14), behavior: doux() });
  };
  const toutRamasser = () => ramasser(() => { setQ(""); setPile(null); setEnCours(null); scrollTo({ top: 0, behavior: doux() }); });

  const choisir = (g) => {
    if (occupe.current || enCours) return;
    if (pile === g && !f) return toutRamasser();
    if (main.length) return ramasser(() => { setQ(""); setPile(g); requestAnimationFrame(() => descendre(g)); });
    // Premier appui : les piles se verrouillent en haut, la page descend, puis les cartes sont distribuées.
    setQ("");
    setEnCours(g);
    requestAnimationFrame(() => {
      descendre(g);
      setTimeout(() => { setPile(g); setEnCours(null); }, calme() ? 0 : 420);
    });
  };

  const ouvrir = (m, el, action) => {
    if (ouvreRef.current) return; // un double clic n'ouvre qu'une fois
    ouvreRef.current = true;
    setOuvert({ m, action, source: el, rect: el?.getBoundingClientRect() ?? null, retour: document.activeElement });
  };
  const fermer = () => {
    const r = ouvert?.retour;
    setOuvert(null);
    ouvreRef.current = false;
    requestAnimationFrame(() => r?.isConnected && r.focus({ preventScroll: true }));
  };

  const epingler = (id, el) => {
    if (!id || epingles.includes(id)) return;
    vol.current = { id, rect: el?.getBoundingClientRect() };
    setEpingles((l) => [...l, id]);
  };
  const retirer = (id) => setEpingles((l) => l.filter((x) => x !== id));

  useEffect(() => {
    const touche = (e) => {
      if (e.key === "Escape") {
        if (fermerModule.current) return fermerModule.current();
        if (f || pile) return toutRamasser();
        return;
      }
      if (ouvert || e.ctrlKey || e.metaKey || e.altKey || ["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
      if (e.key === "/") { e.preventDefault(); champ.current?.focus(); return; }
      if (/^\p{L}$/u.test(e.key)) { champ.current?.focus(); return; } // taper une lettre n'importe où commence la recherche
      const k = Number(e.key);
      if (k >= 1 && k <= GROUPES.length) choisir(GROUPES[k - 1]);
    };
    addEventListener("keydown", touche);
    return () => removeEventListener("keydown", touche);
  });

  const aujourdhui = new Date();
  const mois = new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(aujourdhui);
  const semaine = new Intl.DateTimeFormat("fr-FR", { weekday: "long" }).format(aujourdhui);

  return (
    <div className="page">
      <style>{css}</style>
      <div className="large">
        <header className="tete">
          <time className="jour" dateTime={aujourdhui.toISOString().slice(0, 10)}>
            <span className="mois">{mois}</span>
            <b>{aujourdhui.getDate()}</b>
            <span className="sem">{semaine}</span>
          </time>
          <div className="accueil">
            <h1>{salutation()} Mohamed</h1>
            <p>Votre journée tient en trois cartes. Survolez-les, ouvrez celle qui presse.</p>
          </div>
          <ul className="priorites" aria-label="Priorités du jour">
            {RESUME.map(([id, libelle], k) => {
              const m = module(id);
              const Icone = m.icone;
              return (
                <li key={id}>
                  <button type="button" className="prio" style={{ "--k": k, "--r": `${(k - 1) * 7}deg`, "--y": `${k === 1 ? -6 : 0}px` }} onClick={(e) => ouvrir(m, e.currentTarget)}>
                    <span className="chiffre">{m.n}</span>
                    <Icone aria-hidden="true" />
                    <span className="lib">{libelle}</span>
                    <span className="miroir" aria-hidden="true">{m.n}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </header>
        <label className="pioche">
          <Search size={22} aria-hidden="true" />
          <span className="sr-only">Chercher un module ou une action</span>
          <input ref={champ} type="text" value={q} onChange={(e) => { setQ(e.target.value); if (pile) setPile(null); }} placeholder="Piocher une carte : TVA, relevé, chèque…" autoComplete="off" />
          <span className="aide">Tapez n'importe où</span>
        </label>

        <nav ref={nav} className={`piles ${pile || f || enCours ? "compactes" : ""}`} aria-label="Domaines">
          {GROUPES.map((g, k) => {
            const mods = parGroupe(g);
            const total = mods.reduce((t, m) => t + (m.n || 0), 0);
            const active = (pile === g || enCours === g) && !f;
            return (
              <button key={g} type="button" className={`pile ${active ? "active" : ""}`} aria-pressed={active} aria-keyshortcuts={String(k + 1)} onClick={() => choisir(g)}>
                {mods.slice(0, 4).map((m, i) => {
                  const Icone = m.icone;
                  return <span key={m.id} className="fantome" style={{ "--i": i, zIndex: 4 - i }} aria-hidden="true"><Icone />{m.nom}</span>;
                })}
                <span className="dos" ref={(el) => (piles.current[g] = el)}>
                  <span className="nom">{g}</span>
                  <span className="compte">{mods.length} modules</span>
                  {total > 0 && <span className="total">{total}<span className="sr-only"> éléments en attente</span></span>}
                  <span className="bas"><span>{active ? "Ramasser" : "Distribuer"}</span><kbd aria-hidden="true">{k + 1}</kbd></span>
                </span>
              </button>
            );
          })}
        </nav>

        <section ref={table} className="table" aria-labelledby="t-table" aria-live="polite">
          {main.length > 0 ? (
            <>
              <div className="table-tete">
                <h2 id="t-table">{f ? `« ${q.trim()} »` : pile}</h2>
                <span>{main.length} {main.length > 1 ? "cartes" : "carte"}{f ? (main.length > 1 ? " trouvées dans les piles" : " trouvée dans les piles") : ""}</span>
                <button type="button" className="ramasser" onClick={toutRamasser}>Ramasser <kbd aria-hidden="true">Échap</kbd></button>
              </div>
              <ul className="main">
                {main.map((m) => {
                  const Icone = m.icone;
                  const garde = epingles.includes(m.id);
                  return (
                    <li
                      key={m.id}
                      ref={(el) => (el ? cartes.current.set(m.id, el) : cartes.current.delete(m.id))}
                      className={`carte ${glisse === m.id ? "glisse" : ""}`}
                      draggable
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", m.id); e.dataTransfer.effectAllowed = "copy"; sourceGlisse.current = e.currentTarget; setGlisse(m.id); }}
                      onDragEnd={() => { setGlisse(null); setSurvol(false); }}
                    >
                      <span className="ligne">
                        <Icone aria-hidden="true" />
                        <button type="button" className="ouvrir" onClick={(e) => ouvrir(m, e.currentTarget.closest(".carte"))}><Nom texte={m.nom} q={f} /></button>
                        {m.n ? <span className="n">{m.n}<span className="sr-only"> {m.unite}</span></span> : null}
                      </span>
                      <p className="info">{m.info}</p>
                      <div className="actions">
                        {m.actions.map((a) => <button key={a} type="button" onClick={(e) => ouvrir(m, e.currentTarget.closest(".carte"), a)}>{a}</button>)}
                        <button type="button" className="epingle" aria-pressed={garde} aria-label={garde ? `Retirer ${m.nom} de mes cartes` : `Garder ${m.nom} dans mes cartes`}
                          onClick={(e) => (garde ? retirer(m.id) : epingler(m.id, e.currentTarget.closest(".carte")))}>
                          {garde ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <div className="invite">
              <h2 id="t-table" className="sr-only">Table</h2>
              <p>{f ? `Aucune carte ne correspond à « ${q.trim()} ». Essayez « TVA », « relevé » ou « chèque ».` : "Cliquez sur une pile pour distribuer ses cartes, ou tapez un mot pour faire venir les cartes de toutes les piles."}</p>
              <span className="touches"><span><kbd>1</kbd> à <kbd>5</kbd> distribuer</span><span><kbd>/</kbd> chercher</span><span><kbd>Échap</kbd> ramasser</span></span>
            </div>
          )}
        </section>
      </div>

      <aside
        className={`plateau ${glisse ? "attente" : ""} ${survol ? "survol" : ""}`}
        aria-labelledby="t-mes-cartes"
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; if (!survol) setSurvol(true); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSurvol(false); }}
        onDrop={(e) => { e.preventDefault(); setSurvol(false); epingler(e.dataTransfer.getData("text/plain"), sourceGlisse.current); }}
      >
        <h2 id="t-mes-cartes">Mes cartes</h2>
        <ul>
          {epingles.map(module).filter(Boolean).map((m) => {
            const Icone = m.icone;
            return (
              <li key={m.id} ref={(el) => (el ? minis.current.set(m.id, el) : minis.current.delete(m.id))}>
                <button type="button" className="mini" onClick={(e) => ouvrir(m, e.currentTarget.parentElement)}>
                  <Icone aria-hidden="true" />{m.nom}{m.n ? <span className="n">{m.n}<span className="sr-only"> {m.unite}</span></span> : null}
                </button>
                <button type="button" className="retirer" aria-label={`Retirer ${m.nom} de mes cartes`} onClick={() => retirer(m.id)}><X size={15} aria-hidden="true" /></button>
              </li>
            );
          })}
        </ul>
        {(glisse || epingles.length === 0) && <p className="indice">{glisse ? "Lâchez la carte ici pour la garder" : "Glissez une carte ici pour la garder sous la main"}</p>}
      </aside>

      {ouvert && <Module etat={ouvert} fermer={fermer} enregistrer={(fn) => (fermerModule.current = fn)} />}
    </div>
  );
}

createRoot(document.getElementById("app")).render(<Page />);
