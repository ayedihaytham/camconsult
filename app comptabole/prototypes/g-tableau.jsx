// Maquettes (non livrées) : trois directions pour le Tableau de bord du cabinet ET la barre des modules, sans rien de l'ancien design :
// ni ses composants (cartouche, sélecteur de société, cloche, menu du compte, tableau partagé), ni ses jetons, ni ses polices.
// Données de démonstration ; aucune requête.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

/* ---------------------------------------------------------------- Données de démonstration */
const AUJ = new Date(2026, 11, 7);
const JOURS_CLOTURE = 24;
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const decaler = (j) => new Date(AUJ.getFullYear(), AUJ.getMonth(), AUJ.getDate() + j);
const dateCourte = (d) => `${d.getDate()} ${MOIS[d.getMonth()]}`;

// e : retard (j jours de retard), valider / corriger (t jours d'attente), client (échéance dans j jours)
const CLIENTS = [
  { id: "dje", nom: "Djerba Évasion", c: [{ p: "Juillet 2026", e: "retard", j: 34 }, { p: "Août 2026", e: "retard", j: 12 }] },
  { id: "car", nom: "Carthage Digital", c: [{ p: "Mars 2026", e: "retard", j: 30 }, { p: "Avril 2026", e: "retard", j: 28 }, { p: "Novembre 2026", e: "client", j: 6 }] },
  { id: "ben", nom: "Cabinet Dr Ben Salem", c: [{ p: "Juin 2026", e: "retard", j: 27 }] },
  { id: "yas", nom: "Yasmine Architecture", c: [{ p: "Juin 2026", e: "retard", j: 26 }] },
  { id: "sah", nom: "Sahara Export", c: [{ p: "Juillet 2026", e: "retard", j: 25 }, { p: "Novembre 2026", e: "valider", t: 3 }] },
  { id: "atl", nom: "Atlas Conseil SARL", c: [{ p: "Septembre 2026", e: "retard", j: 19 }, { p: "Novembre 2026", e: "client", j: 2 }] },
  { id: "nou", nom: "Nour Distribution", c: [{ p: "Août 2026", e: "retard", j: 15 }] },
  { id: "kai", nom: "Kairouan Céramique", c: [{ p: "Octobre 2026", e: "retard", j: 8 }, { p: "Novembre 2026", e: "corriger", t: 2 }] },
  { id: "biz", nom: "Bizerte Marine", c: [{ p: "Septembre 2026", e: "retard", j: 5 }] },
  { id: "med", nom: "Medina Textile", c: [{ p: "Novembre 2026", e: "valider", t: 5 }, { p: "Décembre 2026", e: "client", j: 9 }] },
  { id: "oli", nom: "Olive & Co", c: [{ p: "Octobre 2026", e: "corriger", t: 9 }] },
  { id: "waf", nom: "Association El Wafa", c: [{ p: "Novembre 2026", e: "client", j: 4 }] },
  { id: "sfx", nom: "Sfax Logistique", c: [{ p: "Novembre 2026", e: "client", j: 11 }] },
  { id: "blu", nom: "Blue Lagoon Services", c: [] },
  { id: "zit", nom: "Zitouna Immobilier", c: [] },
  { id: "tab", nom: "Tabarka Bois", c: [] },
  { id: "tes", nom: "Test SARL", c: [] },
  { id: "ver", nom: "Verif SARL", c: [] },
];
const TACHES = [
  { id: "t1", client: "Atlas Conseil SARL", titre: "Contrôler la déclaration TVA", statut: "À faire", maj: 25 },
  { id: "t2", client: "Medina Textile", titre: "Préparer le rapprochement bancaire", statut: "En cours", maj: 25 },
  { id: "t3", client: "Olive & Co", titre: "Réviser les comptes fournisseurs", statut: "À faire", maj: 26 },
  { id: "t4", client: "Association El Wafa", titre: "Mettre à jour le dossier permanent", statut: "À faire", maj: 27 },
  { id: "t5", client: "Carthage Digital", titre: "Préparer la clôture 2026", statut: "En cours", maj: 29 },
];
const VALIDEES_SEMAINE = 6;
const MODULES = ["Tableau de bord", "Mes tâches", "Messagerie", "Dossiers clients", "Collectes de pièces", "Suivi bancaire", "Stock", "États financiers", "Honoraires", "Facturation", "Journal", "Paramètres"];

const ETAT = { retard: "En retard", action: "À traiter", suivi: "Chez le client", calme: "À jour" };
function etatClient(cl) {
  if (cl.c.some((x) => x.e === "retard")) return "retard";
  if (cl.c.some((x) => x.e === "valider" || x.e === "corriger")) return "action";
  if (cl.c.some((x) => x.e === "client")) return "suivi";
  return "calme";
}
const COLLECTES = CLIENTS.flatMap((cl) => cl.c.map((x, i) => ({ ...x, id: `${cl.id}-${i}`, client: cl.nom, clientId: cl.id })));
const RETARDS = COLLECTES.filter((x) => x.e === "retard").sort((a, b) => b.j - a.j);
const A_TRAITER = COLLECTES.filter((x) => x.e === "valider" || x.e === "corriger").sort((a, b) => b.t - a.t);
const A_VENIR = COLLECTES.filter((x) => x.e === "client").sort((a, b) => a.j - b.j);
const PAR_ETAT = Object.fromEntries(Object.keys(ETAT).map((k) => [k, CLIENTS.filter((c) => etatClient(c) === k)]));
const A_AGIR = PAR_ETAT.retard.length + PAR_ETAT.action.length;
const PHRASE = `${A_AGIR} dossiers attendent le cabinet.`;
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const raison = (x) =>
  x.e === "retard" ? `en retard de ${pluriel(x.j, "jour")}` : x.e === "valider" ? `transmise il y a ${pluriel(x.t, "jour")}` : x.e === "corriger" ? `renvoyée il y a ${pluriel(x.t, "jour")}` : `échéance dans ${pluriel(x.j, "jour")}`;

