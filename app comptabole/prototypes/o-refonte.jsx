// Maquette (non livrée) : connexion, tableau de bord et Mes tâches refaits à partir de l'accueil « piles de cartes » (tapis encre, cartes
// blanches arrondies, Big Shoulders Display + Familjen Grotesk, étiquettes kraft, compteurs pervenche). L'accueil lui-même ne change pas.
// Un sélecteur en bas montre chaque écran pour les quatre rôles réels : administrateur, responsable des collaborateurs (voit tout le cabinet,
// valide et relance), collaboratrice (ses sociétés), client (compte société, lecture seule sauf ses collectes). Données de démonstration.
// Règles reprises : tâches à faire / en cours / terminée, sans priorité ni échéance (dates prévues facultatives) ; collectes chez le client,
// à valider, à corriger, validées ; retard = échéance passée et collecte ni validée ni archivée.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft, Bell, Building2, Check, ChevronRight, CircleHelp, ClipboardList, Eye, EyeOff, FileText, FolderOpen, Inbox, ListChecks,
  MessageSquare, Plus, Search, Send, ShieldCheck, Users, X,
} from "lucide-react";

/* ---------------------------------------------------------------- Données */
const AUJ = new Date(2026, 11, 9);
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const d = (m, j) => new Date(2026, m, j);
const court = (x) => `${x.getDate()} ${MOIS[x.getMonth()]}`;
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const ROLES = {
  admin: { id: "admin", nom: "Mohamed Ayedi", court: "Mohamed", ini: "MA", lib: "Administrateur" },
  resp: { id: "resp", nom: "Sami Trabelsi", court: "Sami", ini: "ST", lib: "Responsable" },
  collab: { id: "collab", nom: "Ines Ben Ali", court: "Ines", ini: "IB", lib: "Collaboratrice" },
  client: { id: "client", nom: "Karim Haddad", court: "Karim", ini: "KH", lib: "Client (Atlas Conseil)" },
};
const EQUIPE = [
  { id: "st", nom: "Sami Trabelsi", ini: "ST" },
  { id: "ib", nom: "Ines Ben Ali", ini: "IB" },
  { id: "yk", nom: "Youssef Karray", ini: "YK" },
  { id: "lm", nom: "Leila Mansour", ini: "LM" },
];
const CLIENTS = [
  { id: "shx", nom: "Sahara Export", code: "SHX", ville: "Tozeur", suivi: "yk", etat: "retard", retard: 54, ouvertes: { client: 3 }, echeance: d(9, 15), taches: 1 },
  { id: "atl", nom: "Atlas Conseil SARL", code: "ATL", ville: "Tunis", suivi: "ib", etat: "retard", retard: 24, ouvertes: { client: 1, valider: 1, corriger: 1 }, echeance: d(10, 15), taches: 2 },
  { id: "cdg", nom: "Carthage Digital", code: "CDG", ville: "Tunis", suivi: "ib", etat: "retard", retard: 24, ouvertes: { client: 2 }, echeance: d(10, 15), taches: 3 },
  { id: "gps", nom: "Gafsa Phosphates Services", code: "GPS", ville: "Gafsa", suivi: "lm", etat: "retard", retard: 24, ouvertes: { corriger: 1 }, echeance: d(10, 15), taches: 0 },
  { id: "mdt", nom: "Medina Textile", code: "MDT", ville: "Sousse", suivi: "ib", etat: "retard", retard: 24, ouvertes: { client: 1, valider: 1 }, echeance: d(10, 15), taches: 2 },
  { id: "dje", nom: "Djerba Évasion", code: "DJE", ville: "Djerba", suivi: "lm", etat: "traiter", retard: 0, ouvertes: { corriger: 1 }, echeance: d(11, 15), taches: 1 },
  { id: "nbp", nom: "Nabeul Poterie", code: "NBP", ville: "Nabeul", suivi: "yk", etat: "traiter", retard: 0, ouvertes: { valider: 1 }, echeance: d(11, 15), taches: 0 },
  { id: "olv", nom: "Olive & Co", code: "OLV", ville: "Sfax", suivi: "ib", etat: "traiter", retard: 0, ouvertes: { valider: 1 }, echeance: d(11, 15), taches: 1 },
  { id: "krc", nom: "Kairouan Céramique", code: "KRC", ville: "Kairouan", suivi: "lm", etat: "cours", retard: 0, ouvertes: { client: 1 }, echeance: d(11, 15), taches: 1 },
  { id: "sfl", nom: "Sfax Logistique", code: "SFL", ville: "Sfax", suivi: "yk", etat: "cours", retard: 0, ouvertes: { client: 1 }, echeance: d(11, 15), taches: 1 },
  { id: "aew", nom: "Association El Wafa", code: "AEW", ville: "Bizerte", suivi: "ib", etat: "cours", retard: 0, ouvertes: {}, echeance: null, taches: 1 },
  { id: "bzm", nom: "Bizerte Marine", code: "BZM", ville: "Bizerte", suivi: "lm", etat: "jour", retard: 0, ouvertes: {}, echeance: null, taches: 0 },
  { id: "mns", nom: "Monastir Santé", code: "MNS", ville: "Monastir", suivi: "yk", etat: "jour", retard: 0, ouvertes: {}, echeance: null, taches: 0 },
];
const ETATS = [
  { id: "retard", lib: "En retard" },
  { id: "traiter", lib: "À traiter" },
  { id: "cours", lib: "En cours" },
  { id: "jour", lib: "À jour" },
];
const AVALIDER = [
  { id: "v1", client: "atl", periode: "Novembre 2026", tableaux: 5, depuis: 2 },
  { id: "v2", client: "mdt", periode: "Octobre 2026", tableaux: 4, depuis: 6 },
  { id: "v3", client: "olv", periode: "Novembre 2026", tableaux: 4, depuis: 1 },
  { id: "v4", client: "nbp", periode: "Novembre 2026", tableaux: 3, depuis: 3 },
];
const TACHES0 = [
  { id: "t1", titre: "Rapprochement bancaire BIAT octobre", soc: "atl", pour: "ib", statut: "en_cours", module: "Banque", debut: d(11, 7), fin: d(11, 11), maj: -1 },
  { id: "t2", titre: "Déclaration TVA novembre", soc: "cdg", pour: "ib", statut: "a_faire", module: "TVA", debut: d(11, 10), fin: d(11, 15), maj: -2 },
  { id: "t3", titre: "Relancer le relevé STB de la deuxième quinzaine", soc: "mdt", pour: "ib", statut: "a_faire", module: "Collectes", maj: -3 },
  { id: "t4", titre: "Inventaire de fin d'année : prévoir le comptage", soc: "krc", pour: "lm", statut: "a_faire", module: "Stock", debut: d(11, 20), fin: d(11, 31), maj: -1 },
  { id: "t5", titre: "Balance provisoire 2026", soc: "shx", pour: "yk", statut: "en_cours", module: "États financiers", maj: -4 },
  { id: "t6", titre: "Contrôler les écarts de caisse", soc: "aew", pour: "ib", statut: "en_cours", module: "Caisse", maj: 0 },
  { id: "t7", titre: "Préparer les honoraires du trimestre", soc: "sfl", pour: "st", statut: "a_faire", module: "Honoraires", maj: -5 },
  { id: "t8", titre: "Lettrage clients septembre", soc: "atl", pour: "ib", statut: "termine", module: "Comptabilité", maj: -6 },
  { id: "t9", titre: "Saisie des achats octobre", soc: "dje", pour: "lm", statut: "termine", module: "Comptabilité", maj: -2 },
  { id: "t10", titre: "Vérifier les virements SWIFT", soc: "olv", pour: "yk", statut: "a_faire", module: "Banque", maj: -1 },
  { id: "t11", titre: "Mettre à jour la fiche société (nouveau gérant)", soc: "atl", pour: "st", statut: "termine", module: "Sociétés", maj: -9 },
];
const STATUTS = [
  { id: "a_faire", lib: "À faire", geste: "Commencer", vers: "en_cours" },
  { id: "en_cours", lib: "En cours", geste: "Terminer", vers: "termine" },
  { id: "termine", lib: "Terminées", geste: "Rouvrir", vers: "a_faire" },
];
const clientDe = (id) => CLIENTS.find((c) => c.id === id);
const membre = (id) => EQUIPE.find((m) => m.id === id);
const moiEquipe = { admin: null, resp: "st", collab: "ib", client: null };

/* ---------------------------------------------------------------- Pièces communes */
function Calendrier() {
  return (
    <div className="o-jour" aria-label={`${JOURS[AUJ.getDay()]} ${AUJ.getDate()} décembre`}>
      <span className="o-jour__mois">déc.</span>
      <b>{AUJ.getDate()}</b>
      <span className="o-jour__sem">{JOURS[AUJ.getDay()]}</span>
    </div>
  );
}

