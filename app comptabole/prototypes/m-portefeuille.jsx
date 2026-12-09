// Maquettes (non livrées) : trois directions pour la liste des dossiers clients (/dossiers) et la section Collectes d'un dossier
// (/dossiers/:id/collectes), dans le langage du casier de tri (acier, kraft, papier, cachet rouge ; Big Shoulders Display et Familjen
// Grotesk). Rien de l'ancien écran : ni tableau blanc à pastilles, ni boutons arrondis. Données de démonstration ; aucune requête.
// Règles réelles : statuts de collecte brouillon (chez le client), transmis (à valider), a_corriger, valide, archive. Une collecte est en
// retard si son échéance est passée et qu'elle n'est ni validée ni archivée. État d'un dossier : En retard > À traiter (à valider ou à
// corriger) > En cours (collecte ouverte ou tâche ouverte) > À jour. Avancement = tableaux transmis ou validés sur tableaux demandés.
import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

/* ---------------------------------------------------------------- Données de démonstration */
const AUJ = new Date(2026, 11, 8);
const MOIS_LONG = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOUR = 86_400_000;
const decaler = (j) => new Date(AUJ.getFullYear(), AUJ.getMonth(), AUJ.getDate() + j);
const ecart = (d) => Math.round((d - AUJ) / JOUR);
const dateCourte = (d) => `${d.getDate()} ${MOIS[d.getMonth()]}`;
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const ilYa = (j) => (j === 0 ? "aujourd'hui" : j === -1 ? "hier" : `il y a ${-j} jours`);

const CLIENTS = [
  { id: "atl", nom: "Atlas Conseil SARL", code: "ATL", ville: "Tunis", taches: 2, activite: -1 },
  { id: "cdg", nom: "Carthage Digital", code: "CDG", ville: "Tunis", taches: 3, activite: -2 },
  { id: "mdt", nom: "Medina Textile", code: "MDT", ville: "Sousse", taches: 2, activite: -3 },
  { id: "olv", nom: "Olive & Co", code: "OLV", ville: "Sfax", taches: 1, activite: -1 },
  { id: "shx", nom: "Sahara Export", code: "SHX", ville: "Tozeur", taches: 1, activite: -9 },
  { id: "dje", nom: "Djerba Évasion", code: "DJE", ville: "Djerba", taches: 1, activite: -2 },
  { id: "sfl", nom: "Sfax Logistique", code: "SFL", ville: "Sfax", taches: 1, activite: -4 },
  { id: "krc", nom: "Kairouan Céramique", code: "KRC", ville: "Kairouan", taches: 1, activite: -3 },
  { id: "aew", nom: "Association El Wafa", code: "AEW", ville: "Bizerte", taches: 1, activite: -6 },
  { id: "bzm", nom: "Bizerte Marine", code: "BZM", ville: "Bizerte", taches: 0, activite: -12 },
  { id: "nbp", nom: "Nabeul Poterie", code: "NBP", ville: "Nabeul", taches: 0, activite: -1 },
  { id: "gps", nom: "Gafsa Phosphates Services", code: "GPS", ville: "Gafsa", taches: 0, activite: -5 },
  { id: "mns", nom: "Monastir Santé", code: "MNS", ville: "Monastir", taches: 0, activite: -2 },
  { id: "tbb", nom: "Tabarka Bois", code: "TBB", ville: "Tabarka", taches: 0, activite: -30 },
];

// Une collecte mensuelle ; échéance le 15 du mois suivant. dem / tra / val : tableaux demandés, transmis, validés. rel : dernière
// relance (jours relatifs) ; cad : cadence de relance en jours.
let n = 0;
const col = (client, annee, mois, statut, dem = 5, tra = 0, val = 0, rel = null, cad = 3) => {
  const echeance = new Date(annee, mois + 1, 15);
  return { id: `c${++n}`, client, annee, mois, periode: `${MOIS_LONG[mois]} ${annee}`, statut, echeance, dem, tra, val: statut === "valide" ? dem : val, rel, cad };
};
const COLLECTES0 = [
  ...Array.from({ length: 12 }, (_, m) => col("atl", 2025, m, m < 6 ? "archive" : "valide")),
  ...Array.from({ length: 9 }, (_, m) => col("atl", 2026, m, "valide")),
  col("atl", 2026, 9, "a_corriger", 5, 3, 1, -4),
  col("atl", 2026, 10, "transmis", 5, 5, 0),
  col("atl", 2026, 11, "brouillon", 5, 1, 0),
  col("cdg", 2026, 8, "valide", 6), col("cdg", 2026, 9, "brouillon", 6, 2, 0, -2), col("cdg", 2026, 10, "brouillon", 6, 0, 0),
  col("mdt", 2026, 9, "transmis", 4, 4, 0), col("mdt", 2026, 10, "brouillon", 4, 3, 0, -1),
  col("olv", 2026, 9, "valide", 4), col("olv", 2026, 10, "transmis", 4, 4, 0),
  col("shx", 2026, 8, "brouillon", 5, 1, 0, -11, 7), col("shx", 2026, 9, "brouillon", 5, 0, 0, -11, 7), col("shx", 2026, 10, "brouillon", 5, 0, 0),
  col("dje", 2026, 9, "valide", 3), col("dje", 2026, 10, "a_corriger", 3, 2, 0, -1),
  col("sfl", 2026, 9, "valide", 6), col("sfl", 2026, 10, "brouillon", 6, 2, 0),
  col("krc", 2026, 9, "valide", 5), col("krc", 2026, 10, "brouillon", 5, 5, 0),
  col("aew", 2026, 10, "valide", 2),
  col("bzm", 2026, 9, "valide", 4), col("bzm", 2026, 10, "valide", 4),
  col("nbp", 2026, 9, "valide", 3), col("nbp", 2026, 10, "transmis", 3, 3, 0),
  col("gps", 2026, 9, "a_corriger", 4, 2, 1, -6),
  col("mns", 2026, 10, "brouillon", 4, 1, 0),
  col("tbb", 2026, 8, "valide", 2),
];

const ETAPE = { brouillon: "Chez le client", transmis: "À valider", a_corriger: "À corriger", valide: "Validée", archive: "Archivée" };
const NIVEAU = { retard: "En retard", action: "À traiter", suivi: "En cours", calme: "À jour" };
const NIVEAUX = ["retard", "action", "suivi", "calme"];
const ouverte = (c) => c.statut !== "valide" && c.statut !== "archive";
const enRetard = (c) => ouverte(c) && ecart(c.echeance) < 0;
const avancement = (c) => (c.statut === "valide" ? 100 : c.dem ? Math.round(((c.tra + c.val) / c.dem) * 100) : null);
/** Le geste attendu du cabinet : examiner ce qui est transmis, relancer ce qui traîne chez le client, sinon suivre. */
const geste = (c) => (c.statut === "transmis" ? "Examiner" : (c.statut === "brouillon" || c.statut === "a_corriger") && enRetard(c) ? "Relancer" : ouverte(c) ? "Suivre" : null);
const relanceDue = (c) => geste(c) === "Relancer" && (c.rel == null || -c.rel >= c.cad);

function resumer(client, collectes) {
  const siennes = collectes.filter((c) => c.client === client.id && c.statut !== "archive");
  const ouvertes = siennes.filter(ouverte);
  const r = {
    client,
    ouvertes: ouvertes.length,
    chezClient: ouvertes.filter((c) => c.statut === "brouillon").length,
    aValider: ouvertes.filter((c) => c.statut === "transmis").length,
    aCorriger: ouvertes.filter((c) => c.statut === "a_corriger").length,
    retards: ouvertes.filter(enRetard),
    prochaine: ouvertes.sort((a, b) => a.echeance - b.echeance)[0] ?? null,
  };
  r.pire = r.retards.length ? Math.max(...r.retards.map((c) => -ecart(c.echeance))) : 0;
  r.niveau = r.retards.length ? "retard" : r.aValider + r.aCorriger ? "action" : r.ouvertes || client.taches ? "suivi" : "calme";
  return r;
}
const ORDRE = { retard: 0, action: 1, suivi: 2, calme: 3 };

