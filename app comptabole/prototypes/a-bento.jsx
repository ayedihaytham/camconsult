import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowUpRight, Search } from "lucide-react";
import { GROUPES, JETONS, MODULES, salutation } from "./modules.jsx";

const css = `${JETONS}
  .page { max-width: 1400px; margin: 0 auto; padding: 36px clamp(16px, 4vw, 48px) 48px; }
  .tete { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 16px 32px; }
  .date { color: var(--doux); font-size: 14px; }
  h1 { margin: 4px 0 0; font: 500 40px/1.1 var(--serif); font-variation-settings: "opsz" 60; }
  .chercher { display: flex; align-items: center; gap: 10px; height: 44px; min-width: 300px; padding: 0 14px; border: 1px solid var(--regle); border-radius: 10px; background: var(--carte); color: var(--doux); font-size: 14px; }
  .chercher kbd { margin-left: auto; padding: 1px 6px; border: 1px solid var(--regle); border-radius: 4px; font: 11px var(--mono); }
  .filtres { display: flex; flex-wrap: wrap; gap: 6px; margin: 26px 0 16px; }
  .filtres button { height: 32px; padding: 0 12px; border: 1px solid var(--regle); border-radius: 99px; background: transparent; color: var(--encre); font: 500 13px var(--sans); cursor: pointer; }
  .filtres button[aria-pressed="true"] { border-color: var(--encre); background: var(--encre); color: #fff; }
  .filtres button:focus-visible { outline: 2px solid var(--encre); outline-offset: 2px; }
  .bento { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); grid-auto-rows: 132px; grid-auto-flow: dense; gap: 12px; }
  .carte { position: relative; display: flex; flex-direction: column; padding: 16px 18px; border-radius: 12px; background: var(--carte); text-decoration: none; box-shadow: 0 1px 0 var(--regle); transition: opacity 200ms, transform 160ms cubic-bezier(.2,0,0,1), box-shadow 160ms; overflow: hidden; }
  .carte:hover { transform: translateY(-2px); box-shadow: 0 0 0 1px var(--encre), 0 14px 28px -20px rgba(18,58,49,.6); }
  .carte:focus-visible { outline: 3px solid var(--lime); outline-offset: 2px; }
  .carte.p2 { grid-column: span 2; } .carte.p3 { grid-column: span 3; grid-row: span 2; }
  .carte.estompee { opacity: .28; }
  .carte .haut { display: flex; align-items: center; gap: 10px; }
  .carte .haut svg { width: 18px; height: 18px; color: var(--doux); flex-shrink: 0; }
  .carte .nom { font: 600 15px var(--sans); }
  .carte .fleche { margin-left: auto; opacity: 0; transition: opacity 120ms; }
  .carte:hover .fleche, .carte:focus-visible .fleche { opacity: 1; }
  .carte .info { margin-top: auto; color: var(--doux); font-size: 13px; }
  .carte .chiffre { font: 600 34px/1 var(--serif); font-variant-numeric: tabular-nums; margin-top: 10px; }
  .carte .chiffre small { margin-left: 6px; font: 500 13px var(--sans); color: var(--doux); }
  /* Carte phare : encre */
  .carte.phare { background: var(--encre); color: #fff; }
  .carte.phare .haut svg, .carte.phare .info, .carte.phare .chiffre small { color: #A9C2B7; }
  .barre { display: flex; gap: 3px; height: 12px; margin: 18px 0 10px; }
  .barre span { border-radius: 3px; }
  .legende { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap: 6px 16px; font-size: 13px; color: #CFE0D6; }
  .legende i { display: inline-block; width: 9px; height: 9px; margin-right: 7px; border-radius: 2px; }
  .lignes { margin: 10px 0 0; padding: 0; list-style: none; font-size: 13px; }
  .lignes li { display: flex; justify-content: space-between; gap: 8px; padding: 3px 0; border-top: 1px solid var(--regle); }
  .lignes li span:last-child { color: var(--doux); white-space: nowrap; }
  .avatars { display: flex; margin-top: 10px; } .avatars span { display: grid; place-items: center; width: 28px; height: 28px; margin-right: -6px; border: 2px solid #fff; border-radius: 99px; background: #CFE0D2; font-size: 11px; font-weight: 700; }
  .avatars + p { margin: 8px 0 0; font-size: 13px; }
  .decompte { display: flex; align-items: baseline; gap: 8px; margin-top: 8px; } .decompte b { font: 600 40px/1 var(--serif); }
  .annee { height: 6px; margin-top: 10px; border-radius: 3px; background: #E3EAE0; } .annee span { display: block; height: 100%; width: 93%; border-radius: 3px; background: var(--encre); }
  .badge { position: absolute; top: 14px; right: 14px; min-width: 24px; padding: 0 7px; border-radius: 99px; background: var(--lime); color: var(--encre); font: 700 12px/22px var(--sans); text-align: center; }
  .carte:hover .badge { opacity: 0; }
  @media (max-width: 1100px) { .bento { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  @media (max-width: 680px) { .bento { grid-template-columns: repeat(2, minmax(0, 1fr)); } .carte.p3 { grid-column: span 2; } h1 { font-size: 30px; } .chercher { min-width: 0; width: 100%; } }
`;

