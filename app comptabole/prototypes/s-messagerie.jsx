// Maquette (non livrée) : la Messagerie refaite de zéro, trois directions de STRUCTURE. Aucune ne reprend l'ancien écran
// (trois colonnes : liste des conversations à gauche, fil au centre, panneau « dossier lié » à droite).
// On garde seulement les informations (conversations directes avec l'équipe ou les clients, liées ou non à une société, groupes,
// non-lus, présence, dernière connexion, statut envoyé / lu, pièces jointes et leur classement dans le dossier, réactions) et les gestes
// (écrire, joindre une pièce, classer une pièce jointe, créer un groupe, ouvrir le dossier du client).
//   1. Le courrier : chaque conversation est une carte posée sur la table, celles qui attendent une réponse devant ;
//      la carte s'ouvre en grand, comme les cartes de visite et les badges.
//   2. Le fil : toutes les conversations dans un seul fil, jour par jour ; on répond sous le message, sans changer d'écran.
//   3. Le guichet : une conversation à la fois, en grand ; la file des personnes qui attendent passe en haut, « suivant » en un geste.
// Données de démonstration.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft, ArrowRight, Check, CheckCheck, ChevronDown, CircleHelp, FileText, FolderInput, FolderOpen, Inbox, MoreHorizontal, Paperclip,
  Plus, Search, Send, Users, X,
} from "lucide-react";

/* ---------------------------------------------------------------- Données */
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const ROLES = {
  admin: { id: "admin", nom: "Mohamed Ayedi", ini: "MA", lib: "Administrateur" },
  collab: { id: "collab", nom: "Ines Ben Ali", ini: "IB", lib: "Collaboratrice" },
};
const SOC = { atl: "Atlas Conseil SARL", cdg: "Carthage Digital", mdt: "Medina Textile", shx: "Sahara Export" };
const SOC_CODE = { atl: "ATL", cdg: "CDG", mdt: "MDT", shx: "SHX" };
const TEINTE = { client: "#D8B878", equipe: "#7C93F7", groupe: "#2F7A55" };
const CONV0 = [
  { id: "kh", type: "client", nom: "Karim Haddad", ini: "KH", qui: "Responsable chez Atlas Conseil", soc: "atl", enLigne: true, vu: "en ligne",
    msgs: [
      { de: "me", t: "Bonjour Karim, il nous manque les relevés bancaires de novembre pour clôturer le mois.", h: "hier 16:40", jour: "Hier", lu: true },
      { de: "lui", t: "Bonjour, je vous les envoie ce matin.", h: "09:12", jour: "Aujourd'hui" },
      { de: "lui", t: "Voici le relevé BIAT. Celui de l'Attijari suit dans la journée.", h: "09:14", jour: "Aujourd'hui", piece: { nom: "Releve_BIAT_novembre.pdf", taille: "412 Ko" } },
    ] },
  { id: "grp", type: "groupe", nom: "Paie de décembre", ini: "PD", qui: "Groupe : Ines, Leila, Youssef et vous", enLigne: false,
    msgs: [
      { de: "Leila Mansour", t: "Les variables de paie de Djerba Évasion sont arrivées.", h: "08:30", jour: "Aujourd'hui" },
      { de: "Youssef Karray", t: "Sahara Export n'a toujours rien envoyé, je relance cet après-midi.", h: "10:05", jour: "Aujourd'hui", reaction: "👍 2" },
      { de: "Ines Ben Ali", t: "On boucle jeudi pour tout le monde ?", h: "10:22", jour: "Aujourd'hui" },
    ] },
  { id: "ib", type: "equipe", nom: "Ines Ben Ali", ini: "IB", qui: "Comptable", enLigne: true, vu: "en ligne",
    msgs: [
      { de: "lui", t: "Tu peux valider la collecte d'octobre de Medina Textile ? Tout est là.", h: "11:02", jour: "Aujourd'hui" },
    ] },
  { id: "ss", type: "client", nom: "Salma Saidi", ini: "SS", qui: "Responsable chez Medina Textile", soc: "mdt", enLigne: false, vu: "le 2 déc.",
    msgs: [
      { de: "lui", t: "Merci pour le bilan, tout est clair.", h: "2 déc. 15:20", jour: "Le 2 décembre" },
      { de: "me", t: "Avec plaisir. Bonne fin d'année !", h: "2 déc. 15:31", jour: "Le 2 décembre", lu: true },
    ] },
  { id: "hm", type: "client", nom: "Hatem Mejri", ini: "HM", qui: "Responsable chez Carthage Digital", soc: "cdg", enLigne: false, vu: "hier",
    msgs: [
      { de: "me", t: "Les factures fournisseurs de novembre sont bien reçues, merci.", h: "hier 11:15", jour: "Hier", lu: false },
    ] },
  { id: "yk", type: "equipe", nom: "Youssef Karray", ini: "YK", qui: "Comptable", enLigne: false, vu: "hier à 18 h",
    msgs: [
      { de: "lui", t: "J'ai déposé l'état de rapprochement de SHX.", h: "hier 17:58", jour: "Hier" },
      { de: "me", t: "Parfait, je regarde demain matin.", h: "hier 18:03", jour: "Hier", lu: true },
    ] },
];
const nonLus = (c) => {
  let n = 0;
  for (let i = c.msgs.length - 1; i >= 0 && c.msgs[i].de !== "me"; i--) if (c.msgs[i].jour === "Aujourd'hui" || c.lu === false) n++;
  return c.attente === false ? 0 : n;
};
const dernier = (c) => c.msgs[c.msgs.length - 1];
const attendReponse = (c) => dernier(c).de !== "me";

