// Maquettes (non livrées) : pièces communes de la table à cartes (tapis encre, feuilles blanches, Big Shoulders Display et
// Familjen Grotesk), reprises de x-etats.jsx pour les maquettes Stock, Conversions et Paramètres. Aucune requête.
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, CircleHelp, Inbox, MoreHorizontal, Undo2, X } from "lucide-react";

export function Coin({ retour }) {
  return (
    <div className="q-coin">
      {retour ? (
        <button type="button" className="q-retour" onClick={retour.onClick}><ArrowLeft aria-hidden="true" />{retour.lib}</button>
      ) : (
        <a className="q-retour" href="./index.html"><ArrowLeft aria-hidden="true" />Accueil</a>
      )}
      <span className="q-coin__outils">
        <button type="button" className="q-pastille is-claire"><span className="q-point" aria-hidden="true" />Amilcar Conseil</button>
        <button type="button" className="q-pastille"><CircleHelp aria-hidden="true" />Aide</button>
        <button type="button" className="q-pastille"><Inbox aria-hidden="true" />Courrier <b>3</b></button>
        <span className="q-avatar" title="Mohamed Ayedi">MA</span>
      </span>
    </div>
  );
}

export function Menu({ libelle, items, icone: Icone = MoreHorizontal, texte, sombre, gauche }) {
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!ouvert) return undefined;
    const f = (e) => !ref.current?.contains(e.target) && setOuvert(false);
    const k = (e) => e.key === "Escape" && setOuvert(false);
    document.addEventListener("pointerdown", f);
    document.addEventListener("keydown", k);
    return () => (document.removeEventListener("pointerdown", f), document.removeEventListener("keydown", k));
  }, [ouvert]);
  return (
    <span className="q-menu" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className={texte ? `q-b is-petit ${sombre ? "is-clair" : ""}` : `q-menu__bouton ${sombre ? "is-sombre" : ""}`}
        aria-label={texte ? (libelle.startsWith(texte) ? libelle : `${libelle} : ${texte}`) : libelle}
        aria-expanded={ouvert}
        onClick={() => setOuvert((v) => !v)}
      >
        <Icone aria-hidden="true" />{texte}
      </button>
      {ouvert && (
        <ul className={`q-menu__liste ${gauche ? "is-gauche" : ""}`} role="menu">
          {items.filter(Boolean).map((it) => (
            <li key={it.lib} role="menuitem" tabIndex={0} className={it.rouge ? "is-rouge" : ""}
              onClick={() => (it.onClick?.(), setOuvert(false))} onKeyDown={(e) => e.key === "Enter" && (it.onClick?.(), setOuvert(false))}>
              <it.icone aria-hidden="true" />{it.lib}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

/** Une annonce en bas à droite, avec « Annuler » quand le geste se rattrape. */
export function useAnnonce() {
  const [a, setA] = useState(null);
  const dire = (texte, annuler) => setA({ texte, annuler, k: Date.now() });
  useEffect(() => {
    if (!a) return undefined;
    const t = setTimeout(() => setA(null), a.annuler ? 6000 : 2600);
    return () => clearTimeout(t);
  }, [a]);
  const annonce = a && (
    <div className="q-annonce" role="status" key={a.k}>
      <Check aria-hidden="true" />{a.texte}
      {a.annuler && <button type="button" className="q-lien" onClick={() => (a.annuler(), setA(null))}><Undo2 aria-hidden="true" />Annuler</button>}
    </div>
  );
  return [dire, annonce];
}

function Voile({ libelle, onFermer, children, large, teinte = "var(--kraft)" }) {
  useEffect(() => {
    const f = (e) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [onFermer]);
  return (
    <div className="q-voile" onClick={onFermer}>
      <div className={`q-grande ${large ? "is-large" : ""}`} role="dialog" aria-modal="true" aria-label={libelle} style={{ "--teinte": teinte }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function Carte({ titre, sous, onFermer, children, pied, large, teinte }) {
  return (
    <Voile libelle={titre} onFermer={onFermer} large={large} teinte={teinte}>
      <div className="q-carte">
        <header>
          <div><h2>{titre}</h2>{sous && <p>{sous}</p>}</div>
          <button type="button" className="q-fermer" aria-label="Fermer" onClick={onFermer}><X aria-hidden="true" /></button>
        </header>
        <div className="q-carte__corps">{children}</div>
        {pied && <footer>{pied}</footer>}
      </div>
    </Voile>
  );
}

export const Champ = ({ lib, aide, erreur, children, large }) => (
  <label className={`q-champ ${large ? "is-large" : ""}`}>
    <span>{lib}</span>{children}
    {erreur ? <small className="is-erreur">{erreur}</small> : aide && <small>{aide}</small>}
  </label>
);

export function Confirmer({ titre, texte, action, onOui, onFermer }) {
  return (
    <Carte titre={titre} onFermer={onFermer}
      pied={<><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b is-rouge" onClick={() => (onOui(), onFermer())}>{action}</button></>}>
      <p className="q-texte-carte">{texte}</p>
    </Carte>
  );
}

/** L'en-tête des modules intégrés (« la ligne de compte ») : titre et phrase à gauche, totaux à droite (un total peut filtrer),
 * puis une seule rangée outils / actions qui reste en haut au défilement. Reprend EnteteModule de l'application. */
export function Entete({ surtitre, titre, phrase, totaux = [], outils, actions }) {
  return (
    <>
      <header className="lc">
        <div className="lc__texte">
          {surtitre && <span className="lc__surtitre">{surtitre}</span>}
          <h1>{titre}</h1>
          {phrase && <p>{phrase}</p>}
        </div>
        {totaux.length > 0 && (
          <ul className="lc-compte">
            {totaux.map((t) => (
              <li key={t.lib}>
                {t.onClick ? (
                  <button type="button" className={`lc-total ${t.actif ? "is-actif" : ""} ${t.alerte ? "is-alerte" : ""}`} aria-pressed={!!t.actif} onClick={t.onClick}>
                    <b>{t.n}</b><small>{t.lib}</small>
                  </button>
                ) : (
                  <span className={`lc-total ${t.alerte ? "is-alerte" : ""}`}><b>{t.n}</b><small>{t.lib}</small></span>
                )}
              </li>
            ))}
          </ul>
        )}
      </header>
      <div className="lc-barre">
        <div className="lc-outils">{outils}</div>
        {actions && <div className="lc-actions">{actions}</div>}
      </div>
    </>
  );
}
export const sansAccents = (s) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Le sélecteur de directions en bas de l'écran (démonstration seulement). */
export function Demo({ directions, rendu }) {
  const [dir, setDir] = useState(() => new URLSearchParams(location.search).get("d") ?? directions[0].id);
  useEffect(() => history.replaceState(null, "", `?d=${dir}`), [dir]);
  const [demo, setDemo] = useState(true);
  const b = (actif) => ({ height: 30, padding: "0 11px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer", font: "13px system-ui" });
  return (
    <div className="q-racine">
      <style>{baseCss}</style>
      {rendu(dir)}
      <nav aria-label="Démonstration" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 12, maxWidth: "calc(100vw - 24px)", zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .45)" }}>
        <button onClick={() => setDemo((v) => !v)} aria-expanded={demo} style={b(false)}>{demo ? "×" : "Démo"}</button>
        {demo && directions.map((x) => (
          <button key={x.id} onClick={() => (setDir(x.id), scrollTo(0, 0))} aria-current={dir === x.id ? "page" : undefined} style={b(dir === x.id)}>{x.lib}</button>
        ))}
      </nav>
    </div>
  );
}

export const baseCss = `
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
.q-racine { --tapis:#1E252E; --tapis-2:#262E38; --tapis-3:#2A333E; --profond:#12171D; --trait:#2E3742; --texte:#DCE1E8; --clair:#F2F4F7; --doux:#9AA3AE; --vif:#7C93F7; --vif-texte:#12171D;
  --carte:#FFFFFF; --pale:#F6F7F9; --encre:#1E252E; --gris:#6B7480; --filet:#E8EBEF; --ligne:#D5DAE0; --kraft:#D8B878; --kraft-2:#BF9853;
  --rouge:#C2412B; --rouge-pale:#FBEAE6; --bleu:#3D57D8; --bleu-pale:#E9EDFE; --vert:#2F7A55; --vert-pale:#E5F2EA; --ambre:#8A5A12; --ambre-pale:#F7EDD8;
  --titre:"Big Shoulders Display","Arial Narrow",sans-serif; --corps:"Familjen Grotesk","Segoe UI",sans-serif; --courbe:cubic-bezier(.2,0,0,1); --ombre:0 20px 32px -24px rgb(0 0 0 / .9);
  min-height:100vh; background:radial-gradient(130% 90% at 50% 0%, var(--tapis-2) 0%, var(--tapis) 55%, var(--profond) 100%) fixed; color:var(--texte); font:15px/1.5 var(--corps); }
.q-racine *, .q-racine *::before, .q-racine *::after { box-sizing:border-box; }
.q-racine :where(button, input, select, a, textarea) { font:inherit; color:inherit; }
.q-racine button { cursor:pointer; }
.q-racine button:disabled { cursor:default; opacity:.45; }
.q-racine svg { width:18px; height:18px; flex:none; }
.q-racine :focus-visible { outline:2px solid var(--vif); outline-offset:2px; }
.q-page { max-width:1440px; margin:0 auto; padding:24px clamp(16px, 4vw, 56px) 110px; }
.q-coin { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.q-retour { display:inline-flex; align-items:center; gap:6px; height:36px; padding:0 12px 0 8px; border:0; border-radius:10px; background:none; color:var(--doux); font-weight:600; text-decoration:none; }
.q-retour:hover { background:var(--tapis-2); color:var(--texte); }
.q-coin__outils { display:flex; align-items:center; gap:8px; margin-left:auto; padding:8px; border-radius:14px; background:var(--profond); box-shadow:inset 0 -2px 0 var(--trait); }
.q-pastille { display:inline-flex; align-items:center; gap:7px; height:34px; padding:0 12px; border:1px solid var(--trait); border-radius:9px; background:var(--tapis); color:var(--texte); font-size:13.5px; font-weight:600; }
.q-pastille.is-claire { background:#F4F5F7; border-color:#F4F5F7; color:var(--encre); }
.q-pastille b { padding:0 6px; border-radius:99px; background:var(--vif); color:var(--vif-texte); font-size:12px; }
.q-pastille svg { width:15px; height:15px; }
.q-point { width:9px; height:9px; border-radius:50%; background:var(--encre); }
.q-avatar { display:grid; width:36px; height:36px; place-items:center; border:2px solid var(--kraft); border-radius:6px; color:var(--kraft); font:800 16px var(--titre); transform:rotate(-3deg); }
.u-tete { display:flex; flex-wrap:wrap; align-items:flex-end; gap:14px 28px; margin-top:22px; }
.u-tete > div { min-width:0; flex:1 1 480px; }
.u-code { color:var(--doux); font:800 20px var(--titre); letter-spacing:.08em; }
.u-tete h1 { margin:0; color:var(--clair); font:800 clamp(36px, 4.4vw, 58px)/.95 var(--titre); }
.u-tete p { margin:8px 0 0; max-width:80ch; color:var(--doux); }
.u-tete__actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.q-b { display:inline-flex; align-items:center; justify-content:center; gap:8px; height:40px; padding:0 16px; border:1px solid var(--ligne); border-radius:10px; background:#fff; color:var(--encre); font-weight:600; white-space:nowrap; text-decoration:none; }
.q-b:hover { border-color:var(--encre); }
.q-b.is-plein { border-color:var(--encre); background:var(--encre); color:#fff; }
.q-b.is-plein:hover { background:#2C3542; }
.q-b.is-clair { border-color:var(--clair); background:var(--clair); }
.q-b.is-petit { height:32px; padding:0 12px; border-radius:8px; font-size:13.5px; }
.q-b.is-petit svg { width:15px; height:15px; }
.q-b.is-rouge { border-color:var(--rouge); background:var(--rouge); color:#fff; }
.q-racine .q-b.is-rouge:disabled { border-color:var(--rouge-pale); background:var(--rouge-pale); color:var(--rouge); opacity:.8; }
.q-racine .q-b.is-plein:disabled { border-color:var(--ligne); background:var(--pale); color:var(--gris); opacity:1; }
.q-b.is-fantome { border-color:var(--trait); background:none; color:var(--texte); }
.q-b.is-fantome:hover { border-color:var(--doux); }
.q-lien { display:inline-flex; align-items:center; gap:6px; padding:0; border:0; background:none; color:var(--bleu); font-weight:600; font-size:14px; }
.q-lien svg { width:15px; height:15px; }
.q-lien:hover { text-decoration:underline; text-underline-offset:3px; }
.q-doux { margin:0; color:var(--gris); font-size:14px; }
.is-rouge { color:var(--rouge) !important; }
.q-ton { display:inline-flex; align-items:center; gap:5px; padding:1px 9px; border-radius:6px; font-size:12.5px; font-weight:600; white-space:nowrap; }
.q-ton svg { width:13px; height:13px; }
.q-ton.is-rouge { background:var(--rouge-pale); color:var(--rouge); } .q-ton.is-ambre { background:var(--ambre-pale); color:var(--ambre); }
.q-ton.is-bleu { background:var(--bleu-pale); color:var(--bleu); } .q-ton.is-gris { background:#EEF0F3; color:#4C5561; } .q-ton.is-vert { background:var(--vert-pale); color:var(--vert); }
.q-menu { position:relative; display:inline-flex; }
.q-menu__bouton { display:grid; width:36px; height:36px; place-items:center; border:0; border-radius:9px; background:none; color:var(--gris); }
.q-menu__bouton:hover { background:var(--pale); color:var(--encre); }
.q-menu__bouton.is-sombre { color:var(--doux); }
.q-menu__bouton.is-sombre:hover { background:var(--tapis-2); color:var(--clair); }
.q-menu__liste { position:absolute; top:calc(100% + 6px); right:0; z-index:90; min-width:220px; max-height:min(60vh, 420px); overflow:auto; margin:0; padding:6px; border:1px solid var(--filet); border-radius:12px; background:#fff; color:var(--encre); list-style:none; box-shadow:0 22px 40px -18px rgb(0 0 0 / .6); }
.q-menu__liste.is-gauche { right:auto; left:0; }
.q-menu__liste li { display:flex; align-items:center; gap:10px; min-height:36px; padding:6px 10px; border-radius:8px; font-size:14px; cursor:pointer; }
.q-menu__liste li:hover, .q-menu__liste li:focus { background:var(--pale); outline:none; }
.q-menu__liste li svg { width:16px; height:16px; color:var(--gris); }
.q-menu__liste li.is-rouge, .q-menu__liste li.is-rouge svg { color:var(--rouge); }
.q-annonce { position:fixed; right:18px; bottom:64px; z-index:95; display:flex; align-items:center; gap:10px; padding:12px 18px; border-radius:12px; background:#fff; color:var(--encre); font-weight:600; box-shadow:0 16px 36px rgb(0 0 0 / .4); }
.q-annonce svg { color:var(--vert); }
.q-annonce .q-lien { margin-left:6px; }
.q-voile { position:fixed; inset:0; z-index:80; display:grid; place-items:center; padding:20px; background:rgb(10 13 17 / .62); animation:q-fondu .2s ease both; }
@keyframes q-fondu { from { opacity:0; } }
.q-grande { position:relative; display:flex; width:min(760px, 100%); max-height:calc(100vh - 40px); flex-direction:column; overflow:auto; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:0 40px 80px -30px rgb(0 0 0); outline:none; animation:q-souleve .34s var(--courbe) both; }
.q-grande.is-large { width:min(980px, 100%); }
@keyframes q-souleve { from { opacity:0; transform:scale(.86) rotate(-2deg); } }
.q-grande::before { content:""; position:absolute; inset:0 auto 0 0; width:10px; background:var(--teinte); }
.q-fermer { display:grid; width:36px; height:36px; flex:none; place-items:center; border:0; border-radius:9px; background:var(--pale); color:var(--encre); }
.q-carte { display:flex; min-height:0; flex-direction:column; }
.q-carte > header { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:22px 24px 6px 34px; }
.q-carte h2 { margin:0; font:800 30px/1.05 var(--titre); }
.q-carte > header p { margin:6px 0 0; max-width:62ch; color:var(--gris); font-size:14px; }
.q-carte__corps { display:grid; gap:14px; padding:14px 24px 18px 34px; }
.q-carte > footer { position:sticky; bottom:0; display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px; padding:14px 24px 18px 34px; border-top:1px solid var(--filet); background:var(--carte); }
.q-grille { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:14px 16px; }
.q-champ { display:grid; gap:5px; min-width:0; }
.q-champ.is-large, .q-grille .is-large { grid-column:1 / -1; }
.q-champ > span { font-size:13.5px; font-weight:700; }
.q-champ input, .q-champ textarea { min-height:40px; padding:0 12px; border:1px solid var(--ligne); border-radius:9px; background:#fff; color:var(--encre); font:inherit; }
.q-champ textarea { padding:8px 12px; resize:vertical; }
.q-champ input:focus, .q-champ textarea:focus { border-color:var(--encre); outline:2px solid var(--bleu-pale); }
.q-champ small { color:var(--gris); font-size:12.5px; } .q-champ small.is-erreur { color:var(--rouge); font-weight:600; }
.q-texte-carte { margin:0; max-width:60ch; }
.q-choix { display:flex; flex-wrap:wrap; gap:4px; padding:4px; border-radius:10px; background:var(--pale); }
.q-choix > button { height:32px; padding:0 14px; border:0; border-radius:7px; background:none; color:var(--gris); font-weight:600; font-size:14px; }
.q-choix > button[aria-pressed="true"] { background:var(--encre); color:#fff; }
.q-choix.is-sombre { background:var(--profond); }
.q-choix.is-sombre > button { color:var(--doux); }
.q-choix.is-sombre > button[aria-pressed="true"] { background:var(--clair); color:var(--encre); }
.q-cherche { display:flex; align-items:center; gap:8px; height:40px; min-width:0; flex:0 1 320px; padding:0 12px; border:1px solid var(--trait); border-radius:10px; background:var(--profond); color:var(--doux); }
.q-cherche input { min-width:0; flex:1; border:0; background:none; color:var(--clair); font:inherit; outline:none; }
.q-cherche:focus-within { border-color:var(--doux); }
.q-defile { min-width:0; overflow-x:auto; }
.q-table { width:100%; border-collapse:collapse; font-size:14px; font-variant-numeric:tabular-nums; }
.q-table th, .q-table td { padding:8px 10px; border-bottom:1px solid var(--filet); text-align:left; white-space:nowrap; }
.q-table .is-n { text-align:right; }
.q-table thead th { position:sticky; top:0; background:var(--carte); color:var(--gris); font-size:12.5px; font-weight:700; }
.q-table tfoot th, .q-table tfoot td { border-top:2px solid var(--encre); border-bottom:0; font-weight:700; }
.q-vide { margin:0; padding:22px; border:2px dashed var(--ligne); border-radius:12px; color:var(--gris); }
.q-depot { display:grid; justify-items:center; gap:12px; padding:34px 20px; border:2px dashed var(--ligne); border-radius:14px; text-align:center; color:var(--gris); }
.q-depot > svg { width:40px; height:40px; }
.q-depot p { margin:0; max-width:46ch; } .q-depot b { color:var(--encre); }
.lc { display:grid; grid-template-columns:minmax(0, 1fr) auto; align-items:end; gap:18px 32px; margin-top:16px; }
.lc__texte { min-width:0; }
.lc__surtitre { display:block; margin-bottom:4px; color:var(--doux); font:700 14px/1.2 var(--corps); }
.lc h1 { margin:0; color:var(--clair); font:800 clamp(40px, 4.4vw, 60px)/.92 var(--titre); }
.lc__texte > p { margin:8px 0 0; max-width:72ch; color:var(--doux); }
.lc-compte { display:flex; margin:0; padding:0; list-style:none; }
.lc-compte > li + li { border-left:1px solid var(--trait); }
.lc-total { display:grid; justify-items:end; gap:2px; padding:4px 18px 6px; border:0; border-radius:8px; background:none; color:var(--texte); text-align:right; }
.lc-compte > li:last-child .lc-total { padding-right:4px; }
.lc-total b { font:800 40px/1 var(--titre); font-variant-numeric:tabular-nums; }
.lc-total small { color:var(--doux); font-size:13px; white-space:nowrap; }
.lc-total.is-alerte b { color:#F08A7E; }
button.lc-total:hover b { color:var(--vif); }
button.lc-total.is-actif { box-shadow:inset 0 -3px 0 var(--vif); }
button.lc-total.is-actif small { color:var(--texte); }
.lc-barre { position:sticky; top:8px; z-index:30; display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin-top:18px; padding:12px; border-radius:14px; background:var(--profond); box-shadow:inset 0 0 0 1px var(--trait); }
.lc-outils { display:flex; min-width:0; flex:1 1 auto; flex-wrap:wrap; align-items:center; gap:10px; }
.lc-actions { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px; margin-left:auto; }
.lc-b { display:inline-flex; height:36px; align-items:center; justify-content:center; gap:7px; padding:0 14px; border:1px solid var(--trait); border-radius:9px; background:var(--tapis); color:var(--texte); font-weight:600; font-size:13.5px; white-space:nowrap; }
.lc-b:hover { border-color:var(--doux); }
.lc-b svg { width:16px; height:16px; }
.lc-b.is-plein { border-color:var(--vif); background:var(--vif); color:var(--vif-texte); }
@media (max-width: 767px) {
  .lc { grid-template-columns:minmax(0, 1fr); gap:14px; }
  .lc-compte { flex-wrap:wrap; row-gap:8px; }
  .lc-compte > li { flex:1 1 auto; }
  .lc-total { justify-items:start; width:100%; padding:4px 10px 6px; text-align:left; }
  .lc-compte > li:first-child .lc-total { padding-left:0; }
  .lc-total b { font-size:clamp(22px, 7vw, 30px); white-space:nowrap; } .lc-total small { white-space:normal; }
  .lc-barre { position:static; }
  .lc-outils > * { flex:1 1 150px; }
  .lc-actions { width:100%; margin-left:0; }
  .lc-actions > * { flex:1; }
}
@media (prefers-reduced-motion: reduce) { .q-voile, .q-grande { animation:none; } }
@media (max-width: 767px) {
  .q-coin__outils { flex-wrap:wrap; justify-content:flex-end; min-width:0; }
  .q-coin__outils .q-pastille:not(.is-claire) { width:34px; padding:0; justify-content:center; font-size:0; gap:0; }
  .q-coin__outils .q-pastille b { display:none; }
  .q-grille { grid-template-columns:minmax(0, 1fr); }
  .q-carte > header, .q-carte__corps, .q-carte > footer { padding-left:22px; padding-right:16px; }
  .q-cherche { flex-basis:100%; }
}
`;
