// Maquette (non livrée) : la Structuration (« l'arborescence », /structuration) refaite de zéro, trois directions de STRUCTURE, dans le
// langage de la table (tapis encre, feuilles blanches, Big Shoulders Display et Familjen Grotesk), comme les enveloppes et le classeur.
// Rien de l'ancien écran : ni bandeau à indicateurs, ni onglets Documents / Organigramme, ni barre de filtres, ni arbre latéral à cases.
// On garde seulement ce qui existe : société › exercice (« Comptabilité générale 2026 ») › tiroirs standard (achat, vente, banque, caisse,
// CNSS, Divers, DMI, juridique) › sous-dossiers › fichiers, rangés au mois de leur dépôt ; dossiers hors exercice (dossier permanent).
// Gestes réels : déposer des fichiers (glisser, choisir, coller), créer un dossier, renommer, déplacer, dupliquer, supprimer, aperçu,
// chercher partout, exporter (Excel, PDF), préparer l'exercice pour toutes les sociétés (instancier), changer de société.
//   1. Le meuble : un meuble à tiroirs par exercice ; chaque tiroir montre ses douze mois ; on le tire pour voir et déposer.
//   2. Le chemin : les dossiers en colonnes de fiches, de la société au fichier ; l'aperçu au bout du chemin.
//   3. Le calendrier : tiroirs en lignes, mois en colonnes ; chaque case est un mois de pièces, les trous se voient d'un coup d'œil.
// Données de démonstration ; aucune requête.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft, Check, ChevronRight, CircleHelp, Copy, Download, Eye, FileSpreadsheet, FileText, FolderInput, FolderPlus, Image, Inbox,
  Layers, MoreHorizontal, Pencil, Search, Trash2, Undo2, Upload, X,
} from "lucide-react";

/* ---------------------------------------------------------------- Données */
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const MOIS_LONGS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const TIROIRS = [
  ["achat", "ACH", "Factures fournisseurs"], ["vente", "VTE", "Factures clients"], ["banque", "BQ", "Relevés et avis"], ["caisse", "CS", "Brouillards de caisse"],
  ["CNSS", "CNSS", "Déclarations sociales"], ["Divers", "DIV", "Le reste"], ["DMI", "DMI", "Déclarations mensuelles"], ["juridique", "JUR", "PV, statuts"],
];
const SOCIETES = [
  { id: "s1", code: "SAH-01", nom: "Sahara Export" },
  { id: "s2", code: "CAR-02", nom: "Carthage Digital" },
  { id: "s3", code: "MED-03", nom: "Cabinet médical Ben Salem" },
];
const pl = (n, m, p = `${m}s`) => `${n} ${n > 1 ? p : m}`;
let graine = 7;
const hasard = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);
const uid = () => Math.random().toString(36).slice(2, 9);
const FORMATS = { achat: ["Facture", "pdf"], vente: ["Facture", "pdf"], banque: ["Relevé", "pdf"], caisse: ["Brouillard", "xlsx"], CNSS: ["Déclaration CNSS", "pdf"], Divers: ["Note", "jpg"], DMI: ["DMI", "pdf"], juridique: ["PV d'assemblée", "pdf"] };

function donnees() {
  const n = [];
  const dossier = (parent, nom, extra = {}) => { const d = { id: uid(), parent, type: "dossier", nom, ...extra }; n.push(d); return d; };
  const fichier = (parent, nom, format, date) => n.push({ id: uid(), parent, type: "fichier", nom, format, taille: Math.round(80 + hasard() * 900) * 1024, date });
  for (const s of SOCIETES) {
    const racine = dossier(null, s.nom, { societe: s.id });
    for (const annee of [2026, 2025]) {
      const ex = dossier(racine.id, `Comptabilité générale ${annee}`, { annee });
      const finMois = annee === 2026 ? 11 : 12;
      for (const [cle] of TIROIRS) {
        const t = dossier(ex.id, cle, { tiroir: cle });
        const [base, fmt] = FORMATS[cle];
        const sous = cle === "banque" ? [dossier(t.id, "BIAT"), dossier(t.id, "STB")] : [t];
        for (let m = 0; m < finMois; m++) {
          const trou = hasard() < (s.id === "s3" ? 0.28 : 0.12) || (cle === "juridique" && m % 6 !== 5);
          if (trou) continue;
          const nb = cle === "achat" || cle === "vente" ? 1 + Math.floor(hasard() * 4) : 1;
          for (let k = 0; k < nb; k++) {
            const parent = sous[Math.floor(hasard() * sous.length)];
            const jour = String(1 + Math.floor(hasard() * 27)).padStart(2, "0");
            fichier(parent.id, `${base} ${cle === "achat" || cle === "vente" ? `n° ${annee % 100}${String(m + 1).padStart(2, "0")}${k + 1}` : MOIS_LONGS[m].toLowerCase()}`, fmt, `${annee}-${String(m + 1).padStart(2, "0")}-${jour}`);
          }
        }
      }
    }
    const perm = dossier(racine.id, "Dossier permanent");
    fichier(perm.id, "Statuts", "pdf", "2019-03-12");
    fichier(perm.id, "Registre de commerce", "pdf", "2019-03-20");
    fichier(perm.id, "Carte fiscale", "jpg", "2021-06-02");
  }
  return n;
}

