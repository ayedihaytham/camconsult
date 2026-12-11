// Maquette (non livrée) : Paramètres (/parametres, administrateur) refait de zéro sur la table. Rien de l'ancien écran : ni cartes
// shadcn empilées, ni dialogues de confirmation génériques.
// On garde ce qui existe : profil affiché (nom, fonction) ; identifiants de connexion (identifiant, mot de passe actuel exigé,
// nouveau mot de passe avec générateur) ; double authentification (QR, code à 6 chiffres, codes de secours) ; administrateurs (liste,
// ajout avec mot de passe provisoire, désactivation, sessions) ; contenu du cabinet (sociétés, employés, dossiers, fichiers,
// messages) ; sauvegarde (téléchargement JSON, restauration) ; zone sensible (tout effacer).
//   1. Le tiroir : une fiche par sujet, fermée sur son résumé ; la fiche cliquée s'ouvre sur place.
//   2. Le carnet : un index des sujets à gauche, la page du sujet à droite.
//   3. La page unique : tout sur une feuille, le résumé en marge ; la zone sensible à part, en bas.
// Données de démonstration ; aucune requête ; aucun vrai mot de passe.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertTriangle, Archive, Building2, Check, Download, FileText, Folder, KeyRound, LogOut, MessageSquare, QrCode, RefreshCw,
  ShieldCheck, Upload, UserCog, UserPlus, Users, UserX,
} from "lucide-react";
import { Carte, Champ, Coin, Confirmer, Demo, Menu, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const ADMINS = [
  { id: "a1", nom: "Mohamed Ayedi", ident: "m.ayedi", actif: true, moi: true, sessions: 2, vu: "aujourd'hui, 09:12" },
  { id: "a2", nom: "Sarra Ben Youssef", ident: "s.benyoussef", actif: true, sessions: 1, vu: "hier, 17:40" },
  { id: "a3", nom: "Karim Jlassi", ident: "k.jlassi", actif: false, sessions: 0, vu: "03/10/2026" },
];
const CONTENU = [
  { lib: "Sociétés", n: 48, icone: Building2 }, { lib: "Employés", n: 9, icone: Users }, { lib: "Dossiers", n: 312, icone: Folder },
  { lib: "Fichiers", n: 5873, icone: FileText }, { lib: "Messages", n: 1204, icone: MessageSquare },
];

function useParametres() {
  const [profil, setProfil] = useState({ nom: "Mohamed Ayedi", fonction: "Expert-comptable associé" });
  const [admins, setAdmins] = useState(ADMINS);
  const [deuxFa, setDeuxFa] = useState(false);
  const [carte, setCarte] = useState(null);
  const [dire, annonce] = useAnnonce();
  return { profil, setProfil, admins, setAdmins, deuxFa, setDeuxFa, carte, setCarte, dire, annonce };
}
const n = (x) => new Intl.NumberFormat("fr-FR").format(x);

/* ---------------------------------------------------------------- Les sujets (contenu commun aux trois directions) */
function Profil({ p }) {
  return (
    <form className="za-form" onSubmit={(e) => (e.preventDefault(), p.dire("Profil enregistré"))}>
      <div className="q-grille">
        <Champ lib="Nom affiché"><input value={p.profil.nom} onChange={(e) => p.setProfil((x) => ({ ...x, nom: e.target.value }))} /></Champ>
        <Champ lib="Fonction" aide="Visible par l'équipe et sur les documents envoyés aux clients."><input value={p.profil.fonction} onChange={(e) => p.setProfil((x) => ({ ...x, fonction: e.target.value }))} /></Champ>
      </div>
      <div className="za-pied"><button type="submit" className="q-b is-plein">Enregistrer le profil</button></div>
    </form>
  );
}
function Connexion({ p }) {
  const [nouveau, setNouveau] = useState("");
  const [actuel, setActuel] = useState("");
  return (
    <form className="za-form" onSubmit={(e) => (e.preventDefault(), setActuel(""), setNouveau(""), p.dire("Identifiants mis à jour"))}>
      <div className="q-grille">
        <Champ lib="Identifiant"><input defaultValue="m.ayedi" autoComplete="username" /></Champ>
        <Champ lib="Mot de passe actuel" aide="Exigé pour tout changement d'identifiant ou de mot de passe."><input type="password" value={actuel} onChange={(e) => setActuel(e.target.value)} autoComplete="current-password" /></Champ>
        <Champ lib="Nouveau mot de passe" aide="12 caractères au moins." large>
          <span className="za-generer">
            <input type="text" value={nouveau} onChange={(e) => setNouveau(e.target.value)} autoComplete="new-password" spellCheck={false} />
            <button type="button" className="q-b is-petit" onClick={() => setNouveau("exemple-genere-demo")}><RefreshCw aria-hidden="true" />Générer</button>
          </span>
        </Champ>
      </div>
      <div className="za-pied"><button type="submit" className="q-b is-plein" disabled={!actuel}>Changer les identifiants</button></div>
    </form>
  );
}
function DoubleAuth({ p }) {
  const [etape, setEtape] = useState(0);
  const [code, setCode] = useState("");
  if (p.deuxFa) {
    return (
      <div className="za-form">
        <p className="za-etat is-ok"><ShieldCheck aria-hidden="true" />Activée : un code de l'application d'authentification est demandé à chaque connexion.</p>
        <div className="za-pied is-gauche">
          <button type="button" className="q-b" onClick={() => p.dire("8 nouveaux codes de secours : téléchargés")}><Download aria-hidden="true" />Nouveaux codes de secours</button>
          <button type="button" className="q-b" onClick={() => p.setCarte({ t: "2fa-off" })}>Désactiver</button>
        </div>
      </div>
    );
  }
  if (etape === 0) {
    return (
      <div className="za-form">
        <p className="za-etat is-attention"><AlertTriangle aria-hidden="true" />Désactivée : le mot de passe seul protège ce compte administrateur.</p>
        <div className="za-pied is-gauche"><button type="button" className="q-b is-plein" onClick={() => setEtape(1)}><QrCode aria-hidden="true" />Activer la double authentification</button></div>
      </div>
    );
  }
  return (
    <div className="za-form za-qr">
      <div className="za-qr__image" aria-label="QR code de démonstration" role="img"><QrCode aria-hidden="true" /></div>
      <ol>
        <li>Scannez ce code avec votre application d'authentification.</li>
        <li>
          <Champ lib="Code à 6 chiffres"><input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="za-code" /></Champ>
        </li>
        <li>Gardez les codes de secours : ils remplacent l'application si vous la perdez.</li>
      </ol>
      <div className="za-pied">
        <button type="button" className="q-b" onClick={() => setEtape(0)}>Annuler</button>
        <button type="button" className="q-b is-plein" disabled={code.length !== 6} onClick={() => (p.setDeuxFa(true), p.dire("Double authentification activée ; codes de secours téléchargés"))}>Vérifier et activer</button>
      </div>
    </div>
  );
}
function Administrateurs({ p }) {
  return (
    <div className="za-form">
      <ul className="za-admins">
        {p.admins.map((a) => (
          <li key={a.id} className={a.actif ? "" : "is-inactif"}>
            <span className="za-ini" aria-hidden="true">{a.nom.split(" ").map((x) => x[0]).join("").slice(0, 2)}</span>
            <span className="za-admins__nom"><b>{a.nom}{a.moi && <small> (vous)</small>}</b><small>{a.ident} · vu {a.vu}</small></span>
            <span className={`q-ton ${a.actif ? "is-vert" : "is-gris"}`}>{a.actif ? `${a.sessions} session${a.sessions > 1 ? "s" : ""}` : "Désactivé"}</span>
            {!a.moi ? (
              <Menu libelle={`Actions sur ${a.nom}`} items={[
                a.actif && a.sessions > 0 && { lib: "Fermer ses sessions", icone: LogOut, onClick: () => p.dire(`Sessions de ${a.nom} fermées`) },
                a.actif ? { lib: "Désactiver", icone: UserX, rouge: true, onClick: () => p.setCarte({ t: "desactiver", a }) }
                  : { lib: "Réactiver", icone: UserCog, onClick: () => (p.setAdmins((x) => x.map((y) => (y.id === a.id ? { ...y, actif: true } : y))), p.dire(`${a.nom} réactivé`)) },
              ]} />
            ) : <span />}
          </li>
        ))}
      </ul>
      <div className="za-pied is-gauche"><button type="button" className="q-b" onClick={() => p.setCarte({ t: "ajout" })}><UserPlus aria-hidden="true" />Ajouter un administrateur</button></div>
    </div>
  );
}
function Donnees({ p }) {
  return (
    <div className="za-form">
      <ul className="za-contenu">{CONTENU.map((c) => <li key={c.lib}><c.icone aria-hidden="true" /><b>{n(c.n)}</b><small>{c.lib}</small></li>)}</ul>
      <div className="za-pied is-gauche">
        <button type="button" className="q-b" onClick={() => p.dire("Sauvegarde téléchargée : camconsult-2026-12-11.json")}><Download aria-hidden="true" />Télécharger une sauvegarde</button>
        <button type="button" className="q-b" onClick={() => p.setCarte({ t: "restaurer" })}><Upload aria-hidden="true" />Restaurer…</button>
      </div>
    </div>
  );
}
function Sensible({ p }) {
  return (
    <div className="za-form">
      <p className="q-doux">Efface toutes les sociétés, dossiers, fichiers, tâches et messages du cabinet. Les comptes administrateurs restent. Téléchargez une sauvegarde avant.</p>
      <div className="za-pied is-gauche"><button type="button" className="q-b za-danger" onClick={() => p.setCarte({ t: "effacer" })}><AlertTriangle aria-hidden="true" />Tout effacer…</button></div>
    </div>
  );
}
const SUJETS = [
  { k: "profil", lib: "Profil", icone: UserCog, C: Profil, resume: (p) => `${p.profil.nom}, ${p.profil.fonction}` },
  { k: "connexion", lib: "Connexion", icone: KeyRound, C: Connexion, resume: () => "Identifiant m.ayedi ; mot de passe changé il y a 4 mois" },
  { k: "2fa", lib: "Double authentification", icone: ShieldCheck, C: DoubleAuth, resume: (p) => (p.deuxFa ? "Activée" : "Désactivée"), alerte: (p) => !p.deuxFa },
  { k: "admins", lib: "Administrateurs", icone: Users, C: Administrateurs, resume: (p) => `${p.admins.filter((a) => a.actif).length} actifs sur ${p.admins.length}` },
  { k: "donnees", lib: "Données du cabinet", icone: Archive, C: Donnees, resume: () => `${n(5873)} fichiers ; dernière sauvegarde il y a 12 jours` },
  { k: "sensible", lib: "Zone sensible", icone: AlertTriangle, C: Sensible, resume: () => "Effacer toutes les données", rouge: true },
];

/** Les cartes : ajout d'administrateur, désactivation, restauration, effacement, désactivation 2FA. */
function Cartes({ p }) {
  const c = p.carte;
  const [mot, setMot] = useState("");
  if (!c) return null;
  const fermer = () => (setMot(""), p.setCarte(null));
  if (c.t === "desactiver")
    return <Confirmer titre={`Désactiver ${c.a.nom} ?`} action="Désactiver" onFermer={fermer}
      texte={`Ses ${c.a.sessions} session${c.a.sessions > 1 ? "s" : ""} se ferment et il ne pourra plus se connecter. Vous pourrez le réactiver.`}
      onOui={() => { const a = p.admins; p.setAdmins((x) => x.map((y) => (y.id === c.a.id ? { ...y, actif: false, sessions: 0 } : y))); p.dire(`${c.a.nom} désactivé`, () => p.setAdmins(a)); }} />;
  if (c.t === "2fa-off")
    return <Confirmer titre="Désactiver la double authentification ?" action="Désactiver" onFermer={fermer}
      texte="Le mot de passe seul protégera ce compte administrateur. Les codes de secours actuels ne fonctionneront plus." onOui={() => (p.setDeuxFa(false), p.dire("Double authentification désactivée"))} />;
  if (c.t === "ajout")
    return (
      <Carte titre="Ajouter un administrateur" sous="Il choisira son propre mot de passe à la première connexion." onFermer={fermer}
        pied={<><button type="button" className="q-b" onClick={fermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (p.setAdmins((x) => [...x, { id: `a${x.length + 1}`, nom: "Nouvel administrateur", ident: "nouvel.admin", actif: true, sessions: 0, vu: "jamais" }]), fermer(), p.dire("Administrateur ajouté ; transmettez-lui son mot de passe provisoire"))}>Ajouter</button></>}>
        <div className="q-grille">
          <Champ lib="Nom"><input /></Champ>
          <Champ lib="Identifiant"><input autoComplete="off" /></Champ>
          <Champ lib="Mot de passe provisoire" aide="Affiché une seule fois ; il devra le changer." large><input type="text" autoComplete="new-password" spellCheck={false} /></Champ>
        </div>
      </Carte>
    );
  if (c.t === "restaurer")
    return (
      <Carte titre="Restaurer une sauvegarde" sous="Les données actuelles sont remplacées par celles du fichier." onFermer={fermer} teinte="var(--ambre)"
        pied={<><button type="button" className="q-b" onClick={fermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (fermer(), p.dire("Sauvegarde du 29/11/2026 restaurée"))}>Restaurer (démo)</button></>}>
        <div className="q-depot"><Upload aria-hidden="true" /><p><b>Déposez le fichier .json</b> d'une sauvegarde CamConsult, ou choisissez-le.</p></div>
      </Carte>
    );
  return (
    <Carte titre="Tout effacer ?" sous="48 sociétés, 312 dossiers, 5 873 fichiers et 1 204 messages seront effacés. Rien ne pourra être récupéré sans sauvegarde." onFermer={fermer} teinte="var(--rouge)"
      pied={<><button type="button" className="q-b" onClick={fermer}>Annuler</button><button type="button" className="q-b is-rouge" disabled={mot !== "EFFACER"} onClick={() => (fermer(), p.dire("Données du cabinet effacées"))}>Tout effacer</button></>}>
      <Champ lib="Tapez EFFACER pour confirmer"><input value={mot} onChange={(e) => setMot(e.target.value)} autoComplete="off" /></Champ>
    </Carte>
  );
}
function Tete({ sous }) {
  return <header className="u-tete"><div><h1>Paramètres</h1><p>{sous}</p></div></header>;
}

/* ---------------------------------------------------------------- 1. Le tiroir */
function Tiroir() {
  const p = useParametres();
  const [ouvert, setOuvert] = useState("2fa");
  return (
    <main className="q-page">
      <Coin />
      <Tete sous="Votre compte et le cabinet. Chaque fiche montre où vous en êtes ; cliquez-la pour la modifier sur place." />
      <ul className="za1-fiches">
        {SUJETS.map((s) => {
          const o = ouvert === s.k;
          return (
            <li key={s.k} className={`za1-fiche ${o ? "is-ouverte" : ""} ${s.rouge ? "is-rouge" : ""}`}>
              <button type="button" className="za1-tete" aria-expanded={o} onClick={() => setOuvert(o ? null : s.k)}>
                <s.icone aria-hidden="true" />
                <span><b>{s.lib}</b><small>{s.resume(p)}</small></span>
                {s.alerte?.(p) && <span className="q-ton is-ambre">À faire</span>}
              </button>
              {o && <div className="za1-corps"><s.C p={p} /></div>}
            </li>
          );
        })}
      </ul>
      <Cartes p={p} />{p.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Le carnet */
function Carnet() {
  const p = useParametres();
  const [k, setK] = useState("profil");
  const s = SUJETS.find((x) => x.k === k);
  return (
    <main className="q-page">
      <Coin />
      <Tete sous="Votre compte et le cabinet, un sujet par page." />
      <div className="za2-carnet">
        <nav aria-label="Sujets" className="za2-index">
          {SUJETS.map((x) => (
            <button key={x.k} type="button" aria-current={k === x.k ? "page" : undefined} className={x.rouge ? "is-rouge-doux" : ""} onClick={() => setK(x.k)}>
              <x.icone aria-hidden="true" /><span><b>{x.lib}</b><small>{x.resume(p)}</small></span>
              {x.alerte?.(p) && <span className="za2-point" aria-label="À faire" />}
            </button>
          ))}
        </nav>
        <section className="za2-page" aria-labelledby="za2-titre">
          <h2 id="za2-titre"><s.icone aria-hidden="true" />{s.lib}</h2>
          <s.C p={p} />
        </section>
      </div>
      <Cartes p={p} />{p.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 3. La page unique */
function PageUnique() {
  const p = useParametres();
  const groupes = [["Votre compte", ["profil", "connexion", "2fa"]], ["Le cabinet", ["admins", "donnees"]]];
  return (
    <main className="q-page">
      <Coin />
      <Tete sous="Tout sur une feuille. La zone sensible est à part, en bas." />
      {groupes.map(([titre, ks]) => (
        <section key={titre} className="za3-feuille" aria-label={titre}>
          <h2>{titre}</h2>
          {ks.map((k) => {
            const s = SUJETS.find((x) => x.k === k);
            return (
              <div key={k} className="za3-sujet">
                <aside><s.icone aria-hidden="true" /><b>{s.lib}</b><small>{s.resume(p)}</small></aside>
                <s.C p={p} />
              </div>
            );
          })}
        </section>
      ))}
      <section className="za3-sensible" aria-labelledby="za3-s"><h2 id="za3-s"><AlertTriangle aria-hidden="true" />Zone sensible</h2><Sensible p={p} /></section>
      <Cartes p={p} />{p.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.za-form { display:grid; gap:14px; min-width:0; color:var(--encre); }
.za-pied { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:8px; }
.za-pied.is-gauche { justify-content:flex-start; }
.za-generer { display:flex; gap:8px; } .za-generer input { flex:1; min-width:0; font-family:ui-monospace, Consolas, monospace; }
.za-generer .q-b { height:40px; }
.za-etat { display:flex; align-items:flex-start; gap:8px; margin:0; padding:10px 12px; border-radius:10px; font-weight:600; font-size:14px; }
.za-etat.is-ok { background:var(--vert-pale); color:var(--vert); } .za-etat.is-attention { background:var(--ambre-pale); color:var(--ambre); }
.za-qr { grid-template-columns:150px minmax(0, 1fr); align-items:start; }
.za-qr__image { display:grid; width:150px; height:150px; place-items:center; border:1px solid var(--ligne); border-radius:12px; background:repeating-conic-gradient(var(--encre) 0 25%, #fff 0 50%) 0 0 / 18px 18px; }
.za-qr__image svg { width:44px; height:44px; padding:6px; border-radius:8px; background:#fff; }
.za-qr ol { display:grid; gap:12px; margin:0; padding-left:20px; }
.za-qr .za-pied { grid-column:1 / -1; }
.za-code { max-width:160px; font:700 22px ui-monospace, Consolas, monospace; letter-spacing:.3em; }
.za-admins { display:grid; margin:0; padding:0; list-style:none; }
.za-admins li { display:grid; grid-template-columns:36px minmax(0, 1fr) auto 36px; align-items:center; gap:10px; padding:8px 0; border-bottom:1px solid var(--filet); }
.za-admins li.is-inactif { color:var(--gris); }
.za-ini { display:grid; width:36px; height:36px; place-items:center; border-radius:50%; background:#EEF0F3; font-size:12.5px; font-weight:700; }
.za-admins__nom { display:grid; min-width:0; } .za-admins__nom small { color:var(--gris); font-size:13px; font-weight:500; }
.za-contenu { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:8px; margin:0; padding:0; list-style:none; }
.za-contenu li { display:grid; gap:0; padding:10px 12px; border-radius:10px; background:var(--pale); }
.za-contenu svg { width:16px; height:16px; color:var(--gris); }
.za-contenu b { font:800 26px var(--titre); font-variant-numeric:tabular-nums; } .za-contenu small { color:var(--gris); font-size:13px; }
.za-danger { border-color:var(--rouge); color:var(--rouge); }
.za-danger:hover { background:var(--rouge-pale); border-color:var(--rouge); }
/* 1 */
.za1-fiches { display:grid; gap:8px; max-width:980px; margin:24px 0 0; padding:0; list-style:none; }
.za1-fiche { position:relative; border-radius:14px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.za1-fiche::before { content:""; position:absolute; inset:0 auto 0 0; width:7px; border-radius:14px 0 0 14px; background:var(--kraft); }
.za1-fiche.is-rouge::before { background:var(--rouge); }
.za1-tete { display:grid; grid-template-columns:22px minmax(0, 1fr) auto; align-items:center; gap:12px; width:100%; padding:14px 18px 14px 24px; border:0; background:none; text-align:left; }
.za1-tete > svg { color:var(--gris); }
.za1-tete > span:nth-child(2) { display:grid; min-width:0; }
.za1-tete b { font:800 22px/1.1 var(--titre); } .za1-tete small { overflow:hidden; color:var(--gris); text-overflow:ellipsis; white-space:nowrap; }
.za1-fiche.is-rouge .za1-tete b { color:var(--rouge); }
.za1-corps { padding:4px 22px 20px 58px; }
/* 2 */
.za2-carnet { display:grid; grid-template-columns:300px minmax(0, 1fr); gap:0; max-width:1180px; margin-top:24px; }
.za2-index { display:grid; align-content:start; gap:4px; padding-right:12px; }
.za2-index button { position:relative; display:grid; grid-template-columns:20px minmax(0, 1fr); align-items:start; gap:10px; padding:10px 12px; border:0; border-radius:12px 0 0 12px; background:none; color:var(--texte); text-align:left; }
.za2-index button > span { display:grid; min-width:0; } .za2-index b { font-weight:700; } .za2-index small { overflow:hidden; color:var(--doux); font-size:13px; text-overflow:ellipsis; white-space:nowrap; }
.za2-index button svg { margin-top:2px; color:var(--doux); }
.za2-index button:hover { background:var(--tapis-2); }
.za2-index button[aria-current="page"] { margin-right:-12px; background:var(--carte); color:var(--encre); }
.za2-index button[aria-current="page"] small, .za2-index button[aria-current="page"] svg { color:var(--gris); }
.za2-index .is-rouge-doux b { color:#F0A595; } .za2-index .is-rouge-doux[aria-current="page"] b { color:var(--rouge); }
.za2-point { position:absolute; top:14px; right:12px; width:8px; height:8px; border-radius:50%; background:var(--kraft); }
.za2-page { min-width:0; padding:22px 26px 26px; border-radius:0 18px 18px 18px; background:var(--carte); color:var(--encre); }
.za2-page h2 { display:flex; align-items:center; gap:10px; margin:0 0 16px; font:800 32px var(--titre); }
.za2-page h2 svg { width:24px; height:24px; color:var(--kraft-2); }
/* 3 */
.za3-feuille { max-width:1100px; margin-top:24px; padding:22px 26px 6px; border-radius:18px; background:var(--carte); color:var(--encre); }
.za3-feuille > h2 { margin:0 0 6px; font:800 32px var(--titre); }
.za3-sujet { display:grid; grid-template-columns:230px minmax(0, 1fr); gap:24px; padding:18px 0; border-top:1px solid var(--filet); }
.za3-sujet aside { display:grid; align-content:start; gap:2px; }
.za3-sujet aside svg { color:var(--kraft-2); } .za3-sujet aside b { font:800 20px var(--titre); } .za3-sujet aside small { color:var(--gris); font-size:13px; }
.za3-sensible { max-width:1100px; margin-top:36px; padding:20px 26px; border:2px dashed #8A4136; border-radius:18px; }
.za3-sensible h2 { display:flex; align-items:center; gap:8px; margin:0 0 10px; color:#F0A595; font:800 26px var(--titre); }
.za3-sensible .q-doux { color:var(--doux); } .za3-sensible .za-danger { background:none; border-color:#F0A595; color:#F0A595; }
@media (max-width: 1100px) { .za-contenu { grid-template-columns:repeat(3, minmax(0, 1fr)); } }
@media (max-width: 900px) {
  .za2-carnet { grid-template-columns:minmax(0, 1fr); gap:12px; }
  .za2-index { display:flex; overflow-x:auto; padding:0; scrollbar-width:none; }
  .za2-index button { flex:none; grid-template-columns:18px auto; border-radius:10px; } .za2-index small { display:none; }
  .za2-index button[aria-current="page"] { margin-right:0; }
  .za2-index button { grid-template-columns:18px auto auto; } .za2-point { position:static; align-self:center; }
  .za2-page { border-radius:18px; }
  .za3-sujet { grid-template-columns:minmax(0, 1fr); gap:10px; }
}
@media (max-width: 767px) {
  .za1-corps { padding:4px 16px 18px; }
  .za-qr { grid-template-columns:minmax(0, 1fr); }
  .za-contenu { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .za-admins li { grid-template-columns:36px minmax(0, 1fr) 36px; } .za-admins li > .q-ton { grid-column:2; grid-row:2; justify-self:start; }
  .za2-page, .za3-feuille { padding:18px 16px; } .za3-sensible { padding:18px 16px; }
}
`;

const DIRECTIONS = [{ id: "1", lib: "1 · Le tiroir" }, { id: "2", lib: "2 · Le carnet" }, { id: "3", lib: "3 · La page unique" }];
createRoot(document.getElementById("app")).render(
  <><style>{css}</style><Demo directions={DIRECTIONS} rendu={(d) => (d === "1" ? <Tiroir key="1" /> : d === "2" ? <Carnet key="2" /> : <PageUnique key="3" />)} /></>,
);