function useMessagerie() {
  const [convs, setConvs] = useState(() => CONV0.map((c) => ({ ...c, nl: nonLus(c) })));
  const lire = (id) => setConvs((l) => l.map((c) => (c.id === id ? { ...c, nl: 0 } : c)));
  const ecrire = (id, t, piece) => setConvs((l) => l.map((c) => (c.id === id ? { ...c, nl: 0, msgs: [...c.msgs, { de: "me", t, h: "à l'instant", jour: "Aujourd'hui", lu: false, piece }] } : c)));
  return { convs, lire, ecrire };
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



const Visage = ({ c, petit }) => (
  <span className={`s-visage ${petit ? "is-petit" : ""}`} style={{ "--teinte": TEINTE[c.type] }} aria-hidden="true">
    {c.type === "groupe" ? <Users /> : c.ini}{c.enLigne && <i className="s-present" />}
  </span>
);

/** Une pièce jointe : un papier agrafé au message, qu'on classe dans le dossier du client. */
function Piece({ piece, soc, onAnnonce }) {
  const [classee, setClassee] = useState(false);
  return (
    <span className="s-piece">
      <FileText aria-hidden="true" />
      <span><b>{piece.nom}</b><small>{piece.taille}</small></span>
      {soc && (classee ? <em><Check aria-hidden="true" />Classée</em> : <button type="button" className="q-lien" onClick={() => (setClassee(true), onAnnonce(`Classée dans le dossier ${SOC_CODE[soc]}, Banque`))}><FolderInput aria-hidden="true" />Classer dans le dossier</button>)}
    </span>
  );
}

/** Les messages d'une conversation et la ligne pour répondre. */
function Fil({ c, ecrire, onAnnonce, sombre, autoFocus }) {
  const [t, setT] = useState("");
  const [piece, setPiece] = useState(null);
  const bas = useRef(null);
  useEffect(() => bas.current?.scrollIntoView({ block: "nearest" }), [c.msgs.length]);
  const envoyer = (e) => {
    e.preventDefault();
    if (!t.trim() && !piece) return;
    ecrire(c.id, t.trim(), piece);
    setT(""), setPiece(null);
  };
  let jour = null;
  return (
    <div className={`s-fil ${sombre ? "is-sombre" : ""}`}>
      <ol className="s-fil__messages">
        {c.msgs.map((m, i) => {
          const sep = m.jour !== jour ? (jour = m.jour) : null;
          const moi = m.de === "me";
          return (
            <li key={i} className={moi ? "is-moi" : ""}>
              {sep && <span className="s-jour">{sep}</span>}
              <div className="s-bulle">
                {c.type === "groupe" && !moi && <b className="s-bulle__auteur">{m.de}</b>}
                {m.t && <p>{m.t}</p>}
                {m.piece && <Piece piece={m.piece} soc={c.soc} onAnnonce={onAnnonce} />}
                <small>{m.h}{moi && (m.lu ? <><CheckCheck aria-hidden="true" /> Lu</> : <><Check aria-hidden="true" /> Envoyé</>)}{m.reaction && <span className="s-reaction">{m.reaction}</span>}</small>
              </div>
            </li>
          );
        })}
      </ol>
      <span ref={bas} />
      <form className="s-ecrire" onSubmit={envoyer}>
        {piece && <span className="s-ecrire__piece"><FileText aria-hidden="true" />{piece.nom}<button type="button" onClick={() => setPiece(null)} aria-label="Retirer la pièce"><X aria-hidden="true" /></button></span>}
        <div className="s-ecrire__ligne">
          <button type="button" className="s-ecrire__joindre" aria-label="Joindre une pièce" onClick={() => setPiece({ nom: "Lettre_de_relance.pdf", taille: "88 Ko" })}><Paperclip aria-hidden="true" /></button>
          <label className="sr-only" htmlFor={`ecrire-${c.id}`}>Écrire à {c.nom}</label>
          <textarea id={`ecrire-${c.id}`} rows={1} value={t} autoFocus={autoFocus} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && envoyer(e)} placeholder={`Écrire à ${c.type === "groupe" ? "tout le groupe" : c.nom.split(" ")[0]}…`} />
          <button type="submit" className="s-ecrire__envoyer" disabled={!t.trim() && !piece}><Send aria-hidden="true" />Envoyer</button>
        </div>
      </form>
    </div>
  );
}