/* ---------------------------------------------------------------- Règles */
function useArbo() {
  const [noeuds, setNoeuds] = useState(donnees);
  const [annonce, setAnnonce] = useState(null);
  const dire = (texte, annuler) => setAnnonce({ texte, annuler, k: uid() });
  const par = useMemo(() => {
    const m = new Map();
    for (const x of noeuds) m.set(x.parent, [...(m.get(x.parent) ?? []), x]);
    return m;
  }, [noeuds]);
  const id = useMemo(() => new Map(noeuds.map((x) => [x.id, x])), [noeuds]);
  const enfants = useCallback((p) => (par.get(p) ?? []).slice().sort((a, b) => (a.type === b.type ? (a.date ?? a.nom).localeCompare(b.date ?? b.nom, "fr", { numeric: true }) : a.type === "dossier" ? -1 : 1)), [par]);
  const fichiersSous = useCallback((p) => {
    const out = [];
    const f = (x) => (par.get(x) ?? []).forEach((e) => (e.type === "fichier" ? out.push(e) : f(e.id)));
    f(p);
    return out.sort((a, b) => b.date.localeCompare(a.date));
  }, [par]);
  const chemin = useCallback((x) => { const out = []; let c = id.get(x); while (c) { out.unshift(c); c = id.get(c.parent); } return out; }, [id]);
  const racineDe = (s) => noeuds.find((x) => x.parent === null && x.societe === s);
  const exercices = (s) => enfants(racineDe(s)?.id).filter((x) => x.annee).sort((a, b) => b.annee - a.annee);
  const horsExercice = (s) => enfants(racineDe(s)?.id).filter((x) => x.type === "dossier" && !x.annee);

  const deposer = (parent, fichiers) => {
    const today = new Date().toISOString().slice(0, 10);
    const ajout = fichiers.map((f) => ({ id: uid(), parent, type: "fichier", nom: f.name.replace(/\.[^.]+$/, ""), format: (f.name.split(".").pop() || "pdf").toLowerCase(), taille: f.size || 120000, date: f.date ?? today }));
    setNoeuds((n) => [...n, ...ajout]);
    dire(`${pl(ajout.length, "fichier déposé", "fichiers déposés")} dans « ${id.get(parent)?.nom} »`);
  };
  const creerDossier = (parent, nom) => {
    if (!nom.trim()) return;
    setNoeuds((n) => [...n, { id: uid(), parent, type: "dossier", nom: nom.trim() }]);
    dire(`Dossier « ${nom.trim()} » créé`);
  };
  const renommer = (x, nom) => nom.trim() && setNoeuds((n) => n.map((e) => (e.id === x ? { ...e, nom: nom.trim() } : e)));
  const deplacer = (x, vers) => {
    setNoeuds((n) => n.map((e) => (e.id === x ? { ...e, parent: vers } : e)));
    dire(`« ${id.get(x)?.nom} » rangé dans « ${id.get(vers)?.nom} »`);
  };
  const dupliquer = (x) => {
    const copie = [];
    const f = (src, parent, nom) => { const c = { ...id.get(src), id: uid(), parent, nom: nom ?? id.get(src).nom }; copie.push(c); (par.get(src) ?? []).forEach((e) => f(e.id, c.id)); };
    f(x, id.get(x).parent, `${id.get(x).nom} (copie)`);
    setNoeuds((n) => [...n, ...copie]);
    dire(`« ${id.get(x).nom} » dupliqué`);
  };
  const supprimer = (x) => {
    const avant = noeuds;
    const tous = new Set([x]);
    let fini = false;
    while (!fini) { fini = true; for (const e of noeuds) if (tous.has(e.parent) && !tous.has(e.id)) { tous.add(e.id); fini = false; } }
    setNoeuds((n) => n.filter((e) => !tous.has(e.id)));
    dire(`« ${id.get(x)?.nom} » supprimé${tous.size > 1 ? ` avec ${pl(tous.size - 1, "élément")}` : ""}`, () => (setNoeuds(avant), setAnnonce(null)));
  };
  const instancier = (annee) => {
    let crees = 0;
    const ajout = [];
    for (const s of SOCIETES) {
      const r = noeuds.find((x) => x.parent === null && x.societe === s.id);
      if (noeuds.some((x) => x.parent === r.id && x.annee === annee)) continue;
      const ex = { id: uid(), parent: r.id, type: "dossier", nom: `Comptabilité générale ${annee}`, annee };
      ajout.push(ex, ...TIROIRS.map(([cle]) => ({ id: uid(), parent: ex.id, type: "dossier", nom: cle, tiroir: cle })));
      crees++;
    }
    setNoeuds((n) => [...n, ...ajout]);
    dire(crees ? `Exercice ${annee} préparé pour ${pl(crees, "société")}` : `Toutes les sociétés ont déjà leur exercice ${annee}`);
  };
  return { noeuds, id, enfants, fichiersSous, chemin, racineDe, exercices, horsExercice, deposer, creerDossier, renommer, deplacer, dupliquer, supprimer, instancier, annonce, setAnnonce, dire };
}
const maj = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const moisDe = (f) => Number(f.date.slice(5, 7)) - 1;
const tailleLisible = (o) => (o > 1024 * 1024 ? `${(o / 1024 / 1024).toFixed(1).replace(".", ",")} Mo` : `${Math.round(o / 1024)} Ko`);
const dateLongue = (iso) => `${+iso.slice(8, 10)} ${MOIS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const infoTiroir = (nom) => TIROIRS.find(([c]) => c === nom);
/** Tiroirs attendus chaque mois : un mois vide y est un trou ; juridique et Divers n'ont pas de rythme. */
const mensuel = (nom) => ["achat", "vente", "banque", "caisse", "CNSS", "DMI"].includes(nom);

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
const IconeFichier = ({ f }) => (["jpg", "png", "jpeg"].includes(f.format) ? <Image aria-hidden="true" /> : f.format === "xlsx" ? <FileSpreadsheet aria-hidden="true" /> : <FileText aria-hidden="true" />);

/** Une zone qui accepte des fichiers glissés depuis l'ordinateur ; le bouton ouvre le sélecteur. */
function Depot({ onFichiers, children, className = "", libelle = "Déposer des fichiers" }) {
  const [survol, setSurvol] = useState(false);
  const input = useRef(null);
  return (
    <div
      className={`v-depot ${survol ? "is-survol" : ""} ${className}`}
      onDragOver={(e) => (e.preventDefault(), setSurvol(true))}
      onDragLeave={() => setSurvol(false)}
      onDrop={(e) => { e.preventDefault(); setSurvol(false); const f = [...e.dataTransfer.files]; if (f.length) onFichiers(f); }}
    >
      {children}
      <button type="button" className="v-depot__bouton" onClick={() => input.current?.click()}><Upload aria-hidden="true" />{libelle}</button>
      <input ref={input} type="file" multiple className="sr-only" tabIndex={-1} onChange={(e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) onFichiers(f); }} />
    </div>
  );
}
function Apercu({ a, f, onFermer }) {
  const ch = a.chemin(f.id).slice(0, -1).map((x) => x.nom).join(" › ");
  return (
    <Voile libelle={f.nom} onFermer={onFermer} teinte="var(--bleu)">
      <header className="v-voile__tete">
        <div><h2>{f.nom}</h2><p>{ch}</p></div>
        <button type="button" className="q-fermer" aria-label="Fermer" onClick={onFermer}><X aria-hidden="true" /></button>
      </header>
      <div className="v-apercu"><span className="v-apercu__page"><IconeFichier f={f} /><b>{f.format.toUpperCase()}</b></span></div>
      <p className="v-voile__pied">Déposé le {dateLongue(f.date)} · {tailleLisible(f.taille)}<span className="u-reste" /><button type="button" className="q-b is-petit is-plein"><Download aria-hidden="true" />Télécharger</button></p>
    </Voile>
  );
}
/** Choisir où ranger un dossier ou un fichier : les dossiers de la même société, en arbre plié. */
function Deplacer({ a, x, onFermer }) {
  const racine = a.chemin(x.id)[0];
  const [ouverts, setOuverts] = useState(() => new Set(a.chemin(x.id).map((e) => e.id)));
  const branche = (p, niveau) => a.enfants(p).filter((e) => e.type === "dossier" && e.id !== x.id).map((e) => (
    <li key={e.id}>
      <span className="v-arbre__ligne" style={{ paddingLeft: niveau * 18 }}>
        <button type="button" className="v-arbre__plier" aria-label={ouverts.has(e.id) ? "Replier" : "Déplier"} onClick={() => setOuverts((s) => { const n = new Set(s); n.has(e.id) ? n.delete(e.id) : n.add(e.id); return n; })}>
          <ChevronRight aria-hidden="true" style={{ transform: ouverts.has(e.id) ? "rotate(90deg)" : "none" }} />
        </button>
        <button type="button" className="v-arbre__nom" disabled={e.id === x.parent} onClick={() => (a.deplacer(x.id, e.id), onFermer())}>{e.nom}{e.id === x.parent && <small> (ici)</small>}</button>
      </span>
      {ouverts.has(e.id) && <ul>{branche(e.id, niveau + 1)}</ul>}
    </li>
  ));
  return (
    <Voile libelle={`Ranger ${x.nom}`} onFermer={onFermer}>
      <header className="v-voile__tete"><div><h2>Ranger « {x.nom} »</h2><p>Choisissez le dossier de {racine.nom} qui le reçoit.</p></div><button type="button" className="q-fermer" aria-label="Fermer" onClick={onFermer}><X aria-hidden="true" /></button></header>
      <ul className="v-arbre">{branche(racine.id, 0)}</ul>
    </Voile>
  );
}
/** Nom modifiable sur place : un clic, on tape, Entrée garde, Échap annule. */
function Nom({ valeur, onChanger, actif }) {
  const [edition, setEdition] = useState(false);
  const [v, setV] = useState(valeur);
  if (!actif || !edition) return <span>{valeur}</span>;
  return (
    <input className="v-nom" autoFocus value={v} onClick={(e) => e.stopPropagation()} onChange={(e) => setV(e.target.value)} onBlur={() => (onChanger(v), setEdition(false))}
      onKeyDown={(e) => { if (e.key === "Enter") (onChanger(v), setEdition(false)); if (e.key === "Escape") setEdition(false); }} />
  );
}
/** Recherche dans toutes les sociétés visibles : les résultats arrivent en fiches avec leur chemin. */
function Chercher({ a, onChoisir }) {
  const [q, setQ] = useState("");
  const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const res = q.trim().length < 2 ? [] : a.noeuds.filter((x) => norm(x.nom).includes(norm(q.trim()))).slice(0, 8);
  return (
    <div className="v-chercher">
      <label className="q-trouver"><Search aria-hidden="true" /><span className="sr-only">Chercher</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un dossier, un fichier" /></label>
      {res.length > 0 && (
        <ul className="v-resultats">
          {res.map((x) => (
            <li key={x.id}><button type="button" onClick={() => (onChoisir(x), setQ(""))}>
              {x.type === "fichier" ? <IconeFichier f={x} /> : <FolderInput aria-hidden="true" />}
              <span><b>{x.nom}</b><small>{a.chemin(x.id).slice(0, -1).map((e) => e.nom).join(" › ")}</small></span>
            </button></li>
          ))}
        </ul>
      )}
      {q.trim().length >= 2 && res.length === 0 && <p className="v-resultats is-vide">Rien ne porte ce nom.</p>}
    </div>
  );
}
function ChoixSociete({ societe, onChoisir }) {
  return (
    <div className="v-societes" role="radiogroup" aria-label="Société">
      {SOCIETES.map((s) => (
        <button key={s.id} type="button" role="radio" aria-checked={societe === s.id} onClick={() => onChoisir(s.id)}>
          <b>{s.code}</b>{s.nom}
        </button>
      ))}
    </div>
  );
}
function Entete({ a, titre, phrase, onChoisir, actions }) {
  return (
    <header className="q-tete">
      <div><h1>{titre}</h1><p>{phrase}</p></div>
      <Chercher a={a} onChoisir={onChoisir} />
      {actions}
    </header>
  );
}
const actionsCabinet = (a, annee) => (
  <span className="v-tete__actions">
    <Menu libelle="Exporter" texte="Exporter" icone={Download} sombre items={[{ lib: "Classeur Excel", icone: FileSpreadsheet }, { lib: "PDF", icone: FileText }]} />
    <button type="button" className="q-b is-petit is-clair" onClick={() => a.instancier(annee)}><Layers aria-hidden="true" />Préparer {annee} pour toutes</button>
  </span>
);
const itemsNoeud = (a, x, ui) => [
  { lib: "Renommer", icone: Pencil, onClick: () => ui.renommer(x) },
  { lib: "Ranger ailleurs", icone: FolderInput, onClick: () => ui.deplacer(x) },
  x.type === "dossier" && { lib: "Dupliquer", icone: Copy, onClick: () => a.dupliquer(x.id) },
  { lib: "Supprimer", icone: Trash2, rouge: true, onClick: () => a.supprimer(x.id) },
];
function useVoiles(a) {
  const [apercu, setApercu] = useState(null);
  const [deplacer, setDeplacer] = useState(null);
  const [renommer, setRenommer] = useState(null);
  const voiles = (
    <>
      {apercu && <Apercu a={a} f={apercu} onFermer={() => setApercu(null)} />}
      {deplacer && <Deplacer a={a} x={deplacer} onFermer={() => setDeplacer(null)} />}
      {renommer && <Renommer a={a} x={renommer} onFermer={() => setRenommer(null)} />}
    </>
  );
  return { voiles, ui: { apercu: setApercu, deplacer: setDeplacer, renommer: setRenommer } };
}
function Renommer({ a, x, onFermer }) {
  const [v, setV] = useState(x.nom);
  return (
    <Voile libelle={`Renommer ${x.nom}`} onFermer={onFermer}>
      <form className="v-form" onSubmit={(e) => (e.preventDefault(), a.renommer(x.id, v), onFermer())}>
        <h2>Renommer</h2>
        <label>Nouveau nom<input autoFocus value={v} onChange={(e) => setV(e.target.value)} /></label>
        <span className="v-form__pied"><button type="button" className="q-b is-petit" onClick={onFermer}>Annuler</button><button className="q-b is-petit is-plein" disabled={!v.trim()}>Renommer</button></span>
      </form>
    </Voile>
  );
}
function NouveauDossier({ onCreer, libelle = "Nouveau dossier" }) {
  const [ouvert, setOuvert] = useState(false);
  const [v, setV] = useState("");
  if (!ouvert) return <button type="button" className="q-lien" onClick={() => setOuvert(true)}><FolderPlus aria-hidden="true" />{libelle}</button>;
  return (
    <form className="v-nouveau" onSubmit={(e) => (e.preventDefault(), onCreer(v), setV(""), setOuvert(false))}>
      <label className="sr-only" htmlFor="v-nd">Nom du dossier</label>
      <input id="v-nd" autoFocus value={v} onChange={(e) => setV(e.target.value)} placeholder="Nom du dossier" onKeyDown={(e) => e.key === "Escape" && setOuvert(false)} />
      <button className="q-b is-petit is-plein" disabled={!v.trim()}>Créer</button>
    </form>
  );
}

/* ---------------------------------------------------------------- 1. Le meuble */
function Meuble() {
  const a = useArbo();
  const { voiles, ui } = useVoiles(a);
  const [societe, setSociete] = useState("s1");
  const exs = a.exercices(societe);
  const [annee, setAnnee] = useState(2026);
  const ex = exs.find((e) => e.annee === annee) ?? exs[0];
  const [tire, setTire] = useState(null);
  const tiroirs = ex ? a.enfants(ex.id).filter((x) => x.type === "dossier") : [];
  const hors = a.horsExercice(societe);
  const total = tiroirs.reduce((t, x) => t + a.fichiersSous(x.id).length, 0);
  const vides = tiroirs.filter((x) => !a.fichiersSous(x.id).length).length;
  const s = SOCIETES.find((x) => x.id === societe);
  const aller = (x) => {
    const ch = a.chemin(x.id);
    setSociete(ch[0].societe);
    const e = ch.find((n) => n.annee);
    if (e) setAnnee(e.annee);
    const t = ch.find((n) => n.parent === e?.id) ?? ch.find((n) => n.parent === ch[0].id && !n.annee);
    if (t) setTire(t.id);
    if (x.type === "fichier") ui.apercu(x);
  };
  return (
    <main className="q-page">
      <Coin />
      <Entete a={a} titre="Les archives" onChoisir={aller} actions={actionsCabinet(a, 2027)}
        phrase={`${s.nom} : ${pl(total, "document")} rangés en ${annee}${vides ? `, ${pl(vides, "tiroir")} encore vide${vides > 1 ? "s" : ""}` : ""}. Tirez un tiroir pour voir ses mois et y déposer.`} />
      <ChoixSociete societe={societe} onChoisir={(x) => (setSociete(x), setTire(null))} />
      <section className="v1-meuble" aria-label={`Exercice ${annee}`}>
        <header className="v1-fronton">
          <div className="v1-exercices" role="tablist" aria-label="Exercice">
            {exs.map((e) => <button key={e.id} type="button" role="tab" aria-selected={e.annee === annee} onClick={() => setAnnee(e.annee)}>{e.annee}</button>)}
          </div>
          <span className="v1-plaque">Comptabilité générale</span>
        </header>
        <ul className="v1-tiroirs">
          {tiroirs.map((t) => {
            const fs = a.fichiersSous(t.id);
            const parMois = MOIS.map((_, m) => fs.filter((f) => moisDe(f) === m).length);
            const info = infoTiroir(t.nom);
            return (
              <li key={t.id}>
                <button type="button" className="v1-tiroir" onClick={() => setTire(t.id)} aria-label={`${t.nom}, ${pl(fs.length, "document")}`}>
                  <span className="v1-tiroir__sigle">{info?.[1] ?? t.nom.slice(0, 3).toUpperCase()}</span>
                  <span className="v1-tiroir__nom"><b>{t.nom}</b><small>{info?.[2] ?? "Dossier"}</small></span>
                  <span className="v1-tiroir__poignee" aria-hidden="true" />
                  <span className="v1-tiroir__mois" aria-hidden="true">{parMois.map((n, m) => <i key={m} className={n ? "is-plein" : mensuel(t.nom) && m < (annee === 2026 ? 11 : 12) ? "is-trou" : ""} title={`${MOIS[m]} : ${n}`} />)}</span>
                  <span className="v1-tiroir__compte">{fs.length}</span>
                </button>
              </li>
            );
          })}
          {ex && <li className="v1-ajout"><NouveauDossier libelle="Ajouter un tiroir" onCreer={(n) => a.creerDossier(ex.id, n)} /></li>}
        </ul>
      </section>
      {hors.length > 0 && (
        <section className="v1-hors" aria-label="Hors exercice">
          <h2>Hors exercice</h2>
          <ul>{hors.map((h) => <li key={h.id}><button type="button" className="v1-chemise" onClick={() => setTire(h.id)}><b>{h.nom}</b><small>{pl(a.fichiersSous(h.id).length, "document")}</small></button></li>)}</ul>
        </section>
      )}
      {tire && a.id.get(tire) && <TiroirOuvert a={a} ui={ui} t={a.id.get(tire)} annee={annee} onFermer={() => setTire(null)} />}
      {voiles}
      <Annonce a={a.annonce} onFin={() => a.setAnnonce(null)} />
    </main>
  );
}
function TiroirOuvert({ a, ui, t, annee, onFermer }) {
  const fs = a.fichiersSous(t.id);
  const sous = a.enfants(t.id).filter((x) => x.type === "dossier");
  const [mois, setMois] = useState(null);
  const parMois = MOIS.map((_, m) => fs.filter((f) => moisDe(f) === m));
  const montres = mois === null ? fs : parMois[mois];
  const exercice = Boolean(a.chemin(t.id).find((x) => x.annee));
  return (
    <Voile libelle={t.nom} onFermer={onFermer} large>
      <header className="v-voile__tete">
        <div><h2>{maj(t.nom)}</h2><p>{a.chemin(t.id).slice(0, -1).map((x) => x.nom).join(" › ")} · {pl(fs.length, "document")}</p></div>
        <Menu libelle="Actions sur le tiroir" items={itemsNoeud(a, t, ui)} />
        <button type="button" className="q-fermer" aria-label="Fermer" onClick={onFermer}><X aria-hidden="true" /></button>
      </header>
      {exercice && (
        <div className="v1-mois" role="tablist" aria-label="Mois">
          <button type="button" role="tab" aria-selected={mois === null} onClick={() => setMois(null)}>Toute l'année<small>{fs.length}</small></button>
          {parMois.map((l, m) => <button key={m} type="button" role="tab" aria-selected={mois === m} className={!l.length && mensuel(t.nom) && m < (annee === 2026 ? 11 : 12) ? "is-trou" : ""} onClick={() => setMois(m)}>{MOIS[m]}<small>{l.length || "–"}</small></button>)}
        </div>
      )}
      <Depot onFichiers={(f) => a.deposer(sous[0] && t.nom === "banque" ? sous[0].id : t.id, f.map((x) => ({ name: x.name, size: x.size, date: mois !== null ? `${annee}-${String(mois + 1).padStart(2, "0")}-15` : undefined })))}
        libelle={mois !== null ? `Déposer en ${MOIS_LONGS[mois].toLowerCase()}` : "Déposer des fichiers"}>
        <span>Glissez des fichiers ici, ou collez-les (Ctrl+V).</span>
      </Depot>
      {sous.length > 0 && <p className="v-sous">Sous-dossiers : {sous.map((x) => <b key={x.id}>{x.nom} ({a.fichiersSous(x.id).length})</b>)}</p>}
      <ul className="v-fichiers">
        {montres.map((f) => (
          <li key={f.id}>
            <button type="button" className="v-fichier" onClick={() => ui.apercu(f)}><IconeFichier f={f} /><span><b>{f.nom}</b><small>{dateLongue(f.date)} · {tailleLisible(f.taille)}{f.parent !== t.id ? ` · ${a.id.get(f.parent)?.nom}` : ""}</small></span></button>
            <Menu libelle={`Actions sur ${f.nom}`} items={itemsNoeud(a, f, ui)} />
          </li>
        ))}
        {montres.length === 0 && <li className="v-vide">{mois !== null ? `Rien en ${MOIS_LONGS[mois].toLowerCase()} : déposez la pièce du mois.` : "Tiroir vide."}</li>}
      </ul>
      <p className="v-voile__pied"><NouveauDossier libelle="Nouveau sous-dossier" onCreer={(n) => a.creerDossier(t.id, n)} /></p>
    </Voile>
  );
}

/* ---------------------------------------------------------------- 2. Le chemin */
function Chemin() {
  const a = useArbo();
  const { voiles, ui } = useVoiles(a);
  const [chemin, setChemin] = useState(() => {
    const r = a.racineDe("s1");
    const e = a.exercices("s1")[0];
    return [r.id, e.id];
  });
  const vivant = chemin.filter((x) => a.id.get(x));
  const dernier = a.id.get(vivant[vivant.length - 1]);
  const colonnes = [null, ...vivant.filter((x) => a.id.get(x).type === "dossier")];
  const fichierChoisi = dernier?.type === "fichier" ? dernier : null;
  const choisir = (niveau, x) => setChemin([...colonnes.slice(1, niveau + 1), x.id]);
  const cadre = useRef(null);
  useEffect(() => { cadre.current?.scrollTo({ left: cadre.current.scrollWidth, behavior: "smooth" }); }, [chemin]);
  const s = SOCIETES.find((x) => x.id === a.id.get(vivant[0])?.societe);
  return (
    <main className="q-page">
      <Coin />
      <Entete a={a} titre="Le chemin des dossiers" onChoisir={(x) => setChemin(a.chemin(x.id).map((e) => e.id))} actions={actionsCabinet(a, 2027)}
        phrase={s ? `${s.nom} › ${a.chemin(dernier.id).slice(1).map((x) => x.nom).join(" › ") || "ses dossiers"}. Glissez des fichiers sur une fiche de dossier pour les y ranger.` : "Choisissez une société."} />
      <nav className="v2-fil" aria-label="Chemin">
        {a.chemin(dernier?.id).map((x, i) => (
          <span key={x.id}>{i > 0 && <ChevronRight aria-hidden="true" />}<button type="button" onClick={() => setChemin(a.chemin(x.id).map((e) => e.id))}>{x.nom}</button></span>
        ))}
      </nav>
      <div className="v2-colonnes" ref={cadre}>
        {colonnes.map((p, niveau) => {
          const liste = p === null ? a.noeuds.filter((x) => x.parent === null) : a.enfants(p);
          const ouvert = vivant[niveau];
          return (
            <section key={p ?? "racine"} className="v2-col" aria-label={p ? a.id.get(p).nom : "Sociétés"}>
              <header><b>{p ? a.id.get(p).nom : "Sociétés"}</b><small>{pl(liste.length, "élément")}</small></header>
              <ul>
                {liste.map((x) => <LigneChemin key={x.id} a={a} ui={ui} x={x} ouvert={ouvert === x.id} onOuvrir={() => choisir(niveau, x)} />)}
                {liste.length === 0 && <li className="v-vide">Dossier vide.</li>}
              </ul>
              {p && (
                <footer>
                  <Depot onFichiers={(f) => a.deposer(p, f.map((x) => ({ name: x.name, size: x.size })))} libelle="Déposer ici" className="is-mince" />
                  <NouveauDossier onCreer={(n) => a.creerDossier(p, n)} />
                </footer>
              )}
            </section>
          );
        })}
        {fichierChoisi && (
          <section className="v2-col is-apercu" aria-label={`Aperçu de ${fichierChoisi.nom}`}>
            <div className="v-apercu"><span className="v-apercu__page"><IconeFichier f={fichierChoisi} /><b>{fichierChoisi.format.toUpperCase()}</b></span></div>
            <h2>{fichierChoisi.nom}</h2>
            <p className="q-doux">Déposé le {dateLongue(fichierChoisi.date)} · {tailleLisible(fichierChoisi.taille)}</p>
            <span className="v2-apercu__actions">
              <button type="button" className="q-b is-petit is-plein"><Download aria-hidden="true" />Télécharger</button>
              <button type="button" className="q-b is-petit" onClick={() => ui.apercu(fichierChoisi)}><Eye aria-hidden="true" />Plein écran</button>
              <Menu libelle={`Actions sur ${fichierChoisi.nom}`} items={itemsNoeud(a, fichierChoisi, ui)} />
            </span>
          </section>
        )}
      </div>
      {voiles}
      <Annonce a={a.annonce} onFin={() => a.setAnnonce(null)} />
    </main>
  );
}
function LigneChemin({ a, ui, x, ouvert, onOuvrir }) {
  const [survol, setSurvol] = useState(false);
  const dossier = x.type === "dossier";
  const n = dossier ? a.fichiersSous(x.id).length : 0;
  const info = dossier ? infoTiroir(x.nom) : null;
  return (
    <li
      className={`v2-ligne ${ouvert ? "is-ouvert" : ""} ${survol ? "is-survol" : ""}`}
      onDragOver={dossier ? (e) => (e.preventDefault(), setSurvol(true)) : undefined}
      onDragLeave={() => setSurvol(false)}
      onDrop={dossier ? (e) => { e.preventDefault(); setSurvol(false); const f = [...e.dataTransfer.files]; if (f.length) a.deposer(x.id, f.map((y) => ({ name: y.name, size: y.size }))); } : undefined}
    >
      <button type="button" onClick={onOuvrir} aria-current={ouvert ? "true" : undefined}>
        {dossier ? <span className={`v2-sigle ${x.societe ? "is-societe" : x.annee ? "is-annee" : ""}`}>{x.societe ? SOCIETES.find((s) => s.id === x.societe)?.code.slice(0, 3) : x.annee ? String(x.annee).slice(2) : info?.[1] ?? "▸"}</span> : <IconeFichier f={x} />}
        <span><b>{x.nom}</b><small>{dossier ? (n ? pl(n, "document") : "Vide") : dateLongue(x.date)}</small></span>
        {dossier && <ChevronRight aria-hidden="true" className="v2-fleche" />}
      </button>
      {!x.societe && <Menu libelle={`Actions sur ${x.nom}`} items={itemsNoeud(a, x, ui)} />}
    </li>
  );
}

/* ---------------------------------------------------------------- 3. Le calendrier */
function Calendrier() {
  const a = useArbo();
  const { voiles, ui } = useVoiles(a);
  const [societe, setSociete] = useState("s1");
  const exs = a.exercices(societe);
  const [annee, setAnnee] = useState(2026);
  const ex = exs.find((e) => e.annee === annee) ?? exs[0];
  const tiroirs = ex ? a.enfants(ex.id).filter((x) => x.type === "dossier") : [];
  const [choix, setChoix] = useState(null); // { t, m }
  const fin = annee === 2026 ? 11 : 12;
  const grille = tiroirs.map((t) => ({ t, mois: MOIS.map((_, m) => a.fichiersSous(t.id).filter((f) => moisDe(f) === m)) }));
  const trous = grille.reduce((n, r) => n + (mensuel(r.t.nom) ? r.mois.slice(0, fin).filter((l) => !l.length).length : 0), 0);
  const s = SOCIETES.find((x) => x.id === societe);
  const choisi = choix && a.id.get(choix.t) ? grille.find((r) => r.t.id === choix.t) : null;
  const aller = (x) => {
    const ch = a.chemin(x.id);
    setSociete(ch[0].societe);
    const e = ch.find((n) => n.annee);
    if (e) setAnnee(e.annee);
    const t = ch.find((n) => n.parent === e?.id);
    if (t) setChoix({ t: t.id, m: x.type === "fichier" ? moisDe(x) : null });
    if (x.type === "fichier") ui.apercu(x);
  };
  return (
    <main className="q-page">
      <Coin />
      <Entete a={a} titre="Le calendrier des pièces" onChoisir={aller} actions={actionsCabinet(a, 2027)}
        phrase={`${s.nom}, ${annee} : ${trous ? `${pl(trous, "mois", "mois")} sans pièce dans les tiroirs` : "chaque mois a ses pièces"}. Glissez un fichier sur une case pour le ranger dans ce tiroir et ce mois.`} />
      <ChoixSociete societe={societe} onChoisir={(x) => (setSociete(x), setChoix(null))} />
      <div className="v3-plan">
        <section className="v3-feuille" aria-label={`Calendrier ${annee}`}>
          <header className="v3-feuille__tete">
            <div className="v1-exercices is-clair" role="tablist" aria-label="Exercice">
              {exs.map((e) => <button key={e.id} type="button" role="tab" aria-selected={e.annee === annee} onClick={() => (setAnnee(e.annee), setChoix(null))}>{e.annee}</button>)}
            </div>
            <span className="v3-legende"><i className="is-plein" /> pièces <i className="is-trou" /> mois sans pièce</span>
          </header>
          <div className="v3-cadre">
            <table className="v3-table">
              <thead><tr><th scope="col">Tiroir</th>{MOIS.map((m) => <th key={m} scope="col">{m}</th>)}<th scope="col" className="is-total">Total</th></tr></thead>
              <tbody>
                {grille.map(({ t, mois }) => (
                  <tr key={t.id} className={choisi?.t.id === t.id ? "is-choisie" : ""}>
                    <th scope="row"><button type="button" onClick={() => setChoix({ t: t.id, m: null })}><b>{infoTiroir(t.nom)?.[1] ?? "—"}</b>{t.nom}</button></th>
                    {mois.map((l, m) => <Case key={m} n={l.length} trou={!l.length && mensuel(t.nom) && m < fin} futur={m >= fin} choisie={choisi?.t.id === t.id && choix.m === m}
                      libelle={`${t.nom}, ${MOIS_LONGS[m].toLowerCase()} : ${pl(l.length, "pièce")}`}
                      onChoisir={() => setChoix({ t: t.id, m })} onDepot={(f) => a.deposer(t.id, f.map((x) => ({ name: x.name, size: x.size, date: `${annee}-${String(m + 1).padStart(2, "0")}-15` })))} />)}
                    <td className="is-total">{mois.reduce((n, l) => n + l.length, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {ex && <p className="v3-pied"><NouveauDossier libelle="Ajouter un tiroir" onCreer={(n) => a.creerDossier(ex.id, n)} /><span className="u-reste" />{a.horsExercice(societe).map((h) => <button key={h.id} type="button" className="q-lien" onClick={() => setChoix({ t: h.id, m: null })}>{h.nom}</button>)}</p>}
        </section>
        <aside className="v3-volet" aria-label="Pièces choisies">
          {choix && a.id.get(choix.t) ? <VoletCase a={a} ui={ui} t={a.id.get(choix.t)} m={choix.m} annee={annee} onMois={(m) => setChoix({ ...choix, m })} /> : (
            <p className="v3-volet__vide">Choisissez une case : le tiroir et le mois s'ouvrent ici, avec leurs pièces.</p>
          )}
        </aside>
      </div>
      {voiles}
      <Annonce a={a.annonce} onFin={() => a.setAnnonce(null)} />
    </main>
  );
}
function Case({ n, trou, futur, choisie, libelle, onChoisir, onDepot }) {
  const [survol, setSurvol] = useState(false);
  return (
    <td className={`v3-case ${n ? "is-plein" : trou ? "is-trou" : futur ? "is-futur" : ""} ${choisie ? "is-choisie" : ""} ${survol ? "is-survol" : ""}`}
      onDragOver={(e) => (e.preventDefault(), setSurvol(true))} onDragLeave={() => setSurvol(false)}
      onDrop={(e) => { e.preventDefault(); setSurvol(false); const f = [...e.dataTransfer.files]; if (f.length) onDepot(f); }}>
      <button type="button" aria-label={libelle} aria-pressed={choisie} onClick={onChoisir}>{n || (trou ? "?" : "")}</button>
    </td>
  );
}
function VoletCase({ a, ui, t, m, annee, onMois }) {
  const fs = a.fichiersSous(t.id).filter((f) => m === null || (moisDe(f) === m && f.date.startsWith(String(annee))));
  return (
    <>
      <header className="v3-volet__tete">
        <div><h2>{t.nom}</h2><p>{m === null ? "Toute l'année" : `${MOIS_LONGS[m]} ${annee}`} · {pl(fs.length, "pièce")}</p></div>
        <Menu libelle={`Actions sur ${t.nom}`} items={itemsNoeud(a, t, ui)} />
      </header>
      {m !== null && (
        <span className="v3-volet__mois">
          <button type="button" className="q-lien" disabled={m === 0} onClick={() => onMois(m - 1)}>‹ {MOIS[Math.max(0, m - 1)]}</button>
          <button type="button" className="q-lien" onClick={() => onMois(null)}>L'année</button>
          <button type="button" className="q-lien" disabled={m === 11} onClick={() => onMois(m + 1)}>{MOIS[Math.min(11, m + 1)]} ›</button>
        </span>
      )}
      <Depot className="is-mince" onFichiers={(f) => a.deposer(t.id, f.map((x) => ({ name: x.name, size: x.size, date: m !== null ? `${annee}-${String(m + 1).padStart(2, "0")}-15` : undefined })))}
        libelle={m !== null ? `Déposer en ${MOIS_LONGS[m].toLowerCase()}` : "Déposer"} />
      <ul className="v-fichiers">
        {fs.map((f) => (
          <li key={f.id}>
            <button type="button" className="v-fichier" onClick={() => ui.apercu(f)}><IconeFichier f={f} /><span><b>{f.nom}</b><small>{dateLongue(f.date)}{f.parent !== t.id ? ` · ${a.id.get(f.parent)?.nom}` : ""}</small></span></button>
            <Menu libelle={`Actions sur ${f.nom}`} items={itemsNoeud(a, f, ui)} />
          </li>
        ))}
        {fs.length === 0 && <li className="v-vide">Aucune pièce : déposez celle {m !== null ? `de ${MOIS_LONGS[m].toLowerCase()}` : "de ce tiroir"}.</li>}
      </ul>
      <p className="v3-volet__pied"><NouveauDossier libelle="Nouveau sous-dossier" onCreer={(n) => a.creerDossier(t.id, n)} /></p>
    </>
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
.q-b.is-rouge { border-color:var(--rouge); background:var(--rouge); color:#fff; }
.q-b:disabled { cursor:default; opacity:.45; }
.q-fermer { display:grid; width:36px; height:36px; flex:none; place-items:center; border:0; border-radius:9px; background:var(--pale); color:var(--encre); }
.q-annonce .q-lien { margin-left:6px; }

.q-menu__bouton.is-sombre { color:var(--doux); }
.q-menu__bouton.is-sombre:hover { background:var(--tapis-2); color:var(--clair); }
.q-grande.is-large { width:min(980px, 100%); }
.q-tete { align-items:flex-end; }
.v-tete__actions { display:flex; flex-wrap:wrap; gap:8px; }
.v-chercher { position:relative; width:min(360px, 100%); }
.v-chercher .q-trouver { width:100%; }
.v-resultats { position:absolute; top:calc(100% + 8px); left:0; right:0; z-index:70; margin:0; padding:6px; border-radius:14px; background:#fff; color:var(--encre); list-style:none; box-shadow:0 26px 50px -20px rgb(0 0 0 / .8); }
.v-resultats.is-vide { padding:14px; font-size:14px; }
.v-resultats button { display:flex; width:100%; align-items:center; gap:10px; padding:8px 10px; border:0; border-radius:9px; background:none; text-align:left; }
.v-resultats button:hover { background:var(--pale); }
.v-resultats span { display:grid; min-width:0; }
.v-resultats small, .v-fichier small { overflow:hidden; color:var(--gris); font-size:12.5px; text-overflow:ellipsis; white-space:nowrap; }
.v-societes { display:flex; gap:8px; margin-top:22px; overflow-x:auto; scrollbar-width:thin; }
.v-societes button { display:flex; flex:none; align-items:baseline; gap:8px; padding:8px 14px; border:1px solid var(--trait); border-radius:10px; background:none; color:var(--doux); font-weight:600; }
.v-societes b { font:800 16px var(--titre); letter-spacing:.04em; }
.v-societes button[aria-checked="true"] { border-color:var(--clair); background:var(--clair); color:var(--encre); }
.v-voile__tete { display:flex; align-items:flex-start; gap:10px; padding:22px 24px 12px 34px; }
.v-voile__tete > div { flex:1; min-width:0; }
.v-voile__tete h2 { margin:0; font:800 32px/1 var(--titre); }
.v-voile__tete p { margin:6px 0 0; color:var(--gris); font-size:14px; }
.v-voile__pied { display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin:0; padding:14px 24px 20px 34px; color:var(--gris); font-size:14px; }
.v-depot { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; margin:6px 24px 6px 34px; padding:14px 16px; border:2px dashed var(--ligne); border-radius:12px; color:var(--gris); font-size:14px; transition:border-color .15s, background .15s; }
.v-depot.is-survol { border-color:var(--bleu); background:var(--bleu-pale); color:var(--bleu); }
.v-depot.is-mince { margin:0; padding:8px 10px; }
.v-depot__bouton { display:inline-flex; align-items:center; gap:7px; height:32px; padding:0 12px; border:1px solid var(--ligne); border-radius:8px; background:#fff; color:var(--encre); font-size:13.5px; font-weight:600; }
.v-depot__bouton:hover { border-color:var(--encre); }
.v-depot__bouton svg { width:15px; height:15px; }
.v-sous { display:flex; flex-wrap:wrap; gap:6px 12px; margin:8px 24px 0 34px; color:var(--gris); font-size:13.5px; }
.v-sous b { color:var(--encre); font-weight:600; }
.v-fichiers { display:grid; margin:8px 0 0; padding:0 24px 0 34px; list-style:none; }
.v-fichiers li { display:flex; align-items:center; gap:6px; border-bottom:1px solid var(--filet); }
.v-fichier { display:flex; min-width:0; flex:1; align-items:center; gap:12px; padding:9px 4px; border:0; background:none; text-align:left; }
.v-fichier:hover b { text-decoration:underline; text-underline-offset:3px; }
.v-fichier > svg { color:var(--gris); }
.v-fichier span { display:grid; min-width:0; }
.v-fichier b { font-weight:600; }
.v-vide { padding:18px 4px; color:var(--gris); font-size:14px; }
.v-apercu { display:grid; place-items:center; margin:4px 24px 0 34px; padding:26px; border-radius:12px; background:var(--pale); }
.v-apercu__page { display:grid; width:150px; height:196px; place-items:center; align-content:center; gap:8px; border-radius:4px; background:#fff; color:var(--gris); box-shadow:0 10px 24px -14px rgb(0 0 0 / .5); }
.v-apercu__page svg { width:42px; height:42px; }
.v-arbre, .v-arbre ul { margin:0; padding:0; list-style:none; }
.v-arbre { max-height:60vh; overflow:auto; padding:0 24px 22px 34px; }
.v-arbre__ligne { display:flex; align-items:center; gap:2px; }
.v-arbre__plier { display:grid; width:28px; height:28px; place-items:center; border:0; border-radius:6px; background:none; color:var(--gris); }
.v-arbre__plier svg { width:15px; height:15px; transition:transform .15s; }
.v-arbre__nom { flex:1; padding:6px 8px; border:0; border-radius:8px; background:none; text-align:left; }
.v-arbre__nom:hover:not(:disabled) { background:var(--bleu-pale); color:var(--bleu); }
.v-arbre__nom:disabled { color:var(--gris); cursor:default; }
.v-form { display:grid; gap:14px; padding:24px 24px 22px 34px; }
.v-form h2 { margin:0; font:800 30px var(--titre); }
.v-form label { display:grid; gap:6px; font-size:14px; font-weight:600; }
.v-form input, .v-nouveau input, .v-nom { height:40px; padding:0 12px; border:1px solid var(--ligne); border-radius:10px; background:#fff; color:var(--encre); font:inherit; }
.v-form input:focus, .v-nouveau input:focus { border-color:var(--bleu); outline:none; box-shadow:0 0 0 3px rgb(61 87 216 / .16); }
.v-form__pied { display:flex; justify-content:flex-end; gap:8px; }
.v-nouveau { display:flex; gap:8px; width:100%; }
.v-nouveau input { min-width:0; flex:1; height:34px; }

/* 1. Le meuble */
.v1-meuble { margin-top:26px; padding:0 0 18px; border-radius:18px 18px 10px 10px; background:linear-gradient(#3A4451, #2E3742); box-shadow:inset 0 2px 0 rgb(255 255 255 / .06), 0 30px 50px -30px #000; }
.v1-fronton { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; padding:16px 22px; border-bottom:3px solid var(--profond); }
.v1-plaque { padding:5px 14px; border-radius:4px; background:var(--kraft); color:var(--encre); font:800 18px var(--titre); letter-spacing:.06em; box-shadow:inset 0 -2px 0 var(--kraft-2); }
.v1-exercices { display:flex; gap:4px; padding:4px; border-radius:12px; background:var(--profond); }
.v1-exercices button { height:34px; padding:0 16px; border:0; border-radius:9px; background:none; color:var(--doux); font:800 20px var(--titre); }
.v1-exercices button[aria-selected="true"] { background:var(--clair); color:var(--encre); }
.v1-exercices.is-clair { background:var(--pale); }
.v1-exercices.is-clair button { color:var(--gris); }
.v1-exercices.is-clair button[aria-selected="true"] { background:var(--encre); color:#fff; }
.v1-tiroirs { display:grid; grid-template-columns:repeat(auto-fill, minmax(300px, 1fr)); gap:14px; margin:0; padding:18px 22px 0; list-style:none; }
.v1-tiroir { position:relative; display:grid; width:100%; grid-template-columns:auto 1fr auto; grid-template-areas:"sigle nom compte" "mois mois mois"; align-items:center; gap:10px 14px; padding:16px 18px 14px; border:0; border-radius:10px; background:#fff; color:var(--encre); text-align:left;
  box-shadow:inset 0 -4px 0 var(--ligne), 0 10px 18px -12px #000; transition:transform .18s var(--courbe), box-shadow .18s var(--courbe); }
.v1-tiroir:hover { transform:translateY(4px) scale(1.01); box-shadow:inset 0 -4px 0 var(--ligne), 0 18px 26px -14px #000; }
.v1-tiroir__sigle { grid-area:sigle; display:grid; min-width:54px; height:40px; place-items:center; padding:0 8px; border:2px solid var(--encre); border-radius:6px; font:800 20px var(--titre); letter-spacing:.05em; }
.v1-tiroir__nom { grid-area:nom; display:grid; min-width:0; }
.v1-tiroir__nom b { font:800 22px/1 var(--titre); text-transform:capitalize; }
.v1-tiroir__nom small { color:var(--gris); font-size:13px; }
.v1-tiroir__compte { grid-area:compte; font:800 30px var(--titre); }
.v1-tiroir__poignee { position:absolute; top:-1px; left:50%; width:64px; height:9px; border-radius:0 0 8px 8px; background:var(--ligne); transform:translateX(-50%); }
.v1-tiroir__mois { grid-area:mois; display:grid; grid-template-columns:repeat(12, 1fr); gap:3px; }
.v1-tiroir__mois i { height:8px; border-radius:2px; background:var(--filet); }
.v1-tiroir__mois i.is-plein { background:var(--encre); }
.v1-tiroir__mois i.is-trou { background:repeating-linear-gradient(45deg, var(--kraft) 0 2px, transparent 2px 5px); box-shadow:inset 0 0 0 1px var(--kraft); }
.v1-ajout { display:grid; place-items:center; min-height:96px; padding:12px; border:2px dashed #55606D; border-radius:10px; }
.v1-ajout .q-lien { color:var(--clair); }
.v1-ajout .v-nouveau input { background:#fff; }
.v1-hors { margin-top:26px; }
.v1-hors h2 { margin:0 0 10px; color:var(--clair); font:800 26px var(--titre); }
.v1-hors ul { display:flex; flex-wrap:wrap; gap:12px; margin:0; padding:0; list-style:none; }
.v1-chemise { display:grid; min-width:220px; padding:16px 18px 14px; border:0; border-radius:4px 14px 10px 10px; background:var(--kraft); color:var(--encre); text-align:left; box-shadow:0 12px 20px -14px #000; }
.v1-chemise b { font:800 22px var(--titre); }
.v1-chemise small { font-size:13px; }
.v1-mois { display:flex; gap:4px; margin:0 24px 6px 34px; overflow-x:auto; scrollbar-width:thin; }
.v1-mois button { display:grid; flex:none; justify-items:center; min-width:54px; padding:6px 8px; border:1px solid var(--filet); border-radius:9px; background:#fff; font-size:13px; font-weight:600; }
.v1-mois button small { color:var(--gris); font-size:12px; }
.v1-mois button.is-trou { border-color:var(--kraft); background:var(--ambre-pale); }
.v1-mois button[aria-selected="true"] { border-color:var(--encre); background:var(--encre); color:#fff; }
.v1-mois button[aria-selected="true"] small { color:#cfd5dc; }

/* 2. Le chemin */
.v2-fil { display:flex; flex-wrap:wrap; align-items:center; gap:2px; margin-top:22px; color:var(--doux); }
.v2-fil span { display:inline-flex; align-items:center; gap:2px; }
.v2-fil button { padding:4px 8px; border:0; border-radius:7px; background:none; color:var(--clair); font-weight:600; }
.v2-fil button:hover { background:var(--tapis-2); }
.v2-colonnes { display:flex; gap:14px; margin-top:14px; padding-bottom:12px; overflow-x:auto; scroll-snap-type:x proximity; scrollbar-width:thin; }
.v2-col { display:flex; flex:none; width:300px; max-height:calc(100vh - 290px); min-height:420px; flex-direction:column; border-radius:14px; background:#fff; color:var(--encre); scroll-snap-align:end; box-shadow:var(--ombre); animation:v-glisse .22s var(--courbe) both; }
@keyframes v-glisse { from { opacity:0; transform:translateX(16px); } }
.v2-col > header { display:flex; align-items:baseline; justify-content:space-between; gap:8px; padding:14px 16px 10px; border-bottom:1px solid var(--filet); }
.v2-col > header b { overflow:hidden; font:800 22px var(--titre); text-overflow:ellipsis; white-space:nowrap; }
.v2-col > header small { flex:none; color:var(--gris); font-size:12.5px; }
.v2-col ul { flex:1; margin:0; padding:6px; overflow-y:auto; list-style:none; }
.v2-col > footer { display:grid; gap:8px; padding:10px 12px 12px; border-top:1px solid var(--filet); }
.v2-ligne { display:flex; align-items:center; border-radius:10px; }
.v2-ligne > button { display:flex; min-width:0; flex:1; align-items:center; gap:10px; padding:8px; border:0; border-radius:10px; background:none; text-align:left; }
.v2-ligne > button > span:not(.v2-sigle) { display:grid; min-width:0; flex:1; }
.v2-ligne b { overflow:hidden; font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
.v2-ligne small { color:var(--gris); font-size:12.5px; }
.v2-ligne > button > svg { color:var(--gris); }
.v2-ligne:hover { background:var(--pale); }
.v2-ligne.is-ouvert { background:var(--encre); color:#fff; }
.v2-ligne.is-ouvert small, .v2-ligne.is-ouvert svg, .v2-ligne.is-ouvert .q-menu__bouton { color:#cfd5dc; }
.v2-ligne.is-survol { background:var(--bleu-pale); box-shadow:inset 0 0 0 2px var(--bleu); }
.v2-sigle { display:grid; min-width:40px; height:30px; flex:none; place-items:center; padding:0 5px; border:1.5px solid currentColor; border-radius:6px; font:800 15px var(--titre); letter-spacing:.04em; }
.v2-sigle.is-societe { border:0; background:var(--kraft); color:var(--encre); }
.v2-sigle.is-annee { border-style:dashed; }
.v2-fleche { margin-left:auto; }
.v2-col.is-apercu { width:340px; padding-bottom:16px; }
.v2-col.is-apercu .v-apercu { margin:14px 16px 0; }
.v2-col.is-apercu h2 { margin:14px 16px 0; font:800 26px/1.05 var(--titre); }
.v2-col.is-apercu .q-doux { margin:6px 16px 0; }
.v2-apercu__actions { display:flex; flex-wrap:wrap; gap:8px; margin:14px 16px 0; }

/* 3. Le calendrier */
.v3-plan { display:grid; grid-template-columns:minmax(0, 1fr) 340px; gap:18px; margin-top:20px; align-items:start; }
.v3-feuille { min-width:0; border-radius:16px; background:#fff; color:var(--encre); box-shadow:var(--ombre); }
.v3-feuille__tete { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; padding:16px 18px; }
.v3-legende { display:flex; align-items:center; gap:8px; color:var(--gris); font-size:13px; }
.v3-legende i { display:inline-block; width:14px; height:14px; border-radius:4px; }
.v3-legende i.is-plein { background:var(--encre); }
.v3-legende i.is-trou { background:var(--ambre-pale); box-shadow:inset 0 0 0 1.5px var(--kraft); margin-left:8px; }
.v3-cadre { overflow-x:auto; padding:0 18px 4px; }
.v3-table { width:100%; min-width:760px; border-collapse:separate; border-spacing:4px; font-size:13.5px; }
.v3-table thead th { padding:4px; color:var(--gris); font-size:12.5px; font-weight:600; text-align:center; }
.v3-table thead th:first-child { text-align:left; }
.v3-table tbody th { width:150px; }
.v3-table tbody th button { display:flex; width:100%; align-items:center; gap:10px; padding:6px 8px; border:0; border-radius:8px; background:none; font-weight:600; text-align:left; text-transform:capitalize; }
.v3-table tbody th button:hover { background:var(--pale); }
.v3-table tbody th b { min-width:42px; padding:2px 4px; border:1.5px solid var(--encre); border-radius:5px; font:800 14px var(--titre); text-align:center; text-transform:none; }
.v3-table tr.is-choisie th button { background:var(--encre); color:#fff; }
.v3-table tr.is-choisie th b { border-color:#fff; }
.v3-case { padding:0; }
.v3-case button { width:100%; height:40px; border:0; border-radius:8px; background:var(--pale); color:var(--gris); font:800 18px var(--titre); transition:transform .12s; }
.v3-case.is-plein button { background:var(--encre); color:#fff; }
.v3-case.is-trou button { background:var(--ambre-pale); color:var(--ambre); box-shadow:inset 0 0 0 1.5px var(--kraft); }
.v3-case.is-futur button { background:none; box-shadow:inset 0 0 0 1px var(--filet); }
.v3-case button:hover { transform:scale(1.06); }
.v3-case.is-choisie button { outline:3px solid var(--bleu); outline-offset:1px; }
.v3-case.is-survol button { background:var(--bleu-pale); color:var(--bleu); box-shadow:inset 0 0 0 2px var(--bleu); }
.v3-table .is-total { width:56px; color:var(--encre); font:800 18px var(--titre); text-align:center; }
.v3-pied { display:flex; flex-wrap:wrap; align-items:center; gap:10px 16px; margin:0; padding:12px 18px 16px; border-top:1px solid var(--filet); }
.v3-volet { position:sticky; top:16px; display:grid; align-content:start; gap:10px; min-height:300px; padding:18px; border-radius:16px; background:#fff; color:var(--encre); box-shadow:var(--ombre); }
.v3-volet__vide { margin:auto 0; color:var(--gris); text-align:center; }
.v3-volet__tete { display:flex; align-items:flex-start; gap:8px; }
.v3-volet__tete > div { flex:1; }
.v3-volet__tete h2 { margin:0; font:800 30px/1 var(--titre); text-transform:capitalize; }
.v3-volet__tete p { margin:4px 0 0; color:var(--gris); font-size:14px; }
.v3-volet__mois { display:flex; justify-content:space-between; }
.v3-volet__mois .q-lien:disabled { opacity:.35; cursor:default; }
.v3-volet .v-fichiers { padding:0; max-height:50vh; overflow:auto; }
.v3-volet__pied { margin:4px 0 0; }

@media (max-width: 1023px) {
  .v3-plan { grid-template-columns:minmax(0, 1fr); }
  .v3-volet { position:static; }
}
@media (max-width: 640px) {
  .q-coin__outils { flex-wrap:wrap; justify-content:flex-end; min-width:0; }
  .q-coin__outils .q-pastille:not(.is-claire) { width:34px; padding:0; justify-content:center; font-size:0; gap:0; }
  .q-coin__outils .q-pastille b { display:none; }
  .v1-tiroirs { grid-template-columns:minmax(0, 1fr); padding:14px 12px 0; }
  .v1-fronton { padding:12px; }
  .v2-col { width:min(86vw, 300px); }
  .v-voile__tete, .v-voile__pied { padding-left:24px; padding-right:16px; }
  .v-depot, .v-fichiers, .v-sous, .v-apercu, .v1-mois { margin-left:24px !important; margin-right:16px !important; }
  .v-fichiers { padding:0; }
}
@media (prefers-reduced-motion: reduce) { .q-racine *, .q-racine *::before { animation:none !important; transition:none !important; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [{ id: "1", lib: "1 · Le meuble" }, { id: "2", lib: "2 · Le chemin" }, { id: "3", lib: "3 · Le calendrier" }];
function App() {
  const [dir, setDir] = useState(() => new URLSearchParams(location.search).get("d") ?? "1");
  useEffect(() => history.replaceState(null, "", `?d=${dir}`), [dir]);
  const [demo, setDemo] = useState(true);
  const b = (actif) => ({ height: 30, padding: "0 11px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer", font: "13px system-ui" });
  return (
    <div className="q-racine">
      <style>{css}</style>
      {dir === "1" ? <Meuble key="1" /> : dir === "2" ? <Chemin key="2" /> : <Calendrier key="3" />}
      <nav aria-label="Démonstration" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 12, maxWidth: "calc(100vw - 24px)", zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .45)" }}>
        <button onClick={() => setDemo((v) => !v)} aria-expanded={demo} style={b(false)}>{demo ? "×" : "Démo"}</button>
        {demo && DIRECTIONS.map((x) => <button key={x.id} onClick={() => (setDir(x.id), scrollTo(0, 0))} aria-current={dir === x.id ? "page" : undefined} style={b(dir === x.id)}>{x.lib}</button>)}
      </nav>
    </div>
  );
}
createRoot(document.getElementById("app")).render(<App />);
