// Maquette (non livrée) : le module Sociétés refait de zéro, en trois directions de STRUCTURE différentes. Aucune ne reprend l'ancien
// écran (table-registre filtrée Actives/Inactives + panneau de fiche découpé Identité / Coordonnées / Comptes). De l'ancien écran on ne
// garde que les informations (raison sociale, code, type de structure, RNE, matricule fiscal, téléphone, e-mail, adresse, statut, comptes
// du client, collaborateurs qui la suivent, collecte en cours) et les gestes (créer, modifier, mettre en sommeil, dupliquer, supprimer,
// ouvrir le dossier client, ajouter un compte, renvoyer un lien d'accès).
//   1. Les cartes de visite : chaque client est une carte de visite posée sur la table ; les fiches incomplètes passent devant ; les
//      sociétés en sommeil forment une pile fermée. La carte s'ouvre en grand et se retourne (carte, fiscal, accès).
//   2. Le partage : les sociétés rangées par collaborateur qui les suit ; on confie un client en glissant sa carte d'une colonne à l'autre.
//   3. L'annuaire : un répertoire typographique de A à Z, la recherche en très grand ; une ligne s'ouvre sur place en carte blanche.
// Le langage est celui de la connexion, de l'accueil et du tableau de bord validés : tapis encre, cartes blanches, Big Shoulders.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft, Building2, Check, ChevronDown, CircleHelp, Copy, FolderOpen, Inbox, Mail, MapPin, Moon, MoreHorizontal, Phone, Plus, Search, Send,
  Trash2, UserPlus, X,
} from "lucide-react";