const enTete = (c) => (c.type === "groupe" ? c.qui : `${c.qui}, ${c.enLigne ? "en ligne" : `vu ${c.vu}`}`);

/* ================================================================ 1. Le courrier */
function Courrier({ role }) {
  const { convs, lire, ecrire } = useMessagerie();
  const [ouvert, setOuvert] = useState(null);
  const [q, setQ] = useState("");
  const [annonce, setAnnonce] = useState("");
  const trouve = (c) => !q || norm(`${c.nom} ${c.qui} ${c.msgs.map((m) => m.t).join(" ")}`).includes(norm(q));
  const liste = convs.filter(trouve);
  const aRepondre = liste.filter(attendReponse);
  const reste = liste.filter((c) => !attendReponse(c));
  const choisi = convs.find((c) => c.id === ouvert);
  const total = convs.reduce((n, c) => n + c.nl, 0);
  const ouvrir = (id) => (setOuvert(id), lire(id));
  const carte = (c, k) => {
    const m = dernier(c);
    return (
      <li key={c.id} style={{ "--k": k, "--teinte": TEINTE[c.type] }}>
        <button type="button" className={`s-lettre ${c.nl ? "is-nouveau" : ""}`} onClick={() => ouvrir(c.id)}>
          <span className="s-lettre__tete">
            <Visage c={c} />
            <span className="s-lettre__qui"><b>{c.nom}</b><small>{c.type === "groupe" ? "Groupe" : c.soc ? SOC_CODE[c.soc] : "Équipe"}{c.type !== "groupe" && (c.enLigne ? ", en ligne" : `, vu ${c.vu}`)}</small></span>
            {c.nl > 0 && <span className="s-compte" aria-label={`${c.nl} non lus`}>{c.nl}</span>}
          </span>
          <span className="s-lettre__texte">{m.de === "me" ? "Vous : " : c.type === "groupe" ? `${m.de.split(" ")[0]} : ` : ""}{m.t || m.piece?.nom}</span>
          <span className="s-lettre__pied">
            {m.piece && <span className="s-trombone"><Paperclip aria-hidden="true" />1 pièce</span>}
            <span>{m.h}</span>
            {m.de === "me" && <span>{m.lu ? "Lu" : "Pas encore lu"}</span>}
          </span>
        </button>
      </li>
    );
  };
  return (
    <div className="q-page">
      <Coin role={role} />
      <header className="q-tete">
        <div>
          <h1>Le courrier</h1>
          <p>{total ? `${pluriel(total, "message non lu", "messages non lus")}, ${pluriel(aRepondre.length, "conversation attend", "conversations attendent")} votre réponse.` : "Tout est lu."}</p>
        </div>
        <label className="q-trouver"><Search aria-hidden="true" /><span className="sr-only">Chercher dans le courrier</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher une personne, un mot" /></label>
      </header>
      {aRepondre.length > 0 && (
        <section className="q-rang" aria-labelledby="c-repondre">
          <h2 id="c-repondre">À répondre <span>Le dernier mot est à l'autre.</span></h2>
          <ul className="s-lettres">{aRepondre.map(carte)}</ul>
        </section>
      )}
      <section className="q-rang" aria-labelledby="c-reste">
        <h2 id="c-reste">Vous avez répondu <span>{pluriel(reste.length, "conversation")}</span></h2>
        <ul className="s-lettres">
          <li><button type="button" className="s-lettre is-vierge"><Plus aria-hidden="true" /><b>Nouvelle conversation</b><small>À une personne de l'équipe, à un client, ou à un groupe</small></button></li>
          {reste.map(carte)}
        </ul>
      </section>
      {choisi && <GrandeLettre c={choisi} ecrire={ecrire} onFermer={() => setOuvert(null)} onAnnonce={setAnnonce} />}
      <Annonce texte={annonce} onFin={() => setAnnonce("")} />
    </div>
  );
}

