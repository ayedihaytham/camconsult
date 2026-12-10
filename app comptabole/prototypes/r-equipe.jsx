// Maquette (non livrée) : le module Équipe refait de zéro, en trois directions de STRUCTURE différentes. Aucune ne reprend l'ancien écran
// (table-registre des collaborateurs filtrée par statut et fonction + panneau de fiche à onglets Fiche / Accès / Appareils / Droits).
// On garde seulement les informations (prénom, nom, fonction, rôle, e-mail, identifiant, date d'entrée, sociétés suivies, droits, état de
// l'accès, dernière connexion, appareils, comptes des sociétés : responsable ou délégué) et les gestes (ajouter, modifier, confier des
// sociétés, régler les droits, envoyer un lien d'accès à usage unique, fermer une session, désactiver, dupliquer, supprimer).
//   1. Les badges : chaque personne est un badge posé sur la table, dans la famille des cartes de visite retenues pour Sociétés ; les accès
//      à activer passent devant ; le badge s'ouvre en grand et se retourne (la personne, ses clients, ses droits, ses accès).
//   2. La charge : une ligne par personne, ses clients posés dessus ; on voit qui est chargé, on glisse un client d'une ligne à l'autre.
//   3. L'organigramme : le cabinet en arbre, du responsable aux collaborateurs, à leurs clients, aux comptes de chaque client.
// Réservé à l'administrateur et au responsable des collaborateurs (comme aujourd'hui). Données de démonstration.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft, Building2, Check, ChevronDown, CircleHelp, Copy, Inbox, KeyRound, Laptop, Mail, MoreHorizontal, Plus, Search, Send,
  ShieldCheck, Smartphone, Trash2, UserPlus, X,
} from "lucide-react";

/* ---------------------------------------------------------------- Données */
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const ROLES = {
  admin: { id: "admin", nom: "Mohamed Ayedi", ini: "MA", lib: "Administrateur" },
  resp: { id: "resp", nom: "Sami Trabelsi", ini: "ST", lib: "Responsable" },
};
const FONCTIONS = ["Comptable", "Gestionnaire de paie", "Assistant", "Stagiaire"];
const TEINTE_F = { Comptable: "#7C93F7", "Gestionnaire de paie": "#2F7A55", Assistant: "#D8B878", Stagiaire: "#8B6FD0", Responsable: "#C2412B" };
const SOCIETES = {
  atl: { nom: "Atlas Conseil SARL", code: "ATL", charge: 3 }, cdg: { nom: "Carthage Digital", code: "CDG", charge: 2 }, mdt: { nom: "Medina Textile", code: "MDT", charge: 2 },
  olv: { nom: "Olive & Co", code: "OLV", charge: 1 }, shx: { nom: "Sahara Export", code: "SHX", charge: 3 }, dje: { nom: "Djerba Évasion", code: "DJE", charge: 1 },
  krc: { nom: "Kairouan Céramique", code: "KRC", charge: 1 }, sfl: { nom: "Sfax Logistique", code: "SFL", charge: 1 }, aew: { nom: "Association El Wafa", code: "AEW", charge: 1 },
  mns: { nom: "Monastir Santé", code: "MNS", charge: 1 }, gbs: { nom: "Gabès Solaire", code: "GBS", charge: 0 },
};
const DROITS = [
  { id: "consulter", lib: "Consulter les dossiers", court: "Voir" },
  { id: "deposer", lib: "Déposer des fichiers", court: "Déposer" },
  { id: "modifier", lib: "Modifier les sociétés", court: "Modifier" },
  { id: "supprimer", lib: "Supprimer", court: "Supprimer" },
  { id: "messagerie", lib: "Messagerie", court: "Écrire" },
];
const D = (consulter, deposer, modifier, supprimer, messagerie) => ({ consulter, deposer, modifier, supprimer, messagerie });
const EQUIPE0 = [
  { id: "st", prenom: "Sami", nom: "Trabelsi", fonction: "Comptable", responsable: true, email: "sami.trabelsi@cabinet.tn", identifiant: "s.trabelsi", acces: "actif", vu: "en ligne", enLigne: true, entree: "mars 2019", societes: [], droits: D(1, 1, 1, 1, 1), taches: 4 },
  { id: "ib", prenom: "Ines", nom: "Ben Ali", fonction: "Comptable", email: "ines.benali@cabinet.tn", identifiant: "i.benali", acces: "actif", vu: "en ligne", enLigne: true, entree: "sept. 2021", societes: ["atl", "cdg", "mdt", "aew"], droits: D(1, 1, 1, 0, 1), taches: 7 },
  { id: "yk", prenom: "Youssef", nom: "Karray", fonction: "Comptable", email: "youssef.karray@cabinet.tn", identifiant: "y.karray", acces: "actif", vu: "hier à 18 h", enLigne: false, entree: "févr. 2022", societes: ["shx", "sfl"], droits: D(1, 1, 0, 0, 1), taches: 3 },
  { id: "lm", prenom: "Leila", nom: "Mansour", fonction: "Gestionnaire de paie", email: "leila.mansour@cabinet.tn", identifiant: "l.mansour", acces: "actif", vu: "en ligne", enLigne: true, entree: "janv. 2023", societes: ["dje", "krc"], droits: D(1, 1, 0, 0, 1), taches: 2 },
  { id: "rk", prenom: "Rim", nom: "Kallel", fonction: "Assistant", email: "rim.kallel@cabinet.tn", identifiant: "r.kallel", acces: "lien", vu: null, enLigne: false, entree: "déc. 2026", societes: ["olv"], droits: D(1, 0, 0, 0, 1), taches: 0 },
  { id: "wc", prenom: "Walid", nom: "Chaabane", fonction: "Stagiaire", email: "walid.chaabane@cabinet.tn", identifiant: "w.chaabane", acces: "inactif", vu: "le 4 oct.", enLigne: false, entree: "juil. 2026", societes: [], droits: D(1, 0, 0, 0, 0), taches: 0 },
];
const CLIENTS = [
  { id: "kh", prenom: "Karim", nom: "Haddad", soc: "atl", delegue: false, acces: "actif", vu: "ce matin" },
  { id: "nb", prenom: "Nadia", nom: "Bouzid", soc: "atl", delegue: true, acces: "lien", vu: null },
  { id: "hm", prenom: "Hatem", nom: "Mejri", soc: "cdg", delegue: false, acces: "actif", vu: "hier" },
  { id: "ss", prenom: "Salma", nom: "Saidi", soc: "mdt", delegue: false, acces: "actif", vu: "le 2 déc." },
  { id: "ag", prenom: "Anis", nom: "Gharbi", soc: "olv", delegue: false, acces: "actif", vu: "ce matin" },
  { id: "fz", prenom: "Fatma", nom: "Zribi", soc: "shx", delegue: false, acces: "inactif", vu: "le 12 août" },
];
const ini = (p) => `${p.prenom[0]}${p.nom[0]}`;
const ACCES = { actif: "Accès actif", lien: "Lien envoyé, accès pas encore choisi", inactif: "Désactivé" };
const ACCES_COURT = { actif: "Actif", lien: "À activer", inactif: "Désactivé" };
const fonctionDe = (p) => (p.responsable ? "Responsable des collaborateurs" : p.fonction);
const teinteDe = (p) => TEINTE_F[p.responsable ? "Responsable" : p.fonction];