function Apercu({ m }) {
  if (m.id === "collectes")
    return (
      <>
        <div className="chiffre">{m.n}<small>{m.unite}</small></div>
        <div className="barre" aria-hidden="true">
          <span style={{ flex: 7, background: "#8CCFA5" }} /><span style={{ flex: 4, background: "#E8C35A" }} /><span style={{ flex: 4, background: "#F08A7A" }} /><span style={{ flex: 3, background: "#8FC1E3" }} />
        </div>
        <div className="legende">
          <span><i style={{ background: "#8CCFA5" }} />7 validées</span><span><i style={{ background: "#E8C35A" }} />4 à valider</span>
          <span><i style={{ background: "#F08A7A" }} />4 à corriger</span><span><i style={{ background: "#8FC1E3" }} />3 chez le client</span>
        </div>
      </>
    );
  if (m.id === "taches")
    return (
      <ul className="lignes">
        <li><span>Préparer la TVA de Sahara Export</span><span>en cours</span></li>
        <li><span>Relancer Medina Textile</span><span>à faire</span></li>
      </ul>
    );
  if (m.id === "messagerie")
    return (
      <>
        <div className="avatars" aria-hidden="true"><span>MT</span><span>CD</span><span>SE</span></div>
        <p>« Les relevés de novembre sont en pièce jointe. »</p>
      </>
    );
  if (m.id === "etats")
    return (
      <>
        <div className="decompte"><b>24</b><span>jours avant la clôture 2026</span></div>
        <div className="annee" aria-hidden="true"><span /></div>
      </>
    );
  if (m.id === "banque")
    return (
      <svg viewBox="0 0 200 44" style={{ width: "100%", height: 44, marginTop: 8 }} aria-hidden="true">
        <polyline fill="none" stroke="#123A31" strokeWidth="2" points="0,34 20,30 40,32 60,22 80,26 100,16 120,20 140,12 160,18 180,8 200,10" />
        <circle cx="200" cy="10" r="3" fill="#123A31" />
      </svg>
    );
  return null;
}

function Page() {
  const [groupe, setGroupe] = useState(null);
  const date = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return (
    <div className="page">
      <style>{css}</style>
      <header className="tete">
        <div>
          <div className="date">{date}</div>
          <h1>{salutation()} Mohamed</h1>
        </div>
        <div className="chercher"><Search size={16} aria-hidden="true" />Aller à un module ou un client<kbd>Ctrl K</kbd></div>
      </header>
      <div className="filtres" role="group" aria-label="Domaines">
        {GROUPES.map((g) => (
          <button key={g} type="button" aria-pressed={groupe === g} onClick={() => setGroupe(groupe === g ? null : g)}>{g}</button>
        ))}
      </div>
      <nav className="bento" aria-label="Modules">
        {MODULES.map((m) => {
          const Icone = m.icone;
          const grand = m.poids > 1;
          return (
            <a key={m.id} href="#" className={`carte p${m.poids} ${m.id === "collectes" ? "phare" : ""} ${groupe && m.groupe !== groupe ? "estompee" : ""}`}>
              <span className="haut"><Icone aria-hidden="true" /><span className="nom">{m.nom}</span><ArrowUpRight className="fleche" size={16} aria-hidden="true" /></span>
              {grand ? <Apercu m={m} /> : null}
              {m.n && !grand && <span className="badge">{m.n}<span className="sr-only"> {m.unite}</span></span>}
              {m.id !== "collectes" && m.id !== "etats" && <span className="info">{grand && m.n ? `${m.n} ${m.unite} · ` : ""}{m.info}</span>}
            </a>
          );
        })}
      </nav>
    </div>
  );
}

createRoot(document.getElementById("app")).render(<Page />);
