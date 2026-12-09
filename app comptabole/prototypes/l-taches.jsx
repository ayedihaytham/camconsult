// Maquettes (non livrées) : trois directions pour « Mes tâches » (/taches), dans le langage du casier de tri (acier, kraft, papier,
// cachet rouge ; Big Shoulders Display et Familjen Grotesk). Rien de l'ancien écran : ni colonnes Kanban à cartes blanches, ni tableau
// partagé, ni Gantt à barres. Données de démonstration ; aucune requête.
// Règles réelles respectées : trois statuts seulement (à faire, en cours, terminé) ; pas de priorité, pas d'échéance, pas de pourcentage.
// Les dates prévues (début, fin) sont facultatives et ne rendent jamais une tâche « en retard ». Les tâches venues d'une société sont en
// lecture seule pour le cabinet. Les dates d'activité sont la création, la dernière modification et la fin.
import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

/* ---------------------------------------------------------------- Données de démonstration */
const AUJ = new Date(2026, 11, 8);
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOURS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const decaler = (j) => new Date(AUJ.getFullYear(), AUJ.getMonth(), AUJ.getDate() + j);
const dateCourte = (d) => `${d.getDate()} ${MOIS[d.getMonth()]}`;
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const ilYa = (j) => (j === 0 ? "aujourd'hui" : j === -1 ? "hier" : `il y a ${-j} jours`);

const GENS = {
  sa: { nom: "Salma Trabelsi", court: "Salma T.", initiales: "ST", enLigne: true },
  ma: { nom: "Mohamed Ayedi", court: "Mohamed A.", initiales: "MA", enLigne: true },
  yo: { nom: "Youssef Ben Ali", court: "Youssef B.", initiales: "YB", enLigne: false },
  in: { nom: "Ines Karoui", court: "Ines K.", initiales: "IK", enLigne: true },
  de: { nom: "Rim Gharbi (déléguée)", court: "Rim G.", initiales: "RG", enLigne: false },
};
const MOI = "sa";
const MODULE = { collectes: "Collecte de pièces", structuration: "Structuration", messagerie: "Messagerie" };
const STATUT = { a_faire: "À faire", en_cours: "En cours", termine: "Terminé" };

// cree / maj / fin : jours relatifs à aujourd'hui ; debut / finPrevue : dates prévues facultatives (jours relatifs).
const TACHES0 = [
  { id: "t1", titre: "Préparer la clôture 2026", client: "Carthage Digital", qui: "sa", statut: "en_cours", cree: -12, maj: -1, debut: -3, finP: 9, module: null, desc: "Rassembler les balances, lettrer les comptes fournisseurs et préparer le dossier de révision." },
  { id: "t2", titre: "Contrôler la déclaration TVA de novembre", client: "Carthage Digital", qui: "sa", statut: "a_faire", cree: -4, maj: -4, debut: 2, finP: 4, module: null, desc: "Rapprocher la TVA collectée des factures de ventes de la collecte de novembre." },
  { id: "t3", titre: "Valider la collecte d'octobre", client: "Medina Textile", qui: "sa", statut: "a_faire", cree: -3, maj: -3, module: "collectes", desc: "Le client a transmis ses tableaux ; vérifier les pièces jointes avant validation." },
  { id: "t4", titre: "Préparer le rapprochement bancaire", client: "Medina Textile", qui: "sa", statut: "en_cours", cree: -9, maj: -2, debut: -1, finP: 1, module: null, desc: "" },
  { id: "t5", titre: "Réviser les comptes fournisseurs", client: "Olive & Co", qui: "sa", statut: "a_faire", cree: -6, maj: -5, module: null, desc: "Trois soldes débiteurs anormaux à expliquer." },
  { id: "t6", titre: "Classer les relevés de septembre", client: "Olive & Co", qui: "sa", statut: "termine", cree: -20, maj: -2, fin: -2, module: "structuration", desc: "" },
  { id: "t7", titre: "Répondre au gérant sur les immobilisations", client: "Atlas Conseil SARL", qui: "sa", statut: "termine", cree: -8, maj: -1, fin: -1, module: "messagerie", desc: "" },
  { id: "t8", titre: "Mettre à jour le dossier permanent", client: "Association El Wafa", qui: "in", statut: "a_faire", cree: -2, maj: -2, debut: 7, finP: 11, module: null, desc: "Nouveaux statuts déposés en novembre." },
  { id: "t9", titre: "Saisir les achats de novembre", client: "Sahara Export", qui: "yo", statut: "en_cours", cree: -5, maj: 0, debut: -2, finP: 2, module: "collectes", desc: "" },
  { id: "t10", titre: "Relancer pour les relevés manquants", client: "Djerba Évasion", qui: "ma", statut: "a_faire", cree: -1, maj: -1, module: "collectes", desc: "Relevés BIAT de juillet et août." },
  { id: "t11", titre: "Rassembler les factures de transport", client: "Sfax Logistique", qui: "de", statut: "en_cours", cree: -4, maj: -1, module: null, origine: "societe", desc: "Tâche interne de la société, confiée à sa déléguée." },
  { id: "t12", titre: "Préparer la paie de décembre", client: "Kairouan Céramique", qui: "in", statut: "termine", cree: -15, maj: -3, fin: -3, module: null, desc: "" },
  { id: "t13", titre: "Contrôler les écritures de stock", client: "Kairouan Céramique", qui: null, statut: "a_faire", cree: -1, maj: -1, module: null, desc: "Personne n'est encore désigné." },
];
const CLIENTS = [...new Set(TACHES0.map((t) => t.client))].sort((a, b) => a.localeCompare(b, "fr"));

/** Ce qui s'est passé en dernier, en mots (dates d'activité réelles, jamais une échéance). */
const activite = (t) => (t.statut === "termine" ? `Terminée ${ilYa(t.fin)}` : t.maj === t.cree ? `Créée ${ilYa(t.cree)}` : `Modifiée ${ilYa(t.maj)}`);
const prevue = (t) => (t.debut == null ? null : t.debut === t.finP ? `Prévue le ${dateCourte(decaler(t.debut))}` : `Prévue du ${dateCourte(decaler(t.debut))} au ${dateCourte(decaler(t.finP))}`);
const suivant = (s) => (s === "a_faire" ? "en_cours" : s === "en_cours" ? "termine" : null);
const GESTE = { en_cours: "Commencer", termine: "Terminer" };

