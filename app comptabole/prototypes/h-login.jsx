// Maquettes (non livrées) : trois directions pour la page de connexion, dans le langage du casier de tri (accueil, barre, tableau de bord) :
// acier, kraft, bristol, cachet rouge ; Big Shoulders Display et Familjen Grotesk. Rien de l'ancienne page (couloirs, cartes, anneau).
// Connexion simulée : n'importe quel identifiant et mot de passe passent à la vérification en deux étapes, le code 123456 entre.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

const JETONS = `
  --acier:#C7CED5; --acier-2:#9AA5B0; --acier-3:#66727F; --acier-4:#8E99A4; --encre:#212932; --encre-2:#2E3843; --encre-3:#3A4551;
  --papier:#F2F0EA; --papier-2:#E7E3D8; --trait:#DED9CC; --bristol:#FDFCF8; --kraft:#D8B878; --kraft-2:#BF9853;
  --tampon:#B3361F; --tampon-pale:#EAD3C3; --bleu:#2D5A86; --bleu-pale:#C9D8E8; --cuir:#5A1F17; --cuir-texte:#F1DCCF; --fond:#DDE2E6;
  --titre:"Big Shoulders Display","Arial Narrow",sans-serif; --texte:"Familjen Grotesk","Segoe UI",sans-serif; --courbe:cubic-bezier(.2,0,0,1);
`;
const AUJ = new Date();
const JOUR = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(AUJ);
const HEURE = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(AUJ);
const JOURS_CLOTURE = Math.round((new Date(AUJ.getFullYear(), 11, 31) - new Date(AUJ.getFullYear(), AUJ.getMonth(), AUJ.getDate())) / 864e5);

/** Le parcours commun : identifiant + mot de passe, puis code à six chiffres, puis entrée. */
function useConnexion() {
  const [etape, setEtape] = useState("identite"); // identite | code | entre
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [visible, setVisible] = useState(false);
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const attendre = (fn) => {
    setOccupe(true);
    setTimeout(() => {
      setOccupe(false);
      fn();
    }, 650);
  };
  const envoyer = (e) => {
    e.preventDefault();
    if (!identifiant.trim() || !motDePasse) return setErreur("Saisissez votre identifiant et votre mot de passe.");
    setErreur("");
    attendre(() => setEtape("code"));
  };
  const verifier = (e) => {
    e.preventDefault();
    if (code !== "123456") return setErreur("Ce code ne correspond pas. Saisissez le dernier code reçu (démo : 123456).");
    setErreur("");
    attendre(() => setEtape("entre"));
  };
  const recommencer = () => {
    setEtape("identite");
    setCode("");
    setErreur("");
  };
  // Avancement de la saisie, de 0 à 4 : les maquettes s'en servent pour « ouvrir » le décor à mesure.
  const palier = etape === "entre" ? 4 : etape === "code" ? 3 : (identifiant.trim() ? 1 : 0) + (motDePasse.length >= 4 ? 1 : 0);
  return { etape, identifiant, setIdentifiant, motDePasse, setMotDePasse, visible, setVisible, code, setCode, erreur, occupe, envoyer, verifier, recommencer, palier };
}