function usePortefeuille() {
  const [collectes, setCollectes] = useState(COLLECTES0);
  const [cherche, setCherche] = useState("");
  const [niveau, setNiveau] = useState("tous");
  const dossiers = useMemo(
    () => CLIENTS.map((c) => resumer(c, collectes)).sort((a, b) => ORDRE[a.niveau] - ORDRE[b.niveau] || b.pire - a.pire || a.client.nom.localeCompare(b.client.nom, "fr")),
    [collectes],
  );
  const visibles = dossiers.filter((d) => (niveau === "tous" || d.niveau === niveau) && (!cherche.trim() || norm(`${d.client.nom} ${d.client.code} ${d.client.ville}`).includes(norm(cherche.trim()))));
  const compte = (nv) => (nv === "tous" ? dossiers.length : dossiers.filter((d) => d.niveau === nv).length);
  const relancer = (c) => setCollectes((cs) => cs.map((x) => (x.id === c.id ? { ...x, rel: 0 } : x)));
  const creer = (clientId) =>
    setCollectes((cs) => {
      const siennes = cs.filter((c) => c.client === clientId);
      const derniere = siennes.reduce((m, c) => Math.max(m, c.annee * 12 + c.mois), 2026 * 12 + 9);
      const s = derniere + 1;
      return [...cs, col(clientId, Math.floor(s / 12), s % 12, "brouillon", 5, 0, 0)];
    });
  return { collectes, dossiers, visibles, cherche, setCherche, niveau, setNiveau, compte, relancer, creer };
}

/** Les collectes d'un client par année, la plus récente d'abord, et le filtre d'étape. */
function useCollectesClient(p, clientId) {
  const siennes = p.collectes.filter((c) => c.client === clientId);
  const annees = [...new Set(siennes.map((c) => c.annee))].sort((a, b) => b - a);
  const [annee, setAnnee] = useState(annees[0]);
  const [etape, setEtape] = useState("toutes");
  const [choisie, setChoisie] = useState(null);
  const [message, setMessage] = useState(null);
  useEffect(() => {
    if (!annees.includes(annee)) setAnnee(annees[0]);
  }, [annees.join(), annee]);
  const deLAnnee = siennes.filter((c) => c.annee === annee).sort((a, b) => b.mois - a.mois);
  const ETAPES = {
    toutes: { libelle: "Toutes", garde: () => true },
    client: { libelle: "Chez le client", garde: (c) => c.statut === "brouillon" },
    traiter: { libelle: "À traiter", garde: (c) => c.statut === "transmis" || c.statut === "a_corriger" },
    validees: { libelle: "Validées", garde: (c) => c.statut === "valide" || c.statut === "archive" },
  };
  const lignes = deLAnnee.filter(ETAPES[etape].garde);
  const fiche = choisie ? siennes.find((c) => c.id === choisie) : null;
  const dire = (t) => {
    setMessage(t);
    setTimeout(() => setMessage(null), 2600);
  };
  const relancer = (c) => {
    p.relancer(c);
    dire(`Relance envoyée à ${CLIENTS.find((x) => x.id === c.client).nom} pour ${c.periode}.`);
  };
  return { siennes, annees, annee, setAnnee, etape, setEtape, ETAPES, deLAnnee, lignes, choisie, setChoisie, fiche, relancer, message, dire };
}

/* ---------------------------------------------------------------- Pièces communes */
function Barre({ client, onPortefeuille }) {
  return (
    <header className="kb">
      <span className="kb-poignee" aria-hidden="true"><span /></span>
      <nav className="kb-porte" aria-label="Fil d'Ariane">
        <a href="./b-eventail.html">Accueil</a>
        {client ? (
          <>
            <button type="button" onClick={onPortefeuille}>Dossiers</button>
            <b aria-current="page">{client.nom}</b>
          </>
        ) : (
          <b aria-current="page">Dossiers clients</b>
        )}
      </nav>
      <span className="kb-ruban">Piocher un module ou un client  /</span>
      <span className="kb-outils"><i>Courrier <b>3</b></i><em>ST</em></span>
    </header>
  );
}

