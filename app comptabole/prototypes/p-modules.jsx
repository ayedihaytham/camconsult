// Maquette (non livrée) : Sociétés, Équipe et Messagerie refaites de zéro sur la table de l'accueil (tapis encre, cartes blanches
// arrondies, Big Shoulders Display + Familjen Grotesk, étiquette kraft, compteurs pervenche), dans la lignée de la connexion, du tableau
// de bord et de Mes tâches validés (prototypes/o-refonte.jsx). Un sélecteur en bas montre chaque écran pour les rôles réels.
// Principes repris des écrans validés : une seule carte porte toute l'information (pas de panneau latéral qui la répète), les formulaires
// se déplient sur place, les listes déroulantes ont le style des cartes, l'état n'est jamais porté par la couleur seule.
// Règles reprises du métier : société active / inactive ; comptes de société (responsable ou délégué) ; collaborateurs avec sociétés
// assignées et droits (consulter les dossiers, déposer des fichiers, modifier les sociétés, supprimer, messagerie) ; accès activé par
// un lien à usage unique, jamais de mot de passe affiché ; messagerie directe liée à une société, groupes internes, pièces jointes
// classables dans la Structuration, réponses rapides, tâche créée depuis un message, relance du client. Données de démonstration.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft, Building2, Check, ChevronDown, ChevronRight, CircleHelp, Copy, FileText, FolderInput, FolderOpen, Inbox, KeyRound,
  Laptop, ListChecks, Mail, MapPin, MessageSquare, MoreHorizontal, Paperclip, Pencil, Phone, Plus, Search, Send, ShieldCheck,
  Smartphone, Trash2, UserPlus, Users, X,
} from "lucide-react";

/* ---------------------------------------------------------------- Données */
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;

const ROLES = {
  admin: { id: "admin", nom: "Mohamed Ayedi", ini: "MA", lib: "Administrateur" },
  resp: { id: "resp", nom: "Sami Trabelsi", ini: "ST", lib: "Responsable" },
  collab: { id: "collab", nom: "Ines Ben Ali", ini: "IB", lib: "Collaboratrice" },
  client: { id: "client", nom: "Karim Haddad", ini: "KH", lib: "Client (Atlas Conseil)" },
};

const EQUIPE = [
  { id: "st", prenom: "Sami", nom: "Trabelsi", role: "responsable", type: "Comptable", email: "sami.trabelsi@cabinet.tn", identifiant: "s.trabelsi", acces: "actif", vu: "Aujourd'hui, 9 h 12", enLigne: true, societes: ["atl", "cdg", "mdt", "olv", "shx", "dje", "krc", "sfl", "aew", "bzm", "mns", "nbp"], taches: 4, entree: "3 mars 2019" },
  { id: "ib", prenom: "Ines", nom: "Ben Ali", role: "collaborateur", type: "Comptable", email: "ines.benali@cabinet.tn", identifiant: "i.benali", acces: "actif", vu: "Aujourd'hui, 8 h 47", enLigne: true, societes: ["atl", "cdg", "mdt", "olv", "aew"], taches: 7, entree: "12 sept. 2021" },
  { id: "yk", prenom: "Youssef", nom: "Karray", role: "collaborateur", type: "Comptable", email: "youssef.karray@cabinet.tn", identifiant: "y.karray", acces: "actif", vu: "Hier, 18 h 05", enLigne: false, societes: ["shx", "nbp", "sfl", "mns"], taches: 3, entree: "2 févr. 2022" },
  { id: "lm", prenom: "Leila", nom: "Mansour", role: "collaborateur", type: "Gestionnaire de paie", email: "leila.mansour@cabinet.tn", identifiant: "l.mansour", acces: "actif", vu: "Aujourd'hui, 10 h 30", enLigne: true, societes: ["dje", "krc", "bzm"], taches: 2, entree: "15 janv. 2023" },
  { id: "rk", prenom: "Rim", nom: "Kallel", role: "collaborateur", type: "Assistant", email: "rim.kallel@cabinet.tn", identifiant: "r.kallel", acces: "lien", vu: null, enLigne: false, societes: ["olv"], taches: 0, entree: "1 déc. 2026" },
  { id: "wc", prenom: "Walid", nom: "Chaabane", role: "collaborateur", type: "Stagiaire", email: "walid.chaabane@cabinet.tn", identifiant: "w.chaabane", acces: "inactif", vu: "4 oct.", enLigne: false, societes: [], taches: 0, entree: "1 juil. 2026" },
];
const CLIENTS_COMPTES = [
  { id: "kh", prenom: "Karim", nom: "Haddad", soc: "atl", delegue: false, email: "k.haddad@atlas-conseil.tn", acces: "actif", vu: "Aujourd'hui, 7 h 58", enLigne: true },
  { id: "nb", prenom: "Nadia", nom: "Bouzid", soc: "atl", delegue: true, email: "n.bouzid@atlas-conseil.tn", acces: "lien", vu: null, enLigne: false },
  { id: "hm", prenom: "Hatem", nom: "Mejri", soc: "cdg", delegue: false, email: "hatem@carthage-digital.tn", acces: "actif", vu: "Hier, 16 h 20", enLigne: false },
  { id: "ss", prenom: "Salma", nom: "Saidi", soc: "mdt", delegue: false, email: "s.saidi@medinatextile.tn", acces: "actif", vu: "2 déc.", enLigne: false },
  { id: "ag", prenom: "Anis", nom: "Gharbi", soc: "olv", delegue: false, email: "anis@oliveco.tn", acces: "actif", vu: "Aujourd'hui, 11 h 02", enLigne: true },
  { id: "fz", prenom: "Fatma", nom: "Zribi", soc: "shx", delegue: false, email: "f.zribi@sahara-export.tn", acces: "inactif", vu: "12 août", enLigne: false },
];
const SOCIETES0 = [
  { id: "atl", nom: "Atlas Conseil SARL", code: "ATL", rne: "1458963/K", tva: "1458963/K/A/M/000", ville: "Tunis", rue: "12 rue du Lac Biwa, Les Berges du Lac", cp: "1053", tel: "71 960 412", email: "contact@atlas-conseil.tn", statut: "active", creee: "2019", collecte: { periode: "Novembre 2026", etat: "client", echeance: "15 déc.", relances: 2 } },
  { id: "cdg", nom: "Carthage Digital", code: "CDG", rne: "1623507/B", tva: "1623507/B/A/M/000", ville: "Tunis", rue: "Immeuble Yasmine, avenue Habib Bourguiba", cp: "1001", tel: "71 334 870", email: "admin@carthage-digital.tn", statut: "active", creee: "2021", collecte: { periode: "Novembre 2026", etat: "client", echeance: "15 déc.", relances: 1 } },
  { id: "mdt", nom: "Medina Textile", code: "MDT", rne: "0987452/M", tva: "0987452/M/A/M/000", ville: "Sousse", rue: "Zone industrielle Sidi Abdelhamid", cp: "4061", tel: "73 225 190", email: "compta@medinatextile.tn", statut: "active", creee: "2018", collecte: { periode: "Octobre 2026", etat: "valider", echeance: "15 nov.", relances: 0 } },
  { id: "olv", nom: "Olive & Co", code: "OLV", rne: "1734220/C", tva: "1734220/C/A/M/000", ville: "Sfax", rue: "Route de Gabès, km 4", cp: "3083", tel: "74 410 655", email: "hello@oliveco.tn", statut: "active", creee: "2022", collecte: { periode: "Novembre 2026", etat: "valider", echeance: "15 déc.", relances: 0 } },
  { id: "shx", nom: "Sahara Export", code: "SHX", rne: "1102874/P", tva: "1102874/P/A/M/000", ville: "Tozeur", rue: "Avenue Abou El Kacem Chebbi", cp: "2200", tel: "76 452 118", email: "export@sahara-export.tn", statut: "active", creee: "2020", collecte: { periode: "Octobre 2026", etat: "retard", echeance: "15 oct.", relances: 4 } },
  { id: "dje", nom: "Djerba Évasion", code: "DJE", rne: "1290031/T", tva: "1290031/T/A/M/000", ville: "Djerba", rue: "Zone touristique, Midoun", cp: "4116", tel: "75 731 002", email: "resa@djerba-evasion.tn", statut: "active", creee: "2020", collecte: null },
  { id: "krc", nom: "Kairouan Céramique", code: "KRC", rne: "1388410/F", tva: "1388410/F/A/M/000", ville: "Kairouan", rue: "Rue des Potiers", cp: "3100", tel: "77 230 664", email: "atelier@krc.tn", statut: "active", creee: "2023", collecte: null },
  { id: "sfl", nom: "Sfax Logistique", code: "SFL", rne: "1519984/N", tva: "1519984/N/A/M/000", ville: "Sfax", rue: "Port de Sfax, quai 3", cp: "3000", tel: "74 298 300", email: "ops@sfax-log.tn", statut: "active", creee: "2021", collecte: null },
  { id: "aew", nom: "Association El Wafa", code: "AEW", rne: "—", tva: "—", ville: "Bizerte", rue: "Rue de Rome", cp: "7000", tel: "72 431 778", email: "elwafa@asso.tn", statut: "active", creee: "2017", collecte: null },
  { id: "bzm", nom: "Bizerte Marine", code: "BZM", rne: "1640022/D", tva: "1640022/D/A/M/000", ville: "Bizerte", rue: "Port de plaisance", cp: "7000", tel: "72 590 115", email: "", statut: "inactive", creee: "2016", collecte: null },
  { id: "mns", nom: "Monastir Santé", code: "MNS", rne: "1499317/H", tva: "1499317/H/A/M/000", ville: "Monastir", rue: "Avenue de l'Environnement", cp: "5000", tel: "73 466 920", email: "direction@monastir-sante.tn", statut: "active", creee: "2024", collecte: null },
  { id: "nbp", nom: "Nabeul Poterie", code: "NBP", rne: "1277654/R", tva: "1277654/R/A/M/000", ville: "Nabeul", rue: "Avenue Farhat Hached", cp: "8000", tel: "", email: "", statut: "inactive", creee: "2015", collecte: null },
];
const societe = (id) => SOCIETES0.find((s) => s.id === id);
const personne = (id) => EQUIPE.find((p) => p.id === id) ?? CLIENTS_COMPTES.find((p) => p.id === id);
const ini = (p) => `${p.prenom[0]}${p.nom[0]}`.toUpperCase();
const suiviPar = (socId) => EQUIPE.filter((p) => p.role === "collaborateur" && p.societes.includes(socId));
const comptesDe = (socId) => CLIENTS_COMPTES.filter((c) => c.soc === socId);
const ROLE_LIB = { responsable: "Responsable des collaborateurs", collaborateur: "Collaborateur" };
const ACCES = {
  actif: { lib: "Accès actif", ton: "vert" },
  lien: { lib: "Lien envoyé, accès pas encore choisi", ton: "ambre" },
  inactif: { lib: "Désactivé", ton: "gris" },
};
const DROITS = [
  { id: "consulter", lib: "Consulter les dossiers", aide: "Voir les fichiers des sociétés suivies." },
  { id: "deposer", lib: "Déposer des fichiers", aide: "Ajouter des documents dans la Structuration." },
  { id: "modifier", lib: "Modifier les sociétés", aide: "Changer la fiche et les coordonnées." },
  { id: "supprimer", lib: "Supprimer", aide: "Supprimer des éléments, avec confirmation." },
  { id: "messagerie", lib: "Messagerie", aide: "Écrire aux clients et à l'équipe." },
];
const CIRCUIT = { client: "Chez le client", valider: "Transmise, à valider", retard: "En retard chez le client" };