/** Les champs, partagés : seule leur mise en scène change d'une direction à l'autre. */
function Champs({ c, prefixe, boutonIdentite, boutonCode }) {
  if (c.etape === "code")
    return (
      <form className={`${prefixe}-form`} onSubmit={c.verifier} aria-label="Vérification en deux étapes">
        <p className={`${prefixe}-note`}>Un code à six chiffres vient d'être envoyé. Il reste valable dix minutes.</p>
        <label className={`${prefixe}-champ`}>
          <span>Code de vérification</span>
          <input value={c.code} onChange={(e) => c.setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="000000" className="is-code" />
        </label>
        {c.erreur && <p role="alert" className={`${prefixe}-erreur`}>{c.erreur}</p>}
        <button type="submit" className={`${prefixe}-entrer`} disabled={c.occupe || c.code.length < 6}>
          {c.occupe ? "Vérification…" : boutonCode}
        </button>
        <button type="button" className={`${prefixe}-lien`} onClick={c.recommencer}>
          Revenir à l'identifiant
        </button>
      </form>
    );
  return (
    <form className={`${prefixe}-form`} onSubmit={c.envoyer}>
      <label className={`${prefixe}-champ`}>
        <span>Identifiant</span>
        <input value={c.identifiant} onChange={(e) => c.setIdentifiant(e.target.value)} autoComplete="username" autoFocus placeholder="prenom.nom" spellCheck={false} />
      </label>
      <label className={`${prefixe}-champ`}>
        <span>Mot de passe</span>
        <span className={`${prefixe}-mdp`}>
          <input type={c.visible ? "text" : "password"} value={c.motDePasse} onChange={(e) => c.setMotDePasse(e.target.value)} autoComplete="current-password" />
          <button type="button" onClick={() => c.setVisible((v) => !v)} aria-pressed={c.visible}>
            {c.visible ? "Masquer" : "Afficher"}
          </button>
        </span>
      </label>
      {c.erreur && <p role="alert" className={`${prefixe}-erreur`}>{c.erreur}</p>}
      <button type="submit" className={`${prefixe}-entrer`} disabled={c.occupe}>
        {c.occupe ? "Vérification…" : boutonIdentite}
      </button>
      <button type="button" className={`${prefixe}-lien`}>
        Mot de passe oublié
      </button>
    </form>
  );
}

/* ================================================================ 1 · Le casier qui s'ouvre */
const css1 = `
.l1 { ${JETONS} min-height:100vh; display:grid; grid-template-columns:minmax(0,1.15fr) minmax(360px,.85fr); background:var(--fond); color:var(--encre); font:15px/1.45 var(--texte); }
.l1 :where(button,input) { font:inherit; color:inherit; }
.l1 :focus-visible { outline:3px solid var(--bleu); outline-offset:2px; }
.l1-scene { position:relative; display:flex; flex-direction:column; justify-content:center; gap:18px; padding:36px clamp(24px,5vw,72px); }
.l1-marque { font:800 22px/1 var(--titre); letter-spacing:.02em; }
.l1-marque small { display:block; margin-top:4px; color:var(--acier-3); font:500 13px var(--texte); letter-spacing:0; }
.l1-scene h1 { margin:0; font:800 clamp(44px,5.6vw,80px)/.92 var(--titre); }
.l1-scene > p { margin:0; max-width:46ch; color:var(--acier-3); }
.l1-meuble { border-radius:4px; background:linear-gradient(#B9C2CA,#A3ADB7); padding:12px; box-shadow:inset 0 2px 0 #D5DBE0, 0 3px 0 #7D8995, 0 24px 34px -24px var(--encre); }
.l1-cases { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px; margin:0; padding:0; list-style:none; }
.l1-case { position:relative; height:80px; overflow:hidden; border-radius:2px; background:linear-gradient(#27303A,#3B4652 70%); box-shadow:inset 0 6px 10px rgb(0 0 0 / .45), 0 0 0 3px var(--acier-4); perspective:500px; }
.l1-pli { position:absolute; left:12px; right:16px; bottom:16px; height:44px; border-radius:2px; background:var(--kraft); box-shadow:inset 0 0 0 1px var(--kraft-2); }
.l1-pli.is-bleu { background:var(--bleu-pale); box-shadow:inset 0 0 0 1px var(--bleu); }
.l1-porte { position:absolute; inset:0; display:grid; place-items:center; background:linear-gradient(135deg,#AEB7C0,#939EA9); box-shadow:inset 0 0 0 2px #7D8995, inset 0 2px 0 #CDD4DA; transform-origin:left center; transition:transform .55s var(--courbe); transition-delay:calc(var(--i) * 45ms); }
.l1-porte i { width:22px; height:6px; border-radius:3px; background:var(--encre-2); box-shadow:inset 0 2px 2px rgb(0 0 0 / .5); }
.l1-case.is-ouverte .l1-porte { transform:rotateY(-104deg); }
.l1-tiroir { display:flex; align-items:center; justify-content:space-between; margin-top:10px; padding:9px 12px; border-radius:2px; background:linear-gradient(var(--acier-4),#7B8691); box-shadow:inset 0 2px 0 #A9B3BC, inset 0 -2px 0 #5E6974; color:#13181D; font-size:13px; font-weight:700; }
.l1-tiroir b { font:800 18px var(--titre); }
.l1-fn { margin:0; color:var(--acier-3); font-size:12.5px; }
.l1-cote { display:flex; align-items:center; justify-content:center; padding:32px 24px; background:var(--encre); }
.l1-fiche { position:relative; width:min(400px,100%); padding:26px 26px 22px 30px; border-top:4px solid var(--bleu-pale); background:var(--bristol); box-shadow:0 1px 0 #11161B, 0 30px 40px -24px #000; }
.l1-fiche::before { content:""; position:absolute; left:0; top:-4px; bottom:0; width:5px; background:var(--tampon); }
.l1-fiche h2 { margin:0; font:800 34px/1 var(--titre); }
.l1-fiche > p { margin:6px 0 20px; color:var(--acier-3); }
.l1-form { display:grid; gap:14px; }
.l1-champ { display:grid; gap:5px; }
.l1-champ > span:first-child { font-size:13px; font-weight:600; }
.l1-champ input { width:100%; height:44px; padding:0 12px; border:0; border-radius:2px; background:var(--encre); color:#fff; font:600 15px var(--texte); letter-spacing:.06em; box-shadow:inset 0 2px 4px rgb(0 0 0 / .5); }
.l1-champ input::placeholder { color:#7F8B97; letter-spacing:.04em; }
.l1-champ input.is-code { font:800 26px var(--titre); letter-spacing:.4em; text-align:center; }
.l1-mdp { position:relative; display:block; }
.l1-mdp input { padding-right:84px; }
.l1-mdp button { position:absolute; right:6px; top:7px; height:30px; padding:0 9px; border:0; border-radius:2px; background:var(--encre-3); color:var(--acier); font-size:12.5px; font-weight:600; cursor:pointer; }
.l1-erreur { margin:0; padding:8px 10px; border-left:4px solid var(--tampon); background:var(--tampon-pale); font-size:13.5px; }
.l1-note { margin:0; color:var(--acier-3); }
.l1-entrer { height:46px; margin-top:4px; border:2px solid var(--tampon); border-radius:2px; background:var(--tampon); color:#fff; font:800 20px var(--titre); letter-spacing:.03em; cursor:pointer; transition:transform .12s; }
.l1-entrer:hover { transform:translateY(-1px); }
.l1-entrer:disabled { opacity:.6; cursor:default; transform:none; }
.l1-lien { justify-self:start; padding:2px 0; border:0; background:none; color:var(--bleu); font-size:13.5px; font-weight:600; text-decoration:underline; text-underline-offset:3px; cursor:pointer; }
.l1-entre { text-align:center; }
.l1-entre .l1-cachet { display:inline-grid; width:120px; height:120px; place-items:center; margin:8px auto 14px; border:4px solid var(--tampon); border-radius:50%; color:var(--tampon); font:800 30px/1 var(--titre); transform:rotate(-12deg); animation:l1-tampon .4s var(--courbe); }
@keyframes l1-tampon { from { opacity:0; transform:scale(1.6) rotate(-12deg); } }
@media (max-width:900px) { .l1 { grid-template-columns:1fr; } .l1-scene { padding:28px 18px; } .l1-cases { grid-template-columns:repeat(4,minmax(0,1fr)); gap:6px; } .l1-case { height:60px; } .l1-cote { padding:20px 14px 40px; } }
@media (prefers-reduced-motion:reduce) { .l1 * { transition:none !important; animation:none !important; } }
`;
function Direction1() {
  const c = useConnexion();
  // Seize cases : elles s'ouvrent à mesure que la fiche se remplit, toutes à l'entrée.
  const ouvertes = [0, 4, 8, 12, 16][c.palier];
  return (
    <div className="l1">
      <style>{css1}</style>
      <section className="l1-scene" aria-label="Présentation">
        <p className="l1-marque">
          CAMCONSULT<small>Cabinet AYEDI Mohamed, expertise comptable</small>
        </p>
        <h1>Le casier du cabinet est fermé à clé.</h1>
        <p>Identifiez-vous : les cases s'ouvrent à mesure, et vos dossiers vous attendent derrière.</p>
        <div className="l1-meuble" aria-hidden="true">
          <ul className="l1-cases">
            {Array.from({ length: 16 }, (_, i) => (
              <li key={i} className={`l1-case ${i < ouvertes ? "is-ouverte" : ""}`} style={{ "--i": i % 4 }}>
                <span className={`l1-pli ${i % 5 === 2 ? "is-bleu" : ""}`} />
                <span className="l1-porte">
                  <i />
                </span>
              </li>
            ))}
          </ul>
          <div className="l1-tiroir">
            <span>Clôture {AUJ.getFullYear()}</span>
            <b>dans {JOURS_CLOTURE} jours</b>
          </div>
        </div>
        <p className="l1-fn">Illustration : aucune donnée n'est affichée avant la connexion.</p>
      </section>
      <main className="l1-cote">
        <div className="l1-fiche">
          {c.etape === "entre" ? (
            <div className="l1-entre" role="status">
              <span className="l1-cachet">ENTRÉ</span>
              <h2>Bonjour.</h2>
              <p>Ouverture de votre accueil…</p>
              <button type="button" className="l1-lien" onClick={c.recommencer}>
                Rejouer la démo
              </button>
            </div>
          ) : (
            <>
              <h2>{c.etape === "code" ? "Deuxième clé" : "Fiche d'entrée"}</h2>
              <p>{JOUR.charAt(0).toUpperCase() + JOUR.slice(1)}, {HEURE}</p>
              <Champs c={c} prefixe="l1" boutonIdentite="Ouvrir le casier" boutonCode="Entrer" />
            </>
          )}
        </div>
      </main>
    </div>
  );
}

/* ================================================================ 2 · La pointeuse */
const css2 = `
.l2 { ${JETONS} min-height:100vh; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:28px; padding:40px 18px; background:radial-gradient(120% 80% at 50% 0%,#3A4551,var(--encre) 60%,#161C22); color:var(--acier); font:15px/1.45 var(--texte); }
.l2 :where(button,input) { font:inherit; color:inherit; }
.l2 :focus-visible { outline:3px solid var(--kraft); outline-offset:2px; }
.l2-tete { text-align:center; }
.l2-tete p { margin:0; color:var(--acier-2); }
.l2-tete h1 { margin:6px 0 0; color:#fff; font:800 clamp(40px,5vw,68px)/.95 var(--titre); }
.l2-machine { position:relative; width:min(460px,100%); padding:18px 18px 0; border-radius:10px 10px 4px 4px; background:linear-gradient(#B9C2CA,#8E99A4); box-shadow:inset 0 2px 0 #D5DBE0, 0 4px 0 #5E6974, 0 40px 60px -30px #000; }
.l2-cadran { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:12px 16px; border-radius:4px; background:#141A1F; box-shadow:inset 0 3px 8px #000; }
.l2-cadran b { color:#E8C46B; font:800 46px/1 var(--titre); font-variant-numeric:tabular-nums; letter-spacing:.04em; text-shadow:0 0 12px rgb(232 196 107 / .35); }
.l2-cadran span { color:#8E99A4; font-size:13px; text-align:right; }
.l2-fente { height:16px; margin:16px 30px 0; border-radius:3px 3px 0 0; background:#141A1F; box-shadow:inset 0 4px 6px #000; }
.l2-carton { position:relative; z-index:1; width:min(420px,100%); margin-top:-6px; padding:20px 22px 18px; border-radius:2px; background:var(--kraft); color:var(--encre); box-shadow:inset 0 0 0 1px var(--kraft-2), 0 24px 30px -20px #000; transition:transform .6s var(--courbe), opacity .6s; }
.l2-carton::before { content:""; position:absolute; inset:8px; border:1px dashed rgb(33 41 50 / .3); pointer-events:none; }
.l2-carton.is-pointe { transform:translateY(-120px) scaleY(.4); opacity:0; }
.l2-carton header { display:flex; align-items:baseline; justify-content:space-between; margin-bottom:12px; }
.l2-carton h2 { margin:0; font:800 28px/1 var(--titre); }
.l2-carton header small { font-size:12.5px; font-weight:600; }
.l2-form { position:relative; display:grid; gap:12px; }
.l2-champ { display:grid; grid-template-columns:120px minmax(0,1fr); align-items:center; gap:10px; }
.l2-champ > span:first-child { font-size:13px; font-weight:700; }
.l2-champ input { width:100%; height:40px; padding:0 10px; border:0; border-bottom:2px solid var(--encre); border-radius:0; background:rgb(255 255 255 / .35); font-weight:600; }
.l2-champ input.is-code { font:800 24px var(--titre); letter-spacing:.35em; }
.l2-mdp { position:relative; display:block; }
.l2-mdp input { padding-right:76px; }
.l2-mdp button { position:absolute; right:4px; top:6px; height:28px; padding:0 8px; border:1px solid var(--encre); border-radius:2px; background:none; font-size:12px; font-weight:700; cursor:pointer; }
.l2-erreur { margin:0; padding:7px 10px; background:var(--tampon); color:#fff; font-size:13.5px; }
.l2-note { margin:0; font-size:14px; }
.l2-entrer { height:48px; margin-top:4px; border:0; border-radius:3px; background:var(--encre); color:#E8C46B; font:800 22px var(--titre); letter-spacing:.06em; cursor:pointer; box-shadow:0 4px 0 #0E1216; transition:transform .1s, box-shadow .1s; }
.l2-entrer:active { transform:translateY(3px); box-shadow:0 1px 0 #0E1216; }
.l2-entrer:disabled { opacity:.6; cursor:default; }
.l2-lien { justify-self:center; border:0; background:none; font-size:13.5px; font-weight:700; text-decoration:underline; text-underline-offset:3px; cursor:pointer; }
.l2-ticket { width:min(320px,100%); padding:18px; background:var(--bristol); color:var(--encre); text-align:center; box-shadow:0 24px 30px -20px #000; animation:l2-sort .6s var(--courbe); }
@keyframes l2-sort { from { transform:translateY(-40px); opacity:0; } }
.l2-ticket b { display:block; color:var(--tampon); font:800 40px/1 var(--titre); }
.l2-pied { margin:0; color:var(--acier-3); font-size:12.5px; }
@media (max-width:520px) { .l2-champ { grid-template-columns:1fr; gap:4px; } }
@media (prefers-reduced-motion:reduce) { .l2 * { transition:none !important; animation:none !important; } }
`;
function Direction2() {
  const c = useConnexion();
  const [heure, setHeure] = useState(HEURE);
  useEffect(() => {
    const id = setInterval(() => setHeure(new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }).format(new Date())), 15000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="l2">
      <style>{css2}</style>
      <header className="l2-tete">
        <p>CAMCONSULT, cabinet AYEDI Mohamed</p>
        <h1>Pointez votre arrivée.</h1>
      </header>
      <div className="l2-machine" aria-hidden="true">
        <div className="l2-cadran">
          <b>{heure}</b>
          <span>
            {JOUR}
            <br />
            clôture dans {JOURS_CLOTURE} jours
          </span>
        </div>
        <div className="l2-fente" />
      </div>
      {c.etape === "entre" ? (
        <div className="l2-ticket" role="status">
          <span>Entrée pointée à</span>
          <b>{heure}</b>
          <p>Bonne journée. Ouverture de votre accueil…</p>
          <button type="button" className="l2-lien" onClick={c.recommencer}>
            Rejouer la démo
          </button>
        </div>
      ) : (
        <div className={`l2-carton ${c.occupe && c.etape === "code" ? "is-pointe" : ""}`}>
          <header>
            <h2>{c.etape === "code" ? "Contrôle" : "Carte de pointage"}</h2>
            <small>N° du jour {AUJ.getDate().toString().padStart(2, "0")}</small>
          </header>
          <Champs c={c} prefixe="l2" boutonIdentite="Pointer" boutonCode="Valider l'entrée" />
        </div>
      )}
      <p className="l2-pied">© {AUJ.getFullYear()} Cabinet AYEDI Mohamed. Connexion chiffrée.</p>
    </div>
  );
}

/* ================================================================ 3 · Le registre des entrées */
const css3 = `
.l3 { ${JETONS} min-height:100vh; display:flex; align-items:center; justify-content:center; padding:40px 18px; background:var(--fond); color:var(--encre); font:15px/1.45 var(--texte); }
.l3 :where(button,input) { font:inherit; color:inherit; }
.l3 :focus-visible { outline:3px solid var(--bleu); outline-offset:2px; }
.l3-livre { display:grid; width:min(1040px,100%); grid-template-columns:1fr 1fr; padding:14px; border-radius:6px; background:var(--cuir); box-shadow:0 30px 50px -26px var(--encre), inset 0 0 0 2px #4A1912; }
.l3-page { position:relative; min-height:520px; padding:30px 30px 26px; background:var(--papier); }
.l3-page:first-child { border-right:1px solid #CFC9BA; box-shadow:inset -18px 0 24px -20px rgb(0 0 0 / .35); }
.l3-page:last-child { box-shadow:inset 18px 0 24px -20px rgb(0 0 0 / .35); }
.l3-marque { margin:0; padding-right:110px; color:var(--acier-3); font-size:13px; font-weight:600; }
.l3-page h1 { margin:6px 0 4px; padding-right:110px; font:800 clamp(38px,4.4vw,58px)/.92 var(--titre); }
.l3-page h1 + p { margin:0 0 22px; color:var(--acier-3); }
.l3-lignes { margin:0; padding:0; list-style:none; }
.l3-lignes li { display:grid; grid-template-columns:56px 1fr auto; align-items:end; gap:10px; height:38px; padding-bottom:5px; border-bottom:1px solid #C9D3DD; color:var(--acier-3); font-size:13.5px; }
.l3-lignes li b { color:var(--encre); font:700 17px var(--titre); }
.l3-lignes li i { font-style:normal; filter:blur(3px); }
.l3-lignes li.is-vide::after { content:""; }
.l3-ephemeride { position:absolute; right:26px; top:26px; width:92px; text-align:center; transform:rotate(3deg); box-shadow:0 1px 0 #C9C3B4, 0 10px 18px -12px var(--encre); background:var(--bristol); }
.l3-ephemeride small { display:block; padding:3px; background:var(--tampon); color:#fff; font-size:11.5px; font-weight:600; }
.l3-ephemeride b { display:block; font:800 44px/1 var(--titre); }
.l3-ephemeride span { display:block; padding-bottom:6px; color:var(--acier-3); font-size:12px; }
.l3-page h2 { margin:0 0 4px; font:800 30px/1 var(--titre); }
.l3-page h2 + p { margin:0 0 20px; color:var(--acier-3); }
.l3-form { display:grid; gap:16px; }
.l3-champ { display:grid; gap:2px; }
.l3-champ > span:first-child { color:var(--acier-3); font-size:12.5px; font-weight:600; }
.l3-champ input { width:100%; height:40px; padding:0 2px; border:0; border-bottom:1.5px solid var(--encre); background:none; font:600 19px var(--texte); }
.l3-champ input:focus { outline:none; border-bottom:3px solid var(--bleu); }
.l3-champ input.is-code { font:800 30px var(--titre); letter-spacing:.4em; }
.l3-mdp { position:relative; display:block; }
.l3-mdp input { padding-right:80px; }
.l3-mdp button { position:absolute; right:0; bottom:6px; padding:3px 8px; border:1px solid var(--acier-2); border-radius:2px; background:none; font-size:12.5px; cursor:pointer; }
.l3-erreur { margin:0; color:var(--tampon); font-size:13.5px; font-weight:600; }
.l3-note { margin:0; color:var(--acier-3); }
.l3-entrer { justify-self:start; height:44px; margin-top:6px; padding:0 22px; border:2px solid var(--encre); border-radius:2px; background:var(--encre); color:#fff; font:800 20px var(--titre); letter-spacing:.03em; cursor:pointer; }
.l3-entrer:disabled { opacity:.6; cursor:default; }
.l3-lien { justify-self:start; padding:0; border:0; background:none; color:var(--bleu); font-size:13.5px; font-weight:600; text-decoration:underline; text-underline-offset:3px; cursor:pointer; }
.l3-signe { position:absolute; right:34px; bottom:40px; display:grid; width:130px; height:130px; place-items:center; border:4px double var(--tampon); border-radius:50%; color:var(--tampon); font:800 22px/1.05 var(--titre); text-align:center; transform:rotate(-14deg); animation:l3-tampon .45s var(--courbe); }
@keyframes l3-tampon { from { opacity:0; transform:scale(1.7) rotate(-14deg); } }
@media (max-width:820px) { .l3-page h1, .l3-marque { padding-right:100px; } .l3-livre { grid-template-columns:1fr; } .l3-page:first-child { min-height:0; border-right:0; border-bottom:1px solid #CFC9BA; } .l3-page { min-height:0; padding:22px 18px; } .l3-lignes li:nth-child(n+4) { display:none; } }
@media (prefers-reduced-motion:reduce) { .l3 * { animation:none !important; } }
`;
const ENTREES = [
  ["08:12", "Collaborateur", "K. M."],
  ["08:37", "Collaborateur", "S. B."],
  ["09:05", "Administrateur", "M. A."],
  ["09:20", "Collaborateur", "A. T."],
];
function Direction3() {
  const c = useConnexion();
  return (
    <div className="l3">
      <style>{css3}</style>
      <div className="l3-livre">
        <section className="l3-page" aria-label="Registre">
          <p className="l3-marque">CAMCONSULT, cabinet AYEDI Mohamed</p>
          <h1>Registre des entrées</h1>
          <p>{JOUR.charAt(0).toUpperCase() + JOUR.slice(1)}. Signez pour ouvrir votre journée.</p>
          <div className="l3-ephemeride" aria-hidden="true">
            <small>Clôture {AUJ.getFullYear()}</small>
            <b>{JOURS_CLOTURE}</b>
            <span>jours</span>
          </div>
          <ol className="l3-lignes" aria-hidden="true">
            {ENTREES.map(([h, role, ini]) => (
              <li key={h}>
                <b>{h}</b>
                <span>{role}</span>
                <i>{ini}</i>
              </li>
            ))}
            <li>
              <b>{c.etape === "entre" ? HEURE : ""}</b>
              <span>{c.etape === "entre" ? c.identifiant : ""}</span>
              <i />
            </li>
            <li className="is-vide" />
            <li className="is-vide" />
          </ol>
        </section>
        <main className="l3-page">
          {c.etape === "entre" ? (
            <div role="status">
              <h2>Signé à {HEURE}.</h2>
              <p>Ouverture de votre accueil…</p>
              <button type="button" className="l3-lien" onClick={c.recommencer}>
                Rejouer la démo
              </button>
              <span className="l3-signe" aria-hidden="true">
                REÇU
                <br />
                {HEURE}
              </span>
            </div>
          ) : (
            <>
              <h2>{c.etape === "code" ? "Contreseing" : "Votre ligne"}</h2>
              <p>{c.etape === "code" ? "Une seconde signature, le code reçu, confirme que c'est bien vous." : "Votre identifiant et votre mot de passe signent la ligne suivante du registre."}</p>
              <Champs c={c} prefixe="l3" boutonIdentite="Signer le registre" boutonCode="Contresigner" />
            </>
          )}
        </main>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Sélecteur des directions (hors maquette) */
const DIRECTIONS = [
  { id: "1", nom: "1 · Le casier qui s'ouvre", C: Direction1 },
  { id: "2", nom: "2 · La pointeuse", C: Direction2 },
  { id: "3", nom: "3 · Le registre des entrées", C: Direction3 },
];

function App() {
  const [id, setId] = useState(() => new URLSearchParams(location.search).get("d") ?? "1");
  const D = DIRECTIONS.find((d) => d.id === id) ?? DIRECTIONS[0];
  const choisir = (d) => {
    setId(d);
    history.replaceState(null, "", `?d=${d}`);
    window.scrollTo(0, 0);
  };
  return (
    <>
      <D.C key={D.id} />
      <nav aria-label="Directions" style={{ position: "fixed", left: 12, bottom: 12, zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .35)", font: "13px system-ui" }}>
        {DIRECTIONS.map((d) => (
          <button key={d.id} onClick={() => choisir(d.id)} aria-current={d.id === id ? "page" : undefined} style={{ height: 30, padding: "0 12px", border: 0, borderRadius: 6, background: d.id === id ? "#fff" : "transparent", color: d.id === id ? "#111" : "#ddd", cursor: "pointer" }}>
            {d.nom}
          </button>
        ))}
      </nav>
    </>
  );
}

createRoot(document.getElementById("app")).render(<App />);
