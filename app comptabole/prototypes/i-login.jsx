// Maquettes (non livrées) : trois compositions du login « casier qui s'ouvre », pour équilibrer le casier et la fiche d'entrée
// et essayer trois places du logo. Mêmes matières que l'application (acier, bristol, encre, cachet rouge ; Big Shoulders, Familjen).
// Rien n'est envoyé : la saisie anime seulement la plaque (initiales) et la clé (un cran par caractère).
import { useState } from "react";
import { createRoot } from "react-dom/client";

const JOUR = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
const JOUR_MAJ = JOUR.charAt(0).toUpperCase() + JOUR.slice(1);
const AUJ = new Date();
const CLOTURE = Math.round((new Date(AUJ.getFullYear(), 11, 31) - new Date(AUJ.getFullYear(), AUJ.getMonth(), AUJ.getDate())) / 864e5);
const RUBRIQUES = ["Banque", "Achats", "Ventes", "Caisse", "Paie", "TVA", "Social", "Fiscal", "Stock", "Contrats", "Juridique", "Courrier", "Notes", "Bilan", "Archives", "Immos", "Devis", "Relevés", "Factures", "Avoirs", "Douane", "Leasing", "Assurance", "Prêts", "Capital", "Statuts", "PV", "Baux", "Frais", "Divers", "Export", "Import"];

function initialesDe(id) {
  const parts = id.trim().split("@")[0].split(/[^\p{L}]+/u).filter(Boolean);
  if (!parts.length) return "";
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
}

function useSaisie() {
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [visible, setVisible] = useState(false);
  return { identifiant, setIdentifiant, motDePasse, setMotDePasse, visible, setVisible, initiales: initialesDe(identifiant), crans: Math.min(motDePasse.length, 12) };
}

/** Le casier : `colonnes` × `rangees` ; la case « vous » à l'index `vous`. `etroit` resserre les portes (casier de fond). */
function Casier({ s, colonnes, rangees, vous, socle = true, className = "" }) {
  const n = colonnes * rangees;
  let r = 0;
  return (
    <div className={`m ${className}`} aria-hidden="true">
      <ul className="m-cases" style={{ gridTemplateColumns: `repeat(${colonnes}, minmax(0, 1fr))` }}>
        {Array.from({ length: n }, (_, i) => {
          const estVous = i === vous;
          const nom = estVous ? null : RUBRIQUES[r++ % RUBRIQUES.length];
          return (
            <li key={i} className={`m-case${estVous ? " is-vous" : ""}`}>
              <span className="m-porte">
                {estVous ? (
                  <>
                    <span className="m-serrure"><i style={{ transform: `rotate(${s.crans * 30}deg)` }} /></span>
                    <b className={`m-plaque${s.initiales ? " is-imprimee" : ""}`}>{s.initiales || "· ·"}</b>
                  </>
                ) : (
                  <>
                    <span className="m-etiquette">{nom}</span>
                    <i className="m-tirette" />
                  </>
                )}
              </span>
            </li>
          );
        })}
      </ul>
      {socle && (
        <div className="m-socle">
          <span>Clôture {AUJ.getFullYear()} dans <b>{CLOTURE}</b> jours</span>
          <span className="m-voyants">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</span>
        </div>
      )}
    </div>
  );
}

function Etapes({ s, className = "" }) {
  const faites = s.initiales ? (s.motDePasse ? 1 : 1) : 0;
  const items = [
    ["Votre identifiant", "la plaque s'imprime"],
    ["Votre mot de passe", "la clé tourne"],
    ["Le code à 6 chiffres", "les voyants s'allument"],
  ];
  return (
    <ol className={`e ${className}`}>
      {items.map(([quoi, effet], i) => (
        <li key={quoi} className={i < faites ? "is-faite" : i === faites ? "is-courante" : ""}>
          <b>{quoi}</b>
          <span>{effet}</span>
        </li>
      ))}
    </ol>
  );
}