/* ---------------------------------------------------------------- Pièces communes */
function Coin({ role }) {
  const r = ROLES[role];
  return (
    <div className="p-coin">
      <a className="p-retour" href="./b-eventail.html"><ArrowLeft aria-hidden="true" />Accueil</a>
      <span className="p-coin__outils">
        <button type="button" className="p-pastille is-claire">{role === "client" ? <><Building2 aria-hidden="true" />Atlas Conseil SARL</> : <><span className="p-point" aria-hidden="true" />Toutes les sociétés</>}</button>
        <button type="button" className="p-pastille"><CircleHelp aria-hidden="true" />Aide</button>
        <button type="button" className="p-pastille"><Inbox aria-hidden="true" />Courrier <b>3</b></button>
        <span className="p-avatar" title={r.nom}>{r.ini}</span>
      </span>
    </div>
  );
}

function Tete({ titre, phrase, children }) {
  return (
    <header className="p-tete">
      <div className="p-tete__texte">
        <h1>{titre}</h1>
        <p>{phrase}</p>
      </div>
      {children && <div className="p-tete__actions">{children}</div>}
    </header>
  );
}

function Recherche({ valeur, onChange, aide, large }) {
  return (
    <label className={`p-recherche ${large ? "is-large" : ""}`}>
      <Search aria-hidden="true" />
      <span className="sr-only">{aide}</span>
      <input type="search" value={valeur} onChange={(e) => onChange(e.target.value)} placeholder={aide} autoComplete="off" />
    </label>
  );
}

function Filtres({ options, valeur, onChange, aide }) {
  return (
    <div className="p-filtres" role="group" aria-label={aide}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={valeur === o.id} onClick={() => onChange(o.id)}>
          {o.lib} <b>{o.n}</b>
        </button>
      ))}
    </div>
  );
}