/** Le cadre retenu pour l'espace dossier (« la case du client »), réduit à sa plaque et à ses boîtes de sections. */
function CaseClient({ d, children, onPortefeuille }) {
  const SECTIONS = ["Vue d'ensemble", "Collectes", "Banque", "Stock", "États financiers", "Messagerie"];
  return (
    <div className="mc">
      <div className="mc-plaque">
        <button type="button" className="mc-retour" onClick={onPortefeuille}>Tous les dossiers</button>
        <h1>{d.client.nom}</h1>
        <p>{d.client.code} · {d.client.ville}{d.retards.length > 0 && <span className="mc-cachet">En retard, jusqu'à {d.pire} jours</span>}</p>
      </div>
      <nav className="mc-boites" aria-label="Sections du dossier">
        {SECTIONS.map((s) => (
          <a key={s} href="#" aria-current={s === "Collectes" ? "page" : undefined} onClick={(e) => e.preventDefault()}>
            {s}
            {s === "Collectes" && d.aValider + d.aCorriger > 0 && <small>{d.aValider + d.aCorriger} à traiter</small>}
          </a>
        ))}
      </nav>
      <div className="mc-ouverte">{children}</div>
    </div>
  );
}

function TeteCollectes({ d, x, p, k }) {
  return (
    <div className={`${k}-tete`}>
      <div>
        <h2>Collectes de pièces</h2>
        <p>Les pièces et tableaux demandés à {d.client.nom}, période par période.</p>
      </div>
      <button type="button" className="m-bouton is-encre" onClick={() => (p.creer(d.client.id), x.dire("Nouvelle collecte créée, chez le client."))}>Nouvelle collecte</button>
    </div>
  );
}

function Message({ x }) {
  return <p className="m-message" role="status">{x.message}</p>;
}

/** Ce qu'on peut faire d'une collecte : l'ouvrir, la relancer quand elle traîne chez le client. */
function Gestes({ c, x }) {
  const g = geste(c);
  return (
    <div className="m-gestes">
      <button type="button" className="m-bouton is-encre" onClick={() => x.dire(`Maquette : ouvrirait l'éditeur de la collecte ${c.periode}.`)}>
        {g === "Examiner" ? "Examiner les tableaux" : "Ouvrir la collecte"}
      </button>
      {g === "Relancer" && (
        <button type="button" className="m-bouton" disabled={!relanceDue(c)} onClick={() => x.relancer(c)}>
          {relanceDue(c) ? "Relancer le client" : "Relancé " + ilYa(c.rel)}
        </button>
      )}
    </div>
  );
}

const relanceTexte = (c) => (c.rel == null ? "Jamais relancé" : `Relancé ${ilYa(c.rel)}, tous les ${c.cad} jours`);
const echeanceTexte = (c) => {
  const j = ecart(c.echeance);
  if (!ouverte(c)) return `Échéance le ${dateCourte(c.echeance)}`;
  return j < 0 ? `${-j} jours de retard` : j === 0 ? "Échéance aujourd'hui" : `Échéance le ${dateCourte(c.echeance)}, dans ${pluriel(j, "jour")}`;
};

/* ======================================================================== 1 · Le mur des cases */
const css1 = `
.m1 { min-height:100vh; background:#DDE2E6; }
.m1-page { display:grid; gap:16px; padding:22px 26px 90px; }
.m1-tete { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:12px 20px; }
.m1-tete h1 { margin:0; font:800 clamp(38px,4.6vw,60px)/.95 "Big Shoulders Display"; }
.m1-tete p { margin:4px 0 0; color:#66727F; }
.m1-mur { display:grid; gap:0; padding:12px; border-radius:4px; background:linear-gradient(#9AA5B0,#7F8A96); box-shadow:inset 0 0 0 2px #66727F, 0 16px 30px -18px #212932; }
.m1-rangee { display:grid; grid-template-columns:120px 1fr; gap:10px; padding:10px 0; border-bottom:6px solid #66727F; }
.m1-rangee:last-child { border-bottom:0; }
.m1-etiquette { align-self:start; padding:8px 10px; background:#F2F0EA; font:800 20px/1 "Big Shoulders Display"; box-shadow:inset 0 0 0 1px #C7CED5; }
.m1-etiquette span { display:block; margin-top:4px; color:#66727F; font:600 13px "Familjen Grotesk"; }
.m1-rangee.is-retard .m1-etiquette { background:#B3361F; color:#fff; } .m1-rangee.is-retard .m1-etiquette span { color:#F1DCCF; }
.m1-cases { display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:10px; margin:0; padding:0; list-style:none; }
.m1-vide { padding:10px; color:#212932; font-size:13.5px; }
.m1-case { position:relative; display:flex; width:100%; height:132px; flex-direction:column; justify-content:flex-end; padding:0; border:0; background:linear-gradient(#3A4551,#212932 70%); text-align:left; box-shadow:inset 0 6px 10px rgb(0 0 0 / .45); overflow:hidden; }
.m1-plis { position:absolute; left:12px; right:12px; top:10px; display:flex; gap:4px; }
.m1-pli { flex:1; max-width:44px; height:44px; border-radius:2px 2px 0 0; background:#D8B878; box-shadow:0 -1px 0 #BF9853 inset; transform:translateY(calc(var(--h) * 1px)); }
.m1-pli.is-transmis { background:#C9D8E8; } .m1-pli.is-a_corriger { background:#EAD3C3; box-shadow:inset 0 0 0 2px #B3361F; }
.m1-plaque { position:relative; margin:0 8px 8px; padding:7px 10px 6px; background:#F2F0EA; color:#212932; box-shadow:0 2px 0 #9AA5B0; transition:transform 160ms cubic-bezier(.2,0,0,1); }
.m1-plaque b { display:block; overflow:hidden; font:700 18px/1.05 "Big Shoulders Display"; text-overflow:ellipsis; white-space:nowrap; }
.m1-plaque small { display:block; color:#66727F; font-size:12px; }
.m1-case:hover .m1-plaque, .m1-case:focus-visible .m1-plaque { transform:translateY(-4px); }
.m1-cachet { position:absolute; right:10px; top:52px; z-index:1; padding:1px 6px; border:2px solid #B3361F; background:rgb(242 240 234 / .92); color:#B3361F; font:800 15px "Big Shoulders Display"; transform:rotate(-6deg); }
.m1-calme { position:absolute; left:14px; top:16px; color:#8E99A4; font-size:12.5px; }

.m1-annees { display:flex; flex-wrap:wrap; gap:4px; }
.m1-annees button { padding:6px 14px 4px; border:0; border-radius:6px 6px 0 0; background:#BF9853; color:#2A2010; font:800 20px "Big Shoulders Display"; }
.m1-annees button[aria-pressed="true"] { background:#D8B878; box-shadow:0 3px 0 #D8B878; }
.m1-bac { padding:14px; background:#D8B878; box-shadow:inset 0 3px 6px rgb(0 0 0 / .18); }
.m1-etapes { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; }
.m1-etapes button { height:32px; padding:0 12px; border:1px solid #3C2E12; border-radius:2px; background:none; color:#2A2010; font-weight:600; font-size:13.5px; }
.m1-etapes button[aria-pressed="true"] { background:#2A2010; color:#F2F0EA; }
.m1-enveloppes { display:grid; grid-template-columns:repeat(auto-fill,minmax(180px,1fr)); gap:12px; margin:0; padding:0; list-style:none; }
.m1-env { position:relative; display:grid; width:100%; min-height:150px; gap:4px; align-content:start; padding:34px 12px 10px; border:0; background:#F2F0EA; color:#212932; text-align:left; box-shadow:0 2px 0 #BF9853; transition:transform 160ms cubic-bezier(.2,0,0,1); }
.m1-env::before { content:""; position:absolute; left:0; right:0; top:0; height:26px; background:linear-gradient(to bottom right, transparent 49%, #E7E3D8 50%) left/50% 100% no-repeat, linear-gradient(to bottom left, transparent 49%, #E7E3D8 50%) right/50% 100% no-repeat; }
.m1-env:hover { transform:translateY(-3px); } .m1-env[aria-pressed="true"] { transform:translateY(-6px); box-shadow:0 0 0 2px #212932, 0 10px 18px -8px #212932; }
.m1-env b { font:800 22px/1 "Big Shoulders Display"; }
.m1-env .m1-etape { justify-self:start; padding:1px 7px; border:1.5px solid currentColor; font:700 13px "Big Shoulders Display"; letter-spacing:.05em; text-transform:uppercase; transform:rotate(-2deg); }
.m1-env.is-brouillon .m1-etape { color:#7A6330; } .m1-env.is-transmis .m1-etape { color:#2D5A86; } .m1-env.is-a_corriger .m1-etape { color:#B3361F; } .m1-env.is-valide .m1-etape, .m1-env.is-archive .m1-etape { color:#3D6B4A; }
.m1-env small { color:#66727F; font-size:12.5px; }
.m1-env .is-retard { color:#B3361F; font-weight:700; }
.m1-pieces { display:flex; gap:3px; margin-top:4px; }
.m1-pieces i { width:14px; height:18px; border:1px solid #9AA5B0; background:#fff; }
.m1-pieces i.is-fait { border-color:#2D5A86; background:#C9D8E8; } .m1-pieces i.is-valide { border-color:#3D6B4A; background:#CFE0D2; }
.m1-detail { display:grid; gap:10px; margin-top:14px; padding:16px 18px; border-left:5px solid #212932; background:#FDFCF8; }
.m1-detail h3 { margin:0; font:800 28px/1 "Big Shoulders Display"; }
.m1-detail dl { display:grid; grid-template-columns:auto 1fr; gap:4px 14px; margin:0; font-size:14px; } .m1-detail dt { color:#66727F; } .m1-detail dd { margin:0; }
@media (max-width:767px) { .m1-page { padding:16px 12px 90px; } .m1-rangee { grid-template-columns:1fr; } .m1-etiquette { justify-self:start; } }
`;

function Pieces({ c }) {
  return (
    <span className="m1-pieces" aria-hidden="true">
      {Array.from({ length: c.dem }, (_, i) => <i key={i} className={i < c.val ? "is-valide" : i < c.val + c.tra ? "is-fait" : ""} />)}
    </span>
  );
}

function Mur({ p, onOuvrir }) {
  return (
    <div className="m1-page">
      <div className="m1-tete">
        <div>
          <h1>Dossiers clients</h1>
          <p>{pluriel(p.dossiers.length, "client")}, rangés par ce qui les attend. Chaque enveloppe qui dépasse est une collecte ouverte.</p>
        </div>
        <Filtres p={p} k="m1" />
      </div>
      <section className="m1-mur" aria-label="Le mur des dossiers">
        {NIVEAUX.filter((nv) => p.niveau === "tous" || p.niveau === nv).map((nv) => {
          const ds = p.visibles.filter((d) => d.niveau === nv);
          return (
            <section key={nv} className={`m1-rangee is-${nv}`} aria-labelledby={`m1-r-${nv}`}>
              <h2 id={`m1-r-${nv}`} className="m1-etiquette">{NIVEAU[nv]} <span>{pluriel(ds.length, "dossier")}</span></h2>
              <ul className="m1-cases">
                {ds.map((d) => {
                  const plis = p.collectes.filter((c) => c.client === d.client.id && ouverte(c)).sort((a, b) => a.echeance - b.echeance);
                  const resume = [d.chezClient && `${d.chezClient} chez le client`, d.aValider && `${d.aValider} à valider`, d.aCorriger && `${d.aCorriger} à corriger`].filter(Boolean).join(", ");
                  return (
                    <li key={d.client.id}>
                      <button type="button" className="m1-case" onClick={() => onOuvrir(d.client.id)} aria-label={`${d.client.nom}. ${NIVEAU[d.niveau]}. ${resume || "Aucune collecte ouverte"}${d.pire ? `, ${d.pire} jours de retard` : ""}`}>
                        {plis.length > 0 ? (
                          <span className="m1-plis" aria-hidden="true">
                            {plis.map((c, i) => <span key={c.id} className={`m1-pli is-${c.statut}`} style={{ "--h": i * 6 }} />)}
                          </span>
                        ) : (
                          <span className="m1-calme" aria-hidden="true">{d.client.taches ? pluriel(d.client.taches, "tâche ouverte", "tâches ouvertes") : "Case vide"}</span>
                        )}
                        {d.pire > 0 && <span className="m1-cachet" aria-hidden="true">{d.pire} j</span>}
                        <span className="m1-plaque" aria-hidden="true">
                          <b>{d.client.nom}</b>
                          <small>{resume || `Activité ${ilYa(d.client.activite)}`}</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
                {ds.length === 0 && <li className="m1-vide">Aucun dossier dans cette rangée.</li>}
              </ul>
            </section>
          );
        })}
      </section>
    </div>
  );
}

function Enveloppes({ p, d }) {
  const x = useCollectesClient(p, d.client.id);
  return (
    <>
      <TeteCollectes d={d} x={x} p={p} k="m1" />
      <div className="m1-annees" role="group" aria-label="Année">
        {x.annees.map((a) => <button key={a} type="button" aria-pressed={a === x.annee} onClick={() => x.setAnnee(a)}>{a}</button>)}
      </div>
      <div className="m1-bac">
        <div className="m1-etapes" role="group" aria-label="Étape">
          {Object.entries(x.ETAPES).map(([cle, e]) => (
            <button key={cle} type="button" aria-pressed={x.etape === cle} onClick={() => x.setEtape(cle)}>{e.libelle} {x.deLAnnee.filter(e.garde).length}</button>
          ))}
        </div>
        <ul className="m1-enveloppes">
          {x.lignes.map((c) => (
            <li key={c.id}>
              <button type="button" className={`m1-env is-${c.statut}`} aria-pressed={x.choisie === c.id} onClick={() => x.setChoisie(x.choisie === c.id ? null : c.id)}>
                <b>{c.periode}</b>
                <span className="m1-etape">{ETAPE[c.statut]}</span>
                <Pieces c={c} />
                <small>{c.tra + c.val}/{c.dem} tableaux</small>
                <small className={enRetard(c) ? "is-retard" : ""}>{echeanceTexte(c)}</small>
              </button>
            </li>
          ))}
          {x.lignes.length === 0 && <li>Aucune collecte à cette étape.</li>}
        </ul>
        {x.fiche && (
          <section className="m1-detail" aria-labelledby="m1-d">
            <h3 id="m1-d">{x.fiche.periode}</h3>
            <dl>
              <dt>Étape</dt><dd>{ETAPE[x.fiche.statut]}</dd>
              <dt>Tableaux</dt><dd>{x.fiche.dem} demandés, {x.fiche.tra} transmis, {x.fiche.val} validés</dd>
              <dt>Échéance</dt><dd>{echeanceTexte(x.fiche)}</dd>
              <dt>Relance</dt><dd>{relanceTexte(x.fiche)}</dd>
            </dl>
            <Gestes c={x.fiche} x={x} />
          </section>
        )}
      </div>
      <Message x={x} />
    </>
  );
}

/* ======================================================================== 2 · Le registre */
const css2 = `
.m2 { min-height:100vh; background:#5A1F17; }
.m2-page { position:relative; margin:18px auto 90px; width:min(1280px, calc(100% - 24px)); padding:22px 64px 28px 30px; background:#FDFCF8; box-shadow:0 0 0 8px #5A1F17, 0 24px 40px -20px #000; }
.m2-page::before { content:""; position:absolute; left:0; top:0; bottom:0; width:6px; background:repeating-linear-gradient(#B3361F 0 2px, transparent 2px 6px); opacity:.4; }
.m2-tete { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:12px 20px; padding-bottom:12px; border-bottom:3px double #212932; }
.m2-tete h1 { margin:0; font:800 clamp(36px,4.2vw,54px)/.95 "Big Shoulders Display"; }
.m2-tete p { margin:4px 0 0; color:#66727F; }
.m2-onglets { position:absolute; right:-8px; top:90px; display:grid; gap:4px; }
.m2-onglets button { width:62px; padding:8px 6px; border:0; border-radius:0 4px 4px 0; background:#C7CED5; color:#212932; font:700 14px/1.1 "Big Shoulders Display"; text-align:left; box-shadow:2px 2px 0 rgb(0 0 0 / .25); }
.m2-onglets button span { display:block; font:600 12px "Familjen Grotesk"; }
.m2-onglets button.is-retard { background:#EAD3C3; } .m2-onglets button.is-action { background:#C9D8E8; } .m2-onglets button.is-calme { background:#DCE6DC; }
.m2-onglets button[aria-pressed="true"] { width:74px; background:#212932; color:#F2F0EA; }
.m2-table { width:100%; margin-top:6px; border-collapse:collapse; font-size:14px; font-variant-numeric:tabular-nums; }
.m2-table th { position:sticky; top:58px; z-index:2; padding:10px 8px 6px; border-bottom:2px solid #212932; background:#FDFCF8; color:#66727F; font-size:12.5px; font-weight:600; text-align:left; white-space:nowrap; }
.m2-table th.is-n, .m2-table td.is-n { text-align:right; }
.m2-table th button { padding:0; border:0; background:none; color:inherit; font-weight:600; }
.m2-table th button[aria-pressed="true"] { color:#212932; text-decoration:underline; text-underline-offset:3px; }
.m2-table td { padding:7px 8px; border-bottom:1px solid #C9D8E8; vertical-align:top; }
.m2-table tbody tr { cursor:pointer; } .m2-table tbody tr:hover { background:#F2F0EA; }
.m2-table td:first-child a { color:#212932; font-weight:600; text-decoration:none; } .m2-table td:first-child a:hover { text-decoration:underline; }
.m2-table td small { display:block; color:#66727F; font-size:12px; }
.m2-tampon { display:inline-block; padding:0 6px; border:1.5px solid currentColor; font:700 13px/1.5 "Big Shoulders Display"; letter-spacing:.05em; text-transform:uppercase; white-space:nowrap; }
.m2-tampon.is-retard { color:#B3361F; transform:rotate(-3deg); } .m2-tampon.is-action { color:#2D5A86; } .m2-tampon.is-suivi { color:#66727F; } .m2-tampon.is-calme { color:#3D6B4A; }
.m2-circuit { display:flex; gap:10px; white-space:nowrap; } .m2-circuit span { color:#66727F; } .m2-circuit b { color:#212932; }
.m2-rouge { color:#B3361F; font-weight:700; }
.m2-cartes { display:none; margin:0; padding:0; list-style:none; }
@media (max-width:1023px) {
  .m2-page { padding:18px 16px 22px 22px; } .m2-onglets { position:static; display:flex; flex-wrap:wrap; margin-top:10px; } .m2-onglets button, .m2-onglets button[aria-pressed="true"] { width:auto; border-radius:2px; }
  .m2-table { display:none; } .m2-cartes { display:block; }
  .m2-cartes li { border-bottom:1px solid #C9D8E8; } .m2-cartes button { display:grid; width:100%; gap:4px; padding:10px 2px; border:0; background:none; text-align:left; }
  .m2-cartes b { font-size:15.5px; }
}

.m2-tete2 { display:flex; flex-wrap:wrap; align-items:center; gap:8px 18px; margin:6px 0 12px; }
.m2-annees { display:flex; gap:2px; } .m2-annees button { height:34px; padding:0 14px; border:1px solid #212932; background:none; font:700 18px "Big Shoulders Display"; }
.m2-annees button[aria-pressed="true"] { background:#212932; color:#F2F0EA; }
.m2-cal { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); border-top:2px solid #212932; border-left:1px solid #C9D8E8; }
.m2-mois { position:relative; display:grid; min-height:132px; gap:4px; align-content:start; padding:8px 10px 10px; border:0; border-right:1px solid #C9D8E8; border-bottom:1px solid #C9D8E8; background:none; color:#212932; text-align:left; }
.m2-mois > span:first-child { color:#66727F; font-size:12.5px; font-weight:600; text-transform:capitalize; }
.m2-mois.is-vide { background:repeating-linear-gradient(-45deg, transparent 0 8px, #F2F0EA 8px 9px); color:#8E99A4; font-size:13px; cursor:default; }
.m2-mois.is-futur { background:#FBFAF5; }
button.m2-mois:hover { background:#F2F0EA; } button.m2-mois[aria-pressed="true"] { box-shadow:inset 0 0 0 3px #212932; }
.m2-mois.is-maintenant > span:first-child { color:#212932; } .m2-mois.is-maintenant::after { content:"Ce mois"; position:absolute; right:8px; top:8px; font-size:11.5px; color:#2D5A86; font-weight:700; }
.m2-barre { height:6px; background:#E7E3D8; } .m2-barre i { display:block; height:100%; background:#2D5A86; } .m2-barre i.is-plein { background:#3D6B4A; }
.m2-mois small { color:#66727F; font-size:12.5px; } .m2-mois .m2-rouge { font-size:12.5px; }
.m2-detail { display:grid; gap:10px; margin-top:14px; padding:14px 16px; border:1px solid #212932; background:#F2F0EA; }
.m2-detail h3 { margin:0; font:800 26px/1 "Big Shoulders Display"; }
.m2-detail p { margin:0; }
@media (max-width:767px) { .m2-cal { grid-template-columns:repeat(2,minmax(0,1fr)); } }
@media (min-width:768px) and (max-width:1100px) { .m2-cal { grid-template-columns:repeat(4,minmax(0,1fr)); } }
`;

const COLONNES2 = [
  { cle: "urgence", libelle: "Urgence" },
  { cle: "nom", libelle: "Client" },
  { cle: "retard", libelle: "Retard" },
  { cle: "echeance", libelle: "Prochaine échéance" },
];

function Registre({ p, onOuvrir }) {
  const [tri, setTri] = useState("urgence");
  const lignes = useMemo(() => {
    const l = [...p.visibles];
    if (tri === "nom") l.sort((a, b) => a.client.nom.localeCompare(b.client.nom, "fr"));
    if (tri === "retard") l.sort((a, b) => b.pire - a.pire);
    if (tri === "echeance") l.sort((a, b) => (a.prochaine?.echeance ?? Infinity) - (b.prochaine?.echeance ?? Infinity));
    return l;
  }, [p.visibles, tri]);
  const Tri = ({ cle, children }) => <button type="button" aria-pressed={tri === cle} onClick={() => setTri(cle)}>{children}</button>;
  return (
    <div className="m2-page">
      <div className="m2-tete">
        <div>
          <h1>Le registre des dossiers</h1>
          <p>Une ligne par client, le plus urgent en haut. Les onglets du bord ne gardent qu'un état.</p>
        </div>
        <Filtres p={p} k="m2" sansEtats />
      </div>
      <div className="m2-onglets" role="group" aria-label="État des dossiers">
        {["tous", ...NIVEAUX].map((nv) => (
          <button key={nv} type="button" className={`is-${nv}`} aria-pressed={p.niveau === nv} onClick={() => p.setNiveau(nv)}>
            {nv === "tous" ? "Tous" : NIVEAU[nv]}<span>{p.compte(nv)}</span>
          </button>
        ))}
      </div>
      <table className="m2-table">
        <caption className="sr-only">Dossiers clients, triés par {COLONNES2.find((c) => c.cle === tri).libelle.toLowerCase()}</caption>
        <thead>
          <tr>
            <th scope="col"><Tri cle="nom">Client</Tri></th>
            <th scope="col"><Tri cle="urgence">État</Tri></th>
            <th scope="col">Collectes ouvertes</th>
            <th scope="col" className="is-n"><Tri cle="retard">Retard</Tri></th>
            <th scope="col"><Tri cle="echeance">Prochaine échéance</Tri></th>
            <th scope="col" className="is-n">Tâches</th>
            <th scope="col">Activité</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map((d) => (
            <tr key={d.client.id} onClick={() => onOuvrir(d.client.id)}>
              <td><a href="#" onClick={(e) => (e.preventDefault(), e.stopPropagation(), onOuvrir(d.client.id))}>{d.client.nom}</a><small>{d.client.code} · {d.client.ville}</small></td>
              <td><span className={`m2-tampon is-${d.niveau}`}>{NIVEAU[d.niveau]}</span></td>
              <td>
                {d.ouvertes ? (
                  <span className="m2-circuit">
                    {d.chezClient > 0 && <span><b>{d.chezClient}</b> chez le client</span>}
                    {d.aValider > 0 && <span><b>{d.aValider}</b> à valider</span>}
                    {d.aCorriger > 0 && <span><b>{d.aCorriger}</b> à corriger</span>}
                  </span>
                ) : <span className="m2-circuit"><span>Aucune</span></span>}
              </td>
              <td className="is-n">{d.pire ? <span className="m2-rouge">{d.pire} j</span> : <span style={{ color: "#8E99A4" }}>0</span>}</td>
              <td>{d.prochaine ? <>{dateCourte(d.prochaine.echeance)}<small>{d.prochaine.periode}</small></> : <span style={{ color: "#8E99A4" }}>Aucune</span>}</td>
              <td className="is-n">{d.client.taches}</td>
              <td style={{ color: "#66727F", whiteSpace: "nowrap" }}>{ilYa(d.client.activite)}</td>
            </tr>
          ))}
          {lignes.length === 0 && <tr><td colSpan={7}>Aucun dossier ne correspond.</td></tr>}
        </tbody>
      </table>
      <ul className="m2-cartes">
        {lignes.map((d) => (
          <li key={d.client.id}>
            <button type="button" onClick={() => onOuvrir(d.client.id)}>
              <b>{d.client.nom}</b>
              <span><span className={`m2-tampon is-${d.niveau}`}>{NIVEAU[d.niveau]}</span> {d.pire > 0 && <span className="m2-rouge">{d.pire} j de retard</span>}</span>
              <small style={{ color: "#66727F" }}>{[d.chezClient && `${d.chezClient} chez le client`, d.aValider && `${d.aValider} à valider`, d.aCorriger && `${d.aCorriger} à corriger`].filter(Boolean).join(", ") || "Aucune collecte ouverte"}</small>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Calendrier({ p, d }) {
  const x = useCollectesClient(p, d.client.id);
  return (
    <>
      <TeteCollectes d={d} x={x} p={p} k="m2" />
      <div className="m2-tete2">
        <div className="m2-annees" role="group" aria-label="Année">
          {x.annees.map((a) => <button key={a} type="button" aria-pressed={a === x.annee} onClick={() => x.setAnnee(a)}>{a}</button>)}
        </div>
        <span style={{ color: "#66727F", fontSize: 14 }}>
          {pluriel(x.deLAnnee.length, "collecte")} : {x.deLAnnee.filter((c) => c.statut === "valide" || c.statut === "archive").length} validées, {x.deLAnnee.filter(ouverte).length} ouvertes
        </span>
      </div>
      <ol className="m2-cal" aria-label={`Les douze mois de ${x.annee}`} style={{ margin: 0, padding: 0, listStyle: "none" }}>
        {MOIS_LONG.map((m, i) => {
          const c = x.deLAnnee.find((y) => y.mois === i);
          const maintenant = x.annee === AUJ.getFullYear() && i === AUJ.getMonth();
          const futur = x.annee > AUJ.getFullYear() || (x.annee === AUJ.getFullYear() && i > AUJ.getMonth());
          if (!c) return <li key={m} className={`m2-mois is-vide ${maintenant ? "is-maintenant" : ""}`}><span>{m}</span>{futur ? "Pas encore demandée" : "Pas de collecte"}</li>;
          const a = avancement(c);
          return (
            <li key={m} style={{ display: "contents" }}>
              <button type="button" className={`m2-mois ${maintenant ? "is-maintenant" : ""}`} aria-pressed={x.choisie === c.id} onClick={() => x.setChoisie(x.choisie === c.id ? null : c.id)} aria-label={`${c.periode} : ${ETAPE[c.statut]}, ${c.tra + c.val} sur ${c.dem} tableaux. ${echeanceTexte(c)}`}>
                <span>{m}</span>
                <span className={`m2-tampon is-${c.statut === "transmis" ? "action" : c.statut === "a_corriger" ? "retard" : c.statut === "brouillon" ? "suivi" : "calme"}`} style={{ justifySelf: "start" }}>{ETAPE[c.statut]}</span>
                <span className="m2-barre"><i className={a === 100 ? "is-plein" : ""} style={{ width: `${a ?? 0}%` }} /></span>
                <small>{c.tra + c.val}/{c.dem} tableaux</small>
                {ouverte(c) && <small className={enRetard(c) ? "m2-rouge" : ""}>{echeanceTexte(c)}</small>}
              </button>
            </li>
          );
        })}
      </ol>
      {x.fiche && (
        <section className="m2-detail" aria-labelledby="m2-d">
          <h3 id="m2-d">{x.fiche.periode}</h3>
          <p>{ETAPE[x.fiche.statut]}. {x.fiche.dem} tableaux demandés, {x.fiche.tra} transmis, {x.fiche.val} validés. {echeanceTexte(x.fiche)}. {relanceTexte(x.fiche)}.</p>
          <Gestes c={x.fiche} x={x} />
        </section>
      )}
      <Message x={x} />
    </>
  );
}

/* ======================================================================== 3 · La tournée */
const css3 = `
.m3 { min-height:100vh; background:#E8ECEF; }
.m3-page { display:grid; gap:16px; padding:22px 26px 90px; }
.m3-tete { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:12px 20px; }
.m3-tete h1 { margin:0; font:800 clamp(38px,4.6vw,60px)/.95 "Big Shoulders Display"; }
.m3-tete p { margin:4px 0 0; color:#66727F; max-width:70ch; }
.m3-bacs { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14px; align-items:start; }
.m3-bac { min-width:0; border-top:8px solid var(--b); background:#C7CED5; }
.m3-bac.is-relancer { --b:#B3361F; } .m3-bac.is-examiner { --b:#2D5A86; } .m3-bac.is-suivre { --b:#66727F; }
.m3-bac h2 { display:flex; align-items:baseline; justify-content:space-between; margin:0; padding:10px 14px 6px; font:800 26px/1 "Big Shoulders Display"; }
.m3-bac h2 span { font:600 14px "Familjen Grotesk"; }
.m3-bac > p { margin:0 14px 8px; color:#3A4551; font-size:13.5px; }
.m3-etiquettes { display:grid; gap:8px; margin:0; padding:0 10px 12px; list-style:none; }
.m3-etiq { position:relative; display:grid; width:100%; gap:2px; padding:10px 12px 10px 30px; border:0; background:#FDFCF8; color:#212932; text-align:left; clip-path:polygon(14px 0,100% 0,100% 100%,14px 100%,0 50%); transition:transform 160ms cubic-bezier(.2,0,0,1); }
.m3-etiq::before { content:""; position:absolute; left:12px; top:50%; width:8px; height:8px; margin-top:-4px; border-radius:50%; background:#C7CED5; box-shadow:inset 0 1px 2px rgb(0 0 0 / .4); }
.m3-etiq:hover { transform:translateX(4px); }
.m3-etiq b { font-size:15px; }
.m3-etiq span { font-size:13.5px; } .m3-etiq small { color:#66727F; font-size:12.5px; }
.m3-etiq .is-rouge { color:#B3361F; font-weight:700; }
.m3-vide { padding:6px 4px; color:#3A4551; font-size:13.5px; }
.m3-ajour { padding:12px 14px; background:#FDFCF8; border-left:6px solid #3D6B4A; }
.m3-ajour h2 { display:inline; margin:0 10px 0 0; font:800 22px "Big Shoulders Display"; }
.m3-ajour ul { display:inline; margin:0; padding:0; list-style:none; }
.m3-ajour li { display:inline; } .m3-ajour li + li::before { content:", "; }
.m3-ajour button { padding:0; border:0; background:none; color:#2D5A86; text-decoration:underline; text-underline-offset:3px; }
@media (max-width:1023px) { .m3-bacs { grid-template-columns:1fr; } }

.m3-filtre { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:0 0 10px; }
.m3-filtre button { height:32px; padding:0 12px; border:1px solid #9AA5B0; border-radius:2px; background:#FDFCF8; font-weight:600; font-size:13.5px; }
.m3-filtre button[aria-pressed="true"] { border-color:#212932; background:#212932; color:#F2F0EA; }
.m3-circuits { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.m3-circuit { display:grid; width:100%; grid-template-columns:150px minmax(0,1fr) 190px; align-items:center; gap:14px; padding:10px 14px; border:0; background:#FDFCF8; color:#212932; text-align:left; box-shadow:0 1px 0 #C7CED5; }
.m3-circuit[aria-expanded="true"] { box-shadow:0 0 0 2px #212932; }
.m3-circuit > b { font:800 21px/1 "Big Shoulders Display"; }
.m3-voie { position:relative; display:grid; grid-template-columns:repeat(3,1fr); height:46px; align-items:start; padding-top:4px; }
.m3-voie::before { content:""; position:absolute; left:16%; right:16%; top:13px; height:3px; background:#C7CED5; }
.m3-arret { position:relative; display:grid; grid-template-rows:20px auto; justify-items:center; align-items:center; gap:3px; color:#8E99A4; font-size:12px; }
.m3-arret i { width:12px; height:12px; border-radius:50%; background:#C7CED5; }
.m3-arret.is-passe { color:#3A4551; } .m3-arret.is-passe i { background:#3A4551; }
.m3-arret.is-ici { color:#212932; font-weight:700; } .m3-arret.is-ici i { width:18px; height:18px; background:var(--j, #2D5A86); box-shadow:0 0 0 4px #FDFCF8, 0 0 0 6px var(--j, #2D5A86); }
.m3-circuit.is-a_corriger { --j:#B3361F; } .m3-circuit.is-valide, .m3-circuit.is-archive { --j:#3D6B4A; }
.m3-retour { position:absolute; left:17%; right:50%; top:-6px; height:14px; border:2px solid #B3361F; border-bottom:0; border-radius:12px 12px 0 0; }
.m3-cote { display:grid; gap:2px; font-size:13px; text-align:right; } .m3-cote .is-rouge { color:#B3361F; font-weight:700; }
.m3-detail { display:grid; gap:10px; margin:-4px 0 4px; padding:12px 14px 14px; border-left:5px solid #212932; background:#F2F0EA; }
.m3-detail p { margin:0; }
@media (max-width:767px) { .m3-page { padding:16px 12px 90px; } .m3-circuit { grid-template-columns:1fr; } .m3-cote { text-align:left; } }
`;

function Tournee({ p, onOuvrir }) {
  const ouvertes = p.collectes.filter(ouverte);
  const visibles = new Set(p.visibles.map((d) => d.client.id));
  const BACS = [
    { cle: "relancer", titre: "À relancer", aide: "En retard chez le client ou à corriger : un rappel à envoyer.", garde: (c) => geste(c) === "Relancer" },
    { cle: "examiner", titre: "À examiner", aide: "Le client a transmis : ses tableaux attendent votre validation.", garde: (c) => geste(c) === "Examiner" },
    { cle: "suivre", titre: "À suivre", aide: "Chez le client, dans les temps.", garde: (c) => geste(c) === "Suivre" },
  ];
  const ajour = p.visibles.filter((d) => d.ouvertes === 0);
  return (
    <div className="m3-page">
      <div className="m3-tete">
        <div>
          <h1>La tournée des dossiers</h1>
          <p>Chaque collecte ouverte, rangée selon le geste qu'elle attend de vous. Un client peut avoir une étiquette dans plusieurs bacs.</p>
        </div>
        <Filtres p={p} k="m3" />
      </div>
      <div className="m3-bacs">
        {BACS.map((b) => {
          const liste = ouvertes.filter((c) => visibles.has(c.client) && b.garde(c)).sort((a, z) => a.echeance - z.echeance);
          return (
            <section key={b.cle} className={`m3-bac is-${b.cle}`} aria-labelledby={`m3-${b.cle}`}>
              <h2 id={`m3-${b.cle}`}>{b.titre}<span>{liste.length}</span></h2>
              <p>{b.aide}</p>
              <ul className="m3-etiquettes">
                {liste.map((c) => {
                  const cl = CLIENTS.find((y) => y.id === c.client);
                  const j = ecart(c.echeance);
                  return (
                    <li key={c.id}>
                      <button type="button" className="m3-etiq" onClick={() => onOuvrir(c.client)}>
                        <b>{cl.nom}</b>
                        <span>{c.periode} · {ETAPE[c.statut]}</span>
                        <small className={j < 0 ? "is-rouge" : ""}>{echeanceTexte(c)}{b.cle === "relancer" ? `. ${relanceTexte(c)}` : ""}</small>
                      </button>
                    </li>
                  );
                })}
                {liste.length === 0 && <li className="m3-vide">Rien dans ce bac.</li>}
              </ul>
            </section>
          );
        })}
      </div>
      <section className="m3-ajour" aria-labelledby="m3-ajour">
        <h2 id="m3-ajour">À jour</h2>
        {ajour.length ? (
          <ul>{ajour.map((d) => <li key={d.client.id}><button type="button" onClick={() => onOuvrir(d.client.id)}>{d.client.nom}</button></li>)}</ul>
        ) : "Aucun dossier sans collecte ouverte."}
      </section>
    </div>
  );
}

function Circuits({ p, d }) {
  const x = useCollectesClient(p, d.client.id);
  const ARRETS = ["Chez le client", "Transmise", "Validée"];
  const ici = (c) => (c.statut === "brouillon" ? 0 : c.statut === "transmis" ? 1 : c.statut === "a_corriger" ? 0 : 2);
  return (
    <>
      <TeteCollectes d={d} x={x} p={p} k="m3" />
      <div className="m3-filtre">
        <span role="group" aria-label="Année" style={{ display: "contents" }}>
          {x.annees.map((a) => <button key={a} type="button" aria-pressed={a === x.annee} onClick={() => x.setAnnee(a)}>{a}</button>)}
        </span>
        <span style={{ width: 1, height: 24, margin: "0 6px", background: "#9AA5B0" }} />
        <span role="group" aria-label="Étape" style={{ display: "contents" }}>
          {Object.entries(x.ETAPES).map(([cle, e]) => (
            <button key={cle} type="button" aria-pressed={x.etape === cle} onClick={() => x.setEtape(cle)}>{e.libelle} {x.deLAnnee.filter(e.garde).length}</button>
          ))}
        </span>
      </div>
      <ul className="m3-circuits">
        {x.lignes.map((c) => (
          <li key={c.id}>
            <button type="button" className={`m3-circuit is-${c.statut}`} aria-expanded={x.choisie === c.id} onClick={() => x.setChoisie(x.choisie === c.id ? null : c.id)} aria-label={`${c.periode} : ${ETAPE[c.statut]}. ${echeanceTexte(c)}`}>
              <b>{c.periode}</b>
              <span className="m3-voie" aria-hidden="true">
                {c.statut === "a_corriger" && <span className="m3-retour" title="Renvoyée au client" />}
                {ARRETS.map((a, i) => (
                  <span key={a} className={`m3-arret ${i < ici(c) ? "is-passe" : i === ici(c) ? "is-ici" : ""}`}>
                    <i />
                    {i === ici(c) && c.statut === "a_corriger" ? "Renvoyée à corriger" : a}
                  </span>
                ))}
              </span>
              <span className="m3-cote">
                <span>{c.tra + c.val}/{c.dem} tableaux</span>
                <span className={enRetard(c) ? "is-rouge" : ""}>{echeanceTexte(c)}</span>
              </span>
            </button>
            {x.choisie === c.id && (
              <div className="m3-detail">
                <p>{c.dem} tableaux demandés, {c.tra} transmis, {c.val} validés. {relanceTexte(c)}.</p>
                <Gestes c={c} x={x} />
              </div>
            )}
          </li>
        ))}
        {x.lignes.length === 0 && <li>Aucune collecte à cette étape.</li>}
      </ul>
      <Message x={x} />
    </>
  );
}

/* ---------------------------------------------------------------- Filtres communs et assemblage */
function Filtres({ p, k, sansEtats }) {
  return (
    <div className="m-filtres" role="search">
      <label className="sr-only" htmlFor={`${k}-q`}>Chercher un client</label>
      <input id={`${k}-q`} type="search" value={p.cherche} onChange={(e) => p.setCherche(e.target.value)} placeholder="Chercher un client, un code, une ville" />
      {!sansEtats && (
        <select aria-label="État des dossiers" value={p.niveau} onChange={(e) => p.setNiveau(e.target.value)}>
          <option value="tous">Tous les états ({p.compte("tous")})</option>
          {NIVEAUX.map((nv) => <option key={nv} value={nv}>{NIVEAU[nv]} ({p.compte(nv)})</option>)}
        </select>
      )}
    </div>
  );
}

const cssCommun = `
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
.m1, .m2, .m3 { color:#212932; font:15px/1.45 "Familjen Grotesk", sans-serif; }
:where(.m1, .m2, .m3) :where(button, input, select, a) { font:inherit; color:inherit; }
:where(.m1, .m2, .m3) button { cursor:pointer; }
:where(.m1, .m2, .m3) :focus-visible { outline:3px solid #2D5A86; outline-offset:2px; }
.m-filtres { display:flex; flex:0 1 460px; flex-wrap:wrap; gap:6px; }
.m-filtres input { flex:1 1 260px; min-width:0; height:36px; padding:0 12px; border:0; border-radius:2px; background:#0E1216; color:#fff !important; font:600 15px "Big Shoulders Display" !important; letter-spacing:.06em; text-transform:uppercase; }
.m-filtres input::placeholder { color:#8D98A3; }
.m-filtres select { height:36px; padding:0 8px; border:1px solid #9AA5B0; border-radius:2px; background:#F2F0EA; }
.m-bouton { height:36px; padding:0 14px; border:1px solid #212932; border-radius:2px; background:none; font-weight:600 !important; }
.m-bouton.is-encre { background:#212932; color:#F2F0EA !important; }
.m-bouton:disabled { opacity:.55; cursor:default; }
.m-gestes { display:flex; flex-wrap:wrap; gap:6px; }
.m-message { position:fixed; left:50%; bottom:64px; z-index:50; margin:0; padding:10px 16px; background:#212932; color:#F2F0EA; transform:translateX(-50%); }
.m-message:empty { display:none; }
.kb { position:sticky; top:0; z-index:30; display:flex; align-items:center; gap:12px; height:58px; padding:0 18px; background:#212932; color:#E8ECEF; box-shadow:0 3px 0 #66727F; }
.kb-poignee { display:grid; width:42px; height:30px; flex:none; place-items:center; border-radius:4px; background:linear-gradient(#56626F,#3A4551); }
.kb-poignee span { width:20px; height:5px; border-radius:3px; background:#C7CED5; }
.kb-porte { display:flex; min-width:0; align-items:stretch; border:2px solid #8E99A4; border-radius:3px; background:linear-gradient(#A8B2BC,#7F8A96); }
.kb-porte a, .kb-porte button { display:flex; align-items:center; padding:0 10px; border:0; background:none; color:#1B2229 !important; font:600 13px "Familjen Grotesk"; text-decoration:none; cursor:pointer; }
.kb-porte b { margin:3px 4px 3px 0; padding:2px 12px; overflow:hidden; background:#F2F0EA; color:#212932; font:700 20px/1.2 "Big Shoulders Display"; text-overflow:ellipsis; white-space:nowrap; }
.kb-ruban { flex:1; max-width:400px; margin-left:auto; padding:7px 14px; background:#0E1216; color:#8D98A3; font:600 15px "Big Shoulders Display"; letter-spacing:.08em; text-transform:uppercase; white-space:nowrap; overflow:hidden; }
.kb-outils { display:flex; align-items:center; gap:10px; font-size:13.5px; }
.kb-outils i { font-style:normal; } .kb-outils b { margin-left:5px; padding:0 5px; background:#B3361F; }
.kb-outils em { display:grid; width:32px; height:32px; place-items:center; border:2px solid #D8B878; color:#D8B878; font:800 15px "Big Shoulders Display"; font-style:normal; transform:rotate(-4deg); }
@media (max-width:767px) { .kb-ruban, .kb-outils i { display:none; } }

/* La case du client (cadre retenu), simplifiée. */
.mc { display:grid; gap:0; padding:18px 26px 90px; }
.mc-plaque { position:relative; padding:14px 18px 12px; background:#F2F0EA; box-shadow:inset 0 0 0 2px #C7CED5; }
.mc-plaque h1 { margin:0; font:800 clamp(32px,4vw,48px)/1 "Big Shoulders Display"; }
.mc-plaque p { display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin:4px 0 0; color:#66727F; font-size:14px; }
.mc-retour { float:right; padding:4px 8px; border:0; background:none; color:#2D5A86; text-decoration:underline; text-underline-offset:3px; }
.mc-cachet { padding:0 6px; border:2px solid #B3361F; color:#B3361F; font:800 15px "Big Shoulders Display"; transform:rotate(-3deg); }
.mc-boites { display:flex; gap:4px; padding:10px 0 0; overflow-x:auto; }
.mc-boites a { display:grid; flex:none; padding:8px 14px 6px; border-radius:3px 3px 0 0; background:#9AA5B0; color:#212932; font:700 17px/1.1 "Big Shoulders Display"; text-decoration:none; }
.mc-boites a small { font:600 12px "Familjen Grotesk"; color:#B3361F; }
.mc-boites a[aria-current="page"] { background:#FDFCF8; }
.mc-ouverte { display:grid; gap:12px; padding:18px; background:#FDFCF8; box-shadow:0 14px 26px -20px #212932; }
.m1-tete, .m2-tete-c, .m3-tete-c { }
.mc-ouverte [class$="-tete"] { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:10px 20px; padding:0; border:0; }
.mc-ouverte [class$="-tete"] h2 { margin:0; font:800 30px/1 "Big Shoulders Display"; }
.mc-ouverte [class$="-tete"] p { margin:2px 0 0; color:#66727F; }
@media (max-width:767px) { .mc { padding:12px 10px 90px; } .mc-ouverte { padding:14px 12px; } }
`;

const DIRECTIONS = [
  { id: "1", nom: "1 · Le mur des cases", css: css1, k: "m1", Liste: Mur, Section: Enveloppes },
  { id: "2", nom: "2 · Le registre", css: css2, k: "m2", Liste: Registre, Section: Calendrier },
  { id: "3", nom: "3 · La tournée", css: css3, k: "m3", Liste: Tournee, Section: Circuits },
];

function Direction({ D, client, setClient }) {
  const p = usePortefeuille();
  const d = client ? p.dossiers.find((y) => y.client.id === client) : null;
  return (
    <div className={D.k}>
      <style>{D.css}</style>
      <Barre client={d?.client} onPortefeuille={() => setClient(null)} />
      {d ? (
        <CaseClient d={d} onPortefeuille={() => setClient(null)}>
          <D.Section p={p} d={d} key={d.client.id} />
        </CaseClient>
      ) : (
        <D.Liste p={p} onOuvrir={(id) => (setClient(id), window.scrollTo(0, 0))} />
      )}
    </div>
  );
}

function App() {
  const q = new URLSearchParams(location.search);
  const [id, setId] = useState(() => q.get("d") ?? "1");
  const [client, setClient] = useState(() => q.get("c"));
  const D = DIRECTIONS.find((d) => d.id === id) ?? DIRECTIONS[0];
  useEffect(() => history.replaceState(null, "", `?d=${id}${client ? `&c=${client}` : ""}`), [id, client]);
  const bouton = (actif) => ({ height: 30, padding: "0 12px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer" });
  return (
    <>
      <style>{cssCommun}</style>
      <Direction key={D.id} D={D} client={client} setClient={setClient} />
      <nav aria-label="Directions" style={{ position: "fixed", left: 12, bottom: 12, zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .35)", font: "13px system-ui" }}>
        {DIRECTIONS.map((d) => (
          <button key={d.id} onClick={() => (setId(d.id), window.scrollTo(0, 0))} aria-current={d.id === id ? "page" : undefined} style={bouton(d.id === id)}>{d.nom}</button>
        ))}
        <span style={{ width: 1, background: "#444", margin: "4px 4px" }} />
        <button onClick={() => setClient(null)} aria-pressed={!client} style={bouton(!client)}>Liste des dossiers</button>
        <button onClick={() => setClient("atl")} aria-pressed={client === "atl"} style={bouton(client === "atl")}>Collectes d'Atlas Conseil</button>
      </nav>
    </>
  );
}

createRoot(document.getElementById("app")).render(<App />);
