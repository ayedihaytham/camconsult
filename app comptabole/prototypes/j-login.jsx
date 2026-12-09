// Maquette (non livrée) : le login en tableau à volets (afficheur mécanique de gare). Tout le login est le tableau : l'identifiant et le mot
// de passe s'écrivent en volets qui basculent, l'horloge tourne, une ligne fait défiler les rubriques du casier, un refus passe en rouge
// et l'entrée fait tout basculer en « BIENVENUE ». Connexion simulée : n'importe quel identifiant et mot de passe, puis le code 123456.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

const ALPHABET = " ABCDEFGHIJKLMNOPQRSTUVWXYZÀÂÇÉÈÊÎÔÛ0123456789.-_@'●:/?!";
const PAS = 70; // durée d'un basculement de volet (ms)
const reduit = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const RUBRIQUES = ["BANQUE", "ACHATS", "VENTES", "CAISSE", "PAIE", "TVA", "SOCIAL", "FISCAL", "STOCK", "JURIDIQUE", "COURRIER", "BILAN"];
const AUJ = new Date();
const CLOTURE = Math.round((new Date(AUJ.getFullYear(), 11, 31) - new Date(AUJ.getFullYear(), AUJ.getMonth(), AUJ.getDate())) / 864e5);

/** Les caractères par lesquels passe un volet pour aller de `de` à `vers` (au plus une dizaine : le dernier est la cible). */
function suite(de, vers) {
  const L = ALPHABET.length;
  const a = Math.max(0, ALPHABET.indexOf(de));
  const b = ALPHABET.indexOf(vers);
  if (b < 0) return [vers];
  const distance = (b - a + L) % L;
  const n = Math.min(distance, 4 + Math.floor(Math.random() * 6));
  return Array.from({ length: n }, (_, j) => ALPHABET[(b - (n - 1 - j) + L) % L]);
}

/** Un volet : la moitié haute de l'ancien caractère bascule vers le bas, puis la moitié basse du nouveau se rabat. */
function Volet({ c, retard = 0, curseur = false }) {
  const [etat, setEtat] = useState({ de: " ", vers: " ", k: 0 });
  const courant = useRef(" ");
  useEffect(() => {
    if (c === courant.current) return;
    if (reduit()) {
      courant.current = c;
      setEtat((e) => ({ de: c, vers: c, k: e.k }));
      return;
    }
    const seq = suite(courant.current, c);
    let i = 0;
    let t;
    const pas = () => {
      const de = courant.current;
      const vers = seq[i++];
      courant.current = vers;
      setEtat((e) => ({ de, vers, k: e.k + 1 }));
      if (i < seq.length) t = setTimeout(pas, PAS);
    };
    t = setTimeout(pas, retard);
    return () => clearTimeout(t);
  }, [c, retard]);
  return (
    <span className={`v${curseur ? " is-curseur" : ""}`}>
      <span className="v-haut"><i>{etat.vers}</i></span>
      <span className="v-bas"><i>{etat.de}</i></span>
      {etat.k > 0 && (
        <>
          <span key={`h${etat.k}`} className="v-volet-haut"><i>{etat.de}</i></span>
          <span key={`b${etat.k}`} className="v-volet-bas"><i>{etat.vers}</i></span>
        </>
      )}
    </span>
  );
}

/** Une ligne du tableau : `texte` calé sur `n` volets ; la cascade part de la gauche. */
function Ligne({ texte, n, depart = 0, ton = "", curseur = -1 }) {
  const chars = [...texte.toUpperCase().padEnd(n, " ")].slice(0, n);
  return (
    <span className={`l ${ton}`} aria-hidden="true">
      {chars.map((ch, i) => (
        <Volet key={i} c={ch} retard={depart + i * 26} curseur={i === curseur} />
      ))}
    </span>
  );
}