function Coin({ role, accueil = true }) {
  const r = ROLES[role];
  return (
    <div className="o-coin">
      {accueil && <a className="o-retour" href="./b-eventail.html"><ArrowLeft aria-hidden="true" />Accueil</a>}
      <span className="o-coin__outils">
        <button type="button" className="o-pastille">{role === "client" ? <><Building2 aria-hidden="true" />Atlas Conseil SARL</> : <><span className="o-point" aria-hidden="true" />Toutes les sociétés</>}</button>
        <button type="button" className="o-pastille"><CircleHelp aria-hidden="true" />Aide</button>
        <button type="button" className="o-pastille"><Inbox aria-hidden="true" />Courrier <b>3</b></button>
        <span className="o-avatar" title={r.nom}>{r.ini}</span>
      </span>
    </div>
  );
}

function Etat({ e }) {
  const lib = ETATS.find((x) => x.id === e).lib;
  return <span className={`o-etat is-${e}`}>{lib}</span>;
}

function Circuit({ o }) {
  const parts = [o.client && `${o.client} chez le client`, o.valider && `${o.valider} à valider`, o.corriger && `${o.corriger} à corriger`].filter(Boolean);
  return parts.length ? <span className="o-circuit">{parts.join(", ")}</span> : <span className="o-doux">Aucune</span>;
}