function useEquipe() {
  const [equipe, setEquipe] = useState(EQUIPE0);
  const maj = (id, champs) => setEquipe((l) => l.map((p) => (p.id === id ? { ...p, ...champs } : p)));
  const confier = (socId, versId) => setEquipe((l) => l.map((p) => ({ ...p, societes: p.id === versId ? [...new Set([...p.societes, socId])] : p.societes.filter((s) => s !== socId) })));
  return { equipe, maj, confier };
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



/** Les interrupteurs des droits : un mot par droit, lisible sans couleur (Oui / Non écrit). */
function Droits({ p, admin, maj, onAnnonce, compact }) {
  return (
    <ul className={`r-droits ${compact ? "is-compact" : ""}`}>
      {DROITS.map((d) => {
        const on = Boolean(p.droits[d.id]);
        const bloque = p.responsable || (!admin && d.id === "supprimer");
        return (
          <li key={d.id}>
            <button
              type="button"
              role="switch"
              aria-checked={on}
              disabled={bloque}
              aria-label={d.lib}
              title={bloque && !p.responsable ? "Seul l'administrateur donne ce droit" : undefined}
              onClick={() => (maj(p.id, { droits: { ...p.droits, [d.id]: on ? 0 : 1 } }), onAnnonce(`${d.lib} : ${on ? "retiré" : "accordé"}`))}
            >
              <i aria-hidden="true" />
              <span>{compact ? d.court : d.lib}</span>
              {!compact && <small>{on ? "Oui" : "Non"}</small>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** L'accès : jamais de mot de passe ; un lien à usage unique, les appareils et leurs sessions. */
function Acces({ p, onAnnonce }) {
  const [lien, setLien] = useState(false);
  return (
    <div className="r-acces">
      <p className={`r-acces__etat is-${p.acces}`}><KeyRound aria-hidden="true" />{ACCES[p.acces]}{p.vu && p.acces !== "lien" ? `, vu ${p.vu}` : ""}</p>
      {lien ? (
        <p className="r-lien-pret" role="status"><b>Lien prêt, valable 48 heures.</b> Il vient de partir à {p.email}. <button type="button" className="q-lien" onClick={() => onAnnonce("Lien copié")}><Copy aria-hidden="true" />Copier le lien</button></p>
      ) : (
        <button type="button" className="q-b is-petit" onClick={() => setLien(true)}><Send aria-hidden="true" />{p.acces === "actif" ? "Lui faire choisir un nouveau mot de passe" : "Envoyer un nouveau lien"}</button>
      )}
      {p.acces === "actif" && (
        <ul className="r-appareils">
          <li><Laptop aria-hidden="true" /><span><b>Ordinateur, Chrome</b><small>Tunis, {p.enLigne ? "actif maintenant" : `vu ${p.vu}`}</small></span><button type="button" className="q-lien is-rouge" onClick={() => onAnnonce("Session fermée")}>Fermer</button></li>
          <li><Smartphone aria-hidden="true" /><span><b>Téléphone, Safari</b><small>Tunis, il y a 3 jours</small></span><button type="button" className="q-lien is-rouge" onClick={() => onAnnonce("Session fermée")}>Fermer</button></li>
        </ul>
      )}
    </div>
  );
}

const actionsPersonne = (p, maj, onAnnonce) => [
  { lib: "Dupliquer (mêmes clients et droits)", icone: Copy, onClick: () => onAnnonce("Fiche dupliquée") },
  { lib: p.acces === "inactif" ? "Réactiver l'accès" : "Désactiver l'accès", icone: ShieldCheck, onClick: () => (maj(p.id, { acces: p.acces === "inactif" ? "lien" : "inactif" }), onAnnonce(p.acces === "inactif" ? "Accès réactivé, lien envoyé" : "Accès désactivé")) },
  { lib: "Retirer du cabinet", icone: Trash2, rouge: true },
];

/* ================================================================ 1. Les badges */
function Badges({ role }) {
  const { equipe, maj, confier } = useEquipe();
  const admin = role === "admin";
  const [pile, setPile] = useState("cabinet");
  const [q, setQ] = useState("");
  const [ouvert, setOuvert] = useState(null);
  const [annonce, setAnnonce] = useState("");
  const trouve = (p) => !q || norm(`${p.prenom} ${p.nom} ${p.fonction ?? ""} ${p.soc ? SOCIETES[p.soc].nom : ""}`).includes(norm(q));
  const cabinet = equipe.filter(trouve);
  const aActiver = cabinet.filter((p) => p.acces === "lien");
  const actifs = cabinet.filter((p) => p.acces === "actif");
  const eteints = cabinet.filter((p) => p.acces === "inactif");
  const choisi = equipe.find((p) => p.id === ouvert);
  const clients = CLIENTS.filter(trouve);
  const parSociete = Object.entries(clients.reduce((m, c) => ({ ...m, [c.soc]: [...(m[c.soc] ?? []), c] }), {}));

  const badge = (p, k) => (
    <li key={p.id} style={{ "--k": k, "--teinte": teinteDe(p) }}>
      <button type="button" className={`r-badge ${p.acces === "inactif" ? "is-eteint" : ""}`} onClick={() => setOuvert(p.id)}>
        <span className="r-badge__fente" aria-hidden="true" />
        <span className="r-badge__visage">{ini(p)}{p.enLigne && <i className="r-present" aria-label="En ligne" />}</span>
        <span className="r-badge__nom">{p.prenom}<br />{p.nom}</span>
        <span className="r-badge__fonction">{fonctionDe(p)}</span>
        <span className="r-badge__pied">
          {p.responsable ? "Toutes les sociétés" : p.societes.length ? <span className="r-codes">{p.societes.slice(0, 4).map((s) => <b key={s}>{SOCIETES[s].code}</b>)}{p.societes.length > 4 && <em>+{p.societes.length - 4}</em>}</span> : <span className="is-rouge">Aucun client</span>}
        </span>
        <span className={`r-badge__acces is-${p.acces}`}>{ACCES_COURT[p.acces]}{p.acces === "actif" && !p.enLigne ? `, vu ${p.vu}` : p.enLigne ? ", en ligne" : ""}</span>
      </button>
    </li>
  );

  return (
    <div className="q-page">
      <Coin role={role} />
      <header className="q-tete">
        <div>
          <h1>L'équipe</h1>
          <p>{pluriel(equipe.filter((p) => p.acces !== "inactif").length, "badge actif", "badges actifs")} au cabinet, {equipe.filter((p) => p.enLigne).length} en ligne.{aActiver.length ? ` ${pluriel(aActiver.length, "accès attend", "accès attendent")} encore d'être activé${aActiver.length > 1 ? "s" : ""}.` : ""}</p>
        </div>
        <label className="q-trouver"><Search aria-hidden="true" /><span className="sr-only">Trouver quelqu'un</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Trouver quelqu'un" /></label>
      </header>
      <div className="r-onglets" role="tablist" aria-label="Badges">
        <button type="button" role="tab" aria-selected={pile === "cabinet"} onClick={() => setPile("cabinet")}>Le cabinet <b>{equipe.length}</b></button>
        <button type="button" role="tab" aria-selected={pile === "clients"} onClick={() => setPile("clients")}>Chez les clients <b>{CLIENTS.length}</b></button>
      </div>
      {pile === "cabinet" ? (
        <>
          {aActiver.length > 0 && (
            <section className="q-rang" aria-labelledby="b-activer">
              <h2 id="b-activer">À activer <span>Le lien est parti, la personne n'a pas encore choisi son mot de passe.</span></h2>
              <ul className="r-badges">{aActiver.map(badge)}</ul>
            </section>
          )}
          <section className="q-rang" aria-labelledby="b-actifs">
            <h2 id="b-actifs">Au travail <span>{pluriel(actifs.length, "personne")}</span></h2>
            <ul className="r-badges">
              <li><button type="button" className="r-badge is-nouveau"><span className="r-badge__fente" aria-hidden="true" /><Plus aria-hidden="true" /><b>Nouveau badge</b><small>Prénom, nom, e-mail : le lien d'accès part tout seul</small></button></li>
              {actifs.map(badge)}
            </ul>
          </section>
          {eteints.length > 0 && (
            <section className="q-rang" aria-labelledby="b-eteints">
              <h2 id="b-eteints">Badges rendus <span>L'accès est désactivé ; l'historique reste.</span></h2>
              <ul className="r-badges">{eteints.map(badge)}</ul>
            </section>
          )}
        </>
      ) : (
        <section className="q-rang" aria-label="Comptes des sociétés">
          <p className="r-explique">Les personnes des sociétés clientes qui se connectent pour déposer leurs pièces. Le responsable reçoit les collectes ; un délégué reçoit les tâches que son responsable lui confie.</p>
          <div className="r-trousseaux">
            {parSociete.map(([soc, cs]) => (
              <article key={soc} className="r-trousseau" aria-labelledby={`t-${soc}`}>
                <header><b className="r-trousseau__code">{SOCIETES[soc].code}</b><h3 id={`t-${soc}`}>{SOCIETES[soc].nom}</h3></header>
                <ul>
                  {cs.map((c) => (
                    <li key={c.id}>
                      <span className="q-ini">{ini(c)}</span>
                      <span className="r-trousseau__qui"><b>{c.prenom} {c.nom}</b><small>{c.delegue ? "Délégué" : "Responsable"}, {c.vu ? `vu ${c.vu}` : "jamais connecté"}</small></span>
                      <span className={`q-acces is-${c.acces}`}>{ACCES_COURT[c.acces]}</span>
                      {c.acces !== "actif" && <button type="button" className="q-lien" onClick={() => setAnnonce(`Lien envoyé à ${c.prenom}`)}><Send aria-hidden="true" />Lien</button>}
                    </li>
                  ))}
                </ul>
                <button type="button" className="q-lien"><UserPlus aria-hidden="true" />Ajouter quelqu'un de {SOCIETES[soc].code}</button>
              </article>
            ))}
          </div>
        </section>
      )}
      {choisi && <GrandBadge p={choisi} admin={admin} maj={maj} confier={confier} onFermer={() => setOuvert(null)} onAnnonce={setAnnonce} />}
      <Annonce texte={annonce} onFin={() => setAnnonce("")} />
    </div>
  );
}

function GrandBadge({ p, admin, maj, confier, onFermer, onAnnonce }) {
  const [face, setFace] = useState("personne");
  const [q, setQ] = useState("");
  useEffect(() => {
    const f = (e) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [onFermer]);
  const ch = (cle) => (v) => (maj(p.id, { [cle]: v }), onAnnonce("Enregistré"));
  const FACES = [
    { id: "personne", lib: "La personne" },
    ...(p.responsable ? [] : [{ id: "clients", lib: `Ses clients (${p.societes.length})` }]),
    { id: "droits", lib: "Ses droits" },
    { id: "acces", lib: "Son accès" },
  ];
  return (
    <div className="q-voile" onClick={onFermer}>
      <div className="q-grande r-grand" role="dialog" aria-modal="true" aria-label={`${p.prenom} ${p.nom}`} style={{ "--teinte": teinteDe(p) }} onClick={(e) => e.stopPropagation()}>
        <header className="q-grande__tete">
          <div className="q-faces" role="tablist" aria-label="Faces du badge">
            {FACES.map((f) => <button key={f.id} type="button" role="tab" aria-selected={face === f.id} onClick={() => setFace(f.id)}>{f.lib}</button>)}
          </div>
          <Menu libelle={`Autres actions : ${p.prenom} ${p.nom}`} items={actionsPersonne(p, maj, onAnnonce)} />
          <button type="button" className="q-fermer" onClick={onFermer} aria-label="Reposer le badge"><X aria-hidden="true" /></button>
        </header>
        <div className="r-grand__corps">
          <span className="r-grand__visage" aria-hidden="true">{ini(p)}</span>
          <div className="q-grande__face" key={face}>
            {face === "personne" && (
              <>
                <span className="r-grand__nom"><Editable valeur={p.prenom} onChange={ch("prenom")} lib="Prénom" modifiable /> <Editable valeur={p.nom} onChange={ch("nom")} lib="Nom" modifiable /></span>
                <div className="r-fonctions" role="radiogroup" aria-label="Fonction">
                  {p.responsable ? <span className="r-fonction is-fixe">Responsable des collaborateurs</span> : FONCTIONS.map((f) => (
                    <button key={f} type="button" role="radio" aria-checked={p.fonction === f} onClick={() => ch("fonction")(f)} style={{ "--teinte": TEINTE_F[f] }} className="r-fonction"><i aria-hidden="true" />{f}</button>
                  ))}
                </div>
                <dl className="r-infos">
                  <div><dt>E-mail</dt><dd><Mail aria-hidden="true" /><Editable valeur={p.email} onChange={ch("email")} lib="E-mail" modifiable type="email" /></dd></div>
                  <div><dt>Identifiant de connexion</dt><dd><Editable valeur={p.identifiant} onChange={ch("identifiant")} lib="Identifiant" modifiable /></dd></div>
                  <div><dt>Au cabinet depuis</dt><dd>{p.entree}</dd></div>
                  <div><dt>En ce moment</dt><dd>{pluriel(p.taches, "tâche ouverte", "tâches ouvertes")}</dd></div>
                </dl>
              </>
            )}
            {face === "clients" && (
              <>
                <p className="q-doux">Cochez les sociétés que {p.prenom} suit. Une société n'est suivie que par une personne : la confier ici la retire à l'autre.</p>
                <label className="r-chercher"><Search aria-hidden="true" /><span className="sr-only">Chercher une société</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher une société" /></label>
                <ul className="r-coches">
                  {Object.entries(SOCIETES).filter(([, s]) => !q || norm(`${s.nom} ${s.code}`).includes(norm(q))).map(([id, s]) => {
                    const on = p.societes.includes(id);
                    return (
                      <li key={id}>
                        <button type="button" role="checkbox" aria-checked={on} onClick={() => (on ? maj(p.id, { societes: p.societes.filter((x) => x !== id) }) : confier(id, p.id), onAnnonce(on ? `${s.code} retirée` : `${s.code} confiée à ${p.prenom}`))}>
                          <span className="r-coche" aria-hidden="true"><Check /></span>
                          <b>{s.code}</b>{s.nom}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            {face === "droits" && (
              <>
                <p className="q-doux">{p.responsable ? "Le responsable a tous les droits ; ils ne se règlent pas." : `Ce que ${p.prenom} peut faire dans les dossiers de ses clients.`}</p>
                <Droits p={p} admin={admin} maj={maj} onAnnonce={onAnnonce} />
              </>
            )}
            {face === "acces" && <Acces p={p} onAnnonce={onAnnonce} />}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ================================================================ 2. La charge */
function Charge({ role }) {
  const { equipe, maj, confier } = useEquipe();
  const admin = role === "admin";
  const [ouvert, setOuvert] = useState(null);
  const [survol, setSurvol] = useState(null);
  const [annonce, setAnnonce] = useState("");
  const collabs = equipe.filter((p) => !p.responsable);
  const suivies = new Set(collabs.flatMap((p) => p.societes));
  const libres = Object.keys(SOCIETES).filter((s) => !suivies.has(s));
  const poids = (p) => p.societes.reduce((n, s) => n + SOCIETES[s].charge, 0) + p.taches;
  const max = Math.max(...collabs.map(poids), 1);
  const deposer = (versId, e) => {
    e.preventDefault();
    setSurvol(null);
    const soc = e.dataTransfer.getData("text/plain");
    if (!soc) return;
    if (versId) confier(soc, versId);
    else equipe.forEach((p) => p.societes.includes(soc) && maj(p.id, { societes: p.societes.filter((s) => s !== soc) }));
    setAnnonce(versId ? `${SOCIETES[soc].code} confiée à ${equipe.find((p) => p.id === versId).prenom}` : `${SOCIETES[soc].code} remise à confier`);
  };
  const jeton = (s) => (
    <li key={s} draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", s)} className="r-jeton" style={{ "--poids": SOCIETES[s].charge }} title={`${SOCIETES[s].nom} : glisser pour confier`}>
      <b>{SOCIETES[s].code}</b><small>{SOCIETES[s].nom}</small>
    </li>
  );
  return (
    <div className="q-page">
      <Coin role={role} />
      <header className="q-tete">
        <div>
          <h1>Qui porte quoi</h1>
          <p>Une ligne par personne, ses clients posés dessus ; la jauge additionne les collectes ouvertes et les tâches. Glissez un client d'une ligne à l'autre pour le confier.</p>
        </div>
        <button type="button" className="q-b is-clair"><UserPlus aria-hidden="true" />Ajouter quelqu'un</button>
      </header>
      {libres.length > 0 && (
        <section className={`r-libres ${survol === "libre" ? "is-survol" : ""}`} aria-labelledby="ch-libres" onDragOver={(e) => (e.preventDefault(), setSurvol("libre"))} onDragLeave={() => setSurvol(null)} onDrop={(e) => deposer(null, e)}>
          <h2 id="ch-libres">À confier <b>{libres.length}</b></h2>
          <ul>{libres.map(jeton)}</ul>
        </section>
      )}
      <ol className="r-lignes">
        {collabs.map((p) => {
          const ouv = ouvert === p.id;
          const w = poids(p);
          return (
            <li key={p.id} className={`r-ligne ${survol === p.id ? "is-survol" : ""} ${p.acces === "inactif" ? "is-eteint" : ""}`} onDragOver={(e) => (e.preventDefault(), setSurvol(p.id))} onDragLeave={() => setSurvol(null)} onDrop={(e) => deposer(p.id, e)}>
              <button type="button" className="r-ligne__qui" aria-expanded={ouv} onClick={() => setOuvert(ouv ? null : p.id)}>
                <span className="r-ligne__visage" style={{ "--teinte": teinteDe(p) }}>{ini(p)}{p.enLigne && <i className="r-present" aria-label="En ligne" />}</span>
                <span className="r-ligne__nom"><b>{p.prenom} {p.nom}</b><small>{p.fonction}{p.acces !== "actif" ? `, ${ACCES_COURT[p.acces].toLowerCase()}` : ""}</small></span>
                <ChevronDown aria-hidden="true" className="r-ligne__fleche" />
              </button>
              <ul className="r-ligne__clients">{p.societes.length ? p.societes.map(jeton) : <li className="r-ligne__vide">Déposez un client ici</li>}</ul>
              <span className="r-jauge" aria-label={`Charge : ${w}`}><i style={{ width: `${(w / max) * 100}%` }} /><b>{w}</b></span>
              {ouv && (
                <div className="r-ligne__detail">
                  <div><h3>Droits</h3><Droits p={p} admin={admin} maj={maj} onAnnonce={setAnnonce} compact /></div>
                  <div><h3>Accès</h3><Acces p={p} onAnnonce={setAnnonce} /></div>
                  <div className="r-ligne__fin"><span><Mail aria-hidden="true" />{p.email}</span><Menu libelle={`Autres actions : ${p.prenom}`} items={actionsPersonne(p, maj, setAnnonce)} /></div>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="q-note">Le responsable ({equipe.find((p) => p.responsable).prenom}) voit toutes les sociétés et n'a pas de ligne de charge. Les comptes des sociétés se gèrent depuis la carte de chaque société.</p>
      <Annonce texte={annonce} onFin={() => setAnnonce("")} />
    </div>
  );
}

/* ================================================================ 3. L'organigramme */
function Organigramme({ role }) {
  const { equipe, maj } = useEquipe();
  const admin = role === "admin";
  const [choisi, setChoisi] = useState("ib");
  const [annonce, setAnnonce] = useState("");
  const resp = equipe.find((p) => p.responsable);
  const collabs = equipe.filter((p) => !p.responsable);
  const p = equipe.find((x) => x.id === choisi) ?? CLIENTS.find((x) => x.id === choisi);
  const estClient = p && "soc" in p;
  const noeud = (x, extra = "") => (
    <button type="button" className={`r-noeud ${extra} ${choisi === x.id ? "is-choisi" : ""} ${x.acces === "inactif" ? "is-eteint" : ""}`} onClick={() => setChoisi(x.id)} style={{ "--teinte": "soc" in x ? "#9AA3AE" : teinteDe(x) }}>
      <span className="r-noeud__visage">{ini(x)}{x.enLigne && <i className="r-present" aria-label="En ligne" />}</span>
      <span className="r-noeud__nom"><b>{x.prenom} {x.nom}</b><small>{"soc" in x ? (x.delegue ? "Délégué" : "Responsable société") : fonctionDe(x)}</small></span>
      {x.acces === "lien" && <span className="r-noeud__alerte">à activer</span>}
    </button>
  );
  return (
    <div className="q-page">
      <Coin role={role} />
      <header className="q-tete">
        <div>
          <h1>Le cabinet, de haut en bas</h1>
          <p>Du responsable aux collaborateurs, de chaque collaborateur à ses clients, de chaque client aux personnes qui s'y connectent. Choisissez quelqu'un : sa carte s'ouvre à droite de l'arbre.</p>
        </div>
      </header>
      <div className="r-orga">
        <div className="r-arbre">
          <div className="r-arbre__racine">{noeud(resp, "is-racine")}</div>
          <ul className="r-arbre__branches">
            {collabs.map((c) => (
              <li key={c.id}>
                {noeud(c)}
                {c.societes.length > 0 && (
                  <ul className="r-arbre__feuilles">
                    {c.societes.map((s) => {
                      const comptes = CLIENTS.filter((x) => x.soc === s);
                      return (
                        <li key={s}>
                          <span className="r-feuille"><b>{SOCIETES[s].code}</b>{SOCIETES[s].nom}</span>
                          {comptes.length > 0 && <ul className="r-arbre__comptes">{comptes.map((x) => <li key={x.id}>{noeud(x, "is-client")}</li>)}</ul>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            ))}
            <li><button type="button" className="r-noeud is-ajout"><Plus aria-hidden="true" />Ajouter quelqu'un</button></li>
          </ul>
        </div>
        {p && (
          <aside className="q-carte-blanche r-fiche" aria-labelledby="o-nom" key={p.id} style={{ "--teinte": estClient ? "#9AA3AE" : teinteDe(p) }}>
            <header>
              <span className="r-grand__visage is-petit" aria-hidden="true">{ini(p)}</span>
              <div><h2 id="o-nom">{p.prenom} {p.nom}</h2><small>{estClient ? `${p.delegue ? "Délégué" : "Responsable"} chez ${SOCIETES[p.soc].nom}` : fonctionDe(p)}</small></div>
              {!estClient && <Menu libelle={`Autres actions : ${p.prenom}`} items={actionsPersonne(p, maj, setAnnonce)} />}
            </header>
            {!estClient && <p className="r-fiche__ligne"><Mail aria-hidden="true" />{p.email}</p>}
            {!estClient && !p.responsable && <section><h3>Droits</h3><Droits p={p} admin={admin} maj={maj} onAnnonce={setAnnonce} compact /></section>}
            <section><h3>Accès</h3>{estClient ? <p className={`r-acces__etat is-${p.acces}`}><KeyRound aria-hidden="true" />{ACCES[p.acces]}{p.vu ? `, vu ${p.vu}` : ""}</p> : <Acces p={p} onAnnonce={setAnnonce} />}</section>
          </aside>
        )}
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

.q-carte-blanche { border-radius:16px; background:#fff; color:var(--encre); box-shadow:var(--ombre); }
.r-present { position:absolute; right:-2px; bottom:-2px; width:12px; height:12px; border:2px solid #fff; border-radius:50%; background:#2FA36B; }

/* ---------- 1. Badges ---------- */
.r-onglets { display:inline-flex; gap:4px; margin-top:26px; padding:4px; border-radius:12px; background:var(--profond); }
.r-onglets button { display:inline-flex; align-items:center; gap:8px; height:38px; padding:0 16px; border:0; border-radius:9px; background:none; color:var(--doux); font-weight:600; }
.r-onglets button b { padding:0 8px; border-radius:99px; background:var(--tapis-3); color:var(--texte); font-size:12.5px; }
.r-onglets button[aria-selected="true"] { background:var(--clair); color:var(--encre); }
.r-onglets button[aria-selected="true"] b { background:var(--encre); color:#fff; }
.r-badges { display:grid; grid-template-columns:repeat(auto-fill, minmax(190px, 1fr)); gap:18px; margin:0; padding:0; list-style:none; }
.r-badge { position:relative; display:flex; width:100%; aspect-ratio:.68; flex-direction:column; align-items:center; gap:4px; padding:30px 14px 14px; overflow:hidden; border:0; border-radius:14px; background:#fff; color:var(--encre); text-align:center; box-shadow:var(--ombre);
  transition:transform .22s var(--courbe); animation:q-pose .4s var(--courbe) both; animation-delay:calc(var(--k, 0) * 35ms); }
.r-badge::after { content:""; position:absolute; inset:auto 0 0 0; height:7px; background:var(--teinte); }
.r-badge:hover { transform:translateY(-4px) rotate(.8deg); }
.r-badge__fente { position:absolute; top:10px; left:50%; width:38px; height:7px; border-radius:99px; background:var(--tapis); transform:translateX(-50%); box-shadow:inset 0 1px 2px rgb(0 0 0 / .5); }
.r-badge__visage { position:relative; display:grid; width:74px; height:74px; margin:8px 0 6px; place-items:center; border-radius:18px; background:var(--teinte); color:#fff; font:800 32px var(--titre); }
.r-badge__nom { font:800 23px/1 var(--titre); }
.r-badge__fonction { color:var(--gris); font-size:13px; }
.r-badge__pied { margin-top:auto; font-size:13px; font-weight:600; }
.r-codes { display:inline-flex; flex-wrap:wrap; justify-content:center; gap:3px; }
.r-codes b { padding:0 5px; border-radius:5px; background:#EEF0F3; font-size:11.5px; letter-spacing:.04em; }
.r-codes em { color:var(--gris); font-size:12px; font-style:normal; }
.r-badge__acces { width:100%; padding-top:8px; margin-bottom:6px; border-top:1px dashed var(--ligne); font-size:12.5px; font-weight:600; }
.r-badge__acces.is-actif { color:var(--vert); } .r-badge__acces.is-lien { color:var(--ambre); } .r-badge__acces.is-inactif { color:var(--gris); }
.r-badge.is-eteint { background:#E9EBEE; } .r-badge.is-eteint .r-badge__visage { background:#9AA3AE; }
.r-badge.is-nouveau { justify-content:center; border:2px dashed var(--trait); background:none; color:var(--texte); box-shadow:none; }
.r-badge.is-nouveau::after { display:none; }
.r-badge.is-nouveau svg { width:30px; height:30px; color:var(--vif); }
.r-badge.is-nouveau b { font:800 24px var(--titre); }
.r-badge.is-nouveau small { color:var(--doux); }
.r-badge.is-nouveau .r-badge__fente { background:var(--trait); }
.r-explique { max-width:72ch; margin:0 0 16px; color:var(--doux); }
.r-trousseaux { display:grid; grid-template-columns:repeat(auto-fill, minmax(330px, 1fr)); gap:16px; }
.r-trousseau { display:grid; gap:8px; padding:16px 18px; border-radius:14px; background:#fff; color:var(--encre); box-shadow:var(--ombre); }
.r-trousseau header { display:flex; align-items:center; gap:10px; }
.r-trousseau__code { font:800 24px var(--titre); letter-spacing:.06em; }
.r-trousseau h3 { margin:0; color:var(--gris); font-size:14px; font-weight:600; }
.r-trousseau ul { margin:0; padding:0; list-style:none; }
.r-trousseau li { display:flex; align-items:center; gap:10px; padding:8px 0; border-bottom:1px solid var(--filet); }
.r-trousseau__qui { display:grid; min-width:0; flex:1; } .r-trousseau__qui small { color:var(--gris); font-size:12.5px; }
.r-grand__corps { display:grid; grid-template-columns:120px minmax(0,1fr); gap:0; padding-left:20px; }
.r-grand__visage { display:grid; width:96px; height:96px; margin:24px 0 0 10px; place-items:center; border-radius:22px; background:var(--teinte); color:#fff; font:800 42px var(--titre); transform:rotate(-3deg); box-shadow:4px 5px 0 var(--kraft); }
.r-grand__visage.is-petit { width:52px; height:52px; margin:0; border-radius:14px; font-size:24px; box-shadow:3px 3px 0 var(--kraft); }
.r-grand .q-grande__face { padding-left:16px; }
.r-grand__nom { font:800 clamp(34px, 4vw, 48px)/1 var(--titre); }
.r-fonctions { display:flex; flex-wrap:wrap; gap:6px; margin-top:4px; }
.r-fonction { display:inline-flex; align-items:center; gap:7px; height:32px; padding:0 12px; border:1px solid var(--ligne); border-radius:99px; background:#fff; font-size:13.5px; font-weight:600; }
.r-fonction i { width:9px; height:9px; border-radius:50%; background:var(--teinte); }
.r-fonction[aria-checked="true"] { border-color:var(--encre); background:var(--encre); color:#fff; }
.r-fonction.is-fixe { border-color:var(--rouge-pale); background:var(--rouge-pale); color:var(--rouge); }
.r-infos { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:12px 22px; margin:16px 0 0; padding-top:16px; border-top:1px solid var(--filet); }
.r-infos dt { color:var(--gris); font-size:13px; }
.r-infos dd { display:flex; align-items:center; gap:8px; margin:2px 0 0; font-weight:600; overflow-wrap:anywhere; }
.r-infos dd svg { width:15px; height:15px; color:var(--gris); }
.r-chercher { display:flex; align-items:center; gap:8px; height:40px; padding:0 12px; border:1px solid var(--ligne); border-radius:10px; color:var(--gris); }
.r-chercher input { min-width:0; flex:1; border:0; color:var(--encre); outline:none; }
.r-chercher:focus-within { border-color:var(--bleu); box-shadow:0 0 0 3px rgb(61 87 216 / .16); }
.r-coches { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:2px 16px; max-height:260px; margin:0; padding:0; overflow:auto; list-style:none; }
.r-coches button { display:flex; width:100%; align-items:center; gap:10px; padding:8px 4px; border:0; border-bottom:1px solid var(--filet); background:none; text-align:left; font-size:14px; }
.r-coches button b { min-width:36px; font:800 16px var(--titre); letter-spacing:.05em; }
.r-coche { display:grid; width:20px; height:20px; flex:none; place-items:center; border:1.5px solid var(--ligne); border-radius:6px; color:transparent; }
.r-coche svg { width:14px; height:14px; }
.r-coches button[aria-checked="true"] .r-coche { border-color:var(--encre); background:var(--encre); color:#fff; }
.r-droits { display:grid; gap:2px; margin:0; padding:0; list-style:none; }
.r-droits button { display:flex; width:100%; align-items:center; gap:12px; padding:9px 2px; border:0; border-bottom:1px solid var(--filet); background:none; color:var(--encre); text-align:left; font-size:14.5px; font-weight:600; }
.r-droits button span { flex:1; }
.r-droits button small { width:28px; color:var(--gris); font-size:13px; }
.r-droits i { position:relative; width:40px; height:24px; flex:none; border-radius:99px; background:#D5DAE0; transition:background .18s; }
.r-droits i::after { content:""; position:absolute; top:3px; left:3px; width:18px; height:18px; border-radius:50%; background:#fff; box-shadow:0 1px 3px rgb(0 0 0 / .25); transition:transform .18s var(--courbe); }
.r-droits button[aria-checked="true"] i { background:var(--encre); }
.r-droits button[aria-checked="true"] i::after { transform:translateX(16px); }
.r-droits button[aria-checked="true"] small { color:var(--encre); }
.r-droits button:disabled { opacity:.5; cursor:not-allowed; }
.r-droits.is-compact { display:flex; flex-wrap:wrap; gap:6px; }
.r-droits.is-compact button { width:auto; gap:7px; padding:0 11px 0 6px; height:32px; border:1px solid var(--ligne); border-radius:99px; font-size:13px; }
.r-droits.is-compact i { width:30px; height:18px; } .r-droits.is-compact i::after { top:2px; left:2px; width:14px; height:14px; }
.r-droits.is-compact button[aria-checked="true"] i::after { transform:translateX(12px); }
.r-droits.is-compact button[aria-checked="true"] { border-color:var(--encre); }
.r-acces { display:grid; gap:12px; justify-items:start; }
.r-acces__etat { display:flex; align-items:center; gap:8px; margin:0; font-weight:600; }
.r-acces__etat.is-actif { color:var(--vert); } .r-acces__etat.is-lien { color:var(--ambre); } .r-acces__etat.is-inactif { color:var(--gris); }
.r-acces__etat svg { width:16px; height:16px; }
.r-lien-pret { margin:0; padding:12px 14px; border-radius:10px; background:var(--vert-pale); color:var(--encre); font-size:14px; }
.r-appareils { display:grid; width:100%; margin:0; padding:0; list-style:none; }
.r-appareils li { display:flex; align-items:center; gap:12px; padding:9px 0; border-bottom:1px solid var(--filet); }
.r-appareils li > svg { color:var(--gris); } .r-appareils li > span { display:grid; flex:1; } .r-appareils small { color:var(--gris); font-size:12.5px; }

/* ---------- 2. La charge ---------- */
.r-libres { display:flex; flex-wrap:wrap; align-items:center; gap:10px 16px; margin-top:28px; padding:14px 16px; border:1.5px dashed #6B4A3E; border-radius:14px; background:rgb(194 65 43 / .06); }
.r-libres.is-survol { border-color:var(--vif); }
.r-libres h2 { display:flex; align-items:center; gap:8px; margin:0; color:var(--clair); font:800 22px var(--titre); }
.r-libres h2 b { padding:0 8px; border-radius:99px; background:var(--rouge); color:#fff; font:700 13px/22px var(--corps); }
.r-libres ul, .r-ligne__clients { display:flex; flex-wrap:wrap; gap:8px; margin:0; padding:0; list-style:none; }
.r-jeton { display:grid; min-width:calc(78px + var(--poids) * 26px); padding:7px 12px; border-radius:10px; background:#fff; color:var(--encre); box-shadow:var(--ombre); cursor:grab; transition:transform .15s; }
.r-jeton:hover { transform:translateY(-2px); } .r-jeton:active { cursor:grabbing; }
.r-jeton b { font:800 18px/1 var(--titre); letter-spacing:.05em; }
.r-jeton small { max-width:160px; overflow:hidden; color:var(--gris); font-size:12px; text-overflow:ellipsis; white-space:nowrap; }
.r-lignes { display:grid; gap:10px; margin:22px 0 0; padding:0; list-style:none; }
.r-ligne { display:grid; grid-template-columns:260px minmax(0,1fr) 170px; align-items:center; gap:10px 18px; padding:12px 16px; border:1px solid var(--trait); border-radius:16px; background:rgb(255 255 255 / .025); transition:border-color .15s, background .15s; }
.r-ligne.is-survol { border-color:var(--vif); background:rgb(124 147 247 / .08); }
.r-ligne.is-eteint { opacity:.6; }
.r-ligne__qui { display:flex; align-items:center; gap:12px; padding:0; border:0; background:none; color:var(--clair); text-align:left; }
.r-ligne__visage { position:relative; display:grid; width:46px; height:46px; flex:none; place-items:center; border-radius:13px; background:var(--teinte); color:#fff; font:800 21px var(--titre); }
.r-ligne__visage .r-present { border-color:var(--tapis); }
.r-ligne__nom { display:grid; min-width:0; flex:1; } .r-ligne__nom b { font:800 22px/1.05 var(--titre); } .r-ligne__nom small { color:var(--doux); font-size:13px; }
.r-ligne__fleche { color:var(--doux); transition:transform .2s; } .r-ligne__qui[aria-expanded="true"] .r-ligne__fleche { transform:rotate(180deg); }
.r-ligne__vide { padding:8px 12px; border:1.5px dashed var(--trait); border-radius:10px; color:var(--doux); font-size:13px; }
.r-jauge { display:grid; grid-template-columns:1fr 28px; align-items:center; gap:8px; }
.r-jauge i { display:block; height:10px; min-width:4px; border-radius:99px; background:var(--vif); }
.r-jauge b { color:var(--clair); font:800 20px var(--titre); text-align:right; }
.r-ligne__detail { display:grid; grid-column:1 / -1; grid-template-columns:minmax(0,1.2fr) minmax(0,1fr); gap:14px 26px; padding:16px 18px; border-radius:12px; background:#fff; color:var(--encre); animation:q-deroule .24s var(--courbe) both; }
.r-ligne__detail h3 { margin:0 0 8px; color:var(--gris); font:700 17px var(--titre); }
.r-ligne__fin { display:flex; grid-column:1 / -1; align-items:center; justify-content:space-between; gap:10px; padding-top:10px; border-top:1px solid var(--filet); color:#3A4551; }
.r-ligne__fin span { display:flex; align-items:center; gap:8px; } .r-ligne__fin svg { width:15px; height:15px; color:var(--gris); }

/* ---------- 3. L'organigramme ---------- */
.r-orga { display:grid; grid-template-columns:minmax(0,1fr) 360px; gap:24px; margin-top:28px; align-items:start; }
.r-arbre { overflow-x:auto; padding-bottom:10px; }
.r-arbre ul { margin:0; padding:0; list-style:none; }
.r-arbre__racine { display:flex; justify-content:flex-start; padding-left:8px; }
.r-arbre__branches { display:grid; gap:14px; margin-top:16px !important; padding-left:34px !important; border-left:2px solid var(--trait); margin-left:34px !important; }
.r-arbre__branches > li { position:relative; }
.r-arbre__branches > li::before { content:""; position:absolute; top:28px; left:-34px; width:30px; height:2px; background:var(--trait); }
.r-arbre__feuilles { display:flex; flex-wrap:wrap; gap:10px; margin:10px 0 0 40px !important; padding-left:16px !important; border-left:2px dotted var(--trait); }
.r-feuille { display:inline-flex; align-items:baseline; gap:8px; padding:6px 12px; border-radius:10px; background:var(--tapis-3); color:var(--texte); font-size:13.5px; }
.r-feuille b { color:var(--kraft); font:800 17px var(--titre); letter-spacing:.05em; }
.r-arbre__comptes { display:grid; gap:6px; margin:6px 0 0 10px !important; }
.r-noeud { position:relative; display:inline-flex; align-items:center; gap:12px; min-width:250px; padding:9px 14px 9px 9px; border:1px solid transparent; border-radius:14px; background:#fff; color:var(--encre); text-align:left; box-shadow:var(--ombre); transition:transform .15s, box-shadow .15s; }
.r-noeud::before { content:""; position:absolute; inset:10px auto 10px 0; width:4px; border-radius:0 4px 4px 0; background:var(--teinte); }
.r-noeud:hover { transform:translateY(-2px); }
.r-noeud.is-choisi { box-shadow:0 0 0 3px var(--vif), var(--ombre); }
.r-noeud.is-racine { min-width:300px; padding:12px 18px 12px 12px; }
.r-noeud.is-client { min-width:0; padding:5px 10px 5px 5px; border-radius:10px; background:#F1F3F5; box-shadow:none; }
.r-noeud.is-client .r-noeud__visage { width:28px; height:28px; border-radius:8px; font-size:13px; }
.r-noeud.is-client b { font-size:13px; } .r-noeud.is-client small { font-size:11.5px; }
.r-noeud.is-eteint { opacity:.55; }
.r-noeud.is-ajout { min-width:0; gap:8px; border:2px dashed var(--trait); background:none; color:var(--texte); box-shadow:none; font-weight:600; }
.r-noeud.is-ajout::before { display:none; } .r-noeud.is-ajout svg { color:var(--vif); }
.r-noeud__visage { position:relative; display:grid; width:40px; height:40px; flex:none; place-items:center; border-radius:11px; background:var(--teinte); color:#fff; font:800 18px var(--titre); }
.r-noeud__nom { display:grid; min-width:0; } .r-noeud__nom small { color:var(--gris); font-size:12.5px; }
.r-noeud__alerte { margin-left:auto; padding:1px 8px; border-radius:6px; background:var(--ambre-pale); color:var(--ambre); font-size:12px; font-weight:600; }
.r-fiche { position:sticky; top:20px; display:grid; gap:16px; padding:20px; animation:q-souleve .28s var(--courbe) both; }
.r-fiche > header { display:flex; align-items:center; gap:12px; }
.r-fiche > header > div { display:grid; min-width:0; flex:1; }
.r-fiche h2 { margin:0; font:800 28px/1 var(--titre); } .r-fiche > header small { color:var(--gris); }
.r-fiche h3 { margin:0 0 8px; color:var(--gris); font:700 17px var(--titre); }
.r-fiche__ligne { display:flex; align-items:center; gap:8px; margin:0; color:#3A4551; } .r-fiche__ligne svg { width:15px; height:15px; color:var(--gris); }

@media (max-width:1180px) { .r-orga { grid-template-columns:minmax(0,1fr); } .r-fiche { position:static; } .r-ligne { grid-template-columns:220px minmax(0,1fr) 120px; } }
@media (max-width:767px) {
  .r-badges { grid-template-columns:repeat(2, minmax(0,1fr)); gap:12px; }
  .r-badge__visage { width:56px; height:56px; font-size:24px; } .r-badge__nom { font-size:19px; }
  .r-grand__corps { grid-template-columns:minmax(0,1fr); padding-left:0; } .r-grand__visage { display:none; }
  .r-infos, .r-coches { grid-template-columns:minmax(0,1fr); }
  .r-ligne { grid-template-columns:minmax(0,1fr); } .r-ligne__detail { grid-template-columns:minmax(0,1fr); }
  .r-trousseaux { grid-template-columns:minmax(0,1fr); }
  .r-arbre__branches { margin-left:12px !important; padding-left:16px !important; } .r-arbre__branches > li::before { left:-16px; width:12px; }
  .r-noeud, .r-noeud.is-racine { min-width:0; width:100%; }
  .r-arbre__feuilles { margin-left:12px !important; }
}
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [
  { id: "1", lib: "1 · Les badges" },
  { id: "2", lib: "2 · La charge" },
  { id: "3", lib: "3 · L'organigramme" },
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
      {d === "1" ? <Badges key={`1${role}`} role={role} /> : d === "2" ? <Charge key={`2${role}`} role={role} /> : <Organigramme key={`3${role}`} role={role} />}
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
