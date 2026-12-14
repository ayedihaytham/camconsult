// Maquette (non livrée) : le Journal d'activité (/journal, administrateurs) refait de zéro sur la table (tapis encre, feuilles
// blanches, Big Shoulders Display et Familjen Grotesk), avec l'en-tête « ligne de compte ». Rien de l'ancien écran : ni barre de titre,
// ni tableau à colonnes triables avec pagination, ni pastilles de couleur, ni liste déroulante d'action, ni menu d'export gris.
// On garde seulement ce qui existe : une entrée a une date-heure, un auteur (nom, ou « Système »), une action (création,
// modification, suppression, duplication, connexion, déconnexion, réinitialisation, import, accès), un type d'élément (société,
// employé, tâche, collecte, bordereau, stock, balance, dossier, fichier, message, compte, données, facture…) et un libellé ; le serveur
// renvoie les 500 plus récentes. Recherche, export Excel / CSV, impression.
//   1. La main courante : les jours, du plus récent au plus ancien, une ligne par geste à l'heure près.
//   2. Les personnes : une ligne par auteur, ce qu'il a fait aujourd'hui ; ouvert, sa main courante.
//   3. Les sujets : un intercalaire par type d'élément ; les gestes sensibles (accès, réinitialisations, suppressions) en tête.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Boxes, Building2, Calculator, ChevronDown, ClipboardList, Database, Download, FileText, FolderTree, KeyRound, Landmark, ListChecks,
  MessageSquare, Printer, Receipt, Search, ShieldAlert, UserRound, Users,
} from "lucide-react";
import { Coin, Demo, Entete, Menu, sansAccents, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const AUJOURDHUI = "2026-12-14";
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const nomJour = (d) => {
  const x = new Date(`${d}T12:00:00`);
  const veille = new Date(`${AUJOURDHUI}T12:00:00`); veille.setDate(veille.getDate() - 1);
  const base = `${JOURS[x.getDay()]} ${x.getDate()} ${MOIS[x.getMonth()]}`;
  return d === AUJOURDHUI ? `Aujourd'hui, ${base}` : d === veille.toISOString().slice(0, 10) ? `Hier, ${base}` : base.charAt(0).toUpperCase() + base.slice(1);
};
const heure = (at) => at.slice(11, 16);

const ACTIONS = {
  creation: { lib: "Création", ton: "is-vert" }, modification: { lib: "Modification", ton: "is-bleu" }, suppression: { lib: "Suppression", ton: "is-rouge" },
  duplication: { lib: "Duplication", ton: "is-bleu" }, connexion: { lib: "Connexion", ton: "is-gris" }, deconnexion: { lib: "Déconnexion", ton: "is-gris" },
  reinitialisation: { lib: "Réinitialisation", ton: "is-rouge" }, import: { lib: "Import", ton: "is-bleu" }, acces: { lib: "Accès", ton: "is-ambre" },
};
const SUJETS = {
  compte: { lib: "Comptes et accès", icone: KeyRound }, societe: { lib: "Sociétés", icone: Building2 }, employe: { lib: "Équipe", icone: Users },
  employe_societe: { lib: "Accès des clients", icone: UserRound }, tache: { lib: "Tâches", icone: ListChecks }, collecte: { lib: "Collectes", icone: ClipboardList },
  bordereau: { lib: "Bordereaux", icone: Landmark }, stock: { lib: "Stock", icone: Boxes }, balance: { lib: "Balances", icone: Calculator },
  dossier: { lib: "Dossiers", icone: FolderTree }, fichier: { lib: "Fichiers", icone: FileText }, message: { lib: "Messages", icone: MessageSquare },
  donnees: { lib: "Données", icone: Database }, facture: { lib: "Factures", icone: Receipt },
};
/** Sensible : ce qu'un administrateur veut relire (accès, réinitialisations, suppressions, double authentification retirée). */
const sensible = (e) => ["suppression", "reinitialisation", "acces"].includes(e.action) || /double authentification retirée|désactivé|réinitialisé/i.test(e.label);

const PERSONNES = {
  "Mohamed Ayedi": { role: "Administrateur", initiales: "MA" },
  "Sana Trabelsi": { role: "Collaboratrice", initiales: "ST" },
  "Karim Jaziri": { role: "Collaborateur", initiales: "KJ" },
  "Leïla Mansour": { role: "Responsable, Fruits du Sud SARL", initiales: "LM" },
  Système: { role: "Tâches automatiques", initiales: "—" },
};
let k = 0;
const e = (at, actor, action, entity, label) => ({ id: `j${++k}`, at, actor, action, entity, label });
const ENTREES = [
  e("2026-12-14T11:42", "Sana Trabelsi", "modification", "collecte", "Collecte « Pièces novembre 2026 » de Fruits du Sud SARL validée"),
  e("2026-12-14T11:20", "Mohamed Ayedi", "creation", "facture", "Facture 2026-049 émise pour Oliva Iberica Tunisie"),
  e("2026-12-14T11:05", "Mohamed Ayedi", "suppression", "bordereau", "Bordereau RC-115 supprimé (2 lignes, 1 280,000 TND)"),
  e("2026-12-14T10:48", "Leïla Mansour", "import", "fichier", "Relevé BIAT novembre déposé dans la collecte de Fruits du Sud SARL"),
  e("2026-12-14T10:31", "Karim Jaziri", "modification", "balance", "Mouvements 2025 importés pour Huilerie Ben Ammar"),
  e("2026-12-14T10:02", "Mohamed Ayedi", "modification", "compte", "Mot de passe d'un collaborateur réinitialisé : Karim Jaziri"),
  e("2026-12-14T09:58", "Karim Jaziri", "connexion", "compte", "Karim Jaziri (collaborateur)"),
  e("2026-12-14T09:12", "Leïla Mansour", "connexion", "compte", "Leïla Mansour (responsable de société)"),
  e("2026-12-14T08:47", "Sana Trabelsi", "connexion", "compte", "Sana Trabelsi (collaborateur)"),
  e("2026-12-14T08:30", "Mohamed Ayedi", "connexion", "compte", "Mohamed Ayedi (administrateur, double authentification)"),
  e("2026-12-14T03:00", "Système", "modification", "donnees", "Sauvegarde nocturne terminée"),
  e("2026-12-13T18:22", "Mohamed Ayedi", "reinitialisation", "employe_societe", "Accès de Leïla Mansour réinitialisé (lien d'activation renvoyé)"),
  e("2026-12-13T17:05", "Karim Jaziri", "creation", "tache", "Tâche « TVA novembre » créée pour Carthage Distribution"),
  e("2026-12-13T16:40", "Sana Trabelsi", "duplication", "collecte", "Collecte « Pièces décembre 2026 » préparée d'après novembre"),
  e("2026-12-13T15:14", "Karim Jaziri", "modification", "stock", "Lot 26-114 : vente rapprochée de la facture V-0912"),
  e("2026-12-13T11:02", "Mohamed Ayedi", "acces", "dossier", "Dossier de Huilerie Ben Ammar ouvert à Sana Trabelsi"),
  e("2026-12-13T10:15", "Sana Trabelsi", "creation", "societe", "Société « Boulangerie El Amen » ajoutée"),
  e("2026-12-13T09:03", "Sana Trabelsi", "connexion", "compte", "Sana Trabelsi (collaborateur)"),
  e("2026-12-13T08:55", "Karim Jaziri", "connexion", "compte", "Karim Jaziri (collaborateur)"),
  e("2026-12-12T19:40", "Mohamed Ayedi", "modification", "compte", "Double authentification retirée à un administrateur : Nadia Ferchichi"),
  e("2026-12-12T17:31", "Mohamed Ayedi", "deconnexion", "compte", "Mohamed Ayedi"),
  e("2026-12-12T16:12", "Karim Jaziri", "suppression", "tache", "Tâche « Relance CNSS » supprimée"),
  e("2026-12-12T14:20", "Leïla Mansour", "creation", "message", "Message à Sana Trabelsi : « Factures d'achat de novembre »"),
  e("2026-12-12T11:47", "Mohamed Ayedi", "creation", "bordereau", "Bordereau RC-118 créé (3 chèques, 18 210,500 TND)"),
  e("2026-12-12T09:10", "Mohamed Ayedi", "connexion", "compte", "Mohamed Ayedi (administrateur, double authentification)"),
];
const jourDe = (x) => x.at.slice(0, 10);

function useJournal() {
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState(null);
  const [sansConnexions, setSansConnexions] = useState(true);
  const [dire, annonce] = useAnnonce();
  const qn = sansAccents(q.trim());
  const garde = (x) =>
    (!qn || sansAccents(`${x.actor} ${x.label} ${ACTIONS[x.action].lib} ${SUJETS[x.entity]?.lib ?? x.entity}`).includes(qn)) &&
    (filtre !== "sensibles" || sensible(x)) &&
    (filtre !== "aujourdhui" || jourDe(x) === AUJOURDHUI) &&
    (!sansConnexions || filtre === "sensibles" || !["connexion", "deconnexion"].includes(x.action));
  const auj = ENTREES.filter((x) => jourDe(x) === AUJOURDHUI);
  const compte = {
    aujourdhui: auj.filter((x) => !["connexion", "deconnexion"].includes(x.action)).length,
    sensibles: ENTREES.filter(sensible).length,
    personnes: new Set(auj.filter((x) => x.actor !== "Système").map((x) => x.actor)).size,
  };
  return { q, setQ, filtre, setFiltre, sansConnexions, setSansConnexions, dire, annonce, garde, compte, entrees: ENTREES.filter(garde) };
}

/* ---------------------------------------------------------------- Pièces communes */
function EnteteJournal({ s, phrase }) {
  const f = (x) => () => s.setFiltre(s.filtre === x ? null : x);
  return (
    <Entete
      surtitre="Cabinet, qui a fait quoi"
      titre="Journal"
      phrase={phrase}
      totaux={[
        { n: s.compte.aujourdhui, lib: "gestes aujourd'hui", actif: s.filtre === "aujourdhui", onClick: f("aujourdhui") },
        { n: s.compte.sensibles, lib: "accès, suppressions et réinitialisations", alerte: s.compte.sensibles > 0, actif: s.filtre === "sensibles", onClick: f("sensibles") },
        { n: s.compte.personnes, lib: "personnes actives aujourd'hui" },
      ]}
      outils={
        <>
          <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher dans le journal</span>
            <input type="search" value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder="Personne, société, n°, mot" />
          </label>
          <div className="q-choix is-sombre" role="group" aria-label="Connexions">
            <button type="button" aria-pressed={s.sansConnexions} onClick={() => s.setSansConnexions(true)}>Sans les connexions</button>
            <button type="button" aria-pressed={!s.sansConnexions} onClick={() => s.setSansConnexions(false)}>Avec</button>
          </div>
        </>
      }
      actions={
        <Menu libelle="Exporter le journal" texte="Exporter" icone={Download} sombre items={[
          { lib: "Excel (ce qui est affiché)", icone: Download, onClick: () => s.dire(`journal.xlsx : ${s.entrees.length} lignes`) },
          { lib: "CSV", icone: FileText, onClick: () => s.dire(`journal.csv : ${s.entrees.length} lignes`) },
          { lib: "Imprimer", icone: Printer, onClick: () => s.dire("Impression du journal") },
        ]} />
      }
    />
  );
}

function Auteur({ nom }) {
  const p = PERSONNES[nom] ?? { initiales: nom.slice(0, 2).toUpperCase() };
  return <span className={`jo-auteur ${nom === "Système" ? "is-systeme" : ""}`} title={nom} aria-hidden="true">{p.initiales}</span>;
}

/** Une ligne de main courante : heure, auteur, action, libellé, sujet. */
function Geste({ x, sansAuteur, avecDate }) {
  const S = SUJETS[x.entity] ?? { lib: x.entity, icone: Database };
  return (
    <li className={`jo-geste ${sensible(x) ? "is-sensible" : ""} ${avecDate ? "is-date" : ""}`}>
      <time dateTime={x.at}>{avecDate && <small>{x.at.slice(8, 10)}/{x.at.slice(5, 7)}</small>}{heure(x.at)}</time>
      {!sansAuteur && <Auteur nom={x.actor} />}
      <p>
        {!sansAuteur && <b>{x.actor}</b>}
        <span className={`q-ton ${ACTIONS[x.action].ton}`}>{sensible(x) && <ShieldAlert aria-hidden="true" />}{ACTIONS[x.action].lib}</span>
        <span className="jo-libelle">{x.label}</span>
      </p>
      <small className="jo-sujet"><S.icone aria-hidden="true" />{S.lib}</small>
    </li>
  );
}

function ParJour({ entrees, sansAuteur }) {
  const jours = [...new Set(entrees.map(jourDe))];
  return jours.map((d) => {
    const du = entrees.filter((x) => jourDe(x) === d);
    return (
      <section key={d} className="jo-jour" aria-label={nomJour(d)}>
        <h3>{nomJour(d)} <small>{du.length} geste{du.length > 1 ? "s" : ""}</small></h3>
        <ol className="jo-gestes">{du.map((x) => <Geste key={x.id} x={x} sansAuteur={sansAuteur} />)}</ol>
      </section>
    );
  });
}

const Fin = () => <p className="jo-fin">Le journal garde ici les 500 gestes les plus récents ; l'export reprend ce qui est affiché.</p>;
const Vide = ({ s }) => <p className="q-vide jo-vide">Rien ne répond{s.q ? ` à « ${s.q} »` : ""}. {s.sansConnexions && "Les connexions sont masquées."}</p>;

/* ---------------------------------------------------------------- 1. La main courante */
function MainCourante() {
  const s = useJournal();
  return (
    <main className="q-page">
      <Coin />
      <EnteteJournal s={s} phrase="Chaque geste fait dans l'application, à l'heure près, du plus récent au plus ancien. Les gestes sensibles portent un bouclier." />
      <div className="jo-feuille">{s.entrees.length ? <ParJour entrees={s.entrees} /> : <Vide s={s} />}</div>
      <Fin />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Les personnes */
function Personnes() {
  const s = useJournal();
  const [ouvert, setOuvert] = useState("Mohamed Ayedi");
  const noms = [...new Set(s.entrees.map((x) => x.actor))];
  return (
    <main className="q-page">
      <Coin />
      <EnteteJournal s={s} phrase="Une ligne par personne : sa dernière action et ce qu'elle a fait aujourd'hui. Cliquez un nom : sa main courante s'ouvre dessous." />
      {noms.length === 0 ? <Vide s={s} /> : (
        <ol className="jo-personnes">
          {noms.map((nom) => {
            const siens = s.entrees.filter((x) => x.actor === nom);
            const auj = siens.filter((x) => jourDe(x) === AUJOURDHUI);
            const parAction = (a) => auj.filter((x) => x.action === a).length;
            const o = ouvert === nom;
            return (
              <li key={nom} className={o ? "is-ouvert" : ""}>
                <div className="jo-personne">
                  <Auteur nom={nom} />
                  <h2><button type="button" aria-expanded={o} onClick={() => setOuvert(o ? null : nom)}>{nom}</button><small>{PERSONNES[nom]?.role}</small></h2>
                  <dl>
                    <div><dt>Créations</dt><dd>{parAction("creation") || "–"}</dd></div>
                    <div><dt>Modifications</dt><dd>{parAction("modification") + parAction("import") + parAction("duplication") || "–"}</dd></div>
                    <div className={parAction("suppression") ? "is-rouge" : ""}><dt>Suppressions</dt><dd>{parAction("suppression") || "–"}</dd></div>
                  </dl>
                  <small className="jo-dernier">Dernier geste {jourDe(siens[0]) === AUJOURDHUI ? `à ${heure(siens[0].at)}` : `le ${siens[0].at.slice(8, 10)}/${siens[0].at.slice(5, 7)}`}{siens.some(sensible) && <span className="q-ton is-ambre"><ShieldAlert aria-hidden="true" />{siens.filter(sensible).length} sensible{siens.filter(sensible).length > 1 ? "s" : ""}</span>}</small>
                  <ChevronDown className="jo-fleche" aria-hidden="true" />
                </div>
                {o && <div className="jo-personne__corps"><ParJour entrees={siens} sansAuteur /></div>}
              </li>
            );
          })}
        </ol>
      )}
      <Fin />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 3. Les sujets */
function Sujets() {
  const s = useJournal();
  const presents = Object.keys(SUJETS).filter((cle) => s.entrees.some((x) => x.entity === cle));
  const [onglet, setOnglet] = useState("compte");
  const actif = presents.includes(onglet) ? onglet : presents[0];
  const du = s.entrees.filter((x) => x.entity === actif);
  const sensibles = du.filter(sensible);
  const autres = du.filter((x) => !sensible(x));
  return (
    <main className="q-page">
      <Coin />
      <EnteteJournal s={s} phrase="Un intercalaire par sujet : les comptes, les sociétés, les collectes… Dans chacun, les gestes sensibles passent devant le reste." />
      {presents.length === 0 ? <Vide s={s} /> : (
        <div className="jo-classeur">
          <div className="jo-onglets" role="tablist" aria-label="Sujets">
            {presents.map((cle) => {
              const S = SUJETS[cle];
              const n = s.entrees.filter((x) => x.entity === cle).length;
              const alerte = s.entrees.some((x) => x.entity === cle && sensible(x));
              return (
                <button key={cle} type="button" role="tab" id={`jo-o-${cle}`} aria-controls="jo-panneau" aria-selected={cle === actif} onClick={() => setOnglet(cle)}>
                  <S.icone aria-hidden="true" />{S.lib}<b>{n}</b>{alerte && <ShieldAlert className="jo-alerte" aria-label="dont des gestes sensibles" />}
                </button>
              );
            })}
          </div>
          <div className="jo-feuille is-onglet" role="tabpanel" id="jo-panneau" aria-labelledby={`jo-o-${actif}`}>
            {sensibles.length > 0 && (
              <section className="jo-sensibles" aria-label="À relire">
                <h3><ShieldAlert aria-hidden="true" />À relire <small>{sensibles.length} geste{sensibles.length > 1 ? "s" : ""} sensible{sensibles.length > 1 ? "s" : ""}</small></h3>
                <ol className="jo-gestes">{sensibles.map((x) => <Geste key={x.id} x={x} avecDate />)}</ol>
              </section>
            )}
            {autres.length > 0 && <ParJour entrees={autres} />}
          </div>
        </div>
      )}
      <Fin />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.jo-feuille { margin-top:22px; padding:6px 22px 14px; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.jo-jour + .jo-jour { border-top:2px solid var(--encre); }
.jo-jour > h3, .jo-sensibles > h3 { display:flex; align-items:baseline; flex-wrap:wrap; gap:4px 12px; margin:16px 0 6px; font:800 24px/1 var(--titre); }
.jo-jour > h3 small, .jo-sensibles > h3 small { color:var(--gris); font:600 13.5px var(--corps); }
.jo-gestes { margin:0; padding:0; list-style:none; }
.jo-geste { display:grid; grid-template-columns:52px 34px minmax(0, 1fr) 170px; align-items:center; gap:12px; padding:8px 0; border-bottom:1px solid var(--filet); }
.jo-geste:last-child { border-bottom:0; }
.jo-geste time { color:var(--gris); font:800 18px var(--titre); font-variant-numeric:tabular-nums; }
.jo-geste.is-date { grid-template-columns:52px 34px minmax(0, 1fr) 170px; } .jo-geste time small { display:block; font:600 12px var(--corps); }
.jo-geste p { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; min-width:0; margin:0; }
.jo-geste p > b { font-weight:700; }
.jo-libelle { min-width:0; overflow-wrap:anywhere; }
.jo-geste.is-sensible { margin:0 -10px; padding-left:10px; padding-right:10px; border-left:4px solid var(--rouge); background:linear-gradient(90deg, var(--rouge-pale), #fff 45%); }
.jo-sujet { display:inline-flex; align-items:center; justify-content:flex-end; gap:6px; color:var(--gris); font-size:13px; } .jo-sujet svg { width:15px; height:15px; }
.jo-auteur { display:grid; width:32px; height:32px; place-items:center; border:2px solid var(--encre); border-radius:6px; font:800 14px var(--titre); transform:rotate(-3deg); }
.jo-auteur.is-systeme { border-style:dashed; border-color:var(--ligne); color:var(--gris); }
.jo-geste:has(> time + p) { grid-template-columns:52px minmax(0, 1fr) 170px; }
.jo-fin { margin:16px 4px 0; color:var(--doux); font-size:13.5px; }
.jo-vide { margin-top:22px; border-color:var(--trait); color:var(--doux); }
.jo-feuille .jo-vide { margin:16px 0; border-color:var(--ligne); color:var(--gris); }

.jo-personnes { margin:22px 0 0; padding:0; list-style:none; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.jo-personnes > li { border-bottom:1px solid var(--filet); border-left:5px solid transparent; } .jo-personnes > li:last-child { border-bottom:0; }
.jo-personnes > li.is-ouvert { border-left-color:var(--encre); background:linear-gradient(var(--pale), #fff 120px); }
.jo-personne { position:relative; display:grid; grid-template-columns:40px minmax(0, 1.3fr) minmax(0, 1.4fr) minmax(0, 1fr) 22px; align-items:center; gap:16px; padding:14px 18px; }
.jo-personne .jo-auteur { width:40px; height:40px; font-size:17px; }
.jo-personne h2 { display:grid; margin:0; } .jo-personne h2 button { padding:0; border:0; background:none; font:800 24px/1.05 var(--titre); text-align:left; }
.jo-personne h2 button::after { content:""; position:absolute; inset:0; }
.jo-personne:hover h2 button { text-decoration:underline; text-underline-offset:4px; }
.jo-personne h2 small { color:var(--gris); font:500 13.5px var(--corps); }
.jo-personne dl { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; margin:0; }
.jo-personne dl > div { display:grid; justify-items:end; } .jo-personne dt { color:var(--gris); font-size:11.5px; font-weight:600; }
.jo-personne dd { margin:0; font:800 21px var(--titre); font-variant-numeric:tabular-nums; } .jo-personne dl .is-rouge dd { color:var(--rouge); }
.jo-dernier { display:flex; flex-wrap:wrap; justify-content:flex-end; align-items:center; gap:6px; color:var(--gris); }
.jo-fleche { color:var(--gris); transition:transform .18s var(--courbe); } .jo-personnes > li.is-ouvert .jo-fleche { transform:rotate(180deg); }
.jo-personne__corps { padding:0 22px 14px 74px; animation:q-fondu .18s ease-out; }

.jo-classeur { margin-top:22px; }
.jo-onglets { display:flex; gap:4px; overflow-x:auto; padding:0 10px; }
.jo-onglets button { display:inline-flex; align-items:center; gap:8px; height:42px; padding:0 14px; border:0; border-radius:12px 12px 0 0; background:var(--tapis-3); color:var(--doux); font-weight:600; white-space:nowrap; }
.jo-onglets button:hover { color:var(--clair); }
.jo-onglets button[aria-selected="true"] { background:var(--carte); color:var(--encre); }
.jo-onglets b { padding:0 7px; border-radius:99px; background:var(--profond); color:var(--texte); font-size:12px; }
.jo-onglets button[aria-selected="true"] b { background:var(--pale); color:var(--encre); }
.jo-onglets .jo-alerte { width:16px; height:16px; color:#F08A7E; } .jo-onglets button[aria-selected="true"] .jo-alerte { color:var(--rouge); }
.jo-feuille.is-onglet { margin-top:0; }
.jo-sensibles > h3 { color:var(--rouge); } .jo-sensibles > h3 svg { align-self:center; }
.jo-sensibles + .jo-jour { border-top:2px solid var(--encre); }

@media (max-width: 1100px) {
  .jo-personne { grid-template-columns:40px minmax(0, 1fr) 22px; gap:6px 14px; }
  .jo-personne .jo-auteur { grid-row:1 / 3; } .jo-personne dl { grid-column:2 / -1; grid-row:3; } .jo-dernier { grid-column:2; grid-row:2; justify-content:flex-start; }
  .jo-fleche { grid-column:3; grid-row:1; }
  .jo-personne__corps { padding-left:22px; }
}
@media (max-width: 767px) {
  .jo-feuille { padding:4px 12px 10px; }
  .jo-geste, .jo-geste:has(> time + p) { grid-template-columns:46px minmax(0, 1fr); gap:4px 10px; align-items:start; }
  .jo-geste .jo-auteur { display:none; }
  .jo-sujet { grid-column:2; justify-content:flex-start; }
  .jo-personne__corps { padding:0 10px 10px; }
  .jo-personne dl { grid-column:1 / -1; }
}
@media (prefers-reduced-motion: reduce) { .jo-fleche { transition:none; } .jo-personne__corps { animation:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [{ id: "1", lib: "1 · La main courante" }, { id: "2", lib: "2 · Les personnes" }, { id: "3", lib: "3 · Les sujets" }];
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => (d === "1" ? <MainCourante key="1" /> : d === "2" ? <Personnes key="2" /> : <Sujets key="3" />)} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