/** Liste déroulante au style des cartes (ChoixTable dans l'application). */
function Choix({ valeur, options, onChange, aide, sombre }) {
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!ouvert) return;
    const f = (e) => !ref.current?.contains(e.target) && setOuvert(false);
    document.addEventListener("pointerdown", f);
    return () => document.removeEventListener("pointerdown", f);
  }, [ouvert]);
  const choisi = options.find((o) => o.id === valeur);
  return (
    <span className="p-choix" ref={ref}>
      <button type="button" className={`p-choix__bouton ${sombre ? "is-sombre" : ""}`} aria-haspopup="listbox" aria-expanded={ouvert} aria-label={aide} onClick={() => setOuvert((v) => !v)}>
        <span>{choisi?.lib}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      {ouvert && (
        <ul className="p-choix__liste" role="listbox" aria-label={aide}>
          {options.map((o) => (
            <li key={o.id} role="option" aria-selected={o.id === valeur} onClick={() => (onChange(o.id), setOuvert(false))}>
              {o.lib}
              {o.id === valeur && <Check aria-hidden="true" />}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

function Menu({ libelle, items }) {
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!ouvert) return;
    const f = (e) => !ref.current?.contains(e.target) && setOuvert(false);
    document.addEventListener("pointerdown", f);
    return () => document.removeEventListener("pointerdown", f);
  }, [ouvert]);
  return (
    <span className="p-menu" ref={ref} onClick={(e) => e.stopPropagation()}>
      <button type="button" className="p-menu__bouton" aria-label={libelle} aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}><MoreHorizontal aria-hidden="true" /></button>
      {ouvert && (
        <ul className="p-menu__liste" role="menu">
          {items.map((it) => (
            <li key={it.lib} role="menuitem" className={it.rouge ? "is-rouge" : ""} onClick={() => (it.onClick?.(), setOuvert(false))}>
              <it.icone aria-hidden="true" />{it.lib}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}

function Acces({ etat }) {
  const a = ACCES[etat];
  return <span className={`p-etat is-${a.ton}`}>{etat === "lien" ? "Lien envoyé" : a.lib}</span>;
}

function Initiales({ p, grand }) {
  return (
    <span className={`p-ini ${grand ? "is-grand" : ""}`}>
      {ini(p)}
      {p.enLigne && <i className="p-present" aria-label="En ligne" />}
    </span>
  );
}

function Annonce({ texte, onFin }) {
  useEffect(() => {
    if (!texte) return;
    const t = setTimeout(onFin, 2600);
    return () => clearTimeout(t);
  }, [texte, onFin]);
  return texte ? <div className="p-annonce" role="status"><Check aria-hidden="true" />{texte}</div> : null;
}

/* ================================================================ Sociétés */
function Societes({ role }) {
  const [liste, setListe] = useState(SOCIETES0);
  const [ouverte, setOuverte] = useState(null);
  const [filtre, setFiltre] = useState("active");
  const [q, setQ] = useState("");
  const [annonce, setAnnonce] = useState("");
  const gere = role === "admin" || role === "resp";
  const miennes = role === "collab" ? EQUIPE.find((p) => p.id === "ib").societes : null;
  const visibles = liste.filter((s) => !miennes || miennes.includes(s.id));
  const n = { tout: visibles.length, active: visibles.filter((s) => s.statut === "active").length, inactive: visibles.filter((s) => s.statut === "inactive").length };
  const lignes = visibles
    .filter((s) => filtre === "tout" || s.statut === filtre)
    .filter((s) => !q || norm(`${s.nom} ${s.code} ${s.rne} ${s.ville}`).includes(norm(q)));

  if (ouverte) {
    const s = ouverte === "nouvelle" ? null : liste.find((x) => x.id === ouverte);
    return (
      <div className="p-page">
        <Coin role={role} />
        <FicheSociete
          s={s}
          gere={gere}
          onRetour={() => setOuverte(null)}
          onEnregistrer={(v) => {
            if (s) setListe((l) => l.map((x) => (x.id === s.id ? { ...x, ...v } : x)));
            else {
              const id = v.code.toLowerCase() || `n${Date.now()}`;
              setListe((l) => [{ ...v, id, statut: "active", creee: "2026", collecte: null }, ...l]);
              setOuverte(id);
            }
            setAnnonce(s ? "Fiche enregistrée" : "Société créée");
          }}
        />
        <Annonce texte={annonce} onFin={() => setAnnonce("")} />
      </div>
    );
  }

  return (
    <div className="p-page">
      <Coin role={role} />
      <Tete
        titre={role === "collab" ? "Mes sociétés" : "Sociétés"}
        phrase={`${pluriel(n.active, "société cliente active", "sociétés clientes actives")}${n.inactive ? `, ${pluriel(n.inactive, "inactive")}` : ""}. La fiche, les coordonnées et les accès de chaque client.`}
      >
        {gere && <button type="button" className="p-b is-clair" onClick={() => setOuverte("nouvelle")}><Plus aria-hidden="true" />Nouvelle société</button>}
      </Tete>

      <div className="p-barre">
        <Filtres aide="Statut des sociétés" valeur={filtre} onChange={setFiltre} options={[{ id: "active", lib: "Actives", n: n.active }, { id: "inactive", lib: "Inactives", n: n.inactive }, { id: "tout", lib: "Toutes", n: n.tout }]} />
        <Recherche valeur={q} onChange={setQ} aide="Chercher une société, un code, un RNE" />
        <span className="p-export">
          <button type="button" className="p-lien-sombre">Exporter (Excel)</button>
          <button type="button" className="p-lien-sombre">CSV</button>
        </span>
      </div>

      <div className="p-carte p-table-carte">
        <table className="p-table">
          <thead>
            <tr>
              <th scope="col">Société</th>
              <th scope="col">Ville</th>
              <th scope="col">Matricule fiscal</th>
              <th scope="col">Contact</th>
              <th scope="col">Comptes client</th>
              <th scope="col">Suivie par</th>
              <th scope="col">Statut</th>
              <th scope="col"><span className="sr-only">Ouvrir</span></th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((s) => {
              const comptes = comptesDe(s.id);
              const suivi = suiviPar(s.id);
              return (
                <tr key={s.id} onClick={() => setOuverte(s.id)} className={s.statut === "inactive" ? "is-eteinte" : ""}>
                  <th scope="row">
                    <a href={`#${s.id}`} onClick={(e) => (e.preventDefault(), setOuverte(s.id))}>{s.nom}</a>
                    <span className="p-code">{s.code}</span>
                  </th>
                  <td>{s.ville}</td>
                  <td className="p-mono">{s.tva === "—" ? <span className="p-doux">Non assujettie</span> : s.tva}</td>
                  <td>{s.tel || s.email ? <>{s.tel && <span className="p-contact">{s.tel}</span>}{s.email && <small>{s.email}</small>}</> : <span className="p-doux">À compléter</span>}</td>
                  <td>{comptes.length ? pluriel(comptes.length, "compte") : <span className="p-doux">Aucun</span>}</td>
                  <td>
                    <span className="p-pile-ini">{suivi.slice(0, 3).map((p) => <span key={p.id} className="p-ini is-petit" title={`${p.prenom} ${p.nom}`}>{ini(p)}</span>)}</span>
                    {!suivi.length && <span className="p-doux">Personne</span>}
                  </td>
                  <td><span className={`p-etat ${s.statut === "active" ? "is-vert" : "is-gris"}`}>{s.statut === "active" ? "Active" : "Inactive"}</span></td>
                  <td className="p-fin"><ChevronRight aria-hidden="true" /></td>
                </tr>
              );
            })}
            {!lignes.length && <tr className="is-vide"><td colSpan={8}>Aucune société ne correspond. <button type="button" className="p-lien" onClick={() => (setQ(""), setFiltre("tout"))}>Tout afficher</button></td></tr>}
          </tbody>
        </table>
        <ul className="p-fiches">
          {lignes.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => setOuverte(s.id)}>
                <b>{s.nom}</b>
                <span className={`p-etat ${s.statut === "active" ? "is-vert" : "is-gris"}`}>{s.statut === "active" ? "Active" : "Inactive"}</span>
                <small>{s.code}, {s.ville}{comptesDe(s.id).length ? `, ${pluriel(comptesDe(s.id).length, "compte client", "comptes client")}` : ""}</small>
              </button>
            </li>
          ))}
        </ul>
        <footer className="p-pied-table">{pluriel(lignes.length, "société")} affichée{lignes.length > 1 ? "s" : ""}</footer>
      </div>
    </div>
  );
}

/** La fiche d'une société : chaque carte se modifie sur place (pas de formulaire séparé). Une nouvelle société s'ouvre ici, en saisie. */
function FicheSociete({ s, gere, onRetour, onEnregistrer }) {
  const nouvelle = !s;
  const [edition, setEdition] = useState(nouvelle ? "identite" : null);
  const [v, setV] = useState(() => s ?? { nom: "", code: "", rne: "", tva: "", ville: "", rue: "", cp: "", tel: "", email: "" });
  useEffect(() => { if (s) setV(s); }, [s]);
  const champ = (cle, lib, props = {}) => (
    <label className="p-champ">
      <span>{lib}</span>
      <input value={v[cle] ?? ""} onChange={(e) => setV({ ...v, [cle]: e.target.value })} {...props} />
    </label>
  );
  const enregistrer = (e) => {
    e.preventDefault();
    onEnregistrer(v);
    setEdition(null);
  };
  const pret = v.nom.trim().length > 1 && v.code.trim().length > 1;
  const comptes = s ? comptesDe(s.id) : [];
  const suivi = s ? suiviPar(s.id) : [];

  return (
    <>
      <button type="button" className="p-retour is-section" onClick={onRetour}><ArrowLeft aria-hidden="true" />Toutes les sociétés</button>
      <header className="p-tete is-fiche">
        <span className="p-monogramme" aria-hidden="true">{(v.code || "··").slice(0, 3)}</span>
        <div className="p-tete__texte">
          <h1>{nouvelle ? "Nouvelle société" : s.nom}</h1>
          <p>{nouvelle ? "La raison sociale et le code suffisent pour créer la fiche ; le reste peut attendre." : <>Cliente depuis {s.creee}. <span className={`p-etat ${s.statut === "active" ? "is-vert" : "is-gris"}`}>{s.statut === "active" ? "Active" : "Inactive"}</span></>}</p>
        </div>
        {!nouvelle && (
          <div className="p-tete__actions">
            <a className="p-b is-clair" href="#dossier"><FolderOpen aria-hidden="true" />Ouvrir le dossier client</a>
            {gere && (
              <Menu
                libelle={`Autres actions : ${s.nom}`}
                items={[
                  { lib: "Dupliquer", icone: Copy },
                  { lib: s.statut === "active" ? "Désactiver" : "Réactiver", icone: ShieldCheck },
                  { lib: "Supprimer", icone: Trash2, rouge: true },
                ]}
              />
            )}
          </div>
        )}
      </header>

      <div className="p-grille-fiche">
        <form className="p-carte p-bloc" onSubmit={enregistrer} aria-labelledby="f-identite">
          <header>
            <Building2 aria-hidden="true" />
            <h2 id="f-identite">Identité</h2>
            {gere && edition !== "identite" && <button type="button" className="p-modifier" onClick={() => setEdition("identite")}><Pencil aria-hidden="true" />Modifier</button>}
          </header>
          {edition === "identite" ? (
            <div className="p-champs">
              {champ("nom", "Raison sociale", { autoFocus: true, placeholder: "Ex. Atlas Conseil SARL" })}
              {champ("code", "Code", { maxLength: 6, placeholder: "ATL" })}
              {champ("rne", "Identifiant RNE")}
              {champ("tva", "Matricule fiscal")}
            </div>
          ) : (
            <dl className="p-infos">
              <div><dt>Raison sociale</dt><dd>{v.nom}</dd></div>
              <div><dt>Code</dt><dd><span className="p-code">{v.code}</span></dd></div>
              <div><dt>Identifiant RNE</dt><dd className="p-mono">{v.rne || "—"}</dd></div>
              <div><dt>Matricule fiscal</dt><dd className="p-mono">{v.tva === "—" ? "Non assujettie" : v.tva || "—"}</dd></div>
            </dl>
          )}
          {edition === "identite" && (
            <footer>
              {!nouvelle && <button type="button" className="p-b" onClick={() => (setV(s), setEdition(null))}>Annuler</button>}
              {nouvelle && <button type="button" className="p-b" onClick={onRetour}>Annuler</button>}
              <button type="submit" className="p-b is-plein" disabled={!pret}>{nouvelle ? "Créer la société" : "Enregistrer"}</button>
            </footer>
          )}
        </form>

        <form className="p-carte p-bloc" onSubmit={enregistrer} aria-labelledby="f-coord">
          <header>
            <MapPin aria-hidden="true" />
            <h2 id="f-coord">Coordonnées</h2>
            {gere && !nouvelle && edition !== "coord" && <button type="button" className="p-modifier" onClick={() => setEdition("coord")}><Pencil aria-hidden="true" />Modifier</button>}
          </header>
          {edition === "coord" || nouvelle ? (
            <div className="p-champs">
              {champ("tel", "Téléphone", { inputMode: "tel" })}
              {champ("email", "E-mail", { type: "email" })}
              <div className="is-large">{champ("rue", "Adresse")}</div>
              {champ("cp", "Code postal", { inputMode: "numeric" })}
              {champ("ville", "Ville")}
            </div>
          ) : (
            <dl className="p-infos">
              <div><dt>Téléphone</dt><dd>{v.tel ? <a className="p-lien" href={`tel:${v.tel}`}><Phone aria-hidden="true" />{v.tel}</a> : <span className="p-doux">À compléter</span>}</dd></div>
              <div><dt>E-mail</dt><dd>{v.email ? <a className="p-lien" href={`mailto:${v.email}`}><Mail aria-hidden="true" />{v.email}</a> : <span className="p-doux">À compléter</span>}</dd></div>
              <div className="is-large"><dt>Adresse</dt><dd>{v.rue}<br />{v.cp} {v.ville}</dd></div>
            </dl>
          )}
          {edition === "coord" && !nouvelle && (
            <footer>
              <button type="button" className="p-b" onClick={() => (setV(s), setEdition(null))}>Annuler</button>
              <button type="submit" className="p-b is-plein">Enregistrer</button>
            </footer>
          )}
        </form>

        {!nouvelle && (
          <section className="p-carte p-bloc" aria-labelledby="f-comptes">
            <header>
              <KeyRound aria-hidden="true" />
              <h2 id="f-comptes">Comptes du client</h2>
              <span className="p-compteur">{comptes.length}</span>
            </header>
            <p className="p-aide">Les personnes de la société qui se connectent pour déposer leurs pièces. Le responsable reçoit les collectes ; un délégué reçoit les tâches qu'il lui confie.</p>
            {comptes.length ? (
              <ul className="p-personnes">
                {comptes.map((c) => (
                  <li key={c.id}>
                    <Initiales p={c} />
                    <span className="p-personnes__nom"><b>{c.prenom} {c.nom}</b><small>{c.delegue ? "Délégué" : "Responsable"}, {c.vu ? `vu ${c.vu.toLowerCase()}` : "jamais connecté"}</small></span>
                    <Acces etat={c.acces} />
                    {gere && <Menu libelle={`Actions : ${c.prenom} ${c.nom}`} items={[{ lib: "Renvoyer un lien d'accès", icone: Send }, { lib: "Modifier", icone: Pencil }, { lib: "Désactiver", icone: ShieldCheck, rouge: true }]} />}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-vide-bloc">Aucun compte : le client ne peut pas encore déposer ses pièces.</p>
            )}
            {gere && <footer><button type="button" className="p-b"><UserPlus aria-hidden="true" />Ajouter un compte</button></footer>}
          </section>
        )}

        {!nouvelle && (
          <section className="p-carte p-bloc" aria-labelledby="f-suivi">
            <header>
              <Users aria-hidden="true" />
              <h2 id="f-suivi">Au cabinet</h2>
            </header>
            <dl className="p-infos is-une">
              <div>
                <dt>Suivie par</dt>
                <dd className="p-noms">{suivi.length ? suivi.map((p) => <span key={p.id} className="p-nom"><span className="p-ini is-petit">{ini(p)}</span>{p.prenom} {p.nom}</span>) : <span className="p-doux">Personne, à assigner depuis l'Équipe</span>}</dd>
              </div>
              <div>
                <dt>Collecte en cours</dt>
                <dd>{s.collecte ? <><b>{s.collecte.periode}</b> <span className={`p-etat ${s.collecte.etat === "retard" ? "is-rouge" : s.collecte.etat === "valider" ? "is-bleu" : "is-ambre"}`}>{CIRCUIT[s.collecte.etat]}</span><small className="p-sous">Échéance le {s.collecte.echeance}, {pluriel(s.collecte.relances, "relance")}</small></> : <span className="p-doux">Aucune collecte ouverte</span>}</dd>
              </div>
            </dl>
            <footer><a className="p-lien" href="#dossier">Voir les collectes et les tâches dans le dossier client</a></footer>
          </section>
        )}
      </div>
    </>
  );
}

/* ================================================================ Équipe */
function Equipe({ role }) {
  const [pile, setPile] = useState("cabinet");
  const [q, setQ] = useState("");
  const [ouverte, setOuverte] = useState(null);
  const [equipe, setEquipe] = useState(EQUIPE);
  const [annonce, setAnnonce] = useState("");
  const [type, setType] = useState("tous");
  if (role === "collab" || role === "client") {
    return (
      <div className="p-page">
        <Coin role={role} />
        <div className="p-carte p-interdit"><ShieldCheck aria-hidden="true" /><h1>L'équipe est réservée aux responsables</h1><p>Seuls l'administrateur et le responsable des collaborateurs gèrent les comptes et les accès.</p></div>
      </div>
    );
  }
  if (ouverte) {
    const p = equipe.find((x) => x.id === ouverte) ?? CLIENTS_COMPTES.find((x) => x.id === ouverte);
    return (
      <div className="p-page">
        <Coin role={role} />
        <FichePersonne p={p} admin={role === "admin"} onRetour={() => setOuverte(null)} onChange={(v) => (setEquipe((l) => l.map((x) => (x.id === v.id ? v : x))), setAnnonce("Enregistré"))} />
        <Annonce texte={annonce} onFin={() => setAnnonce("")} />
      </div>
    );
  }
  const cabinet = equipe.filter((p) => type === "tous" || p.type === type).filter((p) => !q || norm(`${p.prenom} ${p.nom} ${p.identifiant} ${p.type}`).includes(norm(q)));
  const clients = CLIENTS_COMPTES.filter((p) => !q || norm(`${p.prenom} ${p.nom} ${societe(p.soc).nom}`).includes(norm(q)));
  const enLigne = equipe.filter((p) => p.enLigne).length;
  const enAttente = [...equipe, ...CLIENTS_COMPTES].filter((p) => p.acces === "lien").length;
  return (
    <div className="p-page">
      <Coin role={role} />
      <Tete titre="L'équipe" phrase={`${pluriel(equipe.length, "personne")} au cabinet, ${enLigne} en ligne. ${enAttente ? `${pluriel(enAttente, "accès attend", "accès attendent")} encore d'être activé${enAttente > 1 ? "s" : ""}.` : "Tous les accès sont activés."}`}>
        <button type="button" className="p-b is-clair"><UserPlus aria-hidden="true" />{pile === "cabinet" ? "Ajouter un collaborateur" : "Ajouter un compte client"}</button>
      </Tete>
      <div className="p-barre">
        <div className="p-piles" role="tablist" aria-label="Personnes">
          {[{ id: "cabinet", lib: "Le cabinet", n: equipe.length }, { id: "clients", lib: "Comptes clients", n: CLIENTS_COMPTES.length }].map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={pile === x.id} className="p-pile" onClick={() => setPile(x.id)}>
              <span className="p-pile__dos" aria-hidden="true" /><span className="p-pile__face"><b>{x.lib}</b><i>{x.n}</i></span>
            </button>
          ))}
        </div>
        <span className="p-barre__droite">
          {pile === "cabinet" && <Choix sombre aide="Filtrer par fonction" valeur={type} onChange={setType} options={[{ id: "tous", lib: "Toutes les fonctions" }, { id: "Comptable", lib: "Comptables" }, { id: "Gestionnaire de paie", lib: "Gestionnaires de paie" }, { id: "Assistant", lib: "Assistants" }, { id: "Stagiaire", lib: "Stagiaires" }]} />}
          <Recherche valeur={q} onChange={setQ} aide="Chercher une personne" />
        </span>
      </div>
      <ul className="p-gens">
        {(pile === "cabinet" ? cabinet : clients).map((p, k) => (
          <li key={p.id} style={{ "--k": k }}>
            <article className={`p-carte p-personne ${p.acces === "inactif" ? "is-eteinte" : ""}`} aria-labelledby={`g-${p.id}`} onClick={() => setOuverte(p.id)}>
              <header>
                <Initiales p={p} grand />
                <span className="p-personne__qui">
                  <h3 id={`g-${p.id}`}><button type="button" onClick={() => setOuverte(p.id)}>{p.prenom} {p.nom}</button></h3>
                  <small>{pile === "cabinet" ? (p.role === "responsable" ? "Responsable des collaborateurs" : p.type) : `${p.delegue ? "Délégué" : "Responsable"}, ${societe(p.soc).nom}`}</small>
                </span>
                <Menu libelle={`Actions : ${p.prenom} ${p.nom}`} items={[{ lib: "Ouvrir la fiche", icone: FileText, onClick: () => setOuverte(p.id) }, { lib: "Envoyer un lien d'accès", icone: Send }, { lib: "Dupliquer", icone: Copy }, { lib: p.acces === "inactif" ? "Réactiver" : "Désactiver", icone: ShieldCheck, rouge: p.acces !== "inactif" }]} />
              </header>
              {pile === "cabinet" ? (
                <div className="p-personne__corps">
                  {p.role === "responsable" ? (
                    <p><b>Toutes les sociétés</b><small>Gère l'équipe et voit tout le cabinet</small></p>
                  ) : p.societes.length ? (
                    <p><b>Suit {pluriel(p.societes.length, "société")}</b><span className="p-codes">{p.societes.slice(0, 4).map((id) => <span key={id} className="p-code">{societe(id).code}</span>)}{p.societes.length > 4 && <span className="p-plus">+{p.societes.length - 4}</span>}</span></p>
                  ) : (
                    <p><b className="p-doux">Aucune société assignée</b><small>À assigner depuis sa fiche</small></p>
                  )}
                  <p><b>{p.taches ? pluriel(p.taches, "tâche ouverte", "tâches ouvertes") : "Aucune tâche ouverte"}</b></p>
                </div>
              ) : (
                <div className="p-personne__corps"><p><b>{p.email}</b></p></div>
              )}
              <footer>
                <Acces etat={p.acces} />
                <small>{p.enLigne ? "En ligne" : p.vu ? `Vu ${p.vu.toLowerCase()}` : "Jamais connecté"}</small>
              </footer>
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FichePersonne({ p, admin, onRetour, onChange }) {
  const cabinet = Boolean(p.role);
  const [droits, setDroits] = useState({ consulter: true, deposer: true, modifier: p.role === "responsable", supprimer: false, messagerie: true });
  const [socs, setSocs] = useState(p.societes ?? []);
  const [q, setQ] = useState("");
  const [lien, setLien] = useState(false);
  const toutes = SOCIETES0.filter((s) => s.statut === "active");
  const trouvees = toutes.filter((s) => !q || norm(`${s.nom} ${s.code}`).includes(norm(q)));
  const modifie = cabinet && JSON.stringify([...socs].sort()) !== JSON.stringify([...(p.societes ?? [])].sort());
  return (
    <>
      <button type="button" className="p-retour is-section" onClick={onRetour}><ArrowLeft aria-hidden="true" />Toute l'équipe</button>
      <header className="p-tete is-fiche">
        <Initiales p={p} grand />
        <div className="p-tete__texte">
          <h1>{p.prenom} {p.nom}</h1>
          <p>{cabinet ? (p.role === "responsable" ? ROLE_LIB.responsable : `${p.type}, au cabinet depuis le ${p.entree}`) : `${p.delegue ? "Délégué" : "Responsable"} chez ${societe(p.soc).nom}`}. <Acces etat={p.acces} /></p>
        </div>
      </header>
      <div className="p-grille-fiche">
        <section className="p-carte p-bloc" aria-labelledby="pf-fiche">
          <header><FileText aria-hidden="true" /><h2 id="pf-fiche">Fiche</h2><button type="button" className="p-modifier"><Pencil aria-hidden="true" />Modifier</button></header>
          <dl className="p-infos">
            <div><dt>E-mail</dt><dd>{p.email}</dd></div>
            <div><dt>Identifiant de connexion</dt><dd className="p-mono">{p.identifiant ?? `${p.prenom[0].toLowerCase()}.${norm(p.nom)}`}</dd></div>
            {cabinet && <div><dt>Rôle</dt><dd>{ROLE_LIB[p.role]}</dd></div>}
            {cabinet && <div><dt>Fonction</dt><dd>{p.type}</dd></div>}
          </dl>
        </section>

        <section className="p-carte p-bloc" aria-labelledby="pf-acces">
          <header><KeyRound aria-hidden="true" /><h2 id="pf-acces">Accès</h2></header>
          <p className="p-aide">{p.acces === "actif" ? `La personne a choisi son mot de passe. Dernière connexion : ${p.vu ? p.vu.toLowerCase() : "jamais"}.` : p.acces === "lien" ? "Un lien à usage unique a été envoyé ; la personne n'a pas encore choisi son mot de passe." : "Le compte est désactivé : la personne ne peut plus se connecter."}</p>
          {lien ? (
            <div className="p-lien-unique" role="status">
              <b>Lien prêt, valable 48 heures</b>
              <span className="p-mono">https://cabinet.tn/acces/••••••••</span>
              <span className="p-lien-unique__actions"><button type="button" className="p-b is-petit"><Copy aria-hidden="true" />Copier</button><small>Il a aussi été envoyé à {p.email}.</small></span>
            </div>
          ) : (
            <button type="button" className="p-b" onClick={() => setLien(true)}><Send aria-hidden="true" />{p.acces === "actif" ? "Réinitialiser par un lien" : "Envoyer un nouveau lien"}</button>
          )}
          <h3 className="p-sous-titre">Appareils connectés</h3>
          <ul className="p-appareils">
            {p.acces === "actif" ? (
              <>
                <li><Laptop aria-hidden="true" /><span><b>Windows, Chrome</b><small>Tunis, actif {p.enLigne ? "maintenant" : p.vu?.toLowerCase()}</small></span><button type="button" className="p-lien is-rouge">Fermer la session</button></li>
                <li><Smartphone aria-hidden="true" /><span><b>iPhone, Safari</b><small>Tunis, il y a 3 jours</small></span><button type="button" className="p-lien is-rouge">Fermer la session</button></li>
              </>
            ) : (
              <li className="p-doux">Aucune session ouverte.</li>
            )}
          </ul>
        </section>

        {cabinet && p.role !== "responsable" && (
          <section className="p-carte p-bloc" aria-labelledby="pf-socs">
            <header><Building2 aria-hidden="true" /><h2 id="pf-socs">Sociétés suivies</h2><span className="p-compteur">{socs.length}</span></header>
            <label className="p-recherche is-claire">
              <Search aria-hidden="true" />
              <span className="sr-only">Chercher une société à assigner</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher une société" />
            </label>
            <ul className="p-coches">
              {trouvees.map((s) => (
                <li key={s.id}>
                  <label>
                    <input type="checkbox" checked={socs.includes(s.id)} onChange={(e) => setSocs(e.target.checked ? [...socs, s.id] : socs.filter((x) => x !== s.id))} />
                    <span className="p-coche" aria-hidden="true"><Check /></span>
                    <span className="p-coches__nom">{s.nom}</span>
                    <span className="p-code">{s.code}</span>
                  </label>
                </li>
              ))}
            </ul>
            {modifie && (
              <footer>
                <button type="button" className="p-b" onClick={() => setSocs(p.societes)}>Annuler</button>
                <button type="button" className="p-b is-plein" onClick={() => onChange({ ...p, societes: socs })}>Enregistrer les sociétés</button>
              </footer>
            )}
          </section>
        )}

        {cabinet && (
          <section className="p-carte p-bloc" aria-labelledby="pf-droits">
            <header><ShieldCheck aria-hidden="true" /><h2 id="pf-droits">Droits</h2></header>
            <ul className="p-droits">
              {DROITS.map((d) => (
                <li key={d.id}>
                  <span><b>{d.lib}</b><small>{d.aide}</small></span>
                  <button type="button" role="switch" aria-checked={droits[d.id]} aria-label={d.lib} className="p-interrupteur" disabled={!admin && d.id === "supprimer"} onClick={() => setDroits({ ...droits, [d.id]: !droits[d.id] })}>
                    <i aria-hidden="true" />
                    <span>{droits[d.id] ? "Oui" : "Non"}</span>
                  </button>
                </li>
              ))}
            </ul>
            {!admin && <p className="p-aide">Le droit de supprimer ne se donne que par l'administrateur.</p>}
          </section>
        )}
      </div>
    </>
  );
}

/* ================================================================ Messagerie */
const FILS0 = [
  { id: "c-kh", type: "direct", avec: "kh", soc: "atl", nonLus: 2, dernier: "Voici le relevé BIAT de novembre.", quand: "10:42" },
  { id: "c-hm", type: "direct", avec: "hm", soc: "cdg", nonLus: 0, dernier: "Merci, c'est noté pour vendredi.", quand: "Hier" },
  { id: "c-ag", type: "direct", avec: "ag", soc: "olv", nonLus: 1, dernier: "La facture Sonede est-elle passée ?", quand: "Hier" },
  { id: "c-ss", type: "direct", avec: "ss", soc: "mdt", nonLus: 0, dernier: "Vous : Pièces bien reçues.", quand: "Lun." },
  { id: "c-ib", type: "direct", avec: "ib", soc: null, nonLus: 0, dernier: "Je m'occupe du lettrage d'Atlas.", quand: "09:15" },
  { id: "c-yk", type: "direct", avec: "yk", soc: null, nonLus: 0, dernier: "Sahara ne répond toujours pas.", quand: "Mar." },
  { id: "g-tva", type: "groupe", titre: "Équipe TVA", membres: ["st", "ib", "yk"], nonLus: 3, dernier: "Youssef : déclaration CDG déposée.", quand: "11:05" },
  { id: "g-paie", type: "groupe", titre: "Paie de décembre", membres: ["st", "lm", "rk"], nonLus: 0, dernier: "Leila : bulletins prêts lundi.", quand: "Ven." },
];
const MESSAGES0 = {
  "c-kh": [
    { jour: "Hier" },
    { de: "moi", texte: "Bonjour Karim, il nous manque encore le relevé BIAT de novembre et les factures d'achat de la deuxième quinzaine.", heure: "16:02", lu: true },
    { de: "kh", texte: "Bonjour, je les récupère demain matin auprès de la banque.", heure: "16:40" },
    { jour: "Aujourd'hui" },
    { de: "kh", texte: "Voici le relevé BIAT de novembre.", heure: "10:41", piece: { nom: "Releve_BIAT_novembre_2026.pdf", taille: "412 Ko" } },
    { de: "kh", texte: "Les factures suivent cet après-midi.", heure: "10:42", reactions: { "👍": 1 } },
  ],
  "g-tva": [
    { jour: "Aujourd'hui" },
    { de: "ib", texte: "Atlas : la TVA collectée de novembre est saisie, il reste les achats.", heure: "09:20" },
    { de: "moi", texte: "Parfait, on dépose dès réception des factures.", heure: "09:31", lu: true },
    { de: "yk", texte: "Déclaration CDG déposée.", heure: "11:05" },
  ],
};
const RAPIDES = ["Pièces bien reçues", "Pouvez-vous confirmer le montant ?", "Il manque un document", "Pouvez-vous me rappeler ?"];

function Messagerie({ role }) {
  const client = role === "client";
  const fils0 = client ? [{ id: "c-cab", type: "direct", avec: null, soc: "atl", nonLus: 1, dernier: "Cabinet : il nous manque les factures d'achat.", quand: "16:02" }] : FILS0;
  const [fils, setFils] = useState(fils0);
  const [actif, setActif] = useState(fils0[0].id);
  const [vue, setVue] = useState("liste");
  const [q, setQ] = useState("");
  const [messages, setMessages] = useState(() => ({ ...MESSAGES0, "c-cab": [{ jour: "Hier" }, { de: "cab", texte: "Bonjour Karim, il nous manque encore le relevé BIAT de novembre et les factures d'achat de la deuxième quinzaine.", heure: "16:02" }, { de: "moi", texte: "Bonjour, je les récupère demain matin auprès de la banque.", heure: "16:40", lu: true }] }));
  const [brouillon, setBrouillon] = useState("");
  const [annonce, setAnnonce] = useState("");
  const [classer, setClasser] = useState(null);
  const fil = fils.find((f) => f.id === actif);
  const nomFil = (f) => (f.type === "groupe" ? f.titre : f.avec ? `${personne(f.avec).prenom} ${personne(f.avec).nom}` : "Le cabinet");
  const sections = client
    ? [{ id: "cab", lib: null, fils }]
    : [
        { id: "clients", lib: "Clients", fils: fils.filter((f) => f.type === "direct" && f.soc) },
        { id: "equipe", lib: "Équipe", fils: fils.filter((f) => f.type === "direct" && !f.soc) },
        { id: "groupes", lib: "Groupes", fils: fils.filter((f) => f.type === "groupe") },
      ];
  const trouve = (f) => !q || norm(`${nomFil(f)} ${f.soc ? societe(f.soc).nom : ""}`).includes(norm(q));
  const ouvrir = (id) => {
    setActif(id);
    setVue("fil");
    setFils((l) => l.map((f) => (f.id === id ? { ...f, nonLus: 0 } : f)));
  };
  const envoyer = (texte) => {
    if (!texte.trim()) return;
    setMessages((m) => ({ ...m, [actif]: [...(m[actif] ?? []), { de: "moi", texte: texte.trim(), heure: "11:12", lu: false }] }));
    setFils((l) => l.map((f) => (f.id === actif ? { ...f, dernier: `Vous : ${texte.trim()}`, quand: "11:12" } : f)));
    setBrouillon("");
  };
  const fin = useRef(null);
  useEffect(() => {
    fin.current?.scrollIntoView({ block: "end" });
  }, [actif, messages]);
  const interlocuteur = fil.avec ? personne(fil.avec) : null;
  const soc = fil.soc ? societe(fil.soc) : null;
  const totalNonLus = fils.reduce((n, f) => n + f.nonLus, 0);

  return (
    <div className="p-page is-fixe">
      <Coin role={role} />
      <Tete titre="Messagerie" phrase={totalNonLus ? `${pluriel(totalNonLus, "message non lu", "messages non lus")}. Chaque échange avec un client reste rangé avec son dossier.` : "Tout est lu. Chaque échange avec un client reste rangé avec son dossier."}>
        {!client && <button type="button" className="p-b is-clair"><Users aria-hidden="true" />Nouveau groupe</button>}
      </Tete>

      <div className={`p-messagerie ${client ? "is-client" : ""} is-${vue}`}>
        {!(client && fils.length === 1) && <nav className="p-fils" aria-label="Conversations">
          {!client && <Recherche valeur={q} onChange={setQ} aide="Chercher une conversation" large />}
          {sections.map((sec) => {
            const fs = sec.fils.filter(trouve);
            if (!fs.length) return null;
            return (
              <section key={sec.id} aria-label={sec.lib ?? "Conversations"}>
                {sec.lib && <h2 className="p-fils__titre">{sec.lib}</h2>}
                <ul>
                  {fs.map((f) => {
                    const p = f.avec ? personne(f.avec) : null;
                    return (
                      <li key={f.id}>
                        <button type="button" className="p-fil" aria-current={f.id === actif ? "true" : undefined} onClick={() => ouvrir(f.id)}>
                          {f.type === "groupe" ? <span className="p-ini is-groupe"><Users aria-hidden="true" /></span> : p ? <Initiales p={p} /> : <span className="p-ini is-cabinet">CA</span>}
                          <span className="p-fil__texte">
                            <span className="p-fil__ligne"><b>{nomFil(f)}</b><time>{f.quand}</time></span>
                            {f.soc && !client && <span className="p-fil__soc">{societe(f.soc).nom}</span>}
                            <span className="p-fil__ligne"><small>{f.dernier}</small>{f.nonLus > 0 && <i aria-label={pluriel(f.nonLus, "message non lu", "messages non lus")}>{f.nonLus}</i>}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </nav>}

        <section className="p-carte p-conversation" aria-labelledby="m-titre">
          <header className="p-conversation__tete">
            <button type="button" className="p-retour-fil" onClick={() => setVue("liste")} aria-label="Revenir aux conversations"><ArrowLeft aria-hidden="true" /></button>
            {fil.type === "groupe" ? <span className="p-ini is-groupe"><Users aria-hidden="true" /></span> : interlocuteur ? <Initiales p={interlocuteur} /> : <span className="p-ini is-cabinet">CA</span>}
            <span className="p-conversation__qui">
              <h2 id="m-titre">{nomFil(fil)}</h2>
              <small>
                {fil.type === "groupe"
                  ? fil.membres.map((id) => personne(id).prenom).join(", ")
                  : interlocuteur
                    ? interlocuteur.enLigne ? "En ligne" : `Vu ${interlocuteur.vu?.toLowerCase() ?? "jamais"}`
                    : "Sami Trabelsi et l'équipe qui suit votre dossier"}
              </small>
            </span>
            {soc && !client && <a className="p-etiquette" href="#dossier"><Building2 aria-hidden="true" />{soc.nom}</a>}
          </header>

          <ol className="p-messages" aria-label={`Messages avec ${nomFil(fil)}`}>
            {(messages[actif] ?? [{ jour: "Aujourd'hui" }]).map((m, i) =>
              m.jour ? (
                <li key={i} className="p-jour-sep"><span>{m.jour}</span></li>
              ) : (
                <li key={i} className={`p-message ${m.de === "moi" ? "is-moi" : ""}`}>
                  {m.de !== "moi" && fil.type === "groupe" && <span className="p-message__auteur">{personne(m.de).prenom}</span>}
                  <div className="p-bulle">
                    {m.texte}
                    {m.piece && (
                      <span className="p-piece">
                        <FileText aria-hidden="true" />
                        <span><b>{m.piece.nom}</b><small>{m.piece.taille}</small></span>
                        {!client && <button type="button" className="p-b is-petit" onClick={() => setClasser(m.piece)}><FolderInput aria-hidden="true" />Classer</button>}
                      </span>
                    )}
                  </div>
                  <span className="p-message__meta">
                    {m.heure}
                    {m.de === "moi" && <span>{m.lu ? "Lu" : "Envoyé"}</span>}
                    {m.reactions && Object.entries(m.reactions).map(([e, n]) => <span key={e} className="p-reaction">{e} {n}</span>)}
                    {m.de !== "moi" && !client && <button type="button" className="p-lien is-discret" onClick={() => setAnnonce("Tâche créée depuis la conversation")}><ListChecks aria-hidden="true" />En faire une tâche</button>}
                  </span>
                </li>
              ),
            )}
            <li ref={fin} aria-hidden="true" />
          </ol>

          {classer && (
            <div className="p-classer" role="dialog" aria-label="Classer la pièce jointe">
              <b>Classer « {classer.nom} »</b>
              <span>dans la Structuration de {soc?.nom ?? "la société"}</span>
              <Choix aide="Dossier de destination" valeur="banque" onChange={() => {}} options={[{ id: "banque", lib: "2026 / Banque / BIAT" }, { id: "achats", lib: "2026 / Achats / Novembre" }, { id: "divers", lib: "2026 / Divers" }]} />
              <span className="p-classer__actions">
                <button type="button" className="p-b is-petit" onClick={() => setClasser(null)}>Annuler</button>
                <button type="button" className="p-b is-petit is-plein" onClick={() => (setClasser(null), setAnnonce("Classé dans la Structuration"))}>Classer</button>
              </span>
            </div>
          )}

          <form className="p-composer" onSubmit={(e) => (e.preventDefault(), envoyer(brouillon))}>
            {!client && (
              <div className="p-rapides" aria-label="Réponses rapides">
                {RAPIDES.map((r) => <button key={r} type="button" onClick={() => envoyer(r)}>{r}</button>)}
              </div>
            )}
            <div className="p-composer__ligne">
              <button type="button" className="p-joindre" aria-label="Joindre un fichier"><Paperclip aria-hidden="true" /></button>
              <label className="sr-only" htmlFor="m-texte">Votre message</label>
              <textarea id="m-texte" rows={1} value={brouillon} onChange={(e) => setBrouillon(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); envoyer(brouillon); } }} placeholder={`Écrire à ${fil.type === "groupe" ? fil.titre : client ? "votre cabinet" : interlocuteur?.prenom}`} />
              <button type="submit" className="p-b is-plein" disabled={!brouillon.trim()}><Send aria-hidden="true" />Envoyer</button>
            </div>
          </form>
        </section>

        {soc && (
          <aside className="p-carte p-dossier-lie" aria-labelledby="m-dossier">
            <header><FolderOpen aria-hidden="true" /><h2 id="m-dossier">{client ? "Votre collecte" : "Le dossier"}</h2></header>
            {soc.collecte ? (
              <>
                <p className="p-dossier-lie__periode">{soc.collecte.periode}</p>
                <ol className="p-circuit">
                  {[{ id: "client", lib: "Chez le client" }, { id: "valider", lib: "Transmise au cabinet" }, { id: "valide", lib: "Validée" }].map((e, i) => {
                    const rang = soc.collecte.etat === "valider" ? 1 : 0;
                    return <li key={e.id} className={i < rang ? "is-fait" : i === rang ? "is-ici" : ""}><i aria-hidden="true" />{e.lib}{i === rang && <span className="sr-only"> (étape actuelle)</span>}</li>;
                  })}
                </ol>
                <dl className="p-infos is-une is-serre">
                  <div><dt>Échéance</dt><dd>{soc.collecte.echeance}</dd></div>
                  {!client && <div><dt>Relances</dt><dd>{pluriel(soc.collecte.relances, "relance envoyée", "relances envoyées")}</dd></div>}
                </dl>
                <footer>
                  {!client && soc.collecte.etat !== "valider" && <button type="button" className="p-b is-plein" onClick={() => setAnnonce("Relance envoyée au client")}><Send aria-hidden="true" />Relancer le client</button>}
                  <a className="p-b" href="#collecte">{client ? "Compléter la collecte" : soc.collecte.etat === "valider" ? "Examiner la collecte" : "Ouvrir la collecte"}</a>
                </footer>
              </>
            ) : (
              <p className="p-vide-bloc">Aucune collecte ouverte.</p>
            )}
            {!client && (
              <>
                <h3 className="p-sous-titre">Tâches de la société</h3>
                <ul className="p-mini-taches">
                  <li><span className="p-etat is-bleu">En cours</span>Rapprochement bancaire BIAT</li>
                  <li><span className="p-etat is-gris">À faire</span>Lettrage clients novembre</li>
                </ul>
              </>
            )}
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
.p-racine { --tapis:#1E252E; --tapis-2:#262E38; --tapis-3:#2A333E; --profond:#12171D; --trait:#2E3742; --texte:#DCE1E8; --clair:#F2F4F7; --doux:#9AA3AE; --vif:#7C93F7; --vif-texte:#12171D;
  --carte:#FFFFFF; --pale:#F6F7F9; --encre:#1E252E; --gris:#6B7480; --filet:#E8EBEF; --ligne:#D5DAE0; --kraft:#D8B878; --kraft-2:#BF9853;
  --rouge:#C2412B; --rouge-pale:#FBEAE6; --bleu:#3D57D8; --bleu-pale:#E9EDFE; --vert:#2F7A55; --vert-pale:#E5F2EA; --ambre:#8A5A12; --ambre-pale:#F7EDD8;
  --titre:"Big Shoulders Display","Arial Narrow",sans-serif; --corps:"Familjen Grotesk","Segoe UI",sans-serif; --courbe:cubic-bezier(.2,0,0,1); --ombre:0 20px 32px -24px rgb(0 0 0 / .9);
  min-height:100vh; background:radial-gradient(130% 90% at 50% 0%, var(--tapis-2) 0%, var(--tapis) 55%, var(--profond) 100%) fixed; color:var(--texte); font:15px/1.5 var(--corps); }
.p-racine *, .p-racine *::before, .p-racine *::after { box-sizing:border-box; }
.p-racine :where(button, input, select, a, textarea) { font:inherit; color:inherit; }
.p-racine button { cursor:pointer; }
.p-racine svg { width:18px; height:18px; flex:none; }
.p-racine :focus-visible { outline:2px solid var(--vif); outline-offset:2px; }
.p-carte :focus-visible { outline-color:var(--bleu); }

/* Boutons, liens, états */
.p-b { display:inline-flex; align-items:center; justify-content:center; gap:8px; height:40px; padding:0 16px; border:1px solid var(--ligne); border-radius:10px; background:#fff; color:var(--encre) !important; font-weight:600; white-space:nowrap; text-decoration:none; transition:background .15s, border-color .15s; }
.p-b:hover { border-color:var(--encre); }
.p-b.is-plein { border-color:var(--encre); background:var(--encre); color:#fff !important; } .p-b.is-plein:hover { background:#2C3542; }
.p-b.is-clair { border-color:var(--clair); background:var(--clair); }
.p-b.is-clair:hover { background:#fff; }
.p-b.is-petit { height:32px; padding:0 12px; border-radius:8px; font-size:13.5px; }
.p-b.is-petit svg { width:15px; height:15px; }
.p-b:disabled { opacity:.4; cursor:default; }
.p-lien { display:inline-flex; align-items:center; gap:6px; padding:0; border:0; background:none; color:var(--bleu) !important; font-weight:600; text-decoration:none; }
.p-lien svg { width:15px; height:15px; }
.p-lien:hover { text-decoration:underline; text-underline-offset:3px; }
.p-lien.is-discret { color:var(--gris) !important; font-weight:500; font-size:12.5px; }
.p-lien.is-rouge { color:var(--rouge) !important; font-size:13.5px; }
.p-lien-sombre { padding:0; border:0; background:none; color:var(--doux); font-size:13.5px; font-weight:600; }
.p-lien-sombre:hover { color:var(--clair); text-decoration:underline; text-underline-offset:3px; }
.p-doux { color:var(--gris); }
.p-mono { font-variant-numeric:tabular-nums; letter-spacing:.01em; }
.p-etat { display:inline-flex; align-items:center; gap:6px; padding:2px 10px; border-radius:99px; font-size:12.5px; font-weight:600; white-space:nowrap; vertical-align:middle; }
.p-etat::before { content:""; width:7px; height:7px; border-radius:50%; background:currentColor; }
.p-etat.is-vert { background:var(--vert-pale); color:var(--vert); } .p-etat.is-gris { background:#EEF0F3; color:#4C5561; }
.p-etat.is-ambre { background:var(--ambre-pale); color:var(--ambre); } .p-etat.is-rouge { background:var(--rouge-pale); color:var(--rouge); }
.p-etat.is-bleu { background:var(--bleu-pale); color:var(--bleu); }
.p-code { display:inline-block; padding:0 7px; border-radius:6px; background:#EEF0F3; color:#3A4551; font-size:12px; font-weight:700; letter-spacing:.04em; }
.p-compteur { margin-left:auto; padding:0 9px; border-radius:99px; background:var(--encre); color:#fff; font:700 13px/24px var(--corps); }

/* Coin et en-tête, repris de l'accueil */
.p-page { max-width:1440px; margin:0 auto; padding:24px clamp(16px, 4vw, 56px) 96px; }
.p-coin { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.p-retour { display:inline-flex; align-items:center; gap:6px; height:36px; padding:0 12px 0 8px; border:0; border-radius:10px; background:none; color:var(--doux) !important; font-weight:600; text-decoration:none; }
.p-retour:hover { background:var(--tapis-2); color:var(--texte) !important; }
.p-retour.is-section { margin-top:18px; }
.p-coin__outils { display:flex; align-items:center; gap:8px; margin-left:auto; padding:8px; border-radius:14px; background:var(--profond); box-shadow:inset 0 -2px 0 var(--trait); }
.p-pastille { display:inline-flex; align-items:center; gap:7px; height:34px; padding:0 12px; border:1px solid var(--trait); border-radius:9px; background:var(--tapis); color:var(--texte) !important; font-size:13.5px; font-weight:600; }
.p-pastille.is-claire { background:#F4F5F7; border-color:#F4F5F7; color:var(--encre) !important; }
.p-pastille b { padding:0 6px; border-radius:99px; background:var(--vif); color:var(--vif-texte); font-size:12px; }
.p-pastille svg { width:15px; height:15px; }
.p-point { width:9px; height:9px; border-radius:50%; background:var(--encre); }
.p-avatar { display:grid; width:36px; height:36px; place-items:center; border:2px solid var(--kraft); border-radius:6px; color:var(--kraft); font:800 16px var(--titre); transform:rotate(-3deg); }
.p-tete { display:flex; align-items:flex-end; gap:24px; margin-top:22px; }
.p-tete__texte { min-width:0; flex:1; }
.p-tete h1 { margin:0; color:var(--clair); font:800 clamp(40px, 4.4vw, 58px)/.95 var(--titre); }
.p-tete p { margin:8px 0 0; max-width:70ch; color:var(--doux); font-size:15.5px; }
.p-tete__actions { display:flex; align-items:center; gap:10px; }
.p-tete__actions .p-menu__bouton { color:var(--doux); }
.p-tete__actions .p-menu__bouton:hover { background:var(--tapis-2); color:var(--clair); }
.p-tete.is-fiche { align-items:center; margin-top:10px; }
.p-monogramme { display:grid; width:76px; height:76px; flex:none; place-items:center; border-radius:16px; background:var(--carte); color:var(--encre); font:800 26px var(--titre); letter-spacing:.04em; box-shadow:5px 6px 0 var(--kraft), var(--ombre); transform:rotate(-2deg); }

/* Barre d'outils sur la table */
.p-barre { display:flex; flex-wrap:wrap; align-items:center; gap:12px 18px; margin:26px 0 14px; }
.p-barre__droite { display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin-left:auto; }
.p-filtres { display:flex; flex-wrap:wrap; gap:6px; }
.p-filtres button { display:inline-flex; align-items:center; gap:8px; height:36px; padding:0 13px; border:1px solid var(--trait); border-radius:9px; background:var(--tapis-2); color:var(--texte); font-size:13.5px; font-weight:600; }
.p-filtres button b { color:var(--doux); font-variant-numeric:tabular-nums; }
.p-filtres button:hover { border-color:var(--doux); }
.p-filtres button[aria-pressed="true"] { border-color:var(--clair); background:var(--clair); color:var(--encre); }
.p-filtres button[aria-pressed="true"] b { color:var(--encre); }
.p-recherche { display:flex; align-items:center; gap:8px; height:38px; margin-left:auto; padding:0 12px; border-bottom:1px solid var(--trait); color:var(--doux); }
.p-barre__droite .p-recherche { margin-left:0; }
.p-recherche input { width:260px; border:0; background:none; color:var(--texte); outline:none; }
.p-recherche input::placeholder { color:var(--doux); }
.p-recherche:focus-within { box-shadow:inset 0 -2px 0 var(--vif); }
.p-recherche.is-large { margin:0 0 10px; }
.p-recherche.is-large input { width:100%; }
.p-recherche.is-claire { margin:0 0 6px; border:1px solid var(--ligne); border-radius:10px; color:var(--gris); }
.p-recherche.is-claire input { width:100%; color:var(--encre); }
.p-recherche.is-claire input::placeholder { color:var(--gris); }
.p-recherche.is-claire:focus-within { border-color:var(--bleu); box-shadow:0 0 0 3px rgb(61 87 216 / .16); }
.p-export { display:flex; gap:14px; }

/* Liste déroulante et menu ⋯ (au style des cartes) */
.p-choix, .p-menu { position:relative; display:inline-flex; }
.p-choix__bouton { display:inline-flex; align-items:center; gap:10px; height:38px; padding:0 10px 0 12px; border:1px solid var(--ligne); border-radius:10px; background:var(--pale); color:var(--encre); font-size:14px; font-weight:600; }
.p-choix__bouton.is-sombre { border-color:var(--trait); background:var(--tapis-2); color:var(--texte); }
.p-choix__bouton svg { width:16px; height:16px; color:var(--doux); transition:transform .2s var(--courbe); }
.p-choix__bouton[aria-expanded="true"] svg { transform:rotate(180deg); }
.p-choix__liste, .p-menu__liste { position:absolute; top:calc(100% + 6px); left:0; z-index:40; min-width:220px; margin:0; padding:6px; border:1px solid var(--filet); border-radius:12px; background:#fff; color:var(--encre); list-style:none; box-shadow:0 22px 40px -18px rgb(0 0 0 / .6); animation:p-sort .14s var(--courbe); }
.p-menu__liste { right:0; left:auto; min-width:230px; }
@keyframes p-sort { from { opacity:0; transform:translateY(-4px); } }
.p-choix__liste li, .p-menu__liste li { display:flex; align-items:center; gap:10px; min-height:36px; padding:6px 10px; border-radius:8px; font-size:14px; font-weight:500; cursor:pointer; }
.p-choix__liste li:hover, .p-menu__liste li:hover { background:var(--pale); }
.p-choix__liste li[aria-selected="true"] { font-weight:700; }
.p-choix__liste li svg { width:16px; height:16px; margin-left:auto; color:var(--bleu); }
.p-menu__liste li svg { width:16px; height:16px; color:var(--gris); }
.p-menu__liste li.is-rouge, .p-menu__liste li.is-rouge svg { color:var(--rouge); }
.p-menu__bouton { display:grid; width:34px; height:34px; place-items:center; border:0; border-radius:9px; background:none; color:var(--gris); }
.p-menu__bouton:hover { background:var(--pale); color:var(--encre); }

/* Cartes */
.p-carte { border-radius:14px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }

/* Table des sociétés */
.p-table-carte { overflow:hidden; }
.p-table { width:100%; border-collapse:collapse; font-size:14px; font-variant-numeric:tabular-nums; }
.p-table th, .p-table td { padding:11px 14px; border-bottom:1px solid var(--filet); text-align:left; vertical-align:middle; }
.p-table thead th { padding:10px 14px; background:var(--pale); color:var(--gris); font-size:13px; font-weight:600; white-space:nowrap; }
.p-table tbody th { font-weight:400; white-space:nowrap; }
.p-table tbody th a { margin-right:8px; color:var(--encre); font-weight:600; text-decoration:none; }
.p-table tbody tr { cursor:pointer; transition:background .12s; }
.p-table tbody tr:hover { background:#F8F9FB; } .p-table tbody tr:hover a { text-decoration:underline; text-underline-offset:3px; }
.p-table tbody tr.is-eteinte th a, .p-table tbody tr.is-eteinte td { color:var(--gris); }
.p-table td small { display:block; color:var(--gris); font-size:12.5px; }
.p-table .p-fin { width:36px; color:#B4BBC4; }
.p-table .is-vide td { padding:28px; color:var(--gris); text-align:center; cursor:default; }
.p-pile-ini { display:inline-flex; }
.p-pile-ini .p-ini + .p-ini { margin-left:-6px; }
.p-pied-table { padding:10px 14px; color:var(--gris); font-size:13px; }
.p-fiches { display:none; margin:0; padding:0; list-style:none; }

/* Initiales, présence */
.p-ini { position:relative; display:inline-grid; width:34px; height:34px; flex:none; place-items:center; border-radius:50%; background:#EEF0F3; color:#3A4551; font-size:12.5px; font-weight:700; }
.p-ini.is-petit { width:28px; height:28px; border:2px solid #fff; font-size:11px; }
.p-ini.is-grand { width:52px; height:52px; border-radius:14px; background:var(--encre); color:#fff; font:800 22px var(--titre); }
.p-tete .p-ini.is-grand { width:76px; height:76px; border-radius:16px; background:var(--carte); color:var(--encre); font-size:32px; box-shadow:5px 6px 0 var(--kraft), var(--ombre); transform:rotate(-2deg); }
.p-ini.is-groupe { background:var(--bleu-pale); color:var(--bleu); } .p-ini.is-groupe svg { width:16px; height:16px; }
.p-ini.is-cabinet { background:var(--kraft); color:var(--encre); }
.p-present { position:absolute; right:-1px; bottom:-1px; width:11px; height:11px; border:2px solid #fff; border-radius:50%; background:#2FA36B; }
.p-ini.is-grand .p-present { width:14px; height:14px; right:-3px; bottom:-3px; }

/* Fiche (société, personne) : des cartes qui se modifient sur place */
.p-grille-fiche { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:18px; margin-top:26px; align-items:start; }
.p-bloc { display:grid; gap:14px; padding:20px 22px; animation:p-donne .36s var(--courbe) both; }
.p-bloc:nth-child(2) { animation-delay:.05s; } .p-bloc:nth-child(3) { animation-delay:.1s; } .p-bloc:nth-child(4) { animation-delay:.15s; }
@keyframes p-donne { from { opacity:0; transform:translateY(12px); } }
.p-bloc > header { display:flex; align-items:center; gap:10px; }
.p-bloc > header > svg { color:var(--gris); }
.p-bloc h2 { margin:0; font:800 24px/1 var(--titre); }
.p-modifier { display:inline-flex; align-items:center; gap:6px; margin-left:auto; height:32px; padding:0 10px; border:0; border-radius:8px; background:none; color:var(--gris); font-size:13.5px; font-weight:600; }
.p-modifier svg { width:15px; height:15px; }
.p-modifier:hover { background:var(--pale); color:var(--encre); }
.p-bloc > footer { display:flex; flex-wrap:wrap; justify-content:flex-end; align-items:center; gap:8px; padding-top:12px; border-top:1px solid var(--filet); }
.p-aide { margin:0; color:var(--gris); font-size:14px; }
.p-infos { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:14px 20px; margin:0; }
.p-infos.is-une { grid-template-columns:minmax(0,1fr); }
.p-infos.is-serre { gap:8px; }
.p-infos .is-large { grid-column:1 / -1; }
.p-infos dt { color:var(--gris); font-size:13px; }
.p-infos dd { margin:2px 0 0; font-weight:600; overflow-wrap:anywhere; }
.p-sous { display:block; margin-top:4px; color:var(--gris); font-size:13px; font-weight:500; }
.p-champs { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:12px 16px; }
.p-champs .is-large { grid-column:1 / -1; }
.p-champ { display:grid; gap:6px; }
.p-champ > span { color:var(--gris); font-size:13px; font-weight:600; }
.p-champ input { width:100%; height:42px; padding:0 12px; border:1px solid var(--ligne); border-radius:10px; background:#fff; color:var(--encre); font-size:15px; transition:border-color .15s, box-shadow .15s; }
.p-champ input:focus { border-color:var(--bleu); outline:none; box-shadow:0 0 0 3px rgb(61 87 216 / .16); }
.p-noms { display:flex; flex-wrap:wrap; gap:8px 14px; }
.p-nom { display:inline-flex; align-items:center; gap:8px; font-weight:600; }
.p-nom .p-ini { border-color:var(--pale); }
.p-personnes, .p-appareils, .p-coches, .p-droits, .p-mini-taches { margin:0; padding:0; list-style:none; }
.p-personnes li { display:flex; align-items:center; gap:12px; padding:10px 0; border-bottom:1px solid var(--filet); }
.p-personnes li:last-child { border-bottom:0; }
.p-personnes__nom { display:grid; min-width:0; flex:1; }
.p-personnes__nom small, .p-appareils small, .p-droits small { color:var(--gris); font-size:13px; }
.p-vide-bloc { margin:0; padding:14px; border:1px dashed var(--ligne); border-radius:10px; color:var(--gris); font-size:14px; text-align:center; }
.p-sous-titre { margin:4px 0 0; font:700 18px var(--titre); }
.p-appareils li { display:flex; align-items:center; gap:12px; padding:9px 0; border-bottom:1px solid var(--filet); }
.p-appareils li:last-child { border-bottom:0; }
.p-appareils li > svg { color:var(--gris); }
.p-appareils li > span { display:grid; flex:1; }
.p-lien-unique { display:grid; gap:6px; padding:14px; border-radius:10px; background:var(--vert-pale); }
.p-lien-unique b { color:var(--vert); }
.p-lien-unique__actions { display:flex; flex-wrap:wrap; align-items:center; gap:10px; color:var(--gris); }
.p-coches { display:grid; max-height:300px; overflow:auto; }
.p-coches label { display:flex; align-items:center; gap:10px; padding:8px 4px; border-bottom:1px solid var(--filet); cursor:pointer; }
.p-coches input { position:absolute; opacity:0; }
.p-coche { display:grid; width:20px; height:20px; flex:none; place-items:center; border:1.5px solid var(--ligne); border-radius:6px; color:transparent; transition:background .12s, border-color .12s; }
.p-coche svg { width:14px; height:14px; }
.p-coches input:checked + .p-coche { border-color:var(--encre); background:var(--encre); color:#fff; }
.p-coches input:focus-visible + .p-coche { outline:2px solid var(--bleu); outline-offset:2px; }
.p-coches__nom { flex:1; font-weight:500; }
.p-droits li { display:flex; align-items:center; gap:16px; padding:10px 0; border-bottom:1px solid var(--filet); }
.p-droits li:last-child { border-bottom:0; }
.p-droits li > span { display:grid; flex:1; }
.p-interrupteur { display:inline-flex; align-items:center; gap:8px; padding:0; border:0; background:none; color:var(--gris); font-size:13px; font-weight:600; }
.p-interrupteur i { position:relative; width:40px; height:24px; border-radius:99px; background:#D5DAE0; transition:background .18s; }
.p-interrupteur i::after { content:""; position:absolute; top:3px; left:3px; width:18px; height:18px; border-radius:50%; background:#fff; box-shadow:0 1px 3px rgb(0 0 0 / .25); transition:transform .18s var(--courbe); }
.p-interrupteur[aria-checked="true"] { color:var(--encre); }
.p-interrupteur[aria-checked="true"] i { background:var(--encre); }
.p-interrupteur[aria-checked="true"] i::after { transform:translateX(16px); }
.p-interrupteur span { width:26px; text-align:left; }
.p-interrupteur:disabled { opacity:.45; cursor:not-allowed; }

/* Équipe : piles et cartes de personnes */
.p-piles { display:flex; align-items:flex-end; gap:14px; padding-top:12px; }
.p-pile { position:relative; width:190px; height:72px; padding:0; border:0; background:none; text-align:left; }
.p-pile__dos { position:absolute; inset:0; border:1px solid var(--trait); border-radius:14px; background:var(--tapis-2); transform:translateY(-7px) rotate(-1.5deg); transition:transform .25s var(--courbe); }
.p-pile__face { position:absolute; inset:0; display:flex; align-items:flex-end; justify-content:space-between; padding:12px 14px; border:1px solid var(--trait); border-radius:14px; background:var(--tapis-3); transition:background .2s, transform .25s var(--courbe); }
.p-pile__face b { color:var(--clair); font:700 22px/1 var(--titre); }
.p-pile__face i { padding:0 9px; border-radius:99px; background:var(--vif); color:var(--vif-texte); font:700 13px/24px var(--corps); font-style:normal; }
.p-pile:hover .p-pile__face { transform:translateY(-3px); }
.p-pile[aria-selected="true"] .p-pile__face { border-color:#fff; background:#fff; }
.p-pile[aria-selected="true"] b { color:var(--encre); }
.p-pile[aria-selected="true"] i { background:var(--encre); color:#fff; }
.p-gens { display:grid; grid-template-columns:repeat(auto-fill, minmax(290px, 1fr)); gap:16px; margin:22px 0 0; padding:0; list-style:none; }
.p-personne { cursor:pointer; transition:transform .2s var(--courbe); display:flex; height:100%; flex-direction:column; gap:12px; padding:18px; animation:p-donne .34s var(--courbe) both; animation-delay:calc(var(--k) * 40ms); }
.p-personne:hover { transform:translateY(-2px); }
.p-personne.is-eteinte { background:#F1F2F4; }
.p-personne > header { display:flex; align-items:center; gap:12px; }
.p-personne__qui { display:grid; min-width:0; flex:1; }
.p-personne h3 { margin:0; font-size:17px; line-height:1.25; }
.p-personne h3 button { padding:0; border:0; background:none; font-weight:700; text-align:left; }
.p-personne h3 button:hover { text-decoration:underline; text-underline-offset:3px; }
.p-personne__qui small { overflow:hidden; color:var(--gris); font-size:13px; text-overflow:ellipsis; white-space:nowrap; }
.p-personne__corps { display:grid; gap:8px; }
.p-personne__corps p { display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; margin:0; font-size:14px; }
.p-personne__corps p small { width:100%; color:var(--gris); font-size:13px; }
.p-codes { display:inline-flex; flex-wrap:wrap; gap:4px; }
.p-plus { color:var(--gris); font-size:12.5px; font-weight:600; }
.p-personne > footer { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-top:auto; padding-top:12px; border-top:1px solid var(--filet); }
.p-personne > footer small { color:var(--gris); font-size:12.5px; }
.p-interdit { display:grid; justify-items:start; gap:8px; max-width:560px; margin:60px auto 0; padding:28px; }
.p-interdit h1 { margin:0; font:800 32px/1 var(--titre); }
.p-interdit p { margin:0; color:var(--gris); }

/* Messagerie : la liste sur la table, la conversation et le dossier en cartes */
.p-messagerie { display:grid; grid-template-columns:320px minmax(0,1fr) 290px; gap:18px; margin-top:22px; }
.p-messagerie.is-client { grid-template-columns:minmax(0,1fr) 300px; }
.p-fils { display:flex; flex-direction:column; gap:14px; min-height:0; overflow:auto; padding-right:4px; }
.p-fils ul { display:grid; gap:4px; margin:0; padding:0; list-style:none; }
.p-fils__titre { margin:0 0 6px; color:var(--doux); font:700 17px var(--titre); letter-spacing:.02em; }
.p-fil { display:flex; width:100%; align-items:flex-start; gap:12px; padding:10px 12px; border:1px solid transparent; border-radius:12px; background:none; color:var(--texte); text-align:left; transition:background .15s, border-color .15s; }
.p-fil:hover { border-color:var(--trait); background:var(--tapis-2); }
.p-fil .p-ini { background:var(--tapis-3); color:var(--texte); }
.p-fil .p-ini.is-groupe { background:#2C3557; color:var(--vif); }
.p-fil .p-ini.is-cabinet { background:var(--kraft); color:var(--encre); }
.p-fil .p-present { border-color:var(--tapis); }
.p-fil[aria-current="true"] { border-color:#fff; background:#fff; color:var(--encre); box-shadow:var(--ombre); }
.p-fil[aria-current="true"] .p-ini { background:#EEF0F3; color:#3A4551; }
.p-fil[aria-current="true"] .p-present { border-color:#fff; }
.p-fil__texte { display:grid; min-width:0; flex:1; gap:1px; }
.p-fil__ligne { display:flex; align-items:center; gap:8px; min-width:0; }
.p-fil__ligne b { overflow:hidden; flex:1; font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
.p-fil__ligne time { color:var(--doux); font-size:12px; }
.p-fil[aria-current="true"] time, .p-fil[aria-current="true"] small, .p-fil[aria-current="true"] .p-fil__soc { color:var(--gris); }
.p-fil__ligne small { overflow:hidden; flex:1; color:var(--doux); font-size:13px; text-overflow:ellipsis; white-space:nowrap; }
.p-fil__ligne i { min-width:22px; padding:0 7px; border-radius:99px; background:var(--vif); color:var(--vif-texte); font:700 12px/20px var(--corps); font-style:normal; text-align:center; }
.p-fil__soc { color:#C4B48D; font-size:12.5px; font-weight:600; }
.p-conversation { display:flex; min-height:0; flex-direction:column; overflow:hidden; }
.p-conversation__tete { display:flex; align-items:center; gap:12px; padding:14px 18px; border-bottom:1px solid var(--filet); }
.p-conversation__qui { display:grid; min-width:0; flex:1; }
.p-conversation__qui h2 { margin:0; font:800 24px/1.05 var(--titre); }
.p-conversation__qui small { color:var(--gris); font-size:13px; }
.p-retour-fil { display:none; width:36px; height:36px; place-items:center; border:0; border-radius:9px; background:var(--pale); }
.p-etiquette { position:relative; display:inline-flex; align-items:center; gap:7px; height:32px; padding:0 14px 0 26px; border-radius:3px 14px 14px 3px; background:var(--kraft); color:var(--encre) !important; font-size:13.5px; font-weight:600; text-decoration:none; white-space:nowrap; }
.p-etiquette::before { content:""; position:absolute; left:9px; width:8px; height:8px; border-radius:50%; background:#fff; box-shadow:inset 0 0 0 2px var(--kraft-2); }
.p-etiquette svg { width:15px; height:15px; }
.p-etiquette:hover { background:#E2C68E; }
.p-messages { display:flex; flex:1; min-height:0; flex-direction:column; gap:10px; margin:0; padding:18px 20px; overflow:auto; list-style:none; background:linear-gradient(#fff, var(--pale)); }
.p-jour-sep { display:flex; justify-content:center; margin:6px 0; }
.p-jour-sep span { padding:2px 12px; border-radius:99px; background:#EEF0F3; color:var(--gris); font-size:12.5px; font-weight:600; }
.p-message { display:grid; max-width:min(560px, 78%); justify-items:start; gap:4px; }
.p-message.is-moi { align-self:flex-end; justify-items:end; }
.p-message__auteur { color:var(--gris); font-size:12.5px; font-weight:600; }
.p-bulle { display:grid; gap:10px; padding:10px 14px; border:1px solid var(--filet); border-radius:4px 14px 14px 14px; background:#fff; font-size:15px; line-height:1.45; }
.p-message.is-moi .p-bulle { border-color:var(--encre); border-radius:14px 4px 14px 14px; background:var(--encre); color:#fff; }
.p-piece { display:flex; align-items:center; gap:10px; padding:8px 10px; border:1px solid var(--filet); border-radius:10px; background:var(--pale); color:var(--encre); }
.p-piece > svg { color:var(--rouge); }
.p-piece > span { display:grid; min-width:0; flex:1; }
.p-piece b { overflow:hidden; font-size:13.5px; text-overflow:ellipsis; white-space:nowrap; }
.p-piece small { color:var(--gris); font-size:12px; }
.p-message__meta { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; color:var(--gris); font-size:12px; }
.p-message__meta .p-lien svg { width:13px; height:13px; }
.p-message:not(:hover):not(:focus-within) .p-message__meta .p-lien { opacity:.0; }
.p-reaction { padding:0 7px; border:1px solid var(--filet); border-radius:99px; background:#fff; }
.p-classer { display:grid; gap:8px; margin:0 20px; padding:14px; border:1px solid var(--filet); border-radius:12px; background:#fff; box-shadow:0 -10px 24px -18px rgb(0 0 0 / .4); }
.p-classer > span:nth-child(2) { color:var(--gris); font-size:13.5px; }
.p-classer__actions { display:flex; justify-content:flex-end; gap:8px; }
.p-classer .p-choix__liste { top:auto; bottom:calc(100% + 6px); }
.p-composer { display:grid; gap:8px; padding:12px 16px 14px; border-top:1px solid var(--filet); }
.p-rapides { display:flex; flex-wrap:wrap; gap:6px; }
.p-rapides button { height:30px; padding:0 11px; border:1px solid var(--ligne); border-radius:99px; background:#fff; color:var(--encre); font-size:13px; font-weight:600; }
.p-rapides button:hover { border-color:var(--encre); }
.p-composer__ligne { display:flex; align-items:flex-end; gap:8px; }
.p-composer textarea { min-height:42px; max-height:140px; flex:1; padding:10px 12px; border:1px solid var(--ligne); border-radius:10px; color:var(--encre); font-size:15px; line-height:1.4; resize:none; field-sizing:content; }
.p-composer textarea:focus { border-color:var(--bleu); outline:none; box-shadow:0 0 0 3px rgb(61 87 216 / .16); }
.p-joindre { display:grid; width:42px; height:42px; place-items:center; border:1px solid var(--ligne); border-radius:10px; background:#fff; color:var(--gris); }
.p-joindre:hover { border-color:var(--encre); color:var(--encre); }
.p-dossier-lie { display:flex; min-height:0; flex-direction:column; gap:12px; padding:18px; overflow:auto; align-self:start; }
.p-dossier-lie > header { display:flex; align-items:center; gap:10px; }
.p-dossier-lie > header svg { color:var(--gris); }
.p-dossier-lie h2 { margin:0; font:800 22px var(--titre); }
.p-dossier-lie__periode { margin:0; font:800 30px/1 var(--titre); }
.p-dossier-lie > footer { display:grid; gap:8px; }
.p-circuit { display:grid; gap:0; margin:0; padding:0; list-style:none; }
.p-circuit li { position:relative; display:flex; align-items:center; gap:10px; padding:6px 0 6px 2px; color:var(--gris); font-size:14px; }
.p-circuit li i { position:relative; width:12px; height:12px; flex:none; border:2px solid var(--ligne); border-radius:50%; background:#fff; }
.p-circuit li:not(:last-child) i::after { content:""; position:absolute; top:10px; left:3px; width:2px; height:22px; background:var(--ligne); }
.p-circuit li.is-fait { color:var(--encre); } .p-circuit li.is-fait i { border-color:var(--vert); background:var(--vert); }
.p-circuit li.is-ici { color:var(--encre); font-weight:700; } .p-circuit li.is-ici i { border-color:var(--bleu); background:var(--bleu); box-shadow:0 0 0 4px var(--bleu-pale); }
.p-mini-taches li { display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:8px 0; border-bottom:1px solid var(--filet); font-size:14px; }
.p-mini-taches li:last-child { border-bottom:0; }
.p-annonce { position:fixed; right:18px; bottom:64px; z-index:70; display:flex; align-items:center; gap:10px; padding:12px 18px; border-radius:12px; background:#fff; color:var(--encre); font-weight:600; box-shadow:0 16px 36px rgb(0 0 0 / .4); animation:p-donne .25s var(--courbe); }
.p-annonce svg { color:var(--vert); }

@media (min-width:1024px) and (min-height:680px) {
  .p-page.is-fixe { display:flex; height:100vh; flex-direction:column; overflow:hidden; padding-bottom:64px; } /* 64 px : place de la barre de démonstration */
  .p-page.is-fixe .p-tete { margin-top:14px; }
  .p-page.is-fixe .p-tete h1 { font-size:46px; }
  .p-page.is-fixe .p-messagerie { min-height:0; flex:1; }
  .p-page.is-fixe .p-dossier-lie { max-height:100%; }
}
@media (prefers-reduced-motion:reduce) { .p-racine *, .p-racine *::before, .p-racine *::after { animation:none !important; transition:none !important; } }
@media (max-width:1280px) { .p-messagerie { grid-template-columns:290px minmax(0,1fr); } .p-messagerie:not(.is-client) .p-dossier-lie { display:none; } }
@media (max-width:1180px) { .p-grille-fiche { grid-template-columns:minmax(0,1fr); } }
@media (max-width:1023px) {
  .p-table { display:none; }
  .p-fiches { display:grid; }
  .p-fiches button { display:grid; width:100%; grid-template-columns:minmax(0,1fr) auto; gap:4px 10px; padding:13px 16px; border:0; border-bottom:1px solid var(--filet); background:none; text-align:left; }
  .p-fiches li:last-child button { border-bottom:0; }
  .p-fiches small { grid-column:1 / -1; color:var(--gris); font-size:13px; }
  .p-recherche, .p-barre__droite { margin-left:0; }
  .p-messagerie, .p-messagerie.is-client { grid-template-columns:minmax(0,1fr); }
  .p-messagerie.is-liste .p-conversation { display:none; }
  .p-messagerie.is-fil .p-fils { display:none; }
  .p-messagerie.is-client.is-liste .p-conversation { display:flex; }
  .p-messagerie.is-client .p-retour-fil { display:none; }
  .p-retour-fil { display:grid; }
  .p-conversation { height:calc(100dvh - 200px); min-height:460px; }
}
@media (max-width:767px) {
  .p-page { padding:14px 12px 96px; }
  .p-coin__outils .p-pastille:not(:first-child) { display:none; }
  .p-tete { flex-wrap:wrap; align-items:flex-start; }
  .p-tete__actions { width:100%; }
  .p-tete__actions .p-b { flex:1; }
  .p-recherche input { width:100%; } .p-recherche { flex:1 1 100%; }
  .p-barre__droite { width:100%; } .p-barre__droite > * { flex:1 1 100%; } .p-choix__bouton { width:100%; justify-content:space-between; }
  .p-export { display:none; }
  .p-piles { width:100%; } .p-pile { flex:1; width:auto; }
  .p-infos, .p-champs { grid-template-columns:minmax(0,1fr); }
  .p-bloc { padding:16px; }
  .p-conversation__tete .p-etiquette { display:none; }
  .p-message { max-width:90%; }
  .p-composer__ligne .p-b { width:42px; padding:0; font-size:0; gap:0; }
}
`;

/* ---------------------------------------------------------------- Démonstration */
const ECRANS = [
  { id: "societes", lib: "Sociétés" },
  { id: "equipe", lib: "Équipe" },
  { id: "messagerie", lib: "Messagerie" },
];
function App() {
  const q = new URLSearchParams(location.search);
  const [ecran, setEcran] = useState(() => q.get("e") ?? "societes");
  const [role, setRole] = useState(() => q.get("r") ?? "admin");
  useEffect(() => {
    history.replaceState(null, "", `?e=${ecran}&r=${role}`);
  }, [ecran, role]);
  const [demo, setDemo] = useState(true);
  const b = (actif) => ({ height: 30, padding: "0 11px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer", font: "13px system-ui" });
  return (
    <div className="p-racine">
      <style>{css}</style>
      {ecran === "societes" ? <Societes key={`s${role}`} role={role === "client" ? "collab" : role} /> : ecran === "equipe" ? <Equipe key={`e${role}`} role={role} /> : <Messagerie key={`m${role}`} role={role} />}
      <nav aria-label="Démonstration" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 12, maxWidth: "calc(100vw - 24px)", zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .45)" }}>
        <button onClick={() => setDemo((v) => !v)} aria-expanded={demo} title={demo ? "Replier la démonstration" : "Ouvrir la démonstration"} style={b(false)}>{demo ? "×" : "Démo"}</button>
        {demo && ECRANS.map((x) => <button key={x.id} onClick={() => (setEcran(x.id), scrollTo(0, 0))} aria-current={ecran === x.id ? "page" : undefined} style={b(ecran === x.id)}>{x.lib}</button>)}
        {demo && (
          <>
            <span style={{ width: 1, background: "#444", margin: "4px 4px" }} />
            {Object.values(ROLES).filter((r) => ecran !== "societes" || r.id !== "client").map((r) => <button key={r.id} onClick={() => setRole(r.id)} aria-pressed={role === r.id} style={b(role === r.id)}>{r.lib}</button>)}
          </>
        )}
      </nav>
    </div>
  );
}

createRoot(document.getElementById("app")).render(<App />);
