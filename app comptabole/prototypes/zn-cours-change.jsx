// Maquette (non livrée) : les Cours de change refaits de zéro sur la table (tapis encre, feuilles blanches, Big Shoulders Display et
// Familjen Grotesk), avec l'en-tête « ligne de compte ». Rien de l'ancien écran : ni bandeau à métriques, ni liste déroulante d'année,
// ni fenêtre « Coller un tableau » ou « Ajouter une devise », ni boîte de confirmation ; tout s'ouvre à l'endroit cliqué.
// On garde seulement ce qui existe (src/store/coursChange.ts, src/lib/coursChange.ts) :
//   - une moyenne mensuelle du marché interbancaire par devise et par mois, année par année ;
//   - deux tableaux : par rapport au dinar (TND pour 1 unité, ou pour 100 selon la devise) et par rapport au dollar (sans le dollar) ;
//   - la moyenne de l'année et son évolution sur l'année précédente ; export CSV et Excel ;
//   - coller un tableau copié (une ligne par fin de mois, une colonne par devise) ; ajouter ou retirer une devise ;
//   - toute l'équipe consulte, l'admin et le responsable des collaborateurs modifient ; les cours servent aux factures du stock
//     et aux règlements fournisseurs, qui proposent le cours du mois de leur date.
//   1. La grille : l'année en une feuille, devises en lignes et mois en colonnes ; une case se tape directement, la barre d'enregistrement
//      n'apparaît qu'avec des changements.
//   2. Le mois : on ouvre le mois à saisir ; une carte par devise avec le cours du mois, le mois d'avant et la courbe de l'année.
//   3. Les devises : une ligne par devise avec sa courbe, sa moyenne et son évolution ; ouverte, elle montre ses douze mois à saisir.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, ClipboardPaste, Download, Plus, Trash2 } from "lucide-react";
import { Coin, Demo, Entete, Menu, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const nf4 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const c4 = (n) => (n === undefined || n === null ? "" : nf4.format(n));
const lire = (t) => { const v = String(t).trim(); if (!v) return null; const n = Number(v.replace(/\s/g, "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : NaN; };
const MOIS_COURANT = 12; // décembre 2026
const DEVISES = [
  { code: "EUR", libelle: "Euro", unite: 1 },
  { code: "USD", libelle: "Dollar des États-Unis", unite: 1 },
  { code: "GBP", libelle: "Livre sterling", unite: 1 },
  { code: "CHF", libelle: "Franc suisse", unite: 1 },
  { code: "CAD", libelle: "Dollar canadien", unite: 1 },
  { code: "JPY", libelle: "Yen japonais", unite: 100 },
];
// Moyennes TND pour 1 unité (100 pour le yen) ; décembre 2026 pas encore saisi.
const SERIES = {
  2026: { EUR: [3.3912, 3.4018, 3.3874, 3.4102, 3.4231, 3.4189, 3.4307, 3.4412, 3.4368, 3.4455, 3.4520], USD: [3.1250, 3.1188, 3.1046, 3.0981, 3.0874, 3.0912, 3.0856, 3.0790, 3.0812, 3.0745, 3.0688], GBP: [3.9420, 3.9512, 3.9388, 3.9610, 3.9745, 3.9702, 3.9811, 3.9904, 3.9870, 3.9955, 4.0012], CHF: [3.5110, 3.5204, 3.5088, 3.5291, 3.5370, 3.5332, 3.5418, 3.5502, 3.5461, 3.5540, 3.5598], CAD: [2.2910, 2.2875, 2.2801, 2.2766, 2.2710, 2.2742, 2.2698, 2.2655], JPY: [2.0512, 2.0430, 2.0388, 2.0301, 2.0255, 2.0302, 2.0277, 2.0219, 2.0188, 2.0154, 2.0101] },
  2025: { EUR: [3.3167, 3.3280, 3.3401, 3.3522, 3.3610, 3.3588, 3.3705, 3.3790, 3.3812, 3.3870, 3.3901, 3.3955], USD: [3.2000, 3.1910, 3.1880, 3.1795, 3.1702, 3.1655, 3.1590, 3.1502, 3.1455, 3.1380, 3.1322, 3.1290], GBP: [3.9556, 3.9480, 3.9402, 3.9388, 3.9301, 3.9350, 3.9277, 3.9301, 3.9356, 3.9389, 3.9402, 3.9410], CHF: [3.4410, 3.4502, 3.4588, 3.4630, 3.4701, 3.4688, 3.4752, 3.4801, 3.4877, 3.4902, 3.4990, 3.5050], CAD: [2.3101, 2.3088, 2.3050, 2.3012, 2.2988, 2.2950, 2.2941, 2.2930, 2.2925, 2.2918, 2.2922, 2.2915], JPY: [2.1102, 2.1050, 2.0988, 2.0901, 2.0877, 2.0802, 2.0755, 2.0701, 2.0688, 2.0650, 2.0601, 2.0555] },
};
// Par rapport au dollar : déduit pour la démonstration (TND de la devise ÷ TND du dollar).
const versUsd = (s) => Object.fromEntries(Object.entries(s).filter(([d]) => d !== "USD").map(([d, xs]) => [d, xs.map((x, i) => Math.round((x / s.USD[i]) * 10000) / 10000)]));
const BASES = { TND: SERIES, USD: { 2026: versUsd(SERIES[2026]), 2025: versUsd(SERIES[2025]) } };
const moyenne = (xs) => { const v = xs.filter((x) => typeof x === "number"); return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10000) / 10000 : undefined; };
const COLLE = "Dollar des USA (USD) Unité:1\tLivre Sterling (GBP) Unité:1\tEURO (EUR) Unité:1\n31/12/2026\t3,0652\t4,0080\t3,4571";

function useCours() {
  const [donnees, setDonnees] = useState(BASES);
  const [devises, setDevises] = useState(DEVISES);
  const [annee, setAnnee] = useState(2026);
  const [base, setBase] = useState("TND");
  const [saisie, setSaisie] = useState({});
  const [panneau, setPanneau] = useState(null);
  const [mois, setMois] = useState(MOIS_COURANT);
  const [ouverte, setOuverte] = useState(null);
  const [dire, annonce] = useAnnonce();
  const colonnes = base === "TND" ? devises : devises.filter((d) => d.code !== "USD");
  const serie = (code, an = annee) => { const xs = donnees[base][an]?.[code] ?? []; return Array.from({ length: 12 }, (_, i) => xs[i]); };
  const k = (code, m) => `${base}:${annee}:${code}:${m}`;
  const valeur = (code, m) => (k(code, m) in saisie ? saisie[k(code, m)] : c4(serie(code)[m - 1]));
  const modifie = (code, m) => k(code, m) in saisie && saisie[k(code, m)] !== c4(serie(code)[m - 1]);
  const changes = Object.entries(saisie).filter(([cle, v]) => { const [b, an, code, m] = cle.split(":"); return b === base && Number(an) === annee && v !== c4(serie(code)[Number(m) - 1]); });
  const invalides = changes.filter(([, v]) => Number.isNaN(lire(v))).length;
  const saisis = colonnes.reduce((s, d) => s + serie(d.code).filter((x) => x !== undefined).length, 0);
  const actions = {
    taper: (code, m, v) => setSaisie((s) => ({ ...s, [k(code, m)]: v })),
    enregistrer: () => {
      if (invalides) return dire("Un cours est un nombre positif, par exemple 3,3167");
      setDonnees((d) => {
        const n = structuredClone(d);
        changes.forEach(([cle, v]) => { const [b, an, code, m] = cle.split(":"); n[b][an] ??= {}; n[b][an][code] ??= []; n[b][an][code][Number(m) - 1] = lire(v) ?? undefined; });
        return n;
      });
      setSaisie({});
      dire(`${changes.length} cours ${annee} enregistré${changes.length > 1 ? "s" : ""}`);
    },
    annuler: () => setSaisie({}),
    coller: () => {
      setDonnees((d) => { const n = structuredClone(d); [["USD", 3.0652], ["GBP", 4.008], ["EUR", 3.4571]].forEach(([c, x]) => { n.TND[2026][c][11] = x; }); return n; });
      setPanneau(null);
      dire("Décembre 2026 collé : 3 cours (USD, GBP, EUR)");
    },
    ajouterDevise: (d) => { setDevises((xs) => [...xs, d]); setPanneau(null); dire(`${d.code} ajoutée : une ligne de plus pour toutes les années`); },
    retirerDevise: (code) => { const avant = devises; setDevises((xs) => xs.filter((d) => d.code !== code)); setOuverte(null); dire(`${code} retirée avec ses cours`, () => setDevises(avant)); },
  };
  return { devises, colonnes, annee, setAnnee, base, setBase, serie, valeur, modifie, changes, invalides, saisis, panneau, setPanneau, mois, setMois, ouverte, setOuverte, actions, dire, annonce };
}

/* ---------------------------------------------------------------- Pièces communes */
const unite = (d, base) => (base === "USD" ? "USD" : "TND") + (d.unite > 1 ? ` pour ${d.unite}` : "");

function EnteteCours({ a, phrase }) {
  const eur = a.colonnes.find((d) => d.code === "EUR");
  const moyEur = eur && moyenne(a.serie("EUR"));
  return (
    <Entete
      surtitre="Banque et devises, marché interbancaire"
      titre={<>Cours de change <span className="cc-annee">{a.annee}</span></>}
      phrase={phrase}
      totaux={[
        { n: a.colonnes.length, lib: "devises suivies" },
        { n: <>{a.saisis}<small className="cc-sur">/{a.colonnes.length * 12}</small></>, lib: `cours ${a.annee} saisis`, alerte: a.saisis < a.colonnes.length * MOIS_COURANT },
        ...(moyEur ? [{ n: c4(moyEur), lib: `moyenne EUR ${a.annee}` }] : []),
      ]}
      outils={
        <>
          <div className="cc-annees" role="group" aria-label="Année">
            <button type="button" aria-label="Année précédente" onClick={() => a.setAnnee(a.annee - 1)} disabled={a.annee <= 2025}><ChevronLeft aria-hidden="true" /></button>
            <b>{a.annee}</b>
            <button type="button" aria-label="Année suivante" onClick={() => a.setAnnee(a.annee + 1)} disabled={a.annee >= 2027}><ChevronRight aria-hidden="true" /></button>
          </div>
          <div className="q-choix is-sombre" role="group" aria-label="Tableau de cours">
            <button type="button" aria-pressed={a.base === "TND"} onClick={() => a.setBase("TND")}>En dinars</button>
            <button type="button" aria-pressed={a.base === "USD"} onClick={() => a.setBase("USD")}>En dollars</button>
          </div>
        </>
      }
      actions={
        <>
          <Menu libelle="Exporter" texte="Exporter" icone={Download} sombre items={[{ lib: "Fichier CSV", onClick: () => a.dire(`cours-change-${a.base}-${a.annee}.csv téléchargé`) }, { lib: "Classeur Excel", onClick: () => a.dire(`cours-change-${a.base}-${a.annee}.xlsx téléchargé`) }]} />
          <button type="button" className="lc-b" aria-expanded={a.panneau === "coller"} onClick={() => a.setPanneau(a.panneau === "coller" ? null : "coller")}><ClipboardPaste aria-hidden="true" />Coller un tableau</button>
          <button type="button" className="lc-b is-plein" aria-expanded={a.panneau === "devise"} onClick={() => a.setPanneau(a.panneau === "devise" ? null : "devise")}><Plus aria-hidden="true" />Ajouter une devise</button>
        </>
      }
    />
  );
}

/** Coller un tableau : s'ouvre sous la barre, avec l'aperçu de ce qui sera écrit. */
function Coller({ a }) {
  const [t, setT] = useState(COLLE);
  return (
    <section className="cc-panneau" aria-label="Coller un tableau de cours">
      <header><h2>Coller un tableau de cours</h2><p>Copiez le tableau du marché interbancaire : une ligne par fin de mois, une colonne par devise. Les cours existants du même mois sont remplacés.</p></header>
      <textarea value={t} onChange={(e) => setT(e.target.value)} rows={3} aria-label="Tableau copié" spellCheck={false} />
      <p className="cc-apercu"><b>Aperçu :</b> décembre 2026, 3 cours (USD 3,0652, GBP 4,0080, EUR 3,4571). Aucune colonne ignorée.</p>
      <footer><button type="button" className="q-lien" onClick={() => a.setPanneau(null)}>Annuler</button><button type="button" className="q-b is-petit is-plein" onClick={a.actions.coller}>Écrire les 3 cours</button></footer>
    </section>
  );
}

function NouvelleDevise({ a }) {
  const [d, setD] = useState({ code: "", libelle: "", unite: "1" });
  const code = d.code.trim().toUpperCase();
  const existe = a.devises.some((x) => x.code === code);
  const ok = /^[A-Z]{3}$/.test(code) && !existe && Number(d.unite) > 0;
  return (
    <section className="cc-panneau" aria-label="Ajouter une devise">
      <div className="cc-devise-champs">
        <label className="q-champ"><span>Code</span><input value={d.code} maxLength={3} onChange={(e) => setD({ ...d, code: e.target.value })} placeholder="SAR" /></label>
        <label className="q-champ"><span>Libellé</span><input value={d.libelle} onChange={(e) => setD({ ...d, libelle: e.target.value })} placeholder="Riyal saoudien" /></label>
        <label className="q-champ"><span>Cours pour</span><input inputMode="numeric" value={d.unite} onChange={(e) => setD({ ...d, unite: e.target.value })} /><small>1 en général, 100 pour le yen</small></label>
      </div>
      {existe && <p className="cc-erreur">{code} est déjà suivie.</p>}
      <footer><button type="button" className="q-lien" onClick={() => a.setPanneau(null)}>Annuler</button><button type="button" className="q-b is-petit is-plein" disabled={!ok} onClick={() => a.actions.ajouterDevise({ code, libelle: d.libelle.trim(), unite: Number(d.unite) })}><Plus aria-hidden="true" />Ajouter {code || "la devise"}</button></footer>
    </section>
  );
}

/** Barre d'enregistrement : n'apparaît qu'avec des cours changés, collée au bas de l'écran. */
function Enregistrer({ a }) {
  if (!a.changes.length) return null;
  return (
    <div className="cc-enregistrer" role="region" aria-label="Cours modifiés">
      <span><b>{a.changes.length} cours modifié{a.changes.length > 1 ? "s" : ""}</b>{a.invalides > 0 && <em>, dont {a.invalides} à corriger</em>}</span>
      <button type="button" className="q-lien" onClick={a.actions.annuler}>Annuler</button>
      <button type="button" className="q-b is-petit is-plein" disabled={a.invalides > 0} onClick={a.actions.enregistrer}>Enregistrer</button>
    </div>
  );
}

function Case({ a, d, m, grande }) {
  const v = a.valeur(d.code, m);
  const faux = Number.isNaN(lire(v));
  return (
    <input className={`cc-case ${grande ? "is-grande" : ""} ${a.modifie(d.code, m) ? "is-modifie" : ""} ${faux ? "is-faux" : ""}`} inputMode="decimal" value={v} placeholder="–"
      aria-label={`${d.code}, ${MOIS[m - 1]} ${a.annee}`} aria-invalid={faux || undefined} onChange={(e) => a.actions.taper(d.code, m, e.target.value)} />
  );
}

/** Courbe de l'année : une seule série, à l'encre ; chaque point donne sa valeur au survol. */
function Courbe({ xs, reference, large = 160, haut = 40, pleine }) {
  const pts = xs.map((x, i) => (typeof x === "number" ? [i, x] : null)).filter(Boolean);
  if (pts.length < 2) return <span className="cc-courbe is-vide">pas assez de mois</span>;
  const vals = [...pts.map((p) => p[1]), ...(reference ? [reference] : [])];
  const min = Math.min(...vals), max = Math.max(...vals), e = max - min || 1;
  const X = (i) => 4 + (i / 11) * (large - 8);
  const Y = (v) => haut - 4 - ((v - min) / e) * (haut - 8);
  return (
    <svg className="cc-courbe" style={pleine ? { width: "100%", maxWidth: large, height: "auto" } : { width: large, height: haut }} viewBox={`0 0 ${large} ${haut}`} role="img" aria-label={`De ${c4(pts[0][1])} en ${MOIS[pts[0][0]].toLowerCase()} à ${c4(pts.at(-1)[1])} en ${MOIS[pts.at(-1)[0]].toLowerCase()}`}>
      {reference && <line x1="4" x2={large - 4} y1={Y(reference)} y2={Y(reference)} className="cc-courbe__ref"><title>{`Moyenne de l'année précédente : ${c4(reference)}`}</title></line>}
      <polyline points={pts.map(([i, v]) => `${X(i)},${Y(v)}`).join(" ")} />
      {pts.map(([i, v]) => <circle key={i} cx={X(i)} cy={Y(v)} r="6" className="cc-courbe__cible"><title>{`${MOIS[i]} : ${c4(v)}`}</title></circle>)}
      <circle cx={X(pts.at(-1)[0])} cy={Y(pts.at(-1)[1])} r="3" className="cc-courbe__fin" />
    </svg>
  );
}

function Evolution({ a, d }) {
  const m = moyenne(a.serie(d.code)), avant = moyenne(a.serie(d.code, a.annee - 1));
  if (m === undefined || !avant) return <span className="q-doux">–</span>;
  const p = Math.round(((m - avant) / avant) * 1000) / 10;
  const Ic = p >= 0 ? ArrowUpRight : ArrowDownRight;
  return <span className="cc-evol"><Ic aria-hidden="true" />{p > 0 ? "+" : p < 0 ? "−" : ""}{String(Math.abs(p)).replace(".", ",")} %<small> sur {a.annee - 1}</small></span>;
}

function Page({ a, phrase, children }) {
  return (
    <main className="q-page">
      <Coin />
      <EnteteCours a={a} phrase={phrase} />
      {a.panneau === "coller" && <Coller a={a} />}
      {a.panneau === "devise" && <NouvelleDevise a={a} />}
      {children}
      <Enregistrer a={a} />
      {a.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 1. La grille */
function DirectionGrille() {
  const a = useCours();
  return (
    <Page a={a} phrase={`Les moyennes mensuelles ${a.base === "TND" ? "en dinars" : "en dollars"}, devises en lignes et mois en colonnes. Une case se tape directement ; ${MOIS[MOIS_COURANT - 1].toLowerCase()} est le mois en cours.`}>
      <section className="cc-feuille">
        <div className="cc-defile">
          <table className="cc-grille">
            <thead>
              <tr>
                <th scope="col" className="cc-grille__devise">Devise</th>
                {MOIS.map((m, i) => <th key={m} scope="col" className={a.annee === 2026 && i + 1 === MOIS_COURANT ? "is-courant" : ""}>{m.slice(0, 3)}{m.length > 4 ? "." : ""}</th>)}
                <th scope="col" className="cc-grille__moy">Moyenne</th>
              </tr>
            </thead>
            <tbody>
              {a.colonnes.map((d) => (
                <tr key={d.code}>
                  <th scope="row" className="cc-grille__devise"><b>{d.code}</b><small>{d.libelle}{d.unite > 1 ? `, pour ${d.unite}` : ""}</small></th>
                  {MOIS.map((m, i) => <td key={m} className={a.annee === 2026 && i + 1 === MOIS_COURANT ? "is-courant" : ""}><Case a={a} d={d} m={i + 1} /></td>)}
                  <td className="cc-grille__moy"><b>{c4(moyenne(a.serie(d.code))) || "–"}</b><Evolution a={a} d={d} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="cc-pied">Cours {a.base === "TND" ? "en dinars pour une unité de devise" : "en dollars pour une unité de devise"}. Les factures d'achat et de vente du stock et les règlements fournisseurs proposent le cours du mois de leur date.</p>
      </section>
    </Page>
  );
}

/* ---------------------------------------------------------------- 2. Le mois */
function DirectionMois() {
  const a = useCours();
  const m = a.mois;
  const manque = a.colonnes.filter((d) => a.serie(d.code)[m - 1] === undefined).length;
  return (
    <Page a={a} phrase="On ouvre le mois à saisir : une carte par devise, avec le mois d'avant et la courbe de l'année pour repérer une faute de frappe.">
      <nav className="cc-mois" aria-label={`Mois de ${a.annee}`}>
        {MOIS.map((nom, i) => {
          const n = a.colonnes.filter((d) => a.serie(d.code)[i] !== undefined).length;
          return (
            <button key={nom} type="button" aria-pressed={m === i + 1} onClick={() => a.setMois(i + 1)} className={n === a.colonnes.length ? "is-plein" : n ? "is-partiel" : ""}>
              <b>{nom.slice(0, 3)}</b><small>{n === a.colonnes.length ? "complet" : `${n}/${a.colonnes.length}`}</small>
            </button>
          );
        })}
      </nav>
      <h2 className="cc-titre">{MOIS[m - 1]} {a.annee} <small>{manque ? `${manque} cours à saisir` : "tous les cours sont saisis"}</small></h2>
      <ul className="cc-cotes">
        {a.colonnes.map((d) => {
          const xs = a.serie(d.code);
          const avant = m > 1 ? xs[m - 2] : a.serie(d.code, a.annee - 1)[11];
          const ici = lire(a.valeur(d.code, m));
          const ecart = typeof ici === "number" && avant ? Math.round(((ici - avant) / avant) * 1000) / 10 : null;
          return (
            <li key={d.code} className={xs[m - 1] === undefined ? "is-vide" : ""}>
              <header><b>{d.code}</b><small>{d.libelle}</small></header>
              <label className="cc-cote"><span className="sr-only">{d.code}, {MOIS[m - 1]} {a.annee}</span><Case a={a} d={d} m={m} grande /><small>{unite(d, a.base)}</small></label>
              <p className="cc-avant">{avant ? <>Mois d'avant : <b>{c4(avant)}</b>{ecart !== null && <em className={Math.abs(ecart) > 3 ? "is-alerte" : ""}>{ecart > 0 ? "+" : ecart < 0 ? "−" : ""}{String(Math.abs(ecart)).replace(".", ",")} %</em>}</> : "Pas de cours le mois d'avant"}</p>
              {ecart !== null && Math.abs(ecart) > 3 && <p className="cc-alerte">Écart de plus de 3 % avec le mois d'avant : vérifiez la saisie.</p>}
              <Courbe xs={xs} large={220} haut={44} pleine />
            </li>
          );
        })}
      </ul>
      <details className="cc-annee-plie">
        <summary>Toute l'année {a.annee} <ChevronDown aria-hidden="true" /></summary>
        <div className="cc-defile">
          <table className="cc-grille is-lecture">
            <thead><tr><th scope="col" className="cc-grille__devise">Devise</th>{MOIS.map((x) => <th key={x} scope="col">{x.slice(0, 3)}</th>)}<th scope="col" className="cc-grille__moy">Moyenne</th></tr></thead>
            <tbody>{a.colonnes.map((d) => <tr key={d.code}><th scope="row" className="cc-grille__devise"><b>{d.code}</b></th>{a.serie(d.code).map((x, i) => <td key={i} className={i + 1 === m ? "is-courant" : ""}>{c4(x) || "–"}</td>)}<td className="cc-grille__moy"><b>{c4(moyenne(a.serie(d.code))) || "–"}</b></td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </Page>
  );
}

/* ---------------------------------------------------------------- 3. Les devises */
function DirectionDevises() {
  const a = useCours();
  return (
    <Page a={a} phrase="Une ligne par devise : sa courbe de l'année, sa moyenne et ce qu'elle a fait depuis l'an dernier. Ouverte, elle montre ses douze mois à saisir.">
      <ul className="cc-fiches">
        {a.colonnes.map((d) => {
          const xs = a.serie(d.code);
          const n = xs.filter((x) => x !== undefined).length;
          const o = a.ouverte === d.code;
          const moyAvant = moyenne(a.serie(d.code, a.annee - 1));
          return (
            <li key={d.code} className={o ? "is-ouvert" : ""}>
              <div className="cc-fiche">
                <span className="cc-fiche__code" aria-hidden="true">{d.code}</span>
                <h3><button type="button" aria-expanded={o} onClick={() => a.setOuverte(o ? null : d.code)}>{d.libelle}</button><small>{unite(d, a.base)}, {n}/12 mois</small></h3>
                <Courbe xs={xs} />
                <span className="cc-fiche__moy"><b>{c4(moyenne(xs)) || "–"}</b><small>moyenne {a.annee}</small></span>
                <Evolution a={a} d={d} />
                <ChevronDown className="cc-fleche" aria-hidden="true" />
              </div>
              {o && (
                <div className="cc-fiche__corps">
                  <Courbe xs={xs} reference={moyAvant} large={640} haut={90} pleine />
                  <p className="cc-legende">{moyAvant ? <>Ligne pointillée : moyenne {a.annee - 1}, {c4(moyAvant)}.</> : null} Survolez un point pour lire son mois.</p>
                  <ol className="cc-douze">
                    {MOIS.map((nom, i) => (
                      <li key={nom} className={a.annee === 2026 && i + 1 === MOIS_COURANT ? "is-courant" : ""}>
                        <span>{nom}</span><Case a={a} d={d} m={i + 1} />
                      </li>
                    ))}
                  </ol>
                  <div className="cc-gestes"><Menu libelle={`Autres gestes : ${d.code}`} items={[{ lib: `Retirer ${d.code} et ses cours`, icone: Trash2, rouge: true, onClick: () => a.actions.retirerDevise(d.code) }]} /></div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.cc-annee { margin-left:12px; color:var(--doux); } .cc-sur { color:var(--doux); font:600 16px var(--corps); }
.cc-annees { display:flex; align-items:center; gap:4px; height:40px; padding:0 4px; border-radius:10px; background:var(--profond); }
.cc-annees b { min-width:52px; color:var(--clair); font:800 22px var(--titre); text-align:center; }
.cc-annees button { display:grid; width:32px; height:32px; place-items:center; border:0; border-radius:8px; background:none; color:var(--doux); } .cc-annees button:hover:not(:disabled) { background:var(--tapis-2); color:var(--clair); }
.cc-panneau { margin-top:14px; padding:16px 18px; border-radius:14px; background:var(--carte); color:var(--encre); animation:cc-fondu .22s var(--courbe) both; }
.cc-panneau h2 { margin:0; font:800 22px var(--titre); } .cc-panneau header p { margin:4px 0 10px; max-width:80ch; color:var(--gris); font-size:14px; }
.cc-panneau textarea { width:100%; padding:10px 12px; border:1px solid var(--ligne); border-radius:9px; font:13px/1.5 ui-monospace, Consolas, monospace; }
.cc-apercu { margin:8px 0 0; font-size:14px; } .cc-erreur { margin:8px 0 0; color:var(--rouge); font-weight:600; font-size:14px; }
.cc-panneau footer { display:flex; justify-content:flex-end; align-items:center; gap:14px; margin-top:12px; }
.cc-devise-champs { display:grid; grid-template-columns:120px minmax(0, 1fr) 180px; gap:12px; }
.cc-enregistrer { position:sticky; bottom:62px; z-index:40; display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:10px 16px; width:max-content; max-width:100%; margin:14px 0 0 auto; padding:10px 14px; border-radius:12px; background:var(--carte); color:var(--encre); box-shadow:0 18px 36px -16px rgb(0 0 0 / .7); }
.cc-enregistrer em { color:var(--rouge); font-style:normal; font-weight:600; }

.cc-case { width:100%; min-width:0; height:32px; padding:0 6px; border:1px solid transparent; border-radius:6px; background:none; color:var(--encre); font-variant-numeric:tabular-nums; text-align:right; }
.cc-case:hover { border-color:var(--ligne); } .cc-case:focus { border-color:var(--encre); background:#fff; outline:2px solid var(--bleu-pale); }
.cc-case::placeholder { color:#B4BBC4; } .cc-case.is-modifie { background:var(--ambre-pale); } .cc-case.is-faux { border-color:var(--rouge); background:var(--rouge-pale); }
.cc-case.is-grande { height:52px; padding:0 12px; border-color:var(--ligne); font:800 34px var(--titre); text-align:left; }

/* 1. La grille */
.cc-feuille { margin-top:18px; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.cc-defile { overflow-x:auto; }
.cc-grille { width:100%; min-width:1180px; border-collapse:collapse; font-size:14px; }
.cc-grille th, .cc-grille td { padding:4px 4px; border-bottom:1px solid var(--filet); }
.cc-grille thead th { padding:10px 8px; background:var(--pale); color:var(--gris); font-size:12.5px; font-weight:700; text-align:right; }
.cc-grille thead th.is-courant { color:var(--encre); box-shadow:inset 0 -3px 0 var(--kraft-2); }
.cc-grille td.is-courant { background:#FBF6EC; }
.cc-grille__devise { position:sticky; left:0; z-index:1; width:170px; padding-left:16px !important; background:#fff; text-align:left !important; }
thead .cc-grille__devise { background:var(--pale); }
.cc-grille__devise b { display:block; font:800 18px var(--titre); } .cc-grille__devise small { color:var(--gris); font-size:12.5px; font-weight:500; }
.cc-grille__moy { width:130px; padding-right:16px !important; text-align:right; } td.cc-grille__moy { display:grid; justify-items:end; } td.cc-grille__moy b { font-variant-numeric:tabular-nums; }
.cc-grille.is-lecture td { padding:8px; text-align:right; font-variant-numeric:tabular-nums; }
.cc-pied { margin:0; padding:10px 16px; color:var(--gris); font-size:13px; }
.cc-evol { display:inline-flex; align-items:center; gap:2px; color:var(--encre); font-size:12.5px; font-weight:600; white-space:nowrap; } .cc-evol svg { width:14px; height:14px; } .cc-evol small { color:var(--gris); font-weight:500; }

/* 2. Le mois */
.cc-mois { display:grid; grid-template-columns:repeat(12, minmax(0, 1fr)); gap:6px; margin-top:18px; }
.cc-mois button { display:grid; gap:1px; padding:8px 4px; border:1px solid var(--trait); border-radius:10px; background:var(--tapis); color:var(--texte); }
.cc-mois button b { font:800 18px var(--titre); } .cc-mois button small { color:var(--doux); font-size:12px; }
.cc-mois button.is-plein small { color:#8FD0A8; } .cc-mois button.is-partiel small { color:#E7C27D; }
.cc-mois button[aria-pressed="true"] { border-color:var(--clair); background:var(--clair); color:var(--encre); } .cc-mois button[aria-pressed="true"] small { color:var(--gris); }
.cc-titre { margin:22px 0 10px; color:var(--clair); font:800 28px var(--titre); } .cc-titre small { margin-left:10px; color:var(--doux); font:600 15px var(--corps); }
.cc-cotes { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:12px; margin:0; padding:0; list-style:none; }
.cc-cotes li { display:grid; gap:8px; padding:14px 16px; border-radius:14px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.cc-cotes li.is-vide { box-shadow:inset 0 0 0 2px var(--kraft), var(--ombre); }
.cc-cotes header b { font:800 22px var(--titre); } .cc-cotes header small { margin-left:8px; color:var(--gris); font-size:13px; }
.cc-cote { display:flex; align-items:center; gap:10px; } .cc-cote small { color:var(--gris); font-size:13px; white-space:nowrap; }
.cc-avant { margin:0; color:var(--gris); font-size:13.5px; } .cc-avant b { color:var(--encre); font-variant-numeric:tabular-nums; } .cc-avant em { margin-left:8px; color:var(--encre); font-style:normal; font-weight:600; } .cc-avant em.is-alerte { color:var(--rouge); }
.cc-alerte { margin:0; padding:6px 10px; border-radius:8px; background:var(--rouge-pale); color:var(--rouge); font-size:13px; font-weight:600; }
.cc-annee-plie { margin-top:18px; border-radius:14px; background:var(--carte); color:var(--encre); overflow:hidden; }
.cc-annee-plie summary { display:flex; align-items:center; gap:8px; padding:14px 16px; font:800 20px var(--titre); cursor:pointer; list-style:none; } .cc-annee-plie[open] summary svg { transform:rotate(180deg); }

/* 3. Les devises */
.cc-fiches { display:grid; gap:8px; margin:18px 0 0; padding:0; list-style:none; }
.cc-fiches > li { border-radius:14px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.cc-fiche { position:relative; display:grid; grid-template-columns:52px minmax(180px, 1fr) 170px 120px 130px 22px; align-items:center; gap:16px; padding:12px 16px; }
.cc-fiche__code { display:grid; width:52px; height:52px; place-items:center; border:2px solid var(--encre); border-radius:10px; font:800 18px var(--titre); }
.cc-fiche h3 { display:grid; margin:0; font-size:16px; } .cc-fiche h3 small { color:var(--gris); font-size:13px; font-weight:500; }
.cc-fiche h3 button { padding:0; border:0; background:none; color:inherit; font:inherit; text-align:left; } .cc-fiche h3 button::after { content:""; position:absolute; inset:0; } .cc-fiche h3 button:hover { text-decoration:underline; text-underline-offset:3px; }
.cc-fiche__moy { display:grid; justify-items:end; } .cc-fiche__moy b { font:800 22px var(--titre); font-variant-numeric:tabular-nums; } .cc-fiche__moy small { color:var(--gris); font-size:12.5px; }
.is-ouvert > .cc-fiche > .cc-courbe { visibility:hidden; }
.cc-fleche { color:var(--gris); transition:transform .2s var(--courbe); } .is-ouvert .cc-fleche { transform:rotate(180deg); }
.cc-fiche__corps { display:grid; gap:10px; padding:4px 16px 16px 84px; animation:cc-fondu .22s var(--courbe) both; }
.cc-legende { margin:0; color:var(--gris); font-size:13px; }
.cc-douze { display:grid; grid-template-columns:repeat(6, minmax(0, 1fr)); gap:8px 12px; margin:0; padding:0; list-style:none; }
.cc-douze li { display:grid; gap:2px; } .cc-douze span { color:var(--gris); font-size:12.5px; font-weight:600; }
.cc-douze .cc-case { border-color:var(--ligne); text-align:left; } .cc-douze li.is-courant span { color:var(--encre); } .cc-douze li.is-courant .cc-case { border-color:var(--kraft-2); }
.cc-gestes { display:flex; justify-content:flex-end; }

.cc-courbe { display:block; overflow:visible; } .cc-courbe polyline { fill:none; stroke:var(--encre); stroke-width:2; stroke-linejoin:round; stroke-linecap:round; }
.cc-courbe__cible { fill:transparent; } .cc-courbe__cible:hover { fill:var(--bleu-pale); stroke:var(--encre); stroke-width:1; }
.cc-courbe__fin { fill:var(--encre); } .cc-courbe__ref { stroke:var(--gris); stroke-width:1; stroke-dasharray:4 4; }
.cc-courbe.is-vide { color:var(--gris); font-size:13px; font-style:italic; }

@keyframes cc-fondu { from { opacity:0; transform:translateY(-4px); } }
@media (max-width: 1100px) {
  .lc { grid-template-columns:minmax(0, 1fr); } .lc-compte { flex-wrap:wrap; row-gap:8px; } .lc-compte > li:first-child .lc-total { padding-left:0; } .lc-total { justify-items:start; text-align:left; }
  .cc-mois { grid-template-columns:repeat(6, minmax(0, 1fr)); }
  .cc-fiche { grid-template-columns:52px minmax(0, 1fr) 120px 22px; } .cc-fiche .cc-courbe { grid-column:2; grid-row:2; } .cc-fiche .cc-evol { grid-column:3; grid-row:2; justify-self:end; }
  .cc-fiche__corps { padding-left:16px; } .cc-douze { grid-template-columns:repeat(4, minmax(0, 1fr)); }
}
@media (max-width: 767px) {
  .cc-devise-champs { grid-template-columns:minmax(0, 1fr); }
  .cc-mois { grid-template-columns:repeat(4, minmax(0, 1fr)); }
  .cc-fiche { grid-template-columns:44px minmax(0, 1fr) auto; gap:6px 12px; } .cc-fiche__code { width:44px; height:44px; font-size:16px; }
  .cc-fiche .cc-courbe { grid-column:1 / -1; grid-row:3; } .cc-fiche .cc-evol { grid-column:2; grid-row:2; justify-self:start; } .cc-fiche__moy { grid-column:3; grid-row:1 / 3; } .cc-fleche { display:none; }
  .cc-douze { grid-template-columns:repeat(3, minmax(0, 1fr)); }
  .cc-enregistrer { width:auto; margin-left:0; }
}
@media (prefers-reduced-motion: reduce) { .cc-panneau, .cc-fiche__corps { animation:none; } .cc-fleche { transition:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [
  { id: "1", lib: "1 · La grille" },
  { id: "2", lib: "2 · Le mois" },
  { id: "3", lib: "3 · Les devises" },
];
const ECRANS = { 1: DirectionGrille, 2: DirectionMois, 3: DirectionDevises };
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => { const E = ECRANS[d] ?? DirectionGrille; return <E key={d} />; }} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