/** Pioche commune aux trois barres : modules puis clients, sans accents. */
function usePioche() {
  const [saisie, setSaisie] = useState("");
  const tirage = useMemo(() => {
    const q = norm(saisie.trim());
    if (!q) return [];
    const mods = MODULES.filter((m) => norm(m).includes(q)).slice(0, 4).map((m) => ({ type: "Module", libelle: m }));
    const cls = CLIENTS.filter((c) => norm(c.nom).includes(q)).slice(0, 3).map((c) => ({ type: "Dossier client", libelle: c.nom }));
    return [...mods, ...cls];
  }, [saisie]);
  const champ = useRef(null);
  useEffect(() => {
    const k = (e) => {
      const t = e.target;
      if (e.key === "/" && !(t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement)) {
        e.preventDefault();
        champ.current?.focus();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  return { saisie, setSaisie, tirage, champ };
}

function Tirage({ tirage, saisie, className }) {
  if (!saisie.trim()) return null;
  return (
    <ul className={className} role="listbox" aria-label="Cartes piochées">
      {tirage.length === 0 ? (
        <li role="option" aria-selected="false" aria-disabled="true">Rien ne correspond à « {saisie} ».</li>
      ) : (
        tirage.map((t, i) => (
          <li key={t.libelle} role="option" aria-selected={i === 0}>
            <b>{t.libelle}</b>
            <span>{t.type}</span>
          </li>
        ))
      )}
    </ul>
  );
}

/* ================================================================ Direction 1 · Le casier de tri */
const css1 = `
.c1 { --acier:#C7CED5; --acier-2:#9AA5B0; --acier-3:#66727F; --encre:#212932; --encre-2:#2E3843; --papier:#F2F0EA; --kraft:#D8B878; --kraft-2:#BF9853;
  --tampon:#B3361F; --bleu:#2D5A86; --fond:#DDE2E6;
  min-height:100vh; background:var(--fond); color:var(--encre); font:15px/1.45 "Familjen Grotesk", sans-serif; }
.c1 :where(button, input, a) { font:inherit; color:inherit; }
.c1 :where(button) { cursor:pointer; }
.c1 :focus-visible { outline:3px solid var(--kraft); outline-offset:2px; }

/* ---------- Barre ---------- */
.c1-barre { position:sticky; top:0; z-index:20; display:flex; align-items:center; gap:12px; height:58px; padding:0 18px; background:var(--encre); color:#E8ECEF; box-shadow:0 3px 0 var(--acier-3); }
.c1-poignee { display:grid; width:42px; height:30px; flex:none; place-items:center; border:0; border-radius:4px; background:linear-gradient(#56626F,#3A4551); box-shadow:inset 0 1px 0 #7D8995, 0 2px 0 #11161B; }
.c1-poignee span { width:20px; height:5px; border-radius:3px; background:#C7CED5; box-shadow:inset 0 1px 1px #2A323B; }
.c1-porte { display:flex; align-items:stretch; flex:none; border:2px solid #8E99A4; border-radius:3px; background:linear-gradient(#A8B2BC,#7F8A96); }
.c1-accueil { display:flex; align-items:center; padding:0 10px; color:#1B2229; font-size:13px; font-weight:600; text-decoration:none; }
.c1-accueil:hover { background:rgb(255 255 255 / .25); text-decoration:underline; text-underline-offset:3px; }
.c1-porte b { margin:3px 4px 3px 0; padding:2px 12px; background:var(--papier); color:var(--encre); font:700 20px/1.2 "Big Shoulders Display", sans-serif; letter-spacing:.02em; box-shadow:inset 0 1px 2px rgb(0 0 0 / .25); }
.c1-ruban { position:relative; flex:1; max-width:440px; margin-left:auto; }
.c1-ruban input { width:100%; height:34px; padding:0 14px; border:0; border-radius:2px; background:#0E1216; color:#fff; font:600 15px "Big Shoulders Display", sans-serif; letter-spacing:.08em; text-transform:uppercase; box-shadow:inset 0 -2px 0 #000, 0 1px 0 #4A5563; }
.c1-ruban input::placeholder { color:#8D98A3; }
.c1-tirage { position:absolute; top:42px; left:0; right:0; margin:0; padding:6px; list-style:none; background:var(--encre-2); box-shadow:0 14px 30px rgb(0 0 0 / .4); }
.c1-tirage li { display:flex; justify-content:space-between; gap:12px; margin:4px 0; padding:6px 10px; background:#0E1216; color:#fff; font:600 15px "Big Shoulders Display"; letter-spacing:.06em; text-transform:uppercase; }
.c1-tirage li[aria-selected="true"] { box-shadow:inset 3px 0 0 var(--kraft); }
.c1-tirage span { color:#8D98A3; font-size:13px; }
.c1-outils { position:relative; display:flex; align-items:center; gap:10px; }
.c1-etiquette { display:flex; align-items:center; gap:8px; max-width:220px; height:32px; padding:0 12px 0 8px; border:0; border-radius:3px 14px 14px 3px; background:var(--papier); color:var(--encre); font-size:13px; font-weight:600; }
.c1-etiquette > span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.c1-etiquette i { width:9px; height:9px; flex:none; border-radius:50%; background:var(--encre); box-shadow:inset 0 0 0 2px #8E99A4; }
.c1-courrier { display:flex; align-items:center; gap:7px; height:32px; padding:0 10px; border:1px solid #56626F; border-radius:3px; background:none; color:#E8ECEF; font-size:13.5px; }
.c1-courrier b { display:grid; min-width:20px; height:20px; place-items:center; border-radius:2px; background:var(--tampon); color:#fff; font-size:12px; }
.c1-courrier[aria-expanded="true"], .c1-tampon-compte[aria-expanded="true"] { background:#3A4551; }
.c1-tampon-compte { display:grid; width:34px; height:34px; place-items:center; border:2px solid var(--kraft); border-radius:2px; background:none; color:var(--kraft); font:800 15px "Big Shoulders Display"; transform:rotate(-4deg); }

/* Volets de la barre : une fiche de papier qui descend sous la barre. */
.c1-volet { position:absolute; top:46px; right:0; z-index:25; width:340px; padding:14px; background:var(--papier); color:var(--encre); box-shadow:0 0 0 1px #C9C3B4, 0 22px 40px -18px #11161B; animation:c1-tombe .2s cubic-bezier(.2,0,0,1); }
@keyframes c1-tombe { from { opacity:0; transform:translateY(-8px); } }
.c1-volet h2 { display:flex; align-items:baseline; justify-content:space-between; margin:0 0 8px; font:700 22px "Big Shoulders Display"; }
.c1-volet h2 button { border:0; background:none; color:var(--acier-3); font:600 12.5px "Familjen Grotesk"; text-decoration:underline; text-underline-offset:3px; }
.c1-volet ul { margin:0; padding:0; list-style:none; }
.c1-lettre { display:grid; grid-template-columns:22px minmax(0,1fr); gap:10px; padding:10px 0; border-top:1px solid #DED9CC; }
.c1-lettre .c1-env { margin-top:3px; }
.c1-lettre b { display:block; font-size:14px; }
.c1-lettre span, .c1-lettre small { color:var(--acier-3); font-size:13px; }
.c1-lettre.is-lue b { font-weight:500; }
.c1-lettre.is-lue .c1-env { opacity:.45; }
.c1-societes { max-height:320px; overflow:auto; }
.c1-societes button { display:flex; width:100%; align-items:center; gap:10px; padding:8px 6px; border:0; background:none; text-align:left; font-size:14px; }
.c1-societes button:hover { background:#E7E3D8; }
.c1-societes button[aria-pressed="true"] { font-weight:700; }
.c1-societes button[aria-pressed="true"]::after { content:"active"; margin-left:auto; color:var(--tampon); font-size:12px; font-weight:600; }
.c1-identite { display:flex; align-items:center; gap:12px; padding-bottom:12px; border-bottom:1px solid #DED9CC; }
.c1-identite .c1-tampon-compte { transform:rotate(-4deg); color:var(--tampon); border-color:var(--tampon); }
.c1-identite b { display:block; }
.c1-identite span { color:var(--acier-3); font-size:13px; }
.c1-menu a, .c1-menu button { display:block; width:100%; padding:9px 6px; border:0; background:none; text-align:left; text-decoration:none; font-size:14px; }
.c1-menu a:hover, .c1-menu button:hover { background:#E7E3D8; }
.c1-menu .is-sortie { margin-top:6px; border-top:1px solid #DED9CC; color:var(--tampon); }

/* ---------- Page ---------- */
.c1-page { display:grid; gap:24px 28px; max-width:1400px; margin:0 auto; padding:26px 28px 48px;
  grid-template-columns:minmax(0,1fr); grid-template-areas:"tete" "parapheur" "casier" "fiches"; }
@media (min-width:1100px) {
  .c1-page { grid-template-columns:minmax(0,1fr) 360px; grid-template-areas:"tete tete" "casier parapheur" "casier fiches"; grid-template-rows:auto auto 1fr; }
}
.c1-tete { grid-area:tete; display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:24px; }
.c1-tete p { margin:0; color:var(--acier-3); }
.c1-tete h1 { margin:6px 0 4px; font:800 clamp(38px,5vw,64px)/.95 "Big Shoulders Display", sans-serif; }
.c1-ephemeride { position:relative; width:150px; text-align:center; }
.c1-ephemeride::before, .c1-ephemeride::after { content:""; position:absolute; inset:6px -4px -6px 4px; z-index:-1; background:#E9E6DD; box-shadow:0 1px 0 #C9C3B4; }
.c1-ephemeride::after { inset:3px -2px -3px 2px; background:#EFECE4; }
.c1-ephemeride div { background:var(--papier); box-shadow:0 1px 0 #C9C3B4, 0 10px 20px -14px #212932; }
.c1-ephemeride small { display:block; padding:4px; background:var(--tampon); color:#fff; font-size:12.5px; font-weight:600; }
.c1-ephemeride b { display:block; font:800 72px/1 "Big Shoulders Display"; }
.c1-ephemeride span { display:block; padding-bottom:8px; color:var(--acier-3); font-size:13px; }

/* Le casier : le meuble porte son titre et ses filtres sur son rail ; les dossiers à jour sont rangés dans le tiroir du bas. */
.c1-casier-zone { grid-area:casier; display:flex; min-width:0; flex-direction:column; }
/* Le meuble occupe toute la hauteur de la colonne de droite : ses cases s'allongent, le tiroir reste en bas. */
.c1-meuble { display:flex; flex:1; flex-direction:column; border-radius:4px; background:linear-gradient(#B9C2CA,#A3ADB7); box-shadow:inset 0 2px 0 #D5DBE0, 0 3px 0 #7D8995, 0 20px 30px -22px #212932; }
.c1-rail { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:12px 14px 10px; }
.c1-rail h2 { margin:0; font:800 26px/1 "Big Shoulders Display"; }
.c1-rail h2 small { margin-left:8px; color:#3E4A56; font:500 13.5px "Familjen Grotesk"; }
.c1-filtres { display:flex; flex-wrap:wrap; gap:6px; }
.c1-filtre { display:flex; align-items:center; gap:7px; height:30px; padding:0 10px; border:1px solid #7F8A96; border-radius:2px; background:var(--papier); font-size:13.5px; }
.c1-filtre[aria-pressed="true"] { border-color:var(--encre); background:var(--encre); color:#fff; }
.c1-filtre em { font-style:normal; font-weight:700; font-variant-numeric:tabular-nums; }
.c1-env { position:relative; width:20px; height:13px; flex:none; border-radius:1px; background:var(--kraft); box-shadow:inset 0 0 0 1px var(--kraft-2); }
.c1-env::after { content:""; position:absolute; inset:0; background:linear-gradient(160deg,transparent 48%,var(--kraft-2) 50%,transparent 52%),linear-gradient(20deg,transparent 48%,var(--kraft-2) 50%,transparent 52%); }
.c1-env.is-retard { background:#E6B9A9; box-shadow:inset 0 0 0 1px var(--tampon); }
.c1-env.is-action { background:#B9CCE0; box-shadow:inset 0 0 0 1px var(--bleu); }
.c1-env.is-calme { background:none; border:1px dashed var(--acier-3); box-shadow:none; }
.c1-env.is-calme::after { display:none; }
.c1-casier { display:grid; flex:1; grid-template-columns:repeat(auto-fill,minmax(160px,1fr)); grid-auto-rows:minmax(150px,1fr); gap:10px; margin:0; padding:0 14px 14px; list-style:none; }
.c1-casier li { display:flex; }
.c1-libre { border-radius:2px; background:linear-gradient(#2A333D,#353F4A); box-shadow:inset 0 6px 10px rgb(0 0 0 / .4), 0 0 0 3px #8E99A4; opacity:.55; }
.c1-case { position:relative; display:flex; width:100%; height:100%; min-height:150px; flex-direction:column; justify-content:flex-end; padding:0; border:0; border-radius:2px; background:linear-gradient(#27303A,#3B4652 70%); box-shadow:inset 0 6px 10px rgb(0 0 0 / .45), 0 0 0 3px #8E99A4; overflow:hidden; text-align:left; transition:opacity .2s, transform .2s cubic-bezier(.2,0,0,1); }
.c1-case:hover { transform:translateY(-2px); }
.c1-case.is-terne { opacity:.28; }
.c1-plis { position:absolute; inset:14px 12px 40px; }
.c1-pli { position:absolute; left:calc(var(--k) * 5px); right:calc(12px - var(--k) * 4px); bottom:calc(var(--k) * 9px); height:58px; border-radius:2px; background:var(--kraft); box-shadow:inset 0 0 0 1px var(--kraft-2), 0 -2px 4px rgb(0 0 0 / .25); transform:rotate(calc(var(--k) * -1.4deg)); }
.c1-pli.is-valider, .c1-pli.is-corriger { background:#C9D8E8; box-shadow:inset 0 0 0 1px var(--bleu), 0 -2px 4px rgb(0 0 0 / .25); }
.c1-pli.is-retard { background:#EAD3C3; }
.c1-cachet { position:absolute; right:8px; top:8px; z-index:1; display:grid; width:50px; height:50px; place-items:center; border:2px solid var(--tampon); border-radius:50%; background:rgb(242 240 234 / .5); color:var(--tampon); font:800 19px/1 "Big Shoulders Display"; transform:rotate(-12deg); text-align:center; }
.c1-cachet small { display:block; font:700 9px "Familjen Grotesk"; }
.c1-plaque { position:relative; z-index:2; display:flex; align-items:center; justify-content:space-between; gap:6px; margin:0 6px 6px; padding:4px 8px; background:var(--papier); color:var(--encre); box-shadow:inset 0 0 0 1px #B8B2A3; }
.c1-plaque b { overflow:hidden; font-size:12.5px; font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
.c1-plaque span { flex:none; color:var(--acier-3); font-size:12px; font-variant-numeric:tabular-nums; }
.c1-tiroir-bas { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:0 14px 14px; padding:10px 12px; border-radius:2px; background:linear-gradient(#8E99A4,#7B8691); box-shadow:inset 0 2px 0 #A9B3BC, inset 0 -2px 0 #5E6974; color:#13181D; }
.c1-tiroir-bas.is-terne { opacity:.35; }
.c1-tiroir-bas > span { margin-right:4px; font-size:13px; font-weight:700; }
.c1-tiroir-bas button { height:26px; padding:0 9px; border:0; border-radius:2px; background:var(--papier); font-size:12.5px; font-weight:600; box-shadow:inset 0 0 0 1px #B8B2A3; }

/* Colonne de droite : ce qu'il faut faire (parapheur), puis les tâches. */
.c1-parapheur { grid-area:parapheur; align-self:start; border-radius:3px; background:#5A1F17; padding:10px; box-shadow:0 18px 26px -20px #212932; }
.c1-parapheur h2, .c1-fiches h2 { margin:0 0 8px; font:800 24px "Big Shoulders Display"; }
.c1-parapheur h2 { display:flex; align-items:baseline; justify-content:space-between; padding:4px 6px 2px; color:#F1DCCF; }
.c1-parapheur h2 small, .c1-fiches h2 small { font:500 13px "Familjen Grotesk"; opacity:.8; }
.c1-feuillet { margin:0; padding:2px 0; list-style:none; background:var(--papier); }
.c1-feuillet li { display:flex; align-items:center; gap:12px; padding:10px 12px; border-bottom:1px solid #DED9CC; }
.c1-feuillet li:last-child { border-bottom:0; }
.c1-feuillet div { flex:1; min-width:0; }
.c1-feuillet b { display:block; font-size:14px; }
.c1-feuillet span { color:var(--acier-3); font-size:13px; }
.c1-signer { flex:none; height:30px; padding:0 10px; border:1px solid var(--encre); border-radius:2px; background:none; font-size:13px; font-weight:600; }
.c1-signer.is-corriger { border-color:var(--tampon); color:var(--tampon); }
/* Mes fiches : une boîte à fiches en acier, comme le parapheur est un porte-documents. Les fiches bristol y sont rangées. */
.c1-fiches { grid-area:fiches; align-self:start; padding:10px; border-radius:3px; background:linear-gradient(#3A4551,#2B343E); box-shadow:inset 0 1px 0 #56626F, 0 18px 26px -20px #212932; }
.c1-fiches h2 { display:flex; align-items:baseline; justify-content:space-between; padding:4px 6px 2px; color:#E8ECEF; }
.c1-fiches ol { display:grid; gap:6px; margin:0; padding:0; list-style:none; }
.c1-fiche { position:relative; padding:9px 12px 10px 16px; border-top:3px solid #C9D8E8; background:#FDFCF8; box-shadow:0 1px 0 #11161B; }
.c1-fiche::before { content:""; position:absolute; left:0; top:-3px; bottom:0; width:4px; background:var(--tampon); }
.c1-fiche.is-cours::before { background:var(--bleu); }
.c1-fiche small { display:block; color:var(--acier-3); font-size:12.5px; }
.c1-fiche b { display:block; margin:1px 0 2px; font-weight:600; }
.c1-toutes { display:block; margin-top:6px; padding:9px 12px; background:#F2F0EA; color:var(--encre); font-size:13.5px; font-weight:600; text-align:center; text-decoration:none; }
.c1-toutes:hover { background:#E7E3D8; text-decoration:underline; text-underline-offset:4px; }

/* Le tiroir d'un client */
.c1-voile { position:fixed; inset:0; z-index:30; background:rgb(33 41 50 / .45); }
.c1-tiroir { position:fixed; z-index:31; top:0; right:0; bottom:0; width:min(440px,100vw); padding:22px; background:var(--papier); box-shadow:-20px 0 40px rgb(0 0 0 / .25); animation:c1-tire .28s cubic-bezier(.2,0,0,1); overflow:auto; }
@keyframes c1-tire { from { transform:translateX(60px); opacity:0; } }
.c1-tiroir h2 { margin:0; font:800 34px/1 "Big Shoulders Display"; }
.c1-tiroir p { margin:6px 0 18px; color:var(--acier-3); }
.c1-tiroir ul { margin:0; padding:0; list-style:none; }
.c1-tiroir li { display:flex; align-items:center; gap:12px; padding:12px 0; border-top:1px solid #DED9CC; }
.c1-tiroir li div { flex:1; }
.c1-fermer { float:right; height:30px; padding:0 10px; border:1px solid var(--acier-2); background:none; }
@media (max-width:860px) {
  .c1-barre { gap:8px; padding:0 10px; }
  .c1-porte b { display:none; }
  .c1-etiquette > span, .c1-courrier > span { display:none; }
  .c1-ruban { max-width:none; }
  .c1-volet { position:fixed; top:64px; left:8px; right:8px; width:auto; }
  .c1-page { padding:18px 14px 40px; }
  .c1-casier { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .c1-casier { grid-auto-rows:130px; }
  .c1-case { min-height:130px; }
}
@media (prefers-reduced-motion:reduce) { .c1 * { transition:none !important; animation:none !important; } }
`;

const COURRIER = [
  { id: "n1", titre: "Medina Textile a transmis sa collecte", texte: "Collecte Novembre 2026, à valider.", quand: "il y a 5 jours", e: "action" },
  { id: "n2", titre: "Nouveau message de Sahara Export", texte: "« Les relevés bancaires sont dans la collecte. »", quand: "il y a 3 jours", e: "suivi" },
  { id: "n3", titre: "Djerba Évasion : relance sans réponse", texte: "Collecte Juillet 2026, 34 jours de retard.", quand: "hier", e: "retard" },
];

/** Un volet de la barre : se ferme avec Échap ou un clic ailleurs. */
function useVolet() {
  const [ouvert, setOuvert] = useState(null);
  const zone = useRef(null);
  useEffect(() => {
    if (!ouvert) return;
    const clic = (e) => zone.current && !zone.current.contains(e.target) && setOuvert(null);
    const touche = (e) => e.key === "Escape" && setOuvert(null);
    document.addEventListener("mousedown", clic);
    window.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("mousedown", clic);
      window.removeEventListener("keydown", touche);
    };
  }, [ouvert]);
  return { ouvert, basculer: (v) => setOuvert((o) => (o === v ? null : v)), fermer: () => setOuvert(null), zone };
}

function Direction1() {
  const p = usePioche();
  const v = useVolet();
  const [filtre, setFiltre] = useState(null);
  const [ouvert, setOuvert] = useState(null);
  const [societe, setSociete] = useState(null);
  const [lues, setLues] = useState([]);
  const nonLues = COURRIER.filter((n) => !lues.includes(n.id)).length;
  const rang = { retard: 0, action: 1, suivi: 2, calme: 3 };
  const actifs = useMemo(() => CLIENTS.filter((c) => etatClient(c) !== "calme").sort((a, b) => rang[etatClient(a)] - rang[etatClient(b)] || (b.c[0]?.j ?? 0) - (a.c[0]?.j ?? 0)), []);
  const aJour = PAR_ETAT.calme;
  // Le casier est un meuble : sa dernière rangée est complétée par des cases libres, pour que toutes les rangées soient alignées.
  const grille = useRef(null);
  const [colonnes, setColonnes] = useState(1);
  useEffect(() => {
    const ul = grille.current;
    if (!ul) return;
    const mesurer = () => setColonnes(getComputedStyle(ul).gridTemplateColumns.split(" ").length);
    mesurer();
    const ro = new ResizeObserver(mesurer);
    ro.observe(ul);
    return () => ro.disconnect();
  }, []);
  const libres = (colonnes - (actifs.length % colonnes)) % colonnes;
  useEffect(() => {
    const k = (e) => e.key === "Escape" && setOuvert(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const client = CLIENTS.find((c) => c.id === ouvert);
  return (
    <div className="c1">
      <style>{css1}</style>
      <header className="c1-barre">
        <button className="c1-poignee" title="Sommaire : tous les modules (Échap)" aria-label="Sommaire">
          <span />
        </button>
        <nav className="c1-porte" aria-label="Fil d'Ariane">
          <a className="c1-accueil" href="./b-eventail.html" title="Revenir à l'accueil">
            Accueil
          </a>
          <b aria-current="page">Tableau de bord</b>
        </nav>
        <div className="c1-ruban">
          <label className="sr-only" htmlFor="c1-pioche">Piocher un module ou un client</label>
          <input id="c1-pioche" ref={p.champ} value={p.saisie} onChange={(e) => p.setSaisie(e.target.value)} placeholder="Piocher un module ou un client  /" autoComplete="off" />
          <Tirage tirage={p.tirage} saisie={p.saisie} className="c1-tirage" />
        </div>
        <div className="c1-outils" ref={v.zone}>
          <button className="c1-etiquette" aria-expanded={v.ouvert === "societe"} onClick={() => v.basculer("societe")} title="Société sur laquelle travailler">
            <i aria-hidden="true" />
            <span>{societe ?? "Toutes les sociétés"}</span>
          </button>
          <button className="c1-courrier" aria-expanded={v.ouvert === "courrier"} onClick={() => v.basculer("courrier")} aria-label={`Courrier, ${nonLues} non lu${nonLues > 1 ? "s" : ""}`}>
            <span>Courrier</span>
            {nonLues > 0 && <b>{nonLues}</b>}
          </button>
          <button className="c1-tampon-compte" aria-expanded={v.ouvert === "compte"} onClick={() => v.basculer("compte")} aria-label="Compte de Mohamed Ayedi">
            MA
          </button>

          {v.ouvert === "societe" && (
            <section className="c1-volet" aria-label="Choisir la société">
              <h2>Société active</h2>
              <ul className="c1-societes">
                {[null, ...CLIENTS.map((c) => c.nom)].map((nom) => (
                  <li key={nom ?? "toutes"}>
                    <button aria-pressed={societe === nom} onClick={() => (setSociete(nom), v.fermer())}>
                      {nom ?? "Toutes les sociétés"}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {v.ouvert === "courrier" && (
            <section className="c1-volet" aria-labelledby="c1-cour">
              <h2 id="c1-cour">
                Le courrier
                {nonLues > 0 && <button onClick={() => setLues(COURRIER.map((n) => n.id))}>Tout marquer comme lu</button>}
              </h2>
              <ul>
                {COURRIER.map((n) => (
                  <li key={n.id} className={`c1-lettre ${lues.includes(n.id) ? "is-lue" : ""}`}>
                    <span className={`c1-env is-${n.e}`} aria-hidden="true" />
                    <div>
                      <b>{n.titre}</b>
                      <span>{n.texte}</span>
                      <br />
                      <small>{n.quand}</small>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {v.ouvert === "compte" && (
            <section className="c1-volet" aria-label="Compte">
              <div className="c1-identite">
                <span className="c1-tampon-compte" aria-hidden="true">MA</span>
                <div>
                  <b>Mohamed Ayedi</b>
                  <span>Administrateur du cabinet</span>
                </div>
              </div>
              <div className="c1-menu">
                <a href="./b-eventail.html">Revenir à l'accueil</a>
                <button>Mon profil</button>
                <button>Changer de palette</button>
                <button>Revoir la visite guidée</button>
                <button className="is-sortie">Se déconnecter</button>
              </div>
            </section>
          )}
        </div>
      </header>

      <main className="c1-page">
        <div className="c1-tete">
          <div>
            <p>Lundi 7 décembre. Bon après-midi Mohamed.</p>
            <h1>{PHRASE}</h1>
            <p>
              Sur 18 dossiers. {RETARDS.length} collectes en retard, {A_TRAITER.length} à valider ou relancer.
            </p>
          </div>
          <div className="c1-ephemeride" role="img" aria-label={`Clôture 2026 dans ${JOURS_CLOTURE} jours`}>
            <div>
              <small>Clôture 2026</small>
              <b>{JOURS_CLOTURE}</b>
              <span>jours</span>
            </div>
          </div>
        </div>

        <section className="c1-casier-zone" aria-labelledby="c1-cas">
          <div className="c1-meuble">
            <div className="c1-rail">
              <h2 id="c1-cas">
                Le casier<small>une case par client, le plus urgent en haut à gauche</small>
              </h2>
              <div className="c1-filtres" role="group" aria-label="Montrer les dossiers d'un état">
                {Object.entries(ETAT).map(([k, lib]) => (
                  <button key={k} className="c1-filtre" aria-pressed={filtre === k} onClick={() => setFiltre(filtre === k ? null : k)}>
                    <span className={`c1-env is-${k}`} aria-hidden="true" />
                    {lib}
                    <em>{PAR_ETAT[k].length}</em>
                  </button>
                ))}
              </div>
            </div>
            <ul className="c1-casier" ref={grille}>
              {actifs.map((cl) => {
                const etat = etatClient(cl);
                const pire = cl.c.filter((x) => x.e === "retard").sort((a, b) => b.j - a.j)[0];
                return (
                  <li key={cl.id}>
                    <button className={`c1-case is-${etat} ${filtre && filtre !== etat ? "is-terne" : ""}`} onClick={() => setOuvert(cl.id)} aria-label={`${cl.nom}, ${ETAT[etat].toLowerCase()}, ${pluriel(cl.c.length, "collecte")} ouverte${cl.c.length > 1 ? "s" : ""}`}>
                      <span className="c1-plis" aria-hidden="true">
                        {cl.c.slice(0, 4).map((x, k) => (
                          <span key={k} className={`c1-pli is-${x.e}`} style={{ "--k": k }} />
                        ))}
                      </span>
                      {pire && (
                        <span className="c1-cachet" aria-hidden="true">
                          <span>
                            {pire.j}
                            <small>jours</small>
                          </span>
                        </span>
                      )}
                      <span className="c1-plaque">
                        <b>{cl.nom}</b>
                        <span>{cl.c.length}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
              {Array.from({ length: libres }, (_, i) => (
                <li key={`libre-${i}`} className="c1-libre" aria-hidden="true" />
              ))}
            </ul>
            <div className={`c1-tiroir-bas ${filtre && filtre !== "calme" ? "is-terne" : ""}`}>
              <span>À jour, rangés dans le tiroir :</span>
              {aJour.map((cl) => (
                <button key={cl.id} onClick={() => setOuvert(cl.id)}>
                  {cl.nom}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="c1-parapheur" aria-labelledby="c1-par">
          <h2 id="c1-par">
            Le parapheur<small>{A_TRAITER.length} à traiter</small>
          </h2>
          <ul className="c1-feuillet">
            {A_TRAITER.map((x) => (
              <li key={x.id}>
                <div>
                  <b>{x.client}</b>
                  <span>
                    Collecte {x.p}, {raison(x)}
                  </span>
                </div>
                <button className={`c1-signer is-${x.e}`}>{x.e === "valider" ? "Valider" : "Relancer"}</button>
              </li>
            ))}
          </ul>
        </section>

        <section className="c1-fiches" aria-labelledby="c1-fic">
          <h2 id="c1-fic">
            Mes fiches<small>{TACHES.length} ouvertes</small>
          </h2>
          <ol>
            {TACHES.slice(0, 3).map((t) => (
              <li key={t.id} className={`c1-fiche ${t.statut === "En cours" ? "is-cours" : ""}`}>
                <small>{t.client}</small>
                <b>{t.titre}</b>
                <small>
                  {t.statut}, modifiée il y a {t.maj} jours
                </small>
              </li>
            ))}
          </ol>
          <a className="c1-toutes" href="#taches">
            Voir mes {TACHES.length} tâches
          </a>
        </section>
      </main>

      {client && (
        <>
          <div className="c1-voile" onClick={() => setOuvert(null)} />
          <section className="c1-tiroir" role="dialog" aria-modal="true" aria-labelledby="c1-tir">
            <button className="c1-fermer" onClick={() => setOuvert(null)} autoFocus>
              Fermer
            </button>
            <h2 id="c1-tir">{client.nom}</h2>
            <p>{ETAT[etatClient(client)]}</p>
            {client.c.length === 0 ? (
              <p>Aucune collecte ouverte. Le dossier est à jour.</p>
            ) : (
              <ul>
                {client.c.map((x, i) => (
                  <li key={i}>
                    <span className={`c1-env is-${x.e === "retard" ? "retard" : x.e === "client" ? "suivi" : "action"}`} aria-hidden="true" />
                    <div>
                      <b>Collecte {x.p}</b>
                      <br />
                      <small>{raison(x)}</small>
                    </div>
                    <button className="c1-signer">Ouvrir</button>
                  </li>
                ))}
              </ul>
            )}
            <p style={{ marginTop: 18 }}>
              <a href="#dossier">Ouvrir le dossier complet</a>
            </p>
          </section>
        </>
      )}
    </div>
  );
}

/* ================================================================ Direction 2 · La partie */
const css2 = `
.c2 { --tapis:#0F3D2F; --tapis-2:#0A2D22; --tapis-3:#185443; --ivoire:#FBF8F1; --rouge:#A8231B; --noir:#16181B; --or:#C9A54C; --craie:#D8E3DC; --craie-2:#93ADA2;
  min-height:100vh; background:radial-gradient(120% 80% at 50% 0%,var(--tapis-3),var(--tapis) 55%,var(--tapis-2)); color:var(--craie); font:15px/1.45 "Hanken Grotesk", sans-serif; overflow-x:clip; }
.c2 button, .c2 input { font:inherit; color:inherit; }
.c2-barre { position:sticky; top:0; z-index:20; display:flex; align-items:center; gap:14px; height:62px; padding:0 20px; background:rgb(10 45 34 / .92); backdrop-filter:blur(6px); border-bottom:1px solid rgb(201 165 76 / .35); }
.c2-paquet { position:relative; width:34px; height:44px; border:0; background:none; cursor:pointer; }
.c2-paquet span { position:absolute; inset:0; border-radius:4px; background:repeating-linear-gradient(45deg,var(--rouge) 0 3px,#8E1C15 3px 6px); box-shadow:0 0 0 2px var(--ivoire); transform:translate(calc(var(--k) * 2px),calc(var(--k) * -2px)); }
.c2-paquet:focus-visible { outline:2px solid var(--or); outline-offset:4px; }
.c2-carte-mod { display:flex; align-items:center; gap:10px; height:44px; padding:0 14px 0 8px; border-radius:5px; background:var(--ivoire); color:var(--noir); box-shadow:0 6px 14px -8px #000; transform:rotate(-1.5deg); }
.c2-carte-mod i { display:grid; width:22px; place-items:center; color:var(--rouge); font:700 18px/1 "Bodoni Moda"; font-style:normal; }
.c2-carte-mod b { font:700 19px "Bodoni Moda"; }
.c2-fil { color:var(--craie-2); font-size:13px; }
.c2-pioche { position:relative; flex:1; max-width:420px; margin-left:auto; }
.c2-pioche input { width:100%; height:38px; padding:0 14px 0 40px; border:1px solid rgb(216 227 220 / .25); border-radius:999px; background:rgb(0 0 0 / .22); color:var(--ivoire); }
.c2-pioche input::placeholder { color:var(--craie-2); }
.c2-pioche input:focus-visible { outline:2px solid var(--or); outline-offset:2px; }
.c2-pioche::before { content:""; position:absolute; left:14px; top:12px; width:12px; height:15px; border-radius:2px; border:1.5px solid var(--craie-2); box-shadow:3px -3px 0 -1.5px var(--tapis), 3px -3px 0 0 var(--craie-2); }
.c2-tirage { position:absolute; top:46px; left:0; right:0; display:flex; flex-wrap:wrap; gap:8px; margin:0; padding:10px; list-style:none; border-radius:10px; background:var(--tapis-2); box-shadow:0 18px 40px rgb(0 0 0 / .45); }
.c2-tirage li { display:flex; width:120px; height:84px; flex-direction:column; justify-content:space-between; padding:8px; border-radius:5px; background:var(--ivoire); color:var(--noir); font-size:13px; animation:c2-donne .25s cubic-bezier(.2,0,0,1) both; }
.c2-tirage li:nth-child(2) { animation-delay:.04s; } .c2-tirage li:nth-child(3) { animation-delay:.08s; } .c2-tirage li:nth-child(4) { animation-delay:.12s; }
.c2-tirage li[aria-selected="true"] { box-shadow:0 0 0 2px var(--or); }
.c2-tirage span { color:#6B6F73; font-size:11.5px; }
@keyframes c2-donne { from { opacity:0; transform:translateY(-14px) rotate(-4deg); } }
.c2-plaque { height:34px; padding:0 12px; border:1px solid rgb(201 165 76 / .5); border-radius:3px; background:none; color:var(--or); font-size:13px; cursor:pointer; }
.c2-jeton { position:relative; display:grid; width:38px; height:38px; place-items:center; border:0; border-radius:50%; background:var(--rouge); color:#fff; font-weight:700; cursor:pointer; box-shadow:inset 0 0 0 4px var(--rouge), inset 0 0 0 7px #fff, 0 2px 0 #5E120D; background-image:repeating-conic-gradient(#fff 0 10deg,var(--rouge) 10deg 30deg); }
.c2-jeton b { display:grid; width:24px; height:24px; place-items:center; border-radius:50%; background:var(--rouge); font-size:13px; }
.c2-jeton.is-compte { background-image:repeating-conic-gradient(var(--or) 0 10deg,var(--noir) 10deg 30deg); box-shadow:inset 0 0 0 7px var(--noir), 0 2px 0 #000; }
.c2-jeton.is-compte b { background:var(--noir); color:var(--or); font-size:11px; }

.c2-page { max-width:1380px; margin:0 auto; padding:30px 28px 60px; }
.c2-tete { display:flex; flex-wrap:wrap; align-items:flex-start; justify-content:space-between; gap:20px; }
.c2-tete p { margin:0; color:var(--craie-2); }
.c2-tete h1 { margin:6px 0; color:var(--ivoire); font:500 clamp(34px,4.4vw,56px)/1.05 "Bodoni Moda", serif; }
.c2-score { display:flex; gap:10px; }
.c2-as { position:relative; width:104px; height:146px; padding:8px; border-radius:7px; background:var(--ivoire); color:var(--noir); box-shadow:0 14px 26px -14px #000; transform:rotate(3deg); }
.c2-as .c2-indice { color:var(--rouge); }
.c2-as em { position:absolute; inset:40px 0 0; display:grid; place-items:center; font:700 54px/1 "Bodoni Moda"; font-style:normal; }
.c2-as small { position:absolute; left:0; right:0; bottom:10px; color:#5C6064; font-size:12px; text-align:center; }

.c2-indice { display:flex; flex-direction:column; align-items:center; width:fit-content; font:700 22px/1 "Bodoni Moda", serif; font-variant-numeric:lining-nums tabular-nums; }
.c2-indice svg { width:12px; height:12px; margin-top:3px; }
.c2-indice small { font:600 10px "Hanken Grotesk"; }

.c2-table { display:grid; gap:34px 28px; margin-top:34px; grid-template-columns:minmax(0,1fr); }
@media (min-width:1080px) { .c2-table { grid-template-columns:330px minmax(0,1fr) 200px; } }
.c2-zone h2 { display:flex; align-items:baseline; gap:10px; margin:0 0 14px; color:var(--ivoire); font:500 24px "Bodoni Moda"; }
.c2-zone h2 span { color:var(--craie-2); font:500 14px "Hanken Grotesk"; }
.c2-zone > p { margin:-8px 0 14px; color:var(--craie-2); font-size:13.5px; }
.c2-emplacement { position:relative; min-height:230px; border:1.5px dashed rgb(216 227 220 / .22); border-radius:12px; padding:16px; }
.c2-carte { position:relative; display:flex; width:150px; height:210px; flex-direction:column; padding:9px; border:0; border-radius:8px; background:var(--ivoire); color:var(--noir); text-align:left; box-shadow:0 1px 0 #C9C2B0, 0 16px 26px -16px #000; cursor:pointer; transition:transform .25s cubic-bezier(.2,0,0,1), box-shadow .25s; }
.c2-carte:focus-visible { outline:3px solid var(--or); outline-offset:3px; }
.c2-carte.is-rouge .c2-indice { color:var(--rouge); }
.c2-carte .c2-bas { position:absolute; right:9px; bottom:9px; transform:rotate(180deg); }
.c2-carte b { margin-top:12px; font-size:13.5px; line-height:1.25; }
.c2-carte span.c2-col { margin-top:4px; color:#55595D; font-size:12.5px; }
.c2-dos { position:absolute; width:150px; height:210px; border-radius:8px; background:repeating-linear-gradient(45deg,var(--rouge) 0 4px,#8E1C15 4px 8px); box-shadow:0 0 0 4px var(--ivoire), 0 10px 20px -12px #000; }
.c2-pioche-zone { display:flex; gap:16px; align-items:flex-start; }
.c2-pile { position:relative; width:162px; height:224px; flex:none; }
.c2-pile .c2-carte { position:absolute; top:0; left:0; }
.c2-actions-pile { display:grid; gap:8px; align-content:start; }
.c2-bouton { height:34px; padding:0 14px; border:1px solid rgb(201 165 76 / .55); border-radius:999px; background:none; color:var(--or); font-size:13.5px; font-weight:600; cursor:pointer; }
.c2-bouton:hover { background:rgb(201 165 76 / .12); }
.c2-bouton:focus-visible { outline:2px solid var(--or); outline-offset:2px; }
.c2-etalage { position:relative; height:250px; margin-top:16px; }
.c2-etalage .c2-carte { position:absolute; left:calc(var(--i) * 26px); top:0; transform:rotate(calc((var(--i) - var(--n) / 2) * 2.2deg)); transform-origin:50% 140%; }
.c2-etalage .c2-carte:hover, .c2-etalage .c2-carte:focus-visible { z-index:30; transform:translateY(-18px) rotate(0); }
.c2-rangee { display:flex; flex-wrap:wrap; gap:14px; }
.c2-rangee .c2-carte:hover { transform:translateY(-8px); }
.c2-defausse { position:relative; width:160px; height:220px; }
.c2-defausse .c2-dos { background:var(--ivoire); box-shadow:0 0 0 1px #C9C2B0, 0 10px 20px -12px #000; transform:rotate(calc(var(--k) * 7deg - 10deg)) translate(calc(var(--k) * 3px),0); }
.c2-defausse em { position:absolute; inset:0; display:grid; place-items:center; color:var(--noir); font:700 46px "Bodoni Moda"; font-style:normal; transform:rotate(4deg); }
.c2-main-zone { margin-top:44px; text-align:center; }
.c2-main-zone h2 { justify-content:center; }
.c2-main { position:relative; height:260px; max-width:760px; margin:0 auto; }
.c2-main .c2-carte { position:absolute; left:50%; bottom:0; margin-left:-75px; transform-origin:50% 160%; transform:rotate(calc((var(--i) - (var(--n) - 1) / 2) * 9deg)); }
.c2-main .c2-carte:hover, .c2-main .c2-carte:focus-visible { z-index:10; transform:rotate(calc((var(--i) - (var(--n) - 1) / 2) * 9deg)) translateY(-40px); }
.c2-registre { display:block; width:fit-content; margin:36px auto 0; color:var(--or); font-weight:600; text-underline-offset:4px; }
@media (max-width:760px) {
  .c2-barre { gap:8px; padding:0 10px; }
  .c2-fil, .c2-plaque { display:none; }
  .c2-page { padding:20px 14px 48px; }
  .c2-main .c2-carte { transform:rotate(calc((var(--i) - (var(--n) - 1) / 2) * 6deg)); }
  .c2-etalage .c2-carte { left:calc(var(--i) * 14px); }
}
@media (prefers-reduced-motion:reduce) { .c2 * { transition:none !important; animation:none !important; } }
`;

function Couleur({ rouge }) {
  // Deux enseignes dessinées (pas d'émoji) : carreau pour ce qui presse, trèfle pour ce qui attend.
  return rouge ? (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <path d="M6 0 11 6 6 12 1 6Z" fill="currentColor" />
    </svg>
  ) : (
    <svg viewBox="0 0 12 12" aria-hidden="true">
      <circle cx="6" cy="3.2" r="2.6" fill="currentColor" />
      <circle cx="3" cy="7" r="2.6" fill="currentColor" />
      <circle cx="9" cy="7" r="2.6" fill="currentColor" />
      <path d="M5.2 7h1.6l.8 5H4.4Z" fill="currentColor" />
    </svg>
  );
}

function CarteJeu({ x, style, className = "" }) {
  const rouge = x.e === "retard" || x.e === "corriger";
  const n = x.e === "retard" || x.e === "client" ? x.j : x.t;
  const indice = (
    <span className="c2-indice">
      {n}
      <small>j</small>
      <Couleur rouge={rouge} />
    </span>
  );
  return (
    <button className={`c2-carte ${rouge ? "is-rouge" : ""} ${className}`} style={style} aria-label={`${x.client}, collecte ${x.p}, ${raison(x)}`}>
      {indice}
      <b>{x.client}</b>
      <span className="c2-col">Collecte {x.p}</span>
      <span className="c2-bas" aria-hidden="true">
        {indice}
      </span>
    </button>
  );
}

function Direction2() {
  const p = usePioche();
  const [tete, setTete] = useState(0);
  const [etale, setEtale] = useState(false);
  const pile = RETARDS.slice(tete).concat(RETARDS.slice(0, tete));
  return (
    <div className="c2">
      <style>{css2}</style>
      <header className="c2-barre">
        <button className="c2-paquet" title="Sommaire (Échap)" aria-label="Sommaire">
          {[2, 1, 0].map((k) => (
            <span key={k} style={{ "--k": k }} />
          ))}
        </button>
        <span className="c2-fil">Cabinet</span>
        <div className="c2-carte-mod">
          <i aria-hidden="true">TB</i>
          <b>Tableau de bord</b>
        </div>
        <div className="c2-pioche">
          <label className="sr-only" htmlFor="c2-pioche">Piocher un module ou un client</label>
          <input id="c2-pioche" ref={p.champ} value={p.saisie} onChange={(e) => p.setSaisie(e.target.value)} placeholder="Piocher un module ou un client  /" autoComplete="off" />
          <Tirage tirage={p.tirage} saisie={p.saisie} className="c2-tirage" />
        </div>
        <button className="c2-plaque">Table : toutes les sociétés</button>
        <button className="c2-jeton" aria-label="3 notifications">
          <b>3</b>
        </button>
        <button className="c2-jeton is-compte" aria-label="Compte de Mohamed Ayedi">
          <b>MA</b>
        </button>
      </header>

      <main className="c2-page">
        <div className="c2-tete">
          <div>
            <p>La donne du lundi 7 décembre. Bon après-midi Mohamed.</p>
            <h1>{PHRASE}</h1>
            <p>Sur 18 dossiers clients.</p>
          </div>
          <div className="c2-score">
            <div className="c2-as" role="img" aria-label={`Clôture 2026 dans ${JOURS_CLOTURE} jours`}>
              <span className="c2-indice">
                J
                <Couleur rouge />
              </span>
              <em>{JOURS_CLOTURE}</em>
              <small>jours avant la clôture</small>
            </div>
          </div>
        </div>

        <div className="c2-table">
          <section className="c2-zone" aria-labelledby="c2-z1">
            <h2 id="c2-z1">
              La pioche <span>{RETARDS.length} en retard</span>
            </h2>
            <p>La plus en retard est retournée. Le chiffre est le nombre de jours de retard.</p>
            <div className="c2-pioche-zone">
              <div className="c2-pile">
                {[3, 2, 1].map((k) => (
                  <span key={k} className="c2-dos" style={{ left: k * 4, top: k * 4 }} aria-hidden="true" />
                ))}
                <CarteJeu key={pile[0].id} x={pile[0]} />
              </div>
              <div className="c2-actions-pile">
                <button className="c2-bouton" onClick={() => setTete((t) => (t + 1) % RETARDS.length)}>
                  Carte suivante
                </button>
                <button className="c2-bouton" aria-expanded={etale} onClick={() => setEtale((e) => !e)}>
                  {etale ? "Ramasser" : "Étaler la pioche"}
                </button>
              </div>
            </div>
            {etale && (
              <div className="c2-etalage" style={{ "--n": RETARDS.length }}>
                {RETARDS.map((x, i) => (
                  <CarteJeu key={x.id} x={x} style={{ "--i": i }} />
                ))}
              </div>
            )}
          </section>

          <section className="c2-zone" aria-labelledby="c2-z2">
            <h2 id="c2-z2">
              Le tapis <span>{A_TRAITER.length} à traiter</span>
            </h2>
            <p>Carreau : à corriger. Trèfle : à valider. Le chiffre est le nombre de jours d'attente.</p>
            <div className="c2-rangee">
              {A_TRAITER.map((x) => (
                <CarteJeu key={x.id} x={x} />
              ))}
            </div>
          </section>

          <section className="c2-zone" aria-labelledby="c2-z3">
            <h2 id="c2-z3">La défausse</h2>
            <p>Validées cette semaine.</p>
            <div className="c2-defausse" role="img" aria-label={`${VALIDEES_SEMAINE} collectes validées cette semaine`}>
              {[0, 1, 2].map((k) => (
                <span key={k} className="c2-dos" style={{ "--k": k }} />
              ))}
              <em>{VALIDEES_SEMAINE}</em>
            </div>
          </section>
        </div>

        <section className="c2-zone c2-main-zone" aria-labelledby="c2-z4">
          <h2 id="c2-z4">
            Ma main <span>{TACHES.length} tâches</span>
          </h2>
          <div className="c2-main" style={{ "--n": TACHES.length }}>
            {TACHES.map((t, i) => (
              <button key={t.id} className="c2-carte" style={{ "--i": i }} aria-label={`${t.titre}, ${t.client}, ${t.statut}`}>
                <span className="c2-indice">
                  {t.statut === "En cours" ? "C" : "F"}
                  <Couleur rouge={t.statut !== "En cours"} />
                </span>
                <b>{t.titre}</b>
                <span className="c2-col">{t.client}</span>
                <span className="c2-col">{t.statut}</span>
              </button>
            ))}
          </div>
        </section>
        <a className="c2-registre" href="#registre">
          Voir les 18 dossiers
        </a>
      </main>
    </div>
  );
}

/* ================================================================ Direction 3 · Le compte à rebours */
const css3 = `
.c3 { --fond:#ECEFF3; --blanc:#FFFFFF; --encre:#1A2A4A; --doux:#5A6A85; --trait:#D2D9E3; --signal:#E2552D; --signal-pale:#F7D9CF; --bleu:#3E6FB6;
  min-height:100vh; background:var(--fond); color:var(--encre); font:15px/1.45 "Archivo", sans-serif; font-variation-settings:"wdth" 100; overflow-x:clip; }
.c3 button, .c3 input { font:inherit; color:inherit; }
.c3-etroit { font-family:"Archivo"; font-stretch:62%; font-variation-settings:"wdth" 62; }
.c3-barre { position:sticky; top:0; z-index:20; display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:20px; height:56px; padding:0 22px; background:var(--blanc); border-bottom:1px solid var(--trait); }
.c3-gauche { display:flex; align-items:center; gap:16px; }
.c3-sommaire { height:30px; padding:0 10px; border:1px solid var(--trait); border-radius:3px; background:none; font-size:13px; cursor:pointer; }
.c3-sommaire kbd { margin-left:6px; color:var(--doux); font:inherit; }
.c3-titre { margin:0; font:800 24px/1 "Archivo"; font-variation-settings:"wdth" 70; }
.c3-annee { position:relative; height:28px; }
.c3-annee ol { position:absolute; inset:0; display:grid; grid-template-columns:repeat(12,1fr); margin:0; padding:0; list-style:none; }
.c3-annee li { border-left:1px solid var(--trait); padding:12px 0 0 4px; color:var(--doux); font-size:11px; }
.c3-annee i { position:absolute; top:0; bottom:0; width:2px; background:var(--signal); }
.c3-annee i::after { content:"7 déc."; position:absolute; top:-1px; right:5px; color:var(--signal); font:600 10.5px "Archivo"; white-space:nowrap; }
.c3-droite { display:flex; align-items:center; gap:14px; font-size:13.5px; }
.c3-champ { position:relative; }
.c3-champ input { width:240px; height:32px; padding:0 2px; border:0; border-bottom:1.5px solid var(--encre); background:none; }
.c3-champ input:focus-visible { outline:none; border-bottom-color:var(--signal); box-shadow:0 1px 0 var(--signal); }
.c3-tirage { position:absolute; top:40px; right:0; width:320px; margin:0; padding:4px 0; list-style:none; background:var(--blanc); box-shadow:0 0 0 1px var(--trait), 0 18px 30px -18px var(--encre); }
.c3-tirage li { display:flex; justify-content:space-between; padding:8px 14px; }
.c3-tirage li[aria-selected="true"] { background:var(--fond); }
.c3-tirage span { color:var(--doux); font-size:12.5px; }
.c3-lien { border:0; background:none; cursor:pointer; text-decoration:underline; text-decoration-color:var(--trait); text-underline-offset:4px; }
.c3-lien b { color:var(--signal); }
.c3-initiales { display:grid; width:32px; height:32px; place-items:center; border:0; border-radius:50%; background:var(--encre); color:#fff; font-size:12px; font-weight:700; cursor:pointer; }

.c3-page { max-width:1440px; margin:0 auto; padding:30px 28px 56px; }
.c3-une { display:grid; gap:10px 40px; grid-template-columns:minmax(0,1fr); align-items:end; }
@media (min-width:1000px) { .c3-une { grid-template-columns:auto minmax(0,1fr); } }
.c3-rebours { display:flex; align-items:flex-end; gap:14px; }
.c3-rebours b { font:800 clamp(120px,15vw,210px)/.78 "Archivo"; font-variation-settings:"wdth" 62; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
.c3-rebours span { padding-bottom:8px; color:var(--doux); font-size:15px; line-height:1.25; }
.c3-rebours span strong { display:block; color:var(--encre); font-size:17px; }
.c3-une h1 { margin:0; font:700 clamp(30px,3.6vw,48px)/1.02 "Archivo"; font-variation-settings:"wdth" 82; }
.c3-une p { margin:8px 0 0; color:var(--doux); max-width:60ch; }

.c3-frise { position:relative; margin-top:36px; padding:18px 0 14px; background:var(--blanc); box-shadow:0 0 0 1px var(--trait); }
.c3-frise h2, .c3-col h2 { margin:0 0 4px; font:700 20px/1.1 "Archivo"; font-variation-settings:"wdth" 82; }
.c3-frise > header { display:flex; flex-wrap:wrap; justify-content:space-between; gap:10px; padding:0 20px 12px; }
.c3-frise > header p { margin:0; color:var(--doux); font-size:13.5px; }
.c3-legende { display:flex; flex-wrap:wrap; gap:14px; color:var(--doux); font-size:12.5px; }
.c3-legende span { display:inline-flex; align-items:center; gap:6px; }
.c3-g-retard { display:inline-block; width:22px; height:8px; background:repeating-linear-gradient(135deg,var(--signal) 0 3px,var(--signal-pale) 3px 6px); }
.c3-g-venir { display:inline-block; width:9px; height:9px; border:2px solid var(--bleu); transform:rotate(45deg); }
.c3-g-attente { display:inline-block; width:9px; height:9px; border-radius:50%; background:var(--encre); }
.c3-grille { --nom:190px; position:relative; overflow-x:auto; }
.c3-echelle, .c3-ligne { display:grid; grid-template-columns:var(--nom) minmax(640px,1fr); }
.c3-echelle div:last-child { position:relative; height:22px; border-bottom:1px solid var(--trait); }
.c3-mois { position:absolute; bottom:4px; color:var(--doux); font-size:11.5px; transform:translateX(4px); }
.c3-mois::before { content:""; position:absolute; left:-4px; bottom:-4px; height:9px; border-left:1px solid var(--trait); }
.c3-ligne { min-height:34px; border-bottom:1px solid #F0F2F6; }
.c3-ligne:hover { background:#F7F9FB; }
.c3-nom { display:flex; align-items:center; padding:0 12px 0 20px; overflow:hidden; font-size:13.5px; font-weight:500; text-overflow:ellipsis; white-space:nowrap; }
.c3-piste { position:relative; }
.c3-marque { position:absolute; top:50%; height:12px; padding:0; border:0; cursor:pointer; transform:translateY(-50%); }
.c3-marque:focus-visible { outline:2px solid var(--encre); outline-offset:2px; }
.c3-marque.is-retard { background:repeating-linear-gradient(135deg,var(--signal) 0 3px,var(--signal-pale) 3px 6px); box-shadow:inset 0 0 0 1px var(--signal); }
.c3-marque.is-retard b { position:absolute; left:-4px; top:50%; translate:-100% -50%; color:var(--signal); font:800 13px "Archivo"; font-variation-settings:"wdth" 70; }
.c3-marque.is-client { width:11px; height:11px; border:2px solid var(--bleu); background:var(--blanc); transform:translate(-50%,-50%) rotate(45deg); }
.c3-marque.is-valider, .c3-marque.is-corriger { width:11px; height:11px; border-radius:50%; background:var(--encre); transform:translate(-50%,-50%); }
.c3-marque.is-corriger { background:var(--blanc); box-shadow:inset 0 0 0 2.5px var(--encre); }
.c3-jour { position:absolute; top:22px; bottom:0; width:2px; background:var(--signal); pointer-events:none; }
.c3-jour span { position:absolute; top:-20px; left:4px; color:var(--signal); font:700 11.5px "Archivo"; white-space:nowrap; }
.c3-cloture { position:absolute; top:22px; bottom:0; border-left:2px dashed var(--encre); pointer-events:none; }
.c3-cloture span { position:absolute; top:-20px; right:4px; font:700 11.5px "Archivo"; white-space:nowrap; }
.c3-bulle { position:absolute; z-index:5; padding:8px 10px; background:var(--encre); color:#fff; font-size:12.5px; white-space:nowrap; pointer-events:none; transform:translate(-50%,calc(-100% - 10px)); }

.c3-cols { display:grid; gap:28px; margin-top:34px; grid-template-columns:repeat(auto-fit,minmax(280px,1fr)); }
.c3-col ol { margin:10px 0 0; padding:0; list-style:none; border-top:2px solid var(--encre); }
.c3-col li { display:grid; grid-template-columns:64px minmax(0,1fr); align-items:baseline; gap:12px; padding:10px 0; border-bottom:1px solid var(--trait); }
.c3-col li > b { font:800 34px/1 "Archivo"; font-variation-settings:"wdth" 62; font-variant-numeric:tabular-nums; text-align:right; }
.c3-col.is-retard li > b { color:var(--signal); }
.c3-col li small { display:block; color:var(--doux); font-size:12.5px; }
.c3-col li span { font-weight:500; }
.c3-col > p { margin:0; color:var(--doux); font-size:13px; }
@media (max-width:900px) {
  .c3-barre { grid-template-columns:auto auto; justify-content:space-between; }
  .c3-annee { display:none; }
  .c3-champ input { width:110px; }
  .c3-sommaire kbd { display:none; }
  .c3-barre { gap:10px; padding:0 12px; }
  .c3-droite .c3-lien { display:none; }
  .c3-page { padding:20px 14px 40px; }
  .c3-grille { --nom:120px; }
}
`;

const DEBUT = -100; // la frise commence 100 jours avant aujourd'hui
const FIN = JOURS_CLOTURE; // et finit à la clôture
const pos = (j) => ((j - DEBUT) / (FIN - DEBUT)) * 100;

function Direction3() {
  const p = usePioche();
  const [bulle, setBulle] = useState(null);
  const lignes = CLIENTS.filter((c) => c.c.length > 0).sort((a, b) => Math.max(0, ...b.c.filter((x) => x.e === "retard").map((x) => x.j)) - Math.max(0, ...a.c.filter((x) => x.e === "retard").map((x) => x.j)));
  const debutAnnee = Math.round((new Date(2026, 0, 1) - AUJ) / 864e5);
  const finAnnee = Math.round((new Date(2027, 0, 1) - AUJ) / 864e5);
  const aujPct = ((0 - debutAnnee) / (finAnnee - debutAnnee)) * 100;
  const mois = [];
  for (let m = 0; m < 12; m++) {
    const j = Math.round((new Date(2026, m, 1) - AUJ) / 864e5);
    if (j >= DEBUT) mois.push({ m, j });
  }
  const montrer = (e, x) => {
    const r = e.currentTarget.getBoundingClientRect();
    const g = e.currentTarget.closest(".c3-frise").getBoundingClientRect();
    setBulle({ x: r.left + r.width / 2 - g.left, y: r.top - g.top, t: `${x.client}, collecte ${x.p} : ${raison(x)}` });
  };
  return (
    <div className="c3">
      <style>{css3}</style>
      <header className="c3-barre">
        <div className="c3-gauche">
          <button className="c3-sommaire">
            Sommaire<kbd>Échap</kbd>
          </button>
          <p className="c3-titre">Tableau de bord</p>
        </div>
        <div className="c3-annee" role="img" aria-label="Année 2026 : nous sommes le 7 décembre">
          <ol aria-hidden="true">
            {MOIS.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ol>
          <i style={{ left: `${aujPct}%` }} aria-hidden="true" />
        </div>
        <div className="c3-droite">
          <div className="c3-champ">
            <label className="sr-only" htmlFor="c3-pioche">Piocher un module ou un client</label>
            <input id="c3-pioche" ref={p.champ} value={p.saisie} onChange={(e) => p.setSaisie(e.target.value)} placeholder="Piocher  /" autoComplete="off" />
            <Tirage tirage={p.tirage} saisie={p.saisie} className="c3-tirage" />
          </div>
          <button className="c3-lien">Toutes les sociétés</button>
          <button className="c3-lien">
            <b>3</b> notifications
          </button>
          <button className="c3-initiales" aria-label="Compte de Mohamed Ayedi">
            MA
          </button>
        </div>
      </header>

      <main className="c3-page">
        <div className="c3-une">
          <div className="c3-rebours" role="img" aria-label={`${JOURS_CLOTURE} jours avant la clôture 2026`}>
            <b aria-hidden="true">{JOURS_CLOTURE}</b>
            <span aria-hidden="true">
              <strong>jours</strong>
              avant la clôture
              <br />
              du 31 décembre
            </span>
          </div>
          <div>
            <h1>{PHRASE}</h1>
            <p>
              {RETARDS.length} collectes ont glissé au-delà de leur échéance, {A_TRAITER.length} attendent le cabinet, {A_VENIR.length} échéances tombent avant la clôture.
            </p>
          </div>
        </div>

        <section className="c3-frise" aria-labelledby="c3-fr">
          <header>
            <div>
              <h2 id="c3-fr">Le temps de chaque dossier</h2>
              <p>Une ligne par client. Un retard est une barre qui s'étire de l'échéance jusqu'à aujourd'hui : plus elle est longue, plus le retard est grand.</p>
            </div>
            <div className="c3-legende">
              <span>
                <i className="c3-g-retard" /> retard
              </span>
              <span>
                <i className="c3-g-attente" /> transmise, à valider
              </span>
              <span>
                <i className="c3-g-venir" /> échéance à venir
              </span>
            </div>
          </header>
          <div className="c3-grille">
            <div className="c3-echelle" aria-hidden="true">
              <div />
              <div>
                {mois.map(({ m, j }) => (
                  <span key={m} className="c3-mois" style={{ left: `${pos(j)}%` }}>
                    {MOIS[m]}
                  </span>
                ))}
              </div>
            </div>
            {lignes.map((cl) => (
              <div key={cl.id} className="c3-ligne">
                <div className="c3-nom">{cl.nom}</div>
                <div className="c3-piste">
                  {cl.c.map((x, i) => {
                    if (x.e === "retard")
                      return (
                        <button key={i} className="c3-marque is-retard" style={{ left: `${pos(-x.j)}%`, width: `${pos(0) - pos(-x.j)}%` }} aria-label={`Collecte ${x.p}, ${raison(x)}`} onMouseEnter={(e) => montrer(e, x)} onFocus={(e) => montrer(e, x)} onMouseLeave={() => setBulle(null)} onBlur={() => setBulle(null)}>
                          <b>{x.j}</b>
                        </button>
                      );
                    const j = x.e === "client" ? x.j : -x.t;
                    return <button key={i} className={`c3-marque is-${x.e}`} style={{ left: `${pos(j)}%` }} aria-label={`Collecte ${x.p}, ${raison(x)}`} onMouseEnter={(e) => montrer(e, x)} onFocus={(e) => montrer(e, x)} onMouseLeave={() => setBulle(null)} onBlur={() => setBulle(null)} />;
                  })}
                </div>
              </div>
            ))}
            <div className="c3-jour" style={{ left: `calc(var(--nom) + (100% - var(--nom)) * ${pos(0) / 100})` }} aria-hidden="true">
              <span>aujourd'hui</span>
            </div>
            <div className="c3-cloture" style={{ right: 0 }} aria-hidden="true">
              <span>clôture</span>
            </div>
          </div>
          {bulle && (
            <div className="c3-bulle" style={{ left: bulle.x, top: bulle.y }}>
              {bulle.t}
            </div>
          )}
        </section>

        <div className="c3-cols">
          <section className="c3-col is-retard" aria-labelledby="c3-c1">
            <h2 id="c3-c1">Ce qui a glissé</h2>
            <p>Jours de retard, le plus ancien d'abord.</p>
            <ol>
              {RETARDS.slice(0, 6).map((x) => (
                <li key={x.id}>
                  <b>{x.j}</b>
                  <span>
                    {x.client}
                    <small>Collecte {x.p}</small>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className="c3-col" aria-labelledby="c3-c2">
            <h2 id="c3-c2">Ce qui attend le cabinet</h2>
            <p>Jours depuis la transmission ou le renvoi.</p>
            <ol>
              {A_TRAITER.map((x) => (
                <li key={x.id}>
                  <b>{x.t}</b>
                  <span>
                    {x.client}
                    <small>
                      Collecte {x.p}, {x.e === "valider" ? "à valider" : "à corriger"}
                    </small>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className="c3-col" aria-labelledby="c3-c3">
            <h2 id="c3-c3">Ce qui arrive</h2>
            <p>Échéances avant la clôture, jours restants.</p>
            <ol>
              {A_VENIR.map((x) => (
                <li key={x.id}>
                  <b>{x.j}</b>
                  <span>
                    {x.client}
                    <small>
                      Collecte {x.p}, le {dateCourte(decaler(x.j))}
                    </small>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className="c3-col" aria-labelledby="c3-c4">
            <h2 id="c3-c4">Mes tâches</h2>
            <p>Jours depuis la dernière mise à jour.</p>
            <ol>
              {TACHES.map((t) => (
                <li key={t.id}>
                  <b>{t.maj}</b>
                  <span>
                    {t.titre}
                    <small>
                      {t.client}, {t.statut.toLowerCase()}
                    </small>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </main>
    </div>
  );
}

/* ---------------------------------------------------------------- Sélecteur des directions (hors maquette) */
const DIRECTIONS = [
  { id: "1", nom: "1 · Le casier de tri", C: Direction1 },
  { id: "2", nom: "2 · La partie", C: Direction2 },
  { id: "3", nom: "3 · Le compte à rebours", C: Direction3 },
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
      <D.C />
      <nav aria-label="Directions" style={{ position: "fixed", left: 12, bottom: 12, zIndex: 100, display: "flex", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .35)", font: "13px system-ui" }}>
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