/* ---------------------------------------------------------------- État commun */
function useTaches(role) {
  const [taches, setTaches] = useState(TACHES0);
  const [cherche, setCherche] = useState("");
  const [client, setClient] = useState("tous");
  const [qui, setQui] = useState(role === "admin" ? "tous" : MOI);
  const [choisie, setChoisie] = useState(null);
  const [fiche, setFiche] = useState(null); // { mode: "creer" | "modifier", t }
  const [supprimer, setSupprimer] = useState(null);
  const [bouge, setBouge] = useState(null);
  useEffect(() => setQui(role === "admin" ? "tous" : MOI), [role]);
  const visibles = useMemo(() => {
    const q = norm(cherche.trim());
    return taches.filter(
      (t) =>
        (client === "tous" || t.client === client) &&
        (qui === "tous" || (qui === "personne" ? t.qui === null : t.qui === qui)) &&
        (!q || norm(`${t.titre} ${t.desc} ${t.client} ${t.qui ? GENS[t.qui].nom : ""}`).includes(q)),
    );
  }, [taches, cherche, client, qui]);
  const lecture = (t) => t.origine === "societe";
  const avancer = (t, statut = suivant(t.statut)) => {
    if (!statut || lecture(t)) return;
    setBouge(t.id);
    setTimeout(() => setBouge(null), 450);
    setTaches((ts) => ts.map((x) => (x.id === t.id ? { ...x, statut, maj: 0, fin: statut === "termine" ? 0 : undefined } : x)));
  };
  const enregistrer = (v) => {
    if (fiche?.mode === "modifier") setTaches((ts) => ts.map((x) => (x.id === fiche.t.id ? { ...x, ...v, maj: 0 } : x)));
    else setTaches((ts) => [{ id: `n${ts.length + 1}`, statut: "a_faire", cree: 0, maj: 0, module: null, ...v }, ...ts]);
    setFiche(null);
  };
  const effacer = () => {
    setTaches((ts) => ts.filter((x) => x.id !== supprimer.id));
    if (choisie === supprimer.id) setChoisie(null);
    setSupprimer(null);
  };
  const filtres = (client !== "tous" ? 1 : 0) + (role === "admin" && qui !== "tous" ? 1 : 0);
  const parStatut = (s) => visibles.filter((t) => t.statut === s);
  return { taches, visibles, parStatut, cherche, setCherche, client, setClient, qui, setQui, choisie, setChoisie, fiche, setFiche, supprimer, setSupprimer, bouge, lecture, avancer, enregistrer, effacer, filtres, role,
    vider: () => (setCherche(""), setClient("tous"), setQui(role === "admin" ? "tous" : MOI)) };
}

/* ---------------------------------------------------------------- Pièces communes */
function Barre() {
  return (
    <header className="kb">
      <span className="kb-poignee" aria-hidden="true"><span /></span>
      <nav className="kb-porte" aria-label="Fil d'Ariane">
        <a href="./b-eventail.html">Accueil</a>
        <b aria-current="page">Mes tâches</b>
      </nav>
      <span className="kb-ruban">Piocher un module ou un client  /</span>
      <span className="kb-outils"><i>Courrier <b>3</b></i><em>ST</em></span>
    </header>
  );
}

function Personne({ id, k }) {
  if (!id) return <span className={`${k}-personne is-vide`}>Personne</span>;
  const g = GENS[id];
  return (
    <span className={`${k}-personne`} title={`${g.nom}${g.enLigne ? ", en ligne" : ""}`}>
      <i aria-hidden="true" className={g.enLigne ? "is-allume" : ""} />
      {g.court}
      {g.enLigne && <span className="sr-only">, en ligne</span>}
    </span>
  );
}