function Formulaire({ s }) {
  return (
    <form className="f-form" onSubmit={(e) => e.preventDefault()}>
      <label className="f-champ">
        <span>Identifiant</span>
        <input value={s.identifiant} onChange={(e) => s.setIdentifiant(e.target.value)} placeholder="prenom.nom" autoComplete="off" />
      </label>
      <label className="f-champ">
        <span>Mot de passe</span>
        <span className="f-mdp">
          <input type={s.visible ? "text" : "password"} value={s.motDePasse} onChange={(e) => s.setMotDePasse(e.target.value)} autoComplete="off" />
          <button type="button" onClick={() => s.setVisible((v) => !v)}>{s.visible ? "Masquer" : "Afficher"}</button>
        </span>
      </label>
      <button type="submit" className="f-entrer">Se connecter</button>
      <a className="f-lien" href="#oubli">Mot de passe oublié ?</a>
    </form>
  );
}

function Fiche({ s, logo, className = "" }) {
  return (
    <div className={`f ${className}`}>
      {logo && <img className="f-logo" src="/brand/logo-cabinet-navy.png" alt="Cabinet Ayadi Mohamed" />}
      <p className="f-date">{JOUR_MAJ}</p>
      <h1>{s.initiales ? "Bon retour" : "Connexion"}</h1>
      <p className="f-aide">Votre fiche d'entrée : identifiant et mot de passe.</p>
      <Formulaire s={s} />
    </div>
  );
}

/* 1 · Un seul meuble : la fiche sort de la case « vous », le logo est gravé sur le fronton du casier. */
function Direction1() {
  const s = useSaisie();
  return (
    <div className="d1">
      <div className="d1-meuble">
        <div className="d1-fronton">
          <img src="/brand/logo-cabinet-white.png" alt="Cabinet Ayadi Mohamed" />
        </div>
        <Casier s={s} colonnes={6} rangees={4} vous={17} />
        <Fiche s={s} className="d1-fiche" />
      </div>
      <div className="d1-bas">
        <h2>{s.initiales ? "Votre case vous attend." : "Le casier du cabinet est fermé à clé."}</h2>
        <Etapes s={s} />
      </div>
    </div>
  );
}

/* 2 · Le comptoir : le casier en mur du fond, la fiche posée à cheval sur le comptoir d'encre ; le logo sur le comptoir. */
function Direction2() {
  const s = useSaisie();
  return (
    <div className="d2">
      <div className="d2-mur">
        <Casier s={s} colonnes={9} rangees={4} vous={11} socle={false} />
      </div>
      <div className="d2-comptoir">
        <div className="d2-gauche">
          <img src="/brand/logo-cabinet-white.png" alt="Cabinet Ayadi Mohamed" />
          <h2>{s.initiales ? "Votre case vous attend." : "Le casier du cabinet est fermé à clé."}</h2>
        </div>
        <Fiche s={s} className="d2-fiche" />
        <div className="d2-droite">
          <Etapes s={s} className="e-sombre" />
          <p>Clôture {AUJ.getFullYear()} dans <b>{CLOTURE}</b> jours</p>
        </div>
      </div>
    </div>
  );
}

/* 3 · Même plan : un seul fond, une ligne d'en-tête (logo à gauche, date à droite), le casier et la fiche à la même hauteur. */
function Direction3() {
  const s = useSaisie();
  return (
    <div className="d3">
      <header className="d3-tete">
        <img src="/brand/logo-cabinet-navy.png" alt="Cabinet Ayadi Mohamed" />
        <span>{JOUR_MAJ}</span>
      </header>
      <div className="d3-plan">
        <div className="d3-gauche">
          <h2>{s.initiales ? "Votre case vous attend." : "Le casier du cabinet est fermé à clé."}</h2>
          <Casier s={s} colonnes={4} rangees={4} vous={9} />
        </div>
        <Fiche s={s} className="d3-fiche" />
      </div>
      <Etapes s={s} className="d3-etapes" />
    </div>
  );
}