function GrandeLettre({ c, ecrire, onFermer, onAnnonce }) {
  useEffect(() => {
    const f = (e) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [onFermer]);
  return (
    <div className="q-voile" onClick={onFermer}>
      <div className="q-grande s-grande" role="dialog" aria-modal="true" aria-label={c.nom} style={{ "--teinte": TEINTE[c.type] }} onClick={(e) => e.stopPropagation()}>
        <header className="s-grande__tete">
          <Visage c={c} />
          <div><h2>{c.nom}</h2><small>{enTete(c)}</small></div>
          {c.soc && <a className="s-etiquette" href="#dossier"><FolderOpen aria-hidden="true" />Dossier {SOC_CODE[c.soc]}</a>}
          <button type="button" className="q-fermer" onClick={onFermer} aria-label="Reposer la conversation"><X aria-hidden="true" /></button>
        </header>
        <Fil c={c} ecrire={ecrire} onAnnonce={onAnnonce} autoFocus />
      </div>
    </div>
  );
}

/* ================================================================ 2. Le fil */
function FilUnique({ role }) {
  const { convs, ecrire, lire } = useMessagerie();
  const [qui, setQui] = useState("tous");
  const [repondre, setRepondre] = useState(null);
  const [annonce, setAnnonce] = useState("");
  const ordreJour = ["Aujourd'hui", "Hier", "Le 2 décembre"];
  const tous = useMemo(() => convs.filter((c) => qui === "tous" || (qui === "attente" ? attendReponse(c) : c.type === qui)).flatMap((c) => c.msgs.map((m, i) => ({ ...m, c, i }))), [convs, qui]);
  const jours = ordreJour.map((j) => [j, tous.filter((m) => m.jour === j).sort((a, b) => (b.h.match(/\d\d:\d\d|instant/)?.[0] ?? "").replace("instant", "99:99").localeCompare((a.h.match(/\d\d:\d\d|instant/)?.[0] ?? "").replace("instant", "99:99")))]).filter(([, l]) => l.length);
  const FILTRES = [["tous", "Tout"], ["attente", "À répondre"], ["client", "Clients"], ["equipe", "Équipe"], ["groupe", "Groupes"]];
  return (
    <div className="q-page">
      <Coin role={role} />
      <header className="q-tete">
        <div>
          <h1>Le fil du cabinet</h1>
          <p>Tous les messages, du plus récent au plus ancien, quelle que soit la conversation. Répondez sous le message ; le fil reste sous vos yeux.</p>
        </div>
        <button type="button" className="q-b is-clair"><Plus aria-hidden="true" />Écrire à quelqu'un</button>
      </header>
      <div className="s-filtres" role="radiogroup" aria-label="Afficher">
        {FILTRES.map(([id, lib]) => <button key={id} type="button" role="radio" aria-checked={qui === id} onClick={() => setQui(id)}>{lib}</button>)}
      </div>
      <div className="s-journee">
        {jours.map(([j, l]) => (
          <section key={j} aria-labelledby={`j-${j}`}>
            <h2 id={`j-${j}`} className="s-journee__jour">{j}</h2>
            <ol>
              {l.map((m) => {
                const moi = m.de === "me";
                const ouvert = repondre === `${m.c.id}-${m.i}`;
                const derniereDeLaConv = m.i === m.c.msgs.length - 1;
                return (
                  <li key={`${m.c.id}-${m.i}`} className={`s-entree ${moi ? "is-moi" : ""}`} style={{ "--teinte": TEINTE[m.c.type] }}>
                    <span className="s-entree__heure">{m.h.replace(/^(hier|\d+ déc\.) /, "")}</span>
                    <article className="s-entree__carte">
                      <header>
                        <Visage c={m.c} petit />
                        <b>{moi ? "Vous" : m.c.type === "groupe" ? m.de : m.c.nom}</b>
                        <span className="s-entree__ou">{moi ? `à ${m.c.nom}` : m.c.type === "groupe" ? `dans ${m.c.nom}` : m.c.soc ? SOC[m.c.soc] : "Équipe"}</span>
                        {moi && <small>{m.lu ? "Lu" : "Envoyé"}</small>}
                        {!moi && derniereDeLaConv && m.c.nl > 0 && <span className="s-neuf">Non lu</span>}
                      </header>
                      {m.t && <p>{m.t}</p>}
                      {m.piece && <Piece piece={m.piece} soc={m.c.soc} onAnnonce={setAnnonce} />}
                      {m.reaction && <span className="s-reaction">{m.reaction}</span>}
                      {derniereDeLaConv && (
                        ouvert ? (
                          <div className="s-entree__reponse"><Fil c={{ ...m.c, msgs: [] }} ecrire={(id, t, p) => (ecrire(id, t, p), setRepondre(null))} onAnnonce={setAnnonce} autoFocus /></div>
                        ) : (
                          <button type="button" className="q-lien" onClick={() => (setRepondre(`${m.c.id}-${m.i}`), lire(m.c.id))}>{moi ? "Ajouter un mot" : "Répondre"}</button>
                        )
                      )}
                    </article>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
      <Annonce texte={annonce} onFin={() => setAnnonce("")} />
    </div>
  );
}

/* ================================================================ 3. Le guichet */
function Guichet({ role }) {
  const { convs, lire, ecrire } = useMessagerie();
  const file = convs.filter(attendReponse);
  const [id, setId] = useState(() => file[0]?.id ?? convs[0].id);
  const [tous, setTous] = useState(false);
  const [annonce, setAnnonce] = useState("");
  useEffect(() => {
    lire(id);
  }, [id]);
  const c = convs.find((x) => x.id === id);
  const suivant = file.find((x) => x.id !== id && x.nl > 0) ?? file.find((x) => x.id !== id);
  const montres = tous ? convs : file.some((x) => x.id === id) ? file : [c, ...file];
  return (
    <div className="q-page s-guichet-page">
      <Coin role={role} />
      <div className="s-file" aria-label="Qui attend">
        <span className="s-file__titre">{file.length ? `${pluriel(file.length, "personne attend", "personnes attendent")}` : "Personne n'attend"}</span>
        <ol>
          {montres.map((x) => (
            <li key={x.id}>
              <button type="button" className="s-ticket" aria-current={x.id === id ? "true" : undefined} onClick={() => setId(x.id)} style={{ "--teinte": TEINTE[x.type] }}>
                <Visage c={x} petit />
                <span><b>{x.nom.split(" ")[0]}</b><small>{x.type === "groupe" ? "Groupe" : x.soc ? SOC_CODE[x.soc] : "Équipe"}</small></span>
                {x.nl > 0 && <span className="s-compte">{x.nl}</span>}
              </button>
            </li>
          ))}
        </ol>
        <button type="button" className="s-file__tous" aria-expanded={tous} onClick={() => setTous((v) => !v)}>{tous ? "Seulement ceux qui attendent" : `Toutes les conversations (${convs.length})`}<ChevronDown aria-hidden="true" /></button>
      </div>
      <section className="s-guichet" aria-labelledby="g-nom" style={{ "--teinte": TEINTE[c.type] }}>
        <header className="s-guichet__tete">
          <Visage c={c} />
          <div><h1 id="g-nom">{c.nom}</h1><p>{enTete(c)}</p></div>
          {c.soc && <a className="s-etiquette is-grande" href="#dossier"><FolderOpen aria-hidden="true" /><span><small>Dossier client</small>{SOC[c.soc]}</span></a>}
          {suivant && <button type="button" className="q-b is-clair" onClick={() => setId(suivant.id)}>Suivant : {suivant.nom.split(" ")[0]}<ArrowRight aria-hidden="true" /></button>}
        </header>
        <Fil key={c.id} c={c} ecrire={ecrire} onAnnonce={setAnnonce} sombre autoFocus />
      </section>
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

.s-visage { position:relative; display:grid; width:44px; height:44px; flex:none; place-items:center; border-radius:13px; background:var(--teinte); color:#fff; font:800 19px var(--titre); }
.s-visage svg { width:20px; height:20px; }
.s-visage.is-petit { width:30px; height:30px; border-radius:9px; font-size:14px; } .s-visage.is-petit svg { width:15px; height:15px; }
.s-present { position:absolute; right:-3px; bottom:-3px; width:12px; height:12px; border:2px solid #fff; border-radius:50%; background:#2FA36B; }
.s-compte { display:grid; min-width:24px; height:24px; padding:0 7px; place-items:center; border-radius:99px; background:var(--vif); color:#10131A; font-size:13px; font-weight:800; }
.s-reaction { display:inline-block; margin-left:8px; padding:0 7px; border-radius:99px; background:#EEF0F3; color:var(--encre); font-size:12px; }

/* fil commun */
.s-fil { display:flex; min-height:0; flex:1; flex-direction:column; }
.s-fil__messages { display:grid; align-content:start; gap:6px; margin:0; padding:6px 24px 10px; overflow:auto; list-style:none; flex:1; }
.s-fil__messages li { display:grid; align-content:start; justify-items:start; }
.s-fil__messages li.is-moi { justify-items:end; }
.s-jour { display:block; width:max-content; white-space:nowrap; justify-self:center; height:auto; min-height:0; margin:12px 0 6px; padding:2px 12px; line-height:1.5; border-radius:99px; background:var(--kraft); color:#3B2A12; font-size:12.5px; font-weight:700; }
.s-bulle { display:grid; gap:6px; max-width:min(560px, 86%); padding:10px 14px; border-radius:14px 14px 14px 4px; background:#F1F3F5; color:var(--encre); }
.is-moi .s-bulle { border-radius:14px 14px 4px 14px; background:var(--encre); color:#fff; }
.s-bulle p { margin:0; line-height:1.45; white-space:pre-wrap; }
.s-bulle__auteur { color:var(--gris); font-size:12.5px; }
.s-bulle small { display:flex; align-items:center; gap:4px; color:var(--gris); font-size:12px; }
.is-moi .s-bulle small { justify-content:flex-end; color:#B9C2CE; } .s-bulle small svg { width:14px; height:14px; }
.s-piece { display:flex; flex-wrap:wrap; align-items:center; gap:8px 10px; padding:9px 12px; border:1px solid var(--ligne); border-radius:10px; background:#fff; color:var(--encre); transform:rotate(-.6deg); box-shadow:2px 2px 0 var(--kraft); }
.s-piece > svg { color:var(--rouge); } .s-piece > span { display:grid; } .s-piece small { color:var(--gris); font-size:12px; }
.s-piece em { display:inline-flex; align-items:center; gap:4px; color:var(--vert); font-size:13px; font-style:normal; font-weight:600; }
.s-ecrire { display:grid; gap:8px; padding:12px 18px 16px; border-top:1px solid var(--filet); }
.s-ecrire__ligne { display:flex; align-items:flex-end; gap:8px; }
.s-ecrire textarea { min-height:44px; max-height:140px; flex:1; padding:11px 14px; border:1px solid var(--ligne); border-radius:12px; color:var(--encre); font:inherit; resize:none; field-sizing:content; outline:none; }
.s-ecrire textarea:focus { border-color:var(--bleu); box-shadow:0 0 0 3px rgb(61 87 216 / .16); }
.s-ecrire__joindre { display:grid; width:44px; height:44px; flex:none; place-items:center; border:1px solid var(--ligne); border-radius:12px; background:#fff; color:#3A4551; }
.s-ecrire__envoyer { display:inline-flex; height:44px; align-items:center; gap:8px; padding:0 16px; border:0; border-radius:12px; background:var(--encre); color:#fff; font-weight:700; }
.s-ecrire__envoyer:disabled { opacity:.4; }
.s-ecrire__piece { display:inline-flex; align-items:center; gap:8px; justify-self:start; padding:4px 6px 4px 10px; border-radius:8px; background:#EEF0F3; color:var(--encre); font-size:13px; }
.s-ecrire__piece button { display:grid; padding:2px; border:0; background:none; }
.s-ecrire__piece svg { width:14px; height:14px; }
.s-fil.is-sombre .s-ecrire { border-color:var(--trait); }
.s-fil.is-sombre .s-ecrire textarea, .s-fil.is-sombre .s-ecrire__joindre { border-color:var(--trait); background:var(--profond); color:var(--clair); }
.s-fil.is-sombre .s-ecrire__envoyer { background:var(--clair); color:var(--encre); }
.s-fil.is-sombre .s-bulle { background:#fff; }
.s-fil.is-sombre .is-moi .s-bulle { background:var(--vif); color:#10131A; } .s-fil.is-sombre .is-moi .s-bulle small { color:#2C3550; }
.s-etiquette { display:inline-flex; align-items:center; gap:7px; padding:6px 12px; border-radius:8px; background:var(--kraft); color:#3B2A12; font-size:13.5px; font-weight:700; text-decoration:none; transform:rotate(-1.5deg); }
.s-etiquette svg { width:16px; height:16px; }

/* ---------- 1. Le courrier ---------- */
.s-lettres { display:grid; grid-template-columns:repeat(auto-fill, minmax(290px, 1fr)); gap:16px; margin:0; padding:0; list-style:none; }
.s-lettre { position:relative; display:flex; width:100%; height:100%; min-height:176px; flex-direction:column; gap:10px; padding:16px 18px 14px; overflow:hidden; border:0; border-radius:14px; background:#fff; color:var(--encre); text-align:left; box-shadow:var(--ombre); transition:transform .22s var(--courbe); animation:q-pose .4s var(--courbe) both; animation-delay:calc(var(--k, 0) * 35ms); }
.s-lettre::before { content:""; position:absolute; inset:0 0 auto 0; height:6px; background:var(--teinte); }
.s-lettre:hover { transform:translateY(-4px) rotate(-.5deg); }
.s-lettre.is-nouveau { box-shadow:0 0 0 3px var(--vif), var(--ombre); }
.s-lettre__tete { display:flex; align-items:center; gap:12px; }
.s-lettre__qui { display:grid; min-width:0; flex:1; } .s-lettre__qui b { font:800 22px/1.05 var(--titre); } .s-lettre__qui small { color:var(--gris); font-size:12.5px; }
.s-lettre__texte { display:-webkit-box; overflow:hidden; color:#3A4551; line-height:1.45; -webkit-line-clamp:3; -webkit-box-orient:vertical; }
.is-nouveau .s-lettre__texte { color:var(--encre); font-weight:600; }
.s-lettre__pied { display:flex; flex-wrap:wrap; gap:6px 14px; margin-top:auto; padding-top:8px; border-top:1px dashed var(--ligne); color:var(--gris); font-size:12.5px; }
.s-trombone { display:inline-flex; align-items:center; gap:4px; color:var(--encre); font-weight:600; } .s-trombone svg { width:13px; height:13px; }
.s-lettre.is-vierge { align-items:center; justify-content:center; border:2px dashed var(--trait); background:none; color:var(--texte); text-align:center; box-shadow:none; }
.s-lettre.is-vierge::before { display:none; } .s-lettre.is-vierge svg { width:28px; height:28px; color:var(--vif); }
.s-lettre.is-vierge b { font:800 24px var(--titre); } .s-lettre.is-vierge small { color:var(--doux); }
.s-grande { display:flex; width:min(760px, 100%); height:min(680px, calc(100vh - 60px)); flex-direction:column; }
.s-grande__tete { display:flex; align-items:center; gap:14px; padding:18px 18px 14px 24px; border-bottom:1px solid var(--filet); }
.s-grande__tete > div { display:grid; min-width:0; flex:1; } .s-grande__tete h2 { margin:0; font:800 32px/1 var(--titre); } .s-grande__tete small { color:var(--gris); }

/* ---------- 2. Le fil ---------- */
.s-filtres { display:flex; flex-wrap:wrap; gap:6px; margin-top:24px; }
.s-filtres button { height:36px; padding:0 15px; border:1px solid var(--trait); border-radius:99px; background:none; color:var(--texte); font-weight:600; }
.s-filtres button[aria-checked="true"] { border-color:var(--clair); background:var(--clair); color:var(--encre); }
.s-journee { display:grid; gap:20px; max-width:880px; margin-top:24px; }
.s-journee__jour { position:sticky; top:0; z-index:2; margin:0 0 10px; padding:8px 0; background:var(--tapis); color:var(--kraft); font:800 28px var(--titre); }
.s-journee ol { display:grid; gap:10px; margin:0; padding:0 0 0 20px; border-left:2px solid var(--trait); list-style:none; }
.s-entree { position:relative; display:grid; grid-template-columns:64px minmax(0,1fr); gap:12px; }
.s-entree::before { content:""; position:absolute; top:18px; left:-27px; width:12px; height:12px; border:2px solid var(--tapis); border-radius:50%; background:var(--teinte); }
.s-entree__heure { padding-top:14px; color:var(--doux); font-size:13px; font-variant-numeric:tabular-nums; }
.s-entree__carte { display:grid; gap:8px; justify-items:start; padding:12px 16px; border-radius:14px; background:#fff; color:var(--encre); box-shadow:var(--ombre); }
.is-moi .s-entree__carte { background:#E9EDFB; }
.s-entree__carte header { display:flex; flex-wrap:wrap; align-items:center; gap:8px 10px; width:100%; }
.s-entree__carte header b { font-size:15px; } .s-entree__ou { color:var(--gris); font-size:13px; }
.s-entree__carte header small { margin-left:auto; color:var(--gris); font-size:12.5px; }
.s-neuf { margin-left:auto; padding:1px 8px; border-radius:6px; background:var(--vif); color:#10131A; font-size:12px; font-weight:700; }
.s-entree__carte p { margin:0; line-height:1.5; }
.s-entree__reponse { width:100%; border:1px solid var(--ligne); border-radius:12px; background:#fff; animation:q-deroule .22s var(--courbe) both; }
.s-entree__reponse .s-fil__messages { display:none; } .s-entree__reponse .s-ecrire { border:0; padding:10px; }

/* ---------- 3. Le guichet ---------- */
.s-guichet-page { display:flex; min-height:100vh; flex-direction:column; }
.s-file { display:flex; flex-wrap:wrap; align-items:center; gap:10px 14px; margin-top:20px; }
.s-file__titre { color:var(--kraft); font:800 22px var(--titre); }
.s-file ol { display:flex; flex-wrap:wrap; gap:8px; margin:0; padding:0; list-style:none; }
.s-ticket { position:relative; display:flex; align-items:center; gap:9px; padding:6px 12px 6px 6px; border:1px solid var(--trait); border-radius:12px; background:rgb(255 255 255 / .04); color:var(--clair); text-align:left; }
.s-ticket span:not(.s-visage):not(.s-compte) { display:grid; } .s-ticket b { font-size:14px; } .s-ticket small { color:var(--doux); font-size:12px; }
.s-ticket[aria-current="true"] { border-color:var(--clair); background:var(--clair); color:var(--encre); } .s-ticket[aria-current="true"] small { color:var(--gris); }
.s-ticket .s-present { border-color:var(--tapis); }
.s-file__tous { display:inline-flex; align-items:center; gap:6px; margin-left:auto; border:0; background:none; color:var(--doux); font-weight:600; }
.s-file__tous svg { width:16px; height:16px; transition:transform .2s; } .s-file__tous[aria-expanded="true"] svg { transform:rotate(180deg); }
.s-guichet { display:flex; min-height:560px; flex:1; flex-direction:column; margin:18px 0 70px; border:1px solid var(--trait); border-radius:20px; background:rgb(255 255 255 / .025); }
.s-guichet__tete { display:flex; flex-wrap:wrap; align-items:center; gap:14px 18px; padding:20px 24px; border-bottom:1px solid var(--trait); }
.s-guichet__tete > div { display:grid; min-width:0; flex:1; }
.s-guichet__tete h1 { margin:0; color:var(--clair); font:800 clamp(34px, 4vw, 52px)/1 var(--titre); }
.s-guichet__tete p { margin:2px 0 0; color:var(--doux); }
.s-etiquette.is-grande { padding:8px 14px; } .s-etiquette.is-grande span { display:grid; } .s-etiquette.is-grande small { font-size:11.5px; font-weight:600; opacity:.75; }
.s-guichet .s-fil__messages { padding:10px 28px; }
.s-guichet .s-jour { background:var(--tapis-3); color:var(--texte); }

@media (max-width:767px) {
  .s-lettres { grid-template-columns:minmax(0,1fr); }
  .s-grande { height:calc(100vh - 24px); }
  .s-entree { grid-template-columns:minmax(0,1fr); } .s-entree__heure { display:none; }
  .s-fil__messages, .s-guichet .s-fil__messages { padding:6px 12px; }
  .s-ecrire__envoyer { padding:0 12px; font-size:0; gap:0; } .s-ecrire__envoyer svg { width:18px; height:18px; }
  .s-file ol { flex-wrap:nowrap; max-width:100%; overflow-x:auto; }
  .s-guichet__tete { padding:16px; }
}
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [
  { id: "1", lib: "1 · Le courrier" },
  { id: "2", lib: "2 · Le fil" },
  { id: "3", lib: "3 · Le guichet" },
];
function App() {
  const q = new URLSearchParams(location.search);
  const [d, setD] = useState(() => q.get("d") ?? "1");
  const [role, setRole] = useState(() => (ROLES[q.get("r")] ? q.get("r") : "admin"));
  useEffect(() => {
    history.replaceState(null, "", `?d=${d}&r=${role}`);
  }, [d, role]);
  const [demo, setDemo] = useState(true);
  const b = (actif) => ({ height: 30, padding: "0 11px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer", font: "13px system-ui" });
  return (
    <div className="q-racine">
      <style>{css}</style>
      {d === "1" ? <Courrier key={`1${role}`} role={role} /> : d === "2" ? <FilUnique key={`2${role}`} role={role} /> : <Guichet key={`3${role}`} role={role} />}
      <nav aria-label="Démonstration" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 12, maxWidth: "calc(100vw - 24px)", zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .45)" }}>
        <button onClick={() => setDemo((v) => !v)} aria-expanded={demo} title={demo ? "Replier la démonstration" : "Ouvrir la démonstration"} style={b(false)}>{demo ? "×" : "Démo"}</button>
        {demo && DIRECTIONS.map((x) => <button key={x.id} onClick={() => (setD(x.id), scrollTo(0, 0))} aria-current={d === x.id ? "page" : undefined} style={b(d === x.id)}>{x.lib}</button>)}
      </nav>
    </div>
  );
}

createRoot(document.getElementById("app")).render(<App />);