function useHorloge() {
  const [t, setT] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setT(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return t;
}

function useColonnes() {
  const calc = () => (window.innerWidth < 640 ? 13 : window.innerWidth < 1024 ? 18 : 22);
  const [n, setN] = useState(calc);
  useEffect(() => {
    const f = () => setN(calc());
    addEventListener("resize", f);
    return () => removeEventListener("resize", f);
  }, []);
  return n;
}

function prenomDe(id) {
  const p = id.trim().split("@")[0].split(/[^\p{L}]+/u).filter(Boolean)[0] ?? "";
  return p.length > 12 ? p.slice(0, 12) : p;
}

function Tableau() {
  const n = useColonnes();
  const heure = useHorloge();
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [code, setCode] = useState("");
  const [visible, setVisible] = useState(false);
  const [etape, setEtape] = useState("identite"); // identite | code | entre
  const [refus, setRefus] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [rubrique, setRubrique] = useState(0);
  const [focus, setFocus] = useState("");
  const champId = useRef(null);
  const champCode = useRef(null);

  useEffect(() => {
    const id = setInterval(() => setRubrique((r) => (r + 1) % RUBRIQUES.length), 3200);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (!refus) return;
    const t = setTimeout(() => setRefus(""), 2600);
    return () => clearTimeout(t);
  }, [refus]);

  const prenom = prenomDe(identifiant);
  const hh = String(heure.getHours()).padStart(2, "0");
  const mm = String(heure.getMinutes()).padStart(2, "0");
  const jour = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "2-digit", month: "short" }).format(heure).replace(/\./g, "");

  const entrer = (e) => {
    e.preventDefault();
    if (occupe) return;
    if (etape === "identite") {
      if (!identifiant.trim() || !motDePasse) return setRefus("IDENTIFIANT REQUIS");
      setOccupe(true);
      setTimeout(() => {
        setOccupe(false);
        setEtape("code");
        setTimeout(() => champCode.current?.focus(), 50);
      }, 900);
    } else if (etape === "code") {
      setOccupe(true);
      setTimeout(() => {
        setOccupe(false);
        if (code === "123456") setEtape("entre");
        else {
          setRefus("CODE REFUSÉ");
          setCode("");
        }
      }, 700);
    }
  };
  useEffect(() => {
    if (etape === "code" && code.length === 6 && !occupe) entrer({ preventDefault() {} });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);
  useEffect(() => {
    if (etape !== "entre") return;
    const t = setTimeout(() => {
      setEtape("identite");
      setIdentifiant("");
      setMotDePasse("");
      setCode("");
      champId.current?.focus();
    }, 4200);
    return () => clearTimeout(t);
  }, [etape]);

  const entre = etape === "entre";
  const ligne1 = entre ? `BIENVENUE ${prenom}` : prenom ? `BONJOUR ${prenom}` : "CASIER DU CABINET";
  const ligne2 = entre ? "OUVERTURE DU CASIER" : `TRI EN COURS : ${RUBRIQUES[rubrique]}`;
  const ligne3 = entre ? "BON TRAVAIL" : `CLÔTURE ${AUJ.getFullYear()} J-${CLOTURE}`;
  const statut = entre
    ? "ACCÈS AUTORISÉ"
    : refus
      ? refus
      : occupe
        ? "VÉRIFICATION..."
        : etape === "code"
          ? "DEUXIÈME CLÉ : CODE"
          : "ACCÈS SÉCURISÉ";
  const tonStatut = entre ? "is-bleu" : refus ? "is-rouge" : occupe ? "is-ambre" : "";

  const idAffiche = identifiant.length > n ? identifiant.slice(-n) : identifiant;
  const mdpAffiche = (visible ? motDePasse : "●".repeat(motDePasse.length)).slice(-n);
  const codeAffiche = code.padEnd(6, "_").split("").join(" ");

  return (
    <div className={`hall${entre ? " is-entre" : ""}`}>
      <div className="bati">
        <header className="bati-tete">
          <img src="/brand/logo-cabinet-white.png" alt="Cabinet Ayadi Mohamed" />
          <span className="bati-heure">
            <Ligne texte={jour} n={10} depart={200} ton="is-petit" />
            <Ligne texte={`${hh}:${mm}`} n={5} depart={400} />
          </span>
        </header>

        <div className="tableau">
          <div className="rang is-annonce">
            <Ligne texte={ligne1} n={n} depart={300} />
          </div>
          <div className="rang">
            <Ligne texte={ligne2} n={n} depart={500} />
          </div>
          <div className="rang">
            <Ligne texte={ligne3} n={n} depart={700} />
          </div>

          <form className="saisie" onSubmit={entrer}>
            {etape !== "code" ? (
              <>
                <label className={`rang is-champ${focus === "id" ? " is-focus" : ""}`}>
                  <span className="rang-lib">Identifiant</span>
                  <Ligne texte={entre ? "" : idAffiche} n={n} depart={900} curseur={focus === "id" ? Math.min(idAffiche.length, n - 1) : -1} />
                  <input
                    ref={champId}
                    value={identifiant}
                    onChange={(e) => setIdentifiant(e.target.value)}
                    onFocus={() => setFocus("id")}
                    onBlur={() => setFocus("")}
                    autoComplete="username"
                    spellCheck={false}
                    autoFocus
                  />
                </label>
                <label className={`rang is-champ${focus === "mdp" ? " is-focus" : ""}`}>
                  <span className="rang-lib">Mot de passe</span>
                  <Ligne texte={entre ? "" : mdpAffiche} n={n} depart={1100} curseur={focus === "mdp" ? Math.min(mdpAffiche.length, n - 1) : -1} />
                  <input
                    type={visible ? "text" : "password"}
                    value={motDePasse}
                    onChange={(e) => setMotDePasse(e.target.value)}
                    onFocus={() => setFocus("mdp")}
                    onBlur={() => setFocus("")}
                    autoComplete="current-password"
                  />
                </label>
              </>
            ) : (
              <label className={`rang is-champ is-code${focus === "code" ? " is-focus" : ""}`}>
                <span className="rang-lib">Code à 6 chiffres</span>
                <Ligne texte={codeAffiche} n={n} curseur={focus === "code" ? Math.min(code.length * 2, n - 1) : -1} />
                <input
                  ref={champCode}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  onFocus={() => setFocus("code")}
                  onBlur={() => setFocus("")}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </label>
            )}

            <div className="rang is-statut">
              <span className="rang-lib">État</span>
              <Ligne texte={statut} n={n} depart={1300} ton={tonStatut} />
            </div>
            <p className="sr-only" role="status">{statut.toLowerCase()}</p>

            <div className="commandes">
              {etape === "code" ? (
                <button type="button" className="lien" onClick={() => setEtape("identite")}>Revenir au mot de passe</button>
              ) : (
                <a className="lien" href="#oubli">Mot de passe oublié ?</a>
              )}
              {etape !== "code" && (
                <button type="button" className="bascule" aria-pressed={visible} onClick={() => setVisible((v) => !v)}>
                  <i aria-hidden="true" /> Afficher le mot de passe
                </button>
              )}
              <button type="submit" className="entrer" disabled={occupe || entre}>
                {etape === "code" ? "Vérifier" : "Se connecter"}
              </button>
            </div>
          </form>
        </div>
      </div>
      <p className="pied">Démo : n'importe quel identifiant et mot de passe, puis le code 123456.</p>
    </div>
  );
}