/* ---------------------------------------------------------------- Données */
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const ROLES = {
  admin: { id: "admin", nom: "Mohamed Ayedi", ini: "MA", lib: "Administrateur" },
  resp: { id: "resp", nom: "Sami Trabelsi", ini: "ST", lib: "Responsable" },
  collab: { id: "collab", nom: "Ines Ben Ali", ini: "IB", lib: "Collaboratrice" },
};
const EQUIPE = [
  { id: "ib", prenom: "Ines", nom: "Ben Ali" },
  { id: "yk", prenom: "Youssef", nom: "Karray" },
  { id: "lm", prenom: "Leila", nom: "Mansour" },
  { id: "rk", prenom: "Rim", nom: "Kallel" },
];
const TYPES = ["PME", "Grande entreprise", "Association", "Profession libérale", "Auto-entrepreneur"];
const TEINTE = { PME: "#7C93F7", "Grande entreprise": "#2F7A55", Association: "#D8B878", "Profession libérale": "#C2412B", "Auto-entrepreneur": "#8B6FD0" };
const COMPTES = {
  atl: [{ id: "kh", nom: "Karim Haddad", delegue: false, acces: "actif", vu: "ce matin" }, { id: "nb", nom: "Nadia Bouzid", delegue: true, acces: "lien", vu: null }],
  cdg: [{ id: "hm", nom: "Hatem Mejri", delegue: false, acces: "actif", vu: "hier" }],
  mdt: [{ id: "ss", nom: "Salma Saidi", delegue: false, acces: "actif", vu: "le 2 déc." }],
  olv: [{ id: "ag", nom: "Anis Gharbi", delegue: false, acces: "actif", vu: "ce matin" }],
  shx: [{ id: "fz", nom: "Fatma Zribi", delegue: false, acces: "inactif", vu: "le 12 août" }],
};
const S = (id, nom, code, type, ville, suivi, extra = {}) => ({ id, nom, code, type, ville, suivi, rne: "", tva: "", tel: "", email: "", rue: "", cp: "", statut: "active", depuis: "2021", collecte: null, ...extra });
const SOCIETES0 = [
  S("atl", "Atlas Conseil SARL", "ATL", "PME", "Tunis", "ib", { rne: "1458963/K", tva: "1458963/K/A/M/000", tel: "71 960 412", email: "contact@atlas-conseil.tn", rue: "12 rue du Lac Biwa", cp: "1053", depuis: "2019", collecte: { lib: "Novembre chez le client", ton: "ambre" } }),
  S("cdg", "Carthage Digital", "CDG", "PME", "Tunis", "ib", { rne: "1623507/B", tva: "1623507/B/A/M/000", tel: "71 334 870", email: "admin@carthage-digital.tn", rue: "Immeuble Yasmine, av. Habib Bourguiba", cp: "1001", collecte: { lib: "Novembre chez le client", ton: "ambre" } }),
  S("mdt", "Medina Textile", "MDT", "Grande entreprise", "Sousse", "ib", { rne: "0987452/M", tva: "0987452/M/A/M/000", tel: "73 225 190", email: "compta@medinatextile.tn", rue: "Zone industrielle Sidi Abdelhamid", cp: "4061", depuis: "2018", collecte: { lib: "Octobre à valider", ton: "bleu" } }),
  S("olv", "Olive & Co", "OLV", "PME", "Sfax", "rk", { rne: "1734220/C", tva: "1734220/C/A/M/000", tel: "74 410 655", email: "hello@oliveco.tn", rue: "Route de Gabès, km 4", cp: "3083", depuis: "2022", collecte: { lib: "Novembre à valider", ton: "bleu" } }),
  S("shx", "Sahara Export", "SHX", "Grande entreprise", "Tozeur", "yk", { rne: "1102874/P", tva: "1102874/P/A/M/000", tel: "76 452 118", email: "export@sahara-export.tn", rue: "Av. Abou El Kacem Chebbi", cp: "2200", depuis: "2020", collecte: { lib: "Octobre en retard de 54 jours", ton: "rouge" } }),
  S("dje", "Djerba Évasion", "DJE", "PME", "Djerba", "lm", { rne: "1290031/T", tva: "1290031/T/A/M/000", tel: "75 731 002", email: "resa@djerba-evasion.tn", rue: "Zone touristique, Midoun", cp: "4116", depuis: "2020" }),
  S("krc", "Kairouan Céramique", "KRC", "Auto-entrepreneur", "Kairouan", "lm", { rne: "1388410/F", tel: "77 230 664", rue: "Rue des Potiers", cp: "3100", depuis: "2023" }),
  S("sfl", "Sfax Logistique", "SFL", "PME", "Sfax", "yk", { rne: "1519984/N", tva: "1519984/N/A/M/000", tel: "74 298 300", email: "ops@sfax-log.tn", rue: "Port de Sfax, quai 3", cp: "3000" }),
  S("aew", "Association El Wafa", "AEW", "Association", "Bizerte", "ib", { tel: "72 431 778", email: "elwafa@asso.tn", rue: "Rue de Rome", cp: "7000", depuis: "2017" }),
  S("mns", "Monastir Santé", "MNS", "Profession libérale", "Monastir", null, { rne: "1499317/H", tva: "1499317/H/A/M/000", tel: "73 466 920", email: "direction@monastir-sante.tn", rue: "Av. de l'Environnement", cp: "5000", depuis: "2024" }),
  S("gbs", "Gabès Solaire", "GBS", "PME", "Gabès", null, { rne: "1702215/S", tel: "75 270 441", depuis: "2026" }),
  S("bzm", "Bizerte Marine", "BZM", "PME", "Bizerte", "lm", { rne: "1640022/D", tva: "1640022/D/A/M/000", tel: "72 590 115", rue: "Port de plaisance", cp: "7000", statut: "sommeil", depuis: "2016" }),
  S("nbp", "Nabeul Poterie", "NBP", "Auto-entrepreneur", "Nabeul", "yk", { rne: "1277654/R", rue: "Av. Farhat Hached", cp: "8000", statut: "sommeil", depuis: "2015" }),
];
const membre = (id) => EQUIPE.find((m) => m.id === id);
const ini = (m) => `${m.prenom[0]}${m.nom[0]}`;
/** Ce qui manque à une fiche, dit comme une phrase : la raison pour laquelle elle passe devant. */
function manques(s) {
  return [!(COMPTES[s.id]?.length) && "un compte client", !s.email && "l'e-mail", !s.tva && s.type !== "Association" && "le matricule fiscal", !s.suivi && "un collaborateur"].filter(Boolean);
}
const enPhrase = (l) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} et ${l[l.length - 1]}`);
const ACCES = { actif: "Accès actif", lien: "Lien envoyé, pas encore activé", inactif: "Accès désactivé" };

function useSocietes(role) {
  const [liste, setListe] = useState(SOCIETES0);
  const visibles = role === "collab" ? liste.filter((s) => s.suivi === "ib") : liste;
  const maj = (id, champs) => setListe((l) => l.map((s) => (s.id === id ? { ...s, ...champs } : s)));
  const ajouter = (s) => setListe((l) => [s, ...l]);
  return { liste: visibles, maj, ajouter };
}

/* ---------------------------------------------------------------- Pièces communes */
function Coin({ role }) {
  const r = ROLES[role];
  return (
    <div className="q-coin">
      <a className="q-retour" href="./b-eventail.html"><ArrowLeft aria-hidden="true" />Accueil</a>
      <span className="q-coin__outils">
        <button type="button" className="q-pastille is-claire"><span className="q-point" aria-hidden="true" />Toutes les sociétés</button>
        <button type="button" className="q-pastille"><CircleHelp aria-hidden="true" />Aide</button>
        <button type="button" className="q-pastille"><Inbox aria-hidden="true" />Courrier <b>3</b></button>
        <span className="q-avatar" title={r.nom}>{r.ini}</span>
      </span>
    </div>
  );
}

/** Un texte qui devient champ quand on clique dessus : on corrige la fiche là où on la lit, sans formulaire. */
function Editable({ valeur, onChange, lib, vide = "À compléter", modifiable, className = "", type = "text" }) {
  const [edition, setEdition] = useState(false);
  const [v, setV] = useState(valeur);
  useEffect(() => setV(valeur), [valeur]);
  if (!modifiable) return <span className={`q-ed ${className} ${valeur ? "" : "is-vide"}`}>{valeur || vide}</span>;
  if (edition)
    return (
      <input
        className={`q-ed__champ ${className}`}
        aria-label={lib}
        autoFocus
        type={type}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => (setEdition(false), v !== valeur && onChange(v))}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") (setV(valeur), setEdition(false));
        }}
      />
    );
  return (
    <button type="button" className={`q-ed ${className} ${valeur ? "" : "is-vide"}`} onClick={() => setEdition(true)} aria-label={`${lib} : ${valeur || "vide"}, modifier`}>
      {valeur || vide}
    </button>
  );
}

function Menu({ libelle, items, sombre, texte }) {
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!ouvert) return undefined;
    const f = (e) => !ref.current?.contains(e.target) && setOuvert(false);
    document.addEventListener("pointerdown", f);
    return () => document.removeEventListener("pointerdown", f);
  }, [ouvert]);
  return (
    <span className="q-menu" ref={ref} onClick={(e) => e.stopPropagation()}>
      {texte ? (
        <button type="button" className="q-confier" aria-label={`${libelle} (${texte})`} aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}>{texte}<ChevronDown aria-hidden="true" /></button>
      ) : (
        <button type="button" className={`q-menu__bouton ${sombre ? "is-sombre" : ""}`} aria-label={libelle} aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}><MoreHorizontal aria-hidden="true" /></button>
      )}
      {ouvert && (
        <ul className="q-menu__liste" role="menu">
          {items.map((it) => (
            <li key={it.lib} role="menuitem" tabIndex={0} className={it.rouge ? "is-rouge" : ""} onClick={() => (it.onClick?.(), setOuvert(false))}>
              <it.icone aria-hidden="true" />{it.lib}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

function Annonce({ texte, onFin }) {
  useEffect(() => {
    if (!texte) return undefined;
    const t = setTimeout(onFin, 2400);
    return () => clearTimeout(t);
  }, [texte, onFin]);
  return texte ? <div className="q-annonce" role="status"><Check aria-hidden="true" />{texte}</div> : null;
}

/** Les comptes du client : qui se connecte côté société, et où en est son accès. */
function Comptes({ s, gere, onAnnonce }) {
  const comptes = COMPTES[s.id] ?? [];
  const [ajout, setAjout] = useState(false);
  return (
    <div className="q-comptes">
      {comptes.length ? (
        <ul>
          {comptes.map((c) => (
            <li key={c.id}>
              <span className="q-ini">{c.nom.split(" ").map((x) => x[0]).join("")}</span>
              <span className="q-comptes__qui"><b>{c.nom}</b><small>{c.delegue ? "Délégué" : "Responsable"}, {c.vu ? `vu ${c.vu}` : "jamais connecté"}</small></span>
              <span className={`q-acces is-${c.acces}`}>{ACCES[c.acces]}</span>
              {gere && c.acces !== "actif" && <button type="button" className="q-lien" onClick={() => onAnnonce(`Lien envoyé à ${c.nom}`)}><Send aria-hidden="true" />Renvoyer le lien</button>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="q-doux">Personne chez le client ne peut encore se connecter pour déposer ses pièces.</p>
      )}
      {gere && (ajout ? (
        <form className="q-ajout-compte" onSubmit={(e) => (e.preventDefault(), setAjout(false), onAnnonce("Compte créé, lien d'accès envoyé"))}>
          <label><span className="sr-only">Prénom et nom</span><input autoFocus placeholder="Prénom et nom" required /></label>
          <label><span className="sr-only">E-mail</span><input type="email" placeholder="E-mail" required /></label>
          <button type="submit" className="q-b is-plein is-petit">Créer et envoyer le lien</button>
          <button type="button" className="q-b is-petit" onClick={() => setAjout(false)}>Annuler</button>
        </form>
      ) : (
        <button type="button" className="q-lien" onClick={() => setAjout(true)}><UserPlus aria-hidden="true" />Ajouter quelqu'un de la société</button>
      ))}
    </div>
  );
}

function actionsSociete(s, maj, onAnnonce) {
  return [
    { lib: "Dupliquer", icone: Copy, onClick: () => onAnnonce("Société dupliquée") },
    { lib: s.statut === "sommeil" ? "Réveiller la société" : "Mettre en sommeil", icone: Moon, onClick: () => (maj(s.id, { statut: s.statut === "sommeil" ? "active" : "sommeil" }), onAnnonce(s.statut === "sommeil" ? "Société réveillée" : "Société mise en sommeil")) },
    { lib: "Supprimer", icone: Trash2, rouge: true },
  ];
}

/* ================================================================ 1. Les cartes de visite */
function CartesDeVisite({ role }) {
  const { liste, maj, ajouter } = useSocietes(role);
  const gere = role !== "collab";
  const [q, setQ] = useState("");
  const [ouverte, setOuverte] = useState(null);
  const [sommeilOuvert, setSommeilOuvert] = useState(false);
  const [annonce, setAnnonce] = useState("");
  const trouve = (s) => !q || norm(`${s.nom} ${s.code} ${s.ville} ${s.type}`).includes(norm(q));
  const actives = liste.filter((s) => s.statut === "active" && trouve(s));
  const aCompleter = actives.filter((s) => manques(s).length);
  const completes = actives.filter((s) => !manques(s).length);
  const sommeil = liste.filter((s) => s.statut === "sommeil" && trouve(s));
  const choisie = liste.find((s) => s.id === ouverte);
  const nouvelle = () => {
    const id = `n${Date.now()}`;
    ajouter(S(id, "", "", "PME", "", null, { depuis: "2026" }));
    setOuverte(id);
  };

  const carte = (s, k) => (
    <li key={s.id} style={{ "--k": k, "--teinte": TEINTE[s.type] }}>
      <button type="button" className={`q-visite ${s.statut === "sommeil" ? "is-sommeil" : ""}`} onClick={() => setOuverte(s.id)}>
        <span className="q-visite__haut">
          <b className="q-visite__code">{s.code || "···"}</b>
          {s.suivi ? <span className="q-ini is-petit" title={`Suivie par ${membre(s.suivi).prenom}`}>{ini(membre(s.suivi))}</span> : <span className="q-visite__libre">À confier</span>}
        </span>
        <span className="q-visite__nom">{s.nom || "Nouvelle société"}</span>
        <span className="q-visite__ou">{s.type}, {s.ville || "ville à préciser"}</span>
        {manques(s).length ? (
          <span className="q-visite__manque">Il manque {enPhrase(manques(s))}</span>
        ) : (
          <span className="q-visite__contact"><span><Phone aria-hidden="true" />{s.tel}</span><span><Mail aria-hidden="true" />{s.email}</span></span>
        )}
      </button>
    </li>
  );

  return (
    <div className="q-page">
      <Coin role={role} />
      <header className="q-tete">
        <div>
          <h1>{role === "collab" ? "Mes clients" : "Les clients du cabinet"}</h1>
          <p>{pluriel(actives.length + (q ? 0 : 0), "société active", "sociétés actives")} sur la table{aCompleter.length ? `, dont ${pluriel(aCompleter.length, "fiche", "fiches")} à compléter, posée${aCompleter.length > 1 ? "s" : ""} devant.` : "."}</p>
        </div>
        <label className="q-trouver">
          <Search aria-hidden="true" />
          <span className="sr-only">Trouver un client</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Trouver un client" />
        </label>
      </header>

      {aCompleter.length > 0 && (
        <section className="q-rang" aria-labelledby="r-completer">
          <h2 id="r-completer">À compléter <span>Ces fiches ont un manque : un clic sur la carte, un clic sur ce qui manque.</span></h2>
          <ul className="q-visites">{aCompleter.map(carte)}</ul>
        </section>
      )}
      <section className="q-rang" aria-labelledby="r-clients">
        <h2 id="r-clients">Fiches complètes <span>{pluriel(completes.length, "client")}</span></h2>
        <ul className="q-visites">
          {gere && !q && (
            <li>
              <button type="button" className="q-visite is-nouvelle" onClick={nouvelle}><Plus aria-hidden="true" /><span>Nouvelle société</span><small>Une carte vierge, à remplir sur place</small></button>
            </li>
          )}
          {completes.map(carte)}
        </ul>
      </section>
      {sommeil.length > 0 && (
        <section className="q-rang" aria-labelledby="r-sommeil">
          <h2 id="r-sommeil">En sommeil <span>Plus suivies, gardées pour l'historique.</span></h2>
          {sommeilOuvert ? (
            <ul className="q-visites">{sommeil.map(carte)}</ul>
          ) : (
            <button type="button" className="q-pile-sommeil" onClick={() => setSommeilOuvert(true)} aria-label={`Étaler les ${sommeil.length} sociétés en sommeil`}>
              {sommeil.slice(0, 3).map((s, i) => <span key={s.id} style={{ "--i": i }} aria-hidden="true" />)}
              <b>{pluriel(sommeil.length, "société", "sociétés")}</b><small>Étaler la pile</small>
            </button>
          )}
        </section>
      )}

      {choisie && <GrandeCarte s={choisie} gere={gere} maj={maj} onFermer={() => setOuverte(null)} onAnnonce={setAnnonce} />}
      <Annonce texte={annonce} onFin={() => setAnnonce("")} />
    </div>
  );
}

/** La carte ouverte en grand, au centre de la table ; ses faces se retournent : la carte, le fiscal, les accès. */
function GrandeCarte({ s, gere, maj, onFermer, onAnnonce }) {
  const [face, setFace] = useState("carte");
  const ref = useRef(null);
  useEffect(() => {
    const f = (e) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", f);
    ref.current?.focus();
    return () => document.removeEventListener("keydown", f);
  }, [onFermer]);
  const ch = (cle) => (v) => (maj(s.id, { [cle]: v }), onAnnonce("Enregistré"));
  const FACES = [{ id: "carte", lib: "La carte" }, { id: "fiscal", lib: "Le fiscal" }, { id: "acces", lib: `Les accès (${COMPTES[s.id]?.length ?? 0})` }];
  return (
    <div className="q-voile" onClick={onFermer}>
      <div className="q-grande" role="dialog" aria-modal="true" aria-label={s.nom || "Nouvelle société"} style={{ "--teinte": TEINTE[s.type] }} onClick={(e) => e.stopPropagation()} ref={ref} tabIndex={-1}>
        <header className="q-grande__tete">
          <div className="q-faces" role="tablist" aria-label="Faces de la carte">
            {FACES.map((f) => <button key={f.id} type="button" role="tab" aria-selected={face === f.id} onClick={() => setFace(f.id)}>{f.lib}</button>)}
          </div>
          {gere && <Menu libelle={`Autres actions : ${s.nom}`} items={actionsSociete(s, maj, onAnnonce)} />}
          <button type="button" className="q-fermer" onClick={onFermer} aria-label="Reposer la carte"><X aria-hidden="true" /></button>
        </header>
        <div className="q-grande__face" key={face}>
          {face === "carte" && (
            <>
              <Editable className="q-grande__code" valeur={s.code} onChange={ch("code")} lib="Code" vide="CODE" modifiable={gere} />
              <Editable className="q-grande__nom" valeur={s.nom} onChange={ch("nom")} lib="Raison sociale" vide="Raison sociale" modifiable={gere} />
              <p className="q-grande__depuis">{s.type}, cliente depuis {s.depuis}{s.statut === "sommeil" ? ", en sommeil" : ""}</p>
              <div className="q-grande__coord">
                <span><Phone aria-hidden="true" /><Editable valeur={s.tel} onChange={ch("tel")} lib="Téléphone" modifiable={gere} /></span>
                <span><Mail aria-hidden="true" /><Editable valeur={s.email} onChange={ch("email")} lib="E-mail" modifiable={gere} type="email" /></span>
                <span className="is-large"><MapPin aria-hidden="true" /><Editable valeur={s.rue} onChange={ch("rue")} lib="Adresse" modifiable={gere} />&nbsp;<Editable valeur={s.cp} onChange={ch("cp")} lib="Code postal" vide="code postal" modifiable={gere} />&nbsp;<Editable valeur={s.ville} onChange={ch("ville")} lib="Ville" vide="ville" modifiable={gere} /></span>
              </div>
              <p className="q-grande__suivi">
                {s.suivi ? <>Suivie par <b>{membre(s.suivi).prenom} {membre(s.suivi).nom}</b></> : <b className="is-rouge">Aucun collaborateur ne la suit encore</b>}
                {s.collecte && <span className={`q-ton is-${s.collecte.ton}`}>Collecte : {s.collecte.lib}</span>}
              </p>
            </>
          )}
          {face === "fiscal" && (
            <dl className="q-fiscal">
              <div><dt>Identifiant RNE</dt><dd><Editable valeur={s.rne} onChange={ch("rne")} lib="Identifiant RNE" modifiable={gere} /></dd></div>
              <div><dt>Matricule fiscal</dt><dd><Editable valeur={s.tva} onChange={ch("tva")} lib="Matricule fiscal" vide={s.type === "Association" ? "Non assujettie" : "À compléter"} modifiable={gere} /></dd></div>
              <div className="is-large">
                <dt>Type de structure</dt>
                <dd className="q-types">
                  {TYPES.map((t) => (
                    <button key={t} type="button" aria-pressed={s.type === t} disabled={!gere} onClick={() => ch("type")(t)} style={{ "--teinte": TEINTE[t] }}><i aria-hidden="true" />{t}</button>
                  ))}
                </dd>
              </div>
            </dl>
          )}
          {face === "acces" && <Comptes s={s} gere={gere} onAnnonce={onAnnonce} />}
        </div>
        <footer className="q-grande__pied">
          <small>{gere ? "Cliquez sur un texte pour le corriger ; il s'enregistre en sortant du champ." : "Lecture seule : la fiche se modifie par un responsable."}</small>
          <a className="q-b is-plein" href="#dossier"><FolderOpen aria-hidden="true" />Ouvrir le dossier client</a>
        </footer>
      </div>
    </div>
  );
}

/* ================================================================ 2. Le partage */
function Partage({ role }) {
  const { liste, maj } = useSocietes(role);
  const gere = role !== "collab";
  const [q, setQ] = useState("");
  const [ouverte, setOuverte] = useState(null);
  const [survol, setSurvol] = useState(null);
  const [annonce, setAnnonce] = useState("");
  const actives = liste.filter((s) => s.statut === "active" && (!q || norm(`${s.nom} ${s.code} ${s.ville}`).includes(norm(q))));
  const colonnes = [
    ...(gere ? [{ id: null, titre: "À confier", sous: "Personne ne les suit" }] : []),
    ...EQUIPE.filter((m) => gere || m.id === "ib").map((m) => ({ id: m.id, titre: `${m.prenom} ${m.nom}`, m })),
  ];
  const deposer = (col, e) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/plain");
    setSurvol(null);
    const s = liste.find((x) => x.id === id);
    if (!s || s.suivi === col) return;
    maj(id, { suivi: col });
    setAnnonce(col ? `${s.nom} confiée à ${membre(col).prenom}` : `${s.nom} remise à confier`);
  };
  return (
    <div className="q-page">
      <Coin role={role} />
      <header className="q-tete">
        <div>
          <h1>{gere ? "Qui suit qui" : "Mes clients"}</h1>
          <p>{gere ? "Chaque client est rangé sous la personne qui le suit. Pour le confier à quelqu'un d'autre, glissez sa carte dans sa colonne." : "Les sociétés qui vous sont confiées. Le partage se fait par le responsable."}</p>
        </div>
        <label className="q-trouver">
          <Search aria-hidden="true" />
          <span className="sr-only">Trouver un client</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Trouver un client" />
        </label>
      </header>
      <div className="q-partage" style={{ "--cols": colonnes.length }}>
        {colonnes.map((col) => {
          const siennes = actives.filter((s) => s.suivi === col.id);
          return (
            <section
              key={col.id ?? "libre"}
              className={`q-colonne ${col.id ? "" : "is-libre"} ${survol === (col.id ?? "libre") ? "is-survol" : ""}`}
              aria-labelledby={`c-${col.id ?? "libre"}`}
              onDragOver={(e) => (gere && e.preventDefault(), setSurvol(col.id ?? "libre"))}
              onDragLeave={() => setSurvol(null)}
              onDrop={(e) => gere && deposer(col.id, e)}
            >
              <header>
                {col.m ? <span className="q-ini is-carre">{ini(col.m)}</span> : <span className="q-ini is-carre is-vide">?</span>}
                <h2 id={`c-${col.id ?? "libre"}`}>{col.titre}<small>{col.sous ?? pluriel(siennes.length, "client")}</small></h2>
                {!col.m && <i>{siennes.length}</i>}
              </header>
              <ul>
                {siennes.map((s) => {
                  const ouvert = ouverte === s.id;
                  return (
                    <li key={s.id} draggable={gere} onDragStart={(e) => e.dataTransfer.setData("text/plain", s.id)} style={{ "--teinte": TEINTE[s.type] }}>
                      <article className={`q-jeton ${ouvert ? "is-ouvert" : ""}`} aria-labelledby={`j-${s.id}`}>
                        <button type="button" className="q-jeton__tete" aria-expanded={ouvert} onClick={() => setOuverte(ouvert ? null : s.id)}>
                          <b id={`j-${s.id}`}>{s.nom}</b>
                          <small>{s.code}, {s.ville}</small>
                          {s.collecte && <span className={`q-ton is-${s.collecte.ton}`}>{s.collecte.lib}</span>}
                          {!s.collecte && manques(s).length > 0 && <span className="q-ton is-gris">Il manque {enPhrase(manques(s).filter((x) => x !== "un collaborateur"))}</span>}
                        </button>
                        {ouvert && (
                          <div className="q-jeton__corps">
                            <span><Phone aria-hidden="true" /><Editable valeur={s.tel} onChange={(v) => (maj(s.id, { tel: v }), setAnnonce("Enregistré"))} lib="Téléphone" modifiable={gere} /></span>
                            <span><Mail aria-hidden="true" /><Editable valeur={s.email} onChange={(v) => (maj(s.id, { email: v }), setAnnonce("Enregistré"))} lib="E-mail" modifiable={gere} /></span>
                            <Comptes s={s} gere={gere} onAnnonce={setAnnonce} />
                            <footer>
                              <a className="q-b is-petit is-plein" href="#dossier"><FolderOpen aria-hidden="true" />Dossier client</a>
                              {gere && <Menu texte={s.suivi ? `Confiée à ${membre(s.suivi).prenom}` : "À confier"} libelle={`Confier ${s.nom} à`} items={[...EQUIPE.map((m) => ({ lib: `Confier à ${m.prenom} ${m.nom}`, icone: UserPlus, onClick: () => (maj(s.id, { suivi: m.id }), setAnnonce(`${s.nom} confiée à ${m.prenom}`)) })), { lib: "Remettre à confier", icone: X, onClick: () => (maj(s.id, { suivi: null }), setAnnonce(`${s.nom} remise à confier`)) }]} />}
                              {gere && <Menu libelle={`Autres actions : ${s.nom}`} items={actionsSociete(s, maj, setAnnonce)} />}
                            </footer>
                          </div>
                        )}
                      </article>
                    </li>
                  );
                })}
                {!siennes.length && <li className="q-colonne__vide">{col.id ? "Aucun client" : "Tous les clients sont suivis"}</li>}
              </ul>
            </section>
          );
        })}
      </div>
      {gere && <p className="q-note">Les sociétés en sommeil ({liste.filter((s) => s.statut === "sommeil").length}) ne sont pas sur la table. <button type="button" className="q-lien-sombre">Les voir</button> <button type="button" className="q-lien-sombre"><Plus aria-hidden="true" />Nouvelle société</button></p>}
      <Annonce texte={annonce} onFin={() => setAnnonce("")} />
    </div>
  );
}

/* ================================================================ 3. L'annuaire */
function Annuaire({ role }) {
  const { liste, maj } = useSocietes(role);
  const gere = role !== "collab";
  const [q, setQ] = useState("");
  const [ouverte, setOuverte] = useState(null);
  const [annonce, setAnnonce] = useState("");
  const trouvees = liste.filter((s) => !q || norm(`${s.nom} ${s.code} ${s.ville} ${s.tel} ${s.rne}`).includes(norm(q))).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const lettres = useMemo(() => {
    const m = new Map();
    trouvees.forEach((s) => {
      const l = norm(s.nom[0]).toUpperCase();
      m.set(l, [...(m.get(l) ?? []), s]);
    });
    return [...m.entries()];
  }, [trouvees]);
  return (
    <div className="q-page">
      <Coin role={role} />
      <div className="q-annuaire__haut">
        <label className="q-geante">
          <span className="sr-only">Chercher un client par nom, code, ville, téléphone ou RNE</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tapez un nom, un code, une ville…" autoFocus />
          <small>{q ? `${pluriel(trouvees.length, "client trouvé", "clients trouvés")}` : `${pluriel(liste.length, "client")} dans l'annuaire, de A à Z`}</small>
        </label>
        {gere && <button type="button" className="q-b is-clair"><Plus aria-hidden="true" />Nouvelle société</button>}
      </div>
      <div className="q-annuaire">
        <ol className="q-annuaire__liste">
          {lettres.map(([l, ss]) => (
            <li key={l} id={`l-${l}`} className="q-lettre">
              <span className="q-lettre__l" aria-hidden="true">{l}</span>
              <ul>
                {ss.map((s) => {
                  const ouvert = ouverte === s.id;
                  return (
                    <li key={s.id} className={`q-entree ${ouvert ? "is-ouvert" : ""} ${s.statut === "sommeil" ? "is-sommeil" : ""}`} style={{ "--teinte": TEINTE[s.type] }}>
                      <button type="button" className="q-entree__ligne" aria-expanded={ouvert} onClick={() => setOuverte(ouvert ? null : s.id)}>
                        <b>{s.nom}</b>
                        <span className="q-entree__meta">{s.code}, {s.ville}{s.statut === "sommeil" ? ", en sommeil" : ""}</span>
                        <span className="q-entree__droite">
                          {s.collecte?.ton === "rouge" && <span className="q-ton is-rouge">{s.collecte.lib}</span>}
                          {s.tel && <span className="q-entree__tel">{s.tel}</span>}
                          {s.suivi ? <span className="q-ini is-petit">{ini(membre(s.suivi))}</span> : <span className="q-entree__libre">à confier</span>}
                        </span>
                      </button>
                      {ouvert && (
                        <div className="q-entree__carte">
                          <div className="q-entree__col">
                            <h3>Joindre</h3>
                            <span><Phone aria-hidden="true" /><Editable valeur={s.tel} onChange={(v) => (maj(s.id, { tel: v }), setAnnonce("Enregistré"))} lib="Téléphone" modifiable={gere} /></span>
                            <span><Mail aria-hidden="true" /><Editable valeur={s.email} onChange={(v) => (maj(s.id, { email: v }), setAnnonce("Enregistré"))} lib="E-mail" modifiable={gere} /></span>
                            <span><MapPin aria-hidden="true" /><Editable valeur={[s.rue, s.cp, s.ville].filter(Boolean).join(", ")} onChange={(v) => (maj(s.id, { rue: v }), setAnnonce("Enregistré"))} lib="Adresse" modifiable={gere} /></span>
                          </div>
                          <div className="q-entree__col">
                            <h3>Identifier</h3>
                            <span className="q-entree__paire"><small>RNE</small><Editable valeur={s.rne} onChange={(v) => (maj(s.id, { rne: v }), setAnnonce("Enregistré"))} lib="RNE" modifiable={gere} /></span>
                            <span className="q-entree__paire"><small>Matricule fiscal</small><Editable valeur={s.tva} onChange={(v) => (maj(s.id, { tva: v }), setAnnonce("Enregistré"))} lib="Matricule fiscal" modifiable={gere} /></span>
                            <span className="q-entree__paire"><small>Structure</small><span>{s.type}, cliente depuis {s.depuis}</span></span>
                          </div>
                          <div className="q-entree__col">
                            <h3>Se connecter</h3>
                            <Comptes s={s} gere={gere} onAnnonce={setAnnonce} />
                          </div>
                          <footer>
                            <span>{s.suivi ? <>Suivie par <b>{membre(s.suivi).prenom} {membre(s.suivi).nom}</b></> : <b className="is-rouge">À confier à un collaborateur</b>}{s.collecte && <> ; collecte : {s.collecte.lib}</>}</span>
                            <a className="q-b is-plein" href="#dossier"><FolderOpen aria-hidden="true" />Ouvrir le dossier client</a>
                            {gere && <Menu libelle={`Autres actions : ${s.nom}`} items={actionsSociete(s, maj, setAnnonce)} />}
                          </footer>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
          {!lettres.length && <li className="q-annuaire__vide">Personne à ce nom. <button type="button" className="q-lien-sombre" onClick={() => setQ("")}>Revoir tout l'annuaire</button></li>}
        </ol>
        <nav className="q-rail" aria-label="Aller à la lettre">
          {lettres.map(([l]) => <a key={l} href={`#l-${l}`}>{l}</a>)}
        </nav>
      </div>
      <Annonce texte={annonce} onFin={() => setAnnonce("")} />
    </div>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
.q-racine { --tapis:#1E252E; --tapis-2:#262E38; --tapis-3:#2A333E; --profond:#12171D; --trait:#2E3742; --texte:#DCE1E8; --clair:#F2F4F7; --doux:#9AA3AE; --vif:#7C93F7; --vif-texte:#12171D;
  --carte:#FFFFFF; --pale:#F6F7F9; --encre:#1E252E; --gris:#6B7480; --filet:#E8EBEF; --ligne:#D5DAE0; --kraft:#D8B878; --kraft-2:#BF9853;
  --rouge:#C2412B; --rouge-pale:#FBEAE6; --bleu:#3D57D8; --bleu-pale:#E9EDFE; --vert:#2F7A55; --vert-pale:#E5F2EA; --ambre:#8A5A12; --ambre-pale:#F7EDD8;
  --titre:"Big Shoulders Display","Arial Narrow",sans-serif; --corps:"Familjen Grotesk","Segoe UI",sans-serif; --courbe:cubic-bezier(.2,0,0,1); --ombre:0 20px 32px -24px rgb(0 0 0 / .9);
  min-height:100vh; background:radial-gradient(130% 90% at 50% 0%, var(--tapis-2) 0%, var(--tapis) 55%, var(--profond) 100%) fixed; color:var(--texte); font:15px/1.5 var(--corps); }
.q-racine *, .q-racine *::before, .q-racine *::after { box-sizing:border-box; }
.q-racine :where(button, input, select, a, textarea) { font:inherit; color:inherit; }
.q-racine button { cursor:pointer; }
.q-racine svg { width:18px; height:18px; flex:none; }
.q-racine :focus-visible { outline:2px solid var(--vif); outline-offset:2px; }
.q-page { max-width:1440px; margin:0 auto; padding:24px clamp(16px, 4vw, 56px) 110px; }
.q-coin { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.q-retour { display:inline-flex; align-items:center; gap:6px; height:36px; padding:0 12px 0 8px; border-radius:10px; color:var(--doux); font-weight:600; text-decoration:none; }
.q-retour:hover { background:var(--tapis-2); color:var(--texte); }
.q-coin__outils { display:flex; align-items:center; gap:8px; margin-left:auto; padding:8px; border-radius:14px; background:var(--profond); box-shadow:inset 0 -2px 0 var(--trait); }
.q-pastille { display:inline-flex; align-items:center; gap:7px; height:34px; padding:0 12px; border:1px solid var(--trait); border-radius:9px; background:var(--tapis); color:var(--texte); font-size:13.5px; font-weight:600; }
.q-pastille.is-claire { background:#F4F5F7; border-color:#F4F5F7; color:var(--encre); }
.q-pastille b { padding:0 6px; border-radius:99px; background:var(--vif); color:var(--vif-texte); font-size:12px; }
.q-pastille svg { width:15px; height:15px; }
.q-point { width:9px; height:9px; border-radius:50%; background:var(--encre); }
.q-avatar { display:grid; width:36px; height:36px; place-items:center; border:2px solid var(--kraft); border-radius:6px; color:var(--kraft); font:800 16px var(--titre); transform:rotate(-3deg); }
.q-tete { display:flex; flex-wrap:wrap; align-items:flex-end; gap:18px 32px; margin-top:24px; }
.q-tete > div { min-width:0; flex:1 1 420px; }
.q-tete h1 { margin:0; color:var(--clair); font:800 clamp(42px, 4.8vw, 64px)/.92 var(--titre); }
.q-tete p { margin:10px 0 0; max-width:68ch; color:var(--doux); font-size:15.5px; }
.q-trouver { display:flex; align-items:center; gap:10px; width:min(360px, 100%); height:44px; padding:0 4px; border-bottom:2px solid var(--trait); color:var(--doux); }
.q-trouver input { min-width:0; flex:1; border:0; background:none; color:var(--clair); font-size:17px; outline:none; }
.q-trouver input::placeholder { color:var(--doux); }
.q-trouver:focus-within { border-color:var(--vif); }
.q-b { display:inline-flex; align-items:center; justify-content:center; gap:8px; height:40px; padding:0 16px; border:1px solid var(--ligne); border-radius:10px; background:#fff; color:var(--encre); font-weight:600; white-space:nowrap; text-decoration:none; }
.q-b:hover { border-color:var(--encre); }
.q-b.is-plein { border-color:var(--encre); background:var(--encre); color:#fff; }
.q-b.is-plein:hover { background:#2C3542; }
.q-b.is-clair { border-color:var(--clair); background:var(--clair); }
.q-b.is-petit { height:32px; padding:0 12px; border-radius:8px; font-size:13.5px; }
.q-b.is-petit svg { width:15px; height:15px; }
.q-lien { display:inline-flex; align-items:center; gap:6px; padding:0; border:0; background:none; color:var(--bleu); font-weight:600; font-size:14px; }
.q-lien svg { width:15px; height:15px; }
.q-lien:hover { text-decoration:underline; text-underline-offset:3px; }
.q-lien-sombre { display:inline-flex; align-items:center; gap:6px; padding:0; border:0; background:none; color:var(--clair); font-weight:600; text-decoration:underline; text-underline-offset:3px; }
.q-lien-sombre svg { width:15px; height:15px; }
.q-doux { margin:0; color:var(--gris); font-size:14px; }
.is-rouge { color:var(--rouge) !important; }
.q-ini { display:inline-grid; width:32px; height:32px; flex:none; place-items:center; border-radius:50%; background:#EEF0F3; color:#3A4551; font-size:12px; font-weight:700; }
.q-ini.is-petit { width:28px; height:28px; font-size:11px; }
.q-ini.is-carre { width:44px; height:44px; border-radius:12px; background:var(--clair); color:var(--encre); font:800 19px var(--titre); }
.q-ini.is-carre.is-vide { border:2px dashed var(--doux); background:none; color:var(--doux); }
.q-ton { display:inline-block; padding:1px 9px; border-radius:6px; font-size:12.5px; font-weight:600; }
.q-ton.is-rouge { background:var(--rouge-pale); color:var(--rouge); } .q-ton.is-ambre { background:var(--ambre-pale); color:var(--ambre); }
.q-ton.is-bleu { background:var(--bleu-pale); color:var(--bleu); } .q-ton.is-gris { background:#EEF0F3; color:#4C5561; }
.q-acces { font-size:12.5px; font-weight:600; } .q-acces.is-actif { color:var(--vert); } .q-acces.is-lien { color:var(--ambre); } .q-acces.is-inactif { color:var(--gris); }
.q-ed { display:inline; padding:1px 4px; margin:-1px -4px; border:0; border-radius:6px; background:none; color:inherit; font:inherit; text-align:left; overflow-wrap:anywhere; }
button.q-ed:hover { background:var(--bleu-pale); box-shadow:inset 0 -2px 0 var(--bleu); }
.q-ed.is-vide { color:var(--gris); font-style:italic; }
.q-ed__champ { min-width:12ch; padding:2px 6px; margin:-3px -7px; border:1px solid var(--bleu); border-radius:6px; background:#fff; color:var(--encre); font:inherit; outline:none; box-shadow:0 0 0 3px rgb(61 87 216 / .16); }
.q-menu { position:relative; display:inline-flex; }
.q-menu__bouton { display:grid; width:36px; height:36px; place-items:center; border:0; border-radius:9px; background:none; color:var(--gris); }
.q-menu__bouton:hover { background:var(--pale); color:var(--encre); }
.q-menu__liste { position:absolute; top:calc(100% + 6px); right:0; z-index:90; min-width:220px; margin:0; padding:6px; border:1px solid var(--filet); border-radius:12px; background:#fff; color:var(--encre); list-style:none; box-shadow:0 22px 40px -18px rgb(0 0 0 / .6); }
.q-menu__liste li { display:flex; align-items:center; gap:10px; min-height:36px; padding:6px 10px; border-radius:8px; font-size:14px; cursor:pointer; }
.q-menu__liste li:hover, .q-menu__liste li:focus { background:var(--pale); outline:none; }
.q-menu__liste li svg { width:16px; height:16px; color:var(--gris); }
.q-menu__liste li.is-rouge, .q-menu__liste li.is-rouge svg { color:var(--rouge); }
.q-annonce { position:fixed; right:18px; bottom:64px; z-index:95; display:flex; align-items:center; gap:10px; padding:12px 18px; border-radius:12px; background:#fff; color:var(--encre); font-weight:600; box-shadow:0 16px 36px rgb(0 0 0 / .4); }
.q-annonce svg { color:var(--vert); }
.q-comptes { display:grid; gap:12px; }
.q-comptes ul { display:grid; margin:0; padding:0; list-style:none; }
.q-comptes li { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; padding:10px 0; border-bottom:1px solid var(--filet); }
.q-comptes li:last-child { border-bottom:0; }
.q-comptes__qui { display:grid; min-width:min(180px, 100%); flex:1; }
.q-comptes li > .q-acces { white-space:nowrap; }
.q-comptes__qui small { color:var(--gris); font-size:13px; }
.q-ajout-compte { display:flex; flex-wrap:wrap; gap:8px; }
.q-ajout-compte input { height:34px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; color:var(--encre); }
.q-ajout-compte input:focus { border-color:var(--bleu); outline:none; }

/* ---------- 1. Cartes de visite ---------- */
.q-rang { margin-top:36px; }
.q-rang h2 { display:flex; flex-wrap:wrap; align-items:baseline; gap:6px 14px; margin:0 0 14px; color:var(--clair); font:800 28px var(--titre); }
.q-rang h2 span { color:var(--doux); font:500 14.5px var(--corps); }
.q-visites { display:grid; grid-template-columns:repeat(auto-fill, minmax(270px, 1fr)); gap:18px; margin:0; padding:0; list-style:none; }
.q-visite { position:relative; display:flex; width:100%; aspect-ratio:1.75; flex-direction:column; gap:2px; padding:16px 18px 14px 22px; overflow:hidden; border:0; border-radius:12px; background:var(--carte); color:var(--encre); text-align:left; box-shadow:var(--ombre);
  transition:transform .22s var(--courbe), box-shadow .22s var(--courbe); animation:q-pose .4s var(--courbe) both; animation-delay:calc(var(--k, 0) * 35ms); }
@keyframes q-pose { from { opacity:0; transform:translateY(14px) rotate(-1.2deg); } }
.q-visite::before { content:""; position:absolute; inset:0 auto 0 0; width:6px; background:var(--teinte); }
.q-visite:hover { transform:translateY(-4px) rotate(-.6deg); box-shadow:0 28px 40px -24px rgb(0 0 0 / .95); }
.q-visite__haut { display:flex; align-items:center; justify-content:space-between; }
.q-visite__code { font:800 30px/1 var(--titre); letter-spacing:.06em; }
.q-visite__libre { padding:1px 8px; border:1px dashed var(--rouge); border-radius:6px; color:var(--rouge); font-size:12px; font-weight:600; }
.q-visite__nom { margin-top:auto; font-size:17px; font-weight:700; line-height:1.2; }
.q-visite__ou { color:var(--gris); font-size:13px; }
.q-visite__contact { display:grid; gap:1px; margin-top:8px; padding-top:8px; border-top:1px solid var(--filet); color:#3A4551; font-size:13px; }
.q-visite__contact span { display:flex; align-items:center; gap:7px; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; }
.q-visite__contact svg { width:13px; height:13px; color:var(--gris); }
.q-visite__manque { margin-top:8px; padding-top:8px; border-top:1px dashed var(--ligne); color:var(--rouge); font-size:13px; font-weight:600; }
.q-visite.is-sommeil { background:#E9EBEE; }
.q-visite.is-nouvelle { align-items:center; justify-content:center; gap:6px; border:2px dashed var(--trait); background:none; color:var(--texte); box-shadow:none; text-align:center; }
.q-visite.is-nouvelle::before { display:none; }
.q-visite.is-nouvelle svg { width:28px; height:28px; color:var(--vif); }
.q-visite.is-nouvelle span { font:800 24px var(--titre); }
.q-visite.is-nouvelle small { color:var(--doux); }
.q-visite.is-nouvelle:hover { border-color:var(--vif); }
.q-pile-sommeil { position:relative; display:flex; width:270px; aspect-ratio:1.75; flex-direction:column; justify-content:flex-end; padding:18px; border:0; background:none; color:var(--clair); text-align:left; }
.q-pile-sommeil span { position:absolute; inset:0; border:1px solid var(--trait); border-radius:12px; background:var(--tapis-3); transform:rotate(calc(var(--i) * 3deg - 3deg)) translateY(calc(var(--i) * -5px)); transition:transform .25s var(--courbe); }
.q-pile-sommeil:hover span { transform:rotate(calc(var(--i) * 6deg - 6deg)) translateY(calc(var(--i) * -8px)); }
.q-pile-sommeil b, .q-pile-sommeil small { position:relative; }
.q-pile-sommeil b { font:800 24px var(--titre); } .q-pile-sommeil small { color:var(--doux); }
.q-voile { position:fixed; inset:0; z-index:80; display:grid; place-items:center; padding:20px; background:rgb(10 13 17 / .62); animation:q-fondu .2s ease both; }
@keyframes q-fondu { from { opacity:0; } }
.q-grande { position:relative; display:flex; width:min(760px, 100%); max-height:calc(100vh - 40px); flex-direction:column; overflow:auto; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:0 40px 80px -30px rgb(0 0 0); outline:none;
  animation:q-souleve .34s var(--courbe) both; }
@keyframes q-souleve { from { opacity:0; transform:scale(.86) rotate(-2deg); } }
.q-grande::before { content:""; position:absolute; inset:0 auto 0 0; width:10px; background:var(--teinte); }
.q-grande__tete { display:flex; align-items:center; gap:8px; padding:16px 18px 0 30px; }
.q-faces { display:flex; gap:4px; margin-right:auto; padding:4px; border-radius:11px; background:var(--pale); }
.q-faces button { height:32px; padding:0 14px; border:0; border-radius:8px; background:none; color:var(--gris); font-size:14px; font-weight:600; }
.q-faces button[aria-selected="true"] { background:#fff; color:var(--encre); box-shadow:0 1px 4px rgb(0 0 0 / .12); }
.q-fermer { display:grid; width:36px; height:36px; place-items:center; border:0; border-radius:9px; background:var(--pale); }
.q-grande__face { display:grid; gap:8px; min-height:290px; align-content:start; padding:24px 34px 18px 40px; animation:q-retourne .36s var(--courbe) both; transform-origin:center; }
@keyframes q-retourne { from { opacity:0; transform:perspective(900px) rotateY(-24deg); } }
.q-grande__code { font:800 44px/1 var(--titre); letter-spacing:.08em; }
.q-grande__nom { font:800 clamp(34px, 4vw, 50px)/1 var(--titre); }
.q-grande__depuis { margin:0; color:var(--gris); }
.q-grande__coord { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:10px 24px; margin-top:18px; padding-top:18px; border-top:1px solid var(--filet); font-size:16px; }
.q-grande__coord span { display:flex; align-items:center; gap:10px; }
.q-grande__coord .is-large { grid-column:1 / -1; flex-wrap:wrap; }
.q-grande__coord svg { color:var(--gris); }
.q-grande__suivi { display:flex; flex-wrap:wrap; align-items:center; gap:8px 14px; margin:14px 0 0; color:#3A4551; }
.q-fiscal { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:18px 24px; margin:0; }
.q-fiscal .is-large { grid-column:1 / -1; }
.q-fiscal dt { color:var(--gris); font-size:13px; }
.q-fiscal dd { margin:4px 0 0; font:700 22px var(--corps); letter-spacing:.01em; }
.q-types { display:flex; flex-wrap:wrap; gap:8px; font:inherit !important; }
.q-types button { display:inline-flex; align-items:center; gap:8px; height:36px; padding:0 14px; border:1px solid var(--ligne); border-radius:99px; background:#fff; font-size:14px; font-weight:600; }
.q-types button i { width:10px; height:10px; border-radius:50%; background:var(--teinte); }
.q-types button[aria-pressed="true"] { border-color:var(--encre); background:var(--encre); color:#fff; }
.q-grande__pied { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; margin-top:auto; padding:14px 18px 16px 40px; border-top:1px solid var(--filet); }
.q-grande__pied small { color:var(--gris); }

/* ---------- 2. Le partage ---------- */
.q-partage { display:grid; grid-template-columns:repeat(var(--cols), minmax(220px, 1fr)); gap:14px; margin-top:30px; overflow-x:auto; scrollbar-width:thin; scrollbar-color:var(--trait) transparent; padding-bottom:10px; align-items:start; }
.q-colonne { display:flex; min-height:300px; flex-direction:column; gap:10px; padding:12px; border:1px solid var(--trait); border-radius:16px; background:rgb(255 255 255 / .02); transition:background .15s, border-color .15s; }
.q-colonne.is-libre { border-style:dashed; border-color:#6B4A3E; background:rgb(194 65 43 / .06); }
.q-colonne.is-survol { border-color:var(--vif); background:rgb(124 147 247 / .1); }
.q-colonne > header { display:flex; align-items:center; gap:10px; padding:2px 2px 6px; }
.q-colonne h2 { display:grid; min-width:0; flex:1; margin:0; color:var(--clair); font:800 21px/1.05 var(--titre); }
.q-colonne h2 small { color:var(--doux); font:500 13px var(--corps); }
.q-colonne > header i { padding:0 9px; border-radius:99px; background:var(--rouge); color:#fff; font:700 13px/24px var(--corps); font-style:normal; }
.q-colonne ul { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.q-colonne li[draggable="true"] { cursor:grab; }
.q-colonne li[draggable="true"]:active { cursor:grabbing; }
.q-colonne__vide { padding:18px 8px; color:var(--doux); font-size:13.5px; text-align:center; }
.q-jeton { position:relative; overflow:hidden; border-radius:12px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.q-jeton::before { content:""; position:absolute; inset:0 auto 0 0; width:5px; background:var(--teinte); }
.q-jeton__tete { display:grid; width:100%; gap:2px; justify-items:start; padding:12px 12px 12px 17px; border:0; background:none; text-align:left; }
.q-jeton__tete b { font-size:15px; }
.q-jeton__tete small { color:var(--gris); font-size:12.5px; }
.q-jeton__tete .q-ton { margin-top:6px; }
.q-jeton__corps { display:grid; gap:8px; padding:0 12px 12px 17px; font-size:14px; animation:q-fondu .2s ease; }
.q-jeton__corps > span { display:flex; align-items:center; gap:8px; }
.q-jeton__corps > span svg { width:15px; height:15px; color:var(--gris); }
.q-jeton__corps footer { display:flex; flex-wrap:wrap; align-items:center; gap:6px; padding-top:8px; border-top:1px solid var(--filet); }
.q-confier { display:inline-flex; align-items:center; gap:6px; height:32px; padding:0 8px 0 10px; border:1px solid var(--ligne); border-radius:8px; background:var(--pale); color:var(--encre); font-size:13px; font-weight:600; }
.q-confier svg { width:14px; height:14px; color:var(--gris); }
.q-jeton__corps footer .q-menu:has(.q-confier) { flex:1; } .q-jeton__corps footer .q-menu:has(.q-confier) .q-menu__liste { left:0; right:auto; }
.q-jeton.is-ouvert { box-shadow:0 0 0 2px var(--vif), var(--ombre); }
.q-note { display:flex; flex-wrap:wrap; gap:8px 18px; margin-top:18px; color:var(--doux); }

/* ---------- 3. L'annuaire ---------- */
.q-annuaire__haut { display:flex; flex-wrap:wrap; align-items:flex-end; gap:16px 28px; margin-top:28px; }
.q-geante { display:grid; min-width:0; flex:1 1 520px; gap:6px; }
.q-geante input { width:100%; padding:0 0 8px; border:0; border-bottom:3px solid var(--trait); background:none; color:var(--clair); font:800 clamp(38px, 5vw, 68px)/1 var(--titre); outline:none; }
.q-geante input::placeholder { color:#4A5461; }
.q-geante input:focus { border-color:var(--vif); }
.q-geante small { color:var(--doux); font-size:14.5px; }
.q-annuaire { display:grid; grid-template-columns:minmax(0,1fr) 34px; gap:16px; margin-top:26px; }
.q-annuaire__liste { margin:0; padding:0; list-style:none; }
.q-lettre { display:grid; grid-template-columns:72px minmax(0,1fr); scroll-margin-top:20px; border-top:1px solid var(--trait); }
.q-lettre__l { padding-top:12px; color:var(--kraft); font:800 46px/1 var(--titre); }
.q-lettre ul { margin:0; padding:0; list-style:none; }
.q-entree { border-bottom:1px solid rgb(255 255 255 / .05); }
.q-entree:last-child { border-bottom:0; }
.q-entree__ligne { display:flex; width:100%; flex-wrap:wrap; align-items:baseline; gap:4px 16px; padding:14px 10px; border:0; border-radius:12px; background:none; color:var(--clair); text-align:left; transition:background .15s; }
.q-entree__ligne:hover { background:var(--tapis-2); }
.q-entree__ligne b { font:700 clamp(24px, 2.4vw, 32px)/1.05 var(--titre); letter-spacing:.01em; }
.q-entree__ligne b::before { content:""; display:inline-block; width:9px; height:9px; margin:0 12px 4px 0; border-radius:50%; background:var(--teinte); vertical-align:middle; }
.q-entree__meta { color:var(--doux); font-size:14px; }
.q-entree__droite { display:flex; align-items:center; gap:14px; margin-left:auto; color:var(--doux); font-size:14px; font-variant-numeric:tabular-nums; }
.q-entree__droite .q-ini { background:var(--tapis-3); color:var(--texte); }
.q-entree__libre { color:#F08C76; font-size:13px; font-weight:600; }
.q-entree.is-sommeil .q-entree__ligne b { color:var(--doux); }
.q-entree.is-ouvert .q-entree__ligne { background:#fff; color:var(--encre); border-radius:14px 14px 0 0; }
.q-entree.is-ouvert .q-entree__meta, .q-entree.is-ouvert .q-entree__droite { color:var(--gris); }
.q-entree.is-ouvert .q-entree__droite .q-ini { background:#EEF0F3; color:#3A4551; }
.q-entree__carte { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1.4fr); gap:18px 28px; margin-bottom:14px; padding:6px 20px 0 31px; border-radius:0 0 14px 14px; background:#fff; color:var(--encre); box-shadow:var(--ombre); animation:q-deroule .26s var(--courbe) both; }
@keyframes q-deroule { from { opacity:0; transform:translateY(-8px); } }
.q-entree__col { display:grid; gap:8px; align-content:start; font-size:14.5px; }
.q-entree__col h3 { margin:0 0 2px; color:var(--gris); font:700 17px var(--titre); letter-spacing:.02em; }
.q-entree__col > span { display:flex; align-items:center; gap:9px; }
.q-entree__col > span svg { width:15px; height:15px; color:var(--gris); }
.q-entree__paire { display:grid !important; gap:0 !important; }
.q-entree__paire small { color:var(--gris); font-size:12.5px; }
.q-entree__carte footer { display:flex; flex-wrap:wrap; grid-column:1 / -1; align-items:center; gap:10px 14px; padding:12px 0 14px; border-top:1px solid var(--filet); color:#3A4551; }
.q-entree__carte footer > span { flex:1; }
.q-annuaire__vide { padding:40px 0; color:var(--doux); font-size:18px; }
.q-rail { position:sticky; top:20px; display:flex; height:max-content; flex-direction:column; align-items:center; gap:2px; }
.q-rail a { display:grid; width:30px; height:26px; place-items:center; border-radius:7px; color:var(--doux); font:800 16px var(--titre); text-decoration:none; }
.q-rail a:hover { background:var(--tapis-2); color:var(--kraft); }

@media (prefers-reduced-motion:reduce) { .q-racine *, .q-racine *::before, .q-racine *::after { animation:none !important; transition:none !important; } }
@media (max-width:1023px) { .q-entree__carte { grid-template-columns:minmax(0,1fr); } .q-partage { grid-template-columns:repeat(var(--cols), minmax(240px, 82vw)); } }
@media (max-width:767px) {
  .q-page { padding:14px 12px 110px; }
  .q-coin__outils .q-pastille:not(:first-child) { display:none; }
  .q-trouver { width:100%; }
  .q-grande__coord, .q-fiscal { grid-template-columns:minmax(0,1fr); }
  .q-grande__face { padding:18px 18px 14px 26px; }
  .q-grande__tete { padding-left:20px; }
  .q-faces button { padding:0 9px; font-size:13px; }
  .q-lettre { grid-template-columns:40px minmax(0,1fr); }
  .q-lettre__l { font-size:30px; }
  .q-annuaire { grid-template-columns:minmax(0,1fr); }
  .q-rail { display:none; }
  .q-entree__droite { width:100%; margin-left:0; }
  .q-entree__carte { padding:6px 14px 0 18px; }
}
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [
  { id: "1", lib: "1 · Cartes de visite" },
  { id: "2", lib: "2 · Le partage" },
  { id: "3", lib: "3 · L'annuaire" },
];
function App() {
  const q = new URLSearchParams(location.search);
  const [d, setD] = useState(() => q.get("d") ?? "1");
  const [role, setRole] = useState(() => q.get("r") ?? "admin");
  useEffect(() => {
    history.replaceState(null, "", `?d=${d}&r=${role}`);
  }, [d, role]);
  const [demo, setDemo] = useState(true);
  const b = (actif) => ({ height: 30, padding: "0 11px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer", font: "13px system-ui" });
  return (
    <div className="q-racine">
      <style>{css}</style>
      {d === "1" ? <CartesDeVisite key={`1${role}`} role={role} /> : d === "2" ? <Partage key={`2${role}`} role={role} /> : <Annuaire key={`3${role}`} role={role} />}
      <nav aria-label="Démonstration" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 12, maxWidth: "calc(100vw - 24px)", zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .45)" }}>
        <button onClick={() => setDemo((v) => !v)} aria-expanded={demo} title={demo ? "Replier la démonstration" : "Ouvrir la démonstration"} style={b(false)}>{demo ? "×" : "Démo"}</button>
        {demo && DIRECTIONS.map((x) => <button key={x.id} onClick={() => (setD(x.id), scrollTo(0, 0))} aria-current={d === x.id ? "page" : undefined} style={b(d === x.id)}>{x.lib}</button>)}
        {demo && (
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
