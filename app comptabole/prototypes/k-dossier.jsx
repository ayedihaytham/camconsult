// Maquettes (non livrées) : trois directions pour l'espace d'un dossier client (/dossiers/:societeId), dans le langage du casier de tri
// (acier, kraft, papier, cachet rouge ; Big Shoulders Display et Familjen Grotesk). Rien de l'ancien design : ni colonne de liste, ni
// onglets soulignés, ni cartes de chiffres. Données de démonstration ; aucune requête. Les informations montrées sont celles que
// l'application calcule déjà sans requête par société : identité, collectes (statut, échéance, relances, tableaux), tâches, sections.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";

/* ---------------------------------------------------------------- Données de démonstration */
const AUJ = new Date(2026, 11, 8);
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const decaler = (j) => new Date(AUJ.getFullYear(), AUJ.getMonth(), AUJ.getDate() + j);
const dateCourte = (d) => `${d.getDate()} ${MOIS[d.getMonth()]}`;
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const SECTIONS = [
  { cle: "vue", libelle: "Vue d'ensemble", court: "Vue" },
  { cle: "collectes", libelle: "Collectes", court: "Collectes" },
  { cle: "banque", libelle: "Banque", court: "Banque" },
  { cle: "etats", libelle: "États financiers", court: "États fin." },
  { cle: "stock", libelle: "Stock", court: "Stock" },
  { cle: "apurement", libelle: "Apurement TVA", court: "TVA" },
  { cle: "fournisseurs", libelle: "Fournisseurs", court: "Fourn." },
  { cle: "devises", libelle: "Devises", court: "Devises" },
  { cle: "swift", libelle: "SWIFT", court: "SWIFT" },
  { cle: "cheques", libelle: "Chèques", court: "Chèques" },
  { cle: "honoraires", libelle: "Honoraires", court: "Honor." },
];

// statut réel d'une collecte : brouillon (chez le client), transmis (à valider), a_corriger, valide ; e = échéance en jours depuis aujourd'hui
const DOSSIERS = [
  {
    id: "car", nom: "Carthage Digital", code: "CAR-014", rne: "1623457B", tva: "1623457/B/A/M/000",
    rue: "12 rue du Lac Biwa, Les Berges du Lac", ville: "Tunis", pays: "Tunisie", tel: "+216 71 960 412", email: "compta@carthage-digital.tn", depuis: "mars 2021",
    collectes: [
      { id: "c1", periode: "Mars 2026", statut: "brouillon", e: -41, av: 40, tab: [2, 5], relance: -3, cadence: 7 },
      { id: "c2", periode: "Avril 2026", statut: "brouillon", e: -28, av: 15, tab: [1, 5], relance: -3, cadence: 7 },
      { id: "c3", periode: "Septembre 2026", statut: "a_corriger", e: 4, av: 80, tab: [4, 5], maj: -2 },
      { id: "c4", periode: "Octobre 2026", statut: "transmis", e: -8, av: 100, tab: [5, 5], transmis: -3 },
      { id: "c5", periode: "Novembre 2026", statut: "brouillon", e: 6, av: 20, tab: [1, 5], relance: -1, cadence: 7 },
      { id: "c6", periode: "Août 2026", statut: "valide", e: -69, av: 100, tab: [5, 5], maj: -60 },
      { id: "c7", periode: "Juillet 2026", statut: "valide", e: -100, av: 100, tab: [5, 5], maj: -90 },
    ],
    taches: [
      { id: "t1", titre: "Préparer la clôture 2026", statut: "en_cours", qui: "Salma T.", maj: -1 },
      { id: "t2", titre: "Contrôler la déclaration TVA de novembre", statut: "a_faire", qui: "Salma T.", maj: -4 },
      { id: "t3", titre: "Demander les relevés bancaires manquants", statut: "a_faire", qui: "Mohamed A.", maj: -6 },
    ],
  },
];
const AUTRES = [
  ["dje", "Djerba Évasion", "retard", 2, 34], ["ben", "Cabinet Dr Ben Salem", "retard", 1, 27], ["yas", "Yasmine Architecture", "retard", 1, 26],
  ["sah", "Sahara Export", "retard", 2, 25], ["atl", "Atlas Conseil SARL", "retard", 2, 19], ["nou", "Nour Distribution", "retard", 1, 15],
  ["kai", "Kairouan Céramique", "retard", 2, 8], ["biz", "Bizerte Marine", "retard", 1, 5], ["med", "Medina Textile", "action", 2],
  ["oli", "Olive & Co", "action", 1], ["waf", "Association El Wafa", "suivi", 1], ["sfx", "Sfax Logistique", "suivi", 1],
  ["blu", "Blue Lagoon Services", "calme", 0], ["zit", "Zitouna Immobilier", "calme", 0], ["tab", "Tabarka Bois", "calme", 0],
];
const ETAT = { retard: "En retard", action: "À traiter", suivi: "En cours", calme: "À jour" };

// Tous les dossiers, les plus urgents d'abord ; le dossier de démonstration prend sa place parmi les retards.
function versDossier([id, nom, etat, ouvertes, pire = 0]) {
  const base = DOSSIERS[0];
  const ville = ["Sousse", "Sfax", "Nabeul", "Bizerte", "Tunis"][nom.length % 5];
  return { ...base, id, nom, ville, code: `${id.toUpperCase()}-0${nom.length}`, email: `contact@${norm(nom).replace(/[^a-z]/g, "").slice(0, 14)}.tn`,
    collectes: base.collectes.slice(0, ouvertes).map((c, i) => ({ ...c, statut: etat === "retard" ? "brouillon" : etat === "action" ? "transmis" : "brouillon", e: etat === "retard" ? (i === 0 ? -pire : Math.max(c.e, -pire)) : 9 })), taches: base.taches.slice(0, 1), _etat: etat };
}
const TOUS = [DOSSIERS[0], ...AUTRES.map(versDossier)];

const ouverte = (c) => c.statut !== "valide";
const enRetard = (c) => ouverte(c) && c.statut !== "transmis" && c.e < 0;
function resume(d) {
  const o = d.collectes.filter(ouverte);
  const r = {
    ouvertes: o.length,
    chezClient: o.filter((c) => c.statut === "brouillon").length,
    aValider: o.filter((c) => c.statut === "transmis").length,
    aCorriger: o.filter((c) => c.statut === "a_corriger").length,
    retard: o.filter(enRetard).length,
    pire: Math.max(0, ...o.filter(enRetard).map((c) => -c.e)),
    taches: d.taches.filter((t) => t.statut !== "termine").length,
    prochaine: o.filter((c) => c.e >= 0).sort((a, b) => a.e - b.e)[0] ?? null,
  };
  r.etat = d._etat ?? (r.retard ? "retard" : r.aValider + r.aCorriger ? "action" : r.ouvertes + r.taches ? "suivi" : "calme");
  return r;
}
const RANG = { retard: 0, action: 1, suivi: 2, calme: 3 };
const PORTEFEUILLE = TOUS.map((d) => ({ d, r: resume(d) })).sort((a, b) => RANG[a.r.etat] - RANG[b.r.etat] || b.r.pire - a.r.pire);

const LIBELLE_STATUT = { brouillon: "Chez le client", transmis: "À valider", a_corriger: "À corriger", valide: "Validée" };
/** Ce que demande une collecte au cabinet, en mots. */
function situation(c) {
  if (c.statut === "valide") return `Validée le ${dateCourte(decaler(c.maj))}`;
  if (c.statut === "transmis") return `Transmise il y a ${pluriel(-c.transmis, "jour")}`;
  if (c.statut === "a_corriger") return `Renvoyée au client il y a ${pluriel(-c.maj, "jour")}`;
  if (c.e < 0) return `Échéance dépassée de ${pluriel(-c.e, "jour")}`;
  return `Échéance dans ${pluriel(c.e, "jour")}, le ${dateCourte(decaler(c.e))}`;
}
const relance = (c) => (c.relance != null ? `Relancé le ${dateCourte(decaler(c.relance))}, puis tous les ${c.cadence} jours` : null);
/** Les choses à faire, les plus urgentes d'abord (mêmes règles que l'application). */
function aFaire(d) {
  const a = [];
  for (const c of d.collectes) {
    if (enRetard(c)) a.push({ id: c.id, type: "retard", titre: `Collecte ${c.periode} en retard`, detail: `Échéance dépassée de ${pluriel(-c.e, "jour")}`, jours: -c.e, section: "collectes" });
    else if (c.statut === "transmis") a.push({ id: c.id, type: "valider", titre: `Collecte ${c.periode} à valider`, detail: `Transmise par le client · ${c.av} %`, jours: -c.transmis, section: "collectes" });
    else if (c.statut === "a_corriger") a.push({ id: c.id, type: "corriger", titre: `Collecte ${c.periode} à corriger`, detail: "Renvoyée au client pour correction", jours: -c.maj, section: "collectes" });
  }
  const o = { retard: 0, valider: 1, corriger: 2 };
  return a.sort((x, y) => o[x.type] - o[y.type] || y.jours - x.jours);
}

