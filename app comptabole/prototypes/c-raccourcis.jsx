import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Pin, PinOff, Search } from "lucide-react";
import { GROUPES, JETONS, MODULES, salutation } from "./modules.jsx";

const css = `${JETONS}
  .page { max-width: 1320px; margin: 0 auto; padding: 40px clamp(16px, 4vw, 48px) 56px; }
  h1 { margin: 0; font: 500 38px/1.1 var(--serif); font-variation-settings: "opsz" 60; }
  .champ { display: flex; align-items: center; gap: 12px; height: 60px; margin-top: 22px; padding: 0 18px; border-radius: 12px; background: var(--carte); box-shadow: 0 1px 0 var(--regle); }
  .champ:focus-within { box-shadow: 0 0 0 2px var(--encre); }
  .champ svg { color: var(--doux); }
  .champ input { flex: 1; min-width: 0; height: 100%; border: 0; background: transparent; font: 500 20px var(--serif); color: var(--encre); outline: none; }
  .champ span { color: var(--doux); font-size: 13px; white-space: nowrap; }
  h2 { margin: 34px 0 12px; font: 600 13px var(--sans); color: var(--doux); }
  .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; align-items: start; }
  .grille.epingles { grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); }
  .carte { position: relative; display: grid; grid-template-rows: auto auto 0fr; padding: 14px 16px; border-radius: 12px; background: var(--carte); box-shadow: 0 1px 0 var(--regle); transition: grid-template-rows 220ms cubic-bezier(.2,0,0,1), box-shadow 160ms; }
  .carte:hover, .carte:focus-within { grid-template-rows: auto auto 1fr; box-shadow: 0 0 0 1px var(--encre), 0 16px 30px -22px rgba(18,58,49,.7); z-index: 2; }
  .epingles .carte { background: var(--encre); color: #fff; padding: 18px; }
  .epingles .carte .info { color: #A9C2B7; }
  .ligne { display: flex; align-items: center; gap: 10px; }
  .ligne > svg { width: 18px; height: 18px; color: var(--doux); flex-shrink: 0; }
  .epingles .ligne > svg { color: var(--lime); }
  .ouvrir { font: 600 15.5px var(--sans); text-decoration: none; }
  .ouvrir::after { content: ""; position: absolute; inset: 0; border-radius: 12px; }
  .ouvrir:focus-visible { outline: none; } .carte:has(.ouvrir:focus-visible) { box-shadow: 0 0 0 3px var(--lime); }
  .ouvrir mark { background: var(--lime); color: var(--encre); border-radius: 2px; }
  .n { margin-left: auto; min-width: 24px; padding: 0 7px; border-radius: 99px; background: var(--lime); color: var(--encre); font: 700 12px/22px var(--sans); text-align: center; }
  .info { margin: 6px 0 0 28px; color: var(--doux); font-size: 13px; }
  .tiroir { overflow: hidden; }
  .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 12px 0 0 28px; }
  .actions a, .actions button { position: relative; z-index: 1; display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 10px; border: 1px solid var(--regle); border-radius: 7px; background: transparent; color: inherit; font: 500 13px var(--sans); text-decoration: none; cursor: pointer; }
  .epingles .actions a, .epingles .actions button { border-color: #3A6457; }
  .actions a:hover, .actions button:hover { background: rgba(211,235,94,.25); }
  .actions button.epingle { margin-left: auto; }
  .actions :focus-visible { outline: 2px solid var(--lime); outline-offset: 1px; }
  .vide { padding: 24px 0; color: var(--doux); }
  @media (hover: none) { .carte { grid-template-rows: auto auto 1fr; } }
  ::view-transition-group(*) { animation-duration: 280ms; animation-timing-function: cubic-bezier(.2,0,0,1); }
`;

const CLE = "maquette-epingles";
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)) ?? ["collectes", "taches", "messagerie", "dossiers"]; } catch { return ["collectes", "taches", "messagerie", "dossiers"]; } };

function Nom({ texte, q }) {
  const i = q ? texte.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return texte;
  return <>{texte.slice(0, i)}<mark>{texte.slice(i, i + q.length)}</mark>{texte.slice(i + q.length)}</>;
}

function Carte({ m, q, epingle, basculer }) {
  const Icone = m.icone;
  return (
    <div className="carte" style={{ viewTransitionName: `m-${m.id}` }}>
      <span className="ligne">
        <Icone aria-hidden="true" />
        <a href="#" className="ouvrir"><Nom texte={m.nom} q={q} /></a>
        {m.n ? <span className="n">{m.n}<span className="sr-only"> {m.unite}</span></span> : null}
      </span>
      <span className="info">{m.info}</span>
      <div className="tiroir">
        <div className="actions">
          {m.actions.map((a) => <a key={a} href="#">{a}</a>)}
          <button type="button" className="epingle" onClick={basculer} aria-label={epingle ? `Désépingler ${m.nom}` : `Épingler ${m.nom}`}>
            {epingle ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </div>
  );
}

function Page() {
  const [q, setQ] = useState("");
  const [epingles, setEpingles] = useState(lire);
  const champ = useRef(null);
  useEffect(() => localStorage.setItem(CLE, JSON.stringify(epingles)), [epingles]);
  // Taper n'importe où commence la recherche
  useEffect(() => {
    const f = (e) => {
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement?.tagName !== "INPUT") champ.current?.focus();
      if (e.key === "Escape") setQ("");
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, []);
  const basculer = (id) => {
    const maj = () => flushSync(() => setEpingles((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])));
    if (document.startViewTransition && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(maj);
    else maj();
  };
  const f = q.trim().toLowerCase();
  const visibles = MODULES.filter((m) => !f || m.nom.toLowerCase().includes(f) || m.groupe.toLowerCase().includes(f) || m.info.toLowerCase().includes(f) || m.actions.some((a) => a.toLowerCase().includes(f)));
  const haut = visibles.filter((m) => epingles.includes(m.id));
  return (
    <div className="page">
      <style>{css}</style>
      <h1>{salutation()} Mohamed</h1>
      <label className="champ">
        <Search size={20} aria-hidden="true" />
        <span className="sr-only">Rechercher un module ou une action</span>
        <input ref={champ} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Que voulez-vous ouvrir ? Un module, une action…" />
        <span>Tapez n'importe où</span>
      </label>
      {haut.length > 0 && (
        <section aria-labelledby="t-epingles">
          <h2 id="t-epingles">Épinglés</h2>
          <div className="grille epingles">{haut.map((m) => <Carte key={m.id} m={m} q={f} epingle basculer={() => basculer(m.id)} />)}</div>
        </section>
      )}
      {GROUPES.map((g) => {
        const mods = visibles.filter((m) => m.groupe === g && !epingles.includes(m.id));
        if (!mods.length) return null;
        return (
          <section key={g} aria-labelledby={`t-${g}`}>
            <h2 id={`t-${g}`}>{g}</h2>
            <div className="grille">{mods.map((m) => <Carte key={m.id} m={m} q={f} epingle={false} basculer={() => basculer(m.id)} />)}</div>
          </section>
        );
      })}
      {visibles.length === 0 && <p className="vide" role="status">Aucun module ne correspond à « {q} ». Essayez « collecte », « TVA » ou « banque ».</p>}
    </div>
  );
}

createRoot(document.getElementById("app")).render(<Page />);
