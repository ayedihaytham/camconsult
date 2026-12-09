import { useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { GROUPES, JETONS, parGroupe, salutation } from "./modules.jsx";

const css = `${JETONS}
  body { background: #F5F7F2; }
  .page { min-height: 100vh; display: flex; flex-direction: column; padding: 28px clamp(16px, 4vw, 56px) 32px; }
  .tete { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; padding-bottom: 18px; border-bottom: 2px solid var(--encre); }
  .tete b { font: 600 15px var(--sans); } .tete span { color: var(--doux); font-size: 14px; }
  .index { flex: 1; display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; }
  .rang { flex: 1; display: flex; align-items: center; gap: clamp(16px, 3vw, 40px); min-height: 96px; border-bottom: 1px solid var(--regle); overflow: hidden; }
  .mot {
    flex-shrink: 0; display: flex; align-items: flex-start; gap: 10px; padding: 0; border: 0; background: none; cursor: pointer; color: var(--encre); text-align: left;
    font: 400 clamp(44px, 7.6vw, 124px)/1 var(--serif); font-variation-settings: "opsz" 72; letter-spacing: -.02em;
    transition: font-size 320ms cubic-bezier(.2,0,0,1), color 200ms;
  }
  .rang:not(.ouvert) .mot { color: #71877D; }
  .rang:not(.ouvert):hover .mot { color: var(--encre); }
  .rang.ouvert .mot { font-size: clamp(30px, 3.4vw, 54px); font-weight: 500; }
  .mot:focus-visible { outline: 3px solid var(--lime); outline-offset: 6px; border-radius: 4px; }
  .mot sup { margin-top: .35em; padding: 2px 9px; border-radius: 99px; background: var(--lime); color: var(--encre); font: 700 14px var(--sans); letter-spacing: 0; }
  .cartes { display: flex; gap: 10px; min-width: 0; overflow-x: auto; padding: 14px 2px; scrollbar-width: thin; }
  .rang:not(.ouvert) .cartes { visibility: hidden; }
  .carte {
    flex: 0 0 auto; width: 196px; display: flex; flex-direction: column; gap: 6px; padding: 14px 16px; border-radius: 10px; background: var(--carte); text-decoration: none;
    box-shadow: 0 1px 0 var(--regle); opacity: 0; transform: translateX(40px);
  }
  .rang.ouvert .carte { animation: entrer 360ms cubic-bezier(.2,0,0,1) both; animation-delay: calc(var(--i) * 40ms); }
  @keyframes entrer { to { opacity: 1; transform: none; } }
  .carte:hover { box-shadow: 0 0 0 1px var(--encre); }
  .carte:focus-visible { outline: 3px solid var(--lime); outline-offset: 2px; }
  .carte .h { display: flex; align-items: center; gap: 8px; } .carte svg { width: 17px; height: 17px; color: var(--doux); }
  .carte .n { margin-left: auto; padding: 0 7px; border-radius: 99px; background: var(--encre); color: var(--lime); font: 700 12px/20px var(--sans); }
  .carte b { font: 600 15px/1.25 var(--sans); }
  .carte span.info { color: var(--doux); font-size: 12.5px; line-height: 1.35; }
  .pied { display: flex; justify-content: space-between; gap: 16px; padding-top: 14px; color: var(--doux); font-size: 13px; }
  .pied kbd { padding: 0 6px; border: 1px solid var(--regle); border-radius: 4px; font: 11px var(--mono); }
  @media (max-width: 760px) { .rang { flex-direction: column; align-items: flex-start; gap: 4px; padding: 14px 0; } .cartes { width: 100%; } .rang:not(.ouvert) .cartes { display: none; } }
`;

function Page() {
  const [ouvert, setOuvert] = useState(GROUPES[0]);
  const mots = useRef([]);
  const date = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const clavier = (e, k) => {
    const cible = e.key === "ArrowDown" ? k + 1 : e.key === "ArrowUp" ? k - 1 : null;
    if (cible === null || cible < 0 || cible >= GROUPES.length) return;
    e.preventDefault();
    setOuvert(GROUPES[cible]);
    mots.current[cible]?.focus();
  };
  return (
    <div className="page">
      <style>{css}</style>
      <header className="tete"><b>{salutation()} Mohamed</b><span>{date}</span></header>
      <ol className="index" aria-label="Modules par domaine">
        {GROUPES.map((g, k) => {
          const mods = parGroupe(g);
          const total = mods.reduce((t, m) => t + (m.n || 0), 0);
          const estOuvert = ouvert === g;
          return (
            <li key={g} className={`rang ${estOuvert ? "ouvert" : ""}`} onMouseEnter={() => setOuvert(g)}>
              <button ref={(el) => (mots.current[k] = el)} type="button" className="mot" aria-expanded={estOuvert} onFocus={() => setOuvert(g)} onKeyDown={(e) => clavier(e, k)}>
                {g}
                {total > 0 && <sup>{total}<span className="sr-only"> éléments en attente</span></sup>}
              </button>
              <div className="cartes">
                {mods.map((m, i) => {
                  const Icone = m.icone;
                  return (
                    <a key={m.id} href="#" className="carte" style={{ "--i": i }} tabIndex={estOuvert ? 0 : -1}>
                      <span className="h"><Icone aria-hidden="true" />{m.n ? <span className="n">{m.n}</span> : null}</span>
                      <b>{m.nom}</b>
                      <span className="info">{m.info}</span>
                    </a>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ol>
      <footer className="pied"><span>Survolez un domaine pour faire apparaître ses modules.</span><span><kbd>↑</kbd> <kbd>↓</kbd> changer de domaine</span></footer>
    </div>
  );
}

createRoot(document.getElementById("app")).render(<Page />);