/* ---------------------------------------------------------------- Comportements communs */
function useDossier() {
  const [id, setId] = useState("car");
  const [section, setSection] = useState("vue");
  const i = PORTEFEUILLE.findIndex((p) => p.d.id === id);
  const { d, r } = PORTEFEUILLE[i];
  return { d, r, i, id, setId: (x) => (setId(x), window.scrollTo(0, 0)), section, setSection, prec: PORTEFEUILLE[i - 1] ?? null, suiv: PORTEFEUILLE[i + 1] ?? null };
}
function useEchap(f) {
  useEffect(() => {
    const k = (e) => e.key === "Escape" && f();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [f]);
}

/** La barre du casier (déjà choisie) : poignée, porte-étiquette, ruban. Simplifiée ici, elle n'est pas l'objet de la maquette. */
function Barre({ nom }) {
  return (
    <header className="kb">
      <span className="kb-poignee" aria-hidden="true"><span /></span>
      <nav className="kb-porte" aria-label="Fil d'Ariane">
        <a href="./b-eventail.html">Accueil</a>
        <a href="#">Dossiers</a>
        <b aria-current="page">{nom}</b>
      </nav>
      <span className="kb-ruban">Piocher un module ou un client  /</span>
      <span className="kb-outils"><i>Courrier <b>3</b></i><em>MA</em></span>
    </header>
  );
}

/** Contenu d'une section qui n'est pas dessinée dans la maquette : le module s'y ouvre, déjà réglé sur ce client. */
function SectionModule({ s, nom, k }) {
  return (
    <div className={`${k}-module`}>
      <h2>{s.libelle}</h2>
      <p>Le module {s.libelle} s'ouvre ici, déjà sur {nom} : plus de société à choisir, et le retour ramène au dossier.</p>
    </div>
  );
}

/** Section Collectes, commune aux trois directions (les classes changent avec le préfixe k). */
function SectionCollectes({ d, k }) {
  const [filtre, setFiltre] = useState("toutes");
  const F = {
    toutes: ["Toutes", () => true],
    client: ["Chez le client", (c) => c.statut === "brouillon"],
    traiter: ["À traiter", (c) => c.statut === "transmis" || c.statut === "a_corriger"],
    validees: ["Validées", (c) => c.statut === "valide"],
  };
  const liste = d.collectes.filter(F[filtre][1]).sort((a, b) => Number(a.statut === "valide") - Number(b.statut === "valide") || a.e - b.e);
  return (
    <div className={`${k}-collectes`}>
      <div className={`${k}-collectes-tete`}>
        <h2>Collectes 2026</h2>
        <div role="group" aria-label="Filtrer les collectes">
          {Object.entries(F).map(([cle, [lib, g]]) => (
            <button key={cle} aria-pressed={filtre === cle} onClick={() => setFiltre(cle)}>
              {lib} <span>{d.collectes.filter(g).length}</span>
            </button>
          ))}
        </div>
        <button className={`${k}-nouvelle`}>Nouvelle collecte</button>
      </div>
      <ul>
        {liste.map((c) => (
          <li key={c.id} className={`is-${enRetard(c) ? "retard" : c.statut}`}>
            <a href="#">
              <b>{c.periode}</b>
              <span className={`${k}-statut`}>{enRetard(c) ? "En retard" : LIBELLE_STATUT[c.statut]}</span>
              <span>{situation(c)}{relance(c) && <small>{relance(c)}</small>}</span>
              <span className={`${k}-tab`} aria-label={`${c.tab[0]} tableaux sur ${c.tab[1]}, ${c.av} %`}>
                <span className="kc-piste"><i style={{ width: `${c.av}%` }} /></span>
                <em>{c.tab[0]}/{c.tab[1]} tableaux</em>
              </span>
            </a>
          </li>
        ))}
        {liste.length === 0 && <li className={`${k}-vide`}>Aucune collecte dans ce filtre.</li>}
      </ul>
    </div>
  );
}

const TYPE = { retard: "Retard", valider: "Valider", corriger: "Corriger" };

/* ================================================================ Direction 1 · Le dossier suspendu */
const css1 = `
.k1 { min-height:100vh; background:#DDE2E6; }
.k1-cadre { display:grid; grid-template-columns:260px minmax(0,1fr); gap:0; min-height:calc(100vh - 58px); }

/* Le tiroir : les dossiers vus d'en haut, un onglet par client. */
.k1-tiroir { position:sticky; top:58px; height:calc(100vh - 58px); display:flex; flex-direction:column; background:linear-gradient(90deg,#66727F,#7F8A96 14px,#9AA5B0 40px); box-shadow:inset -6px 0 10px rgb(0 0 0 / .25); }
.k1-tiroir-tete { padding:14px 16px 10px; color:#F2F0EA; }
.k1-tiroir-tete h2 { margin:0; font:700 22px/1 "Big Shoulders Display"; letter-spacing:.03em; }
.k1-tiroir-tete p { margin:3px 0 10px; color:#DDE2E6; font-size:12.5px; }
.k1-tiroir-tete input { width:100%; height:32px; padding:0 10px; border:0; border-radius:2px; background:#212932; color:#fff; font:600 14px "Big Shoulders Display"; letter-spacing:.06em; text-transform:uppercase; }
.k1-tiroir-tete input::placeholder { color:#8D98A3; }
.k1-onglets { flex:1; overflow-y:auto; margin:0; padding:4px 0 24px 12px; list-style:none; }
.k1-onglets li + li { margin-top:-6px; }
.k1-onglet { position:relative; display:flex; width:calc(100% - 18px); align-items:center; gap:8px; height:40px; padding:0 10px 6px 12px; border:0; border-radius:5px 5px 0 0; background:linear-gradient(#E3C88E,#D8B878 70%,#BF9853); color:#3C2E12; font-size:13.5px; font-weight:600; text-align:left; box-shadow:0 -1px 0 #F0DDB0 inset, 0 2px 3px rgb(0 0 0 / .28); transition:transform 160ms; }
.k1-onglet span { min-width:0; flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.k1-onglet small { flex:none; font:700 13px "Big Shoulders Display"; letter-spacing:.04em; }
.k1-onglet.is-retard small { color:#B3361F; }
.k1-onglet.is-action small { color:#2D5A86; }
.k1-onglet.is-calme { filter:saturate(.55) brightness(.97); }
.k1-onglet:hover { transform:translateX(6px); }
.k1-onglet[aria-current="true"] { z-index:2; width:calc(100% + 0px); transform:translateX(14px); background:#F2F0EA; color:#212932; box-shadow:0 3px 10px rgb(0 0 0 / .3); }

/* La chemise ouverte. */
.k1-chemise { position:relative; margin:22px 26px 28px 30px; }
.k1-onglet-chemise { display:inline-flex; align-items:baseline; gap:14px; max-width:100%; padding:10px 22px 8px; border-radius:8px 8px 0 0; background:#D8B878; }
.k1-onglet-chemise h1 { margin:0; overflow:hidden; color:#2A2010; font:800 clamp(28px,3vw,40px)/1 "Big Shoulders Display"; letter-spacing:.01em; text-overflow:ellipsis; white-space:nowrap; }
.k1-onglet-chemise span { color:#5C4A24; font-size:13px; font-weight:600; white-space:nowrap; }
.k1-dos { position:relative; padding:0 0 0 0; border-radius:0 8px 8px 8px; background:#D8B878; box-shadow:0 10px 26px rgb(33 41 50 / .22); }
.k1-cachet { position:absolute; top:-46px; right:18px; display:grid; place-items:center; padding:6px 12px; border:3px solid currentColor; border-radius:3px; color:#B3361F; font:800 18px/1 "Big Shoulders Display"; letter-spacing:.08em; text-transform:uppercase; transform:rotate(-5deg); background:rgb(255 255 255 / .2); }
.k1-cachet small { display:block; margin-top:2px; font:600 11.5px "Familjen Grotesk"; letter-spacing:0; text-transform:none; }
.k1-cachet.is-action { color:#2D5A86; } .k1-cachet.is-suivi { color:#5C4A24; } .k1-cachet.is-calme { color:#3D6B4A; }

/* Les intercalaires : une rangée d'onglets de couleur décalés au-dessus de la feuille. */
.k1-intercalaires { display:flex; gap:3px; padding:14px 14px 0; overflow-x:auto; scrollbar-width:none; }
.k1-inter { flex:none; height:34px; padding:0 13px; border:0; border-radius:4px 4px 0 0; background:var(--c); color:#212932; font-size:13px; font-weight:600; box-shadow:inset 0 -5px 6px -4px rgb(0 0 0 / .25); transform:translateY(5px); transition:transform 140ms; }
.k1-inter:hover { transform:translateY(1px); }
.k1-inter[aria-current="page"] { z-index:1; background:#F2F0EA; transform:none; box-shadow:none; font-weight:700; }
.k1-inter b { margin-left:6px; padding:0 5px; border-radius:2px; background:#212932; color:#F2F0EA; font-size:11.5px; }
.k1-feuille { position:relative; min-height:560px; margin:0 14px; padding:26px 30px 30px; background:#F2F0EA; box-shadow:0 1px 0 #fff inset; }
.k1-feuille::before { content:""; position:absolute; inset:auto 0 -6px 6px; height:6px; background:#E6E2D7; }

/* Vue d'ensemble : la fiche signalétique agrafée, les trombones, les enveloppes. */
.k1-releve { display:flex; flex-wrap:wrap; gap:0; margin:0 0 24px; border-top:2px solid #212932; border-bottom:1px solid #212932; }
.k1-releve div { flex:1 1 130px; padding:10px 14px 9px 0; }
.k1-releve div + div { padding-left:14px; border-left:1px dashed #9AA5B0; }
.k1-releve dt { color:#56626F; font-size:12.5px; }
.k1-releve dd { margin:2px 0 0; font:800 34px/1 "Big Shoulders Display"; font-variant-numeric:tabular-nums; }
.k1-releve dd small { margin-left:6px; color:#56626F; font:500 12.5px "Familjen Grotesk"; }
.k1-releve .is-rouge dd { color:#B3361F; } .k1-releve .is-bleu dd { color:#2D5A86; }
.k1-deux { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.25fr); gap:28px; }
.k1-signaletique { position:relative; align-self:start; padding:18px 18px 16px; background:#fff; box-shadow:0 1px 3px rgb(0 0 0 / .18); transform:rotate(-.6deg); }
.k1-signaletique::before { content:""; position:absolute; top:-7px; left:26px; width:34px; height:12px; border:2px solid #9AA5B0; border-radius:6px; border-bottom-color:transparent; }
.k1-signaletique h2, .k1-col h2 { margin:0 0 12px; font:700 19px/1 "Big Shoulders Display"; letter-spacing:.03em; }
.k1-signaletique dl { display:grid; grid-template-columns:auto 1fr; gap:6px 14px; margin:0; font-size:13.5px; }
.k1-signaletique dt { color:#56626F; }
.k1-signaletique dd { margin:0; overflow-wrap:anywhere; font-variant-numeric:tabular-nums; }
.k1-signaletique a { color:#2D5A86; }
.k1-trombones { margin:0 0 22px; padding:0; list-style:none; }
.k1-trombones li + li { margin-top:8px; }
.k1-trombones a { position:relative; display:grid; grid-template-columns:1fr auto; gap:2px 12px; padding:10px 14px 10px 30px; background:#fff; color:inherit; text-decoration:none; box-shadow:0 1px 2px rgb(0 0 0 / .14); }
.k1-trombones a::before { content:""; position:absolute; top:-5px; left:10px; width:9px; height:26px; border:2px solid var(--t); border-radius:6px; }
.k1-trombones a:hover { box-shadow:0 0 0 2px #212932; }
.k1-trombones b { font-size:14px; } .k1-trombones span { grid-column:1; color:#56626F; font-size:12.5px; }
.k1-trombones em { grid-row:1 / span 2; grid-column:2; align-self:center; color:var(--t); font:800 15px "Big Shoulders Display"; font-style:normal; letter-spacing:.06em; text-transform:uppercase; }
.k1-trombones .is-retard { --t:#B3361F; } .k1-trombones .is-valider { --t:#2D5A86; } .k1-trombones .is-corriger { --t:#B3361F; }
.k1-fiches { margin:0; padding:0; list-style:none; }
.k1-fiches li { display:grid; grid-template-columns:1fr auto; gap:0 10px; padding:8px 0; border-top:1px solid #D9D4C7; font-size:13.5px; }
.k1-fiches small { color:#56626F; font-size:12px; }
.k1-fiches em { grid-row:1 / span 2; grid-column:2; align-self:center; padding:2px 7px; border-left:3px solid var(--t); background:#fff; font-size:12px; font-style:normal; }
.k1-fiches .is-a_faire { --t:#B3361F; } .k1-fiches .is-en_cours { --t:#2D5A86; }
.k1-plis { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:12px; margin:12px 0 0; padding:0; list-style:none; }
.k1-plis-titre { margin:26px 0 0; padding-top:18px; border-top:2px solid #212932; font:700 19px/1 "Big Shoulders Display"; letter-spacing:.03em; }
.k1-pli { position:relative; display:block; height:100%; padding:30px 12px 10px; background:var(--p); color:#2A2010; text-decoration:none; clip-path:polygon(0 0,50% 20px,100% 0,100% 100%,0 100%); }
.k1-pli::before { content:""; position:absolute; inset:0 0 auto; height:22px; background:linear-gradient(to bottom right,transparent 49%,rgb(0 0 0 / .12) 50%) left/50% 100% no-repeat, linear-gradient(to bottom left,transparent 49%,rgb(0 0 0 / .12) 50%) right/50% 100% no-repeat; }
.k1-pli b { display:block; font:700 18px/1.05 "Big Shoulders Display"; }
.k1-pli span { display:block; margin-top:3px; font-size:12px; }
.k1-pli i { display:block; height:4px; margin-top:9px; background:rgb(0 0 0 / .14); }
.k1-pli i::after { content:""; display:block; width:var(--av); height:100%; background:#212932; }
.k1-pli:hover { filter:brightness(1.05); outline:2px solid #212932; }
.k1-pli.is-retard { --p:#E9B8A8; } .k1-pli.is-brouillon { --p:#E3C88E; } .k1-pli.is-transmis, .k1-pli.is-a_corriger { --p:#B9CDE0; }

.k1-mobile-dossier { display:none; }
@media (max-width:1023px) {
  .k1-cadre { display:block; }
  .k1-tiroir { display:none; }
  .k1-chemise { margin:14px 12px 24px; }
  .k1-mobile-dossier { display:flex; gap:8px; margin:12px 12px 0; }
  .k1-mobile-dossier button { flex:1; height:38px; border:0; border-radius:3px; background:#212932; color:#F2F0EA; font-weight:600; }
  .k1-cachet { position:static; display:inline-block; margin:0 0 10px; }
  .k1-feuille { padding:18px 16px 22px; margin:0 8px; }
  .k1-deux { grid-template-columns:1fr; }
  .k1-onglet-chemise { display:flex; flex-wrap:wrap; gap:2px 12px; }
}
`;

function Direction1() {
  const x = useDossier();
  const [filtre, setFiltre] = useState("");
  const liste = PORTEFEUILLE.filter((p) => norm(p.d.nom).includes(norm(filtre.trim())));
  const s = SECTIONS.find((y) => y.cle === x.section);
  const actions = aFaire(x.d);
  const couleurs = ["#C9D6C2", "#E3C88E", "#B9CDE0", "#E7C9B6", "#D6CFE0", "#CFE0DA", "#E5DBB4", "#C5CFD8", "#E0C3C3", "#D3DCC0", "#D9C9AE"];
  return (
    <div className="k1">
      <style>{css1}</style>
      <Barre nom={x.d.nom} />
      <div className="k1-mobile-dossier">
        <button onClick={() => x.prec && x.setId(x.prec.d.id)} disabled={!x.prec}>Dossier précédent</button>
        <button onClick={() => x.suiv && x.setId(x.suiv.d.id)} disabled={!x.suiv}>Dossier suivant</button>
      </div>
      <div className="k1-cadre">
        <aside className="k1-tiroir" aria-label="Tiroir des dossiers">
          <div className="k1-tiroir-tete">
            <h2>Le tiroir</h2>
            <p>{PORTEFEUILLE.length} dossiers, les plus urgents devant.</p>
            <label className="sr-only" htmlFor="k1-cherche">Chercher un dossier</label>
            <input id="k1-cherche" value={filtre} onChange={(e) => setFiltre(e.target.value)} placeholder="Chercher un dossier" autoComplete="off" />
          </div>
          <ul className="k1-onglets">
            {liste.map(({ d, r }) => (
              <li key={d.id}>
                <button className={`k1-onglet is-${r.etat}`} aria-current={d.id === x.id ? "true" : undefined} onClick={() => x.setId(d.id)} aria-label={`${d.nom}, ${ETAT[r.etat]}`}>
                  <span>{d.nom}</span>
                  <small>{r.etat === "retard" ? `${r.pire} j` : r.etat === "action" ? "À traiter" : r.etat === "calme" ? "À jour" : "En cours"}</small>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <main className="k1-chemise">
          <div className="k1-onglet-chemise">
            <h1>{x.d.nom}</h1>
            <span>{x.d.code} · client depuis {x.d.depuis}</span>
          </div>
          <div className="k1-dos">
            <p className={`k1-cachet is-${x.r.etat}`}>
              {ETAT[x.r.etat]}
              {x.r.etat === "retard" && <small>jusqu'à {x.r.pire} jours</small>}
            </p>
            <nav className="k1-intercalaires" aria-label="Sections du dossier">
              {SECTIONS.map((y, i) => (
                <button key={y.cle} className="k1-inter" style={{ "--c": couleurs[i] }} aria-current={x.section === y.cle ? "page" : undefined} onClick={() => x.setSection(y.cle)}>
                  {y.libelle}
                  {y.cle === "collectes" && x.r.ouvertes > 0 && <b>{x.r.ouvertes}</b>}
                </button>
              ))}
            </nav>
            <div className="k1-feuille">
              {x.section === "vue" ? (
                <>
                  <dl className="k1-releve">
                    <div className={x.r.retard ? "is-rouge" : ""}><dt>En retard</dt><dd>{x.r.retard}<small>{x.r.retard ? `jusqu'à ${x.r.pire} j` : "aucun"}</small></dd></div>
                    <div className={x.r.aValider + x.r.aCorriger ? "is-bleu" : ""}><dt>À valider ou corriger</dt><dd>{x.r.aValider + x.r.aCorriger}<small>{x.r.aValider} / {x.r.aCorriger}</small></dd></div>
                    <div><dt>Chez le client</dt><dd>{x.r.chezClient}<small>{x.r.prochaine ? `prochaine le ${dateCourte(decaler(x.r.prochaine.e))}` : "aucune échéance"}</small></dd></div>
                    <div><dt>Tâches ouvertes</dt><dd>{x.r.taches}</dd></div>
                  </dl>
                  <div className="k1-deux">
                    <Signaletique d={x.d} k="k1" />
                    <div className="k1-col">
                      <h2>À faire, le plus urgent d'abord</h2>
                      <ul className="k1-trombones">
                        {actions.map((a) => (
                          <li key={a.id}>
                            <a href="#" className={`is-${a.type}`} onClick={(e) => (e.preventDefault(), x.setSection("collectes"))}>
                              <b>{a.titre}</b>
                              <span>{a.detail}</span>
                              <em>{TYPE[a.type]}</em>
                            </a>
                          </li>
                        ))}
                        {actions.length === 0 && <li>Rien n'attend le cabinet dans ce dossier.</li>}
                      </ul>
                      <h2>Tâches</h2>
                      <ul className="k1-fiches">
                        {x.d.taches.map((t) => (
                          <li key={t.id} className={`is-${t.statut}`}>
                            {t.titre}
                            <small>{t.qui} · modifiée le {dateCourte(decaler(t.maj))}</small>
                            <em>{t.statut === "a_faire" ? "À faire" : "En cours"}</em>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <h2 className="k1-plis-titre">Collectes ouvertes</h2>
                  <ul className="k1-plis">
                    {x.d.collectes.filter(ouverte).map((c) => (
                      <li key={c.id}>
                        <a href="#" className={`k1-pli is-${enRetard(c) ? "retard" : c.statut}`} style={{ "--av": `${c.av}%` }} onClick={(e) => (e.preventDefault(), x.setSection("collectes"))}>
                          <b>{c.periode}</b>
                          <span>{enRetard(c) ? `${-c.e} jours de retard` : LIBELLE_STATUT[c.statut]}</span>
                          <i aria-label={`${c.av} %`} />
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              ) : x.section === "collectes" ? (
                <SectionCollectes d={x.d} k="kc" />
              ) : (
                <SectionModule s={s} nom={x.d.nom} k="kc" />
              )}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

function Signaletique({ d, k }) {
  return (
    <section className={`${k}-signaletique`} aria-labelledby={`${k}-sig`}>
      <h2 id={`${k}-sig`}>Fiche signalétique</h2>
      <dl>
        <dt>Code</dt><dd>{d.code}</dd>
        <dt>RNE</dt><dd>{d.rne}</dd>
        <dt>TVA</dt><dd>{d.tva}</dd>
        <dt>Adresse</dt><dd>{d.rue}, {d.ville}</dd>
        <dt>Téléphone</dt><dd><a href={`tel:${d.tel}`}>{d.tel}</a></dd>
        <dt>E-mail</dt><dd><a href={`mailto:${d.email}`}>{d.email}</a></dd>
      </dl>
    </section>
  );
}

/* ================================================================ Direction 2 · La chemise ouverte */
const css2 = `
.k2 { min-height:100vh; background:#2E3843; }
.k2-passe { display:grid; grid-template-columns:1fr auto 1fr; align-items:center; gap:12px; height:52px; padding:0 18px; background:#D8B878; color:#2A2010; box-shadow:inset 0 -3px 0 #BF9853; }
.k2-passe button { display:flex; align-items:center; gap:8px; min-width:0; height:34px; padding:0 12px; border:0; border-radius:3px; background:none; color:inherit; font-size:13.5px; font-weight:600; }
.k2-passe button:hover:not(:disabled) { background:rgb(255 255 255 / .35); }
.k2-passe button:disabled { opacity:.4; }
.k2-passe button span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.k2-passe .is-suiv { justify-self:end; }
.k2-passe em { font:800 13px "Big Shoulders Display"; font-style:normal; letter-spacing:.08em; text-transform:uppercase; color:#5C4A24; }
.k2-passe .k2-tous { justify-self:center; padding:0 16px; background:#2A2010; color:#F2DDB0; }
.k2-passe .k2-tous:hover { background:#3C2E12 !important; }

.k2-bureau { padding:26px clamp(12px,3vw,40px) 40px; }
.k2-livre { display:grid; grid-template-columns:minmax(300px,.8fr) 26px minmax(0,1.6fr); max-width:1500px; margin:0 auto; filter:drop-shadow(0 18px 30px rgb(0 0 0 / .4)); }
.k2-page { min-width:0; background:#F2F0EA; }
.k2-gauche { padding:30px 28px 30px; border-radius:4px 0 0 4px; background:linear-gradient(90deg,#F2F0EA 85%,#E4E0D5); }
.k2-droite { padding:30px 34px 34px; border-radius:0 4px 4px 0; background:linear-gradient(90deg,#E4E0D5,#F2F0EA 6%); }
.k2-reliure { display:flex; flex-direction:column; justify-content:space-around; align-items:center; padding:60px 0; background:linear-gradient(90deg,#D3CEC1,#BDB7A8 50%,#D3CEC1); }
.k2-reliure i { width:15px; height:15px; border-radius:50%; background:#2E3843; box-shadow:inset 0 2px 3px #000, 0 0 0 3px #9AA5B0; }

.k2-entete small { color:#56626F; font-size:12.5px; font-weight:600; }
.k2-entete h1 { margin:4px 0 6px; font:800 clamp(34px,3.4vw,50px)/.95 "Big Shoulders Display"; letter-spacing:.005em; }
.k2-etat { display:inline-flex; align-items:center; gap:8px; margin:0 0 18px; font-size:13.5px; font-weight:600; }
.k2-etat b { padding:3px 9px; background:var(--e); color:#fff; font:800 14px "Big Shoulders Display"; letter-spacing:.08em; text-transform:uppercase; }
.k2-etat.is-retard { --e:#B3361F; } .k2-etat.is-action { --e:#2D5A86; } .k2-etat.is-suivi { --e:#7A6330; } .k2-etat.is-calme { --e:#3D6B4A; }
.k2-signaletique { padding:14px 0; border-top:1px solid #212932; border-bottom:1px solid #212932; }
.k2-signaletique h2 { display:none; }
.k2-signaletique dl { display:grid; grid-template-columns:auto 1fr; gap:5px 14px; margin:0; font-size:13.5px; }
.k2-signaletique dt { color:#56626F; } .k2-signaletique dd { margin:0; overflow-wrap:anywhere; font-variant-numeric:tabular-nums; }
.k2-signaletique a { color:#2D5A86; }

/* Sommaire du dossier : chaque section est une ligne avec points de conduite et son indication. */
.k2-sommaire { margin:22px 0 0; }
.k2-sommaire h2 { margin:0 0 6px; font:700 20px/1 "Big Shoulders Display"; letter-spacing:.03em; }
.k2-sommaire ol { margin:0; padding:0; list-style:none; counter-reset:s; }
.k2-sommaire button { display:flex; width:100%; align-items:baseline; gap:8px; padding:6px 8px; border:0; background:none; color:#212932; font-size:14.5px; text-align:left; }
.k2-sommaire button::after { content:""; order:2; flex:1; min-width:20px; border-bottom:2px dotted #9AA5B0; transform:translateY(-4px); }
.k2-sommaire span { order:1; }
.k2-sommaire em { order:3; color:#56626F; font-size:12.5px; font-style:normal; font-variant-numeric:tabular-nums; }
.k2-sommaire em.is-rouge { color:#B3361F; font-weight:700; }
.k2-sommaire button:hover { background:#E6E2D7; }
.k2-sommaire button[aria-current="page"] { background:#212932; color:#F2F0EA; }
.k2-sommaire button[aria-current="page"] em { color:#D8B878; }
.k2-sommaire button[aria-current="page"]::after { border-color:#56626F; }

/* Page de droite, vue d'ensemble : la semaine du dossier. */
.k2-droite h2 { margin:0 0 12px; font:700 24px/1 "Big Shoulders Display"; letter-spacing:.02em; }
.k2-phrase { margin:0 0 22px; max-width:56ch; font:600 clamp(20px,1.6vw,24px)/1.3 "Familjen Grotesk"; }
.k2-phrase b { color:#B3361F; }
.k2-frise { position:relative; margin:0 0 30px; padding:70px 0 0; }
.k2-frise-axe { position:relative; height:2px; background:#212932; }
.k2-frise-axe span { position:absolute; top:8px; color:#56626F; font-size:11.5px; transform:translateX(-50%); white-space:nowrap; }
.k2-auj { position:absolute; top:-70px; bottom:-30px; width:2px; background:#B3361F; }
.k2-auj b { position:absolute; bottom:0; left:6px; color:#B3361F; font:800 13px "Big Shoulders Display"; letter-spacing:.06em; text-transform:uppercase; white-space:nowrap; }
.k2-jalon { position:absolute; top:-24px; display:flex; flex-direction:column; align-items:center; gap:2px; transform:translateX(-50%); border:0; background:none; padding:0; color:#212932; }
.k2-jalon i { width:13px; height:13px; border:2px solid #212932; border-radius:50%; background:var(--j); }
.k2-jalon span { font:700 13px "Big Shoulders Display"; letter-spacing:.03em; white-space:nowrap; }
.k2-jalon.is-retard { --j:#B3361F; } .k2-jalon.is-brouillon { --j:#D8B878; } .k2-jalon.is-transmis, .k2-jalon.is-a_corriger { --j:#2D5A86; }
.k2-jalon:nth-child(odd of .k2-jalon) { top:-48px; } .k2-jalon:nth-child(odd of .k2-jalon) i { margin-top:24px; }
.k2-colonnes { display:grid; grid-template-columns:minmax(0,1.2fr) minmax(0,1fr); gap:30px; margin-top:44px; }
.k2-lignes { margin:0; padding:0; list-style:none; border-top:2px solid #212932; }
.k2-lignes li { border-bottom:1px solid #D3CEC1; }
.k2-lignes a, .k2-lignes div { display:grid; grid-template-columns:58px 1fr; gap:0 12px; padding:9px 4px; color:inherit; text-decoration:none; }
.k2-lignes a:hover { background:#E6E2D7; }
.k2-lignes em { grid-row:1 / span 2; align-self:start; padding-top:2px; color:var(--t); font:800 14px "Big Shoulders Display"; font-style:normal; letter-spacing:.06em; text-transform:uppercase; }
.k2-lignes b { font-size:14px; } .k2-lignes span { grid-column:2; color:#56626F; font-size:12.5px; }
.k2-lignes .is-retard, .k2-lignes .is-corriger, .k2-lignes .is-a_faire { --t:#B3361F; } .k2-lignes .is-valider, .k2-lignes .is-en_cours { --t:#2D5A86; }

.k2-tiroir { position:fixed; inset:0; z-index:40; display:flex; background:rgb(14 18 22 / .55); }
.k2-tiroir section { width:min(420px,92vw); height:100%; overflow-y:auto; padding:18px; background:#F2F0EA; box-shadow:10px 0 30px rgb(0 0 0 / .4); animation:k2-entre 200ms ease-out; }
@keyframes k2-entre { from { transform:translateX(-30px); opacity:0; } }
.k2-tiroir h2 { margin:0 0 10px; font:800 26px "Big Shoulders Display"; }
.k2-tiroir input { width:100%; height:36px; margin-bottom:10px; padding:0 10px; border:2px solid #212932; border-radius:2px; background:#fff; }
.k2-tiroir ul { margin:0; padding:0; list-style:none; }
.k2-tiroir li button { display:flex; width:100%; justify-content:space-between; gap:10px; padding:9px 6px; border:0; border-bottom:1px solid #D3CEC1; background:none; font-size:14px; text-align:left; }
.k2-tiroir li button:hover, .k2-tiroir li button[aria-current="true"] { background:#212932; color:#fff; }
.k2-tiroir li em { font:700 13px "Big Shoulders Display"; font-style:normal; letter-spacing:.05em; text-transform:uppercase; white-space:nowrap; }
.k2-tiroir .is-retard em { color:#B3361F; } .k2-tiroir .is-action em { color:#2D5A86; }
.k2-tiroir li button:hover em, .k2-tiroir li button[aria-current="true"] em { color:#D8B878; }

@media (max-width:1023px) {
  .k2-livre { grid-template-columns:1fr; }
  .k2-reliure { flex-direction:row; padding:0 40px; height:22px; }
  .k2-gauche, .k2-droite { border-radius:0; padding:22px 18px; }
  .k2-colonnes { grid-template-columns:1fr; }
  .k2-passe { grid-template-columns:auto 1fr auto; }
  .k2-passe button span, .k2-passe em { display:none; }
  .k2-passe button::before { content:attr(data-court); }
  .k2-passe .k2-tous::before { content:none; }
  .k2-sommaire ol { display:flex; overflow-x:auto; gap:4px; }
  .k2-sommaire button { flex:none; width:auto; }
  .k2-sommaire button::after, .k2-sommaire em { display:none; }
  .k2-frise { display:none; }
}
`;

function Direction2() {
  const x = useDossier();
  const [tiroir, setTiroir] = useState(false);
  const [filtre, setFiltre] = useState("");
  useEchap(() => setTiroir(false));
  const s = SECTIONS.find((y) => y.cle === x.section);
  const actions = aFaire(x.d);
  const indication = (cle) => {
    if (cle === "vue") return actions.length ? pluriel(actions.length, "chose") + " à faire" : "rien en attente";
    if (cle === "collectes") return x.r.ouvertes ? `${x.r.ouvertes} ouvertes` : "aucune ouverte";
    return "";
  };
  // Frise : de 45 jours avant à 15 jours après aujourd'hui.
  const DEB = -45, FIN = 15, pos = (j) => `${((j - DEB) / (FIN - DEB)) * 100}%`;
  const jalons = x.d.collectes.filter(ouverte).map((c) => ({ ...c, j: Math.max(DEB, Math.min(FIN, c.statut === "transmis" ? c.transmis : c.statut === "a_corriger" ? c.maj : c.e)) })).sort((a, b) => a.j - b.j);
  return (
    <div className="k2">
      <style>{css2}</style>
      <Barre nom={x.d.nom} />
      <div className="k2-passe">
        <button onClick={() => x.prec && x.setId(x.prec.d.id)} disabled={!x.prec} data-court="Précédent">
          <em>Précédent</em> <span>{x.prec?.d.nom ?? "—"}</span>
        </button>
        <button className="k2-tous" onClick={() => setTiroir(true)}>Tous les dossiers · {x.i + 1} sur {PORTEFEUILLE.length}</button>
        <button className="is-suiv" onClick={() => x.suiv && x.setId(x.suiv.d.id)} disabled={!x.suiv} data-court="Suivant">
          <span>{x.suiv?.d.nom ?? "—"}</span> <em>Suivant</em>
        </button>
      </div>

      <div className="k2-bureau">
        <div className="k2-livre">
          <aside className="k2-page k2-gauche" aria-label="Le dossier">
            <div className="k2-entete">
              <small>Dossier {x.d.code} · client depuis {x.d.depuis}</small>
              <h1>{x.d.nom}</h1>
            </div>
            <p className={`k2-etat is-${x.r.etat}`}>
              <b>{ETAT[x.r.etat]}</b>
              {x.r.etat === "retard" ? `jusqu'à ${pluriel(x.r.pire, "jour")}` : x.r.etat === "action" ? "le cabinet doit répondre" : ""}
            </p>
            <Signaletique d={x.d} k="k2" />
            <nav className="k2-sommaire" aria-label="Sommaire du dossier">
              <h2>Sommaire du dossier</h2>
              <ol>
                {SECTIONS.map((y) => (
                  <li key={y.cle}>
                    <button aria-current={x.section === y.cle ? "page" : undefined} onClick={() => x.setSection(y.cle)}>
                      <span>{y.libelle}</span>
                      <em className={y.cle === "vue" && x.r.retard ? "is-rouge" : ""}>{indication(y.cle)}</em>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>
          <div className="k2-reliure" aria-hidden="true"><i /><i /><i /></div>
          <main className="k2-page k2-droite">
            {x.section === "vue" ? (
              <>
                <h2 className="sr-only">Vue d'ensemble</h2>
                <p className="k2-phrase">
                  {x.r.retard ? <><b>{pluriel(x.r.retard, "collecte")} en retard</b>, </> : null}
                  {pluriel(x.r.aValider + x.r.aCorriger, "collecte")} à valider ou corriger, {x.r.chezClient} chez le client et {pluriel(x.r.taches, "tâche ouverte", "tâches ouvertes")}.
                </p>
                <div className="k2-frise" role="img" aria-label="Échéances des collectes ouvertes, sur les 45 derniers et les 15 prochains jours">
                  <div className="k2-frise-axe">
                    {[-45, -30, -15, 0, 15].map((j) => <span key={j} style={{ left: pos(j) }}>{j === 0 ? "" : dateCourte(decaler(j))}</span>)}
                    <div className="k2-auj" style={{ left: pos(0) }}><b>Aujourd'hui</b></div>
                    {jalons.map((c) => (
                      <button key={c.id} className={`k2-jalon is-${enRetard(c) ? "retard" : c.statut}`} style={{ left: pos(c.j) }} onClick={() => x.setSection("collectes")} title={`${c.periode} : ${situation(c)}`}>
                        <span>{c.periode.replace(" 2026", "")}</span>
                        <i />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="k2-colonnes">
                  <section aria-labelledby="k2-af">
                    <h2 id="k2-af">À faire</h2>
                    <ul className="k2-lignes">
                      {actions.map((a) => (
                        <li key={a.id}>
                          <a href="#" className={`is-${a.type}`} onClick={(e) => (e.preventDefault(), x.setSection("collectes"))}>
                            <em>{TYPE[a.type]}</em>
                            <b>{a.titre}</b>
                            <span>{a.detail}</span>
                          </a>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section aria-labelledby="k2-ta">
                    <h2 id="k2-ta">Tâches du dossier</h2>
                    <ul className="k2-lignes">
                      {x.d.taches.map((t) => (
                        <li key={t.id}>
                          <div className={`is-${t.statut}`}>
                            <em>{t.statut === "a_faire" ? "À faire" : "En cours"}</em>
                            <b>{t.titre}</b>
                            <span>{t.qui} · modifiée le {dateCourte(decaler(t.maj))}</span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
              </>
            ) : x.section === "collectes" ? (
              <SectionCollectes d={x.d} k="kc" />
            ) : (
              <SectionModule s={s} nom={x.d.nom} k="kc" />
            )}
          </main>
        </div>
      </div>

      {tiroir && (
        <div className="k2-tiroir" onClick={(e) => e.target === e.currentTarget && setTiroir(false)}>
          <section role="dialog" aria-modal="true" aria-labelledby="k2-tt">
            <h2 id="k2-tt">Tous les dossiers</h2>
            <label className="sr-only" htmlFor="k2-ch">Chercher un dossier</label>
            <input id="k2-ch" autoFocus value={filtre} onChange={(e) => setFiltre(e.target.value)} placeholder="Chercher un dossier" />
            <ul>
              {PORTEFEUILLE.filter((p) => norm(p.d.nom).includes(norm(filtre.trim()))).map(({ d, r }) => (
                <li key={d.id} className={`is-${r.etat}`}>
                  <button aria-current={d.id === x.id ? "true" : undefined} onClick={() => (x.setId(d.id), setTiroir(false))}>
                    {d.nom}
                    <em>{r.etat === "retard" ? `${r.pire} j de retard` : ETAT[r.etat]}</em>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}

/* ================================================================ Direction 3 · La case du client */
const css3 = `
.k3 { min-height:100vh; background:#DDE2E6; }
.k3-meuble { display:grid; grid-template-columns:168px minmax(0,1fr); gap:10px; max-width:1560px; margin:0 auto; padding:18px clamp(10px,2vw,26px) 30px; }

/* La colonne du casier : les cases voisines, la vôtre sortie. */
.k3-colonne { position:sticky; top:72px; align-self:start; display:flex; flex-direction:column; gap:6px; max-height:calc(100vh - 92px); padding:8px; border-radius:4px; background:linear-gradient(#9AA5B0,#7F8A96); box-shadow:inset 0 0 0 2px #66727F; overflow-y:auto; scrollbar-width:thin; }
.k3-colonne h2 { margin:2px 2px 4px; color:#212932; font:800 15px "Big Shoulders Display"; letter-spacing:.1em; text-transform:uppercase; }
.k3-voisine { position:relative; display:flex; flex-direction:column; gap:3px; min-height:54px; padding:6px 8px; border:0; border-radius:2px; background:linear-gradient(#C7CED5,#B3BCC5); color:#212932; text-align:left; box-shadow:inset 0 2px 4px rgb(0 0 0 / .25); }
.k3-voisine b { overflow:hidden; font-size:12.5px; font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
.k3-voisine span { display:flex; gap:2px; height:12px; }
.k3-voisine span i { width:14px; height:12px; background:var(--p); }
.k3-voisine em { position:absolute; right:6px; bottom:4px; color:#B3361F; font:800 13px "Big Shoulders Display"; font-style:normal; }
.k3-voisine:hover { box-shadow:inset 0 0 0 2px #212932; }
.k3-voisine[aria-current="true"] { background:#212932; color:#F2F0EA; box-shadow:none; transform:translateX(8px); }
.k3-voisine[aria-current="true"] em { color:#E9B8A8; }
.is-retard { --p:#E9B8A8; } .is-action { --p:#B9CDE0; } .is-suivi { --p:#D8B878; } .is-calme { --p:#C9D6C2; }

/* La case agrandie. */
.k3-case { min-width:0; padding:12px; border-radius:4px; background:linear-gradient(#B3BCC5,#9AA5B0); box-shadow:inset 0 0 0 2px #66727F, 0 10px 24px rgb(33 41 50 / .18); }
.k3-plaque { display:flex; flex-wrap:wrap; align-items:center; gap:10px 18px; padding:14px 18px; border-radius:2px; background:linear-gradient(#F2F0EA,#E2DED3); box-shadow:0 0 0 3px #7F8A96, inset 0 1px 0 #fff; }
.k3-plaque h1 { margin:0; font:800 clamp(30px,3vw,44px)/.95 "Big Shoulders Display"; letter-spacing:.01em; }
.k3-plaque p { margin:0; color:#56626F; font-size:13px; }
.k3-plaque dl { display:flex; flex-wrap:wrap; gap:4px 16px; margin:0 0 0 auto; font-size:12.5px; }
.k3-plaque dt { display:inline; color:#56626F; } .k3-plaque dd { display:inline; margin:0 0 0 5px; font-variant-numeric:tabular-nums; }
.k3-tampon { padding:5px 11px; border:3px solid #B3361F; color:#B3361F; font:800 17px/1 "Big Shoulders Display"; letter-spacing:.08em; text-transform:uppercase; transform:rotate(-4deg); }
.k3-tampon.is-action { color:#2D5A86; border-color:#2D5A86; } .k3-tampon.is-suivi { color:#7A6330; border-color:#7A6330; } .k3-tampon.is-calme { color:#3D6B4A; border-color:#3D6B4A; }

/* Les boîtes d'archives : une par section, la sortie dépasse. */
.k3-boites { display:flex; gap:5px; margin:14px 0 0; padding:0 4px; overflow-x:auto; scrollbar-width:none; }
.k3-boite { position:relative; flex:1 0 82px; display:flex; flex-direction:column; justify-content:flex-start; gap:6px; height:92px; padding:10px 8px 8px; border:0; border-radius:2px 2px 0 0; background:linear-gradient(90deg,#2E3843,#3A4551 50%,#2E3843); color:#E8ECEF; text-align:left; box-shadow:inset 0 -14px 0 #212932; transform:translateY(16px); transition:transform 180ms; }
.k3-boite b { font:700 15px/1.05 "Big Shoulders Display"; letter-spacing:.04em; }
.k3-boite small { display:block; width:max-content; padding:1px 6px; background:#F2F0EA; color:#212932; font-size:11.5px; font-weight:600; }
.k3-boite small.is-rouge { background:#B3361F; color:#fff; }
.k3-boite::before { content:""; position:absolute; top:58px; left:50%; width:22px; height:10px; border-radius:6px; background:#0E1216; transform:translateX(-50%); }
.k3-boite:hover { transform:translateY(8px); }
.k3-boite[aria-current="page"] { background:#D8B878; color:#2A2010; box-shadow:inset 0 -14px 0 #BF9853; transform:translateY(0); }
.k3-boite[aria-current="page"]::before { background:#7A6330; }
.k3-ouverte { position:relative; z-index:1; padding:24px 26px 28px; background:#F2F0EA; box-shadow:0 -4px 0 #BF9853; }

.k3-vue { display:grid; grid-template-columns:minmax(0,1.25fr) minmax(280px,.85fr); gap:26px; }
.k3-vue h2 { margin:0 0 12px; font:700 21px/1 "Big Shoulders Display"; letter-spacing:.03em; }
.k3-plis { display:grid; grid-template-columns:repeat(auto-fill,minmax(160px,1fr)); gap:10px; margin:0 0 24px; padding:0; list-style:none; }
.k3-pli { position:relative; display:block; height:100%; padding:12px 12px 10px; background:var(--p); color:#2A2010; text-decoration:none; box-shadow:0 2px 0 rgb(0 0 0 / .12); }
.k3-pli::after { content:""; position:absolute; top:0; right:0; border-style:solid; border-width:0 16px 16px 0; border-color:transparent #F2F0EA rgb(0 0 0 / .14) transparent; }
.k3-pli b { display:block; font:700 18px/1 "Big Shoulders Display"; }
.k3-pli span { display:block; margin-top:4px; font-size:12px; }
.k3-pli em { position:absolute; right:10px; bottom:8px; padding:1px 5px; border:2px solid #B3361F; color:#B3361F; font:800 13px "Big Shoulders Display"; font-style:normal; transform:rotate(-6deg); }
.k3-pli i { display:block; height:4px; margin:10px 46px 0 0; background:rgb(0 0 0 / .14); }
.k3-pli i::after { content:""; display:block; width:var(--av); height:100%; background:#212932; }
.k3-pli:hover { outline:2px solid #212932; }
.k3-pli.is-brouillon { --p:#E3C88E; } .k3-pli.is-retard { --p:#E9B8A8; } .k3-pli.is-transmis, .k3-pli.is-a_corriger { --p:#B9CDE0; }
.k3-parapheur { padding:14px; border-radius:4px; background:linear-gradient(#6E3B26,#5A2F1E); color:#F2E6D8; box-shadow:inset 0 0 0 2px #8A5236; }
.k3-parapheur h2 { color:#F2E6D8; }
.k3-parapheur ul { margin:0; padding:0; list-style:none; }
.k3-parapheur li + li { margin-top:6px; }
.k3-parapheur a { display:grid; grid-template-columns:1fr auto; gap:2px 10px; padding:9px 11px; background:#F2F0EA; color:#212932; text-decoration:none; }
.k3-parapheur a:hover { box-shadow:0 0 0 2px #D8B878; }
.k3-parapheur b { font-size:13.5px; } .k3-parapheur span { color:#56626F; font-size:12px; }
.k3-parapheur em { grid-row:1 / span 2; grid-column:2; align-self:center; color:var(--t); font:800 14px "Big Shoulders Display"; font-style:normal; letter-spacing:.05em; text-transform:uppercase; }
.k3-parapheur .is-retard, .k3-parapheur .is-corriger { --t:#B3361F; } .k3-parapheur .is-valider { --t:#2D5A86; }
.k3-fichier { margin-top:16px; padding:12px; border-radius:4px; background:linear-gradient(#66727F,#56626F); }
.k3-fichier h2 { color:#F2F0EA; }
.k3-fichier ul { margin:0; padding:0; list-style:none; }
.k3-fichier li { margin-top:6px; padding:8px 10px 8px 14px; border-left:4px solid var(--t); background:#fff; font-size:13.5px; }
.k3-fichier li small { display:block; color:#56626F; font-size:12px; }
.k3-fichier .is-a_faire { --t:#B3361F; } .k3-fichier .is-en_cours { --t:#2D5A86; }
.k3-mobile { display:none; }
@media (max-width:1023px) {
  .k3-meuble { display:block; padding:10px 8px 24px; }
  .k3-colonne { display:none; }
  .k3-mobile { display:flex; gap:6px; margin-bottom:8px; }
  .k3-mobile button { flex:1; height:38px; border:0; border-radius:3px; background:#212932; color:#F2F0EA; font-weight:600; }
  .k3-plaque dl { margin:0; }
  .k3-boite { flex-basis:86px; }
  .k3-vue { grid-template-columns:1fr; }
  .k3-ouverte { padding:18px 14px 22px; }
}
`;

function Direction3() {
  const x = useDossier();
  const s = SECTIONS.find((y) => y.cle === x.section);
  const actions = aFaire(x.d);
  const ouvertes = x.d.collectes.filter(ouverte).sort((a, b) => a.e - b.e);
  return (
    <div className="k3">
      <style>{css3}</style>
      <Barre nom={x.d.nom} />
      <div className="k3-meuble">
        <nav className="k3-colonne" aria-label="Les autres cases du casier">
          <h2>Le casier</h2>
          {PORTEFEUILLE.map(({ d, r }) => (
            <button key={d.id} className={`k3-voisine is-${r.etat}`} aria-current={d.id === x.id ? "true" : undefined} onClick={() => x.setId(d.id)} aria-label={`${d.nom}, ${ETAT[r.etat]}, ${pluriel(r.ouvertes, "collecte ouverte", "collectes ouvertes")}`}>
              <b>{d.nom}</b>
              <span aria-hidden="true">{Array.from({ length: Math.min(4, r.ouvertes) }, (_, i) => <i key={i} />)}</span>
              {r.pire > 0 && <em aria-hidden="true">{r.pire} j</em>}
            </button>
          ))}
        </nav>

        <main className="k3-case">
          <div className="k3-mobile">
            <button onClick={() => x.prec && x.setId(x.prec.d.id)} disabled={!x.prec}>Case précédente</button>
            <button onClick={() => x.suiv && x.setId(x.suiv.d.id)} disabled={!x.suiv}>Case suivante</button>
          </div>
          <div className="k3-plaque">
            <div>
              <h1>{x.d.nom}</h1>
              <p>{x.d.rue}, {x.d.ville} · <a href={`tel:${x.d.tel}`}>{x.d.tel}</a> · <a href={`mailto:${x.d.email}`}>{x.d.email}</a></p>
            </div>
            <span className={`k3-tampon is-${x.r.etat}`}>{ETAT[x.r.etat]}{x.r.etat === "retard" ? ` · ${x.r.pire} j` : ""}</span>
            <dl>
              <div><dt>Code</dt><dd>{x.d.code}</dd></div>
              <div><dt>RNE</dt><dd>{x.d.rne}</dd></div>
              <div><dt>TVA</dt><dd>{x.d.tva}</dd></div>
            </dl>
          </div>

          <nav className="k3-boites" aria-label="Sections du dossier">
            {SECTIONS.map((y) => (
              <button key={y.cle} className="k3-boite" aria-current={x.section === y.cle ? "page" : undefined} onClick={() => x.setSection(y.cle)}>
                <b>{y.court}</b>
                {y.cle === "vue" && actions.length > 0 && <small className={x.r.retard ? "is-rouge" : ""}>{actions.length} à faire</small>}
                {y.cle === "collectes" && x.r.ouvertes > 0 && <small>{x.r.ouvertes} ouvertes</small>}
              </button>
            ))}
          </nav>

          <div className="k3-ouverte">
            {x.section === "vue" ? (
              <div className="k3-vue">
                <div>
                  <h2>Les plis du dossier</h2>
                  <ul className="k3-plis">
                    {ouvertes.map((c) => (
                      <li key={c.id}>
                        <a href="#" className={`k3-pli is-${enRetard(c) ? "retard" : c.statut}`} style={{ "--av": `${c.av}%` }} onClick={(e) => (e.preventDefault(), x.setSection("collectes"))}>
                          <b>{c.periode}</b>
                          <span>{situation(c)}</span>
                          <i aria-label={`${c.tab[0]} tableaux sur ${c.tab[1]}`} />
                          {enRetard(c) && <em>{-c.e} j</em>}
                        </a>
                      </li>
                    ))}
                  </ul>
                  <section className="k3-fichier" aria-labelledby="k3-ta">
                    <h2 id="k3-ta">Les fiches du dossier</h2>
                    <ul>
                      {x.d.taches.map((t) => (
                        <li key={t.id} className={`is-${t.statut}`}>
                          {t.titre}
                          <small>{t.statut === "a_faire" ? "À faire" : "En cours"} · {t.qui} · modifiée le {dateCourte(decaler(t.maj))}</small>
                        </li>
                      ))}
                    </ul>
                  </section>
                </div>
                <section className="k3-parapheur" aria-labelledby="k3-pa">
                  <h2 id="k3-pa">Le parapheur du dossier</h2>
                  <ul>
                    {actions.map((a) => (
                      <li key={a.id}>
                        <a href="#" className={`is-${a.type}`} onClick={(e) => (e.preventDefault(), x.setSection("collectes"))}>
                          <b>{a.titre}</b>
                          <span>{a.detail}</span>
                          <em>{TYPE[a.type]}</em>
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            ) : x.section === "collectes" ? (
              <SectionCollectes d={x.d} k="kc" />
            ) : (
              <SectionModule s={s} nom={x.d.nom} k="kc" />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Styles communs : barre et section Collectes */
const cssCommun = `
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
.k1, .k2, .k3 { color:#212932; font:15px/1.45 "Familjen Grotesk", sans-serif; }
:where(.k1, .k2, .k3) :where(button, input, a) { font:inherit; color:inherit; }
:where(.k1, .k2, .k3) button { cursor:pointer; }
:where(.k1, .k2, .k3) :focus-visible { outline:3px solid #2D5A86; outline-offset:2px; }
.kb { position:sticky; top:0; z-index:30; display:flex; align-items:center; gap:12px; height:58px; padding:0 18px; background:#212932; color:#E8ECEF; box-shadow:0 3px 0 #66727F; }
.kb-poignee { display:grid; width:42px; height:30px; flex:none; place-items:center; border-radius:4px; background:linear-gradient(#56626F,#3A4551); }
.kb-poignee span { width:20px; height:5px; border-radius:3px; background:#C7CED5; }
.kb-porte { display:flex; min-width:0; align-items:stretch; border:2px solid #8E99A4; border-radius:3px; background:linear-gradient(#A8B2BC,#7F8A96); }
.kb-porte a { display:flex; align-items:center; padding:0 10px; color:#1B2229 !important; font-size:13px; font-weight:600; text-decoration:none; }
.kb-porte b { min-width:0; margin:3px 4px 3px 0; padding:2px 12px; overflow:hidden; background:#F2F0EA; color:#212932; font:700 20px/1.2 "Big Shoulders Display"; text-overflow:ellipsis; white-space:nowrap; }
.kb-ruban { flex:1; max-width:400px; margin-left:auto; padding:7px 14px; background:#0E1216; color:#8D98A3; font:600 15px "Big Shoulders Display"; letter-spacing:.08em; text-transform:uppercase; white-space:nowrap; overflow:hidden; }
.kb-outils { display:flex; align-items:center; gap:10px; font-size:13.5px; }
.kb-outils i { font-style:normal; } .kb-outils b { margin-left:5px; padding:0 5px; background:#B3361F; }
.kb-outils em { display:grid; width:32px; height:32px; place-items:center; border:2px solid #D8B878; color:#D8B878; font:800 15px "Big Shoulders Display"; font-style:normal; transform:rotate(-4deg); }
@media (max-width:767px) { .kb-ruban, .kb-outils i, .kb-porte a:nth-child(2) { display:none; } }

.kc-collectes-tete { display:flex; flex-wrap:wrap; align-items:center; gap:10px 16px; margin-bottom:14px; }
.kc-collectes-tete h2, .kc-module h2 { margin:0; font:800 26px/1 "Big Shoulders Display"; letter-spacing:.02em; }
.kc-collectes-tete [role="group"] { display:flex; flex-wrap:wrap; gap:4px; }
.kc-collectes-tete [role="group"] button { height:30px; padding:0 10px; border:1px solid #9AA5B0; border-radius:2px; background:#fff; font-size:13px; }
.kc-collectes-tete [role="group"] button span { margin-left:4px; color:#56626F; font-variant-numeric:tabular-nums; }
.kc-collectes-tete [role="group"] button[aria-pressed="true"] { border-color:#212932; background:#212932; color:#F2F0EA; }
.kc-collectes-tete [role="group"] button[aria-pressed="true"] span { color:#D8B878; }
.kc-nouvelle { height:34px; margin-left:auto; padding:0 14px; border:0; border-radius:2px; background:#212932; color:#F2F0EA !important; font-weight:600 !important; }
.kc-collectes ul { margin:0; padding:0; list-style:none; border-top:2px solid #212932; }
.kc-collectes li { border-bottom:1px solid #D3CEC1; }
.kc-collectes li a { display:grid; grid-template-columns:150px 120px minmax(0,1fr) 170px; align-items:center; gap:4px 16px; padding:10px 6px; color:inherit; text-decoration:none; }
.kc-collectes li a:hover { background:#E6E2D7; }
.kc-collectes li b { font:700 19px/1 "Big Shoulders Display"; letter-spacing:.02em; }
.kc-collectes li small { display:block; color:#56626F; font-size:12px; }
.kc-statut { justify-self:start; padding:2px 8px; border-left:4px solid var(--t); background:#fff; font-size:12.5px; font-weight:600; }
.kc-collectes .is-retard { --t:#B3361F; } .kc-collectes .is-retard .kc-statut { color:#B3361F; }
.kc-collectes .is-brouillon { --t:#D8B878; } .kc-collectes .is-transmis, .kc-collectes .is-a_corriger { --t:#2D5A86; } .kc-collectes .is-valide { --t:#3D6B4A; }
.kc-tab { display:grid; gap:3px; font-size:12px; color:#56626F; }
.kc-piste { display:block; height:5px; background:#D3CEC1; }
.kc-piste i { display:block; height:100%; background:#212932; }
.kc-tab em { font-style:normal; font-variant-numeric:tabular-nums; }
.kc-vide { padding:16px 6px; color:#56626F; }
.kc-module { display:grid; place-content:center; justify-items:start; gap:10px; min-height:340px; max-width:56ch; margin:0 auto; }
.kc-module p { margin:0; color:#56626F; }
@media (max-width:767px) { .kc-collectes li a { grid-template-columns:1fr auto; } .kc-collectes li a > span:nth-child(3) { grid-column:1 / -1; } .kc-tab { grid-column:1 / -1; } }
`;

const DIRECTIONS = [
  { id: "1", nom: "1 · Le dossier suspendu", C: Direction1 },
  { id: "2", nom: "2 · La chemise ouverte", C: Direction2 },
  { id: "3", nom: "3 · La case du client", C: Direction3 },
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
      <style>{cssCommun}</style>
      <D.C key={D.id} />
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