const CSS = `
:root{--acier:#C7CED5;--acier-3:#66727F;--acier-4:#8E99A4;--encre:#212932;--encre-2:#2E3843;--encre-3:#3A4551;--papier:#F2F0EA;--bristol:#FDFCF8;
--tampon:#B3361F;--bleu:#2D5A86;--bleu-pale:#C9D8E8;--fond:#DDE2E6;--titre:"Big Shoulders Display","Arial Narrow",sans-serif;--texte:"Familjen Grotesk","Segoe UI",sans-serif}
body{background:var(--fond);color:var(--encre);font:15px/1.45 var(--texte)}
button,input{font:inherit;color:inherit}button{cursor:pointer;border:0;background:none}
h1,h2{margin:0;letter-spacing:0}

/* Casier */
.m{padding:clamp(8px,1.2vh,12px);border-radius:4px;background:linear-gradient(#b9c2ca,#a3adb7);box-shadow:inset 0 2px 0 #d5dbe0,0 3px 0 #7d8995,0 24px 34px -24px var(--encre)}
.m-cases{display:grid;gap:clamp(6px,1vh,10px);margin:0;padding:0;list-style:none}
.m-case{position:relative;height:var(--h,clamp(46px,8.4vh,80px));overflow:hidden;border-radius:2px;background:#2b343e;box-shadow:inset 0 6px 10px rgb(0 0 0/.45),0 0 0 3px var(--acier-4)}
.m-porte{position:absolute;inset:0;display:grid;grid-template-rows:1fr auto;align-content:center;justify-items:center;gap:clamp(4px,.9vh,8px);padding:0 6px;background:linear-gradient(135deg,#aeb7c0,#939ea9);box-shadow:inset 0 0 0 2px #7d8995,inset 0 2px 0 #cdd4da}
.m-etiquette{align-self:end;max-width:100%;overflow:hidden;padding:1px 6px;border:2px solid #8e99a4;border-radius:2px;background:var(--papier);font:600 11px/1.2 var(--texte);text-overflow:ellipsis;white-space:nowrap}
.m-tirette{align-self:start;width:22px;height:6px;border-radius:3px;background:var(--encre-2);box-shadow:inset 0 2px 2px rgb(0 0 0/.5)}
.m-case.is-vous .m-porte{background:linear-gradient(135deg,#c2cad2,#a3adb7)}
.m-serrure{display:grid;width:28px;height:28px;place-items:center;align-self:end;border-radius:50%;background:radial-gradient(circle,#e2e6ea 0 45%,#8e99a4 47% 100%)}
.m-serrure i{width:4px;height:15px;border-radius:2px;background:var(--encre);transition:transform 180ms}
.m-plaque{align-self:start;min-width:58px;padding:1px 8px;border-radius:2px;background:var(--encre);color:#c7ced5;font:700 12px/1.3 var(--texte);letter-spacing:.22em;text-align:center}
.m-plaque.is-imprimee{color:#fff}
.m-socle{display:flex;align-items:center;justify-content:space-between;margin-top:10px;padding:8px 12px;border-radius:2px;background:linear-gradient(#8e99a4,#7b8691);box-shadow:inset 0 2px 0 #a9b3bc;font-size:13px;font-weight:700}
.m-socle b{font:800 18px var(--titre)}
.m-voyants{display:flex;gap:5px;opacity:.45}.m-voyants i{width:10px;height:10px;border-radius:50%;background:#4a5561}

/* Étapes */
.e{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:0;padding:0;list-style:none;counter-reset:e}
.e li{position:relative;display:grid;padding:8px 10px 8px 40px;border-radius:2px;background:rgb(255 255 255/.45);box-shadow:inset 0 0 0 1px var(--acier-4);color:var(--acier-3);font-size:13px;line-height:1.25;counter-increment:e}
.e li::before{content:counter(e);position:absolute;left:10px;top:50%;display:grid;width:22px;height:22px;place-items:center;border-radius:50%;background:var(--acier-4);color:var(--encre);font:800 14px/1 var(--titre);transform:translateY(-50%)}
.e b{color:var(--encre)}
.e li.is-courante{background:var(--encre);box-shadow:none;color:var(--acier)}.e li.is-courante b{color:#fff}.e li.is-courante::before{background:#e8c46b}
.e li.is-faite::before{content:"✓";background:var(--bleu);color:#fff;font:700 13px/1 var(--texte)}
.e-sombre li{background:var(--encre-2);box-shadow:inset 0 0 0 1px var(--encre-3);color:#9aa5b0}.e-sombre b{color:#fff}
.e-sombre li.is-courante{background:var(--papier);color:var(--acier-3)}.e-sombre li.is-courante b{color:var(--encre)}

/* Fiche */
.f{position:relative;padding:24px 26px 22px 30px;border-top:4px solid var(--bleu-pale);background:var(--bristol);box-shadow:0 1px 0 #11161b,0 30px 40px -24px #000}
.f::before{content:"";position:absolute;left:0;top:-4px;bottom:0;width:5px;background:var(--tampon)}
.f-logo{display:block;width:150px;margin:0 0 14px}
.f-date{margin:0;color:var(--acier-3);font-size:13px}
.f h1{margin:4px 0 2px;font:800 clamp(30px,4.4vh,38px)/1 var(--titre)}
.f-aide{margin:0 0 16px;color:var(--acier-3)}
.f-form{display:grid;gap:12px}
.f-champ{display:grid;gap:5px}.f-champ>span:first-child{font-size:13px;font-weight:600}
.f-champ input{width:100%;height:clamp(40px,5.2vh,46px);padding:0 12px;border:0;border-radius:2px;background:var(--encre);color:#fff;font:600 15px var(--texte);letter-spacing:.06em;box-shadow:inset 0 2px 4px rgb(0 0 0/.5)}
.f-champ input::placeholder{color:#7f8b97}
.f-mdp{position:relative;display:block}.f-mdp input{padding-right:88px}
.f-mdp button{position:absolute;right:6px;top:50%;height:30px;padding:0 9px;border-radius:2px;background:var(--encre-3);color:var(--acier);font-size:12.5px;font-weight:600;transform:translateY(-50%)}
.f-entrer{height:clamp(42px,5.4vh,48px);margin-top:4px;border-radius:2px;background:var(--tampon);color:#fff;font:800 20px var(--titre);letter-spacing:.03em}
.f-lien{justify-self:start;color:var(--bleu);font-size:13.5px;font-weight:600;text-underline-offset:3px}

/* 1 · Un seul meuble */
.d1{display:grid;height:100dvh;grid-template-rows:1fr auto;justify-items:center;align-items:center;gap:clamp(10px,2vh,22px);padding:clamp(16px,3vh,36px) 40px;background:radial-gradient(60% 50% at 50% 45%,rgb(255 255 255/.6),transparent 70%)}
.d1-meuble{--fw:clamp(320px,27vw,400px);position:relative;width:min(1180px,100%);padding-top:clamp(40px,6.2vh,58px);padding-right:calc(var(--fw) + 20px)}
.d1-fronton{position:absolute;left:0;right:calc(var(--fw) + 20px);top:0;display:flex;height:clamp(40px,6.2vh,58px);align-items:center;justify-content:center;border-radius:4px 4px 0 0;background:linear-gradient(var(--encre-3),var(--encre));box-shadow:inset 0 -3px 0 #11161b}
.d1-fronton img{height:62%;width:auto}
.d1-meuble .m{border-radius:0 0 4px 4px}
.d1-fiche{position:absolute;right:0;top:50%;width:var(--fw);transform:translateY(-40%) rotate(1.2deg)}
/* La languette : la fiche sort de la case « vous » (un trait d'encre la relie au casier). */
.d1-fiche::after{content:"";position:absolute;left:-46px;top:50%;width:46px;height:14px;background:linear-gradient(90deg,#2b343e,var(--bristol));transform:translateY(-50%)}
.d1-bas{display:grid;width:min(1180px,100%);grid-template-columns:auto minmax(0,1fr);align-items:center;gap:28px}
.d1-bas h2{white-space:nowrap;font:800 clamp(26px,4vh,40px)/.95 var(--titre)}

/* 2 · Le comptoir */
.d2{display:grid;height:100dvh;grid-template-rows:minmax(0,1fr) clamp(230px,34vh,300px);overflow:hidden}
.d2-mur{display:flex;align-items:flex-end;justify-content:center;overflow:hidden;padding:0 0 0;background:linear-gradient(#cfd5db,var(--fond))}
.d2-mur .m{width:calc(100% + 120px);margin:0 -60px -10px;--h:clamp(58px,13vh,118px);border-radius:0}
.d2-comptoir{position:relative;display:grid;grid-template-columns:minmax(0,1fr) clamp(340px,30vw,420px) minmax(0,1fr);align-items:center;gap:clamp(20px,3vw,48px);padding:0 clamp(24px,4vw,64px);background:linear-gradient(var(--encre-2) 0 10px,var(--encre) 10px);box-shadow:inset 0 3px 0 #4a5561;color:#fff}
.d2-gauche img{display:block;width:clamp(150px,13vw,200px);margin-bottom:14px}
.d2-gauche h2{max-width:13ch;font:800 clamp(30px,5vh,48px)/.95 var(--titre)}
.d2-fiche{color:var(--encre);align-self:start;margin-top:calc(-1 * clamp(200px,30vh,270px))}
.d2-droite .e{grid-template-columns:1fr}
.d2-droite p{margin:12px 0 0;color:#9aa5b0;font-size:13px}.d2-droite b{color:#fff;font:800 18px var(--titre)}

/* 3 · Même plan */
.d3{display:grid;height:100dvh;grid-template-rows:auto minmax(0,1fr) auto;gap:clamp(12px,2.4vh,26px);padding:clamp(16px,3vh,32px) clamp(24px,5vw,72px)}
.d3-tete{display:flex;align-items:center;justify-content:space-between;padding-bottom:clamp(10px,1.8vh,16px);border-bottom:2px solid var(--encre)}
.d3-tete img{width:clamp(150px,12vw,190px)}.d3-tete span{font-weight:600}
.d3-plan{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(340px,.65fr);align-items:stretch;gap:clamp(24px,4vw,64px);min-height:0}
.d3-gauche{display:flex;min-height:0;flex-direction:column;justify-content:center;gap:clamp(10px,2vh,18px)}
.d3-gauche h2{font:800 clamp(34px,6vh,64px)/.92 var(--titre)}
.d3-fiche{display:flex;flex-direction:column;justify-content:center;align-self:center}
.d3-etapes{padding-top:clamp(10px,1.8vh,16px);border-top:1px solid var(--acier-4)}
`;