/** Filtres communs : recherche, client, et collaborateur pour le responsable. */
function Filtres({ x, k }) {
  return (
    <div className={`${k}-filtres`} role="search">
      <label className="sr-only" htmlFor={`${k}-q`}>Chercher une tâche</label>
      <input id={`${k}-q`} value={x.cherche} onChange={(e) => x.setCherche(e.target.value)} placeholder="Chercher une tâche, un client, une personne" />
      <label className="sr-only" htmlFor={`${k}-c`}>Client</label>
      <select id={`${k}-c`} value={x.client} onChange={(e) => x.setClient(e.target.value)}>
        <option value="tous">Tous les clients</option>
        {CLIENTS.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      {x.role === "admin" && (
        <>
          <label className="sr-only" htmlFor={`${k}-p`}>Collaborateur</label>
          <select id={`${k}-p`} value={x.qui} onChange={(e) => x.setQui(e.target.value)}>
            <option value="tous">Toute l'équipe</option>
            {Object.entries(GENS).filter(([i]) => i !== "de").map(([i, g]) => <option key={i} value={i}>{g.nom}</option>)}
            <option value="personne">Sans personne</option>
          </select>
        </>
      )}
      {(x.filtres > 0 || x.cherche) && <button className={`${k}-vider`} onClick={x.vider}>Tout afficher</button>}
    </div>
  );
}

/** La fiche vierge (création) ou remplie (modification) : le formulaire existant, habillé en fiche bristol. */
function FicheForm({ x }) {
  const t = x.fiche?.t;
  const [v, setV] = useState(() => ({ titre: t?.titre ?? "", client: t?.client ?? CLIENTS[0], qui: t?.qui ?? MOI, desc: t?.desc ?? "", debut: t?.debut ?? null, finP: t?.finP ?? null }));
  if (!x.fiche) return null;
  const versJour = (s) => (s ? Math.round((new Date(s) - AUJ) / 864e5) : null);
  const versDate = (j) => (j == null ? "" : decaler(j).toISOString().slice(0, 10));
  return (
    <div className="ff-voile" onClick={(e) => e.target === e.currentTarget && x.setFiche(null)}>
      <form className="ff" role="dialog" aria-modal="true" aria-labelledby="ff-t" onSubmit={(e) => (e.preventDefault(), v.titre.trim() && x.enregistrer({ ...v, titre: v.titre.trim() }))}>
        <h2 id="ff-t">{x.fiche.mode === "creer" ? "Nouvelle fiche" : "Modifier la fiche"}</h2>
        <label>Ce qu'il faut faire<input autoFocus required value={v.titre} onChange={(e) => setV({ ...v, titre: e.target.value })} /></label>
        <div className="ff-deux">
          <label>Client<select value={v.client} onChange={(e) => setV({ ...v, client: e.target.value })}>{CLIENTS.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Confiée à<select value={v.qui ?? ""} onChange={(e) => setV({ ...v, qui: e.target.value || null })}>
            <option value="">Personne pour l'instant</option>
            {Object.entries(GENS).filter(([i]) => i !== "de").map(([i, g]) => <option key={i} value={i}>{g.nom}</option>)}
          </select></label>
        </div>
        <label>Précisions<textarea rows={3} value={v.desc} onChange={(e) => setV({ ...v, desc: e.target.value })} /></label>
        <fieldset>
          <legend>Dates prévues, facultatives</legend>
          <div className="ff-deux">
            <label>Début prévu<input type="date" value={versDate(v.debut)} onChange={(e) => setV({ ...v, debut: versJour(e.target.value) })} /></label>
            <label>Fin prévue<input type="date" value={versDate(v.finP)} onChange={(e) => setV({ ...v, finP: versJour(e.target.value) })} /></label>
          </div>
        </fieldset>
        <div className="ff-pied">
          <button type="button" onClick={() => x.setFiche(null)}>Annuler</button>
          <button type="submit" className="is-encre">{x.fiche.mode === "creer" ? "Créer la fiche" : "Enregistrer"}</button>
        </div>
      </form>
    </div>
  );
}

function Modales({ x }) {
  return (
    <>
      {x.fiche && <FicheForm key={x.fiche.t?.id ?? "nouvelle"} x={x} />}
      <Supprimer x={x} />
    </>
  );
}

function Supprimer({ x }) {
  if (!x.supprimer) return null;
  return (
    <div className="ff-voile">
      <div className="ff ff--court" role="alertdialog" aria-modal="true" aria-labelledby="sp-t" aria-describedby="sp-d">
        <h2 id="sp-t">Déchirer cette fiche ?</h2>
        <p id="sp-d">« {x.supprimer.titre} » ({x.supprimer.client}) sera supprimée pour toute l'équipe. Ce n'est pas réversible.</p>
        <div className="ff-pied">
          <button autoFocus onClick={() => x.setSupprimer(null)}>Garder</button>
          <button className="is-rouge" onClick={x.effacer}>Supprimer la fiche</button>
        </div>
      </div>
    </div>
  );
}

/** Le détail d'une tâche, commun aux directions (habillé par k). */
function Detail({ t, x, k }) {
  const lecture = x.lecture(t);
  const s = suivant(t.statut);
  return (
    <>
      <p className={`${k}-detail-client`}>{t.client}{t.module && <> · <a href="#">{MODULE[t.module]}</a></>}</p>
      <h2>{t.titre}</h2>
      {t.desc && <p className={`${k}-detail-desc`}>{t.desc}</p>}
      <dl className={`${k}-detail-dl`}>
        <dt>Statut</dt><dd>{STATUT[t.statut]}</dd>
        <dt>Confiée à</dt><dd><Personne id={t.qui} k={k} /></dd>
        <dt>Prévue</dt><dd>{prevue(t)?.replace("Prévue ", "") ?? "Pas de dates prévues"}</dd>
        <dt>Activité</dt><dd>Créée le {dateCourte(decaler(t.cree))}{t.maj !== t.cree && `, modifiée le ${dateCourte(decaler(t.maj))}`}{t.statut === "termine" && `, terminée le ${dateCourte(decaler(t.fin))}`}</dd>
      </dl>
      {lecture ? (
        <p className={`${k}-lecture`}>Tâche interne de la société : le cabinet la suit sans la modifier.</p>
      ) : (
        <div className={`${k}-gestes`}>
          {s && <button className="is-encre" onClick={() => x.avancer(t)}>{GESTE[s]}</button>}
          {t.statut !== "a_faire" && <button onClick={() => x.avancer(t, t.statut === "termine" ? "en_cours" : "a_faire")}>{t.statut === "termine" ? "Rouvrir" : "Remettre à faire"}</button>}
          {x.role === "admin" && <button onClick={() => x.setFiche({ mode: "modifier", t })}>Modifier</button>}
          {x.role === "admin" && <button className="is-rouge" onClick={() => x.setSupprimer(t)}>Supprimer</button>}
        </div>
      )}
    </>
  );
}

/* ================================================================ Direction 1 · La boîte à fiches */
const css1 = `
.l1 { min-height:100vh; background:#DDE2E6; }
.l1-page { display:grid; grid-template-columns:minmax(0,1fr) 400px; gap:22px; max-width:1500px; margin:0 auto; padding:22px clamp(12px,2.4vw,30px) 40px; }
.l1-tete { grid-column:1 / -1; display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:12px 20px; }
.l1-tete h1 { margin:0; font:800 clamp(36px,4.4vw,58px)/.95 "Big Shoulders Display"; }
.l1-tete p { margin:4px 0 0; color:#56626F; }
.l1-nouvelle { height:40px; padding:0 18px; border:0; border-radius:2px; background:#212932; color:#F2F0EA; font-weight:600; }
.l1-filtres { grid-column:1 / -1; }

/* La boîte : un bac d'acier, trois intercalaires kraft, des fiches bristol debout. */
.l1-boite { min-width:0; padding:14px 14px 18px; border-radius:4px; background:linear-gradient(#9AA5B0,#7F8A96); box-shadow:inset 0 0 0 2px #66727F, 0 14px 26px -18px #212932; }
.l1-rayon + .l1-rayon { margin-top:16px; }
.l1-intercalaire { display:flex; align-items:center; gap:10px; width:max-content; max-width:100%; padding:6px 14px 4px; border-radius:6px 6px 0 0; background:#D8B878; color:#2A2010; }
.l1-intercalaire h2 { margin:0; font:800 21px/1 "Big Shoulders Display"; letter-spacing:.04em; }
.l1-intercalaire span { font-size:13px; font-weight:600; }
.l1-rayon.is-termine .l1-intercalaire { background:#BDB7A8; }
.l1-fiches { display:grid; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); gap:8px; margin:0; padding:10px; list-style:none; background:#D8B878; border-radius:0 4px 4px 4px; box-shadow:inset 0 3px 6px rgb(0 0 0 / .18); }
.l1-rayon.is-termine .l1-fiches { background:#BDB7A8; }
.l1-fiche { position:relative; display:flex; width:100%; height:100%; flex-direction:column; gap:4px; padding:10px 12px 10px 16px; border:0; border-top:3px solid #C9D8E8; background:#FDFCF8; color:#212932; text-align:left; box-shadow:0 1px 0 rgb(0 0 0 / .22); transition:transform 160ms, box-shadow 160ms; }
.l1-fiche::before { content:""; position:absolute; left:0; top:-3px; bottom:0; width:4px; background:var(--m); }
.l1-fiche.is-a_faire { --m:#B3361F; } .l1-fiche.is-en_cours { --m:#2D5A86; } .l1-fiche.is-termine { --m:#9AA5B0; color:#56626F; }
.l1-fiche small { color:#56626F; font-size:12px; }
.l1-fiche b { font-size:14.5px; font-weight:600; line-height:1.25; }
.l1-fiche.is-termine b { text-decoration:line-through; text-decoration-color:#9AA5B0; }
.l1-fiche-pied { display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px 10px; margin-top:auto; padding-top:4px; color:#56626F; font-size:12px; }
.l1-fiche:hover { transform:translateY(-3px); box-shadow:0 6px 12px -6px #212932; }
.l1-fiche[aria-pressed="true"] { transform:translateY(-6px); box-shadow:0 0 0 2px #212932, 0 10px 18px -8px #212932; }
.l1-fiche.is-bouge { animation:l1-glisse 450ms ease-out; }
@keyframes l1-glisse { from { transform:translateY(-18px) rotate(-2deg); opacity:.3; } }
.l1-societe { position:absolute; top:6px; right:8px; padding:0 5px; border:1.5px solid #7A6330; color:#7A6330; font:700 11px "Big Shoulders Display"; letter-spacing:.06em; text-transform:uppercase; transform:rotate(-3deg); }
.l1-vide { grid-column:1 / -1; padding:10px 4px; color:#3C2E12; font-size:13.5px; }

/* Le pupitre : la fiche sortie de la boîte, en grand. */
.l1-pupitre { position:sticky; top:76px; align-self:start; min-height:420px; padding:20px 22px; background:#FDFCF8; box-shadow:0 0 0 1px #DED9CC, 0 18px 30px -20px #212932; border-top:6px solid #C9D8E8; }
.l1-pupitre h2 { margin:6px 0 10px; font:800 30px/1 "Big Shoulders Display"; }
.l1-pupitre-vide { display:grid; place-content:center; gap:6px; min-height:380px; color:#56626F; text-align:center; }
.l1-pupitre-vide b { color:#212932; font:800 24px "Big Shoulders Display"; }
.l1-detail-client { margin:0; color:#56626F; font-size:13px; font-weight:600; } .l1-detail-client a { color:#2D5A86; }
.l1-detail-desc { margin:0 0 14px; line-height:1.5; }
.l1-detail-dl { display:grid; grid-template-columns:auto 1fr; gap:6px 14px; margin:0 0 18px; padding:12px 0; border-top:1px solid #DED9CC; border-bottom:1px solid #DED9CC; font-size:13.5px; }
.l1-detail-dl dt { color:#56626F; } .l1-detail-dl dd { margin:0; }
.l1-gestes { display:flex; flex-wrap:wrap; gap:6px; }
@media (max-width:1100px) {
  .l1-page { grid-template-columns:1fr; }
  .l1-pupitre { position:fixed; inset:auto 0 0 0; z-index:35; max-height:72vh; overflow:auto; min-height:0; box-shadow:0 -14px 30px rgb(0 0 0 / .3); }
  .l1-pupitre.is-vide { display:none; }
}
`;

function Direction1({ role }) {
  const x = useTaches(role);
  const t = x.taches.find((y) => y.id === x.choisie);
  const total = x.visibles.length;
  return (
    <div className="l1">
      <style>{css1}</style>
      <Barre />
      <main className="l1-page">
        <div className="l1-tete">
          <div>
            <h1>{role === "admin" ? "Les tâches de l'équipe" : "Mes tâches"}</h1>
            <p>{pluriel(x.parStatut("a_faire").length, "fiche")} à faire, {x.parStatut("en_cours").length} en cours, {pluriel(x.parStatut("termine").length, "terminée")}.</p>
          </div>
          {role === "admin" && <button className="l1-nouvelle" onClick={() => x.setFiche({ mode: "creer" })}>Nouvelle fiche</button>}
        </div>
        <Filtres x={x} k="l1" />
        <section className="l1-boite" aria-label="La boîte à fiches">
          {total === 0 && x.taches.length > 0 && <p className="l1-vide">Aucune fiche ne correspond à ces filtres.</p>}
          {["en_cours", "a_faire", "termine"].map((s) => (
            <section key={s} className={`l1-rayon is-${s}`} aria-labelledby={`l1-${s}`}>
              <div className="l1-intercalaire"><h2 id={`l1-${s}`}>{STATUT[s]}</h2><span>{x.parStatut(s).length}</span></div>
              <ul className="l1-fiches">
                {x.parStatut(s).map((y) => (
                  <li key={y.id}>
                    <button className={`l1-fiche is-${y.statut} ${x.bouge === y.id ? "is-bouge" : ""}`} aria-pressed={x.choisie === y.id} onClick={() => x.setChoisie(x.choisie === y.id ? null : y.id)}>
                      {x.lecture(y) && <span className="l1-societe">Société</span>}
                      <small>{y.client}</small>
                      <b>{y.titre}</b>
                      <span className="l1-fiche-pied">
                        {role === "admin" && <Personne id={y.qui} k="l1" />}
                        <span>{prevue(y) ?? activite(y)}</span>
                      </span>
                    </button>
                  </li>
                ))}
                {x.parStatut(s).length === 0 && <li className="l1-vide">{s === "en_cours" ? "Rien en cours : sortez une fiche « À faire » et commencez-la." : s === "a_faire" ? "Plus rien à faire ici." : "Aucune fiche terminée."}</li>}
              </ul>
            </section>
          ))}
        </section>
        <aside className={`l1-pupitre ${t ? "" : "is-vide"}`} aria-label="La fiche sortie">
          {t ? <Detail t={t} x={x} k="l1" /> : (
            <div className="l1-pupitre-vide"><b>Sortez une fiche</b><span>Choisissez une fiche dans la boîte pour la lire et la faire avancer.</span></div>
          )}
        </aside>
      </main>
      <Modales x={x} />
    </div>
  );
}

/* ================================================================ Direction 2 · Le tableau de service */
const css2 = `
.l2 { min-height:100vh; background:#2E3843; color:#E8ECEF; }
.l2-page { max-width:1560px; margin:0 auto; padding:20px clamp(10px,2vw,26px) 40px; }
.l2-tete { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:12px 20px; margin-bottom:12px; }
.l2-tete h1 { margin:0; font:800 clamp(34px,4vw,54px)/.95 "Big Shoulders Display"; color:#F2F0EA; }
.l2-tete p { margin:4px 0 0; color:#C7CED5; }
.l2-nouvelle { height:40px; padding:0 16px; border:0; border-radius:2px; background:#D8B878; color:#2A2010; font-weight:700; }
.l2 select { color:#212932; }
.l2-vider { color:#F2F0EA; border-color:#9AA5B0 !important; }

/* La semaine : les tâches planifiées, en bandes de ruban sur sept jours. */
.l2-semaine { margin:14px 0; padding:12px 14px 14px; border-radius:4px; background:#F2F0EA; color:#212932; }
.l2-semaine-tete { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px; }
.l2-semaine h2 { margin:0; font:800 22px/1 "Big Shoulders Display"; letter-spacing:.03em; }
.l2-semaine-tete div { display:flex; gap:4px; }
.l2-semaine-tete button { height:30px; padding:0 10px; border:1px solid #9AA5B0; border-radius:2px; background:#fff; font-size:13px; }
.l2-jours { display:grid; grid-template-columns:200px repeat(7,minmax(0,1fr)); align-items:stretch; font-size:12.5px; }
.l2-jours > span { padding:4px 6px; border-bottom:2px solid #212932; color:#56626F; font-weight:600; }
.l2-jours > span.is-auj { color:#B3361F; box-shadow:inset 0 -3px 0 #B3361F; }
.l2-jours > span.is-we { background:#E7E3D8; }
.l2-ligne { display:contents; }
.l2-ligne > b { padding:6px 6px; border-bottom:1px solid #DED9CC; overflow:hidden; font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
.l2-piste { position:relative; grid-column:2 / -1; border-bottom:1px solid #DED9CC; background:repeating-linear-gradient(90deg,transparent 0 calc(100% / 7 - 1px),#E7E3D8 calc(100% / 7 - 1px) calc(100% / 7)); }
.l2-ruban { position:absolute; top:5px; bottom:5px; display:flex; align-items:center; padding:0 8px; border:0; background:var(--r); color:#fff; font:700 13px "Big Shoulders Display"; letter-spacing:.05em; text-transform:uppercase; white-space:nowrap; overflow:hidden; }
.l2-ruban.is-a_faire { --r:#B3361F; } .l2-ruban.is-en_cours { --r:#2D5A86; } .l2-ruban.is-termine { --r:#9AA5B0; }
.l2-ruban.is-coupe-g { clip-path:polygon(8px 0,100% 0,100% 100%,8px 100%,0 50%); padding-left:14px; }
.l2-ruban.is-coupe-d { clip-path:polygon(0 0,calc(100% - 8px) 0,100% 50%,calc(100% - 8px) 100%,0 100%); }
.l2-sans { margin:8px 0 0; color:#56626F; font-size:12.5px; }

/* Le tableau : une rangée par personne (ou par client), trois casiers par rangée. */
.l2-tableau { display:grid; grid-template-columns:190px repeat(3,minmax(0,1fr)); gap:6px; }
.l2-col { padding:8px 10px; background:#212932; font:800 18px "Big Shoulders Display"; letter-spacing:.06em; text-transform:uppercase; }
.l2-col span { margin-left:6px; color:#D8B878; font-size:15px; }
.l2-rangee-nom { display:flex; flex-direction:column; justify-content:center; gap:2px; padding:10px 12px; background:#3A4551; }
.l2-rangee-nom b { color:#F2F0EA; font-size:14.5px; }
.l2-rangee-nom small { color:#C7CED5; font-size:12px; }
.l2-casier { display:flex; min-height:88px; flex-wrap:wrap; align-content:flex-start; gap:6px; padding:8px; border-radius:2px; background:linear-gradient(#27303A,#3B4652); box-shadow:inset 0 6px 10px rgb(0 0 0 / .45); }
.l2-ticket { position:relative; display:flex; max-width:100%; flex:1 1 190px; flex-direction:column; gap:3px; padding:8px 10px 8px 12px; border:0; background:#FDFCF8; color:#212932; text-align:left; clip-path:polygon(0 0,100% 0,100% 100%,0 100%,0 62%,5px 56%,0 50%); }
.l2-ticket::after { content:""; position:absolute; left:0; top:0; bottom:0; width:4px; background:var(--m); }
.l2-ticket.is-a_faire { --m:#B3361F; } .l2-ticket.is-en_cours { --m:#2D5A86; } .l2-ticket.is-termine { --m:#9AA5B0; background:#D3CEC1; }
.l2-ticket small { color:#56626F; font-size:12px; }
.l2-ticket b { font-size:13.5px; font-weight:600; line-height:1.25; }
.l2-ticket[aria-expanded="true"] { outline:3px solid #D8B878; }
.l2-ticket.is-bouge { animation:l2-pose 450ms ease-out; }
@keyframes l2-pose { from { transform:scale(.92); opacity:.4; } }
.l2-ticket em { align-self:flex-start; padding:0 5px; border:1.5px solid #7A6330; color:#7A6330; font:700 11px "Big Shoulders Display"; font-style:normal; letter-spacing:.06em; text-transform:uppercase; }
.l2-tiroir { grid-column:1 / -1; display:grid; grid-template-columns:minmax(0,1fr) auto; gap:10px 24px; padding:16px 18px; background:#F2F0EA; color:#212932; border-top:4px solid #D8B878; animation:l2-sort 200ms ease-out; }
@keyframes l2-sort { from { transform:translateY(-6px); opacity:0; } }
.l2-tiroir h2 { margin:4px 0 8px; font:800 28px/1 "Big Shoulders Display"; }
.l2-detail-client { margin:0; color:#56626F; font-size:13px; font-weight:600; } .l2-detail-client a { color:#2D5A86; }
.l2-detail-desc { margin:0 0 10px; }
.l2-detail-dl { display:grid; grid-template-columns:auto 1fr; gap:4px 14px; margin:0; font-size:13.5px; } .l2-detail-dl dt { color:#56626F; } .l2-detail-dl dd { margin:0; }
.l2-gestes { display:flex; flex-wrap:wrap; align-content:flex-start; gap:6px; }
.l2-gestes button.is-rouge { margin-left:0 !important; }
.l2-fermer { grid-column:1 / -1; justify-self:start; height:30px; padding:0 10px; border:0; background:none; text-decoration:underline; text-underline-offset:4px; }
.l2-vide { grid-column:1 / -1; padding:16px; background:#3A4551; }
@media (max-width:1023px) {
  .l2-tableau { grid-template-columns:1fr; }
  .l2-col { display:none; }
  .l2-casier::before { content:attr(data-statut); flex-basis:100%; color:#D8B878; font:800 15px "Big Shoulders Display"; letter-spacing:.06em; text-transform:uppercase; }
  .l2-jours { grid-template-columns:110px repeat(7,minmax(0,1fr)); font-size:11.5px; }
  .l2-tiroir { grid-template-columns:1fr; }
}
`;

function Direction2({ role }) {
  const x = useTaches(role);
  const [decal, setDecal] = useState(0);
  // Rangées : une par personne pour le responsable, une par client pour le collaborateur.
  const rangees = role === "admin"
    ? [...Object.keys(GENS).filter((g) => x.visibles.some((t) => t.qui === g)), ...(x.visibles.some((t) => t.qui === null) ? [null] : [])].map((g) => ({ cle: g ?? "personne", nom: g ? GENS[g].nom : "Sans personne", sous: g ? (GENS[g].enLigne ? "En ligne" : "Hors ligne") : "À confier", taches: x.visibles.filter((t) => t.qui === g) }))
    : CLIENTS.filter((c) => x.visibles.some((t) => t.client === c)).map((c) => ({ cle: c, nom: c, sous: pluriel(x.visibles.filter((t) => t.client === c && t.statut !== "termine").length, "tâche ouverte", "tâches ouvertes"), taches: x.visibles.filter((t) => t.client === c) }));
  // Semaine du lundi au dimanche.
  const lundi = (1 - AUJ.getDay() + 7) % 7 - 7 + decal * 7;
  const jours = Array.from({ length: 7 }, (_, i) => lundi + i);
  const planifiees = x.visibles.filter((t) => t.debut != null && t.finP >= jours[0] && t.debut <= jours[6]);
  const sansDate = x.visibles.filter((t) => t.debut == null && t.statut !== "termine").length;
  const ouverte = x.visibles.find((t) => t.id === x.choisie);
  return (
    <div className="l2">
      <style>{css2}</style>
      <Barre />
      <main className="l2-page">
        <div className="l2-tete">
          <div>
            <h1>{role === "admin" ? "Le tableau de service" : "Mes tâches"}</h1>
            <p>{role === "admin" ? "Qui fait quoi, par personne." : "Ce qui m'est confié, par client."} {x.parStatut("en_cours").length} en cours, {x.parStatut("a_faire").length} à faire.</p>
          </div>
          {role === "admin" && <button className="l2-nouvelle" onClick={() => x.setFiche({ mode: "creer" })}>Nouvelle tâche</button>}
        </div>
        <Filtres x={x} k="l2" />

        <section className="l2-semaine" aria-labelledby="l2-sem">
          <div className="l2-semaine-tete">
            <h2 id="l2-sem">Semaine du {dateCourte(decaler(jours[0]))} au {dateCourte(decaler(jours[6]))}</h2>
            <div>
              <button onClick={() => setDecal(decal - 1)}>Semaine précédente</button>
              <button onClick={() => setDecal(0)} disabled={decal === 0}>Cette semaine</button>
              <button onClick={() => setDecal(decal + 1)}>Semaine suivante</button>
            </div>
          </div>
          <div className="l2-jours">
            <span>Tâche prévue</span>
            {jours.map((j) => { const d = decaler(j); return <span key={j} className={`${j === 0 ? "is-auj" : ""} ${d.getDay() % 6 === 0 ? "is-we" : ""}`}>{JOURS[d.getDay()]} {d.getDate()}</span>; })}
            {planifiees.map((t) => {
              const de = Math.max(t.debut, jours[0]), a = Math.min(t.finP, jours[6]);
              return (
                <div className="l2-ligne" key={t.id}>
                  <b title={t.titre}>{t.client}</b>
                  <div className="l2-piste">
                    <button className={`l2-ruban is-${t.statut} ${t.debut < jours[0] ? "is-coupe-g" : ""} ${t.finP > jours[6] ? "is-coupe-d" : ""}`} style={{ left: `calc(${((de - jours[0]) / 7) * 100}% + 2px)`, width: `calc(${((a - de + 1) / 7) * 100}% - 4px)` }} onClick={() => x.setChoisie(t.id)} title={`${t.titre} · ${prevue(t)} · ${STATUT[t.statut]}`}>
                      {t.titre}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {planifiees.length === 0 && <p className="l2-sans">Aucune tâche prévue cette semaine.</p>}
          {sansDate > 0 && <p className="l2-sans">{pluriel(sansDate, "tâche ouverte n'a", "tâches ouvertes n'ont")} pas de dates prévues : elles restent dans le tableau ci-dessous.</p>}
        </section>

        <div className="l2-tableau">
          <span className="l2-col" aria-hidden="true" />
          {["a_faire", "en_cours", "termine"].map((s) => <span key={s} className="l2-col">{STATUT[s]}<span>{x.parStatut(s).length}</span></span>)}
          {rangees.length === 0 && <p className="l2-vide">Aucune tâche ne correspond à ces filtres.</p>}
          {rangees.map((r) => (
            <RangeeService key={r.cle} r={r} x={x} role={role} ouverte={ouverte} />
          ))}
        </div>
      </main>
      <Modales x={x} />
    </div>
  );
}

function RangeeService({ r, x, role, ouverte }) {
  const dedans = ouverte && r.taches.some((t) => t.id === ouverte.id);
  return (
    <>
      <div className="l2-rangee-nom"><b>{r.nom}</b><small>{r.sous}</small></div>
      {["a_faire", "en_cours", "termine"].map((s) => (
        <div key={s} className="l2-casier" data-statut={STATUT[s]} aria-label={`${r.nom} : ${STATUT[s]}`} role="group">
          {r.taches.filter((t) => t.statut === s).map((t) => (
            <button key={t.id} className={`l2-ticket is-${t.statut} ${x.bouge === t.id ? "is-bouge" : ""}`} aria-expanded={x.choisie === t.id} onClick={() => x.setChoisie(x.choisie === t.id ? null : t.id)}>
              <small>{role === "admin" ? t.client : t.module ? MODULE[t.module] : activite(t)}</small>
              <b>{t.titre}</b>
              {x.lecture(t) && <em>Société</em>}
            </button>
          ))}
        </div>
      ))}
      {dedans && (
        <div className="l2-tiroir">
          <div><Detail t={ouverte} x={x} k="l2" /></div>
          <button className="l2-fermer" onClick={() => x.setChoisie(null)}>Refermer</button>
        </div>
      )}
    </>
  );
}

/* ================================================================ Direction 3 · Le cahier du jour */
const css3 = `
.l3 { min-height:100vh; background:#DDE2E6; }
.l3-page { display:grid; grid-template-columns:minmax(0,1fr) 300px; gap:26px; max-width:1360px; margin:0 auto; padding:22px clamp(12px,2.4vw,30px) 40px; }
.l3-cahier { min-width:0; padding:28px clamp(16px,3vw,40px) 34px clamp(30px,5vw,70px); background:#FDFCF8 linear-gradient(90deg,transparent clamp(22px,4vw,54px),#E9B8A8 clamp(22px,4vw,54px) calc(clamp(22px,4vw,54px) + 2px),transparent 0); box-shadow:0 0 0 1px #DED9CC, 0 20px 34px -24px #212932; }
.l3-date { margin:0; color:#B3361F; font:800 15px "Big Shoulders Display"; letter-spacing:.1em; text-transform:uppercase; }
.l3-cahier h1 { margin:2px 0 6px; font:800 clamp(36px,4.4vw,58px)/.95 "Big Shoulders Display"; }
.l3-phrase { margin:0 0 18px; max-width:60ch; font-size:17px; }
.l3-filtres { margin-bottom:22px; }
.l3-filtres input { background:#212932 !important; }

/* Sur la table : ce qui est en cours, en grand. */
.l3-table { margin:0 0 26px; padding:0; list-style:none; }
.l3-table li + li { margin-top:10px; }
.l3-encours { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:4px 16px; align-items:center; padding:14px 16px; border-left:6px solid #2D5A86; background:#C9D8E8; }
.l3-encours small { color:#2D5A86; font-weight:600; font-size:12.5px; }
.l3-encours b { grid-column:1; font:700 22px/1.15 "Big Shoulders Display"; letter-spacing:.01em; }
.l3-encours span { grid-column:1; color:#3A4551; font-size:13px; }
.l3-encours button { grid-column:2; grid-row:1 / span 3; height:38px; padding:0 14px; border:0; border-radius:2px; background:#212932; color:#F2F0EA; font-weight:600; }
.l3-encours.is-bouge, .l3-ligne.is-bouge { animation:l3-encre 500ms ease-out; }
@keyframes l3-encre { from { background:#D8B878; } }
.l3-titre { display:flex; align-items:baseline; gap:10px; margin:0 0 6px; font:800 24px/1 "Big Shoulders Display"; letter-spacing:.02em; }
.l3-titre small { color:#56626F; font:500 13px "Familjen Grotesk"; }

/* Le registre : une ligne réglée par tâche, groupée par client. */
.l3-registre { margin:0 0 26px; padding:0; list-style:none; }
.l3-client { margin:14px 0 2px; color:#56626F; font-size:12.5px; font-weight:700; }
.l3-ligne { display:grid; grid-template-columns:22px minmax(0,1fr) auto; gap:2px 12px; align-items:start; padding:8px 4px 7px; border-bottom:1px solid #C9D8E8; }
.l3-coche { width:20px; height:20px; margin-top:2px; border:2px solid #212932; border-radius:2px; background:#fff; padding:0; }
.l3-coche:hover { background:#C9D8E8; }
.l3-coche:disabled { border-color:#9AA5B0; background:#F2F0EA; }
.l3-ligne button.l3-ouvrir { min-width:0; padding:0; border:0; background:none; color:#212932; font-size:15px; font-weight:600; text-align:left; }
.l3-ligne button.l3-ouvrir:hover { text-decoration:underline; text-underline-offset:4px; }
.l3-ligne small { grid-column:2; color:#56626F; font-size:12.5px; }
.l3-ligne em { grid-column:3; grid-row:1; padding:0 5px; border:1.5px solid #7A6330; color:#7A6330; font:700 11px "Big Shoulders Display"; font-style:normal; letter-spacing:.06em; text-transform:uppercase; }
.l3-fait { position:relative; color:#56626F; }
.l3-fait .l3-ouvrir { color:#56626F !important; text-decoration:line-through; text-decoration-color:#9AA5B0; }
.l3-fait::after { content:"Fait"; position:absolute; right:6px; top:6px; padding:0 6px; border:2px solid #3D6B4A; color:#3D6B4A; font:800 13px "Big Shoulders Display"; letter-spacing:.08em; text-transform:uppercase; transform:rotate(-6deg); }
.l3-detail { grid-column:2 / -1; margin:8px 0 6px; padding:12px 14px; background:#F2F0EA; }
.l3-detail h2 { display:none; }
.l3-detail-client { margin:0 0 4px; color:#56626F; font-size:13px; font-weight:600; } .l3-detail-client a { color:#2D5A86; }
.l3-detail-desc { margin:0 0 8px; }
.l3-detail-dl { display:grid; grid-template-columns:auto 1fr; gap:4px 14px; margin:0 0 12px; font-size:13.5px; } .l3-detail-dl dt { color:#56626F; } .l3-detail-dl dd { margin:0; }
.l3-gestes { display:flex; flex-wrap:wrap; gap:6px; }

/* La marge : la semaine prévue, en éphéméride. */
.l3-marge { position:sticky; top:76px; align-self:start; display:grid; min-width:0; gap:14px; }
.l3-marge > * { min-width:0; }
.l3-nouvelle { height:44px; border:0; border-radius:2px; background:#212932; color:#F2F0EA; font-weight:700; }
.l3-semaine { padding:12px; border-radius:4px; background:linear-gradient(#9AA5B0,#7F8A96); box-shadow:inset 0 0 0 2px #66727F; }
.l3-semaine h2 { margin:0 0 8px; font:800 19px "Big Shoulders Display"; letter-spacing:.04em; }
.l3-semaine ol { display:grid; gap:4px; margin:0; padding:0; list-style:none; }
.l3-jour { display:grid; grid-template-columns:44px 1fr; gap:8px; padding:6px 8px; background:#F2F0EA; }
.l3-jour > b { font:800 22px/1 "Big Shoulders Display"; text-align:center; } .l3-jour > b small { display:block; color:#56626F; font:600 11px "Familjen Grotesk"; }
.l3-jour.is-auj { background:#fff; box-shadow:inset 4px 0 0 #B3361F; }
.l3-jour.is-auj > b { color:#B3361F; }
.l3-jour ul { margin:0; padding:0; list-style:none; font-size:12.5px; }
.l3-jour li { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; } .l3-jour li.is-vide { color:#9AA5B0; }
.l3-jour li::before { content:""; display:inline-block; width:8px; height:8px; margin-right:5px; background:var(--m); }
.l3-jour li.is-a_faire { --m:#B3361F; } .l3-jour li.is-en_cours { --m:#2D5A86; } .l3-jour li.is-termine { --m:#9AA5B0; } .l3-jour li.is-vide::before { display:none; }
.l3-note { margin:0; color:#3A4551; font-size:12.5px; }
@media (max-width:1023px) {
  .l3-page { grid-template-columns:1fr; }
  .l3-marge { position:static; order:-1; }
  .l3-semaine ol { grid-auto-flow:column; grid-auto-columns:minmax(120px,1fr); overflow-x:auto; }
}
`;

function Direction3({ role }) {
  const x = useTaches(role);
  const enCours = x.parStatut("en_cours");
  const aFaire = x.parStatut("a_faire");
  const faites = x.parStatut("termine");
  const parClient = (liste) => CLIENTS.map((c) => [c, liste.filter((t) => t.client === c)]).filter(([, l]) => l.length);
  const jours = Array.from({ length: 7 }, (_, i) => i - 1);
  const jour = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(AUJ);
  return (
    <div className="l3">
      <style>{css3}</style>
      <Barre />
      <main className="l3-page">
        <article className="l3-cahier">
          <p className="l3-date">{jour}</p>
          <h1>{role === "admin" ? "Le cahier de l'équipe" : "Mon cahier"}</h1>
          <p className="l3-phrase">
            {enCours.length ? `${pluriel(enCours.length, "tâche")} sur la table` : "Rien sur la table"}, {pluriel(aFaire.length, "autre")} à faire
            {faites.length ? `, ${pluriel(faites.length, "faite")} récemment` : ""}.
          </p>
          <Filtres x={x} k="l3" />

          <h2 className="l3-titre">Sur la table <small>en cours</small></h2>
          <ul className="l3-table">
            {enCours.map((t) => (
              <li key={t.id}>
                <div className={`l3-encours ${x.bouge === t.id ? "is-bouge" : ""}`}>
                  <small>{t.client}{role === "admin" && <> · <Personne id={t.qui} k="l3" /></>}</small>
                  <b>{t.titre}</b>
                  <span>{prevue(t) ?? activite(t)}{x.lecture(t) && " · tâche de la société, en lecture seule"}</span>
                  {!x.lecture(t) && <button onClick={() => x.avancer(t)}>Terminer</button>}
                </div>
              </li>
            ))}
            {enCours.length === 0 && <li className="l3-note">Cochez une tâche ci-dessous pour la poser sur la table.</li>}
          </ul>

          <h2 className="l3-titre">À faire <small>{pluriel(aFaire.length, "ligne")}, par client</small></h2>
          <Registre groupes={parClient(aFaire)} x={x} role={role} />
          <h2 className="l3-titre">Fait <small>les tâches terminées restent lisibles</small></h2>
          <Registre groupes={parClient(faites)} x={x} role={role} fait />
        </article>

        <aside className="l3-marge">
          {role === "admin" && <button className="l3-nouvelle" onClick={() => x.setFiche({ mode: "creer" })}>Écrire une nouvelle tâche</button>}
          <section className="l3-semaine" aria-labelledby="l3-sem">
            <h2 id="l3-sem">Les jours prévus</h2>
            <ol>
              {jours.map((j) => {
                const d = decaler(j);
                const l = x.visibles.filter((t) => t.debut != null && t.debut <= j && t.finP >= j);
                return (
                  <li key={j} className={`l3-jour ${j === 0 ? "is-auj" : ""}`}>
                    <b>{d.getDate()}<small>{JOURS[d.getDay()]}</small></b>
                    <ul>
                      {l.length ? l.map((t) => <li key={t.id} className={`is-${t.statut}`} title={`${t.titre} · ${STATUT[t.statut]}`}>{t.titre}</li>) : <li className="is-vide">Rien de prévu</li>}
                    </ul>
                  </li>
                );
              })}
            </ol>
          </section>
          <p className="l3-note">Les dates prévues aident à s'organiser ; elles ne rendent jamais une tâche en retard.</p>
        </aside>
      </main>
      <Modales x={x} />
    </div>
  );
}

function Registre({ groupes, x, role, fait }) {
  if (groupes.length === 0) return <p className="l3-note" style={{ marginBottom: 26 }}>{fait ? "Aucune tâche terminée." : "Plus rien à faire : la page est blanche."}</p>;
  return (
    <ul className="l3-registre">
      {groupes.map(([c, l]) => (
        <li key={c}>
          <p className="l3-client">{c}</p>
          <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {l.map((t) => (
              <li key={t.id} className={`l3-ligne ${fait ? "l3-fait" : ""} ${x.bouge === t.id ? "is-bouge" : ""}`}>
                <button className="l3-coche" disabled={x.lecture(t) || fait} onClick={() => x.avancer(t)} aria-label={`Commencer : ${t.titre}`} title={x.lecture(t) ? "Tâche de la société, en lecture seule" : "Commencer"} />
                <button className="l3-ouvrir" aria-expanded={x.choisie === t.id} onClick={() => x.setChoisie(x.choisie === t.id ? null : t.id)}>{t.titre}</button>
                <small>
                  {role === "admin" && <><Personne id={t.qui} k="l3" /> · </>}
                  {prevue(t) ?? activite(t)}{t.module && ` · ${MODULE[t.module]}`}
                </small>
                {x.lecture(t) && <em>Société</em>}
                {x.choisie === t.id && <div className="l3-detail"><Detail t={t} x={x} k="l3" /></div>}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/* ---------------------------------------------------------------- Styles communs */
const cssCommun = `
.l1-filtres, .l2-filtres, .l3-filtres { display:flex; flex-wrap:wrap; gap:6px; }
:where(.l1-filtres, .l2-filtres, .l3-filtres) input { flex:1 1 260px; height:36px; padding:0 12px; border:0; border-radius:2px; background:#0E1216; color:#fff; font:600 15px "Big Shoulders Display"; letter-spacing:.06em; text-transform:uppercase; }
:where(.l1-filtres, .l2-filtres, .l3-filtres) input::placeholder { color:#8D98A3; }
:where(.l1-filtres, .l2-filtres, .l3-filtres) select { height:36px; padding:0 8px; border:1px solid #9AA5B0; border-radius:2px; background:#F2F0EA; }
:where(.l1-vider, .l2-vider, .l3-vider) { height:36px; padding:0 12px; border:1px solid #212932; border-radius:2px; background:none; font-weight:600; }
:where(.l1-gestes, .l2-gestes, .l3-gestes) button { height:34px; padding:0 12px; border:1px solid #212932; border-radius:2px; background:none; font-weight:600; }
:where(.l1-gestes, .l2-gestes, .l3-gestes) button.is-encre { background:#212932; color:#F2F0EA; }
:where(.l1-gestes, .l2-gestes, .l3-gestes) button.is-rouge { margin-left:auto; border-color:#B3361F; color:#B3361F; }
:where(.l1-lecture, .l2-lecture, .l3-lecture) { margin:0; padding:10px 12px; border-left:4px solid #7A6330; background:#F2F0EA; font-size:13.5px; }
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
.l1, .l2, .l3 { color:#212932; font:15px/1.45 "Familjen Grotesk", sans-serif; }
.l2 { color:#E8ECEF; }
:where(.l1, .l2, .l3, .ff-voile) :where(button, input, select, textarea, a) { font:inherit; color:inherit; }
:where(.l1, .l2, .l3, .ff-voile) button { cursor:pointer; }
:where(.l1, .l2, .l3, .ff-voile) :focus-visible { outline:3px solid #2D5A86; outline-offset:2px; }
.l2 :focus-visible { outline-color:#D8B878; }
.kb { position:sticky; top:0; z-index:30; display:flex; align-items:center; gap:12px; height:58px; padding:0 18px; background:#212932; color:#E8ECEF; box-shadow:0 3px 0 #66727F; }
.kb-poignee { display:grid; width:42px; height:30px; flex:none; place-items:center; border-radius:4px; background:linear-gradient(#56626F,#3A4551); }
.kb-poignee span { width:20px; height:5px; border-radius:3px; background:#C7CED5; }
.kb-porte { display:flex; min-width:0; align-items:stretch; border:2px solid #8E99A4; border-radius:3px; background:linear-gradient(#A8B2BC,#7F8A96); }
.kb-porte a { display:flex; align-items:center; padding:0 10px; color:#1B2229 !important; font-size:13px; font-weight:600; text-decoration:none; }
.kb-porte b { margin:3px 4px 3px 0; padding:2px 12px; background:#F2F0EA; color:#212932; font:700 20px/1.2 "Big Shoulders Display"; white-space:nowrap; }
.kb-ruban { flex:1; max-width:400px; margin-left:auto; padding:7px 14px; background:#0E1216; color:#8D98A3; font:600 15px "Big Shoulders Display"; letter-spacing:.08em; text-transform:uppercase; white-space:nowrap; overflow:hidden; }
.kb-outils { display:flex; align-items:center; gap:10px; font-size:13.5px; }
.kb-outils i { font-style:normal; } .kb-outils b { margin-left:5px; padding:0 5px; background:#B3361F; }
.kb-outils em { display:grid; width:32px; height:32px; place-items:center; border:2px solid #D8B878; color:#D8B878; font:800 15px "Big Shoulders Display"; font-style:normal; transform:rotate(-4deg); }
@media (max-width:767px) { .kb-ruban, .kb-outils i { display:none; } }

[class$="-personne"] { display:inline-flex; align-items:center; gap:5px; white-space:nowrap; }
[class$="-personne"] i { width:7px; height:7px; border-radius:50%; background:#9AA5B0; }
[class$="-personne"] i.is-allume { background:#3D8B57; box-shadow:0 0 0 2px rgb(61 139 87 / .25); }
[class$="-personne"].is-vide { color:#B3361F; font-weight:600; }

.ff-voile { position:fixed; inset:0; z-index:60; display:grid; place-items:center; padding:16px; background:rgb(14 18 22 / .55); font:15px/1.45 "Familjen Grotesk", sans-serif; color:#212932; }
.ff { position:relative; display:grid; gap:12px; width:min(560px,100%); max-height:92vh; overflow:auto; padding:22px 24px 20px 30px; border-top:4px solid #C9D8E8; background:#FDFCF8; box-shadow:0 30px 60px rgb(0 0 0 / .4); animation:ff-pose 220ms ease-out; }
.ff::before { content:""; position:absolute; left:0; top:-4px; bottom:0; width:5px; background:#B3361F; }
@keyframes ff-pose { from { transform:translateY(14px) rotate(-1deg); opacity:0; } }
.ff h2 { margin:0; font:800 30px/1 "Big Shoulders Display"; }
.ff p { margin:0; }
.ff label { display:grid; gap:4px; font-size:13px; font-weight:600; }
.ff :where(input, select, textarea) { min-height:38px; padding:6px 10px; border:0; border-bottom:2px solid #212932; background:#F2F0EA; font-weight:400; }
.ff fieldset { margin:0; padding:0; border:0; }
.ff legend { margin-bottom:6px; color:#56626F; font-size:13px; }
.ff-deux { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
.ff-pied { display:flex; justify-content:flex-end; gap:8px; margin-top:4px; }
.ff-pied button { height:38px; padding:0 14px; border:1px solid #212932; border-radius:2px; background:none; font-weight:600; }
.ff-pied .is-encre { background:#212932; color:#F2F0EA; }
.ff-pied .is-rouge { border-color:#B3361F; background:#B3361F; color:#fff; }
@media (max-width:560px) { .ff-deux { grid-template-columns:1fr; } }
@media (prefers-reduced-motion:reduce) { .l1 *, .l2 *, .l3 *, .ff { animation:none !important; transition:none !important; } }
`;

const DIRECTIONS = [
  { id: "1", nom: "1 · La boîte à fiches", C: Direction1 },
  { id: "2", nom: "2 · Le tableau de service", C: Direction2 },
  { id: "3", nom: "3 · Le cahier du jour", C: Direction3 },
];

function App() {
  const q = new URLSearchParams(location.search);
  const [id, setId] = useState(() => q.get("d") ?? "1");
  const [role, setRole] = useState(() => q.get("r") ?? "collab");
  const D = DIRECTIONS.find((d) => d.id === id) ?? DIRECTIONS[0];
  useEffect(() => history.replaceState(null, "", `?d=${id}&r=${role}`), [id, role]);
  const bouton = (actif) => ({ height: 30, padding: "0 12px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer" });
  return (
    <>
      <style>{cssCommun}</style>
      <D.C key={`${D.id}-${role}`} role={role} />
      <nav aria-label="Directions" style={{ position: "fixed", left: 12, bottom: 12, zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .35)", font: "13px system-ui" }}>
        {DIRECTIONS.map((d) => (
          <button key={d.id} onClick={() => (setId(d.id), window.scrollTo(0, 0))} aria-current={d.id === id ? "page" : undefined} style={bouton(d.id === id)}>{d.nom}</button>
        ))}
        <span style={{ width: 1, background: "#444", margin: "4px 4px" }} />
        <button onClick={() => setRole("collab")} aria-pressed={role === "collab"} style={bouton(role === "collab")}>Vu par Salma (collaboratrice)</button>
        <button onClick={() => setRole("admin")} aria-pressed={role === "admin"} style={bouton(role === "admin")}>Vu par le responsable</button>
      </nav>
    </>
  );
}

createRoot(document.getElementById("app")).render(<App />);