/* ================================================================ Connexion */
function Connexion() {
  const [etape, setEtape] = useState("identifiants");
  const [voir, setVoir] = useState(false);
  const [erreur, setErreur] = useState("");
  const [id, setId] = useState("");
  const [mdp, setMdp] = useState("");
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const boites = useRef([]);
  const envoyer = (e) => {
    e.preventDefault();
    if (!id || !mdp) { setErreur("Saisissez votre identifiant et votre mot de passe."); return; }
    if (mdp === "faux") { setErreur("Identifiant ou mot de passe incorrect. Vérifiez la majuscule et réessayez."); return; }
    setErreur("");
    setEtape("code");
  };
  const taper = (i, v) => {
    const c = v.replace(/\D/g, "").slice(-1);
    const n = [...code]; n[i] = c; setCode(n);
    if (c && i < 5) boites.current[i + 1]?.focus();
    if (n.every(Boolean)) setTimeout(() => setEtape("ok"), 250);
  };
  const recommencer = () => (setEtape("identifiants"), setCode(["", "", "", "", "", ""]), setMdp(""));
  useEffect(() => { if (etape === "code") boites.current[0]?.focus(); }, [etape]);
  return (
    <main className="o-login">
      <section className="o-login__marque" aria-label="CamConsult">
        <img className="o-login__logo" src="/brand/logo-cabinet-white.png" alt="Cabinet Ayadi Mohamed, Accounting & Consulting" width="1500" height="382" />
        <div className="o-login__heros">
          <div className="o-tuiles" aria-hidden="true">
            {["×", "+", "÷", "−"].map((s, i) => <span key={s} style={{ "--i": i }}>{s}</span>)}
          </div>
          <div>
            <h1>CamConsult</h1>
            <p>L'espace de travail du cabinet et de ses clients.</p>
          </div>
        </div>
        <ul className="o-login__valeurs">
          <li><ClipboardList aria-hidden="true" /><b>Collectes de pièces</b><span>Le client dépose ses tableaux, le cabinet les valide.</span></li>
          <li><ListChecks aria-hidden="true" /><b>Tâches de l'équipe</b><span>Qui fait quoi, pour quel dossier, où en est le travail.</span></li>
          <li><MessageSquare aria-hidden="true" /><b>Messagerie</b><span>Les échanges restent rangés avec le dossier.</span></li>
        </ul>
        <p className="o-login__pied">© 2026 Cabinet AYEDI Mohamed. Démonstration : le mot de passe « faux » montre l'erreur.</p>
      </section>

      <section className="o-login__panneau" aria-label="Connexion">
        <p className="o-login__date">Mercredi 9 décembre 2026</p>
        <div className={`o-pile-login is-${etape}`}>
          <span className="o-pile-login__dos" aria-hidden="true" />
          <span className="o-pile-login__dos is-2" aria-hidden="true" />
          {etape === "identifiants" && (
            <form className="o-carte o-login__carte" onSubmit={envoyer} noValidate>
              <h2>Se connecter</h2>
              <p className="o-aide">Avec l'identifiant remis par le cabinet.</p>
              <label className="o-champ">
                <span>Identifiant</span>
                <input autoFocus autoComplete="username" spellCheck={false} placeholder="prenom.nom" value={id} onChange={(e) => setId(e.target.value)} aria-invalid={Boolean(erreur && !id)} />
              </label>
              <label className="o-champ">
                <span>Mot de passe</span>
                <span className="o-champ__mdp">
                  <input type={voir ? "text" : "password"} autoComplete="current-password" value={mdp} onChange={(e) => setMdp(e.target.value)} aria-invalid={Boolean(erreur)} />
                  <button type="button" onClick={() => setVoir((v) => !v)} aria-label={voir ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={voir}>{voir ? <EyeOff /> : <Eye />}</button>
                </span>
              </label>
              {erreur && <p className="o-erreur" role="alert">{erreur}</p>}
              <button type="submit" className="o-b is-plein is-large">Se connecter</button>
              <button type="button" className="o-lien">Mot de passe oublié ?</button>
            </form>
          )}
          {etape === "code" && (
            <form className="o-carte o-login__carte" onSubmit={(e) => e.preventDefault()}>
              <ShieldCheck className="o-login__icone" aria-hidden="true" />
              <h2>Code de vérification</h2>
              <p className="o-aide">Saisissez les six chiffres affichés par votre application d'authentification.</p>
              <fieldset className="o-code">
                <legend className="sr-only">Code à six chiffres</legend>
                {code.map((c, i) => (
                  <input key={i} ref={(el) => (boites.current[i] = el)} inputMode="numeric" maxLength={1} value={c} aria-label={`Chiffre ${i + 1}`}
                    onChange={(e) => taper(i, e.target.value)} onKeyDown={(e) => e.key === "Backspace" && !c && i > 0 && boites.current[i - 1]?.focus()} />
                ))}
              </fieldset>
              <button type="button" className="o-lien">Utiliser un code de secours</button>
              <button type="button" className="o-lien is-discret" onClick={() => (setEtape("identifiants"), setCode(["", "", "", "", "", ""]))}>Revenir à l'identifiant</button>
            </form>
          )}
          {etape === "ok" && (
            <div className="o-carte o-login__carte is-ok" role="status">
              <Check className="o-login__icone is-ok" aria-hidden="true" />
              <h2>Bonjour Sami</h2>
              <p className="o-aide">Ouverture de votre espace…</p>
              <button type="button" className="o-lien" onClick={recommencer}>Recommencer la démonstration</button>
            </div>
          )}
        </div>
        <p className="o-login__aide">Un souci de connexion ? Écrivez au cabinet, qui réinitialise votre accès.</p>
      </section>
    </main>
  );
}

/* ================================================================ Tableau de bord */
function useTableau(role) {
  const mien = moiEquipe[role];
  const dossiers = role === "collab" ? CLIENTS.filter((c) => c.suivi === "ib") : CLIENTS;
  const avalider = role === "collab" ? AVALIDER.filter((v) => clientDe(v.client).suivi === "ib") : AVALIDER;
  const retards = dossiers.filter((c) => c.etat === "retard");
  const taches = TACHES0.filter((t) => t.statut !== "termine" && (role === "collab" ? t.pour === mien : true));
  return { dossiers, avalider, retards, taches, mien };
}

function Main({ role, t }) {
  if (role === "client") {
    return (
      <div className="o-main">
        <article className="o-carte o-action is-large is-retard">
          <header><FolderOpen aria-hidden="true" /><span>Collecte d'octobre 2026</span><em>24 jours de retard</em></header>
          <p className="o-action__grand">1 tableau à reprendre</p>
          <p>Le cabinet vous a renvoyé « Chiffre d'affaires » : il manque les factures 2026-214 à 2026-219.</p>
          <ul className="o-mini">
            <li><span>Chiffre d'affaires</span><b className="is-rouge">À reprendre</b></li>
            <li><span>État de caisse</span><b>À compléter</b></li>
            <li><span>Virements reçus, émis, chèques</span><b className="is-ok">Transmis</b></li>
          </ul>
          <footer><button type="button" className="o-b is-plein">Reprendre la collecte</button></footer>
        </article>
        <article className="o-carte o-action">
          <header><FileText aria-hidden="true" /><span>Pièce demandée</span></header>
          <p className="o-action__moyen">Contrat de location des Berges</p>
          <p className="o-doux">Avenant 2026, demandé le 1 déc.</p>
          <footer><button type="button" className="o-b">Déposer la pièce</button></footer>
        </article>
        <article className="o-carte o-action">
          <header><MessageSquare aria-hidden="true" /><span>Messagerie</span><i>2</i></header>
          <p className="o-action__moyen">2 messages du cabinet</p>
          <p className="o-doux">Dernier : Sami Trabelsi, hier à 16 h 40.</p>
          <footer><button type="button" className="o-b">Lire</button></footer>
        </article>
      </div>
    );
  }
  const equipe = role !== "collab";
  return (
    <div className="o-main">
      <article className="o-carte o-action is-large is-retard">
        <header><FolderOpen aria-hidden="true" /><span>{equipe ? "Dossiers en retard" : "Mes dossiers en retard"}</span><i className="is-rouge">{t.retards.length}</i></header>
        <ul className="o-liste-action">
          {t.retards.slice(0, 4).map((c) => (
            <li key={c.id}>
              <a href="#" onClick={(e) => e.preventDefault()}><b>{c.nom}</b><small><Circuit o={c.ouvertes} /></small></a>
              <em>{c.retard} j</em>
            </li>
          ))}
        </ul>
        <footer>
          {equipe ? <button type="button" className="o-b is-plein"><Send aria-hidden="true" />Relancer les {t.retards.length} clients</button> : <span className="o-doux">Les relances partent du responsable.</span>}
          <a className="o-lien" href="#" onClick={(e) => e.preventDefault()}>Voir les dossiers</a>
        </footer>
      </article>
      <article className="o-carte o-action">
        <header><ClipboardList aria-hidden="true" /><span>Collectes à valider</span><i>{t.avalider.length}</i></header>
        <ul className="o-liste-action is-compacte">
          {t.avalider.slice(0, 3).map((v) => (
            <li key={v.id}><a href="#" onClick={(e) => e.preventDefault()}><b>{clientDe(v.client).nom}</b><small>{v.periode}, {v.tableaux} tableaux</small></a><em className="is-doux">{v.depuis === 1 ? "hier" : `${v.depuis} j`}</em></li>
          ))}
        </ul>
        <footer><button type="button" className="o-b">Examiner la première</button></footer>
      </article>
      <article className="o-carte o-action">
        <header><ListChecks aria-hidden="true" /><span>{equipe ? "Tâches de l'équipe" : "Mes tâches"}</span><i>{t.taches.length}</i></header>
        <p className="o-action__moyen">{t.taches.filter((x) => x.statut === "en_cours").length} en cours, {t.taches.filter((x) => x.statut === "a_faire").length} à faire</p>
        {equipe ? (
          <ul className="o-charge" aria-label="Tâches ouvertes par personne">
            {EQUIPE.map((m) => {
              const n = t.taches.filter((x) => x.pour === m.id).length;
              return <li key={m.id}><span>{m.nom.split(" ")[0]}</span><i style={{ "--n": n }} aria-hidden="true" /><b>{n}</b></li>;
            })}
          </ul>
        ) : (
          <ul className="o-liste-action is-compacte">
            {t.taches.filter((x) => x.statut === "en_cours").slice(0, 2).map((x) => <li key={x.id}><a href="#" onClick={(e) => e.preventDefault()}><b>{x.titre}</b><small>{clientDe(x.soc).nom}</small></a></li>)}
          </ul>
        )}
        <footer><a className="o-lien" href="./o-refonte.html?e=taches">Ouvrir Mes tâches</a></footer>
      </article>
    </div>
  );
}

const LIGNE = 45; // hauteur d'une ligne du tableau en écran fixe (px)
function useParPage(ref) {
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const mesure = () => {
      const fixe = getComputedStyle(el).getPropertyValue("--pagine").trim() === "1";
      if (!fixe) { setN(0); return; }
      const entete = el.querySelector("thead")?.offsetHeight ?? 40;
      setN(Math.max(1, Math.floor((el.clientHeight - entete - 48) / LIGNE)));
    };
    mesure();
    const ro = new ResizeObserver(mesure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return n;
}

function Dossiers({ role, t }) {
  const [filtre, setFiltre] = useState(null);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const boite = useRef(null);
  const parPage = useParPage(boite);
  const lignes = t.dossiers.filter((c) => (!filtre || c.etat === filtre) && (!q || norm(`${c.nom} ${c.code} ${c.ville}`).includes(norm(q))));
  const pages = parPage ? Math.max(1, Math.ceil(lignes.length / parPage)) : 1;
  const p = Math.min(page, pages - 1);
  const vues = parPage ? lignes.slice(p * parPage, (p + 1) * parPage) : lignes;
  useEffect(() => setPage(0), [filtre, q]);
  const colonnes = role !== "collab" ? 8 : 7;
  return (
    <section className="o-bloc o-zone" aria-labelledby="o-dossiers">
      <header className="o-bloc__tete">
        <h2 id="o-dossiers">{role === "collab" ? "Mes dossiers" : "Les dossiers"}<span>{t.dossiers.length}</span></h2>
        <div className="o-filtres" role="group" aria-label="Filtrer par état">
          {ETATS.map((e) => {
            const n = t.dossiers.filter((c) => c.etat === e.id).length;
            return <button key={e.id} type="button" aria-pressed={filtre === e.id} className={`is-${e.id}`} onClick={() => setFiltre((f) => (f === e.id ? null : e.id))}>{e.lib}<b>{n}</b></button>;
          })}
        </div>
        <label className="o-recherche"><Search aria-hidden="true" /><span className="sr-only">Chercher un client</span><input placeholder="Chercher un client" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </header>
      <div className="o-carte o-table-carte" ref={boite}>
        <table className="o-table">
          <thead>
            <tr><th scope="col">Client</th><th scope="col">État</th><th scope="col">Collectes ouvertes</th><th scope="col" className="is-num">Retard</th><th scope="col">Prochaine échéance</th>{role !== "collab" && <th scope="col">Suivi par</th>}<th scope="col" className="is-num">Tâches</th><th scope="col"><span className="sr-only">Ouvrir</span></th></tr>
          </thead>
          <tbody>
            {vues.map((c) => (
              <tr key={c.id}>
                <th scope="row"><a href="#" onClick={(e) => e.preventDefault()}>{c.nom}</a><small>{c.code}, {c.ville}</small></th>
                <td><Etat e={c.etat} /></td>
                <td className="is-coupe"><Circuit o={c.ouvertes} /></td>
                <td className="is-num">{c.retard ? <b className="is-rouge">{c.retard} j</b> : <span className="o-doux">–</span>}</td>
                <td>{c.echeance ? court(c.echeance) : <span className="o-doux">Aucune</span>}</td>
                {role !== "collab" && <td><span className="o-ini" title={membre(c.suivi).nom}>{membre(c.suivi).ini}</span></td>}
                <td className="is-num">{c.taches || <span className="o-doux">0</span>}</td>
                <td className="is-fin"><ChevronRight aria-hidden="true" /></td>
              </tr>
            ))}
            {lignes.length === 0 && <tr><td colSpan={colonnes} className="o-vide">Aucun dossier ne correspond. <button type="button" className="o-lien" onClick={() => (setFiltre(null), setQ(""))}>Tout afficher</button></td></tr>}
          </tbody>
        </table>
        {parPage > 0 && lignes.length > 0 && (
          <footer className="o-pagine">
            <span>{p * parPage + 1} à {Math.min((p + 1) * parPage, lignes.length)} sur {pluriel(lignes.length, "dossier")}</span>
            {pages > 1 && (
              <span className="o-pagine__pages" role="group" aria-label="Pages">
                <button type="button" onClick={() => setPage(p - 1)} disabled={p === 0} aria-label="Page précédente"><ChevronRight style={{ transform: "rotate(180deg)" }} aria-hidden="true" /></button>
                {Array.from({ length: pages }, (_, i) => <button key={i} type="button" aria-current={i === p ? "page" : undefined} onClick={() => setPage(i)}>{i + 1}</button>)}
                <button type="button" onClick={() => setPage(p + 1)} disabled={p === pages - 1} aria-label="Page suivante"><ChevronRight aria-hidden="true" /></button>
              </span>
            )}
          </footer>
        )}
        <ul className="o-fiches" aria-label="Dossiers">
          {lignes.map((c) => (
            <li key={c.id}><a href="#" onClick={(e) => e.preventDefault()}><b>{c.nom}</b><Etat e={c.etat} /><small><Circuit o={c.ouvertes} />{c.retard > 0 && <em className="is-rouge">, {c.retard} j de retard</em>}</small></a></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function CollectesClient() {
  const mois = [
    ["Janvier", "Validée"], ["Février", "Validée"], ["Mars", "Validée"], ["Avril", "Validée"], ["Mai", "Validée"], ["Juin", "Validée"],
    ["Juillet", "Validée"], ["Août", "Validée"], ["Septembre", "Validée"], ["Octobre", "À reprendre"], ["Novembre", "Transmise"], ["Décembre", "À compléter"],
  ];
  const cle = (s) => norm(s).replace(/\s/g, "-").replace(/[^a-z-]/g, "");
  return (
    <section className="o-bloc o-zone" aria-labelledby="o-mes-collectes">
      <header className="o-bloc__tete">
        <h2 id="o-mes-collectes">Vos collectes de 2026<span>9 validées sur 12</span></h2>
      </header>
      <ol className="o-mois">
        {mois.map(([m, s]) => (
          <li key={m} className={`o-carte is-${cle(s)}`}>
            <b>{m}</b><span>{s}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function TableauDeBord({ role }) {
  const t = useTableau(role);
  const r = ROLES[role];
  const phrase = role === "client"
    ? "Une collecte attend votre réponse. Le reste est entre les mains du cabinet."
    : role === "collab"
      ? `${pluriel(t.retards.length, "dossier")} en retard et ${pluriel(t.avalider.length, "collecte")} à valider dans votre portefeuille.`
      : `${pluriel(t.retards.length, "dossier")} en retard, ${pluriel(t.avalider.length, "collecte")} à valider, ${pluriel(t.taches.length, "tâche")} ouvertes dans l'équipe.`;
  return (
    <main className="o-page is-fixe">
      <Coin role={role} />
      <header className="o-tete is-compacte">
        <Calendrier />
        <div className="o-tete__texte">
          <h1>Bonjour {r.court}</h1>
          <p>{phrase}</p>
        </div>
        {role !== "client" && <span className="o-etiquette">Clôture 2026 dans <b>22</b> jours</span>}
      </header>
      <div className="o-plan">
        <section className="o-colonne" aria-labelledby="o-afaire">
          <h2 id="o-afaire" className="o-titre-colonne">À faire maintenant</h2>
          <Main role={role} t={t} />
        </section>
        {role === "client" ? <CollectesClient /> : <Dossiers role={role} t={t} />}
      </div>
    </main>
  );
}

/* ================================================================ Mes tâches */
function Taches({ role }) {
  const mien = moiEquipe[role];
  const [taches, setTaches] = useState(TACHES0);
  const [statut, setStatut] = useState("a_faire");
  const [qui, setQui] = useState(role === "collab" ? "moi" : "tous");
  const [q, setQ] = useState("");
  const [ouverte, setOuverte] = useState(null);
  const [annonce, setAnnonce] = useState(null);
  const [nouveau, setNouveau] = useState("");
  const [soc, setSoc] = useState("atl");
  const client = role === "client";
  const visibles = taches.filter((t) => {
    if (client) return t.soc === "atl";
    if (role === "collab" && qui === "moi") return t.pour === mien;
    if (qui !== "tous" && qui !== "moi") return t.pour === qui;
    return true;
  });
  const cherche = visibles.filter((t) => !q || norm(`${t.titre} ${clientDe(t.soc).nom} ${t.module}`).includes(norm(q)));
  const dans = cherche.filter((t) => t.statut === statut);
  useEffect(() => { if (!annonce) return undefined; const h = setTimeout(() => setAnnonce(null), 5000); return () => clearTimeout(h); }, [annonce]);
  const avancer = (t) => {
    const s = STATUTS.find((x) => x.id === t.statut);
    const avant = taches;
    setTaches((ts) => ts.map((x) => (x.id === t.id ? { ...x, statut: s.vers, maj: 0 } : x)));
    setAnnonce({ texte: `« ${t.titre} » ${s.vers === "en_cours" ? "est en cours" : s.vers === "termine" ? "est terminée" : "est rouverte"}.`, avant });
    if (ouverte?.id === t.id) setOuverte({ ...t, statut: s.vers });
  };
  const creer = (e) => {
    e.preventDefault();
    if (!nouveau.trim()) return;
    const t = { id: `n${Date.now()}`, titre: nouveau.trim(), soc, pour: mien ?? "st", statut: "a_faire", module: "Général", maj: 0 };
    setTaches((ts) => [t, ...ts]); setNouveau(""); setStatut("a_faire");
    setAnnonce({ texte: `Tâche créée pour ${clientDe(soc).nom}.`, avant: null });
  };
  const titre = client ? "Les tâches du cabinet" : role === "collab" && qui === "moi" ? "Mes tâches" : "Les tâches de l'équipe";
  return (
    <main className="o-page">
      <Coin role={role} />
      <header className="o-tete is-module">
        <div className="o-tete__texte">
          <h1>{titre}</h1>
          <p>{client ? "Ce que le cabinet fait sur votre dossier. Vous suivez, le cabinet met à jour." : "Trois piles : à faire, en cours, terminées. Une tâche avance d'un clic."}</p>
        </div>
      </header>

      {!client && (
        <form className="o-carte o-ajout" onSubmit={creer}>
          <Plus aria-hidden="true" />
          <label className="sr-only" htmlFor="o-nouveau">Nouvelle tâche</label>
          <input id="o-nouveau" placeholder="Nouvelle tâche, puis Entrée" value={nouveau} onChange={(e) => setNouveau(e.target.value)} />
          <label className="sr-only" htmlFor="o-soc">Société</label>
          <select id="o-soc" value={soc} onChange={(e) => setSoc(e.target.value)}>
            {CLIENTS.filter((c) => role !== "collab" || c.suivi === "ib").map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
          <button type="submit" className="o-b is-plein" disabled={!nouveau.trim()}>Créer</button>
        </form>
      )}

      <div className="o-piles" role="tablist" aria-label="Statut">
        {STATUTS.map((s) => {
          const n = cherche.filter((t) => t.statut === s.id).length;
          return (
            <button key={s.id} type="button" role="tab" aria-selected={statut === s.id} className={`o-pile is-${s.id}`} onClick={() => setStatut(s.id)}>
              <span className="o-pile__dos" aria-hidden="true" /><span className="o-pile__dos is-2" aria-hidden="true" />
              <span className="o-pile__face"><b>{s.lib}</b><i>{n}</i></span>
            </button>
          );
        })}
        <div className="o-piles__outils">
          {!client && (
            <label className="o-qui">
              <Users aria-hidden="true" />
              <span className="sr-only">Afficher les tâches de</span>
              <select value={qui} onChange={(e) => setQui(e.target.value)}>
                {role === "collab" && <option value="moi">Les miennes</option>}
                <option value="tous">Toute l'équipe</option>
                {role !== "collab" && EQUIPE.map((m) => <option key={m.id} value={m.id}>{m.nom}</option>)}
              </select>
            </label>
          )}
          <label className="o-recherche is-sombre"><Search aria-hidden="true" /><span className="sr-only">Chercher une tâche</span><input placeholder="Chercher" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        </div>
      </div>

      <ul className="o-cartes" role="tabpanel" aria-label={STATUTS.find((s) => s.id === statut).lib}>
        {dans.map((t, i) => {
          const s = STATUTS.find((x) => x.id === t.statut);
          return (
            <li key={t.id} className={`o-carte o-tache is-${t.statut}`} style={{ "--k": i }}>
              <button type="button" className="o-tache__ouvrir" onClick={() => setOuverte(t)}>{t.titre}</button>
              <span className="o-tache__soc"><Building2 aria-hidden="true" />{clientDe(t.soc).nom}</span>
              <span className="o-tache__meta">
                <span className="o-module">{t.module}</span>
                {t.debut && <span>Du {court(t.debut)} au {court(t.fin)}</span>}
              </span>
              <footer>
                <span className="o-ini" title={membre(t.pour)?.nom}>{membre(t.pour)?.ini}</span>
                <span className="o-doux">{t.maj === 0 ? "Mise à jour aujourd'hui" : t.maj === -1 ? "Mise à jour hier" : `Mise à jour il y a ${-t.maj} jours`}</span>
                {!client && <button type="button" className={`o-b is-petit ${t.statut === "en_cours" ? "is-plein" : ""}`} onClick={() => avancer(t)}>{s.geste}</button>}
              </footer>
            </li>
          );
        })}
        {dans.length === 0 && (
          <li className="o-vide-cartes">
            <b>{statut === "termine" ? "Aucune tâche terminée" : statut === "en_cours" ? "Rien en cours" : "Rien à faire"}{q && " pour cette recherche"}.</b>
            {!client && statut === "a_faire" && <span>Ajoutez une tâche dans la barre ci-dessus.</span>}
          </li>
        )}
      </ul>

      {ouverte && <FicheTache t={taches.find((x) => x.id === ouverte.id) ?? ouverte} client={client} onFermer={() => setOuverte(null)} onAvancer={avancer} />}
      {annonce && (
        <div className="o-annonce" role="status">
          <span>{annonce.texte}</span>
          {annonce.avant && <button type="button" onClick={() => (setTaches(annonce.avant), setAnnonce(null))}>Annuler</button>}
        </div>
      )}
    </main>
  );
}

function FicheTache({ t, client, onFermer, onAvancer }) {
  const s = STATUTS.find((x) => x.id === t.statut);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onFermer();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onFermer]);
  return (
    <div className="o-voile" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <aside className="o-fiche" role="dialog" aria-modal="true" aria-labelledby="o-fiche-titre">
        <header>
          <span className={`o-statut is-${t.statut}`}>{s.lib.replace(/s$/, "")}</span>
          <button type="button" className="o-fermer" onClick={onFermer} aria-label="Fermer"><X /></button>
        </header>
        <h2 id="o-fiche-titre">{t.titre}</h2>
        <dl className="o-fiche__infos">
          <div><dt>Société</dt><dd>{clientDe(t.soc).nom}</dd></div>
          <div><dt>Confiée à</dt><dd>{membre(t.pour)?.nom}</dd></div>
          <div><dt>Module</dt><dd>{t.module}</dd></div>
          <div><dt>Dates prévues</dt><dd>{t.debut ? `Du ${court(t.debut)} au ${court(t.fin)}` : "Aucune"}</dd></div>
        </dl>
        <section className="o-fiche__suivi">
          <h3>Suivi</h3>
          <ol>
            <li><time>{t.maj === 0 ? "Aujourd'hui" : t.maj === -1 ? "Hier" : `Il y a ${-t.maj} jours`}</time>Statut : {s.lib.toLowerCase()}</li>
            <li><time>2 déc.</time>Créée par Sami Trabelsi</li>
          </ol>
        </section>
        {!client && (
          <footer>
            <button type="button" className="o-b">Modifier</button>
            <button type="button" className="o-b is-plein" onClick={() => onAvancer(t)}>{s.geste}</button>
          </footer>
        )}
      </aside>
    </div>
  );
}

/* ================================================================ Styles */
const css = `
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
.o-racine { --tapis:#1E252E; --tapis-2:#262E38; --profond:#12171D; --trait:#2E3742; --texte:#DCE1E8; --doux:#9AA3AE; --vif:#7C93F7; --vif-texte:#12171D;
  --carte:#FFFFFF; --encre:#1E252E; --gris:#6B7480; --filet:#E8EBEF; --kraft:#D8B878; --kraft-2:#BF9853; --rouge:#C2412B; --rouge-pale:#FBEAE6; --bleu-pale:#E9EDFE; --vert:#2F7A55; --vert-pale:#E5F2EA;
  --titre:"Big Shoulders Display","Arial Narrow",sans-serif; --corps:"Familjen Grotesk","Segoe UI",sans-serif; --courbe:cubic-bezier(.2,0,0,1);
  min-height:100vh; background:radial-gradient(130% 90% at 50% 0%, var(--tapis-2) 0%, var(--tapis) 55%, var(--profond) 100%) fixed; color:var(--texte); font:15px/1.5 var(--corps); }
.o-racine *, .o-racine *::before, .o-racine *::after { box-sizing:border-box; }
.o-racine :where(button, input, select, a, textarea) { font:inherit; color:inherit; }
.o-racine button { cursor:pointer; }
.o-racine svg { width:18px; height:18px; flex:none; }
.o-racine :focus-visible { outline:2px solid var(--vif); outline-offset:2px; }
.o-carte :focus-visible { outline-color:#3D57D8; }

/* Boutons, liens */
.o-b { display:inline-flex; align-items:center; justify-content:center; gap:8px; height:40px; padding:0 16px; border:1px solid #D5DAE0; border-radius:10px; background:#fff; color:var(--encre) !important; font-weight:600 !important; white-space:nowrap; transition:background .15s, border-color .15s; }
.o-b:hover { border-color:var(--encre); }
.o-b.is-plein { border-color:var(--encre); background:var(--encre); color:#fff !important; } .o-b.is-plein:hover { background:#2C3542; }
.o-b.is-large { width:100%; height:46px; font-size:15.5px; }
.o-b.is-petit { height:32px; padding:0 12px; border-radius:8px; font-size:13.5px; }
.o-b:disabled { opacity:.4; cursor:default; }
.o-lien { padding:0; border:0; background:none; color:#3D57D8 !important; font-weight:600 !important; text-decoration:none; }
.o-lien:hover { text-decoration:underline; text-underline-offset:3px; }
.o-lien.is-discret { color:var(--gris) !important; font-weight:500 !important; }
.o-doux { color:var(--gris); }
.is-rouge { color:var(--rouge) !important; }

/* Coin et en-tête (repris de l'accueil) */
.o-page { max-width:1440px; margin:0 auto; padding:24px clamp(16px, 4vw, 56px) 96px; }
.o-coin { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.o-retour { display:inline-flex; align-items:center; gap:6px; height:36px; padding:0 12px 0 8px; border-radius:10px; color:var(--doux) !important; font-weight:600; text-decoration:none; }
.o-retour:hover { background:var(--tapis-2); color:var(--texte) !important; }
.o-coin__outils { display:flex; align-items:center; gap:8px; margin-left:auto; padding:8px; border-radius:14px; background:var(--profond); box-shadow:inset 0 -2px 0 var(--trait); }
.o-pastille { display:inline-flex; align-items:center; gap:7px; height:34px; padding:0 12px; border:1px solid var(--trait); border-radius:9px; background:var(--tapis); color:var(--texte) !important; font-size:13.5px; font-weight:600 !important; }
.o-pastille:first-child { background:#F4F5F7; border-color:#F4F5F7; color:var(--encre) !important; }
.o-pastille b { padding:0 6px; border-radius:99px; background:var(--vif); color:var(--vif-texte); font-size:12px; }
.o-pastille svg { width:15px; height:15px; }
.o-point { width:9px; height:9px; border-radius:50%; background:var(--encre); }
.o-avatar { display:grid; width:36px; height:36px; place-items:center; border:2px solid var(--kraft); border-radius:6px; color:var(--kraft); font:800 16px var(--titre); transform:rotate(-3deg); }
.o-tete { display:flex; align-items:flex-start; gap:28px; margin-top:26px; }
.o-tete.is-module { margin-top:18px; }
.o-tete__texte { min-width:0; }
.o-tete h1 { margin:0; color:#F2F4F7; font:800 clamp(44px, 5vw, 68px)/.92 var(--titre); }
.o-tete.is-module h1 { font-size:clamp(40px, 4.4vw, 56px); }
.o-tete p { margin:10px 0 0; max-width:64ch; color:var(--doux); font-size:15.5px; }
.o-jour { position:relative; width:92px; flex:none; color:var(--encre); text-align:center; transform:rotate(-3deg); background:#F2F0EA; box-shadow:4px 5px 0 #D9D5CA, 0 18px 26px -16px rgb(0 0 0 / .7); }
.o-jour__mois { display:block; padding:3px 0; background:var(--rouge); color:#fff; font-size:12.5px; font-weight:700; }
.o-jour b { display:block; padding-top:4px; font:800 50px/1 var(--titre); }
.o-jour__sem { display:block; padding:2px 0 8px; color:var(--gris); font-size:12.5px; }
.o-etiquette { display:inline-flex; align-items:center; gap:6px; height:34px; margin-top:16px; padding:0 14px 0 26px; border-radius:3px 14px 14px 3px; background:var(--kraft); color:var(--encre); font-size:13.5px; font-weight:600; position:relative; }
.o-etiquette::before { content:""; position:absolute; left:9px; width:8px; height:8px; border-radius:50%; background:var(--tapis); box-shadow:inset 0 0 0 2px var(--kraft-2); }
.o-etiquette b { font:800 17px/1 var(--titre); }
.o-titre-section { margin:40px 0 14px; color:#F2F4F7; font:800 30px var(--titre); }

/* Cartes */
.o-carte { border-radius:14px; background:var(--carte); color:var(--encre); box-shadow:0 20px 32px -24px rgb(0 0 0 / .9); }
.o-main { display:grid; grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr); gap:clamp(12px, 1.6vw, 22px); align-items:stretch; }
.o-action { display:flex; flex-direction:column; gap:10px; padding:20px 22px; animation:o-donne .42s var(--courbe) both; }
.o-action:nth-child(2) { animation-delay:.08s; } .o-action:nth-child(3) { animation-delay:.16s; }
@keyframes o-donne { from { opacity:0; transform:translateY(16px) rotate(-1deg); } to { opacity:1; transform:none; } }
.o-action > header { display:flex; align-items:center; gap:10px; color:var(--gris); font-size:14px; font-weight:600; }
.o-action > header svg { color:var(--gris); }
.o-action > header i { margin-left:auto; padding:0 9px; border-radius:99px; background:var(--encre); color:#fff; font:700 13px/24px var(--corps); font-style:normal; }
.o-action > header i.is-rouge { background:var(--rouge); color:#fff !important; }
.o-action > header em { margin-left:auto; padding:2px 10px; border-radius:99px; background:var(--rouge-pale); color:var(--rouge); font-size:13px; font-style:normal; font-weight:700; }
.o-action.is-retard { box-shadow:inset 0 4px 0 var(--rouge), 0 20px 32px -24px rgb(0 0 0 / .9); }
.o-action__grand { margin:0; font:800 38px/1 var(--titre); }
.o-action__moyen { margin:0; font:800 26px/1.05 var(--titre); }
.o-action p { margin:0; }
.o-action > footer { display:flex; flex-wrap:wrap; align-items:center; gap:10px 16px; margin-top:auto; padding-top:8px; }
.o-liste-action, .o-mini, .o-charge { margin:0; padding:0; list-style:none; }
.o-liste-action li { display:flex; align-items:center; gap:12px; padding:9px 0; border-bottom:1px solid var(--filet); }
.o-liste-action li:last-child { border-bottom:0; }
.o-liste-action a { display:grid; flex:1; min-width:0; color:inherit; text-decoration:none; }
.o-liste-action a:hover b { text-decoration:underline; text-underline-offset:3px; }
.o-liste-action b { font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.o-liste-action small { color:var(--gris); font-size:13px; }
.o-liste-action em { color:var(--rouge); font:800 22px var(--titre); font-style:normal; font-variant-numeric:tabular-nums; }
.o-liste-action em.is-doux { color:var(--gris); font:500 13px var(--corps); }
.o-liste-action.is-compacte li { padding:7px 0; }
.o-mini li { display:flex; justify-content:space-between; gap:12px; padding:7px 0; border-bottom:1px solid var(--filet); font-size:14px; }
.o-mini b { font-weight:600; color:var(--gris); } .o-mini b.is-ok { color:var(--vert); }
.o-charge { display:grid; gap:7px; margin-top:4px; }
.o-charge li { display:grid; grid-template-columns:64px 1fr 22px; align-items:center; gap:10px; font-size:13.5px; }
.o-charge i { height:8px; width:calc(var(--n) * 22%); min-width:4px; max-width:100%; border-radius:4px; background:var(--vif); }
.o-charge b { text-align:right; font-variant-numeric:tabular-nums; }

/* Bloc dossiers */
.o-bloc { margin-top:44px; }
.o-bloc__tete { display:flex; flex-wrap:wrap; align-items:center; gap:12px 20px; margin-bottom:14px; }
.o-bloc__tete h2 { display:flex; align-items:baseline; gap:10px; margin:0; color:#F2F4F7; font:800 30px var(--titre); }
.o-bloc__tete h2 span { color:var(--doux); font:500 15px var(--corps); }
.o-filtres { display:flex; flex-wrap:wrap; gap:6px; }
.o-filtres button { display:inline-flex; align-items:center; gap:8px; height:34px; padding:0 12px; border:1px solid var(--trait); border-radius:9px; background:var(--tapis-2); color:var(--texte) !important; font-size:13.5px; font-weight:600 !important; }
.o-filtres button b { color:var(--doux); font-variant-numeric:tabular-nums; }
.o-filtres button.is-retard b { color:#F08C76; }
.o-filtres button:hover { border-color:var(--doux); }
.o-filtres button[aria-pressed="true"] { border-color:#F4F5F7; background:#F4F5F7; color:var(--encre) !important; } .o-filtres button[aria-pressed="true"] b { color:var(--encre); }
.o-recherche { display:flex; align-items:center; gap:8px; height:38px; margin-left:auto; padding:0 12px; border-bottom:1px solid var(--trait); color:var(--doux); }
.o-recherche input { width:220px; border:0; background:none; color:var(--texte) !important; outline:none; }
.o-recherche input::placeholder { color:var(--doux); }
.o-recherche:focus-within { box-shadow:inset 0 -2px 0 var(--vif); }
.o-table-carte { overflow:hidden; }
.o-table { width:100%; border-collapse:collapse; font-size:14px; font-variant-numeric:tabular-nums; }
.o-table th, .o-table td { padding:12px 14px; border-bottom:1px solid var(--filet); text-align:left; vertical-align:middle; }
.o-table thead th { padding:11px 14px; background:#F7F8FA; color:var(--gris); font-size:13px; font-weight:600; white-space:nowrap; }
.o-table tbody th { font-weight:400; }
.o-table tbody th a { display:block; color:var(--encre); font-weight:600; text-decoration:none; }
.o-table tbody th small { color:var(--gris); font-size:12.5px; }
.o-table tbody tr { cursor:pointer; transition:background .12s; }
.o-table tbody tr:hover { background:#F8F9FB; } .o-table tbody tr:hover a { text-decoration:underline; text-underline-offset:3px; }
.o-table tbody tr:last-child > * { border-bottom:0; }
.o-table .is-num { text-align:right; }
.o-table .is-fin { width:36px; color:#B4BBC4; }
.o-etat { display:inline-flex; align-items:center; gap:6px; padding:2px 10px; border-radius:99px; font-size:12.5px; font-weight:600; white-space:nowrap; }
.o-etat::before { content:""; width:7px; height:7px; border-radius:50%; background:currentColor; }
.o-etat.is-retard { background:var(--rouge-pale); color:var(--rouge); } .o-etat.is-traiter { background:var(--bleu-pale); color:#3D57D8; }
.o-etat.is-cours { background:#F3EBDA; color:#7A5A1E; } .o-etat.is-jour { background:var(--vert-pale); color:var(--vert); }
.o-circuit { color:#3A4551; }
.o-ini { display:inline-grid; width:30px; height:30px; place-items:center; border-radius:50%; background:#EEF0F3; color:#3A4551; font-size:12px; font-weight:700; }
.o-pagine { display:flex; align-items:center; justify-content:space-between; gap:12px; height:48px; margin-top:auto; padding:0 14px; border-top:1px solid var(--filet); color:var(--gris); font-size:13.5px; font-variant-numeric:tabular-nums; }
.o-pagine__pages { display:flex; gap:4px; }
.o-pagine__pages button { display:grid; min-width:32px; height:32px; place-items:center; padding:0 8px; border:1px solid transparent; border-radius:8px; background:none; color:var(--encre) !important; font-weight:600 !important; }
.o-pagine__pages button:hover:not(:disabled) { border-color:#D5DAE0; }
.o-pagine__pages button[aria-current="page"] { background:var(--encre); color:#fff !important; }
.o-pagine__pages button:disabled { opacity:.35; cursor:default; }
.o-pagine__pages svg { width:16px; height:16px; }
.o-vide { padding:28px; color:var(--gris); text-align:center; }
.o-fiches { display:none; margin:0; padding:0; list-style:none; }

/* Collectes du client */
.o-mois { display:grid; grid-template-columns:repeat(6, minmax(0,1fr)); gap:12px; margin:0; padding:0; list-style:none; }
.o-mois li { display:grid; gap:2px; padding:16px; }
.o-mois b { font:800 24px var(--titre); }
.o-mois span { color:var(--gris); font-size:13.5px; font-weight:600; }
.o-mois .is-validee span { color:var(--vert); }
.o-mois .is-a-reprendre { box-shadow:inset 0 4px 0 var(--rouge), 0 20px 32px -24px rgb(0 0 0 / .9); } .o-mois .is-a-reprendre span { color:var(--rouge); }
.o-mois .is-transmise span { color:#3D57D8; }

/* Connexion */
.o-login { display:grid; grid-template-columns:minmax(0,1fr) minmax(440px, 38vw); min-height:100vh; }
.o-login__marque { display:flex; flex-direction:column; gap:40px; padding:36px clamp(28px, 5vw, 88px) 28px; }
.o-login__logo { width:auto; height:54px; align-self:flex-start; opacity:.92; }
.o-login__heros { display:flex; align-items:center; gap:clamp(24px, 3vw, 44px); margin:auto 0; }
.o-tuiles { display:grid; grid-template-columns:repeat(2, 64px); gap:10px; flex:none; }
.o-tuiles span { display:grid; height:64px; place-items:center; border-radius:12px; background:var(--carte); color:#0E2A4A; font:800 34px/1 var(--titre); box-shadow:0 18px 26px -18px rgb(0 0 0 / .9);
  animation:o-tuile .62s var(--courbe) both; animation-delay:calc(var(--i) * 90ms + 80ms); }
.o-tuiles span:nth-child(1) { --dx:60px; --dy:40px; --r:-14deg; } .o-tuiles span:nth-child(2) { --dx:-20px; --dy:52px; --r:9deg; }
.o-tuiles span:nth-child(3) { --dx:70px; --dy:-24px; --r:12deg; } .o-tuiles span:nth-child(4) { --dx:-36px; --dy:-30px; --r:-8deg; }
@keyframes o-tuile { from { opacity:0; transform:translate(var(--dx), var(--dy)) rotate(var(--r)) scale(.92); } to { opacity:1; transform:none; } }
.o-login__heros h1 { margin:0; color:#F2F4F7; font:800 clamp(64px, 7.6vw, 124px)/.86 var(--titre); }
.o-login__heros p { margin:14px 0 0; color:var(--doux); font-size:18px; }
.o-login__valeurs { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:24px; margin:0; padding:22px 0 0; border-top:1px solid var(--trait); list-style:none; }
.o-login__valeurs li { display:grid; grid-template-columns:auto 1fr; gap:2px 12px; }
.o-login__valeurs svg { grid-row:span 2; width:20px; height:20px; margin-top:2px; color:var(--kraft); }
.o-login__valeurs b { color:#F2F4F7; font-weight:600; } .o-login__valeurs span { color:var(--doux); font-size:14px; }
.o-login__pied { margin:0; color:#7D8792; font-size:12.5px; }
.o-login__panneau { display:flex; flex-direction:column; justify-content:center; gap:26px; padding:40px clamp(28px, 4vw, 72px); background:linear-gradient(180deg, rgb(255 255 255 / .035), rgb(255 255 255 / .015)); border-left:1px solid var(--trait); }
.o-login__date { margin:0; color:var(--doux); font-size:14px; }
.o-login__aide { margin:0; color:var(--doux); font-size:13.5px; }
.o-pile-login { position:relative; }
.o-pile-login__dos { position:absolute; inset:0; border-radius:16px; background:var(--tapis-2); border:1px solid var(--trait); transform:rotate(-4deg) translate(-10px, 8px); animation:o-voile .5s ease .35s both; }
.o-pile-login__dos.is-2 { transform:rotate(3deg) translate(10px, 6px); background:#2B3440; }
.o-login__carte { position:relative; display:grid; gap:14px; padding:32px 32px 26px; border-radius:16px; animation:o-donne .46s var(--courbe) .42s both; }
.o-login__carte h2 { margin:0; font:800 34px/1 var(--titre); }
.o-login__icone { width:30px !important; height:30px !important; color:#3D57D8; } .o-login__icone.is-ok { color:var(--vert); }
.o-aide { margin:-6px 0 4px; color:var(--gris); }
.o-champ { display:grid; gap:6px; }
.o-champ > span:first-child { font-size:14px; font-weight:600; }
.o-champ input { width:100%; height:46px; padding:0 14px; border:1px solid #CDD3DA; border-radius:10px; background:#fff; font-size:15.5px; color:var(--encre) !important; transition:border-color .15s, box-shadow .15s; }
.o-champ input:focus { border-color:#3D57D8; outline:none; box-shadow:0 0 0 3px rgb(61 87 216 / .18); }
.o-champ input[aria-invalid="true"] { border-color:var(--rouge); }
.o-champ__mdp { position:relative; display:block; }
.o-champ__mdp input { padding-right:48px; }
.o-champ__mdp button { position:absolute; top:4px; right:4px; display:grid; width:38px; height:38px; place-items:center; border:0; border-radius:8px; background:none; color:var(--gris) !important; }
.o-champ__mdp button:hover { background:#F1F3F5; }
.o-erreur { margin:0; padding:10px 12px; border-radius:10px; background:var(--rouge-pale); color:#8E2A18; font-size:14px; }
.o-login__carte .o-lien { justify-self:center; }
.o-code { display:flex; gap:8px; margin:0; padding:0; border:0; }
.o-code input { width:100%; height:56px; border:1px solid #CDD3DA; border-radius:10px; text-align:center; font:800 28px var(--titre); color:var(--encre) !important; }
.o-code input:focus { border-color:#3D57D8; outline:none; box-shadow:0 0 0 3px rgb(61 87 216 / .18); }

/* Tableau de bord fixe : tout tient dans la fenêtre, seules les listes défilent dans leur carte */
.o-tete.is-compacte { align-items:center; gap:22px; margin-top:14px; }
.o-tete.is-compacte .o-jour { width:74px; } .o-tete.is-compacte .o-jour b { font-size:40px; }
.o-tete.is-compacte h1 { font-size:clamp(40px, 4vw, 54px); }
.o-tete.is-compacte p { margin-top:6px; }
.o-tete.is-compacte .o-etiquette { margin:0 0 0 auto; flex:none; }
.o-plan { display:grid; gap:24px; margin-top:24px; }
.o-titre-colonne { margin:0 0 12px; color:#F2F4F7; font:800 26px var(--titre); }
@media (min-width:1024px) and (min-height:680px) {
  .o-page.is-fixe { display:flex; flex-direction:column; height:100vh; overflow:hidden; padding-bottom:20px; }
  .o-page.is-fixe .o-plan { flex:1; min-height:0; grid-template-rows:auto minmax(0,1fr); gap:22px; }
  .o-page.is-fixe .o-colonne .o-main { height:clamp(150px, 25vh, 290px); grid-template-columns:minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr); }
  .o-page.is-fixe .o-colonne .o-main > :first-child { grid-column:auto; }
  .o-colonne .o-action { min-height:0; overflow:hidden; padding:16px 18px; gap:8px; }
  .o-colonne .o-mini, .o-colonne .o-charge { min-height:0; overflow:hidden; }
  .o-colonne .o-liste-action { min-height:0; overflow:hidden; -webkit-mask-image:linear-gradient(#000 calc(100% - 22px), transparent); mask-image:linear-gradient(#000 calc(100% - 22px), transparent); }
  .o-colonne .o-action__grand { font-size:32px; } .o-colonne .o-action__moyen { font-size:22px; }
  .o-colonne .o-action > footer { padding-top:4px; }
  .o-zone { display:flex; flex-direction:column; min-height:0; margin-top:0; }
  .o-zone .o-bloc__tete { margin-bottom:10px; } .o-zone .o-bloc__tete h2 { font-size:26px; }
  .o-zone .o-table-carte { --pagine:1; display:flex; flex-direction:column; flex:1; min-height:0; overflow:hidden; }
  .o-zone .o-table tbody tr { height:45px; }
  .o-zone .o-table th, .o-zone .o-table td { padding-top:0; padding-bottom:0; white-space:nowrap; }
  .o-zone .o-table tbody th a { display:inline; }
  .o-zone .o-table tbody th small { margin-left:8px; }
  .o-zone .o-table .is-coupe { width:34%; max-width:0; overflow:hidden; text-overflow:ellipsis; }
  .o-zone .o-table tbody th { max-width:0; width:24%; overflow:hidden; text-overflow:ellipsis; }
  .o-zone .o-table tbody tr:last-child > * { border-bottom:1px solid var(--filet); }
  .o-zone .o-mois { flex:1; min-height:0; grid-template-columns:repeat(6, minmax(0,1fr)); grid-auto-rows:minmax(0,1fr); gap:10px; }
  .o-zone .o-mois li { min-height:0; align-content:space-between; padding:10px 14px; }
  .o-zone .o-mois b { font-size:clamp(18px, 2.4vh, 24px); }
}
@media (min-width:1024px) and (max-height:900px) {
  .o-page.is-fixe { padding-top:16px; }
  .o-page.is-fixe .o-tete.is-compacte { margin-top:8px; gap:18px; }
  .o-page.is-fixe .o-tete.is-compacte .o-jour { width:60px; } .o-page.is-fixe .o-tete.is-compacte .o-jour b { font-size:32px; }
  .o-page.is-fixe .o-tete.is-compacte h1 { font-size:40px; }
  .o-page.is-fixe .o-plan { margin-top:16px; gap:16px; }
  .o-page.is-fixe .o-titre-colonne { margin-bottom:8px; font-size:22px; }
}

@media (min-width:1024px) and (max-width:1279px) { .o-zone .o-table tbody th small { display:none; } }

/* Mes tâches */
.o-ajout { display:flex; align-items:center; gap:10px; margin-top:26px; padding:8px 8px 8px 16px; }
.o-ajout > svg { color:var(--gris); }
.o-ajout input { flex:1; min-width:0; height:40px; border:0; background:none; font-size:16px; color:var(--encre) !important; outline:none; }
.o-ajout select { max-width:220px; height:40px; padding:0 10px; border:1px solid #D5DAE0; border-radius:10px; background:#F7F8FA; color:var(--encre) !important; }
.o-piles { display:flex; flex-wrap:wrap; align-items:flex-end; gap:16px; margin-top:30px; padding-top:14px; }
.o-pile { position:relative; width:200px; height:84px; padding:0; border:0; background:none; text-align:left; }
.o-pile__dos { position:absolute; inset:0; border-radius:14px; background:var(--tapis-2); border:1px solid var(--trait); transform:translateY(-6px) rotate(-1.5deg); transition:transform .25s var(--courbe); }
.o-pile__dos.is-2 { transform:translateY(-12px) rotate(1.5deg); }
.o-pile__face { position:absolute; inset:0; display:flex; flex-direction:column; justify-content:space-between; padding:14px 16px; border:1px solid var(--trait); border-radius:14px; background:#2A333E; transition:background .2s, transform .25s var(--courbe); }
.o-pile__face b { color:#F2F4F7; font:700 23px/1 var(--titre); }
.o-pile__face i { align-self:flex-start; padding:0 9px; border-radius:99px; background:var(--vif); color:var(--vif-texte); font:700 13px/24px var(--corps); font-style:normal; }
.o-pile:hover .o-pile__face { transform:translateY(-3px); }
.o-pile:hover .o-pile__dos.is-2 { transform:translateY(-16px) rotate(2.5deg); }
.o-pile[aria-selected="true"] .o-pile__face { background:#fff; border-color:#fff; } .o-pile[aria-selected="true"] b { color:var(--encre); }
.o-pile[aria-selected="true"] .o-pile__face i { background:var(--encre); color:#fff; }
.o-piles__outils { display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin-left:auto; }
.o-qui { display:inline-flex; align-items:center; gap:8px; height:38px; padding:0 10px; border:1px solid var(--trait); border-radius:10px; background:var(--tapis-2); color:var(--doux); }
.o-qui select { border:0; background:none; color:var(--texte) !important; font-weight:600; outline:none; }
.o-qui select option { color:#1E252E; }
.o-recherche.is-sombre { margin-left:0; }
.o-recherche.is-sombre input { width:180px; }
.o-cartes { display:grid; grid-template-columns:repeat(auto-fill, minmax(280px, 1fr)); gap:16px; margin:22px 0 0; padding:0; list-style:none; }
.o-tache { display:flex; flex-direction:column; gap:8px; min-height:178px; padding:18px; animation:o-donne .35s var(--courbe) both; animation-delay:calc(var(--k) * 45ms); }
.o-tache.is-en_cours { box-shadow:inset 0 4px 0 var(--vif), 0 20px 32px -24px rgb(0 0 0 / .9); }
.o-tache.is-termine { background:#F4F5F7; }
.o-tache.is-termine .o-tache__ouvrir { color:var(--gris) !important; text-decoration:line-through; text-decoration-color:#B4BBC4; }
.o-tache__ouvrir { padding:0; border:0; background:none; color:var(--encre) !important; font-size:16.5px; font-weight:600 !important; line-height:1.3; text-align:left; }
.o-tache__ouvrir:hover { text-decoration:underline; text-underline-offset:3px; }
.o-tache__soc { display:inline-flex; align-items:center; gap:6px; color:#3A4551; font-size:13.5px; }
.o-tache__soc svg { width:15px; height:15px; color:var(--gris); }
.o-tache__meta { display:flex; flex-wrap:wrap; gap:6px 12px; color:var(--gris); font-size:13px; }
.o-module { padding:1px 8px; border-radius:6px; background:#F1F3F5; color:#3A4551; font-weight:600; }
.o-tache > footer { display:flex; align-items:center; gap:10px; margin-top:auto; padding-top:10px; border-top:1px solid var(--filet); font-size:12.5px; }
.o-tache > footer .o-b { margin-left:auto; }
.o-vide-cartes { grid-column:1 / -1; display:grid; gap:4px; padding:40px 0; color:var(--doux); text-align:center; }
.o-vide-cartes b { color:#F2F4F7; font:700 24px var(--titre); }
.o-annonce { position:fixed; right:18px; bottom:18px; z-index:70; display:flex; align-items:center; gap:16px; max-width:calc(100vw - 36px); padding:12px 12px 12px 18px; border-radius:12px; background:#fff; color:var(--encre); box-shadow:0 16px 36px rgb(0 0 0 / .4); }
.o-annonce button { height:32px; padding:0 12px; border:1px solid #D5DAE0; border-radius:8px; background:#fff; font-weight:600 !important; }
.o-voile { position:fixed; inset:0; z-index:60; display:flex; justify-content:flex-end; background:rgb(10 13 17 / .55); animation:o-voile .2s ease both; }
@keyframes o-voile { from { opacity:0; } }
.o-fiche { display:flex; flex-direction:column; gap:16px; width:min(460px, 100%); height:100%; overflow:auto; padding:22px 26px; background:#fff; color:var(--encre); animation:o-tire .28s var(--courbe) both; }
@keyframes o-tire { from { transform:translateX(40px); opacity:0; } }
.o-fiche > header { display:flex; align-items:center; justify-content:space-between; }
.o-fermer { display:grid; width:38px; height:38px; place-items:center; border:0; border-radius:10px; background:#F1F3F5; }
.o-statut { padding:3px 10px; border-radius:99px; background:#F1F3F5; font-size:13px; font-weight:600; }
.o-statut.is-en_cours { background:var(--bleu-pale); color:#3D57D8; } .o-statut.is-termine { background:var(--vert-pale); color:var(--vert); }
.o-fiche h2 { margin:0; font:800 32px/1.02 var(--titre); }
.o-fiche__infos { display:grid; grid-template-columns:1fr 1fr; gap:14px; margin:0; }
.o-fiche__infos dt { color:var(--gris); font-size:13px; } .o-fiche__infos dd { margin:2px 0 0; font-weight:600; }
.o-fiche__suivi h3 { margin:0 0 8px; font:700 20px var(--titre); }
.o-fiche__suivi ol { margin:0; padding:0; list-style:none; }
.o-fiche__suivi li { display:grid; grid-template-columns:96px 1fr; gap:10px; padding:8px 0; border-bottom:1px solid var(--filet); font-size:14px; }
.o-fiche__suivi time { color:var(--gris); }
.o-fiche > footer { display:flex; justify-content:flex-end; gap:8px; margin-top:auto; padding-top:16px; border-top:1px solid var(--filet); }

@media (prefers-reduced-motion:reduce) { .o-racine *, .o-racine *::before, .o-racine *::after { animation:none !important; transition:none !important; } }
@media (max-width:1180px) { .o-main { grid-template-columns:1fr 1fr; } .o-main > :first-child { grid-column:1 / -1; } .o-mois { grid-template-columns:repeat(3, minmax(0,1fr)); } }
@media (max-width:1023px) {
  .o-table { display:none; }
  .o-fiches { display:grid; }
  .o-fiches li a { display:grid; grid-template-columns:1fr auto; gap:4px 10px; padding:14px 16px; border-bottom:1px solid var(--filet); color:inherit; text-decoration:none; }
  .o-fiches li:last-child a { border-bottom:0; }
  .o-fiches small { grid-column:1 / -1; color:var(--gris); font-size:13px; }
  .o-recherche { margin-left:0; } .o-recherche input { width:100%; }
  .o-login { grid-template-columns:minmax(0,1fr); }
  .o-login__marque { gap:28px; padding-bottom:12px; }
  .o-login__heros { margin:0; }
  .o-login__valeurs { display:none; }
  .o-login__panneau { justify-content:flex-start; border-left:0; border-top:1px solid var(--trait); }
  .o-login__pied { order:9; }
}
@media (max-width:767px) {
  .o-page { padding:14px 12px 96px; }
  .o-coin__outils .o-pastille:not(:first-child) { display:none; }
  .o-tete { gap:16px; } .o-tete .o-jour { width:72px; } .o-jour b { font-size:38px; }
  .o-main { grid-template-columns:minmax(0,1fr); } .o-main > :first-child { grid-column:auto; }
  .o-mois { grid-template-columns:repeat(2, minmax(0,1fr)); }
  .o-piles { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:10px; }
  .o-pile { width:auto; height:72px; } .o-pile__face { padding:10px 12px; } .o-pile__face b { font-size:19px; }
  .o-piles__outils { grid-column:1 / -1; margin:0; } .o-piles__outils > * { flex:1 1 0; min-width:0; } .o-qui select { min-width:0; width:100%; } .o-recherche.is-sombre input { width:100%; }
  .o-ajout { flex-wrap:wrap; } .o-ajout input { flex:1 1 calc(100% - 40px); } .o-ajout select { flex:1; min-width:0; max-width:none; }
  .o-login__logo { height:40px; }
  .o-tuiles { grid-template-columns:repeat(2, 44px); gap:6px; } .o-tuiles span { height:44px; font-size:24px; border-radius:9px; }
  .o-login__heros { flex-direction:column; align-items:flex-start; gap:18px; } .o-login__heros h1 { font-size:54px; } .o-login__heros p { font-size:16px; }
  .o-login__panneau { padding:24px 16px 40px; }
  .o-login__carte { padding:26px 20px 22px; }
  .o-tete.is-compacte { flex-wrap:wrap; } .o-tete.is-compacte .o-etiquette { margin:0; }
}
`;

/* ---------------------------------------------------------------- Démonstration */
const ECRANS = [
  { id: "login", lib: "Connexion" },
  { id: "tableau", lib: "Tableau de bord" },
  { id: "taches", lib: "Mes tâches" },
];
function App() {
  const q = new URLSearchParams(location.search);
  const [ecran, setEcran] = useState(() => q.get("e") ?? "tableau");
  const [role, setRole] = useState(() => q.get("r") ?? "resp");
  useEffect(() => history.replaceState(null, "", `?e=${ecran}&r=${role}`), [ecran, role]);
  const [demo, setDemo] = useState(true);
  const b = (actif) => ({ height: 30, padding: "0 11px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer", font: "13px system-ui" });
  return (
    <div className="o-racine">
      <style>{css}</style>
      {ecran === "login" ? <Connexion key="l" /> : ecran === "tableau" ? <TableauDeBord key={`t${role}`} role={role} /> : <Taches key={`k${role}`} role={role} />}
      <nav aria-label="Démonstration" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 12, maxWidth: "calc(100vw - 24px)", zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .45)" }}>
        <button onClick={() => setDemo((v) => !v)} aria-expanded={demo} title={demo ? "Replier la démonstration" : "Ouvrir la démonstration"} style={b(false)}>{demo ? "×" : "Démo"}</button>
        {demo && ECRANS.map((x) => <button key={x.id} onClick={() => (setEcran(x.id), scrollTo(0, 0))} aria-current={ecran === x.id ? "page" : undefined} style={b(ecran === x.id)}>{x.lib}</button>)}
        {demo && ecran !== "login" && (
          <>
            <span style={{ width: 1, background: "#444", margin: "4px 4px" }} />
            {Object.values(ROLES).map((r) => <button key={r.id} onClick={() => setRole(r.id)} aria-pressed={role === r.id} style={b(role === r.id)}>{r.lib}</button>)}
          </>
        )}
      </nav>
    </div>
  );
}

createRoot(document.getElementById("app")).render(<App />);