const DIRECTIONS = [
  { id: "1", nom: "1 · Un seul meuble", C: Direction1 },
  { id: "2", nom: "2 · Le comptoir", C: Direction2 },
  { id: "3", nom: "3 · Même plan", C: Direction3 },
];

function App() {
  const [id, setId] = useState(() => new URLSearchParams(location.search).get("d") ?? "1");
  const D = DIRECTIONS.find((d) => d.id === id) ?? DIRECTIONS[0];
  const choisir = (d) => {
    setId(d);
    history.replaceState(null, "", `?d=${d}`);
  };
  return (
    <>
      <style>{CSS}</style>
      <D.C key={D.id} />
      <nav aria-label="Directions" style={{ position: "fixed", right: 12, top: 12, zIndex: 100, display: "flex", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .35)", font: "13px system-ui" }}>
        {DIRECTIONS.map((d) => (
          <button key={d.id} onClick={() => choisir(d.id)} aria-current={d.id === id ? "page" : undefined} style={{ height: 30, padding: "0 12px", borderRadius: 6, background: d.id === id ? "#fff" : "transparent", color: d.id === id ? "#111" : "#ddd" }}>
            {d.nom}
          </button>
        ))}
      </nav>
    </>
  );
}

createRoot(document.getElementById("app")).render(<App />);
