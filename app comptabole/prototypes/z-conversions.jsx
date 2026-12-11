// Maquette (non livrée) : Conversions (/conversions) refait de zéro sur la table (tapis encre, feuilles blanches). Rien de l'ancien
// écran : ni onglets à étapes numérotées, ni dialogue de colonnes, ni bandeau « Télécharger tout » détaché.
// On garde ce qui existe : PDF → Excel (tableaux seulement, toutes les pages dans une feuille, montants convertis en nombres,
// modèle du cabinet, fichier .txt d'écritures pour un compte de banque) et Excel → PDF (choix des feuilles et tableaux, en-tête du
// cabinet) ; un aperçu par fichier ; le téléchargement groupé.
//   1. L'établi : on dépose, chaque fichier devient une fiche ; la fiche cliquée s'ouvre sur place avec ses réglages et son aperçu.
//   2. Les deux casiers : PDF → Excel à gauche, Excel → PDF à droite ; chaque casier a ses réglages, communs à ses fichiers.
//   3. La file : une seule file, le sens se déduit du fichier ; une ligne par fichier, l'aperçu se déplie dessous.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight, Check, ChevronDown, Download, FileSpreadsheet, FileText, Landmark, Loader2, Plus, RotateCcw, Trash2, Upload,
} from "lucide-react";
import { Coin, Demo, Menu, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const FICHIERS = [
  { id: "f1", nom: "Releve_BIAT_novembre_2026.pdf", sens: "pdf", pages: 6, tableaux: 6, etat: "pret", taille: "412 Ko" },
  { id: "f2", nom: "Facture_Oliva_Iberica_FV-0244.pdf", sens: "pdf", pages: 2, tableaux: 1, etat: "pret", taille: "188 Ko" },
  { id: "f3", nom: "Balance_Amilcar_2025.xlsx", sens: "xls", feuilles: ["Balance", "Grand livre", "Notes"], etat: "pret", taille: "96 Ko" },
  { id: "f4", nom: "Scan_contrat_bail.pdf", sens: "pdf", pages: 9, tableaux: 0, etat: "vide", taille: "2,4 Mo" },
  { id: "f5", nom: "Etat_stock_decembre.xlsx", sens: "xls", feuilles: ["Lots"], etat: "lecture", taille: "54 Ko" },
];
const APERCU_PDF = [
  ["Date", "Libellé", "Débit", "Crédit", "Solde"],
  ["02/11/2026", "VIR RECU OLIVA IBERICA", "", "61 236,000", "184 512,340"],
  ["04/11/2026", "PRLV STEG", "412,800", "", "184 099,540"],
  ["07/11/2026", "CHQ 0045871", "12 000,000", "", "172 099,540"],
  ["11/11/2026", "COM TENUE COMPTE", "18,500", "", "172 081,040"],
];
const APERCU_XLS = [
  ["Compte", "Intitulé", "Débit", "Crédit"],
  ["101000", "Capital social", "", "50 000,000"],
  ["213000", "Constructions", "180 000,000", ""],
  ["401100", "Fournisseurs", "", "32 418,600"],
  ["532100", "BIAT", "172 081,040", ""],
];
const OPTIONS_PDF = [
  { k: "tableaux", lib: "Tableaux seulement", aide: "Ignore le texte autour des tableaux." },
  { k: "unique", lib: "Toutes les pages dans une seule feuille", aide: "Sinon, une feuille par page." },
  { k: "nombres", lib: "Montants en nombres", aide: "« 1 234,500 » devient un nombre que l'on peut additionner." },
  { k: "modele", lib: "Modèle du cabinet", aide: "En-tête CamConsult, colonnes figées, largeurs ajustées." },
];

function useConversions(initial = FICHIERS) {
  const [fichiers, setFichiers] = useState(initial);
  const [opts, setOpts] = useState({ tableaux: true, unique: false, nombres: true, modele: true, banque: "", entete: true });
  const [dire, annonce] = useAnnonce();
  const retirer = (f) => {
    const avant = fichiers;
    setFichiers((x) => x.filter((y) => y.id !== f.id));
    dire(`« ${f.nom} » retiré`, () => setFichiers(avant));
  };
  const ajouter = () => setFichiers((x) => [...x, { id: `n${x.length}`, nom: `Releve_ATB_decembre_2026.pdf`, sens: "pdf", pages: 3, tableaux: 3, etat: "pret", taille: "220 Ko" }]);
  return { fichiers, setFichiers, opts, setOpts, dire, annonce, retirer, ajouter };
}
const prets = (fs) => fs.filter((f) => f.etat === "pret");
const sortie = (f) => (f.sens === "pdf" ? f.nom.replace(/\.pdf$/i, ".xlsx") : f.nom.replace(/\.xlsx?$/i, ".pdf"));

/* ---------------------------------------------------------------- Pièces communes */
function Depot({ c, sombre, texte = "Déposez des PDF ou des classeurs Excel" }) {
  return (
    <button type="button" className={`z-depot ${sombre ? "is-sombre" : ""}`} onClick={c.ajouter}>
      <Upload aria-hidden="true" />
      <span><b>{texte}</b><small>ou cliquez pour les choisir. Plusieurs fichiers à la fois ; rien ne quitte le cabinet.</small></span>
    </button>
  );
}
function Etat({ f }) {
  if (f.etat === "lecture") return <span className="q-ton is-gris"><Loader2 className="z-tourne" aria-hidden="true" />Lecture…</span>;
  if (f.etat === "vide") return <span className="q-ton is-ambre">Aucun tableau trouvé</span>;
  return <span className="q-ton is-vert"><Check aria-hidden="true" />{f.sens === "pdf" ? `${f.tableaux} tableau${f.tableaux > 1 ? "x" : ""}` : `${f.feuilles.length} feuille${f.feuilles.length > 1 ? "s" : ""}`}</span>;
}
function Apercu({ f }) {
  const lignes = f.sens === "pdf" ? APERCU_PDF : APERCU_XLS;
  if (f.etat === "vide") return <p className="q-vide">Ce PDF est une image scannée sans tableau lisible. Essayez sans « Tableaux seulement » pour récupérer le texte.</p>;
  return (
    <div className={`z-apercu ${f.sens === "pdf" ? "is-tableur" : "is-page"}`}>
      {f.sens === "xls" && <div className="z-apercu__entete"><b>CamConsult</b><span>{f.nom.replace(/\.xlsx?$/i, "").replaceAll("_", " ")}</span></div>}
      <div className="q-defile">
        <table className="q-table">
          <caption className="sr-only">Aperçu de {sortie(f)}</caption>
          <thead><tr>{lignes[0].map((h, i) => <th key={h} scope="col" className={i > 1 ? "is-n" : ""}>{h}</th>)}</tr></thead>
          <tbody>{lignes.slice(1).map((l) => <tr key={l.join()}>{l.map((v, i) => <td key={i} className={i > 1 ? "is-n" : ""}>{v}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <small className="z-apercu__pied">{f.sens === "pdf" ? "Page 1 sur " + f.pages + " · " : ""}5 premières lignes</small>
    </div>
  );
}
function Interrupteur({ lib, aide, actif, onChange }) {
  return (
    <label className="z-inter">
      <input type="checkbox" checked={actif} onChange={(e) => onChange(e.target.checked)} />
      <span className="z-inter__piste" aria-hidden="true" />
      <span><b>{lib}</b>{aide && <small>{aide}</small>}</span>
    </label>
  );
}
function ReglagesPdf({ c }) {
  return (
    <div className="z-reglages">
      {OPTIONS_PDF.map((o) => <Interrupteur key={o.k} lib={o.lib} aide={o.aide} actif={c.opts[o.k]} onChange={(v) => c.setOpts((x) => ({ ...x, [o.k]: v }))} />)}
      <div className="z-banque">
        <Landmark aria-hidden="true" />
        <span><b>Écritures pour un compte de banque</b><small>Ajoute un fichier .txt d'écritures prêt à importer.</small></span>
        <Menu libelle="Compte de banque" texte={c.opts.banque || "Aucun"} icone={ChevronDown} items={[
          { lib: "Aucun", icone: Check, onClick: () => c.setOpts((x) => ({ ...x, banque: "" })) },
          { lib: "532100 BIAT", icone: Landmark, onClick: () => c.setOpts((x) => ({ ...x, banque: "532100 BIAT" })) },
          { lib: "532200 ATB", icone: Landmark, onClick: () => c.setOpts((x) => ({ ...x, banque: "532200 ATB" })) },
        ]} />
      </div>
    </div>
  );
}
function ReglagesXls({ f, c }) {
  const [choisies, setChoisies] = useState(f?.feuilles ?? ["Balance"]);
  return (
    <div className="z-reglages">
      {f && (
        <fieldset className="z-feuilles">
          <legend>Feuilles à mettre en PDF</legend>
          {f.feuilles.map((n) => (
            <label key={n}><input type="checkbox" checked={choisies.includes(n)} onChange={(e) => setChoisies((x) => (e.target.checked ? [...x, n] : x.filter((y) => y !== n)))} />{n}</label>
          ))}
        </fieldset>
      )}
      <Interrupteur lib="En-tête du cabinet" aide="Nom, adresse et matricule fiscal de CamConsult en haut de chaque page." actif={c.opts.entete} onChange={(v) => c.setOpts((x) => ({ ...x, entete: v }))} />
    </div>
  );
}
function TeteConv({ c, sous }) {
  const n = prets(c.fichiers).length;
  return (
    <header className="u-tete">
      <div><h1>Conversions</h1><p>{sous}</p></div>
      <span className="u-tete__actions">
        <button type="button" className="q-b is-clair" disabled={!n} onClick={() => c.dire(`${n} fichiers convertis : CamConsult-conversions.zip`)}><Download aria-hidden="true" />Tout télécharger ({n})</button>
        <Menu libelle="Plus d'actions" sombre items={[
          { lib: "Vider la liste", icone: RotateCcw, rouge: true, onClick: () => { const a = c.fichiers; c.setFichiers([]); c.dire("Liste vidée", () => c.setFichiers(a)); } },
        ]} />
      </span>
    </header>
  );
}

/* ---------------------------------------------------------------- 1. L'établi */
function Etabli() {
  const c = useConversions();
  const [ouvert, setOuvert] = useState("f1");
  return (
    <main className="q-page">
      <Coin />
      <TeteConv c={c} sous="Déposez vos fichiers : un PDF devient un classeur Excel, un classeur devient un PDF. Cliquez un fichier pour le régler et le voir." />
      <Depot c={c} sombre />
      <ul className="z1-fiches">
        {c.fichiers.map((f) => {
          const o = ouvert === f.id;
          return (
            <li key={f.id} className={`z1-fiche ${o ? "is-ouverte" : ""}`}>
              <button type="button" className="z1-fiche__tete" aria-expanded={o} onClick={() => setOuvert(o ? null : f.id)} disabled={f.etat === "lecture"}>
                {f.sens === "pdf" ? <FileText aria-hidden="true" /> : <FileSpreadsheet aria-hidden="true" />}
                <span className="z1-nom"><b>{f.nom}</b><small>{f.taille} <ArrowRight aria-hidden="true" /> {sortie(f)}</small></span>
                <Etat f={f} />
                <ChevronDown className="z1-fleche" aria-hidden="true" />
              </button>
              {o && (
                <div className="z1-corps">
                  {f.sens === "pdf" ? <ReglagesPdf c={c} /> : <ReglagesXls f={f} c={c} />}
                  <Apercu f={f} />
                  <div className="z1-gestes">
                    <button type="button" className="q-b is-petit" onClick={() => c.retirer(f)}><Trash2 aria-hidden="true" />Retirer</button>
                    <span className="z-reste" />
                    <button type="button" className="q-b is-plein is-petit" disabled={f.etat !== "pret"} onClick={() => c.dire(`${sortie(f)} téléchargé`)}><Download aria-hidden="true" />Télécharger {f.sens === "pdf" ? "l'Excel" : "le PDF"}</button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {!c.fichiers.length && <p className="q-vide z-vide-sombre">Aucun fichier. Déposez un relevé bancaire, une facture ou un classeur pour commencer.</p>}
      {c.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Les deux casiers */
function Casiers() {
  const c = useConversions();
  const [vu, setVu] = useState(null);
  const casier = (sens) => {
    const fs = c.fichiers.filter((f) => f.sens === sens);
    const n = prets(fs).length;
    return (
      <section className="z2-casier" aria-labelledby={`z2-${sens}`}>
        <header>
          <h2 id={`z2-${sens}`}>{sens === "pdf" ? <>PDF <ArrowRight aria-hidden="true" /> Excel</> : <>Excel <ArrowRight aria-hidden="true" /> PDF</>}</h2>
          <p>{sens === "pdf" ? "Relevés, factures, états : leurs tableaux deviennent des feuilles Excel." : "Un classeur mis en page, prêt à envoyer ou à imprimer."}</p>
        </header>
        <Depot c={c} texte={sens === "pdf" ? "Déposez des PDF" : "Déposez des classeurs Excel"} />
        <details className="z2-reglages">
          <summary>Réglages du casier</summary>
          {sens === "pdf" ? <ReglagesPdf c={c} /> : <ReglagesXls c={c} />}
        </details>
        <ul className="z2-liste">
          {fs.map((f) => {
            const o = vu === f.id;
            return (
              <li key={f.id} className={o ? "is-ouvert" : ""}>
                <div className="z2-ligne">
                  <button type="button" className="z2-nom" aria-expanded={o} onClick={() => setVu(o ? null : f.id)} disabled={f.etat === "lecture"}><b>{f.nom}</b><small>{f.taille}</small></button>
                  <Etat f={f} />
                  <Menu libelle={`Actions sur ${f.nom}`} items={[
                    f.etat === "pret" && { lib: "Télécharger", icone: Download, onClick: () => c.dire(`${sortie(f)} téléchargé`) },
                    { lib: "Retirer", icone: Trash2, rouge: true, onClick: () => c.retirer(f) },
                  ]} />
                </div>
                {o && <Apercu f={f} />}
              </li>
            );
          })}
          {!fs.length && <li className="q-vide">Aucun fichier dans ce casier.</li>}
        </ul>
        <footer>
          <button type="button" className="q-b is-plein" disabled={!n} onClick={() => c.dire(`${n} fichier${n > 1 ? "s" : ""} téléchargé${n > 1 ? "s" : ""}`)}><Download aria-hidden="true" />Télécharger {n ? `les ${n}` : ""}</button>
        </footer>
      </section>
    );
  };
  return (
    <main className="q-page">
      <Coin />
      <TeteConv c={c} sous="Deux casiers, un par sens. Chaque casier garde ses réglages pour tous ses fichiers ; cliquez un fichier pour voir son aperçu." />
      <div className="z2-deux">{casier("pdf")}{casier("xls")}</div>
      {c.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 3. La file */
function LaFile() {
  const c = useConversions();
  const [vu, setVu] = useState("f3");
  const [reglages, setReglages] = useState(false);
  return (
    <main className="q-page">
      <Coin />
      <TeteConv c={c} sous="Une seule file : le sens se déduit du fichier. Les réglages valent pour toute la file ; l'aperçu se déplie sous le fichier." />
      <div className="z3-barre">
        <button type="button" className="q-b is-fantome" onClick={c.ajouter}><Plus aria-hidden="true" />Ajouter des fichiers</button>
        <button type="button" className="q-b is-fantome" aria-expanded={reglages} onClick={() => setReglages((v) => !v)}>Réglages<ChevronDown aria-hidden="true" /></button>
      </div>
      {reglages && (
        <div className="z3-reglages">
          <section><h2><FileText aria-hidden="true" />Pour les PDF</h2><ReglagesPdf c={c} /></section>
          <section><h2><FileSpreadsheet aria-hidden="true" />Pour les classeurs</h2><ReglagesXls c={c} /></section>
        </div>
      )}
      <ol className="z3-file">
        {c.fichiers.map((f) => {
          const o = vu === f.id;
          return (
            <li key={f.id} className={o ? "is-ouvert" : ""}>
              <div className="z3-ligne">
                <span className={`z3-sens is-${f.sens}`}>{f.sens === "pdf" ? "PDF → XLSX" : "XLSX → PDF"}</span>
                <button type="button" className="z3-nom" aria-expanded={o} onClick={() => setVu(o ? null : f.id)} disabled={f.etat === "lecture"}>{f.nom}</button>
                <Etat f={f} />
                <button type="button" className="q-menu__bouton" aria-label={`Télécharger ${sortie(f)}`} disabled={f.etat !== "pret"} onClick={() => c.dire(`${sortie(f)} téléchargé`)}><Download aria-hidden="true" /></button>
                <button type="button" className="q-menu__bouton" aria-label={`Retirer ${f.nom}`} onClick={() => c.retirer(f)}><Trash2 aria-hidden="true" /></button>
              </div>
              {o && <div className="z3-corps">{f.sens === "xls" && <ReglagesXls f={f} c={c} />}<Apercu f={f} /></div>}
            </li>
          );
        })}
      </ol>
      {!c.fichiers.length && <Depot c={c} sombre />}
      {c.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.z-reste { flex:1; }
.z-vide-sombre { margin-top:16px; color:var(--doux); border-color:var(--trait); }
.z-tourne { animation:z-tour 1s linear infinite; } @keyframes z-tour { to { transform:rotate(360deg); } }
.z-depot { display:flex; align-items:center; gap:16px; width:100%; margin-top:22px; padding:22px 24px; border:2px dashed var(--ligne); border-radius:16px; background:none; color:var(--gris); text-align:left; }
.z-depot > svg { width:30px; height:30px; }
.z-depot > span { display:grid; } .z-depot b { color:var(--encre); font-size:16px; } .z-depot small { font-size:13.5px; }
.z-depot:hover { border-color:var(--encre); }
.z-depot.is-sombre { border-color:var(--trait); color:var(--doux); } .z-depot.is-sombre b { color:var(--clair); }
.z-depot.is-sombre:hover { border-color:var(--doux); background:var(--tapis-2); }
.z-reglages { display:grid; align-content:start; gap:10px; }
.z-inter { display:flex; align-items:flex-start; gap:12px; cursor:pointer; }
.z-inter input { position:absolute; opacity:0; }
.z-inter__piste { position:relative; width:38px; height:22px; flex:none; margin-top:1px; border-radius:99px; background:var(--ligne); transition:background .15s; }
.z-inter__piste::after { content:""; position:absolute; top:3px; left:3px; width:16px; height:16px; border-radius:50%; background:#fff; transition:transform .15s var(--courbe); }
.z-inter input:checked + .z-inter__piste { background:var(--encre); }
.z-inter input:checked + .z-inter__piste::after { transform:translateX(16px); }
.z-inter input:focus-visible + .z-inter__piste { outline:2px solid var(--bleu); outline-offset:2px; }
.z-inter > span:last-child { display:grid; } .z-inter b { font-size:14px; } .z-inter small { color:var(--gris); font-size:12.5px; }
.z-banque { display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:10px 12px; border-radius:10px; background:var(--pale); }
.z-banque > svg { color:var(--gris); }
.z-banque > span { display:grid; flex:1 1 200px; } .z-banque b { font-size:14px; } .z-banque small { color:var(--gris); font-size:12.5px; }
.z-feuilles { display:flex; flex-wrap:wrap; gap:6px 16px; margin:0; padding:0; border:0; }
.z-feuilles legend { width:100%; margin-bottom:4px; font-size:14px; font-weight:700; }
.z-feuilles label { display:inline-flex; align-items:center; gap:6px; font-size:14px; }
.z-feuilles input { width:16px; height:16px; accent-color:var(--encre); }
.z-apercu { min-width:0; padding:10px 12px; border:1px solid var(--filet); border-radius:12px; background:#fff; color:var(--encre); }
.z-apercu.is-tableur .q-table td, .z-apercu.is-tableur .q-table th { border:1px solid var(--filet); font-size:12.5px; padding:4px 8px; }
.z-apercu.is-tableur .q-table thead th { background:#EEF3EE; color:#2F5D3A; }
.z-apercu.is-page { box-shadow:0 10px 24px -18px rgb(0 0 0 / .6); }
.z-apercu.is-page .q-table { font-size:12.5px; } .z-apercu.is-page .q-table th, .z-apercu.is-page .q-table td { padding:4px 8px; }
.z-apercu__entete { display:flex; justify-content:space-between; gap:10px; margin-bottom:8px; padding-bottom:6px; border-bottom:2px solid var(--encre); font-size:12.5px; }
.z-apercu__entete b { font:800 16px var(--titre); }
.z-apercu__pied { display:block; margin-top:6px; color:var(--gris); font-size:12px; }
/* 1 */
.z1-fiches { display:grid; gap:8px; margin:16px 0 0; padding:0; list-style:none; }
.z1-fiche { border-radius:14px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.z1-fiche__tete { display:grid; grid-template-columns:24px minmax(0, 1fr) auto 22px; align-items:center; gap:12px; width:100%; padding:12px 16px; border:0; background:none; text-align:left; }
.z1-fiche__tete > svg:first-child { color:var(--gris); }
.z1-nom { display:grid; min-width:0; }
.z1-nom b { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.z1-nom small { display:flex; align-items:center; gap:4px; color:var(--gris); font-size:13px; } .z1-nom small svg { width:13px; height:13px; }
.z1-fleche { color:var(--gris); transition:transform .2s var(--courbe); }
.is-ouverte .z1-fleche { transform:rotate(180deg); }
.z1-corps { display:grid; grid-template-columns:minmax(260px, 360px) minmax(0, 1fr); gap:16px; padding:6px 16px 16px 52px; border-top:1px solid var(--filet); padding-top:14px; }
.z1-gestes { grid-column:1 / -1; display:flex; gap:8px; }
/* 2 */
.z2-deux { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:16px; margin-top:24px; align-items:start; }
.z2-casier { display:grid; gap:12px; padding:20px 20px 18px 26px; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); position:relative; }
.z2-casier::before { content:""; position:absolute; inset:0 auto 0 0; width:8px; border-radius:18px 0 0 18px; background:var(--kraft); }
.z2-casier header h2 { display:flex; align-items:center; gap:8px; margin:0; font:800 32px/1 var(--titre); }
.z2-casier header h2 svg { width:24px; height:24px; color:var(--kraft-2); }
.z2-casier header p { margin:6px 0 0; color:var(--gris); font-size:14px; }
.z2-casier .z-depot { margin:0; padding:16px 18px; }
.z2-reglages { border:1px solid var(--filet); border-radius:12px; padding:0 14px; }
.z2-reglages summary { padding:10px 0; font-weight:700; cursor:pointer; }
.z2-reglages[open] { padding-bottom:14px; }
.z2-liste { display:grid; gap:4px; margin:0; padding:0; list-style:none; }
.z2-liste > li:not(.q-vide) { display:grid; gap:8px; border-bottom:1px solid var(--filet); padding-bottom:6px; }
.z2-ligne { display:grid; grid-template-columns:minmax(0, 1fr) auto 36px; align-items:center; gap:8px; }
.z2-nom { display:grid; min-width:0; padding:4px 0; border:0; background:none; text-align:left; }
.z2-nom b { overflow:hidden; font-weight:600; text-overflow:ellipsis; white-space:nowrap; } .z2-nom small { color:var(--gris); font-size:12.5px; }
.z2-nom:hover b { text-decoration:underline; text-underline-offset:3px; }
.z2-casier footer { display:flex; justify-content:flex-end; }
/* 3 */
.z3-barre { display:flex; flex-wrap:wrap; gap:8px; margin-top:22px; }
.z3-reglages { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:16px; margin-top:12px; padding:18px 20px; border-radius:16px; background:var(--carte); color:var(--encre); }
.z3-reglages h2 { display:flex; align-items:center; gap:8px; margin:0 0 10px; font:800 22px var(--titre); }
.z3-file { margin:16px 0 0; padding:0; border-radius:16px; background:var(--carte); color:var(--encre); list-style:none; overflow:hidden; }
.z3-file > li + li { border-top:1px solid var(--filet); }
.z3-file > li.is-ouvert { background:var(--pale); }
.z3-ligne { display:grid; grid-template-columns:110px minmax(0, 1fr) auto 36px 36px; align-items:center; gap:10px; padding:8px 12px 8px 16px; }
.z3-sens { font:800 15px var(--titre); letter-spacing:.02em; } .z3-sens.is-pdf { color:#8A2E22; } .z3-sens.is-xls { color:#2F5D3A; }
.z3-nom { min-width:0; overflow:hidden; padding:4px 0; border:0; background:none; text-align:left; text-overflow:ellipsis; white-space:nowrap; font-weight:600; }
.z3-nom:hover:not(:disabled) { text-decoration:underline; text-underline-offset:3px; }
.z3-corps { display:grid; gap:12px; padding:4px 16px 16px 136px; }
@media (max-width: 1100px) { .z1-corps { grid-template-columns:minmax(0, 1fr); padding-left:16px; } .z2-deux, .z3-reglages { grid-template-columns:minmax(0, 1fr); } }
@media (max-width: 767px) {
  .z1-fiche__tete { grid-template-columns:24px minmax(0, 1fr) 22px; } .z1-fiche__tete .q-ton { grid-column:2; grid-row:2; justify-self:start; }
  .z3-ligne { grid-template-columns:minmax(0, 1fr) 36px 36px; } .z3-sens { grid-column:1 / -1; } .z3-ligne .q-ton { grid-column:1; grid-row:3; justify-self:start; }
  .z3-corps { padding-left:16px; }
  .z-depot { padding:18px; }
}
@media (prefers-reduced-motion: reduce) { .z-tourne { animation:none; } .z1-fleche, .z-inter__piste, .z-inter__piste::after { transition:none; } }
`;

const DIRECTIONS = [{ id: "1", lib: "1 · L'établi" }, { id: "2", lib: "2 · Les deux casiers" }, { id: "3", lib: "3 · La file" }];
createRoot(document.getElementById("app")).render(
  <><style>{css}</style><Demo directions={DIRECTIONS} rendu={(d) => (d === "1" ? <Etabli key="1" /> : d === "2" ? <Casiers key="2" /> : <LaFile key="3" />)} /></>,
);
