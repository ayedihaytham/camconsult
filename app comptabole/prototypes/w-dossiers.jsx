// Maquette (non livrée) : les dossiers client (/dossiers, « le registre », et /dossiers/:societeId, « la case du client ») refaits de zéro
// sur la table (tapis encre, cartes blanches, Big Shoulders Display et Familjen Grotesk), comme Sociétés, Collectes et la Structuration.
// Rien de l'ancien casier : ni reliure cuir, ni colonne de petites cases, ni boîtes d'archives, ni tampons tournés, ni parapheur cuir.
// On garde seulement ce qui existe : par client, son état (en retard, à traiter, en cours, à jour), ses collectes ouvertes (chez le client,
// à valider, à corriger), le retard en jours, la prochaine échéance, ses tâches ouvertes, sa dernière activité ; sa fiche (adresse,
// téléphone, e-mail, code, RNE, TVA) ; ses sections (Collectes, Banque, États financiers, Stock, Apurement TVA, Fournisseurs, Devises,
// SWIFT, Chèques, Honoraires) ; ce que le cabinet doit faire (relancer, examiner, suivre) ; le calendrier de l'année des collectes.
//   1. Le bac de tri : les clients en quatre piles selon leur état ; le dossier ouvert est une grande feuille à onglets.
//   2. Le répertoire : un index alphabétique à gauche, le dossier à droite avec ses intercalaires ; on passe d'un client à l'autre sans revenir.
//   3. L'échéancier : les clients rangés par date de la prochaine chose attendue ; le dossier s'ouvre sur son année.
// Données de démonstration ; aucune requête. Aujourd'hui : 10 décembre 2026.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft, BarChart3, BookText, Boxes, Check, ChevronLeft, ChevronRight, CircleDollarSign, CircleHelp, ClipboardList, Coins, Eye,
  Inbox, Landmark, LayoutGrid, Mail, MapPin, MoreHorizontal, Percent, Phone, Plus, Search, Send, Truck, Undo2, BellRing,
} from "lucide-react";

/* ---------------------------------------------------------------- Données */
const AUJ = "2026-12-10";
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MOIS_LONGS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const jours = (a, b = AUJ) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const dateCourte = (iso) => `${+iso.slice(8, 10)} ${MOIS[+iso.slice(5, 7) - 1]}`;
const SECTIONS = [
  { cle: "vue", lib: "Vue d'ensemble", icone: LayoutGrid },
  { cle: "collectes", lib: "Collectes", icone: ClipboardList },
  { cle: "banque", lib: "Banque", icone: Landmark },
  { cle: "etats", lib: "États financiers", icone: BarChart3 },
  { cle: "stock", lib: "Stock", icone: Boxes },
  { cle: "apurement", lib: "Apurement TVA", icone: Percent },
  { cle: "fournisseurs", lib: "Fournisseurs", icone: Truck },
  { cle: "devises", lib: "Devises", icone: Coins },
  { cle: "swift", lib: "SWIFT", icone: Send },
  { cle: "cheques", lib: "Chèques", icone: BookText },
  { cle: "honoraires", lib: "Honoraires", icone: CircleDollarSign },
];
const PERSONNES = { MA: "Mohamed Ayedi", SB: "Sarra Ben Ali", YK: "Yassine Kefi", IH: "Ines Hamdi" };

// [nom, code, ville, ouvertes : [mois, statut, échéance, reçus, total, relance?], tâches : [titre, statut, qui], activité]
const BRUT = [
  ["Amilcar Conseil", "AMC", "Tunis", [[11, "brouillon", "2026-11-25", 3, 6, "2026-12-02"], [12, "brouillon", "2026-12-31", 0, 6]], [["Lettrage fournisseurs novembre", "en_cours", "SB"], ["Déclaration TVA novembre", "a_faire", "MA"]], "2026-12-09"],
  ["Olivier & Fils", "OLF", "Sfax", [[11, "transmis", "2026-12-05", 5, 5]], [["Valider la collecte de novembre", "a_faire", "MA"]], "2026-12-08"],
  ["Cabinet médical Ben Salem", "CBS", "Sousse", [[10, "a_corriger", "2026-11-20", 4, 5, "2026-11-28"], [11, "brouillon", "2026-12-15", 2, 5]], [["Relevés ATB manquants", "a_faire", "YK"]], "2026-12-03"],
  ["Carthage Négoce", "CTN", "Tunis", [[11, "transmis", "2026-12-12", 7, 7]], [], "2026-12-10"],
  ["Djerba Hôtellerie", "DJH", "Djerba", [[12, "brouillon", "2027-01-10", 1, 8]], [["Inventaire de fin d'année", "en_cours", "IH"]], "2026-12-06"],
  ["Atelier Kairouan", "AKR", "Kairouan", [], [], "2026-11-30"],
  ["Bizerte Marine", "BZM", "Bizerte", [[11, "brouillon", "2026-11-30", 1, 4, "2026-12-04"]], [], "2026-11-21"],
  ["Nabeul Céramique", "NBC", "Nabeul", [[11, "a_corriger", "2026-12-20", 6, 6]], [["Écarts de caisse à justifier", "a_faire", "SB"]], "2026-12-09"],
  ["Zitouna Pharma", "ZTP", "Tunis", [], [["Bilan 2026 : préparer le dossier", "a_faire", "MA"]], "2026-12-01"],
];