const CSS = `
:root{--encre:#212932;--encre-2:#2E3843;--encre-3:#3A4551;--acier:#C7CED5;--acier-3:#66727F;--acier-4:#8E99A4;--papier:#F2F0EA;
--tampon:#B3361F;--bleu:#2D5A86;--ambre:#E8C46B;--titre:"Big Shoulders Display","Arial Narrow",sans-serif;--texte:"Familjen Grotesk","Segoe UI",sans-serif}
body{background:#151a20;color:#fff;font:15px/1.45 var(--texte)}
button,input{font:inherit;color:inherit}button{cursor:pointer;border:0;background:none}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

/* Le hall : la lumière tombe sur le tableau, son reflet glisse au sol. */
.hall{--cw:clamp(17px,min(2.55vw,4.4vh),40px);--ch:calc(var(--cw)*1.42);display:grid;min-height:100dvh;place-content:center;justify-items:center;gap:clamp(10px,2vh,22px);
  padding:clamp(14px,3vh,36px) 16px;background:radial-gradient(70% 60% at 50% 38%,#36414d 0%,#1d242c 55%,#11151a 100%)}
.bati{position:relative;padding:clamp(12px,2vh,20px) clamp(14px,1.6vw,24px) clamp(14px,2.2vh,22px);border-radius:6px;
  background:linear-gradient(#aeb7c0,#8e99a4 60%,#7b8691);box-shadow:inset 0 2px 0 #d5dbe0,inset 0 -3px 0 #5e6974,0 50px 80px -40px #000,0 0 0 1px #0b0e12;
  -webkit-box-reflect:below 6px linear-gradient(transparent 82%,rgb(255 255 255/.10))}
/* Rivets aux quatre coins du bâti. */
.bati::before,.bati::after{content:"";position:absolute;top:9px;width:8px;height:8px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#e5e9ed,#6f7a85);box-shadow:0 1px 0 #5e6974}
.bati::before{left:9px}.bati::after{right:9px}
.bati-tete{display:flex;align-items:center;justify-content:space-between;gap:20px;margin:0 0 clamp(8px,1.4vh,14px);padding:clamp(6px,1vh,10px) clamp(10px,1.2vw,16px);border-radius:3px;background:var(--encre);box-shadow:inset 0 2px 6px rgb(0 0 0/.6)}
.bati-tete img{width:clamp(130px,13vw,190px);height:auto}
.bati-heure{display:flex;align-items:center;gap:14px}
.tableau{display:grid;gap:clamp(4px,.8vh,8px);padding:clamp(10px,1.6vh,16px);border-radius:3px;background:#0e1216;box-shadow:inset 0 3px 10px rgb(0 0 0/.8)}

/* Rang : un libellé peint à gauche, la ligne de volets à droite. */
.rang{position:relative;display:grid;grid-template-columns:var(--lib,0px) auto;align-items:center;gap:12px}
.saisie,.tableau{--lib:clamp(84px,9vw,150px)}
.tableau>.rang{grid-template-columns:var(--lib) auto}
.rang>.l{grid-column:2}
.rang-lib{color:#9aa5b0;font:600 clamp(11px,1.6vh,13.5px)/1.15 var(--texte);text-align:right}
.saisie{display:grid;gap:clamp(4px,.8vh,8px);margin-top:clamp(6px,1.2vh,12px);padding-top:clamp(8px,1.4vh,14px);border-top:2px solid #232b34}
.rang.is-annonce .v{color:var(--ambre)}

/* Les champs : le vrai champ est posé, transparent, sur la ligne de volets. */
.rang.is-champ{cursor:text}
.rang.is-champ input{position:absolute;inset:0 0 0 calc(var(--lib) + 12px);width:auto;border:0;background:transparent;color:transparent;caret-color:transparent;outline:none}
.rang.is-champ input::selection{background:transparent}
.rang.is-champ.is-focus .l{outline:2px solid var(--ambre);outline-offset:4px;border-radius:3px}
.rang.is-champ.is-focus .rang-lib{color:#fff}

/* Volets */
.l{display:flex;gap:clamp(2px,.25vw,4px)}
.v{position:relative;display:block;width:var(--cw);height:var(--ch);perspective:calc(var(--ch)*6);color:var(--papier);
  font:800 calc(var(--ch)*.74)/var(--ch) var(--titre);text-align:center;font-variant-numeric:tabular-nums}
.v>span{position:absolute;left:0;right:0;height:50%;overflow:hidden;background:linear-gradient(#2a323b,#20272f);backface-visibility:hidden}
.v>span>i{position:absolute;left:0;right:0;height:var(--ch);font-style:normal}
.v-haut,.v-volet-haut{top:0;border-radius:3px 3px 0 0}
.v-bas,.v-volet-bas{bottom:0;border-radius:0 0 3px 3px;background:linear-gradient(#1d242b,#262e37)!important}
.v-haut>i,.v-volet-haut>i{top:0}
.v-bas>i,.v-volet-bas>i{bottom:0}
.v-volet-haut{z-index:2;transform-origin:50% 100%;animation:v-haut ${PAS}ms ease-in both}
.v-volet-bas{z-index:2;transform-origin:50% 0;animation:v-bas ${PAS}ms ease-out ${Math.round(PAS / 2)}ms both}
@keyframes v-haut{from{transform:rotateX(0);filter:brightness(1)}to{transform:rotateX(-90deg);filter:brightness(.55)}}
@keyframes v-bas{from{transform:rotateX(90deg);filter:brightness(1.4)}to{transform:rotateX(0);filter:brightness(1)}}
/* La charnière au milieu du volet, et ses deux axes. */
.v::after{content:"";position:absolute;left:0;right:0;top:calc(50% - 1px);z-index:3;height:2px;background:#0b0e12}
.v::before{content:"";position:absolute;top:calc(50% - 3px);left:-1px;right:-1px;z-index:4;height:6px;background:linear-gradient(90deg,#4a5561 0 2px,transparent 2px calc(100% - 2px),#4a5561 0)}
.v.is-curseur::after{top:auto;bottom:-5px;height:3px;background:var(--ambre);animation:v-clignote 1s steps(1) infinite}
@keyframes v-clignote{50%{opacity:0}}
.l.is-petit .v{--cw:clamp(13px,1.25vw,20px);--ch:calc(var(--cw)*1.42)}
.l.is-rouge .v>span{background:linear-gradient(#c2402a,#a3311c)!important}
.l.is-bleu .v>span{background:linear-gradient(#36689a,#285079)!important}
.l.is-ambre .v{color:var(--ambre)}

/* Commandes sur le bâti */
.commandes{display:flex;align-items:center;gap:clamp(12px,2vw,24px);margin-top:clamp(8px,1.6vh,16px);padding-left:calc(var(--lib) + 12px)}
.lien{color:#c9d3dc;font-size:13.5px;font-weight:600;text-decoration:underline;text-underline-offset:3px}
.lien:hover{color:#fff}
.bascule{display:inline-flex;align-items:center;gap:8px;color:#c9d3dc;font-size:13.5px;font-weight:600}
.bascule i{position:relative;width:34px;height:18px;border-radius:9px;background:#2a323b;box-shadow:inset 0 1px 3px #000}
.bascule i::after{content:"";position:absolute;left:2px;top:2px;width:14px;height:14px;border-radius:50%;background:var(--acier-4);transition:transform 160ms,background-color 160ms}
.bascule[aria-pressed="true"] i::after{transform:translateX(16px);background:var(--ambre)}
.entrer{margin-left:auto;height:clamp(40px,5.6vh,50px);padding:0 clamp(18px,2.2vw,30px);border-radius:3px;background:var(--tampon);color:#fff;font:800 clamp(18px,2.6vh,22px) var(--titre);letter-spacing:.04em;
  box-shadow:inset 0 2px 0 #d2573f,0 3px 0 #6e1f11,0 12px 20px -12px #000;transition:transform 120ms,box-shadow 120ms}
.entrer:hover{transform:translateY(-1px)}
.entrer:active{transform:translateY(2px);box-shadow:inset 0 2px 0 #d2573f,0 1px 0 #6e1f11}
.entrer:disabled{opacity:.6}
.lien:focus-visible,.bascule:focus-visible,.entrer:focus-visible{outline:3px solid var(--ambre);outline-offset:3px}
.pied{margin:0;color:#7f8b97;font-size:12.5px}

/* Entrée : le bâti s'élève et s'efface quand tout a basculé. */
.hall.is-entre .bati{animation:entre 900ms cubic-bezier(.2,0,0,1) 2200ms both}
@keyframes entre{to{transform:translateY(-24px) scale(.97);opacity:0}}

@media (max-width:1023px){.commandes{flex-wrap:wrap;padding-left:0}.entrer{width:100%;margin-left:0}}
@media (max-width:639px){.hall{--cw:clamp(16px,5.4vw,24px)}.saisie,.tableau{--lib:0px}.rang{grid-template-columns:auto!important;gap:4px}.rang-lib{text-align:left}
  .rang.is-champ input{inset:auto 0 0 0;height:var(--ch)}.bati-heure .l.is-petit{display:none}.bati{-webkit-box-reflect:none}}
@media (prefers-reduced-motion:reduce){.v-volet-haut,.v-volet-bas,.hall.is-entre .bati,.v.is-curseur::after{animation:none!important}.v-volet-haut,.v-volet-bas{display:none}}
`;

function App() {
  return (
    <>
      <style>{CSS}</style>
      <Tableau />
    </>
  );
}

createRoot(document.getElementById("app")).render(<App />);