function donnees() {
  return BRUT.map(([nom, code, ville, ouv, tch, act], i) => {
    const id = code.toLowerCase();
    const collectes = [];
    const dernierOuvert = Math.min(...ouv.map((o) => o[0]), 12);
    for (let m = 1; m < dernierOuvert; m++) {
      if (i === 5 && m > 9) continue; // Atelier Kairouan : collectes trimestrielles, rien depuis septembre
      collectes.push({ id: `${id}-${m}`, mois: m - 1, statut: "valide", echeance: `2026-${String(m + 1 > 12 ? 12 : m + 1).padStart(2, "0")}-10`, recus: 6, total: 6 });
    }
    for (const [m, statut, echeance, recus, total, relance] of ouv) collectes.push({ id: `${id}-${m}`, mois: m - 1, statut, echeance, recus, total, relance });
    const ouvertes = collectes.filter((c) => c.statut !== "valide");
    const enRetard = ouvertes.filter((c) => ["brouillon", "a_corriger"].includes(c.statut) && jours(c.echeance) > 0);
    const taches = tch.map(([titre, statut, qui], k) => ({ id: `${id}-t${k}`, titre, statut, qui }));
    const retard = Math.max(0, ...enRetard.map((c) => jours(c.echeance)));
    const niveau = enRetard.length ? "retard" : ouvertes.some((c) => c.statut !== "brouillon") ? "action" : ouvertes.length || taches.length ? "suivi" : "calme";
    const prochaine = ouvertes.map((c) => c.echeance).sort()[0] ?? null;
    return {
      id, nom, code, ville, collectes, ouvertes, enRetard, taches, retard, niveau, prochaine, activite: act,
      adresse: `${12 + i * 7} rue de la République, ${ville}`, tel: `+216 7${i} 4${i}0 ${20 + i}${i}`, email: `compta@${id}.tn`,
      rne: `16${30 + i}${i}${i}7A`, tva: `${1400 + i * 37}${i}A/M/000`,
    };
  });
}
const NIVEAUX = {
  retard: { lib: "En retard", ton: "rouge" },
  action: { lib: "À traiter", ton: "bleu" },
  suivi: { lib: "En cours", ton: "ambre" },
  calme: { lib: "À jour", ton: "vert" },
};
const ORDRE = ["retard", "action", "suivi", "calme"];
const STADES = {
  brouillon: { lib: "Chez le client", ton: "ambre" },
  transmis: { lib: "À valider", ton: "bleu" },
  a_corriger: { lib: "À corriger", ton: "rouge" },
  valide: { lib: "Validée", ton: "vert" },
};
const libCollecte = (c) => `Collecte ${/^[aeiouy]/.test(MOIS_LONGS[c.mois]) ? "d'" : "de "}${MOIS_LONGS[c.mois]} 2026`;
const trier = (cs) => [...cs].sort((a, b) => ORDRE.indexOf(a.niveau) - ORDRE.indexOf(b.niveau) || b.retard - a.retard || (a.prochaine ?? "9").localeCompare(b.prochaine ?? "9"));
const sansAccent = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const pluriel = (n, un, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;

/** Ce que le cabinet doit faire pour un dossier, le plus urgent d'abord. */
function aFaire(d) {
  const l = [];
  for (const c of d.ouvertes) {
    const r = jours(c.echeance);
    if (["brouillon", "a_corriger"].includes(c.statut) && r > 0) l.push({ c, geste: "Relancer", raison: `${libCollecte(c)} : ${pluriel(r, "jour")} de retard${c.relance ? `, relancé le ${dateCourte(c.relance)}` : ""}`, rouge: true, poids: 1000 + r });
    else if (c.statut === "transmis") l.push({ c, geste: "Examiner", raison: `${libCollecte(c)} : transmise, ${c.recus} tableaux sur ${c.total}`, poids: 500 });
    else if (c.statut === "a_corriger") l.push({ c, geste: "Suivre", raison: `${libCollecte(c)} : renvoyée au client, échéance le ${dateCourte(c.echeance)}`, poids: 300 });
  }
  return l.sort((a, b) => b.poids - a.poids);
}
/** Ce qu'on dit d'un client en une ligne. */
function phraseDe(d) {
  if (d.niveau === "retard") return `${libCollecte(d.enRetard[0])} attendue depuis ${pluriel(d.retard, "jour")}`;
  const t = d.ouvertes.find((c) => c.statut === "transmis");
  if (t) return `${libCollecte(t)} transmise, à valider`;
  const k = d.ouvertes.find((c) => c.statut === "a_corriger");
  if (k) return `${libCollecte(k)} renvoyée pour correction`;
  if (d.ouvertes.length) return `${libCollecte(d.ouvertes[0])} chez le client, échéance le ${dateCourte(d.ouvertes[0].echeance)}`;
  if (d.taches.length) return pluriel(d.taches.length, "tâche ouverte", "tâches ouvertes");
  return "Rien d'attendu";
}

/* ---------------------------------------------------------------- Pièces communes */
function Coin() {
  return (
    <div className="q-coin">
      <a className="q-retour" href="./index.html"><ArrowLeft aria-hidden="true" />Accueil</a>
      <span className="q-coin__outils">
        <button type="button" className="q-pastille is-claire"><span className="q-point" aria-hidden="true" />Toutes les sociétés</button>
        <button type="button" className="q-pastille"><CircleHelp aria-hidden="true" />Aide</button>
        <button type="button" className="q-pastille"><Inbox aria-hidden="true" />Courrier <b>3</b></button>
        <span className="q-avatar" title="Mohamed Ayedi">MA</span>
      </span>
    </div>
  );
}
function Menu({ libelle, items, icone: Icone = MoreHorizontal, texte, sombre }) {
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
      <button type="button" className={texte ? `q-b is-petit ${sombre ? "is-clair" : ""}` : `q-menu__bouton ${sombre ? "is-sombre" : ""}`} aria-label={texte ? undefined : libelle} aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}>
        <Icone aria-hidden="true" />{texte}
      </button>
      {ouvert && (
        <ul className="q-menu__liste" role="menu">
          {items.filter(Boolean).map((it) => (
            <li key={it.lib} role="menuitem" tabIndex={0} className={it.rouge ? "is-rouge" : ""} onClick={() => (it.onClick?.(), setOuvert(false))} onKeyDown={(e) => e.key === "Enter" && (it.onClick?.(), setOuvert(false))}>
              <it.icone aria-hidden="true" />{it.lib}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
function Annonce({ a, onFin }) {
  useEffect(() => {
    if (!a) return undefined;
    const t = setTimeout(onFin, a.annuler ? 6000 : 2600);
    return () => clearTimeout(t);
  }, [a, onFin]);
  if (!a) return null;
  return (
    <div className="q-annonce" role="status" key={a.k}>
      <Check aria-hidden="true" />{a.texte}
      {a.annuler && <button type="button" className="q-lien" onClick={a.annuler}><Undo2 aria-hidden="true" />Annuler</button>}
    </div>
  );
}
function Voile({ libelle, onFermer, children, large, teinte = "var(--kraft)" }) {
  useEffect(() => {
    const f = (e) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [onFermer]);
  return (
    <div className="q-voile" onClick={onFermer}>
      <div className={`q-grande ${large ? "is-large" : ""}`} role="dialog" aria-modal="true" aria-label={libelle} style={{ "--teinte": teinte }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
const Ton = ({ ton, children }) => <span className={`q-ton is-${ton}`}>{children}</span>;
const Etat = ({ d }) => <Ton ton={NIVEAUX[d.niveau].ton}>{NIVEAUX[d.niveau].lib}{d.retard ? ` · ${pluriel(d.retard, "jour")}` : ""}</Ton>;

function useRegistre() {
  const [clients] = useState(donnees);
  const [ouvert, setOuvert] = useState(null);
  const [section, setSection] = useState("vue");
  const [annonce, setAnnonce] = useState(null);
  const dire = (texte) => setAnnonce({ texte, k: Math.random() });
  return { clients: useMemo(() => trier(clients), [clients]), ouvert: clients.find((c) => c.id === ouvert) ?? null, ouvrir: (id) => (setOuvert(id), scrollTo(0, 0)), fermer: () => setOuvert(null), section, setSection, annonce, setAnnonce, dire };
}
function Chercher({ valeur, onChanger, libelle = "Chercher un client" }) {
  return (
    <label className="q-trouver">
      <Search aria-hidden="true" />
      <span className="sr-only">{libelle}</span>
      <input type="search" value={valeur} onChange={(e) => onChanger(e.target.value)} placeholder="Nom ou code du client" />
    </label>
  );
}
const filtrer = (cs, q) => (q.trim() ? cs.filter((c) => sansAccent(`${c.nom} ${c.code}`).includes(sansAccent(q.trim()))) : cs);

/** Une collecte en pli : stade, reçus, échéance. */
function Pli({ c, compact }) {
  const st = STADES[c.statut];
  const r = jours(c.echeance);
  const tard = ["brouillon", "a_corriger"].includes(c.statut) && r > 0;
  return (
    <article className={`w-pli is-${tard ? "rouge" : st.ton}${compact ? " is-compact" : ""}`} aria-label={`${libCollecte(c)}, ${st.lib}, ${c.recus} tableaux sur ${c.total}${tard ? `, ${r} jours de retard` : ""}`}>
      <header><b>{libCollecte(c)}</b><Ton ton={tard ? "rouge" : st.ton}>{tard ? `${pluriel(r, "jour")} de retard` : st.lib}</Ton></header>
      <span className="w-jauge" aria-hidden="true"><i style={{ width: `${(c.recus / c.total) * 100}%` }} /></span>
      <small>{c.recus} tableaux reçus sur {c.total} · échéance le {dateCourte(c.echeance)}{c.relance ? ` · relancé le ${dateCourte(c.relance)}` : ""}</small>
    </article>
  );
}
function Fiche({ t }) {
  return (
    <li className={`w-fiche is-${t.statut}`}>
      <b>{t.titre}</b>
      <small>{t.statut === "en_cours" ? "En cours" : "À faire"} · {PERSONNES[t.qui]}</small>
    </li>
  );
}
function ListeAFaire({ d, r }) {
  const l = aFaire(d);
  if (!l.length) return <p className="q-doux">Rien à faire pour le cabinet : le dossier attend le client ou il est à jour.</p>;
  return (
    <ol className="w-afaire">
      {l.map((x) => (
        <li key={x.c.id}>
          <span><b>{x.geste}</b><small>{x.raison}</small></span>
          <button type="button" className={`q-b is-petit ${x.rouge ? "is-alerte" : "is-plein"}`} aria-label={`${x.geste} : ${libCollecte(x.c)}`} onClick={() => r.dire(x.geste === "Relancer" ? `Relance envoyée à ${d.nom}` : `${libCollecte(x.c)} ouverte`)}>
            {x.geste === "Relancer" ? <BellRing aria-hidden="true" /> : <Eye aria-hidden="true" />}{x.geste}
          </button>
        </li>
      ))}
    </ol>
  );
}
/** L'année des collectes : douze mois, un pli par mois. */
function Annee({ d, r }) {
  const [choisi, setChoisi] = useState(() => d.ouvertes[0]?.mois ?? null);
  const parMois = MOIS.map((_, m) => d.collectes.find((c) => c.mois === m) ?? null);
  const c = choisi !== null ? parMois[choisi] : null;
  const closes = d.collectes.filter((x) => x.statut === "valide").length;
  return (
    <div className="w-annee">
      <p className="q-doux">{pluriel(d.collectes.length, "collecte")} en 2026 : {closes} validée{closes > 1 ? "s" : ""}, {d.ouvertes.length} ouverte{d.ouvertes.length > 1 ? "s" : ""}.</p>
      <ol className="w-mois">
        {parMois.map((x, m) => {
          const tard = x && ["brouillon", "a_corriger"].includes(x.statut) && jours(x.echeance) > 0;
          return (
            <li key={m}>
              <button type="button" aria-pressed={choisi === m} disabled={!x} className={x ? `is-${tard ? "rouge" : STADES[x.statut].ton}` : "is-vide"} onClick={() => setChoisi(m)} aria-label={`${MOIS_LONGS[m]} : ${x ? (tard ? "en retard" : STADES[x.statut].lib) : m < 11 ? "pas de collecte" : "pas encore demandée"}`}>
                <b>{MOIS[m]}</b><small>{x ? (tard ? "En retard" : STADES[x.statut].lib) : m < 11 ? "Pas de collecte" : "Pas encore demandée"}</small>
              </button>
            </li>
          );
        })}
      </ol>
      {c && (
        <div className="w-annee__detail" aria-live="polite">
          <Pli c={c} />
          <span className="w-annee__geste">
            {c.statut === "transmis" ? <button type="button" className="q-b is-petit is-plein" onClick={() => r.dire("Tableaux ouverts")}><Eye aria-hidden="true" />Examiner les tableaux</button>
              : ["brouillon", "a_corriger"].includes(c.statut) && jours(c.echeance) > 0 ? <button type="button" className="q-b is-petit is-alerte" onClick={() => r.dire(`Relance envoyée à ${d.nom}`)}><BellRing aria-hidden="true" />Relancer le client</button>
                : <button type="button" className="q-b is-petit" onClick={() => r.dire("Collecte ouverte")}>Ouvrir la collecte</button>}
          </span>
        </div>
      )}
      <button type="button" className="q-b is-petit w-nouvelle" onClick={() => r.dire("Nouvelle collecte : formulaire ouvert")}><Plus aria-hidden="true" />Nouvelle collecte</button>
    </div>
  );
}
function SectionAilleurs({ s }) {
  return (
    <div className="w-ailleurs">
      <s.icone aria-hidden="true" />
      <p><b>{s.lib}</b> du client s'ouvrira ici, dans le même dossier. Cette section sera refaite à son tour ; la maquette montre seulement la vue d'ensemble et les collectes.</p>
    </div>
  );
}
function Coordonnees({ d }) {
  return (
    <dl className="w-coord">
      <div><dt><MapPin aria-hidden="true" /><span className="sr-only">Adresse</span></dt><dd>{d.adresse}</dd></div>
      <div><dt><Phone aria-hidden="true" /><span className="sr-only">Téléphone</span></dt><dd>{d.tel}</dd></div>
      <div><dt><Mail aria-hidden="true" /><span className="sr-only">E-mail</span></dt><dd>{d.email}</dd></div>
      <div><dt>RNE</dt><dd>{d.rne}</dd></div>
      <div><dt>TVA</dt><dd>{d.tva}</dd></div>
    </dl>
  );
}
function ContenuSection({ d, r }) {
  const s = SECTIONS.find((x) => x.cle === r.section);
  if (s.cle === "collectes") return <Annee key={d.id} d={d} r={r} />;
  if (s.cle !== "vue") return <SectionAilleurs s={s} />;
  return (
    <div className="w-vue">
      <section aria-labelledby="w-faire"><h3 id="w-faire">À faire par le cabinet</h3><ListeAFaire d={d} r={r} /></section>
      <section aria-labelledby="w-plis">
        <h3 id="w-plis">Collectes ouvertes</h3>
        {d.ouvertes.length ? <div className="w-plis">{d.ouvertes.map((c) => <Pli key={c.id} c={c} />)}</div> : <p className="q-doux">Aucune collecte ouverte.</p>}
        <button type="button" className="q-lien" onClick={() => r.setSection("collectes")}>L'année des collectes<ChevronRight aria-hidden="true" /></button>
      </section>
      <section aria-labelledby="w-taches">
        <h3 id="w-taches">Tâches ouvertes</h3>
        {d.taches.length ? <ul className="w-fiches">{d.taches.map((t) => <Fiche key={t.id} t={t} />)}</ul> : <p className="q-doux">Aucune tâche ouverte sur ce dossier.</p>}
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- 1. Le bac de tri */
function BacDeTri() {
  const r = useRegistre();
  const [q, setQ] = useState("");
  if (r.ouvert) return <DossierFeuille r={r} d={r.ouvert} />;
  const cs = filtrer(r.clients, q);
  const enRetard = r.clients.filter((c) => c.niveau === "retard").length;
  return (
    <main className="q-page">
      <Coin />
      <header className="q-tete">
        <div>
          <h1>Les dossiers</h1>
          <p>{pluriel(r.clients.length, "client")} ; {enRetard ? `${pluriel(enRetard, "dossier")} en retard, à relancer en premier.` : "aucun retard."} Chaque pile se lit de haut en bas, du plus urgent au plus calme.</p>
        </div>
        <Chercher valeur={q} onChanger={setQ} />
      </header>
      <div className="w1-piles">
        {ORDRE.map((n) => {
          const l = cs.filter((c) => c.niveau === n);
          return (
            <section key={n} className={`w1-pile is-${NIVEAUX[n].ton}`} aria-labelledby={`w1-${n}`}>
              <h2 id={`w1-${n}`}>{NIVEAUX[n].lib}<span>{l.length}</span></h2>
              <ul>
                {l.map((d) => (
                  <li key={d.id}>
                    <button type="button" className="w1-carte" onClick={() => r.ouvrir(d.id)} aria-label={`${d.nom}, ${NIVEAUX[d.niveau].lib}, ${phraseDe(d)}`}>
                      <span className="w1-carte__tete"><span className="q-ini is-carre">{d.code}</span><b>{d.nom}</b>{d.retard > 0 && <span className="w1-retard">{d.retard} j</span>}</span>
                      <small>{phraseDe(d)}</small>
                      <span className="w1-carte__pied">
                        {d.ouvertes.length > 0 && <span>{pluriel(d.ouvertes.length, "collecte ouverte", "collectes ouvertes")}</span>}
                        {d.taches.length > 0 && <span>{pluriel(d.taches.length, "tâche")}</span>}
                        {!d.ouvertes.length && !d.taches.length && <span>Activité le {dateCourte(d.activite)}</span>}
                      </span>
                    </button>
                  </li>
                ))}
                {!l.length && <li className="w1-vide">{q ? "Personne ici." : "Aucun dossier."}</li>}
              </ul>
            </section>
          );
        })}
      </div>
      <Annonce a={r.annonce} onFin={() => r.setAnnonce(null)} />
    </main>
  );
}
function DossierFeuille({ r, d }) {
  const i = r.clients.findIndex((c) => c.id === d.id);
  const prec = r.clients[i - 1];
  const suiv = r.clients[i + 1];
  return (
    <main className="q-page">
      <Coin />
      <nav className="w1-fil" aria-label="Dossiers">
        <button type="button" className="q-lien-sombre" onClick={r.fermer}><ChevronLeft aria-hidden="true" />Les dossiers</button>
        <span className="w1-voisins">
          {prec && <button type="button" className="q-pastille" onClick={() => r.ouvrir(prec.id)}><ChevronLeft aria-hidden="true" />{prec.code}</button>}
          {suiv && <button type="button" className="q-pastille" onClick={() => r.ouvrir(suiv.id)}>{suiv.code}<ChevronRight aria-hidden="true" /></button>}
        </span>
      </nav>
      <header className="u-tete">
        <div>
          <span className="u-code">{d.code} · {d.ville}</span>
          <h1>{d.nom}</h1>
          <p><Etat d={d} /> {phraseDe(d)}.</p>
        </div>
      </header>
      <div className="w1-onglets" role="tablist" aria-label="Sections du dossier">
        {SECTIONS.map((s) => (
          <button key={s.cle} type="button" role="tab" aria-selected={r.section === s.cle} onClick={() => r.setSection(s.cle)}><s.icone aria-hidden="true" />{s.lib}</button>
        ))}
      </div>
      <div className="w1-feuille" role="tabpanel">
        <div className="w1-feuille__corps"><ContenuSection d={d} r={r} /></div>
        <aside className="w1-feuille__marge" aria-label="Fiche du client"><Coordonnees d={d} /><small>Dernière activité le {dateCourte(d.activite)}</small></aside>
      </div>
      <Annonce a={r.annonce} onFin={() => r.setAnnonce(null)} />
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Le répertoire */
function Repertoire() {
  const r = useRegistre();
  const [q, setQ] = useState("");
  const [tri, setTri] = useState("urgence");
  const d = r.ouvert;
  const cs = filtrer(tri === "urgence" ? r.clients : [...r.clients].sort((a, b) => a.nom.localeCompare(b.nom, "fr")), q);
  const groupes = tri === "urgence"
    ? ORDRE.map((n) => [NIVEAUX[n].lib, cs.filter((c) => c.niveau === n)])
    : [...new Set(cs.map((c) => c.nom[0].toUpperCase()))].map((l) => [l, cs.filter((c) => c.nom[0].toUpperCase() === l)]);
  return (
    <main className="q-page">
      <Coin />
      <div className={`w2 ${d ? "is-ouvert" : ""}`}>
        <aside className="w2-index" aria-label="Répertoire des clients">
          <h1>Les dossiers</h1>
          <Chercher valeur={q} onChanger={setQ} />
          <div className="w2-tri" role="group" aria-label="Ranger par">
            <button type="button" aria-pressed={tri === "urgence"} onClick={() => setTri("urgence")}>Par urgence</button>
            <button type="button" aria-pressed={tri === "nom"} onClick={() => setTri("nom")}>De A à Z</button>
          </div>
          {groupes.filter(([, l]) => l.length).map(([titre, l]) => (
            <section key={titre}>
              <h2>{titre}</h2>
              <ul>
                {l.map((c) => (
                  <li key={c.id}>
                    <button type="button" aria-current={d?.id === c.id ? "true" : undefined} onClick={() => r.ouvrir(c.id)} aria-label={`${c.nom}, ${NIVEAUX[c.niveau].lib}, ${phraseDe(c)}`}>
                      <span className={`w2-point is-${NIVEAUX[c.niveau].ton}`} aria-hidden="true" />
                      <span><b>{c.nom}</b><small>{tri === "nom" ? `${NIVEAUX[c.niveau].lib} · ` : ""}{phraseDe(c)}</small></span>
                      {c.retard > 0 && <em>{c.retard} j</em>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {!cs.length && <p className="w2-rien">Aucun client ne porte ce nom.</p>}
        </aside>
        <section className="w2-dossier" aria-label={d ? `Dossier ${d.nom}` : "Dossier"}>
          {d ? (
            <>
              <button type="button" className="q-lien-sombre w2-retour" onClick={r.fermer}><ChevronLeft aria-hidden="true" />Répertoire</button>
              <div className="w2-classeur">
                <div className="w2-page">
                  <header className="w2-page__tete">
                    <span className="q-ini is-carre">{d.code}</span>
                    <div><h2>{d.nom}</h2><p><Etat d={d} /> {phraseDe(d)}.</p></div>
                    <Menu libelle="Actions du dossier" items={[{ lib: "Nouvelle collecte", icone: Plus, onClick: () => r.dire("Nouvelle collecte : formulaire ouvert") }, { lib: "Écrire au client", icone: Mail, onClick: () => r.dire("Courrier ouvert") }]} />
                  </header>
                  <Coordonnees d={d} />
                  <h3 className="w2-section">{SECTIONS.find((s) => s.cle === r.section).lib}</h3>
                  <ContenuSection d={d} r={r} />
                </div>
                <nav className="w2-intercalaires" aria-label="Sections du dossier">
                  {SECTIONS.map((s) => (
                    <button key={s.cle} type="button" aria-current={r.section === s.cle ? "page" : undefined} onClick={() => r.setSection(s.cle)}>
                      <s.icone aria-hidden="true" /><span>{s.lib}</span>
                      {s.cle === "vue" && aFaire(d).length > 0 && <b>{aFaire(d).length}</b>}
                      {s.cle === "collectes" && d.ouvertes.length > 0 && <b className="is-doux">{d.ouvertes.length}</b>}
                    </button>
                  ))}
                </nav>
              </div>
            </>
          ) : (
            <div className="w2-accueil">
              <p>Choisissez un client dans le répertoire.</p>
              <p className="q-doux">{pluriel(r.clients.filter((c) => c.niveau === "retard").length, "dossier")} en retard, {pluriel(r.clients.filter((c) => c.niveau === "action").length, "dossier")} à traiter aujourd'hui.</p>
            </div>
          )}
        </section>
      </div>
      <Annonce a={r.annonce} onFin={() => r.setAnnonce(null)} />
    </main>
  );
}

/* ---------------------------------------------------------------- 3. L'échéancier */
function quand(d) {
  if (d.niveau === "retard") return "retard";
  if (d.ouvertes.some((c) => c.statut === "transmis")) return "maintenant";
  if (!d.prochaine) return "rien";
  const r = -jours(d.prochaine);
  return r <= 7 ? "semaine" : r <= 31 ? "mois" : "plus";
}
const QUAND = [
  ["retard", "En retard", "Le client n'a pas rendu ses pièces à temps."],
  ["maintenant", "À examiner maintenant", "Le client a transmis ; le cabinet doit valider."],
  ["semaine", "Dans les 7 jours", ""],
  ["mois", "Avant fin décembre", ""],
  ["plus", "Plus tard", ""],
  ["rien", "Rien d'attendu", "Pas de collecte ouverte."],
];
function Echeancier() {
  const r = useRegistre();
  const [q, setQ] = useState("");
  if (r.ouvert) return <DossierAnnee r={r} d={r.ouvert} />;
  const cs = filtrer(r.clients, q);
  return (
    <main className="q-page">
      <Coin />
      <header className="q-tete">
        <div>
          <h1>Les dossiers</h1>
          <p>Rangés par la prochaine chose attendue. Aujourd'hui, {dateCourte(AUJ)} : {pluriel(cs.filter((c) => quand(c) === "retard").length, "client")} en retard, {pluriel(cs.filter((c) => quand(c) === "maintenant").length, "collecte")} à examiner.</p>
        </div>
        <Chercher valeur={q} onChanger={setQ} />
      </header>
      <ol className="w3-temps">
        {QUAND.map(([cle, titre, aide]) => {
          const l = cs.filter((c) => quand(c) === cle);
          if (!l.length) return null;
          return (
            <li key={cle} className={`w3-bloc is-${cle}`}>
              <h2>{titre}<small>{aide}</small></h2>
              <ul>
                {l.map((d) => {
                  const date = d.niveau === "retard" ? d.enRetard.map((c) => c.echeance).sort()[0] : d.prochaine;
                  return (
                    <li key={d.id}>
                      <button type="button" className="w3-ligne" onClick={() => r.ouvrir(d.id)} aria-label={`${d.nom}, ${date ? `${quand(d) === "retard" ? "attendu depuis le" : "échéance le"} ${dateCourte(date)}, ` : ""}${phraseDe(d)}`}>
                        <span className="w3-date">{date ? <><b>{+date.slice(8, 10)}</b><small>{MOIS[+date.slice(5, 7) - 1]}</small></> : <small>—</small>}</span>
                        <span className="w3-qui"><b>{d.nom}</b><small>{phraseDe(d)}</small></span>
                        <span className="w3-annee" aria-hidden="true">{MOIS.map((_, m) => { const c = d.collectes.find((x) => x.mois === m); const tard = c && ["brouillon", "a_corriger"].includes(c.statut) && jours(c.echeance) > 0; return <i key={m} className={c ? `is-${tard ? "rouge" : STADES[c.statut].ton}` : ""} />; })}</span>
                        <span className="w3-compte">{d.retard ? <Ton ton="rouge">{d.retard} j</Ton> : d.taches.length ? <small>{pluriel(d.taches.length, "tâche")}</small> : null}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
      <Annonce a={r.annonce} onFin={() => r.setAnnonce(null)} />
    </main>
  );
}
function DossierAnnee({ r, d }) {
  const s = SECTIONS.find((x) => x.cle === r.section);
  return (
    <main className="q-page">
      <Coin />
      <nav className="w1-fil" aria-label="Dossiers"><button type="button" className="q-lien-sombre" onClick={r.fermer}><ChevronLeft aria-hidden="true" />L'échéancier</button></nav>
      <header className="u-tete">
        <div>
          <span className="u-code">{d.code} · {d.ville}</span>
          <h1>{d.nom}</h1>
          <p><Etat d={d} /> {phraseDe(d)}.</p>
        </div>
        <Coordonnees d={d} />
      </header>
      {r.section === "vue" ? (
        <>
          <section className="w3-ruban" aria-label="L'année 2026">
            <Annee key={d.id} d={d} r={r} />
          </section>
          <div className="w3-bas">
            <section className="w3-carte" aria-labelledby="w3-faire"><h2 id="w3-faire">À faire par le cabinet</h2><ListeAFaire d={d} r={r} /></section>
            <section className="w3-carte" aria-labelledby="w3-taches">
              <h2 id="w3-taches">Tâches ouvertes</h2>
              {d.taches.length ? <ul className="w-fiches">{d.taches.map((t) => <Fiche key={t.id} t={t} />)}</ul> : <p className="q-doux">Aucune tâche ouverte.</p>}
            </section>
          </div>
        </>
      ) : (
        <section className="w3-carte w3-autre">
          <button type="button" className="q-lien" onClick={() => r.setSection("vue")}><ChevronLeft aria-hidden="true" />L'année de {d.nom}</button>
          <SectionAilleurs s={s} />
        </section>
      )}
      <h2 className="w3-titre-sections">Les autres registres du client</h2>
      <ul className="w3-sections">
        {SECTIONS.filter((x) => !["vue", "collectes"].includes(x.cle)).map((x) => (
          <li key={x.cle}><button type="button" aria-pressed={r.section === x.cle} onClick={() => r.setSection(x.cle)}><x.icone aria-hidden="true" />{x.lib}</button></li>
        ))}
      </ul>
      <Annonce a={r.annonce} onFin={() => r.setAnnonce(null)} />
    </main>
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
@keyframes q-pose { from { opacity:0; transform:translateY(14px) rotate(-1.2deg); } }
.q-voile { position:fixed; inset:0; z-index:80; display:grid; place-items:center; padding:20px; background:rgb(10 13 17 / .62); animation:q-fondu .2s ease both; }
@keyframes q-fondu { from { opacity:0; } }
.q-grande { position:relative; display:flex; width:min(760px, 100%); max-height:calc(100vh - 40px); flex-direction:column; overflow:auto; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:0 40px 80px -30px rgb(0 0 0); outline:none;
  animation:q-souleve .34s var(--courbe) both; }
@keyframes q-souleve { from { opacity:0; transform:scale(.86) rotate(-2deg); } }
.q-grande::before { content:""; position:absolute; inset:0 auto 0 0; width:10px; background:var(--teinte); }
.u-tete { display:flex; flex-wrap:wrap; align-items:flex-end; gap:14px 28px; margin-top:22px; }
.u-tete > div { min-width:0; flex:1 1 480px; }
.u-code { color:var(--doux); font:800 20px var(--titre); letter-spacing:.08em; }
.u-tete h1 { margin:0; color:var(--clair); font:800 clamp(36px, 4.4vw, 58px)/.95 var(--titre); }
.u-tete p { margin:8px 0 0; max-width:80ch; color:var(--doux); }
.u-tete__actions { display:flex; align-items:center; gap:8px; }
.u-tete__actions .q-menu__bouton { color:var(--doux); }
.u-tete__actions .q-menu__bouton:hover { background:var(--tapis-2); color:var(--clair); }
.q-ton.is-vert { background:var(--vert-pale); color:var(--vert); }
.u-reste { flex:1; }
.q-b.is-vert { border-color:var(--vert); background:var(--vert); color:#fff; }
.q-b.is-alerte { border-color:var(--rouge); background:var(--rouge); color:#fff; }
.q-b:disabled { cursor:default; opacity:.45; }
.q-fermer { display:grid; width:36px; height:36px; flex:none; place-items:center; border:0; border-radius:9px; background:var(--pale); color:var(--encre); }
.q-annonce .q-lien { margin-left:6px; }

.q-menu__bouton.is-sombre { color:var(--doux); }
.q-menu__bouton.is-sombre:hover { background:var(--tapis-2); color:var(--clair); }
.q-grande.is-large { width:min(980px, 100%); }
.q-tete { align-items:flex-end; }
.q-ton.is-vert { background:var(--vert-pale); color:var(--vert); }
.q-b.is-alerte { border-color:var(--rouge); background:var(--rouge); color:#fff; }
.u-tete { display:flex; flex-wrap:wrap; align-items:flex-end; gap:14px 28px; margin-top:18px; }
.u-tete > div { min-width:0; flex:1 1 480px; }
.u-code { color:var(--doux); font:800 20px var(--titre); letter-spacing:.08em; }
.u-tete h1 { margin:0; color:var(--clair); font:800 clamp(36px, 4.4vw, 58px)/.95 var(--titre); }
.u-tete p { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:10px 0 0; color:var(--doux); }

/* communs */
.w-pli { display:grid; gap:8px; padding:14px 16px; border-radius:12px; background:var(--pale); border-left:6px solid var(--ligne); }
.w-pli.is-rouge { border-color:var(--rouge); background:var(--rouge-pale); } .w-pli.is-bleu { border-color:var(--bleu); background:var(--bleu-pale); }
.w-pli.is-ambre { border-color:var(--kraft-2); background:var(--ambre-pale); } .w-pli.is-vert { border-color:var(--vert); background:var(--vert-pale); }
.w-pli header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; }
.w-pli header b { font:800 21px var(--titre); }
.w-pli small { color:var(--gris); font-size:13px; }
.w-jauge { display:block; height:6px; overflow:hidden; border-radius:99px; background:rgb(0 0 0 / .08); }
.w-jauge i { display:block; height:100%; background:var(--encre); }
.w-plis { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:10px; margin-bottom:10px; }
.w-fiches { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.w-fiche { display:grid; padding:10px 14px; border:1px solid var(--filet); border-left:5px solid var(--ambre); border-radius:10px; }
.w-fiche.is-a_faire { border-left-color:var(--rouge); } .w-fiche.is-en_cours { border-left-color:var(--bleu); }
.w-fiche small { color:var(--gris); font-size:13px; }
.w-afaire { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.w-afaire li { display:flex; flex-wrap:wrap; align-items:center; gap:10px 14px; padding:12px 14px; border:1px solid var(--filet); border-radius:12px; }
.w-afaire li > span { display:grid; min-width:0; flex:1 1 260px; }
.w-afaire b { font:800 20px var(--titre); }
.w-afaire small { color:var(--gris); font-size:13.5px; }
.w-vue { display:grid; gap:26px; }
.w-vue h3, .w2-section { margin:0 0 10px; font:800 26px var(--titre); }
.w-coord { display:grid; gap:6px; margin:0; font-size:14px; }
.w-coord div { display:flex; align-items:center; gap:10px; }
.w-coord dt { display:flex; min-width:34px; color:var(--gris); font-size:12.5px; font-weight:700; }
.w-coord dt svg { width:16px; height:16px; }
.w-coord dd { margin:0; overflow-wrap:anywhere; }
.w-annee { display:grid; gap:14px; }
.w-mois { display:grid; grid-template-columns:repeat(6, minmax(0, 1fr)); gap:8px; margin:0; padding:0; list-style:none; }
.w-mois button { display:grid; width:100%; gap:2px; padding:10px 10px 9px; border:1px solid var(--filet); border-top:6px solid var(--ligne); border-radius:10px; background:#fff; text-align:left; }
.w-mois button b { font:800 22px var(--titre); }
.w-mois button small { color:var(--gris); font-size:12px; line-height:1.25; }
.w-mois button.is-vert { border-top-color:var(--vert); } .w-mois button.is-bleu { border-top-color:var(--bleu); }
.w-mois button.is-ambre { border-top-color:var(--kraft-2); } .w-mois button.is-rouge { border-top-color:var(--rouge); background:var(--rouge-pale); }
.w-mois button.is-vide { border-style:dashed; border-top-width:1px; background:none; cursor:default; }
.w-mois button[aria-pressed="true"] { border-color:var(--encre); box-shadow:inset 0 0 0 1px var(--encre); }
.w-annee__detail { display:grid; grid-template-columns:minmax(0, 1fr) auto; align-items:center; gap:12px; }
.w-nouvelle { justify-self:start; }
.w-ailleurs { display:flex; align-items:flex-start; gap:14px; padding:24px; border:2px dashed var(--ligne); border-radius:14px; color:var(--gris); }
.w-ailleurs svg { width:28px; height:28px; }
.w-ailleurs p { margin:0; max-width:60ch; }
.w-ailleurs b { color:var(--encre); }

/* 1. Le bac de tri */
.w1-piles { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:16px; margin-top:28px; align-items:start; }
.w1-pile h2 { display:flex; align-items:baseline; justify-content:space-between; margin:0 0 10px; padding-bottom:8px; border-bottom:4px solid var(--trait); color:var(--clair); font:800 26px var(--titre); }
.w1-pile.is-rouge h2 { border-color:var(--rouge); } .w1-pile.is-bleu h2 { border-color:var(--vif); } .w1-pile.is-ambre h2 { border-color:var(--kraft); } .w1-pile.is-vert h2 { border-color:#5FA883; }
.w1-pile h2 span { color:var(--doux); font-size:22px; }
.w1-pile ul { display:grid; gap:10px; margin:0; padding:0; list-style:none; }
.w1-carte { display:grid; width:100%; gap:8px; padding:14px 14px 12px; border:0; border-radius:14px; background:var(--carte); color:var(--encre); text-align:left; box-shadow:var(--ombre); transition:transform .18s var(--courbe); animation:q-pose .3s var(--courbe) both; }
.w1-carte:hover { transform:translateY(-3px) rotate(-.4deg); }
.w1-carte__tete { display:flex; align-items:center; gap:10px; }
.w1-carte__tete b { min-width:0; flex:1; font:800 21px/1.05 var(--titre); }
.w1-carte .q-ini.is-carre { width:auto; min-width:44px; height:34px; padding:0 6px; border-radius:8px; background:var(--pale); font-size:15px; }
.w1-retard { padding:2px 8px; border-radius:6px; background:var(--rouge); color:#fff; font:800 17px var(--titre); }
.w1-carte > small { color:var(--gris); font-size:13.5px; }
.w1-carte__pied { display:flex; flex-wrap:wrap; gap:6px 12px; padding-top:8px; border-top:1px solid var(--filet); color:var(--gris); font-size:12.5px; font-weight:600; }
.w1-vide { padding:14px; border:2px dashed var(--trait); border-radius:14px; color:var(--doux); font-size:14px; }
.w1-fil { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin-top:18px; }
.w1-voisins { display:flex; gap:6px; }
.w1-onglets { display:flex; gap:4px; margin-top:24px; padding:0 14px; overflow-x:auto; scrollbar-width:thin; }
.w1-onglets button { display:inline-flex; flex:none; align-items:center; gap:7px; height:40px; padding:0 14px; border:0; border-radius:12px 12px 0 0; background:var(--tapis-3); color:var(--doux); font-weight:600; font-size:14px; }
.w1-onglets button svg { width:16px; height:16px; }
.w1-onglets button:hover { color:var(--clair); }
.w1-onglets button[aria-selected="true"] { background:var(--carte); color:var(--encre); }
.w1-feuille { display:grid; grid-template-columns:minmax(0, 1fr) 280px; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.w1-feuille__corps { min-width:0; padding:26px 28px 30px; }
.w1-feuille__marge { display:grid; align-content:start; gap:14px; padding:26px 22px; border-left:1px solid var(--filet); background:var(--pale); border-radius:0 18px 18px 0; }
.w1-feuille__marge small { color:var(--gris); }

/* 2. Le répertoire */
.w2 { display:grid; grid-template-columns:340px minmax(0, 1fr); gap:26px; margin-top:20px; align-items:start; }
.w2-index { position:sticky; top:16px; display:grid; gap:12px; max-height:calc(100vh - 32px); overflow:auto; padding-right:6px; scrollbar-width:thin; }
.w2-index h1 { margin:0; color:var(--clair); font:800 52px/.95 var(--titre); }
.w2-index .q-trouver { width:100%; }
.w2-tri { display:flex; gap:4px; padding:4px; border-radius:10px; background:var(--profond); }
.w2-tri button { flex:1; height:32px; border:0; border-radius:7px; background:none; color:var(--doux); font-size:13.5px; font-weight:600; }
.w2-tri button[aria-pressed="true"] { background:var(--tapis-3); color:var(--clair); }
.w2-index h2 { margin:6px 0 4px; color:var(--doux); font:800 18px var(--titre); letter-spacing:.06em; }
.w2-index ul { display:grid; gap:2px; margin:0; padding:0; list-style:none; }
.w2-index li button { display:flex; width:100%; align-items:center; gap:10px; padding:8px 10px; border:0; border-radius:10px; background:none; color:var(--texte); text-align:left; }
.w2-index li button:hover { background:var(--tapis-2); }
.w2-index li button[aria-current="true"] { background:var(--carte); color:var(--encre); }
.w2-index li button > span:not(.w2-point) { display:grid; min-width:0; flex:1; }
.w2-index li b { font-weight:600; }
.w2-index li small { overflow:hidden; color:var(--doux); font-size:12.5px; text-overflow:ellipsis; white-space:nowrap; }
.w2-index li button[aria-current="true"] small { color:var(--gris); }
.w2-index li em { color:#F08B78; font:800 17px var(--titre); font-style:normal; }
.w2-index li button[aria-current="true"] em { color:var(--rouge); }
.w2-point { width:10px; height:10px; flex:none; border-radius:50%; }
.w2-point.is-rouge { background:#E2604A; } .w2-point.is-bleu { background:var(--vif); } .w2-point.is-ambre { background:var(--kraft); } .w2-point.is-vert { background:#5FA883; }
.w2-rien { color:var(--doux); }
.w2-retour { display:none; margin-bottom:12px; }
.w2-classeur { display:grid; grid-template-columns:minmax(0, 1fr) auto; }
.w2-page { display:grid; align-content:start; gap:18px; min-width:0; padding:28px 30px 32px; border-radius:18px 0 18px 18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.w2-page__tete { display:flex; align-items:flex-start; gap:14px; }
.w2-page__tete > div { min-width:0; flex:1; }
.w2-page__tete h2 { margin:0; font:800 clamp(30px, 3.4vw, 46px)/.95 var(--titre); }
.w2-page__tete p { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:8px 0 0; color:var(--gris); }
.w2-page .q-ini.is-carre { width:auto; min-width:56px; height:56px; padding:0 8px; background:var(--encre); color:#fff; font-size:21px; }
.w2-page .w-coord { grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); padding:12px 14px; border-radius:12px; background:var(--pale); }
.w2-section { padding-top:8px; border-top:1px solid var(--filet); }
.w2-intercalaires { display:grid; align-content:start; gap:3px; padding-top:22px; }
.w2-intercalaires button { display:flex; align-items:center; gap:8px; min-width:168px; height:38px; padding:0 12px 0 10px; border:0; border-radius:0 10px 10px 0; background:var(--tapis-3); color:var(--doux); font-size:13.5px; font-weight:600; text-align:left; transition:transform .15s var(--courbe); }
.w2-intercalaires button:hover { color:var(--clair); transform:translateX(3px); }
.w2-intercalaires button[aria-current="page"] { background:var(--carte); color:var(--encre); transform:translateX(-2px); }
.w2-intercalaires button span { flex:1; }
.w2-intercalaires button svg { width:16px; height:16px; }
.w2-intercalaires b { min-width:22px; padding:0 6px; border-radius:99px; background:var(--rouge); color:#fff; font-size:12px; text-align:center; }
.w2-intercalaires b.is-doux { background:var(--trait); color:var(--clair); }
.w2-intercalaires button[aria-current="page"] b.is-doux { background:var(--filet); color:var(--encre); }
.w2-accueil { display:grid; place-content:center; min-height:420px; padding:40px; border:2px dashed var(--trait); border-radius:18px; color:var(--texte); font-size:18px; text-align:center; }
.w2-accueil p { margin:4px 0; }
.w2-accueil .q-doux { color:var(--doux); }

/* 3. L'échéancier */
.w3-temps { display:grid; gap:24px; margin:28px 0 0; padding:0; list-style:none; }
.w3-bloc h2 { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 14px; margin:0 0 10px; color:var(--clair); font:800 28px var(--titre); }
.w3-bloc h2 small { color:var(--doux); font:500 14px var(--corps); }
.w3-bloc.is-retard h2 { color:#F08B78; }
.w3-bloc ul { display:grid; margin:0; padding:0; overflow:hidden; border-radius:16px; background:var(--carte); list-style:none; box-shadow:var(--ombre); }
.w3-bloc li + li { border-top:1px solid var(--filet); }
.w3-ligne { display:grid; width:100%; grid-template-columns:64px minmax(0, 1.4fr) minmax(180px, 1fr) 80px; align-items:center; gap:18px; padding:12px 18px; border:0; background:none; color:var(--encre); text-align:left; }
.w3-ligne:hover { background:var(--pale); }
.w3-date { display:grid; justify-items:center; padding:4px 0; border-radius:10px; background:var(--pale); line-height:1; }
.w3-date b { font:800 28px var(--titre); }
.w3-date small { color:var(--gris); font-size:12px; font-weight:600; }
.w3-bloc.is-retard .w3-date { background:var(--rouge-pale); color:var(--rouge); }
.w3-qui { display:grid; min-width:0; }
.w3-qui b { font:800 22px/1.05 var(--titre); }
.w3-qui small { color:var(--gris); font-size:13.5px; }
.w3-annee { display:grid; grid-template-columns:repeat(12, 1fr); gap:3px; }
.w3-annee i { height:14px; border-radius:3px; background:var(--filet); }
.w3-annee i.is-vert { background:#9FCDB3; } .w3-annee i.is-bleu { background:var(--bleu); } .w3-annee i.is-ambre { background:var(--kraft); } .w3-annee i.is-rouge { background:var(--rouge); }
.w3-compte { justify-self:end; color:var(--gris); font-size:13px; }
.w3-ruban { margin-top:26px; padding:24px 26px; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.w3-ruban .w-mois { grid-template-columns:repeat(12, minmax(0, 1fr)); }
.w3-bas { display:grid; grid-template-columns:minmax(0, 1.3fr) minmax(0, 1fr); gap:16px; margin-top:16px; }
.w3-carte { padding:22px 24px; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.w3-carte h2 { margin:0 0 12px; font:800 26px var(--titre); }
.w3-autre { display:grid; gap:16px; margin-top:26px; justify-items:start; }
.u-tete .w-coord { padding:14px 16px; border-radius:14px; background:var(--tapis-2); color:var(--texte); }
.u-tete .w-coord dt { color:var(--doux); }
.w3-titre-sections { margin:30px 0 10px; color:var(--doux); font:800 22px var(--titre); }
.w3-sections { display:flex; flex-wrap:wrap; gap:8px; margin:0; padding:0; list-style:none; }
.w3-sections button { display:inline-flex; align-items:center; gap:8px; height:40px; padding:0 14px; border:1px solid var(--trait); border-radius:10px; background:var(--tapis-2); color:var(--texte); font-weight:600; }
.w3-sections button:hover { border-color:var(--doux); }
.w3-sections button[aria-pressed="true"] { background:var(--clair); color:var(--encre); }

@media (max-width: 1100px) {
  .w1-piles { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .w1-feuille { grid-template-columns:minmax(0, 1fr); }
  .w1-feuille__marge { border-left:0; border-top:1px solid var(--filet); border-radius:0 0 18px 18px; }
  .w3-ruban .w-mois { grid-template-columns:repeat(6, minmax(0, 1fr)); }
  .w3-bas { grid-template-columns:minmax(0, 1fr); }
}
@media (max-width: 1023px) {
  .w2 { grid-template-columns:minmax(0, 1fr); }
  .w2-index { position:static; max-height:none; }
  .w2.is-ouvert .w2-index, .w2:not(.is-ouvert) .w2-dossier { display:none; }
  .w2-retour { display:inline-flex; }
  .w2-classeur { grid-template-columns:minmax(0, 1fr); }
  .w2-intercalaires { order:-1; display:flex; padding:0 10px; overflow-x:auto; }
  .w2-intercalaires button { flex:none; min-width:0; border-radius:10px 10px 0 0; }
  .w2-intercalaires button:hover, .w2-intercalaires button[aria-current="page"] { transform:none; }
  .w2-page { border-radius:18px; }
}
@media (max-width: 767px) {
  .q-coin__outils { flex-wrap:wrap; justify-content:flex-end; min-width:0; }
  .q-coin__outils .q-pastille:not(.is-claire) { width:34px; padding:0; justify-content:center; font-size:0; gap:0; }
  .q-coin__outils .q-pastille b { display:none; }
  .w1-piles { grid-template-columns:minmax(0, 1fr); }
  .w1-feuille__corps { padding:20px 16px 24px; }
  .w-mois, .w3-ruban .w-mois { grid-template-columns:repeat(3, minmax(0, 1fr)); }
  .w-annee__detail { grid-template-columns:minmax(0, 1fr); }
  .w2-page { padding:20px 16px 24px; }
  .w2-page__tete { flex-wrap:wrap; }
  .w3-ligne { grid-template-columns:52px minmax(0, 1fr) auto; gap:12px; padding:12px 14px; }
  .w3-annee { grid-column:2 / -1; grid-row:2; }
  .w3-ruban, .w3-carte { padding:18px 16px; }
}
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [{ id: "1", lib: "1 · Le bac de tri" }, { id: "2", lib: "2 · Le répertoire" }, { id: "3", lib: "3 · L'échéancier" }];
function App() {
  const [dir, setDir] = useState(() => new URLSearchParams(location.search).get("d") ?? "1");
  useEffect(() => history.replaceState(null, "", `?d=${dir}`), [dir]);
  const [demo, setDemo] = useState(true);
  const b = (actif) => ({ height: 30, padding: "0 11px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer", font: "13px system-ui" });
  return (
    <div className="q-racine">
      <style>{css}</style>
      {dir === "1" ? <BacDeTri key="1" /> : dir === "2" ? <Repertoire key="2" /> : <Echeancier key="3" />}
      <nav aria-label="Démonstration" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 12, maxWidth: "calc(100vw - 24px)", zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .45)" }}>
        <button onClick={() => setDemo((v) => !v)} aria-expanded={demo} style={b(false)}>{demo ? "×" : "Démo"}</button>
        {demo && DIRECTIONS.map((x) => <button key={x.id} onClick={() => (setDir(x.id), scrollTo(0, 0))} aria-current={dir === x.id ? "page" : undefined} style={b(dir === x.id)}>{x.lib}</button>)}
      </nav>
    </div>
  );
}
createRoot(document.getElementById("app")).render(<App />);
