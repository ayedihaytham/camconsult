// Maquette (non livrée) : les États financiers (/etats-financiers/:societeId et la balance d'un exercice) refaits de zéro sur la table
// (tapis encre, feuilles blanches, Big Shoulders Display et Familjen Grotesk). Rien de l'ancien écran : ni bandeau sombre à boutons,
// ni rail de vues à cases, ni tiroir latéral, ni registre d'exercices à lignes grises.
// On garde seulement ce qui existe : pour une société, ses exercices (balances) ; la balance (compte, libellé, débit, crédit, solde,
// code AFFECTAT) avec import Excel, ajout, modification, suppression ; les états comparés N / N-1 (bilan actif, bilan passif, état de
// résultat, flux de trésorerie), les analyses (SIG, TDRF, synthèse AFFECTAT), les annexes (notes, tableau de variation des
// immobilisations, registre des immobilisations) ; les contrôles (actif = passif, résultat bilan = état de résultat = SIG = flux,
// impôt comptabilisé = TDRF, trésorerie bilan = flux) ; l'export Excel / PDF d'une section ou du classeur ; l'impression de la liasse.
//   1. La liasse : les états reliés en une liasse à onglets ; les voyants des contrôles restent en tête.
//   2. Du compte au poste : la balance, les postes et l'état côte à côte ; un clic sur une ligne de l'état montre ses comptes.
//   3. La clôture : l'exercice en cinq étapes, de la balance à la liasse imprimée ; chaque étape s'ouvre pour y travailler.
//   4. (recommandée) La clôture, avec le compte au poste : affecter = comptes et état côte à côte ; un contrôle en écart montre
//      ses comptes ; exercice clos = étapes repliées en une ligne et les états au premier plan.
// Données de démonstration ; aucune requête.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft, Check, ChevronDown, ChevronRight, CircleHelp, Download, FileSpreadsheet, FileText, Inbox, MoreHorizontal, Pencil, Plus,
  Printer, Search, Trash2, Undo2, Upload, X, AlertTriangle, ArrowRight,
} from "lucide-react";

/* ---------------------------------------------------------------- Données */
const nf = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const montant = (n) => (Math.abs(n) < 0.0005 ? "–" : nf.format(n));
const pct = (n, m) => (!m ? "" : `${n >= m ? "+" : ""}${Math.round(((n - m) / Math.abs(m)) * 100)} %`);

const POSTES = {
  A1: "Immobilisations incorporelles", A2: "Immobilisations corporelles", A3: "Immobilisations financières", A4: "Stocks",
  A5: "Clients et comptes rattachés", A6: "Autres actifs courants", A7: "Liquidités et équivalents",
  P1: "Capital social", P2: "Réserves", P3: "Résultats reportés", P4: "Emprunts", P5: "Fournisseurs et comptes rattachés",
  P6: "Autres passifs courants",
  R1: "Revenus", R2: "Achats consommés", R3: "Charges de personnel", R4: "Dotations aux amortissements", R5: "Autres charges d'exploitation",
  R6: "Charges financières nettes", R7: "Impôt sur les bénéfices",
};
// [compte, libellé, poste, solde 2026 (débit − crédit)]
const COMPTES = [
  ["2130", "Logiciels", "A1", 12000], ["2813", "Amortissements logiciels", "A1", -6400],
  ["2234", "Matériel informatique", "A2", 85400], ["2282", "Mobilier de bureau", "A2", 18200], ["2823", "Amortissements matériel", "A2", -38600],
  ["2750", "Dépôts et cautionnements", "A3", 3500],
  ["3700", "Stocks de marchandises", "A4", 41800],
  ["4110", "Clients", "A5", 96450.25], ["4160", "Clients douteux", "A5", 4200],
  ["4366", "TVA déductible", "A6", 8230.4], ["4710", "Compte d'attente", "", 1250],
  ["5320", "Banque BIAT", "A7", 61340.8], ["5400", "Caisse", "A7", 2110.5],
  ["1010", "Capital social", "P1", -50000], ["1120", "Réserves légales", "P2", -5000], ["1140", "Résultats reportés", "P3", 0],
  ["1620", "Emprunt BIAT", "P4", -40000],
  ["4010", "Fournisseurs", "P5", -58740.6],
  ["4367", "TVA collectée", "P6", -12410.3], ["4320", "CNSS", "P6", -6310], ["4340", "État, impôts et taxes", "P6", -4120.15],
  ["7060", "Prestations de services", "R1", -412300], ["7070", "Ventes de marchandises", "R1", -88120],
  ["6070", "Achats de marchandises", "R2", 151240], ["6037", "Variation des stocks", "R2", 4010],
  ["6400", "Salaires et appointements", "R3", 168000], ["6470", "Charges sociales", "R3", 31540],
  ["6810", "Dotations aux amortissements", "R4", 18620],
  ["6130", "Loyers", "R5", 36000], ["6220", "Honoraires", "R5", 22410], ["6580", "Charges diverses", "", 340],
  ["6510", "Intérêts des emprunts", "R6", 4210],
  ["6900", "Impôt sur les bénéfices", "R7", 15930],
];
const EXERCICES = [2026, 2025, 2024];
const CODES = { A1: "AC11", A2: "AC12", A3: "AC13", A4: "AC31", A5: "AC32", A6: "AC33", A7: "AC35", P1: "CP10", P2: "CP12", P3: "CP14", P4: "PN10", P5: "PC10", P6: "PC20",
  R1: "PR10", R2: "CH10", R3: "CH20", R4: "CH30", R5: "CH40", R6: "CH50", R7: "CH60" };
const POSTE_DE = Object.fromEntries(Object.entries(CODES).map(([k, v]) => [v, k]));
function balance(annee) {
  const f = annee === 2026 ? 1 : annee === 2025 ? 0.88 : 0.79;
  const lignes = COMPTES.filter(([c]) => annee === 2026 || !["4710", "6580"].includes(c)).map(([compte, libelle, poste, s], i) => {
    const g = annee === 2026 ? 1 : f * (1 + (((i * 7) % 5) - 2) * 0.015);
    const solde = Math.round(s * (compte.startsWith("1") && compte !== "1140" ? 1 : g) * 1000) / 1000;
    return { id: `${annee}-${compte}`, compte, libelle, poste, debit: solde > 0 ? solde : 0, credit: solde < 0 ? -solde : 0, solde, ordre: i };
  });
  const reste = lignes.reduce((t, l) => t + l.solde, 0);
  const rr = lignes.find((l) => l.compte === "1140");
  rr.solde = Math.round(-reste * 1000) / 1000;
  rr.debit = rr.solde > 0 ? rr.solde : 0;
  rr.credit = rr.solde < 0 ? -rr.solde : 0;
  return lignes;
}
const MAJ = { 2026: "8 déc. 2026", 2025: "14 mars 2026", 2024: "20 mars 2025" };

function postesDe(lignes) {
  const p = Object.fromEntries(Object.keys(POSTES).map((k) => [k, 0]));
  for (const l of lignes) if (l.poste) p[l.poste] += l.solde;
  return p;
}
const ACTIF = [["Actifs non courants", ["A1", "A2", "A3"]], ["Actifs courants", ["A4", "A5", "A6", "A7"]]];
const PASSIF = [["Capitaux propres", ["P1", "P2", "P3", "RES"]], ["Passifs non courants", ["P4"]], ["Passifs courants", ["P5", "P6"]]];
const RESULTAT = [["Produits d'exploitation", ["R1"]], ["Charges d'exploitation", ["R2", "R3", "R4", "R5"]], ["Charges financières et impôt", ["R6", "R7"]]];
const resultatNet = (p) => -["R1", "R2", "R3", "R4", "R5", "R6", "R7"].reduce((t, k) => t + p[k], 0);
function valeur(etat, k, p) {
  if (k === "RES") return resultatNet(p);
  if (etat === "actif") return p[k];
  if (etat === "passif") return -p[k];
  return k === "R1" ? -p[k] : p[k];
}
const LIB = (k) => (k === "RES" ? "Résultat de l'exercice" : POSTES[k]);

function controles(annee, lignes) {
  const p = postesDe(lignes);
  const actif = ["A1", "A2", "A3", "A4", "A5", "A6", "A7"].reduce((t, k) => t + p[k], 0);
  const passif = -["P1", "P2", "P3", "P4", "P5", "P6"].reduce((t, k) => t + p[k], 0) + resultatNet(p);
  const nonAffectes = lignes.filter((l) => !l.poste);
  const rn = resultatNet(p);
  const is = p.R7;
  const isCalcule = annee === 2026 ? 16210.4 : is;
  return [
    { cle: "affect", lib: "Comptes affectés", detail: nonAffectes.length ? `${nonAffectes.length} compte${nonAffectes.length > 1 ? "s" : ""} sans code AFFECTAT` : "Tous les comptes ont un poste", ok: !nonAffectes.length, ecart: nonAffectes.reduce((t, l) => t + l.solde, 0) },
    { cle: "bilan", lib: "Actif = passif", detail: `${montant(actif)} et ${montant(passif)}`, ok: Math.abs(actif - passif) < 0.01, ecart: actif - passif },
    { cle: "rn-er", lib: "Résultat : bilan = état de résultat", detail: montant(rn), ok: true, ecart: 0 },
    { cle: "rn-sig", lib: "Résultat : SIG = état de résultat", detail: montant(rn), ok: true, ecart: 0 },
    { cle: "is", lib: "Impôt comptabilisé = TDRF", detail: `${montant(is)} et ${montant(isCalcule)}`, ok: Math.abs(is - isCalcule) < 0.01, ecart: is - isCalcule },
    { cle: "treso", lib: "Trésorerie : bilan = flux", detail: montant(p.A7), ok: true, ecart: 0 },
  ];
}
const AUTRES = [
  ["flux", "Flux de trésorerie", "États"], ["sig", "SIG", "Analyses"], ["tdrf", "TDRF", "Analyses"], ["synthese", "Synthèse AFFECTAT", "Analyses"],
  ["notes", "Notes", "Annexes"], ["immo", "Variation des immobilisations", "Annexes"], ["registre", "Registre des immobilisations", "Annexes"],
];

/* ---------------------------------------------------------------- Pièces communes */
function Coin({ retour }) {
  return (
    <div className="q-coin">
      {retour ? <button type="button" className="q-retour" onClick={retour.onClick}><ArrowLeft aria-hidden="true" />{retour.lib}</button>
        : <a className="q-retour" href="./index.html"><ArrowLeft aria-hidden="true" />Accueil</a>}
      <span className="q-coin__outils">
        <button type="button" className="q-pastille is-claire"><span className="q-point" aria-hidden="true" />Amilcar Conseil</button>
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
      <button type="button" className={texte ? `q-b is-petit ${sombre ? "is-clair" : ""}` : `q-menu__bouton ${sombre ? "is-sombre" : ""}`} aria-label={texte ? (libelle.startsWith(texte) ? libelle : `${libelle} : ${texte}`) : libelle} aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}>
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
function useEtats() {
  const [annee, setAnnee] = useState(2026);
  const [annees, setAnnees] = useState(EXERCICES);
  const [bals, setBals] = useState(() => Object.fromEntries(EXERCICES.map((a) => [a, balance(a)])));
  const [annonce, setAnnonce] = useState(null);
  const dire = (texte, annuler) => setAnnonce({ texte, annuler, k: Math.random() });
  const lignes = bals[annee] ?? [];
  const prec = bals[annee - 1] ?? null;
  const maj = (f) => setBals((b) => ({ ...b, [annee]: f(b[annee] ?? []) }));
  const affecter = (id, poste) => maj((ls) => ls.map((l) => (l.id === id ? { ...l, poste } : l)));
  const enregistrer = (l) => maj((ls) => (ls.some((x) => x.id === l.id) ? ls.map((x) => (x.id === l.id ? l : x)) : [...ls, l]));
  const retirer = (l) => {
    const avant = bals[annee];
    maj((ls) => ls.filter((x) => x.id !== l.id));
    dire(`Ligne ${l.compte} supprimée`, () => (setBals((b) => ({ ...b, [annee]: avant })), setAnnonce(null)));
  };
  const importer = (ls) => maj(() => ls);
  const creer = (a) => { setAnnees((x) => [...new Set([a, ...x])].sort((u, v) => v - u)); setBals((b) => ({ ...b, [a]: b[a] ?? [] })); setAnnee(a); };
  const supprimer = (a) => { const reste = annees.filter((x) => x !== a); setAnnees(reste); setBals((b) => { const c = { ...b }; delete c[a]; return c; }); setAnnee(reste[0]); };
  const pDe = (a) => (bals[a] ? postesDe(bals[a]) : null);
  return { annee, setAnnee, annees, lignes, prec, bals, p: postesDe(lignes), pp: prec ? postesDe(prec) : null, pDe, ctrl: controles(annee, lignes), affecter, enregistrer, retirer, importer, creer, supprimer, annonce, setAnnonce, dire };
}
function Exercices({ e, sombre, onNouveau }) {
  return (
    <div className={`x-exercices ${sombre ? "is-sombre" : ""}`} role="group" aria-label="Exercice">
      {e.annees.map((a) => <button key={a} type="button" aria-pressed={e.annee === a} onClick={() => e.setAnnee(a)}>{a}</button>)}
      <button type="button" className="x-exercices__plus" aria-label="Nouvel exercice" onClick={() => (onNouveau ? onNouveau() : e.dire("Nouvel exercice : 2027 créé"))}><Plus aria-hidden="true" /></button>
    </div>
  );
}
function Exporter({ e, section, sombre, onImprimer }) {
  return (
    <Menu sombre={sombre} libelle="Exporter" texte="Exporter" icone={Download} items={[
      { lib: `${section} en Excel`, icone: FileSpreadsheet, onClick: () => e.dire(`${section} ${e.annee} exportée en Excel`) },
      { lib: `${section} en PDF`, icone: FileText, onClick: () => e.dire(`${section} ${e.annee} exportée en PDF`) },
      { lib: "Tout le classeur en Excel", icone: FileSpreadsheet, onClick: () => e.dire("Classeur exporté en Excel") },
      { lib: "Imprimer la liasse", icone: Printer, onClick: () => (onImprimer ? onImprimer() : e.dire("Liasse prête à imprimer")) },
    ]} />
  );
}
/** Un état comparé N / N-1 : postes groupés en masses, total, variation. */
function Etat({ etat, e, choisi, onChoisir }) {
  const groupes = etat === "actif" ? ACTIF : etat === "passif" ? PASSIF : RESULTAT;
  const titre = etat === "actif" ? "Total des actifs" : etat === "passif" ? "Total capitaux propres et passifs" : "Résultat net";
  const tot = (p) => (etat === "resultat" ? resultatNet(p) : groupes.reduce((t, [, ks]) => t + ks.reduce((u, k) => u + valeur(etat, k, p), 0), 0));
  return (
    <table className="x-etat">
      <caption className="sr-only">{etat === "actif" ? "Bilan actif" : etat === "passif" ? "Bilan passif" : "État de résultat"}, {e.annee} et {e.annee - 1}</caption>
      <thead><tr><th scope="col">Poste</th><th scope="col">{e.annee}</th><th scope="col">{e.annee - 1}</th><th scope="col">Variation</th></tr></thead>
      {groupes.map(([g, ks]) => (
        <tbody key={g}>
          <tr className="x-etat__masse"><th scope="rowgroup" colSpan={4}>{g}</th></tr>
          {ks.map((k) => {
            const n = valeur(etat, k, e.p);
            const m = e.pp ? valeur(etat, k, e.pp) : 0;
            return (
              <tr key={k} className={choisi === k ? "is-choisi" : ""}>
                <th scope="row">{onChoisir && k !== "RES" ? <button type="button" className="x-lien-ligne" aria-pressed={choisi === k} onClick={() => onChoisir(k)}>{LIB(k)}</button> : LIB(k)}</th>
                <td>{montant(n)}</td><td>{e.pp ? montant(m) : "–"}</td><td className="x-var">{e.pp ? pct(n, m) : ""}</td>
              </tr>
            );
          })}
        </tbody>
      ))}
      <tfoot><tr><th scope="row">{titre}</th><td>{montant(tot(e.p))}</td><td>{e.pp ? montant(tot(e.pp)) : "–"}</td><td className="x-var">{e.pp ? pct(tot(e.p), tot(e.pp)) : ""}</td></tr></tfoot>
    </table>
  );
}
/** La balance de l'exercice : comptes, débit, crédit, solde, code. */
function Balance({ e, filtre = "", surligne, onAffecter, dense, onLigne }) {
  const ls = e.lignes.filter((l) => !filtre || `${l.compte} ${l.libelle}`.toLowerCase().includes(filtre.toLowerCase()));
  const td = e.lignes.reduce((t, l) => t + l.debit, 0);
  const tc = e.lignes.reduce((t, l) => t + l.credit, 0);
  return (
    <table className={`x-balance ${dense ? "is-dense" : ""}`}>
      <caption className="sr-only">Balance {e.annee}</caption>
      <thead><tr><th scope="col">Compte</th><th scope="col">Libellé</th>{!dense && <><th scope="col">Débit</th><th scope="col">Crédit</th></>}<th scope="col">Solde</th><th scope="col">Code</th>{onLigne && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
      <tbody>
        {ls.map((l) => (
          <tr key={l.id} className={`${!l.poste ? "is-libre" : ""} ${surligne && l.poste === surligne ? "is-surligne" : ""}`}>
            <td className="x-compte">{l.compte}</td><td>{l.libelle}</td>
            {!dense && <><td>{montant(l.debit)}</td><td>{montant(l.credit)}</td></>}
            <td>{montant(l.solde)}</td>
            <td className="x-poste">
              {l.poste ? <span title={POSTES[l.poste]}>{CODES[l.poste]}</span>
                : onAffecter ? <Menu libelle={`Affecter le compte ${l.compte}`} texte="Affecter" icone={ChevronDown} items={Object.entries(POSTES).filter(([k]) => (l.compte.startsWith("6") ? k.startsWith("R") : k.startsWith("A") || k.startsWith("P"))).map(([k, v]) => ({ lib: `${CODES[k]} · ${v}`, icone: ArrowRight, onClick: () => (onAffecter(l.id, k), e.dire(`${l.compte} affecté à ${v}`)) }))} />
                  : <span className="q-ton is-rouge">À affecter</span>}
            </td>
            {onLigne && <td className="x5-actions"><Menu libelle={`Actions pour le compte ${l.compte}`} items={[{ lib: "Modifier la ligne", icone: Pencil, onClick: () => onLigne("modifier", l) }, { lib: "Supprimer la ligne", icone: Trash2, rouge: true, onClick: () => onLigne("supprimer", l) }]} /></td>}
          </tr>
        ))}
      </tbody>
      {!filtre && <tfoot><tr><th scope="row" colSpan={2}>{e.lignes.length} comptes</th>{!dense && <><td>{montant(td)}</td><td>{montant(tc)}</td></>}<td>{montant(td - tc)}</td><td />{onLigne && <td />}</tr></tfoot>}
    </table>
  );
}
function Voyants({ e, compact }) {
  const ko = e.ctrl.filter((c) => !c.ok);
  return (
    <ul className={`x-voyants ${compact ? "is-compact" : ""}`} aria-label={`Contrôles ${e.annee} : ${ko.length ? `${ko.length} en écart` : "tous justes"}`}>
      {e.ctrl.map((c) => (
        <li key={c.cle} className={c.ok ? "is-ok" : "is-ko"}>
          {c.ok ? <Check aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}
          <span><b>{c.lib}</b>{!compact && <small>{c.ok ? c.detail : `Écart ${montant(c.ecart)} · ${c.detail}`}</small>}</span>
          <span className="sr-only">{c.ok ? "juste" : "en écart"}</span>
        </li>
      ))}
    </ul>
  );
}
function Ailleurs({ lib }) {
  return <div className="x-ailleurs"><p><b>{lib}</b> garde ses calculs et sa saisie actuels ; il prendra cette feuille, comparé N / N-1, avec ses montants alignés à droite. La maquette montre la balance, le bilan et l'état de résultat.</p></div>;
}

/* ---------------------------------------------------------------- 1. La liasse */
const FEUILLES = [
  ["Balance", [["balance", "Balance"]]],
  ["États", [["actif", "Bilan actif"], ["passif", "Bilan passif"], ["resultat", "État de résultat"], ["flux", "Flux de trésorerie"]]],
  ["Analyses", [["sig", "SIG"], ["tdrf", "TDRF"], ["synthese", "Synthèse AFFECTAT"]]],
  ["Annexes", [["notes", "Notes"], ["immo", "Variation des immobilisations"], ["registre", "Registre des immobilisations"]]],
  ["Contrôle", [["controle", "Contrôles"]]],
];
function Liasse() {
  const e = useEtats();
  const [f, setF] = useState("actif");
  const [q, setQ] = useState("");
  const lib = FEUILLES.flatMap(([, l]) => l).find(([k]) => k === f)[1];
  const ko = e.ctrl.filter((c) => !c.ok);
  return (
    <main className="q-page">
      <Coin />
      <header className="u-tete">
        <div>
          <span className="u-code">AMC · États financiers</span>
          <h1>Amilcar Conseil</h1>
          <p>Exercice {e.annee}, balance mise à jour le {MAJ[e.annee]} : {e.lignes.length} comptes. {ko.length ? `${ko.length} contrôle${ko.length > 1 ? "s" : ""} en écart.` : "Tous les contrôles sont justes."}</p>
        </div>
        <span className="u-tete__actions"><Exercices e={e} sombre /><Exporter e={e} section={lib} sombre /></span>
      </header>
      <div className={`x1-bandeau ${ko.length ? "is-ko" : "is-ok"}`}>
        <Voyants e={e} compact />
        <button type="button" className="x1-bandeau__voir" onClick={() => setF("controle")}>Voir les contrôles<ChevronRight aria-hidden="true" /></button>
      </div>
      <div className="x1-liasse">
        <nav className="x1-onglets" aria-label="Feuilles de la liasse">
          {FEUILLES.map(([g, l]) => (
            <div key={g} className="x1-onglets__groupe">
              <span>{g}</span>
              {l.map(([k, t]) => (
                <button key={k} type="button" aria-current={f === k ? "page" : undefined} onClick={() => setF(k)}>
                  {t}{k === "balance" && ko.some((c) => c.cle === "affect") && <b>{e.lignes.filter((x) => !x.poste).length}</b>}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <section className="x1-feuille" aria-label={lib}>
          <header className="x1-feuille__tete">
            <div><h2>{lib}</h2><p>Amilcar Conseil · exercice clos le 31 décembre {e.annee}{f !== "balance" && f !== "controle" ? ` · comparé à ${e.annee - 1}` : ""}</p></div>
            {f === "balance" && (
              <span className="x1-feuille__outils">
                <label className="x-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher un compte</span><input type="search" value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Compte ou libellé" /></label>
                <button type="button" className="q-b is-petit" onClick={() => e.dire("Import : choisissez le fichier Excel de la balance")}><Upload aria-hidden="true" />Importer</button>
                <button type="button" className="q-b is-petit is-plein" onClick={() => e.dire("Nouvelle ligne de balance")}><Plus aria-hidden="true" />Ligne</button>
              </span>
            )}
          </header>
          <div className="x-defile">
            {f === "balance" ? <Balance e={e} filtre={q} onAffecter={e.affecter} />
              : ["actif", "passif", "resultat"].includes(f) ? <Etat etat={f} e={e} />
                : f === "controle" ? <Voyants e={e} /> : <Ailleurs lib={lib} />}
          </div>
        </section>
      </div>
      <Annonce a={e.annonce} onFin={() => e.setAnnonce(null)} />
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Du compte au poste */
function CompteAuPoste() {
  const e = useEtats();
  const [etat, setEtat] = useState("actif");
  const [poste, setPoste] = useState(null);
  const libres = e.lignes.filter((l) => !l.poste);
  const comptes = poste ? e.lignes.filter((l) => l.poste === poste) : [];
  return (
    <main className="q-page">
      <Coin />
      <header className="u-tete">
        <div>
          <span className="u-code">AMC · États financiers</span>
          <h1>Amilcar Conseil</h1>
          <p>Choisissez une ligne de l'état : ses comptes s'allument dans la balance. Ce qui n'a pas de poste attend en haut de la balance.</p>
        </div>
        <span className="u-tete__actions"><Exercices e={e} sombre /><Exporter e={e} section={etat === "actif" ? "Bilan actif" : etat === "passif" ? "Bilan passif" : "État de résultat"} sombre /></span>
      </header>
      <div className="x2">
        <section className="x2-col x2-balance" aria-labelledby="x2-b">
          <header><h2 id="x2-b">Balance {e.annee}</h2><button type="button" className="q-b is-petit" onClick={() => e.dire("Import : choisissez le fichier Excel de la balance")}><Upload aria-hidden="true" />Importer</button></header>
          {libres.length > 0 && (
            <div className="x2-libres" role="status">
              <AlertTriangle aria-hidden="true" />
              <p><b>{libres.length} compte{libres.length > 1 ? "s" : ""} sans poste</b> : l'actif et le passif ne s'équilibrent pas tant qu'ils ne sont pas affectés.</p>
            </div>
          )}
          <div className="x-defile"><Balance e={e} surligne={poste} onAffecter={e.affecter} dense /></div>
        </section>
        <section className="x2-col x2-etat" aria-labelledby="x2-e">
          <header>
            <h2 id="x2-e" className="sr-only">État</h2>
            <div className="x2-choix" role="group" aria-label="État">
              {[["actif", "Actif"], ["passif", "Passif"], ["resultat", "Résultat"]].map(([k, t]) => <button key={k} type="button" aria-pressed={etat === k} onClick={() => (setEtat(k), setPoste(null))}>{t}</button>)}
              <Menu libelle="Autres états" texte="Autres" icone={ChevronDown} items={AUTRES.map(([k, t]) => ({ lib: t, icone: FileText, onClick: () => e.dire(`${t} : feuille ouverte`) }))} />
            </div>
          </header>
          <div className="x-defile"><Etat etat={etat} e={e} choisi={poste} onChoisir={(k) => setPoste((x) => (x === k ? null : k))} /></div>
          <div className="x2-trace" aria-live="polite">
            {poste ? (
              <>
                <h3>{POSTES[poste]} <small>{poste} · {comptes.length} compte{comptes.length > 1 ? "s" : ""}</small></h3>
                <ul>{comptes.map((l) => <li key={l.id}><span>{l.compte} · {l.libelle}</span><b>{montant(l.solde)}</b></li>)}</ul>
              </>
            ) : <p>Une ligne de l'état choisie montre ici les comptes qui la composent.</p>}
          </div>
          <Voyants e={e} compact />
        </section>
      </div>
      <Annonce a={e.annonce} onFin={() => e.setAnnonce(null)} />
    </main>
  );
}

/* ---------------------------------------------------------------- 3. La clôture */
function Cloture() {
  const e = useEtats();
  const [ouverte, setOuverte] = useState(null);
  const libres = e.lignes.filter((l) => !l.poste).length;
  const ko = e.ctrl.filter((c) => !c.ok);
  const fini = e.annee !== 2026;
  const etapes = [
    { k: "balance", t: "Importer la balance", fait: true, dit: `${e.lignes.length} comptes, débit = crédit, mise à jour le ${MAJ[e.annee]}` },
    { k: "affect", t: "Affecter les comptes", fait: !libres, dit: libres ? `${libres} compte${libres > 1 ? "s" : ""} sans poste` : "Chaque compte a son poste AFFECTAT" },
    { k: "annexes", t: "Compléter les annexes", fait: fini, dit: fini ? "Immobilisations, financement et TDRF saisis" : "Registre des immobilisations à jour ; TDRF : 2 réintégrations à saisir" },
    { k: "controle", t: "Contrôler", fait: !ko.length, dit: ko.length ? `${ko.length} contrôle${ko.length > 1 ? "s" : ""} en écart sur ${e.ctrl.length}` : `${e.ctrl.length} contrôles justes` },
    { k: "liasse", t: "Imprimer la liasse", fait: fini, dit: fini ? "Imprimée le 20 mars" : "Après les contrôles" },
  ];
  const suivante = etapes.find((x) => !x.fait);
  const cle = ouverte ?? suivante?.k ?? null;
  const ca = -e.p.R1;
  const rn = resultatNet(e.p);
  const tb = ["A1", "A2", "A3", "A4", "A5", "A6", "A7"].reduce((t, k) => t + e.p[k], 0);
  const chiffre = (lib, n, m) => (
    <div className="x3-chiffre"><span>{lib}</span><b>{montant(n)}</b><small>{e.pp ? `${pct(n, m)} sur ${e.annee - 1}` : "Premier exercice"}</small></div>
  );
  return (
    <main className="q-page">
      <Coin />
      <header className="u-tete">
        <div>
          <span className="u-code">AMC · États financiers</span>
          <h1>Amilcar Conseil</h1>
          <p>{suivante ? `Exercice ${e.annee} : prochaine étape, ${suivante.t.toLowerCase()}.` : `Exercice ${e.annee} clos : liasse imprimée.`}</p>
        </div>
        <span className="u-tete__actions"><Exercices e={e} sombre /><Exporter e={e} section="Classeur" sombre /></span>
      </header>
      <div className="x3-chiffres">
        {chiffre("Chiffre d'affaires", ca, e.pp ? -e.pp.R1 : 0)}
        {chiffre("Résultat net", rn, e.pp ? resultatNet(e.pp) : 0)}
        {chiffre("Total du bilan", tb, e.pp ? ["A1", "A2", "A3", "A4", "A5", "A6", "A7"].reduce((t, k) => t + e.pp[k], 0) : 0)}
      </div>
      <ol className="x3-etapes">
        {etapes.map((x, i) => (
          <li key={x.k} className={`${x.fait ? "is-fait" : ""} ${cle === x.k ? "is-ouverte" : ""}`}>
            <button type="button" aria-expanded={cle === x.k} onClick={() => setOuverte(cle === x.k ? "" : x.k)}>
              <span className="x3-num" aria-hidden="true">{x.fait ? <Check /> : i + 1}</span>
              <span><b>{x.t}</b><small>{x.dit}</small></span>
              <span className="sr-only">{x.fait ? "fait" : "à faire"}</span>
              <ChevronDown aria-hidden="true" className="x3-fleche" />
            </button>
            {cle === x.k && (
              <div className="x3-travail">
                {x.k === "balance" && (<><div className="x3-outils"><button type="button" className="q-b is-petit" onClick={() => e.dire("Import : choisissez le fichier Excel de la balance")}><Upload aria-hidden="true" />Réimporter</button><button type="button" className="q-b is-petit" onClick={() => e.dire("Nouvelle ligne de balance")}><Plus aria-hidden="true" />Ajouter une ligne</button></div><div className="x-defile"><Balance e={e} /></div></>)}
                {x.k === "affect" && (libres ? <div className="x-defile"><Balance e={{ ...e, lignes: e.lignes.filter((l) => !l.poste) }} onAffecter={e.affecter} /></div> : <p className="q-doux">Rien à affecter.</p>)}
                {x.k === "annexes" && (
                  <ul className="x3-annexes">
                    {[["notes", "Notes"], ["immo", "Variation des immobilisations"], ["registre", "Registre des immobilisations"], ["tdrf", "TDRF : réintégrations et déductions"], ["flux", "Flux : mouvements de financement"]].map(([k, t]) => (
                      <li key={k + t}><button type="button" onClick={() => e.dire(`${t} : feuille ouverte`)}><FileText aria-hidden="true" />{t}<ChevronRight aria-hidden="true" /></button></li>
                    ))}
                  </ul>
                )}
                {x.k === "controle" && <Voyants e={e} />}
                {x.k === "liasse" && (
                  <div className="x3-liasse">
                    <p>La liasse réunit la fiche de la société, les principes comptables, le bilan, l'état de résultat, les flux, les notes et les annexes, comparés à {e.annee - 1}.</p>
                    <div className="x3-outils">
                      <button type="button" className="q-b is-petit is-plein" disabled={ko.length > 0} onClick={() => e.dire("Liasse prête à imprimer")}><Printer aria-hidden="true" />Imprimer la liasse</button>
                      {ko.length > 0 && <small className="q-doux">D'abord corriger les contrôles en écart.</small>}
                    </div>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ol>
      <h2 className="x3-titre">Les états de {e.annee}</h2>
      <ul className="x3-etats">
        {[["actif", "Bilan actif"], ["passif", "Bilan passif"], ["resultat", "État de résultat"], ...AUTRES.filter(([, , g]) => g !== "Annexes")].map(([k, t]) => (
          <li key={k}><button type="button" onClick={() => e.dire(`${t} ${e.annee} : feuille ouverte`)}><FileText aria-hidden="true" />{t}</button></li>
        ))}
      </ul>
      <Annonce a={e.annonce} onFin={() => e.setAnnonce(null)} />
    </main>
  );
}

/* ---------------------------------------------------------------- 4. La clôture, avec le compte au poste (recommandée) */
const LES_ETATS = [
  ["États", [["actif", "Bilan actif"], ["passif", "Bilan passif"], ["resultat", "État de résultat"], ["flux", "Flux de trésorerie"]]],
  ["Analyses", [["sig", "SIG"], ["tdrf", "TDRF"], ["synthese", "Synthèse AFFECTAT"]]],
  ["Annexes", [["notes", "Notes"], ["immo", "Variation des immobilisations"], ["registre", "Registre des immobilisations"]]],
];
/** Affecter : les comptes à gauche, l'état à droite ; une ligne de l'état montre ses comptes. */
function Affecter({ e }) {
  const [etat, setEtat] = useState("actif");
  const [poste, setPoste] = useState(null);
  const libres = e.lignes.filter((l) => !l.poste);
  const comptes = poste ? e.lignes.filter((l) => l.poste === poste) : [];
  return (
    <div className="x4-cote">
      <div className="x4-cote__g">
        <h3>{libres.length ? `${libres.length} compte${libres.length > 1 ? "s" : ""} sans poste` : "Chaque compte a son poste"}</h3>
        {libres.length ? <div className="x-defile"><Balance e={{ ...e, lignes: libres }} onAffecter={e.affecter} dense /></div>
          : <p className="q-doux">Rien à affecter. Choisissez une ligne de l'état pour relire ses comptes.</p>}
        <div className="x2-trace" aria-live="polite">
          {poste ? (
            <>
              <h4>{POSTES[poste]} <small>{poste} · {comptes.length} compte{comptes.length > 1 ? "s" : ""}</small></h4>
              <ul>{comptes.map((l) => <li key={l.id}><span>{l.compte} · {l.libelle}</span><b>{montant(l.solde)}</b></li>)}</ul>
            </>
          ) : <p>Choisissez une ligne de l'état : ses comptes s'affichent ici.</p>}
        </div>
      </div>
      <div className="x4-cote__d">
        <div className="x2-choix" role="group" aria-label="État à relire">
          {[["actif", "Actif"], ["passif", "Passif"], ["resultat", "Résultat"]].map(([k, t]) => <button key={k} type="button" aria-pressed={etat === k} onClick={() => (setEtat(k), setPoste(null))}>{t}</button>)}
        </div>
        <div className="x-defile"><Etat etat={etat} e={e} choisi={poste} onChoisir={(k) => setPoste((x) => (x === k ? null : k))} /></div>
      </div>
    </div>
  );
}
/** Contrôler : un contrôle en écart s'ouvre sur les comptes en cause. */
function Controler({ e, onAller }) {
  const [vu, setVu] = useState(() => e.ctrl.find((c) => !c.ok)?.cle ?? null);
  return (
    <ul className="x4-ctrl">
      {e.ctrl.map((c) => {
        const comptes = c.cle === "is" ? e.lignes.filter((l) => l.poste === "R7") : e.lignes.filter((l) => !l.poste);
        const pourquoi = c.cle === "is" ? "L'impôt comptabilisé diffère de l'impôt calculé par le TDRF : relisez les réintégrations et déductions, ou le compte d'impôt."
          : c.cle === "bilan" ? "L'écart vient des comptes sans poste : une fois affectés, ils rejoignent l'actif, le passif ou le résultat."
            : "Ces comptes n'entrent dans aucun état tant qu'ils n'ont pas de poste.";
        return (
          <li key={c.cle} className={c.ok ? "is-ok" : "is-ko"}>
            {c.ok ? (
              <div className="x4-ctrl__ligne"><Check aria-hidden="true" /><span><b>{c.lib}</b><small>{c.detail}</small></span><span className="sr-only">juste</span></div>
            ) : (
              <>
                <button type="button" className="x4-ctrl__ligne" aria-expanded={vu === c.cle} onClick={() => setVu((x) => (x === c.cle ? null : c.cle))}>
                  <AlertTriangle aria-hidden="true" /><span><b>{c.lib}</b><small>Écart {montant(c.ecart)} · {c.detail}</small></span><span className="sr-only">en écart</span>
                  <ChevronDown aria-hidden="true" className="x3-fleche" />
                </button>
                {vu === c.cle && (
                  <div className="x4-ctrl__cause">
                    <p>{pourquoi}</p>
                    <ul>{comptes.map((l) => <li key={l.id}><span>{l.compte} · {l.libelle}</span><b>{montant(l.solde)}</b></li>)}</ul>
                    {c.cle === "is"
                      ? <button type="button" className="q-b is-petit" onClick={() => e.dire("TDRF : feuille ouverte")}><FileText aria-hidden="true" />Ouvrir le TDRF</button>
                      : comptes.length > 0 && <button type="button" className="q-b is-petit is-plein" onClick={() => onAller("affect")}><ArrowRight aria-hidden="true" />Affecter ces comptes</button>}
                  </div>
                )}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
/** Les états de l'exercice : une rangée de feuilles ; la feuille choisie s'ouvre dessous. */
/* ---- Feuilles (direction 4) : les sept feuilles qui restaient en encart ---- */
const somme = (ls, comptes) => (ls ?? []).filter((l) => l.poste && comptes.includes(l.compte)).reduce((t, l) => t + l.solde, 0);
const nombre = (v) => { const x = Number(String(v).replace(/\s/g, "").replace(",", ".")); return Number.isNaN(x) ? null : x; };

function Montant({ valeur, lib, onChange }) {
  const [v, setV] = useState("");
  useEffect(() => { setV(String(Math.round(valeur * 1000) / 1000).replace(".", ",")); }, [valeur]);
  return <input className="x5-montant" inputMode="decimal" aria-label={lib} value={v} onChange={(ev) => setV(ev.target.value)} onBlur={() => { const x = nombre(v); if (x !== null && x !== valeur) onChange(x); }} />;
}
/** Tableau comparé N / N-1 : sections, sous-titres, lignes, totaux. */
function Compare({ titre, annee, lignes, n, m, saisie = [], onSaisie }) {
  return (
    <table className="x-etat x5-compare">
      <caption className="sr-only">{titre}, {annee}{m ? ` et ${annee - 1}` : ""}</caption>
      <thead><tr><th scope="col">Rubrique</th><th scope="col">{annee}</th><th scope="col">{annee - 1}</th></tr></thead>
      <tbody>
        {lignes.map(([t, lib, k], i) => (t === "section" ? <tr key={i} className="x-etat__masse"><th scope="rowgroup" colSpan={3}>{lib}</th></tr>
          : t === "sous" ? <tr key={i} className="x5-sous"><th scope="row" colSpan={3}>{lib}</th></tr>
            : (
              <tr key={i} className={`x5-${t}`}>
                <th scope="row">{lib}</th>
                <td>{saisie.includes(k) && onSaisie && n ? <Montant valeur={n[k] ?? 0} lib={`${lib}, ${annee}`} onChange={(v) => onSaisie(k, v)} /> : n ? montant(n[k] ?? 0) : "–"}</td>
                <td>{m ? montant(m[k] ?? 0) : "–"}</td>
              </tr>
            )))}
      </tbody>
    </table>
  );
}
const Vide = ({ children }) => <p className="x5-vide">{children}</p>;

/* Flux de trésorerie */
const FLUX = [
  ["section", "Flux de trésorerie liés à l'exploitation"], ["ligne", "Résultat net de l'exercice", "rn"], ["sous", "Ajustements pour :"],
  ["retrait", "Dotations aux amortissements et aux provisions", "dot"], ["retrait", "Intérêts sur placements courus et non échus", "ip"], ["sous", "Variation des :"],
  ["retrait", "Clients et comptes rattachés", "vc"], ["retrait", "Autres actifs", "va"], ["retrait", "Fournisseurs et autres dettes", "vf"], ["retrait", "Modifications comptables", "mc"],
  ["total", "Flux de trésorerie provenant des opérations d'exploitation", "exp"],
  ["section", "Flux de trésorerie liés à l'investissement"], ["ligne", "Acquisition / Cession d'immobilisations corporelles et incorporelles", "immo"],
  ["ligne", "Acquisition / Cession d'immobilisations financières", "fin"], ["total", "Flux de trésorerie affectés à des activités d'investissement", "inv"],
  ["section", "Flux de trésorerie liés aux activités de financement"], ["ligne", "Variation des placements", "vp"],
  ["ligne", "Encaissement suite à une augmentation de capital", "cap"], ["ligne", "Distribution de dividendes", "div"], ["ligne", "Emprunts contractés", "contr"],
  ["ligne", "Remboursements d'emprunts", "remb"], ["total", "Flux de trésorerie affecté à des activités de financement", "finc"],
  ["grand", "Variation de trésorerie", "vt"], ["ligne", "Trésorerie au début de l'exercice", "debut"], ["total", "Trésorerie à la clôture de l'exercice", "cloture"],
];
const SAISIE_FLUX = ["cap", "div", "contr", "remb"];
function fluxDe(p, q, saisi = {}) {
  if (!p || !q) return null;
  const rn = resultatNet(p), dot = p.R4;
  const vc = -(p.A5 - q.A5), va = -((p.A4 + p.A6) - (q.A4 + q.A6)), vf = (-p.P5 - p.P6) - (-q.P5 - q.P6);
  const exp = rn + dot + vc + va + vf;
  const immo = -((p.A1 + p.A2) - (q.A1 + q.A2) + dot), fin = -(p.A3 - q.A3), inv = immo + fin;
  const cap = saisi.cap ?? (-p.P1) - (-q.P1);
  const emp = (-p.P4) - (-q.P4);
  const contr = saisi.contr ?? Math.max(emp, 0), remb = saisi.remb ?? Math.min(emp, 0);
  const div = saisi.div ?? (p.A7 - q.A7) - exp - inv - cap - contr - remb;
  const finc = cap + div + contr + remb, vt = exp + inv + finc;
  return { rn, dot, ip: 0, vc, va, vf, mc: 0, exp, immo, fin, inv, vp: 0, cap, div, contr, remb, finc, vt, debut: q.A7, cloture: q.A7 + vt };
}
function FeuilleFlux({ e, lecture }) {
  const [saisi, setSaisi] = useState({});
  const n = fluxDe(e.p, e.pp, saisi[e.annee]);
  const pm2 = e.pDe(e.annee - 2);
  const m = e.pp && pm2 ? fluxDe(e.pp, pm2) : null;
  if (!n) return <Vide>Le flux de trésorerie se calcule à partir de deux bilans : il faut la balance {e.annee - 1}.</Vide>;
  const juste = Math.abs(n.cloture - e.p.A7) < 0.01;
  return (
    <>
      {!lecture && <p className="x5-aide">Les montants de financement se saisissent dans la colonne {e.annee} ; le reste vient des deux bilans.</p>}
      <Compare titre="Flux de trésorerie" annee={e.annee} lignes={FLUX} n={n} m={m} saisie={SAISIE_FLUX}
        onSaisie={lecture ? undefined : (k, v) => (setSaisi((x) => ({ ...x, [e.annee]: { ...x[e.annee], [k]: v } })), e.dire("Flux enregistré"))} />
      <p className={`x5-verif ${juste ? "is-ok" : "is-ko"}`}>{juste ? <Check aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}
        {juste ? `La trésorerie de clôture égale les liquidités du bilan (${montant(e.p.A7)}).` : `Écart de ${montant(n.cloture - e.p.A7)} avec les liquidités du bilan (${montant(e.p.A7)}).`}</p>
    </>
  );
}

/* Soldes intermédiaires de gestion */
const SIG = [
  ["Marge commerciale", "mc", [["Ventes de marchandises", "vm"]], [["Coût d'achat des marchandises vendues", "cam"]]],
  ["Valeur ajoutée", "va", [["Autres produits d'exploitation", "ape"], ["Production stockée", "ps"], ["Production immobilisée", "pi"]], [["Achats d'approvisionnements consommés", "aac"], ["Autres charges externes", "ace"]]],
  ["Excédent (ou insuffisance) brut d'exploitation", "ebe", [], [["Impôts et taxes", "it"], ["Charges de personnel", "pers"]]],
  ["Résultat des activités ordinaires", "ro", [["Autres produits ordinaires", "apo"], ["Produits financiers", "pf"], ["Transferts de charges", "tc"], ["Reprises sur provisions antérieures", "rp"]],
    [["Autres charges ordinaires", "aco"], ["Charges financières nettes", "cf"], ["Dotations aux amortissements et aux provisions", "dot"], ["Autres charges d'exploitation", "ace2"], ["Impôt sur les sociétés", "is"]]],
  ["Résultat net de l'exercice", "rn", [["Gains extraordinaires", "ge"], ["Effet des modifications comptables", "emc"]], [["Pertes extraordinaires", "pe"]]],
];
function sigDe(ls) {
  if (!ls?.length) return null;
  const pr = (c) => -somme(ls, c), ch = (c) => somme(ls, c);
  const v = { vm: pr(["7070"]), cam: ch(["6070", "6037"]), ape: pr(["7060"]), ps: 0, pi: 0, aac: 0, ace: ch(["6130", "6220"]), it: 0, pers: ch(["6400", "6470"]),
    apo: 0, pf: 0, tc: 0, rp: 0, aco: 0, cf: ch(["6510"]), dot: ch(["6810"]), ace2: ch(["6580"]), is: ch(["6900"]), ge: 0, emc: 0, pe: 0 };
  v.mc = v.vm - v.cam;
  v.va = v.mc + v.ape + v.ps + v.pi - v.aac - v.ace;
  v.ebe = v.va - v.it - v.pers;
  v.ro = v.ebe + v.apo + v.pf + v.tc + v.rp - v.aco - v.cf - v.dot - v.ace2 - v.is;
  v.rn = v.ro + v.ge + v.emc - v.pe;
  return v;
}
function FeuilleSig({ e }) {
  const n = sigDe(e.lignes), m = sigDe(e.prec);
  if (!n) return <Vide>Aucune balance pour {e.annee}.</Vide>;
  return (
    <table className="x-etat x5-sig">
      <caption className="sr-only">Soldes intermédiaires de gestion, {e.annee}</caption>
      <thead><tr><th scope="col">Rubrique</th><th scope="col">Produits</th><th scope="col">Charges</th><th scope="col">Solde {e.annee}</th><th scope="col">Solde {e.annee - 1}</th></tr></thead>
      {SIG.map(([lib, k, prods, chs], i) => (
        <tbody key={k}>
          {i > 0 && <tr className="x5-report"><th scope="row">{SIG[i - 1][0]}</th><td /><td /><td>{montant(n[SIG[i - 1][1]])}</td><td /></tr>}
          {prods.map(([l, c]) => <tr key={c}><th scope="row">{l}</th><td>{montant(n[c])}</td><td /><td /><td /></tr>)}
          {chs.map(([l, c]) => <tr key={c}><th scope="row">{l}</th><td /><td>{montant(n[c])}</td><td /><td /></tr>)}
          <tr className="x5-solde"><th scope="row">{lib}</th><td /><td /><td>{montant(n[k])}</td><td>{m ? montant(m[k]) : "–"}</td></tr>
        </tbody>
      ))}
    </table>
  );
}

/* TDRF */
function tdrfDepart(annee, p) {
  const lignes = [
    { id: "a1", g: "cnd", lib: "Amendes et pénalités", v: 1200 }, { id: "a2", g: "cnd", lib: "Cadeaux et dons au-delà du plafond", v: 850 },
    { id: "a3", g: "am", lib: "Réintégration des amortissements de l'exercice", v: 0 },
    { id: "a4", g: "pr", lib: "Provisions pour créances douteuses", v: 4200 }, { id: "a5", g: "pr", lib: "Provisions pour dépréciation des stocks destinés à la vente", v: 0 },
    { id: "d1", g: "ded", lib: "Déduction des amortissements de l'exercice", v: 0 }, { id: "d2", g: "ded", lib: "Intérêts des dépôts et titres en devises ou en dinars convertibles", v: 1598.4 },
    { id: "d3", g: "def", lib: "Déduction des déficits reportés", v: 0 },
  ];
  const params = { caLocal: -p.R1, caExport: 0, taux: 25, tauxMin: 0.2, plancher: 500, css: 0, acomptes: annee === 2026 ? 9800 : 0, rs: annee === 2026 ? 1240.5 : 0 };
  const t = calculTdrf(p, lignes, params);
  if (annee !== 2026 && Math.abs(t.is - p.R7) > 0.01) {
    const ecart = Math.round((p.R7 / 0.25 - t.rf) * 1000) / 1000;
    lignes.push(ecart > 0 ? { id: "l1", g: "ar", lib: "Charges non déductibles diverses", v: ecart, libre: true } : { id: "l1", g: "ad", lib: "Bénéfices exceptionnels non imposables", v: -ecart, libre: true });
  }
  return { lignes, params };
}
function calculTdrf(p, lignes, x) {
  const s = (gs) => lignes.filter((l) => gs.includes(l.g)).reduce((t, l) => t + l.v, 0);
  const rcai = resultatNet(p) + p.R7;
  const reint = s(["cnd", "am", "pr", "ar"]), prov = s(["pr"]);
  const avant = rcai + reint - s(["ded", "ad"]);
  const provDed = Math.min(prov, Math.max(0, avant * 0.5));
  const apresProv = avant - provDed;
  const rf = apresProv - s(["def"]);
  const isNormal = Math.max(0, rf) * x.taux / 100;
  const minimum = Math.max(x.caLocal * x.tauxMin / 100, x.plancher);
  const is = Math.max(isNormal, minimum);
  return { rcai, reint, avant, provDed, apresProv, rf, isNormal, minimum, is, apayer: is + x.css - x.acomptes - x.rs };
}
const GROUPES_TDRF = [["cnd", "Réintégrations — charges non déductibles"], ["am", "Réintégrations — amortissements"], ["pr", "Réintégrations — provisions"], ["ar", "Autres réintégrations"]];
function FeuilleTdrf({ e, lecture }) {
  const [etat, setEtat] = useState({});
  const cur = etat[e.annee] ?? tdrfDepart(e.annee, e.p);
  const maj = (f) => setEtat((x) => ({ ...x, [e.annee]: f(x[e.annee] ?? tdrfDepart(e.annee, e.p)) }));
  const t = calculTdrf(e.p, cur.lignes, cur.params);
  if (!e.lignes.length) return <Vide>Aucune balance pour {e.annee}.</Vide>;
  const ligne = (l) => (
    <tr key={l.id}>
      <th scope="row">{l.libre && !lecture ? <input className="x5-libelle" aria-label="Libellé" value={l.lib} onChange={(ev) => maj((c) => ({ ...c, lignes: c.lignes.map((x) => (x.id === l.id ? { ...x, lib: ev.target.value } : x)) }))} /> : l.lib}</th>
      <td>{lecture ? montant(l.v) : <Montant valeur={l.v} lib={l.lib} onChange={(v) => maj((c) => ({ ...c, lignes: c.lignes.map((x) => (x.id === l.id ? { ...x, v } : x)) }))} />}</td>
      <td className="x5-actions">{l.libre && !lecture && <button type="button" className="q-menu__bouton" aria-label={`Retirer ${l.lib}`} onClick={() => maj((c) => ({ ...c, lignes: c.lignes.filter((x) => x.id !== l.id) }))}><Trash2 aria-hidden="true" /></button>}</td>
    </tr>
  );
  const ajout = (g) => !lecture && (
    <tr className="x5-ajout"><td colSpan={3}><button type="button" className="q-lien" onClick={() => maj((c) => ({ ...c, lignes: [...c.lignes, { id: `l${Math.random()}`, g, lib: "", v: 0, libre: true }] }))}><Plus aria-hidden="true" />Ajouter une ligne</button></td></tr>
  );
  const res = (lib, v, fort) => <tr className={fort ? "x5-grand" : "x5-total"}><th scope="row">{lib}</th><td>{montant(v)}</td><td /></tr>;
  const param = (k, lib, pc) => (
    <tr key={k}><th scope="row">{lib}</th><td>{lecture ? (pc ? `${cur.params[k]} %` : montant(cur.params[k])) : <Montant valeur={cur.params[k]} lib={lib} onChange={(v) => maj((c) => ({ ...c, params: { ...c.params, [k]: v } }))} />}</td><td /></tr>
  );
  return (
    <div className="x5-tdrf">
      <table className="x-etat">
        <caption className="sr-only">Tableau de détermination du résultat fiscal {e.annee}</caption>
        <thead><tr><th scope="col">Rubrique</th><th scope="col">{e.annee}</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{res("Résultat comptable avant impôt", t.rcai)}</tbody>
        {GROUPES_TDRF.map(([g, lib]) => (
          <tbody key={g}><tr className="x-etat__masse"><th scope="rowgroup" colSpan={3}>{lib}</th></tr>{cur.lignes.filter((l) => l.g === g).map(ligne)}{g === "ar" && ajout("ar")}</tbody>
        ))}
        <tbody>{res("Total des réintégrations", t.reint)}</tbody>
        <tbody><tr className="x-etat__masse"><th scope="rowgroup" colSpan={3}>Déductions</th></tr>{cur.lignes.filter((l) => l.g === "ded" || l.g === "ad").map(ligne)}{ajout("ad")}</tbody>
        <tbody>
          {res("Résultat fiscal avant déduction des provisions", t.avant)}
          <tr><th scope="row">Provisions déductibles (plafonnées à 50 % du résultat fiscal)</th><td>{montant(t.provDed)}</td><td /></tr>
          {res("Résultat fiscal après déduction des provisions", t.apresProv)}
          {cur.lignes.filter((l) => l.g === "def").map(ligne)}
          {res("Résultat fiscal", t.rf, true)}
        </tbody>
        <tbody>
          <tr className="x-etat__masse"><th scope="rowgroup" colSpan={3}>Impôt sur les sociétés</th></tr>
          {param("caLocal", "Chiffre d'affaires local")}{param("caExport", "Chiffre d'affaires export")}{param("taux", "Taux d'imposition (%)", true)}
          {param("tauxMin", "Taux minimum d'impôt (%)", true)}{param("plancher", "Plancher du minimum d'impôt")}
          <tr><th scope="row">Impôt au taux normal</th><td>{montant(t.isNormal)}</td><td /></tr>
          <tr><th scope="row">Minimum d'impôt (plancher inclus)</th><td>{montant(t.minimum)}</td><td /></tr>
          {res("Impôt sur les sociétés (le plus élevé des deux)", t.is, true)}
        </tbody>
        <tbody>
          <tr className="x-etat__masse"><th scope="rowgroup" colSpan={3}>Impôt à payer</th></tr>
          {param("css", "Contribution sociale de solidarité")}{param("acomptes", "Acomptes provisionnels payés")}{param("rs", "Retenue à la source")}
          {res(t.apayer >= 0 ? "Impôt restant à payer" : "Excédent d'impôt", Math.abs(t.apayer), true)}
        </tbody>
      </table>
      <p className={`x5-verif ${Math.abs(t.is - e.p.R7) < 0.01 ? "is-ok" : "is-ko"}`}>
        {Math.abs(t.is - e.p.R7) < 0.01 ? <Check aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}
        Impôt comptabilisé au compte 6900 : {montant(e.p.R7)}{Math.abs(t.is - e.p.R7) < 0.01 ? ", égal au calcul." : `, écart de ${montant(e.p.R7 - t.is)}.`}
      </p>
    </div>
  );
}

/* Synthèse AFFECTAT */
function FeuilleSynthese({ e }) {
  const groupes = Object.keys(CODES).map((k) => [CODES[k], POSTES[k], e.lignes.filter((l) => l.poste === k)]).filter(([, , ls]) => ls.length);
  const libres = e.lignes.filter((l) => !l.poste);
  const tot = e.lignes.reduce((t, l) => t + l.solde, 0);
  return (
    <table className="x-etat x5-synthese">
      <caption className="sr-only">Synthèse AFFECTAT {e.annee}</caption>
      <thead><tr><th scope="col">Code</th><th scope="col">Libellé</th><th scope="col">Comptes</th><th scope="col">Solde</th></tr></thead>
      <tbody>
        {groupes.map(([c, lib, ls]) => <tr key={c}><th scope="row" className="x-compte">{c}</th><td>{lib}</td><td>{ls.length}</td><td>{montant(ls.reduce((t, l) => t + l.solde, 0))}</td></tr>)}
        {libres.length > 0 && <tr className="is-libre"><th scope="row"><span className="q-ton is-rouge">Sans code</span></th><td>Lignes non reclassées</td><td>{libres.length}</td><td>{montant(libres.reduce((t, l) => t + l.solde, 0))}</td></tr>}
      </tbody>
      <tfoot><tr><th scope="row" colSpan={2}>Total (débit − crédit)</th><td>{e.lignes.length}</td><td>{montant(tot)}</td></tr></tfoot>
    </table>
  );
}

/* Immobilisations : registre et variation */
const CATEGORIES = [
  { id: "log", nom: "Logiciels", masse: "Incorporelles", taux: 33.33 }, { id: "info", nom: "Matériel informatique", masse: "Corporelles", taux: 33.33 },
  { id: "mob", nom: "Mobilier de bureau", masse: "Corporelles", taux: 10 }, { id: "trans", nom: "Matériel de transport", masse: "Corporelles", taux: 20 },
];
const BIENS = [
  { id: "b1", cat: "log", libelle: "Logiciel de paie", date: "2024-01-10", cout: 12000, taux: 33.33, cession: null, valeur: 0 },
  { id: "b2", cat: "info", libelle: "Serveur Dell PowerEdge", date: "2024-02-01", cout: 38400, taux: 33.33, cession: null, valeur: 0 },
  { id: "b3", cat: "info", libelle: "Postes de travail (8)", date: "2025-06-01", cout: 31000, taux: 33.33, cession: null, valeur: 0 },
  { id: "b4", cat: "info", libelle: "Imprimantes multifonctions", date: "2026-03-12", cout: 16000, taux: 33.33, cession: null, valeur: 0 },
  { id: "b5", cat: "mob", libelle: "Mobilier de l'agence", date: "2023-09-01", cout: 18200, taux: 10, cession: null, valeur: 0 },
  { id: "b6", cat: "trans", libelle: "Peugeot Partner", date: "2022-05-10", cout: 42000, taux: 20, cession: "2026-10-01", valeur: 21000 },
];
const jour = (s) => new Date(`${s}T00:00:00`);
const dateFr = (s) => (s ? jour(s).toLocaleDateString("fr-FR") : "");
function amortJusqua(b, fin) {
  const debut = jour(b.date);
  const stop = b.cession && jour(b.cession) < fin ? jour(b.cession) : fin;
  const jours = Math.max(0, (stop - debut) / 864e5);
  return Math.min(b.cout, (b.cout * b.taux / 100) * (jours / 365));
}
function ligneBien(b, annee) {
  const ouv = jour(`${annee}-01-01`), clo = jour(`${annee}-12-31`);
  const present = jour(b.date) <= clo;
  const sorti = b.cession && jour(b.cession) < ouv;
  if (!present || sorti) return null;
  const acquisAvant = jour(b.date) < ouv;
  const cedeDans = b.cession && jour(b.cession) <= clo;
  const amOuv = acquisAvant ? amortJusqua(b, ouv) : 0;
  const amFin = amortJusqua(b, new Date(clo.getTime() + 864e5));
  return { brutOuv: acquisAvant ? b.cout : 0, acq: acquisAvant ? 0 : b.cout, cess: cedeDans ? b.cout : 0, brutClo: cedeDans ? 0 : b.cout,
    amOuv, dot: amFin - amOuv, amSort: cedeDans ? amFin : 0, amClo: cedeDans ? 0 : amFin, vnc: cedeDans ? 0 : b.cout - amFin, cede: cedeDans };
}
const COLS_IMMO = [["brutOuv", "Brut ouverture"], ["acq", "Acquisitions"], ["cess", "Cessions brutes"], ["brutClo", "Brut clôture"], ["amOuv", "Amort. ouverture"], ["dot", "Dotations"], ["amSort", "Amort. des cessions"], ["amClo", "Amort. clôture"], ["vnc", "Valeur nette"]];
const ajouterLignes = (ls) => Object.fromEntries(COLS_IMMO.map(([k]) => [k, ls.reduce((t, l) => t + l[k], 0)]));
function FeuilleVariation({ e, biens }) {
  const parCat = CATEGORIES.map((c) => [c, ajouterLignes(biens.filter((b) => b.cat === c.id).map((b) => ligneBien(b, e.annee)).filter(Boolean))]);
  const masses = ["Incorporelles", "Corporelles"];
  return (
    <table className="x-etat x5-large">
      <caption className="sr-only">Tableau de variation des immobilisations {e.annee}</caption>
      <thead><tr><th scope="col">Catégorie</th>{COLS_IMMO.map(([k, l]) => <th key={k} scope="col">{l}</th>)}</tr></thead>
      {masses.map((ms) => {
        const ls = parCat.filter(([c]) => c.masse === ms);
        const tot = ajouterLignes(ls.map(([, v]) => v));
        return (
          <tbody key={ms}>
            <tr className="x-etat__masse"><th scope="rowgroup" colSpan={10}>Immobilisations {ms.toLowerCase()}</th></tr>
            {ls.map(([c, v]) => <tr key={c.id}><th scope="row">{c.nom}</th>{COLS_IMMO.map(([k]) => <td key={k}>{montant(v[k])}</td>)}</tr>)}
            <tr className="x5-total"><th scope="row">Total {ms.toLowerCase()}</th>{COLS_IMMO.map(([k]) => <td key={k}>{montant(tot[k])}</td>)}</tr>
          </tbody>
        );
      })}
      <tfoot><tr><th scope="row">Total</th>{COLS_IMMO.map(([k]) => <td key={k}>{montant(ajouterLignes(parCat.map(([, v]) => v))[k])}</td>)}</tr></tfoot>
    </table>
  );
}
function FeuilleRegistre({ e, biens, lecture, onBien }) {
  return (
    <div className="x5-registre">
      {!lecture && (
        <div className="x3-outils">
          <button type="button" className="q-b is-petit is-plein" onClick={() => onBien("ajouter")}><Plus aria-hidden="true" />Ajouter un bien</button>
          <button type="button" className="q-b is-petit" onClick={() => onBien("importer")}><Upload aria-hidden="true" />Importer des biens</button>
        </div>
      )}
      {CATEGORIES.map((c) => {
        const ls = biens.filter((b) => b.cat === c.id).map((b) => [b, ligneBien(b, e.annee)]).filter(([, l]) => l);
        if (!ls.length) return null;
        return (
          <section key={c.id} aria-label={c.nom} className="x5-cat">
            <h4>{c.nom} <small>{c.masse} · {String(c.taux).replace(".", ",")} %</small></h4>
            <div className="x-defile">
              <table className="x-etat">
                <thead><tr><th scope="col">Bien</th><th scope="col">Acquis le</th><th scope="col">Coût</th><th scope="col">Taux</th><th scope="col">Dotation {e.annee}</th><th scope="col">Amort. cumulé</th><th scope="col">Valeur nette</th>{!lecture && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
                <tbody>
                  {ls.map(([b, l]) => (
                    <tr key={b.id}>
                      <th scope="row">{b.libelle}{l.cede && <small className="x5-cede">Cédé le {dateFr(b.cession)}{b.valeur ? ` pour ${montant(b.valeur)}` : ", sans prix de cession"}</small>}</th>
                      <td>{dateFr(b.date)}</td><td>{montant(b.cout)}</td><td>{String(b.taux).replace(".", ",")} %</td><td>{montant(l.dot)}</td><td>{montant(l.amClo + l.amSort)}</td><td>{l.cede ? "Cédé" : montant(l.vnc)}</td>
                      {!lecture && (
                        <td className="x5-actions">
                          <Menu libelle={`Actions pour ${b.libelle}`} items={[
                            { lib: "Modifier", icone: Pencil, onClick: () => onBien("modifier", b) },
                            b.cession ? { lib: "Annuler la cession", icone: Undo2, onClick: () => onBien("reactiver", b) } : { lib: "Céder", icone: ArrowRight, onClick: () => onBien("ceder", b) },
                            { lib: "Supprimer", icone: Trash2, rouge: true, onClick: () => onBien("supprimer", b) },
                          ]} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}

/* Notes aux états financiers */
const NOTES_COMPTES = [
  ["5.4", "Clients et comptes rattachés", "A5"], ["5.5", "Autres actifs courants", "A6"], ["5.6", "Liquidités et équivalents de liquidités", "A7"],
  ["6.2", "Fournisseurs et comptes rattachés", "P5"], ["6.3", "Autres passifs courants", "P6"], ["7.1", "Autres charges d'exploitation", "R5"],
];
const IMMO_NOTES = [["5.1", "Immobilisations incorporelles", ["2130"], ["2813"]], ["5.2", "Immobilisations corporelles", ["2234", "2282"], ["2823"]], ["5.3", "Immobilisations financières", ["2750"], []]];
function FeuilleNotes({ e, lecture, soc }) {
  const [principes, setPrincipes] = useState("Les états financiers sont établis conformément au système comptable des entreprises. Ils sont présentés en dinars tunisiens, au coût historique. Les immobilisations sont amorties selon le mode linéaire.");
  const [libres, setLibres] = useState([{ id: "n1", titre: "Événements postérieurs à la clôture", texte: "Aucun événement significatif n'est survenu après la date de clôture." }]);
  const prec = e.prec ?? [];
  const sens = (k) => (k.startsWith("P") || k.startsWith("R1") ? -1 : 1);
  return (
    <div className="x5-notes">
      <section>
        <h4>1. Présentation de la société</h4>
        <dl className="x5-fiche">
          <div><dt>Raison sociale</dt><dd>{soc.nom}</dd></div><div><dt>Forme</dt><dd>{soc.type}</dd></div>
          <div><dt>RNE</dt><dd>{soc.rne || "Non renseigné"}</dd></div><div><dt>Capital</dt><dd>{montant(-e.p.P1)} DT</dd></div>
        </dl>
      </section>
      <section>
        <h4>2. Principes comptables</h4>
        {lecture ? <p>{principes}</p> : <textarea className="x5-texte" aria-label="Principes comptables" rows={3} value={principes} onChange={(ev) => setPrincipes(ev.target.value)} onBlur={() => e.dire("Principes comptables enregistrés")} />}
      </section>
      {IMMO_NOTES.map(([n, t, brut, am]) => {
        const v = (ls, cs) => somme(ls, cs);
        return (
          <section key={n}>
            <h4>{n} {t}</h4>
            <table className="x-etat x5-note">
              <thead><tr><th scope="col">Rubrique</th><th scope="col">{e.annee}</th><th scope="col">{e.annee - 1}</th></tr></thead>
              <tbody>
                <tr><th scope="row">Valeur brute</th><td>{montant(v(e.lignes, brut))}</td><td>{montant(v(prec, brut))}</td></tr>
                <tr><th scope="row">{am.length ? "Amortissements" : "Provisions"}</th><td>{montant(v(e.lignes, am))}</td><td>{montant(v(prec, am))}</td></tr>
              </tbody>
              <tfoot><tr><th scope="row">Valeur nette</th><td>{montant(v(e.lignes, [...brut, ...am]))}</td><td>{montant(v(prec, [...brut, ...am]))}</td></tr></tfoot>
            </table>
          </section>
        );
      })}
      {NOTES_COMPTES.map(([n, t, k]) => {
        const comptes = [...new Set([...e.lignes, ...prec].filter((l) => l.poste === k).map((l) => l.compte))];
        const val = (ls, c) => sens(k) * (ls.find((l) => l.compte === c && l.poste === k)?.solde ?? 0);
        return (
          <section key={n}>
            <h4>{n} {t}</h4>
            <table className="x-etat x5-note">
              <thead><tr><th scope="col">Compte</th><th scope="col">{e.annee}</th><th scope="col">{e.annee - 1}</th></tr></thead>
              <tbody>{comptes.map((c) => <tr key={c}><th scope="row">{c} · {[...e.lignes, ...prec].find((l) => l.compte === c).libelle}</th><td>{montant(val(e.lignes, c))}</td><td>{montant(val(prec, c))}</td></tr>)}</tbody>
              <tfoot><tr><th scope="row">Total</th><td>{montant(comptes.reduce((t, c) => t + val(e.lignes, c), 0))}</td><td>{montant(comptes.reduce((t, c) => t + val(prec, c), 0))}</td></tr></tfoot>
            </table>
          </section>
        );
      })}
      {libres.map((x, i) => (
        <section key={x.id}>
          {lecture ? <><h4>{8 + i}. {x.titre}</h4><p>{x.texte}</p></> : (
            <>
              <div className="x5-note-libre">
                <span>{8 + i}.</span>
                <input className="x5-libelle is-titre" aria-label="Titre de la note" value={x.titre} onChange={(ev) => setLibres((l) => l.map((y) => (y.id === x.id ? { ...y, titre: ev.target.value } : y)))} />
                <button type="button" className="q-menu__bouton" aria-label={`Retirer la note ${x.titre}`} onClick={() => (setLibres((l) => l.filter((y) => y.id !== x.id)), e.dire("Note retirée"))}><Trash2 aria-hidden="true" /></button>
              </div>
              <textarea className="x5-texte" aria-label={`Texte de la note ${x.titre}`} rows={2} value={x.texte} onChange={(ev) => setLibres((l) => l.map((y) => (y.id === x.id ? { ...y, texte: ev.target.value } : y)))} />
            </>
          )}
        </section>
      ))}
      {!lecture && <button type="button" className="q-b is-petit" onClick={() => setLibres((l) => [...l, { id: `n${Math.random()}`, titre: "Nouvelle note", texte: "" }])}><Plus aria-hidden="true" />Ajouter une note</button>}
    </div>
  );
}

/** Une feuille, en travail ou en lecture (impression). */
function Feuille({ f, e, lecture, soc, biens, onBien }) {
  if (["actif", "passif", "resultat"].includes(f)) return e.lignes.length ? <Etat etat={f} e={e} /> : <Vide>Aucune balance pour {e.annee}.</Vide>;
  if (f === "flux") return <FeuilleFlux e={e} lecture={lecture} />;
  if (f === "sig") return <FeuilleSig e={e} />;
  if (f === "tdrf") return <FeuilleTdrf e={e} lecture={lecture} />;
  if (f === "synthese") return <FeuilleSynthese e={e} />;
  if (f === "notes") return <FeuilleNotes e={e} lecture={lecture} soc={soc} />;
  if (f === "immo") return <FeuilleVariation e={e} biens={biens} />;
  if (f === "registre") return <FeuilleRegistre e={e} biens={biens} lecture={lecture} onBien={onBien} />;
  if (f === "controle") return <Voyants e={e} />;
  return null;
}
/* ---- Cartes de saisie (direction 4) ---- */
function Carte({ titre, sous, onFermer, children, pied, large }) {
  return (
    <Voile libelle={titre} onFermer={onFermer} large={large}>
      <div className="x5-carte">
        <header>
          <div><h2>{titre}</h2>{sous && <p>{sous}</p>}</div>
          <button type="button" className="q-fermer" aria-label="Fermer" onClick={onFermer}><X aria-hidden="true" /></button>
        </header>
        <div className="x5-carte__corps">{children}</div>
        {pied && <footer>{pied}</footer>}
      </div>
    </Voile>
  );
}
const Champ = ({ lib, aide, erreur, children, large }) => (
  <label className={`x5-champ ${large ? "is-large" : ""}`}>
    <span>{lib}</span>{children}
    {erreur ? <small className="is-erreur">{erreur}</small> : aide && <small>{aide}</small>}
  </label>
);
function Confirmer({ titre, texte, action, onOui, onFermer }) {
  return (
    <Carte titre={titre} onFermer={onFermer} pied={<><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b x5-danger" onClick={() => (onOui(), onFermer())}>{action}</button></>}>
      <p className="x5-texte-carte">{texte}</p>
    </Carte>
  );
}
const classeDe = (compte) => ({ 1: ["P1", "P2", "P3", "P4"], 2: ["A1", "A2", "A3"], 3: ["A4"], 4: ["A5", "A6", "P5", "P6"], 5: ["A7"], 6: ["R2", "R3", "R4", "R5", "R6", "R7"], 7: ["R1"] }[compte[0]] ?? []);
const virgule = (n) => (n ? String(n).replace(".", ",") : "");

function FormLigne({ e, ligne, onFermer, onGrille }) {
  const [v, setV] = useState(() => ({ compte: ligne?.compte ?? "", code: ligne?.poste ? CODES[ligne.poste] : "", dossier: false, libelle: ligne?.libelle ?? "", debit: virgule(ligne?.debit), credit: virgule(ligne?.credit) }));
  const [essai, setEssai] = useState(false);
  const set = (k) => (ev) => setV((x) => ({ ...x, [k]: ev.target.type === "checkbox" ? ev.target.checked : ev.target.value }));
  const d = nombre(v.debit || 0), c = nombre(v.credit || 0);
  const code = v.code.trim().toUpperCase();
  const err = {
    compte: !/^\d{3,10}$/.test(v.compte) ? "Un numéro de 3 à 10 chiffres." : e.lignes.some((l) => l.compte === v.compte && l.id !== ligne?.id) ? "Ce compte est déjà dans la balance." : "",
    libelle: v.libelle.trim() ? "" : "Le libellé est obligatoire.",
    montant: d === null || c === null ? "Montant illisible : chiffres et virgule seulement." : "",
  };
  const ok = !err.compte && !err.libelle && !err.montant;
  const proposes = classeDe(v.compte);
  const enregistrer = () => {
    setEssai(true);
    if (!ok) return;
    e.enregistrer({ id: ligne?.id ?? `${e.annee}-${v.compte}-${Date.now()}`, compte: v.compte, libelle: v.libelle.trim(), poste: POSTE_DE[code] ?? "", debit: d, credit: c, solde: Math.round((d - c) * 1000) / 1000 });
    e.dire(ligne ? `Ligne ${v.compte} modifiée` : `Ligne ${v.compte} ajoutée`);
    onFermer();
  };
  return (
    <Carte titre={ligne ? `Ligne ${ligne.compte}` : "Nouvelle ligne de balance"} sous={`Balance ${e.annee}`} onFermer={onFermer}
      pied={<><span className="x5-solde-calc">Solde : <b>{d !== null && c !== null ? montant(d - c) : "–"}</b></span><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={enregistrer}>{ligne ? "Enregistrer" : "Ajouter la ligne"}</button></>}>
      <div className="x5-grille">
        <Champ lib="N° de compte" erreur={essai && err.compte}><input inputMode="numeric" value={v.compte} onChange={set("compte")} placeholder="411000" autoFocus /></Champ>
        <Champ lib="Code AFFECTAT" aide={code && !POSTE_DE[code] ? "Code absent de la grille : la ligne restera sans poste." : code ? POSTES[POSTE_DE[code]] : "Facultatif ; sans code, la ligne attend son affectation."}>
          <input value={v.code} onChange={set("code")} placeholder="AC32" />
        </Champ>
        {proposes.length > 0 && (
          <div className="x5-proposes is-large" role="group" aria-label="Codes proposés pour cette classe de compte">
            {proposes.map((k) => <button key={k} type="button" aria-pressed={code === CODES[k]} onClick={() => setV((x) => ({ ...x, code: CODES[k] }))}><b>{CODES[k]}</b>{POSTES[k]}</button>)}
          </div>
        )}
        <label className="x5-case is-large"><input type="checkbox" checked={v.dossier} onChange={set("dossier")} /><span>Limiter ce code à ce dossier : le classement de ce compte ne change pas pour les autres sociétés.</span></label>
        <Champ lib="Libellé" large erreur={essai && err.libelle}><input value={v.libelle} onChange={set("libelle")} placeholder="Clients comptes rattachés" /></Champ>
        <Champ lib="Débit" erreur={essai && err.montant}><input inputMode="decimal" value={v.debit} onChange={set("debit")} placeholder="0,000" /></Champ>
        <Champ lib="Crédit"><input inputMode="decimal" value={v.credit} onChange={set("credit")} placeholder="0,000" /></Champ>
      </div>
      {onGrille && <button type="button" className="q-lien" onClick={onGrille}>Voir la grille AFFECTAT</button>}
    </Carte>
  );
}

function FormImport({ e, onFermer }) {
  const [rows, setRows] = useState(null);
  const lire = () => setRows(balance(2026).map((l) => {
    const code = l.poste ? CODES[l.poste] : CODES[classeDe(l.compte)[0]] ?? "";
    return { ...l, id: `${e.annee}-${l.compte}`, code, devine: !l.poste, dossier: false };
  }));
  const maj = (id, k, val) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [k]: val, ...(k === "code" ? { devine: false } : {}) } : r)));
  const td = rows?.reduce((t, r) => t + r.debit, 0) ?? 0, tc = rows?.reduce((t, r) => t + r.credit, 0) ?? 0;
  const devines = rows?.filter((r) => r.devine).length ?? 0;
  const sansCode = rows?.filter((r) => !POSTE_DE[r.code.toUpperCase()]).length ?? 0;
  const importer = () => {
    e.importer(rows.map(({ code, devine, dossier, ...l }) => ({ ...l, poste: POSTE_DE[code.toUpperCase()] ?? "" })));
    e.dire(`${rows.length} lignes importées dans la balance ${e.annee}`);
    onFermer();
  };
  return (
    <Carte large titre={`Importer la balance ${e.annee}`} sous="Colonnes reconnues : Compte, Libellé, Débit, Crédit, Affectat. Le solde est recalculé." onFermer={onFermer}
      pied={rows && <><span className="x5-solde-calc">{rows.length} lignes · débit {montant(td)} · crédit {montant(tc)}</span><button type="button" className="q-b" onClick={() => setRows(null)}>Changer de fichier</button><button type="button" className="q-b is-plein" onClick={importer}>Importer {rows.length} lignes</button></>}>
      {!rows ? (
        <div className="x5-depot">
          <FileSpreadsheet aria-hidden="true" />
          <p><b>Déposez l'export Excel (.xlsx) ou CSV de la balance</b> ou choisissez-le sur l'ordinateur.</p>
          <button type="button" className="q-b is-plein" onClick={lire}><Upload aria-hidden="true" />Choisir un fichier</button>
          {e.lignes.length > 0 && <p className="x5-alerte"><AlertTriangle aria-hidden="true" />L'import remplace les {e.lignes.length} lignes actuelles de la balance {e.annee}.</p>}
        </div>
      ) : (
        <>
          <p className={`x5-verif ${Math.abs(td - tc) < 0.01 ? "is-ok" : "is-ko"}`}>{Math.abs(td - tc) < 0.01 ? <Check aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}
            balance-{e.annee}.xlsx : débit = crédit. {devines ? `${devines} code${devines > 1 ? "s" : ""} deviné${devines > 1 ? "s" : ""} d'après la classe du compte, à relire.` : ""} {sansCode ? `${sansCode} ligne${sansCode > 1 ? "s" : ""} sans code reconnu.` : ""}</p>
          <div className="x-defile x5-apercu">
            <table className="x-balance is-dense">
              <thead><tr><th scope="col">Compte</th><th scope="col">Libellé</th><th scope="col">Débit</th><th scope="col">Crédit</th><th scope="col">Code</th><th scope="col">Ce dossier seulement</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={r.devine ? "is-devine" : ""}>
                    <td className="x-compte">{r.compte}</td><td>{r.libelle}</td><td>{montant(r.debit)}</td><td>{montant(r.credit)}</td>
                    <td><input className="x5-code" aria-label={`Code AFFECTAT du compte ${r.compte}`} value={r.code} onChange={(ev) => maj(r.id, "code", ev.target.value)} />{r.devine && <small className="x5-devine">Deviné, à relire</small>}</td>
                    <td><input type="checkbox" aria-label={`Limiter le code du compte ${r.compte} à ce dossier`} checked={r.dossier} onChange={(ev) => maj(r.id, "dossier", ev.target.checked)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Carte>
  );
}

function FormExercice({ e, onFermer }) {
  const [annee, setAnnee] = useState(String(Math.max(...e.annees) + 1));
  const [note, setNote] = useState("");
  const [essai, setEssai] = useState(false);
  const a = Number(annee);
  const err = !/^\d{4}$/.test(annee) ? "Une année sur quatre chiffres, par exemple 2027." : e.annees.includes(a) ? `L'exercice ${a} existe déjà.` : "";
  const creer = () => { setEssai(true); if (err) return; e.creer(a); e.dire(`Exercice ${a} créé : importez sa balance`); onFermer(); };
  return (
    <Carte titre="Nouvel exercice" sous="L'exercice s'ouvre vide ; sa balance s'importe ensuite." onFermer={onFermer}
      pied={<><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={creer}>Créer l'exercice</button></>}>
      <div className="x5-grille">
        <Champ lib="Exercice" erreur={essai && err}><input inputMode="numeric" value={annee} onChange={(ev) => setAnnee(ev.target.value)} autoFocus /></Champ>
        <Champ lib="Note" aide="Facultative, par exemple « balance provisoire »." large><input value={note} onChange={(ev) => setNote(ev.target.value)} /></Champ>
      </div>
    </Carte>
  );
}

function FormBien({ bien, onEnregistrer, onFermer }) {
  const [v, setV] = useState(() => ({ cat: bien?.cat ?? "info", libelle: bien?.libelle ?? "", date: bien?.date ?? "2026-12-10", taux: virgule(bien?.taux ?? 33.33), cout: virgule(bien?.cout) }));
  const [essai, setEssai] = useState(false);
  const set = (k) => (ev) => setV((x) => ({ ...x, [k]: ev.target.value }));
  const err = { libelle: v.libelle.trim() ? "" : "Le libellé est obligatoire.", cout: !(nombre(v.cout) > 0) ? "Un coût supérieur à zéro." : "", taux: !(nombre(v.taux) > 0) ? "Un taux supérieur à zéro." : "" };
  const ok = !err.libelle && !err.cout && !err.taux;
  return (
    <Carte titre={bien ? bien.libelle : "Nouveau bien"} sous="Registre des immobilisations" onFermer={onFermer}
      pied={<><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => { setEssai(true); if (ok) { onEnregistrer({ ...bien, id: bien?.id ?? `b${Date.now()}`, cat: v.cat, libelle: v.libelle.trim(), date: v.date, taux: nombre(v.taux), cout: nombre(v.cout), cession: bien?.cession ?? null, valeur: bien?.valeur ?? 0 }); onFermer(); } }}>{bien ? "Enregistrer" : "Ajouter le bien"}</button></>}>
      <div className="x5-grille">
        <div className="x5-proposes is-large" role="group" aria-label="Catégorie">
          {CATEGORIES.map((c) => <button key={c.id} type="button" aria-pressed={v.cat === c.id} onClick={() => setV((x) => ({ ...x, cat: c.id, taux: virgule(c.taux) }))}><b>{c.nom}</b>{c.masse} · {virgule(c.taux)} %</button>)}
        </div>
        <Champ lib="Libellé" large erreur={essai && err.libelle}><input value={v.libelle} onChange={set("libelle")} placeholder="Camion Iveco" autoFocus /></Champ>
        <Champ lib="Date d'acquisition"><input type="date" value={v.date} onChange={set("date")} /></Champ>
        <Champ lib="Taux (%)" erreur={essai && err.taux}><input inputMode="decimal" value={v.taux} onChange={set("taux")} /></Champ>
        <Champ lib="Coût d'acquisition (DT)" erreur={essai && err.cout}><input inputMode="decimal" value={v.cout} onChange={set("cout")} placeholder="0,000" /></Champ>
      </div>
    </Carte>
  );
}
function FormCession({ bien, onEnregistrer, onFermer }) {
  const [date, setDate] = useState("2026-12-10");
  const [valeur, setValeur] = useState("");
  return (
    <Carte titre={`Céder ${bien.libelle}`} sous="Le bien sort du registre à cette date ; ses amortissements s'arrêtent." onFermer={onFermer}
      pied={<><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (onEnregistrer({ ...bien, cession: date, valeur: nombre(valeur || 0) ?? 0 }), onFermer())}>Enregistrer la cession</button></>}>
      <div className="x5-grille">
        <Champ lib="Date de cession"><input type="date" value={date} min={bien.date} onChange={(ev) => setDate(ev.target.value)} autoFocus /></Champ>
        <Champ lib="Valeur de cession (DT)"><input inputMode="decimal" value={valeur} onChange={(ev) => setValeur(ev.target.value)} placeholder="0,000" /></Champ>
      </div>
    </Carte>
  );
}
function FormImportBiens({ onImporter, onFermer }) {
  const [lus, setLus] = useState(null);
  const exemple = [
    { id: "i1", cat: "info", libelle: "Ordinateurs portables (4)", date: "2026-09-15", cout: 14800, taux: 33.33, cession: null, valeur: 0 },
    { id: "i2", cat: "mob", libelle: "Armoires d'archives", date: "2026-04-02", cout: 3600, taux: 10, cession: null, valeur: 0 },
  ];
  return (
    <Carte titre="Importer des biens" sous="Colonnes reconnues : Catégorie, Libellé, Date d'acquisition, Coût, Taux." onFermer={onFermer}
      pied={lus && <><button type="button" className="q-b" onClick={() => setLus(null)}>Changer de fichier</button><button type="button" className="q-b is-plein" onClick={() => (onImporter(lus), onFermer())}>Importer {lus.length} biens</button></>}>
      {!lus ? (
        <div className="x5-depot"><FileSpreadsheet aria-hidden="true" /><p><b>Déposez le fichier Excel des immobilisations</b> ou choisissez-le sur l'ordinateur.</p><button type="button" className="q-b is-plein" onClick={() => setLus(exemple)}><Upload aria-hidden="true" />Choisir un fichier</button></div>
      ) : (
        <ul className="x5-lus">{lus.map((b) => <li key={b.id}><b>{b.libelle}</b><span>{CATEGORIES.find((c) => c.id === b.cat).nom} · {dateFr(b.date)} · {montant(b.cout)} · {virgule(b.taux)} %</span></li>)}</ul>
      )}
    </Carte>
  );
}

/* ---- Écran : les sociétés ---- */
const SOCIETES = [
  { id: "amc", nom: "Amilcar Conseil", code: "AMC", rne: "1712345A", type: "SARL", statut: "actif" },
  { id: "cbs", nom: "Cabinet médical Ben Salem", code: "CBS", rne: "1623456B", type: "Personne physique", statut: "actif" },
  { id: "bzm", nom: "Bizerte Marine", code: "BZM", rne: "1534567C", type: "SA", statut: "actif" },
  { id: "ctn", nom: "Carthage Négoce", code: "CTN", rne: "1445678D", type: "SUARL", statut: "actif" },
  { id: "nbc", nom: "Nabeul Céramique", code: "NBC", rne: "1356789E", type: "SA", statut: "actif" },
  { id: "kbr", nom: "Kairouan Bâtiment", code: "KBR", rne: "1178901G", type: "SARL", statut: "actif" },
  { id: "olf", nom: "Olivier & Fils", code: "OLF", rne: "", type: "SARL", statut: "en_attente" },
  { id: "djt", nom: "Djerba Tours", code: "DJT", rne: "", type: "SUARL", statut: "en_attente" },
  { id: "stx", nom: "Sfax Textile", code: "STX", rne: "1267890F", type: "SARL", statut: "inactif" },
];
const STATUTS = [["actif", "Actives"], ["en_attente", "En attente"], ["inactif", "Inactives"]];
function Societes({ onOuvrir, onGrille }) {
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState("tous");
  const [type, setType] = useState("tous");
  const types = [...new Set(SOCIETES.map((s) => s.type))];
  const ls = SOCIETES.filter((s) => (statut === "tous" || s.statut === statut) && (type === "tous" || s.type === type) && sansAccents(`${s.nom} ${s.code} ${s.rne}`).includes(sansAccents(q)));
  return (
    <main className="q-page">
      <Coin />
      <header className="u-tete">
        <div>
          <h1>États financiers</h1>
          <p>{SOCIETES.length} sociétés. Choisissez celle dont vous préparez les états.</p>
        </div>
        <span className="u-tete__actions"><button type="button" className="q-b is-petit is-clair" onClick={onGrille}><FileSpreadsheet aria-hidden="true" />Grille AFFECTAT</button></span>
      </header>
      <div className="x5-filtres">
        <label className="x5-cherche-sombre"><Search aria-hidden="true" /><span className="sr-only">Chercher une société</span><input type="search" value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Société, code ou RNE" /></label>
        <div className="x2-choix is-sombre" role="group" aria-label="Statut">
          {[["tous", "Toutes"], ...STATUTS].map(([k, t]) => <button key={k} type="button" aria-pressed={statut === k} onClick={() => setStatut(k)}>{t}</button>)}
        </div>
        <Menu sombre libelle="Type de structure" texte={type === "tous" ? "Toutes les structures" : type} icone={ChevronDown}
          items={[{ lib: "Toutes les structures", icone: Check, onClick: () => setType("tous") }, ...types.map((t) => ({ lib: t, icone: ArrowRight, onClick: () => setType(t) }))]} />
      </div>
      {!ls.length && <div className="x5-rien"><p>Aucune société ne correspond.</p><button type="button" className="q-b is-petit" onClick={() => (setQ(""), setStatut("tous"), setType("tous"))}>Effacer la recherche et les filtres</button></div>}
      {STATUTS.map(([k, t]) => {
        const g = ls.filter((s) => s.statut === k);
        if (!g.length) return null;
        return (
          <section key={k} className="x5-groupe" aria-labelledby={`x5-g-${k}`}>
            <h2 id={`x5-g-${k}`}>{t} <small>{g.length}</small></h2>
            <ul className="x5-chemises">
              {g.map((s) => (
                <li key={s.id}>
                  <button type="button" className={`x5-chemise is-${s.statut}`} onClick={() => onOuvrir(s)}>
                    <span className="x5-chemise__code">{s.code}</span>
                    <b>{s.nom}</b>
                    <small>{s.type} · {s.rne ? `RNE ${s.rne}` : "RNE non renseigné"}</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
const sansAccents = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/* ---- Écran : la grille AFFECTAT (administrateur) ---- */
function Grille({ e, onRetour }) {
  const [codes, setCodes] = useState(() => [...Object.entries(CODES).map(([k, c]) => ({ code: c, libelle: POSTES[k], poste: k })), { code: "AC99", libelle: "Comptes d'attente", poste: "" }, { code: "CH45", libelle: "", poste: "" }]);
  const [q, setQ] = useState("");
  const [fPoste, setFPoste] = useState("tous");
  const [fComptes, setFComptes] = useState("tous");
  const [carte, setCarte] = useState(null);
  const lignes = e.bals[2026] ?? [];
  const nb = (c) => (c.poste ? lignes.filter((l) => l.poste === c.poste).length : c.code === "AC99" ? 1 : 0);
  const ls = codes.filter((c) => (fPoste === "tous" || (fPoste === "oui") === Boolean(c.poste)) && (fComptes === "tous" || (fComptes === "oui") === nb(c) > 0)
    && sansAccents(`${c.code} ${c.libelle} ${POSTES[c.poste] ?? ""}`).includes(sansAccents(q)));
  const maj = (code, champs) => setCodes((cs) => cs.map((c) => (c.code === code ? { ...c, ...champs } : c)));
  const postes = (c) => Object.entries(POSTES).map(([k, v]) => ({ lib: v, icone: c.poste === k ? Check : ArrowRight, onClick: () => (nb(c) ? setCarte({ t: "poste", c, k }) : (maj(c.code, { poste: k }), e.dire(`${c.code} rattaché à ${v}`))) }));
  return (
    <main className="q-page">
      <Coin retour={{ lib: "États financiers", onClick: onRetour }} />
      <header className="u-tete">
        <div>
          <span className="u-code">Administration</span>
          <h1>Grille AFFECTAT</h1>
          <p>Chaque code de balance renvoie à un poste des états financiers, pour toutes les sociétés du cabinet.</p>
        </div>
        <span className="u-tete__actions"><button type="button" className="q-b is-petit is-clair" onClick={() => setCarte({ t: "nouveau" })}><Plus aria-hidden="true" />Nouveau code</button></span>
      </header>
      <div className="x5-grille-page">
        <div>
          <div className="x5-filtres">
            <label className="x5-cherche-sombre"><Search aria-hidden="true" /><span className="sr-only">Chercher un code</span><input type="search" value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Code, libellé ou poste" /></label>
            <div className="x2-choix is-sombre" role="group" aria-label="Poste">
              {[["tous", "Tous"], ["oui", "Poste assigné"], ["non", "Sans poste"]].map(([k, t]) => <button key={k} type="button" aria-pressed={fPoste === k} onClick={() => setFPoste(k)}>{t}</button>)}
            </div>
            <div className="x2-choix is-sombre" role="group" aria-label="Comptes rattachés">
              {[["tous", "Tous"], ["oui", "Avec comptes"], ["non", "Sans compte"]].map(([k, t]) => <button key={k} type="button" aria-pressed={fComptes === k} onClick={() => setFComptes(k)}>{t}</button>)}
            </div>
          </div>
          <ul className="x5-codes">
            {ls.map((c) => (
              <li key={c.code} className={c.poste ? "" : "is-libre"}>
                <b className="x5-codes__code">{c.code}</b>
                <input className="x5-libelle" aria-label={`Libellé du code ${c.code}`} placeholder="Libellé (facultatif)" value={c.libelle} onChange={(ev) => maj(c.code, { libelle: ev.target.value })} onBlur={() => e.dire(`Libellé de ${c.code} enregistré`)} />
                <Menu libelle={`Poste du code ${c.code}`} texte={c.poste ? POSTES[c.poste] : "Choisir un poste"} icone={ChevronDown} items={postes(c)} />
                <small>{nb(c) ? `${nb(c)} compte${nb(c) > 1 ? "s" : ""}` : "Aucun compte"}</small>
                <Menu libelle={`Actions pour le code ${c.code}`} items={[
                  { lib: "Renommer ou fusionner", icone: Pencil, onClick: () => setCarte({ t: "renommer", c }) },
                  { lib: "Retirer du référentiel", icone: Trash2, rouge: true, onClick: () => setCarte({ t: "retirer", c }) },
                ]} />
              </li>
            ))}
            {!ls.length && <li className="x5-rien"><p>Aucun code ne correspond à cette recherche ou à ces filtres.</p><button type="button" className="q-b is-petit" onClick={() => (setQ(""), setFPoste("tous"), setFComptes("tous"))}>Effacer la recherche et les filtres</button></li>}
          </ul>
        </div>
        <aside className="x5-comprendre" aria-labelledby="x5-comp">
          <h2 id="x5-comp">Comprendre la grille</h2>
          <dl>
            <dt>Code brut</dt><dd>Le code conservé sur la ligne de balance importée ou saisie.</dd>
            <dt>Poste global</dt><dd>Le poste utilisé pour présenter les états financiers de toutes les sociétés du cabinet.</dd>
            <dt>Dérogation société</dt><dd>Une association compte → code peut être limitée à un dossier ; elle passe alors avant l'association globale.</dd>
          </dl>
        </aside>
      </div>
      {carte?.t === "poste" && <Confirmer titre={`Modifier le poste global du code ${carte.c.code} ?`} action="Modifier le poste"
        texte={`${nb(carte.c)} compte${nb(carte.c) > 1 ? "s" : ""} de toutes les sociétés passeront de « ${POSTES[carte.c.poste] ?? "sans poste"} » à « ${POSTES[carte.k]} ». Les états déjà imprimés ne changent pas.`}
        onOui={() => (maj(carte.c.code, { poste: carte.k }), e.dire(`${carte.c.code} rattaché à ${POSTES[carte.k]}`))} onFermer={() => setCarte(null)} />}
      {carte?.t === "retirer" && <Confirmer titre={`Retirer le code ${carte.c.code} du référentiel ?`} action="Retirer le code"
        texte={nb(carte.c) ? `${nb(carte.c)} compte${nb(carte.c) > 1 ? "s" : ""} perdront leur poste et attendront une nouvelle affectation.` : "Aucun compte n'utilise ce code."}
        onOui={() => (setCodes((cs) => cs.filter((x) => x.code !== carte.c.code)), e.dire(`Code ${carte.c.code} retiré du référentiel`))} onFermer={() => setCarte(null)} />}
      {carte?.t === "renommer" && <FormCode code={carte.c} codes={codes} onFermer={() => setCarte(null)} onOk={(nouveau) => {
        const cible = codes.find((x) => x.code === nouveau);
        setCodes((cs) => (cible ? cs.filter((x) => x.code !== carte.c.code) : cs.map((x) => (x.code === carte.c.code ? { ...x, code: nouveau } : x))));
        e.dire(cible ? `${carte.c.code} fusionné dans ${nouveau}` : `${carte.c.code} renommé ${nouveau}`);
      }} />}
      {carte?.t === "nouveau" && <FormCode codes={codes} onFermer={() => setCarte(null)} onOk={(nouveau, libelle) => (setCodes((cs) => [...cs, { code: nouveau, libelle, poste: "" }]), e.dire(`Code ${nouveau} ajouté ; choisissez son poste`))} />}
    </main>
  );
}
function FormCode({ code, codes, onOk, onFermer }) {
  const [v, setV] = useState(code?.code ?? "");
  const [libelle, setLibelle] = useState("");
  const [essai, setEssai] = useState(false);
  const n = v.trim().toUpperCase();
  const existe = codes.some((c) => c.code === n && c.code !== code?.code);
  const err = !/^[A-Z0-9]{2,8}$/.test(n) ? "Lettres et chiffres, 2 à 8 caractères." : !code && existe ? "Ce code existe déjà." : "";
  return (
    <Carte titre={code ? `Renommer ${code.code}` : "Nouveau code AFFECTAT"} sous={code ? "Un code qui existe déjà reçoit les comptes de celui-ci : les deux sont fusionnés." : "Le poste se choisit ensuite dans la grille."} onFermer={onFermer}
      pied={<><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => { setEssai(true); if (!err) { onOk(n, libelle); onFermer(); } }}>{code ? (existe ? `Fusionner dans ${n}` : "Renommer") : "Ajouter le code"}</button></>}>
      <div className="x5-grille">
        <Champ lib="Code" erreur={essai && err} aide={code && existe ? `${n} existe : les comptes de ${code.code} y seront rattachés.` : ""}><input value={v} onChange={(ev) => setV(ev.target.value)} autoFocus /></Champ>
        {!code && <Champ lib="Libellé" aide="Facultatif."><input value={libelle} onChange={(ev) => setLibelle(ev.target.value)} /></Champ>}
      </div>
    </Carte>
  );
}

/* ---- Écran : la liasse à imprimer ---- */
const SECTIONS_LIASSE = [["actif", "Bilan actif"], ["passif", "Bilan passif"], ["resultat", "État de résultat"], ["flux", "État de flux de trésorerie"], ["notes", "Notes aux états financiers"],
  ["sig", "Soldes intermédiaires de gestion"], ["tdrf", "Tableau de détermination du résultat fiscal"], ["immo", "Tableau des variations des immobilisations"],
  ["registre", "Registre des immobilisations"], ["synthese", "Synthèse AFFECTAT"], ["controle", "Contrôle des états financiers"]];
function Impression({ e, soc, biens, onRetour }) {
  const [choix, setChoix] = useState(() => SECTIONS_LIASSE.filter(([k]) => k !== "synthese" && k !== "controle").map(([k]) => k));
  const retenues = SECTIONS_LIASSE.filter(([k]) => choix.includes(k));
  return (
    <main className="q-page x5-impression">
      <Coin retour={{ lib: soc.nom, onClick: onRetour }} />
      <header className="u-tete x5-sans-impr">
        <div>
          <span className="u-code">{soc.code} · Liasse {e.annee}</span>
          <h1>La liasse à imprimer</h1>
          <p>Page de garde, sommaire, puis une page par état. Choisissez ce qu'elle contient.</p>
        </div>
        <span className="u-tete__actions"><button type="button" className="q-b is-clair" onClick={() => window.print()}><Printer aria-hidden="true" />Imprimer</button></span>
      </header>
      <div className="x5-choix-liasse x5-sans-impr" role="group" aria-label="Contenu de la liasse">
        {SECTIONS_LIASSE.map(([k, t]) => <button key={k} type="button" aria-pressed={choix.includes(k)} onClick={() => setChoix((c) => (c.includes(k) ? c.filter((x) => x !== k) : [...c, k]))}>{choix.includes(k) && <Check aria-hidden="true" />}{t}</button>)}
      </div>
      <div className="x5-pages">
        <article className="x5-page x5-garde">
          <span>{soc.code}</span>
          <h2>{soc.nom}</h2>
          <p>États financiers de l'exercice clos le 31 décembre {e.annee}</p>
          <small>{soc.type} · {soc.rne ? `RNE ${soc.rne}` : "RNE non renseigné"} · montants en dinars tunisiens</small>
        </article>
        <article className="x5-page">
          <h2>Sommaire</h2>
          <ol className="x5-sommaire">{retenues.map(([k, t], i) => <li key={k}><span>{t}</span><b>{i + 3}</b></li>)}</ol>
        </article>
        {retenues.map(([k, t]) => (
          <article key={k} className="x5-page">
            <header><h2>{t}</h2><p>{soc.nom} · exercice {e.annee}</p></header>
            <div className="x-defile"><Feuille f={k} e={e} lecture soc={soc} biens={biens} /></div>
          </article>
        ))}
      </div>
    </main>
  );
}

/* ---- Écran : une société, son exercice (direction 4) ---- */
function LesEtats({ e, avant, f, setF, soc, biens, onBien }) {
  const lib = f && LES_ETATS.flatMap(([, l]) => l).find(([k]) => k === f)[1];
  return (
    <section id="x4-etats" className={`x4-etats ${avant ? "is-avant" : ""}`} aria-labelledby="x4-etats-t">
      <h2 id="x4-etats-t">Les états de {e.annee}</h2>
      <div className="x4-etats__liste">
        {LES_ETATS.map(([g, l]) => (
          <div key={g} role="group" aria-label={g}>
            <span aria-hidden="true">{g}</span>
            {l.map(([k, t]) => <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(f === k ? null : k)}>{t}</button>)}
          </div>
        ))}
      </div>
      {f && (
        <article className="x4-feuille" aria-label={lib}>
          <header>
            <div><h3>{lib}</h3><p>{soc.nom} · exercice clos le 31 décembre {e.annee}{e.pp && !["tdrf", "synthese", "registre", "immo"].includes(f) ? ` · comparé à ${e.annee - 1}` : ""}</p></div>
            <span className="x4-feuille__outils">
              <Exporter e={e} section={lib} />
              <button type="button" className="q-menu__bouton" aria-label={`Fermer ${lib}`} onClick={() => setF(null)}><X aria-hidden="true" /></button>
            </span>
          </header>
          <div className="x-defile"><Feuille f={f} e={e} soc={soc} biens={biens} onBien={onBien} /></div>
        </article>
      )}
    </section>
  );
}
/** Les annexes, travaillées sur place : des intercalaires taillés dans le haut de la feuille. */
function Annexes({ e, soc, biens, onBien, clos }) {
  const presents = biens.filter((b) => ligneBien(b, e.annee));
  const cessions = presents.filter((b) => ligneBien(b, e.annee).cede).length;
  const liste = [
    { k: "registre", t: "Registre", nom: "Registre des immobilisations", dit: `${presents.length} biens${cessions ? `, ${cessions} cédé${cessions > 1 ? "s" : ""} en ${e.annee}` : ""}` },
    { k: "immo", t: "Variation", nom: "Variation des immobilisations", dit: "Calculée depuis le registre" },
    { k: "notes", t: "Notes", nom: "Notes aux états financiers", dit: "Principes et notes libres" },
    { k: "tdrf", t: "TDRF", nom: "Tableau de détermination du résultat fiscal", dit: clos ? "Saisi" : "2 réintégrations à saisir", afaire: !clos },
    { k: "flux", t: "Flux", nom: "Flux de trésorerie", dit: "Montants de financement" },
  ];
  const [a, setA] = useState(() => liste.find((x) => x.afaire)?.k ?? "registre");
  const ref = useRef(null);
  const cur = liste.find((x) => x.k === a);
  useEffect(() => {
    const c = ref.current, t = c?.querySelector(`#x6-tab-${a}`);
    if (!c || !t) return;
    const bc = c.getBoundingClientRect(), bt = t.getBoundingClientRect();
    if (c.scrollWidth > c.clientWidth && (bt.left < bc.left || bt.right > bc.right)) c.scrollLeft += bt.left - bc.left - 8;
    if (bc.top < 0) c.parentElement.scrollIntoView({ block: "start" });
  }, [a]);
  const clavier = (ev) => {
    const i = liste.findIndex((x) => x.k === a);
    const n = ev.key === "ArrowRight" ? i + 1 : ev.key === "ArrowLeft" ? i - 1 : ev.key === "Home" ? 0 : ev.key === "End" ? liste.length - 1 : null;
    if (n === null) return;
    ev.preventDefault();
    const k = liste[(n + liste.length) % liste.length].k;
    setA(k);
    requestAnimationFrame(() => ref.current?.querySelector(`#x6-tab-${k}`)?.focus());
  };
  return (
    <div className="x6-classeur">
      <div className="x6-intercalaires" role="tablist" aria-label="Annexes" ref={ref} onKeyDown={clavier}>
        {liste.map((x) => (
          <button key={x.k} id={`x6-tab-${x.k}`} type="button" role="tab" aria-selected={a === x.k} aria-controls="x6-feuille" tabIndex={a === x.k ? 0 : -1}
            className={x.afaire ? "is-afaire" : ""} onClick={() => setA(x.k)}>
            <b>{x.t}</b>
            <small>{x.afaire && <span className="x6-point" aria-hidden="true" />}{x.dit}</small>
          </button>
        ))}
      </div>
      <section id="x6-feuille" className="x6-feuille" role="tabpanel" aria-labelledby={`x6-tab-${a}`}>
        <header>
          <h3>{cur.nom}</h3>
          <Exporter e={e} section={cur.nom} />
        </header>
        <div className="x-defile"><Feuille f={a} e={e} soc={soc} biens={biens} onBien={onBien} /></div>
      </section>
    </div>
  );
}
function ClotureCompte({ e, soc, biens, onBien, ouvrir, aller }) {
  const [ouverte, setOuverte] = useState(null);
  const [revoir, setRevoir] = useState(false);
  const [f, setF] = useState(null);
  const clos = e.annee < 2026;
  useEffect(() => { setOuverte(null); setRevoir(false); setF(clos ? "actif" : null); }, [e.annee]); // eslint-disable-line
  const libres = e.lignes.filter((l) => !l.poste).length;
  const ko = e.ctrl.filter((c) => !c.ok);
  const vide = !e.lignes.length;
  const etapes = [
    { k: "balance", t: "Importer la balance", fait: !vide, dit: vide ? "Aucune balance pour cet exercice" : `${e.lignes.length} comptes, débit = crédit, mise à jour le ${MAJ[e.annee] ?? "10 déc. 2026"}` },
    { k: "affect", t: "Affecter les comptes", fait: !vide && !libres, dit: vide ? "Après l'import" : libres ? `${libres} compte${libres > 1 ? "s" : ""} sans poste` : "Chaque compte a son code AFFECTAT" },
    { k: "annexes", t: "Compléter les annexes", fait: clos, dit: clos ? "Immobilisations, financement et TDRF saisis" : "TDRF : 2 réintégrations à saisir" },
    { k: "controle", t: "Contrôler", fait: !vide && !ko.length, dit: vide ? "Après l'import" : ko.length ? `${ko.length} contrôle${ko.length > 1 ? "s" : ""} en écart sur ${e.ctrl.length}` : `${e.ctrl.length} contrôles justes` },
    { k: "liasse", t: "Imprimer la liasse", fait: clos, dit: clos ? `Imprimée le 20 mars ${e.annee + 1}` : "Après les contrôles" },
  ];
  const suivante = etapes.find((x) => !x.fait);
  const cle = ouverte ?? suivante?.k ?? null;
  const allerA = (id) => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  const allerEtape = (k) => { setOuverte(k); allerA(`x4-${k}`); };
  const tb = (p) => ["A1", "A2", "A3", "A4", "A5", "A6", "A7"].reduce((t, k) => t + p[k], 0);
  const chiffre = (lib, n, m) => (
    <div className="x3-chiffre"><span>{lib}</span><b>{vide ? "–" : montant(n)}</b><small>{vide ? "Balance à importer" : e.pp ? `${pct(n, m)} sur ${e.annee - 1}` : "Premier exercice"}</small></div>
  );
  return (
    <main className="q-page">
      <Coin retour={{ lib: "États financiers", onClick: () => aller("societes") }} />
      <header className="u-tete">
        <div>
          <span className="u-code">{soc.code} · États financiers</span>
          <h1>{soc.nom}</h1>
          <p>{clos ? `Exercice ${e.annee} clos : liasse imprimée le 20 mars ${e.annee + 1}.` : `Exercice ${e.annee} : prochaine étape, ${suivante.t.toLowerCase()}.`}</p>
        </div>
        <span className="u-tete__actions">
          <Exercices e={e} sombre onNouveau={() => ouvrir({ t: "exercice" })} />
          <Exporter e={e} section="Classeur" sombre onImprimer={() => aller("imprimer")} />
          <Menu sombre libelle={`Plus d'actions sur l'exercice ${e.annee}`} items={[{ lib: `Supprimer l'exercice ${e.annee}`, icone: Trash2, rouge: true, onClick: () => ouvrir({ t: "suppr-exercice" }) }]} />
        </span>
      </header>
      <div className="x3-chiffres">
        {chiffre("Chiffre d'affaires", -e.p.R1, e.pp ? -e.pp.R1 : 0)}
        {chiffre("Résultat net", resultatNet(e.p), e.pp ? resultatNet(e.pp) : 0)}
        {chiffre("Total du bilan", tb(e.p), e.pp ? tb(e.pp) : 0)}
      </div>
      {clos && (
        <div className="x4-clos">
          <span className="x3-num" aria-hidden="true"><Check /></span>
          <p><b>Exercice clos.</b> Les cinq étapes sont faites ; {e.ctrl.length} contrôles justes.</p>
          <button type="button" className="q-b is-petit" aria-expanded={revoir} onClick={() => setRevoir((v) => !v)}>{revoir ? "Replier les étapes" : "Revoir les étapes"}</button>
        </div>
      )}
      {clos && <LesEtats e={e} avant f={f} setF={setF} soc={soc} biens={biens} onBien={onBien} />}
      {(!clos || revoir) && (
        <ol className="x3-etapes" aria-label={`Clôture de l'exercice ${e.annee}`}>
          {etapes.map((x, i) => (
            <li key={x.k} id={`x4-${x.k}`} className={`${x.fait ? "is-fait" : ""} ${cle === x.k ? "is-ouverte" : ""}`}>
              <button type="button" aria-expanded={cle === x.k} onClick={(ev) => {
                const el = ev.currentTarget, avant = el.getBoundingClientRect().top;
                setOuverte(cle === x.k ? "" : x.k);
                requestAnimationFrame(() => { const d = el.getBoundingClientRect().top - avant; if (Math.abs(d) > 1) scrollBy(0, d); });
              }}>
                <span className="x3-num" aria-hidden="true">{x.fait ? <Check /> : i + 1}</span>
                <span><b>{x.t}</b><small>{x.dit}</small></span>
                <span className="sr-only">{x.fait ? "fait" : "à faire"}</span>
                <ChevronDown aria-hidden="true" className="x3-fleche" />
              </button>
              {cle === x.k && (
                <div className="x3-travail x4-travail">
                  {x.k === "balance" && (
                    <>
                      <div className="x3-outils">
                        <button type="button" className={`q-b is-petit ${vide ? "is-plein" : ""}`} onClick={() => ouvrir({ t: "import" })}><Upload aria-hidden="true" />{vide ? "Importer la balance" : "Réimporter"}</button>
                        <button type="button" className="q-b is-petit" onClick={() => ouvrir({ t: "ligne" })}><Plus aria-hidden="true" />Ajouter une ligne</button>
                      </div>
                      {vide ? <Vide>L'exercice {e.annee} n'a pas encore de balance. Importez l'export Excel du logiciel comptable, ou saisissez les lignes une à une.</Vide>
                        : <div className="x-defile x4-haut"><Balance e={e} onLigne={(a, l) => (a === "modifier" ? ouvrir({ t: "ligne", l }) : e.retirer(l))} /></div>}
                    </>
                  )}
                  {x.k === "affect" && (vide ? <Vide>Importez d'abord la balance.</Vide> : (
                    <>
                      <Affecter e={e} />
                      <button type="button" className="q-lien x5-vers-grille" onClick={() => aller("grille")}>Un code manque ou renvoie au mauvais poste ? Ouvrir la grille AFFECTAT</button>
                    </>
                  ))}
                  {x.k === "annexes" && <Annexes e={e} soc={soc} biens={biens} onBien={onBien} clos={clos} />}
                  {x.k === "controle" && (vide ? <Vide>Importez d'abord la balance.</Vide> : <Controler e={e} onAller={allerEtape} />)}
                  {x.k === "liasse" && (
                    <div className="x3-liasse">
                      <p>La liasse réunit la page de garde, le sommaire, le bilan, l'état de résultat, les flux, les notes et les annexes{e.pp ? `, comparés à ${e.annee - 1}` : ""}.</p>
                      <div className="x3-outils">
                        <button type="button" className="q-b is-petit is-plein" disabled={vide || ko.length > 0} onClick={() => aller("imprimer")}><Printer aria-hidden="true" />Préparer la liasse</button>
                        {ko.length > 0 && <small className="q-doux">D'abord corriger {ko.length > 1 ? `les ${ko.length} contrôles` : "le contrôle"} en écart.</small>}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
      {!clos && <LesEtats e={e} f={f} setF={setF} soc={soc} biens={biens} onBien={onBien} />}
    </main>
  );
}
function EtatsFinanciers() {
  const e = useEtats();
  const [ecran, setEcran] = useState("societe");
  const [soc, setSoc] = useState(SOCIETES[0]);
  const [biens, setBiens] = useState(BIENS);
  const [carte, setCarte] = useState(null);
  const fermer = () => setCarte(null);
  useEffect(() => { scrollTo(0, 0); }, [ecran]);
  const poser = (b) => setBiens((bs) => (bs.some((x) => x.id === b.id) ? bs.map((x) => (x.id === b.id ? b : x)) : [...bs, b]));
  const onBien = (a, b) => {
    if (a === "reactiver") { poser({ ...b, cession: null, valeur: 0 }); e.dire(`Cession de ${b.libelle} annulée`); } else setCarte({ t: `bien-${a}`, b });
  };
  return (
    <>
      {ecran === "societes" && <Societes onOuvrir={(s) => (setSoc(s), setEcran("societe"))} onGrille={() => setEcran("grille")} />}
      {ecran === "societe" && <ClotureCompte e={e} soc={soc} biens={biens} onBien={onBien} ouvrir={setCarte} aller={setEcran} />}
      {ecran === "imprimer" && <Impression e={e} soc={soc} biens={biens} onRetour={() => setEcran("societe")} />}
      {ecran === "grille" && <Grille e={e} onRetour={() => setEcran("societes")} />}
      {carte?.t === "ligne" && <FormLigne e={e} ligne={carte.l} onFermer={fermer} onGrille={() => (fermer(), setEcran("grille"))} />}
      {carte?.t === "import" && <FormImport e={e} onFermer={fermer} />}
      {carte?.t === "exercice" && <FormExercice e={e} onFermer={fermer} />}
      {carte?.t === "suppr-exercice" && <Confirmer titre={`Supprimer l'exercice ${e.annee} ?`} action="Supprimer l'exercice"
        texte={`Sa balance (${e.lignes.length} lignes) et ses saisies (flux, TDRF, notes) seront supprimées. Cette suppression ne peut pas être annulée.`}
        onOui={() => { const a = e.annee; e.supprimer(a); e.dire(`Exercice ${a} supprimé`); }} onFermer={fermer} />}
      {(carte?.t === "bien-ajouter" || carte?.t === "bien-modifier") && <FormBien bien={carte.b} onFermer={fermer} onEnregistrer={(b) => (poser(b), e.dire(carte.b ? `${b.libelle} modifié` : `${b.libelle} ajouté au registre`))} />}
      {carte?.t === "bien-ceder" && <FormCession bien={carte.b} onFermer={fermer} onEnregistrer={(b) => (poser(b), e.dire(`Cession de ${b.libelle} enregistrée`))} />}
      {carte?.t === "bien-importer" && <FormImportBiens onFermer={fermer} onImporter={(ls) => (setBiens((bs) => [...bs, ...ls]), e.dire(`${ls.length} biens importés`))} />}
      {carte?.t === "bien-supprimer" && <Confirmer titre={`Supprimer ${carte.b.libelle} ?`} action="Supprimer le bien"
        texte="Le bien disparaît du registre et du tableau de variation, pour tous les exercices. Cette suppression ne peut pas être annulée."
        onOui={() => (setBiens((bs) => bs.filter((x) => x.id !== carte.b.id)), e.dire(`${carte.b.libelle} supprimé`))} onFermer={fermer} />}
      <Annonce a={e.annonce} onFin={() => e.setAnnonce(null)} />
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
.q-ton.is-vert { background:var(--vert-pale); color:var(--vert); }
.u-tete { display:flex; flex-wrap:wrap; align-items:flex-end; gap:14px 28px; margin-top:22px; }
.u-tete > div { min-width:0; flex:1 1 480px; }
.u-code { color:var(--doux); font:800 20px var(--titre); letter-spacing:.08em; }
.u-tete h1 { margin:0; color:var(--clair); font:800 clamp(36px, 4.4vw, 58px)/.95 var(--titre); }
.u-tete p { margin:8px 0 0; max-width:80ch; color:var(--doux); }
.u-tete__actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.q-b:disabled { cursor:default; opacity:.45; }

/* communs */
.x-exercices { display:flex; gap:4px; padding:4px; border-radius:12px; background:var(--profond); }
.x-exercices button { height:34px; padding:0 14px; border:0; border-radius:9px; background:none; color:var(--doux); font:800 20px var(--titre); }
.x-exercices button[aria-pressed="true"] { background:var(--clair); color:var(--encre); }
.x-exercices__plus { display:grid; place-items:center; padding:0 10px !important; }
.x-defile { min-width:0; overflow-x:auto; }
.x-etat, .x-balance { width:100%; border-collapse:collapse; font-size:14px; font-variant-numeric:tabular-nums; }
.x-etat th, .x-etat td, .x-balance th, .x-balance td { padding:7px 10px; border-bottom:1px solid var(--filet); text-align:right; white-space:nowrap; }
.x-etat th:first-child, .x-balance th:nth-child(-n+2), .x-balance td:nth-child(-n+2) { text-align:left; }
.x-etat th[scope="row"] { font-weight:500; white-space:normal; }
.x-etat thead th, .x-balance thead th { position:sticky; top:0; background:var(--carte); color:var(--gris); font-size:12.5px; font-weight:700; }
.x-etat__masse th { padding-top:16px; color:var(--encre); font:800 18px var(--titre); text-align:left !important; }
.x-etat tfoot th, .x-etat tfoot td, .x-balance tfoot th, .x-balance tfoot td { border-top:2px solid var(--encre); border-bottom:0; font-weight:700; }
.x-etat tfoot th { font:800 19px var(--titre); }
.x-var { color:var(--gris); font-size:13px; }
.x-etat tr.is-choisi th, .x-etat tr.is-choisi td { background:var(--bleu-pale); }
.x-lien-ligne { padding:0; border:0; background:none; color:inherit; font:inherit; text-align:left; text-decoration:underline; text-decoration-color:var(--ligne); text-underline-offset:3px; }
.x-lien-ligne:hover, .x-lien-ligne[aria-pressed="true"] { text-decoration-color:var(--bleu); color:var(--bleu); }
.x-compte { font-weight:700; }
.x-poste span:not(.q-ton) { display:inline-block; min-width:34px; padding:1px 6px; border-radius:6px; background:var(--pale); font-weight:700; text-align:center; }
.x-balance tr.is-libre td { background:var(--rouge-pale); }
.x-balance tr.is-surligne td { background:var(--bleu-pale); }
.x-balance.is-dense th, .x-balance.is-dense td { padding:6px 8px; font-size:13.5px; }
.x-balance td:nth-child(2) { max-width:260px; overflow:hidden; text-overflow:ellipsis; }
.x-voyants { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.x-voyants li { display:flex; align-items:center; gap:10px; padding:10px 14px; border:1px solid var(--filet); border-radius:10px; }
.x-voyants li > svg { width:20px; height:20px; flex:none; }
.x-voyants li.is-ok > svg { color:var(--vert); }
.x-voyants li.is-ko { border-color:var(--rouge); background:var(--rouge-pale); }
.x-voyants li.is-ko > svg { color:var(--rouge); }
.x-voyants span { display:grid; min-width:0; }
.x-voyants small { color:var(--gris); font-size:13px; font-variant-numeric:tabular-nums; }
.x-voyants.is-compact { display:flex; flex-wrap:wrap; gap:6px; }
.x-voyants.is-compact li { padding:5px 10px; font-size:13px; }
.x-voyants.is-compact li > svg { width:16px; height:16px; }
.x-ailleurs { padding:30px 24px; border:2px dashed var(--ligne); border-radius:14px; color:var(--gris); }
.x-ailleurs p { margin:0; max-width:64ch; } .x-ailleurs b { color:var(--encre); }
.x-cherche { display:flex; align-items:center; gap:8px; height:32px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; color:var(--gris); }
.x-cherche input { width:170px; min-width:0; border:0; background:none; color:var(--encre); font-size:13.5px; outline:none; }

/* 1. La liasse */
.x1-bandeau { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; width:100%; margin-top:20px; padding:10px 12px; border:0; border-radius:14px; background:var(--carte); color:var(--encre); text-align:left; box-shadow:var(--ombre); }
.x1-bandeau.is-ko { box-shadow:inset 6px 0 0 var(--rouge), var(--ombre); }
.x1-bandeau.is-ok { box-shadow:inset 6px 0 0 var(--vert), var(--ombre); }
.x1-bandeau__voir { display:inline-flex; padding:0; border:0; background:none; align-items:center; gap:4px; color:var(--bleu); font-weight:600; font-size:14px; }
.x1-liasse { display:grid; grid-template-columns:230px minmax(0, 1fr); gap:0; margin-top:18px; }
.x1-onglets { display:grid; align-content:start; gap:14px; padding-top:18px; }
.x1-onglets__groupe { display:grid; gap:3px; }
.x1-onglets__groupe > span { padding:0 12px 2px; color:var(--doux); font:800 16px var(--titre); letter-spacing:.06em; }
.x1-onglets button { display:flex; align-items:center; justify-content:space-between; gap:8px; min-height:36px; padding:0 12px; border:0; border-radius:10px 0 0 10px; background:none; color:var(--texte); font-size:14px; font-weight:600; text-align:left; }
.x1-onglets button:hover { background:var(--tapis-2); }
.x1-onglets button[aria-current="page"] { background:var(--carte); color:var(--encre); }
.x1-onglets b { min-width:22px; padding:0 6px; border-radius:99px; background:var(--rouge); color:#fff; font-size:12px; text-align:center; }
.x1-feuille { min-width:0; padding:24px 26px 28px; border-radius:0 18px 18px 18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.x1-feuille__tete { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:12px; margin-bottom:14px; }
.x1-feuille__tete h2 { margin:0; font:800 34px/1 var(--titre); }
.x1-feuille__tete p { margin:6px 0 0; color:var(--gris); font-size:14px; }
.x1-feuille__outils { display:flex; flex-wrap:wrap; gap:8px; }

/* 2. Du compte au poste */
.x2 { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); gap:16px; margin-top:24px; align-items:start; }
.x2-col { display:grid; gap:12px; min-width:0; padding:20px 20px 22px; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.x2-col > header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; }
.x2-col h2 { margin:0; font:800 28px var(--titre); }
.x2-balance .x-defile { max-height:62vh; overflow:auto; }
.x2-libres { display:flex; align-items:flex-start; gap:10px; padding:10px 12px; border-radius:10px; background:var(--rouge-pale); color:var(--encre); font-size:14px; }
.x2-libres svg { color:var(--rouge); }
.x2-libres p { margin:0; }
.x2-choix { display:flex; flex-wrap:wrap; gap:4px; padding:4px; border-radius:10px; background:var(--pale); }
.x2-choix > button { height:32px; padding:0 14px; border:0; border-radius:7px; background:none; color:var(--gris); font:800 18px var(--titre); }
.x2-choix > button[aria-pressed="true"] { background:var(--encre); color:#fff; }
.x2-choix .q-b { height:32px; border:0; background:none; color:var(--gris); }
.x2-trace { padding:12px 14px; border-radius:12px; background:var(--pale); font-size:14px; }
.x2-trace p { margin:0; color:var(--gris); }
.x2-trace h3 { margin:0 0 8px; font:800 20px var(--titre); }
.x2-trace h3 small { color:var(--gris); font:500 13px var(--corps); }
.x2-trace ul { display:grid; gap:4px; margin:0; padding:0; list-style:none; font-variant-numeric:tabular-nums; }
.x2-trace li { display:flex; justify-content:space-between; gap:10px; }
.x2-trace li b, .x4-ctrl__cause li b { font:700 14px var(--corps); font-variant-numeric:tabular-nums; }

/* 3. La clôture */
.x3-chiffres { display:grid; grid-template-columns:1.4fr 1fr 1fr; gap:14px; margin-top:24px; }
.x3-chiffre { display:grid; gap:2px; padding:16px 20px; border-radius:16px; background:var(--tapis-2); color:var(--texte); }
.x3-chiffre:first-child { background:var(--carte); color:var(--encre); }
.x3-chiffre span { color:var(--doux); font-size:14px; font-weight:600; }
.x3-chiffre:first-child span, .x3-chiffre:first-child small { color:var(--gris); }
.x3-chiffre b { font:800 clamp(28px, 3vw, 40px) var(--titre); font-variant-numeric:tabular-nums; }
.x3-chiffre small { color:var(--doux); font-size:13px; }
.x3-etapes { display:grid; gap:10px; margin:22px 0 0; padding:0; list-style:none; }
.x3-etapes > li { border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.x3-etapes > li > button { display:flex; width:100%; align-items:center; gap:14px; padding:14px 18px; border:0; border-radius:16px; background:none; text-align:left; }
.x3-etapes > li > button > span:nth-child(2) { display:grid; flex:1; min-width:0; }
.x3-etapes > li > button b { font:800 22px var(--titre); }
.x4-ctrl__ligne b { font-size:15px; }
.x3-etapes > li > button small { color:var(--gris); font-size:14px; }
.x3-num { display:grid; width:36px; height:36px; flex:none; place-items:center; border:2px solid var(--ligne); border-radius:50%; font:800 18px var(--titre); }
.x3-etapes > li.is-fait .x3-num { border-color:var(--vert); background:var(--vert); color:#fff; }
.x3-etapes > li.is-fait > button b { color:var(--gris); }
.x3-etapes > li.is-ouverte .x3-num:not(:has(svg)) { border-color:var(--encre); background:var(--encre); color:#fff; }
.x3-fleche { color:var(--gris); transition:transform .15s; }
.x3-etapes > li.is-ouverte .x3-fleche { transform:rotate(180deg); }
.x3-travail { display:grid; gap:12px; padding:0 18px 20px 68px; }
.x3-outils { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.x3-annexes { display:grid; grid-template-columns:repeat(auto-fill, minmax(240px, 1fr)); gap:8px; margin:0; padding:0; list-style:none; }
.x3-annexes button, .x3-etats button { display:flex; width:100%; align-items:center; gap:10px; padding:12px 14px; border:1px solid var(--filet); border-radius:12px; background:#fff; color:var(--encre); font-weight:600; text-align:left; }
.x3-annexes button > svg:last-child { margin-left:auto; color:var(--gris); }
.x3-liasse p { margin:0 0 10px; max-width:70ch; color:var(--gris); }
.x3-titre { margin:30px 0 10px; color:var(--doux); font:800 22px var(--titre); }
.x3-etats { display:flex; flex-wrap:wrap; gap:8px; margin:0; padding:0; list-style:none; }
.x3-etats button { width:auto; border-color:var(--trait); background:var(--tapis-2); color:var(--texte); }

/* 4. La clôture, avec le compte au poste */
.x4-travail { padding-left:18px; }
.x4-haut { max-height:60vh; overflow:auto; }
.x4-cote { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1.15fr); gap:18px; align-items:start; }
.x4-cote__g, .x4-cote__d { display:grid; gap:12px; min-width:0; }
.x4-cote h3 { margin:0; font:800 20px var(--titre); }
.x4-cote__g .x-balance tr td { background:var(--rouge-pale); }
.x2-trace h4 { margin:0 0 8px; font:800 18px var(--titre); }
.x2-trace h4 small { color:var(--gris); font:500 13px var(--corps); }
.x4-ctrl { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.x4-ctrl > li { border:1px solid var(--filet); border-radius:12px; }
.x4-ctrl > li.is-ko { border-color:var(--rouge); }
.x4-ctrl__ligne { display:flex; width:100%; align-items:center; gap:10px; padding:10px 14px; border:0; border-radius:12px; background:none; color:var(--encre); text-align:left; }
.x4-ctrl__ligne > svg:first-child { width:20px; height:20px; flex:none; }
.x4-ctrl li.is-ok .x4-ctrl__ligne > svg { color:var(--vert); }
.x4-ctrl li.is-ko .x4-ctrl__ligne { background:var(--rouge-pale); }
.x4-ctrl li.is-ko .x4-ctrl__ligne > svg:first-child { color:var(--rouge); }
.x4-ctrl__ligne > span:nth-of-type(1) { display:grid; flex:1; min-width:0; }
.x4-ctrl__ligne small { color:var(--gris); font-size:13px; font-variant-numeric:tabular-nums; }
.x4-ctrl li.is-ko .x4-ctrl__ligne[aria-expanded="true"] { border-radius:12px 12px 0 0; }
.x4-ctrl li.is-ko .x4-ctrl__ligne[aria-expanded="true"] .x3-fleche { transform:rotate(180deg); }
.x4-ctrl__cause { display:grid; gap:10px; justify-items:start; padding:12px 14px 14px 44px; font-size:14px; }
.x4-ctrl__cause p { margin:0; max-width:70ch; color:var(--gris); }
.x4-ctrl__cause ul { display:grid; gap:4px; width:min(100%, 520px); margin:0; padding:0; list-style:none; font-variant-numeric:tabular-nums; }
.x4-ctrl__cause li { display:flex; justify-content:space-between; gap:10px; }
.x4-clos { display:flex; flex-wrap:wrap; align-items:center; gap:12px 14px; margin-top:22px; padding:12px 18px; border-radius:16px; background:var(--tapis-2); color:var(--texte); }
.x4-clos .x3-num { border-color:var(--vert); background:var(--vert); color:#fff; }
.x4-clos p { flex:1 1 260px; margin:0; }
.x4-clos .q-b { border-color:var(--trait); background:none; color:var(--texte); }
.x4-etats { margin-top:30px; }
.x4-etats > h2 { margin:0 0 10px; color:var(--doux); font:800 22px var(--titre); }
.x4-etats.is-avant > h2 { color:var(--clair); font-size:30px; }
.x4-etats__liste { display:flex; flex-wrap:wrap; gap:10px 22px; }
.x4-etats__liste > div { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
.x4-etats__liste > div > span { margin-right:2px; color:var(--doux); font:800 15px var(--titre); letter-spacing:.06em; }
.x4-etats__liste button { height:36px; padding:0 14px; border:1px solid var(--trait); border-radius:10px; background:var(--tapis-2); color:var(--texte); font-size:14px; font-weight:600; }
.x4-etats__liste button:hover { border-color:var(--doux); }
.x4-etats__liste button[aria-pressed="true"] { border-color:var(--carte); background:var(--carte); color:var(--encre); }
.x4-feuille { margin-top:14px; padding:22px 24px 26px; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.x4-feuille > header { display:flex; flex-wrap:wrap; align-items:flex-start; justify-content:space-between; gap:10px; margin-bottom:12px; }
.x4-feuille h3 { margin:0; font:800 32px/1 var(--titre); }
.x4-feuille header p { margin:6px 0 0; color:var(--gris); font-size:14px; }
.x4-feuille__outils { display:flex; align-items:center; gap:6px; }
/* 4 complété : feuilles, cartes, sociétés, grille, liasse */
.x5-montant { width:130px; height:30px; padding:0 8px; border:1px solid var(--ligne); border-radius:7px; background:#fff; color:var(--encre); font:inherit; text-align:right; font-variant-numeric:tabular-nums; }
.x5-montant:focus, .x5-libelle:focus, .x5-texte:focus, .x5-code:focus { border-color:var(--encre); outline:2px solid var(--bleu-pale); }
.x5-compare th[scope="row"], .x5-sig th[scope="row"] { min-width:280px; }
.x5-sous th { padding-top:10px; color:var(--gris); font-style:italic; font-weight:500; text-align:left !important; }
.x5-retrait th { padding-left:28px !important; }
.x5-total th, .x5-total td { border-top:1px solid var(--encre); font-weight:700; }
.x5-grand th, .x5-grand td { border-top:2px solid var(--encre); background:var(--pale); font-weight:800; }
.x5-grand th { font:800 17px var(--titre); }
.x5-report th, .x5-report td { color:var(--gris); font-style:italic; }
.x5-solde th, .x5-solde td { border-top:1px solid var(--encre); background:var(--pale); font-weight:800; }
.x5-solde th { font:800 17px var(--titre); }
.x5-verif { display:flex; align-items:flex-start; gap:8px; margin:12px 0 0; padding:10px 12px; border-radius:10px; font-size:14px; }
.x5-verif svg { width:18px; height:18px; flex:none; margin-top:1px; }
.x5-verif.is-ok { background:var(--vert-pale); } .x5-verif.is-ok svg { color:var(--vert); }
.x5-verif.is-ko { background:var(--rouge-pale); } .x5-verif.is-ko svg { color:var(--rouge); }
.x5-aide { margin:0 0 10px; color:var(--gris); font-size:14px; }
.x5-vide { margin:0; padding:22px; border:2px dashed var(--ligne); border-radius:12px; color:var(--gris); }
.x5-large { min-width:1100px; }
.x5-actions { width:44px; text-align:right; }
.x5-ajout td { text-align:left !important; }
.x5-libelle { width:100%; min-width:180px; height:30px; padding:0 8px; border:1px solid var(--ligne); border-radius:7px; background:#fff; color:var(--encre); font:inherit; }
.x5-libelle.is-titre { font:800 18px var(--titre); }
.x5-registre { display:grid; gap:18px; }
.x5-tdrf, .x5-compare, .x5-synthese { max-width:980px; }
.x5-cat h4, .x5-notes h4 { margin:0 0 6px; font:800 20px var(--titre); }
.x5-cat h4 small { color:var(--gris); font:500 13px var(--corps); }
.x5-cede { display:block; color:var(--gris); font-size:12.5px; font-weight:500; }
.x5-notes { display:grid; gap:22px; max-width:900px; }
.x5-notes p { margin:0; max-width:75ch; }
.x5-note th[scope="row"] { min-width:260px; }
.x5-fiche { display:grid; grid-template-columns:repeat(auto-fill, minmax(190px, 1fr)); gap:10px 18px; margin:0; }
.x5-fiche dt { color:var(--gris); font-size:12.5px; font-weight:600; } .x5-fiche dd { margin:0; font-weight:600; }
.x5-texte { width:100%; padding:8px 10px; border:1px solid var(--ligne); border-radius:8px; color:var(--encre); font:inherit; resize:vertical; }
.x5-note-libre { display:flex; align-items:center; gap:8px; margin-bottom:6px; } .x5-note-libre > span { font:800 18px var(--titre); }
/* cartes */
.x5-carte { display:flex; min-height:0; flex-direction:column; }
.x5-carte > header { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; padding:22px 24px 6px 34px; }
.x5-carte h2 { margin:0; font:800 30px/1.05 var(--titre); }
.x5-carte > header p { margin:6px 0 0; max-width:62ch; color:var(--gris); font-size:14px; }
.x5-carte__corps { display:grid; gap:14px; padding:14px 24px 18px 34px; }
.x5-carte > footer { position:sticky; bottom:0; display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px; padding:14px 24px 18px 34px; border-top:1px solid var(--filet); background:var(--carte); }
.x5-solde-calc { margin-right:auto; color:var(--gris); font-size:14px; font-variant-numeric:tabular-nums; } .x5-solde-calc b { color:var(--encre); }
.x5-grille { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:14px 16px; }
.x5-champ { display:grid; gap:5px; min-width:0; }
.x5-champ.is-large, .x5-grille .is-large { grid-column:1 / -1; }
.x5-champ > span { font-size:13.5px; font-weight:700; }
.x5-champ input { height:40px; padding:0 12px; border:1px solid var(--ligne); border-radius:9px; background:#fff; color:var(--encre); font:inherit; }
.x5-champ input:focus { border-color:var(--encre); outline:2px solid var(--bleu-pale); }
.x5-champ small { color:var(--gris); font-size:12.5px; } .x5-champ small.is-erreur { color:var(--rouge); font-weight:600; }
.x5-proposes { display:flex; flex-wrap:wrap; gap:6px; }
.x5-proposes button { display:grid; gap:1px; padding:7px 11px; border:1px solid var(--ligne); border-radius:9px; background:#fff; color:var(--gris); font-size:12.5px; text-align:left; }
.x5-proposes button b { color:var(--encre); font-size:14px; }
.x5-proposes button[aria-pressed="true"] { border-color:var(--encre); box-shadow:inset 0 0 0 1px var(--encre); background:var(--pale); }
.x5-case { display:flex; align-items:flex-start; gap:10px; padding:10px 12px; border-radius:9px; background:var(--pale); color:var(--gris); font-size:13.5px; }
.x5-case input { width:17px; height:17px; margin-top:1px; accent-color:var(--encre); }
.x5-depot { display:grid; justify-items:center; gap:12px; padding:34px 20px; border:2px dashed var(--ligne); border-radius:14px; text-align:center; }
.x5-depot > svg { width:40px; height:40px; color:var(--gris); }
.x5-depot p { margin:0; max-width:46ch; color:var(--gris); } .x5-depot b { color:var(--encre); }
.x5-alerte { display:flex; align-items:center; gap:8px; color:var(--rouge) !important; font-weight:600; font-size:14px; } .x5-alerte svg { width:17px; height:17px; }
.x5-apercu { max-height:46vh; overflow:auto; border:1px solid var(--filet); border-radius:10px; }
.x5-code { width:74px; height:28px; padding:0 6px; border:1px solid var(--ligne); border-radius:6px; font:700 13px var(--corps); text-transform:uppercase; }
.x5-devine { display:block; color:#9A6A12; font-size:11.5px; font-weight:600; }
.x-balance tr.is-devine td { background:#FFF6E2; }
.x5-danger { border-color:var(--rouge) !important; background:var(--rouge) !important; color:#fff !important; }
.x5-texte-carte { margin:0; max-width:60ch; }
.x5-lus { display:grid; gap:6px; margin:0; padding:0; list-style:none; } .x5-lus li { display:grid; padding:10px 12px; border:1px solid var(--filet); border-radius:10px; } .x5-lus span { color:var(--gris); font-size:13.5px; }
.x5-vers-grille { justify-self:start; }
/* sociétés */
.x5-filtres { display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin-top:22px; }
.x5-cherche-sombre { display:flex; align-items:center; gap:8px; height:40px; min-width:0; flex:0 1 320px; padding:0 12px; border:1px solid var(--trait); border-radius:10px; background:var(--profond); color:var(--doux); }
.x5-cherche-sombre input { min-width:0; flex:1; border:0; background:none; color:var(--clair); font:inherit; outline:none; }
.x5-cherche-sombre:focus-within { border-color:var(--doux); }
.x2-choix.is-sombre { background:var(--profond); }
.x2-choix.is-sombre > button { color:var(--doux); font:600 14px var(--corps); }
.x2-choix.is-sombre > button[aria-pressed="true"] { background:var(--clair); color:var(--encre); }
.x5-groupe { margin-top:28px; }
.x5-groupe h2 { margin:0 0 12px; color:var(--clair); font:800 26px var(--titre); } .x5-groupe h2 small { color:var(--doux); font-size:18px; }
.x5-chemises { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:14px; margin:0; padding:0; list-style:none; }
.x5-chemise { position:relative; display:grid; gap:4px; width:100%; padding:16px 18px 18px 26px; border:0; border-radius:14px; background:var(--carte); color:var(--encre); text-align:left; box-shadow:var(--ombre); transition:transform .15s var(--courbe); }
.x5-chemise::before { content:""; position:absolute; inset:0 auto 0 0; width:8px; border-radius:14px 0 0 14px; background:var(--kraft); }
.x5-chemise:hover { transform:translateY(-3px); }
.x5-chemise.is-en_attente::before { background:var(--ligne); }
.x5-chemise.is-inactif { opacity:.75; } .x5-chemise.is-inactif::before { background:var(--gris); }
.x5-chemise__code { color:var(--gris); font:800 22px/1 var(--titre); letter-spacing:.06em; }
.x5-chemise b { font-size:17px; } .x5-chemise small { color:var(--gris); font-size:13px; }
.x5-rien { display:grid; justify-items:start; gap:10px; margin-top:22px; padding:20px; border:2px dashed var(--trait); border-radius:14px; color:var(--doux); } .x5-rien p { margin:0; }
/* grille */
.x5-grille-page { display:grid; grid-template-columns:minmax(0, 1fr) 300px; gap:22px; align-items:start; }
.x5-codes { display:grid; gap:8px; margin:18px 0 0; padding:0; list-style:none; }
.x5-codes > li:not(.x5-rien) { display:grid; grid-template-columns:70px minmax(0, 1fr) minmax(0, 1.1fr) 92px 36px; align-items:center; gap:10px; padding:10px 12px; border-radius:12px; background:var(--carte); color:var(--encre); }
.x5-codes > li.is-libre { box-shadow:inset 5px 0 0 var(--rouge); }
.x5-codes__code { font:800 20px var(--titre); }
.x5-codes .q-menu { min-width:0; }
.x5-codes .q-menu > .q-b { width:100%; min-width:0; flex-direction:row-reverse; justify-content:space-between; overflow:hidden; text-overflow:ellipsis; }
.x5-codes small { color:var(--gris); font-size:13px; }
.x5-comprendre { position:sticky; top:20px; margin-top:18px; padding:18px 20px; border-radius:16px; background:var(--tapis-2); color:var(--texte); }
.x5-comprendre h2 { margin:0 0 10px; color:var(--clair); font:800 22px var(--titre); }
.x5-comprendre dl { margin:0; } .x5-comprendre dt { font-weight:700; } .x5-comprendre dd { margin:0 0 12px; color:var(--doux); font-size:14px; }
/* liasse */
.x5-choix-liasse { display:flex; flex-wrap:wrap; gap:6px; margin-top:20px; }
.x5-choix-liasse button { display:inline-flex; align-items:center; gap:6px; height:34px; padding:0 12px; border:1px solid var(--trait); border-radius:9px; background:none; color:var(--doux); font-size:13.5px; font-weight:600; }
.x5-choix-liasse button[aria-pressed="true"] { border-color:var(--tapis-3); background:var(--tapis-2); color:var(--clair); }
.x5-choix-liasse svg { width:15px; height:15px; color:var(--kraft); }
.x5-pages { display:grid; grid-template-columns:minmax(0, 1fr); justify-items:center; gap:26px; margin-top:26px; }
.x5-page { width:min(860px, 100%); min-height:420px; padding:46px 52px; background:#fff; color:var(--encre); box-shadow:var(--ombre); }
.x5-page > header { margin-bottom:16px; padding-bottom:8px; border-bottom:2px solid var(--encre); }
.x5-page h2 { margin:0; font:800 28px var(--titre); } .x5-page > header p { margin:4px 0 0; color:var(--gris); font-size:13px; }
.x5-garde { display:grid; align-content:center; justify-items:start; gap:8px; min-height:560px; }
.x5-garde span { color:var(--kraft-2); font:800 26px var(--titre); letter-spacing:.1em; }
.x5-garde h2 { font-size:52px; line-height:1; } .x5-garde p { margin:6px 0 0; font-size:18px; } .x5-garde small { color:var(--gris); }
.x5-sommaire { display:grid; gap:8px; margin:16px 0 0; padding-left:22px; } .x5-sommaire li > * { vertical-align:baseline; }
.x5-sommaire li { padding-bottom:6px; border-bottom:1px dotted var(--ligne); } .x5-sommaire b { float:right; font-variant-numeric:tabular-nums; }
@media print {
  .q-coin, .x5-sans-impr, nav[aria-label="Démonstration"], .q-annonce { display:none !important; }
  .q-racine, .q-page { background:#fff !important; padding:0 !important; }
  .x5-pages { margin:0; gap:0; } .x5-page { width:100%; box-shadow:none; break-after:page; padding:0; }
  .x-defile { overflow:visible !important; } .x5-large { min-width:0; font-size:10px; }
}
/* intercalaires des annexes */
.x6-classeur { min-width:0; overflow-anchor:none; scroll-margin-top:16px; }
.x6-intercalaires { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:4px; padding:0 6px; }
.x6-intercalaires [role="tab"] { position:relative; display:grid; align-content:start; gap:2px; min-width:0; padding:10px 14px 12px; border:1px solid var(--filet); border-bottom:0; border-radius:12px 12px 0 0;
  background:var(--pale); color:var(--gris); text-align:left; transition:background var(--duree, .15s), transform var(--duree, .15s); transform:translateY(4px); }
.x6-intercalaires [role="tab"]:hover { background:#EEF0F3; transform:translateY(2px); }
.x6-intercalaires [role="tab"] b { color:var(--encre); font:800 20px/1.05 var(--titre); }
.x6-intercalaires [role="tab"] small { display:flex; align-items:center; gap:6px; overflow:hidden; font-size:12.5px; white-space:nowrap; text-overflow:ellipsis; }
.x6-intercalaires [role="tab"][aria-selected="true"] { z-index:1; border-color:var(--ligne); background:#fff; transform:none; box-shadow:0 -6px 14px -10px rgb(0 0 0 / .35); }
.x6-intercalaires [role="tab"][aria-selected="true"]::after { content:""; position:absolute; inset:auto -1px -2px; height:3px; background:#fff; }
.x6-intercalaires [role="tab"]:focus-visible { outline:2px solid var(--encre); outline-offset:-3px; }
.x6-intercalaires .is-afaire small { color:var(--rouge); font-weight:600; }
.x6-point { width:7px; height:7px; flex:none; border-radius:50%; background:var(--rouge); }
.x6-feuille { display:grid; align-content:start; gap:12px; min-width:0; min-height:min(72vh, 680px); overflow-anchor:none; padding:18px 20px 22px; border:1px solid var(--ligne); border-radius:0 0 14px 14px; background:#fff; }
.x6-feuille > header { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; }
.x6-feuille h3 { margin:0; font:800 26px/1.05 var(--titre); }
@media (prefers-reduced-motion: reduce) { .x6-intercalaires [role="tab"] { transition:none; } }
@media (max-width: 900px) {
  .x6-intercalaires { display:flex; overflow-x:auto; scrollbar-width:none; }
  .x6-intercalaires [role="tab"] { flex:none; max-width:190px; }
}
@media (max-width: 767px) { .x6-feuille { padding:14px 12px 16px; } }

@media (max-width: 1100px) { .x5-grille-page { grid-template-columns:minmax(0, 1fr); } .x5-comprendre { position:static; } }
@media (max-width: 767px) {
  .x5-grille { grid-template-columns:minmax(0, 1fr); }
  .x5-carte > header, .x5-carte__corps, .x5-carte > footer { padding-left:22px; padding-right:16px; }
  .x5-codes > li:not(.x5-rien) { grid-template-columns:minmax(0, 1fr) 36px; }
  .x5-codes__code { grid-column:1; } .x5-codes > li > .q-menu:last-child { grid-column:2; grid-row:1; }
  .x5-codes > li > :is(.x5-libelle, small, .q-menu:nth-of-type(1)) { grid-column:1 / -1; }
  .x5-page { padding:24px 18px; } .x5-garde h2 { font-size:36px; }
  .x5-compare th[scope="row"], .x5-sig th[scope="row"], .x5-note th[scope="row"] { min-width:200px; }
  .x5-cherche-sombre { flex-basis:100%; }
}

@media (max-width: 1100px) { .x4-cote { grid-template-columns:minmax(0, 1fr); } }
@media (max-width: 767px) { .x4-feuille { padding:18px 14px 20px; } .x4-ctrl__cause { padding-left:14px; } .x4-travail { padding:0 14px 18px; } }

@media (max-width: 1100px) {
  .x2 { grid-template-columns:minmax(0, 1fr); }
  .x1-liasse { grid-template-columns:minmax(0, 1fr); }
  .x1-onglets { display:flex; gap:4px; padding:0 10px; overflow-x:auto; }
  .x1-onglets__groupe { display:flex; }
  .x1-onglets__groupe > span { display:none; }
  .x1-onglets button { flex:none; border-radius:10px 10px 0 0; white-space:nowrap; }
  .x1-feuille { border-radius:18px; }
}
@media (max-width: 767px) {
  .q-coin__outils { flex-wrap:wrap; justify-content:flex-end; min-width:0; }
  .q-coin__outils .q-pastille:not(.is-claire) { width:34px; padding:0; justify-content:center; font-size:0; gap:0; }
  .q-coin__outils .q-pastille b { display:none; }
  .x1-feuille, .x2-col { padding:18px 14px 20px; }
  .x3-chiffres { grid-template-columns:minmax(0, 1fr); }
  .x3-travail { padding:0 14px 18px; }
  .x-cherche input { width:120px; }
}
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [{ id: "1", lib: "1 · La liasse" }, { id: "2", lib: "2 · Du compte au poste" }, { id: "3", lib: "3 · La clôture" }, { id: "4", lib: "4 · Retenue, complète" }];
function App() {
  const [dir, setDir] = useState(() => new URLSearchParams(location.search).get("d") ?? "1");
  useEffect(() => history.replaceState(null, "", `?d=${dir}`), [dir]);
  const [demo, setDemo] = useState(true);
  const b = (actif) => ({ height: 30, padding: "0 11px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer", font: "13px system-ui" });
  return (
    <div className="q-racine">
      <style>{css}</style>
      {dir === "1" ? <Liasse key="1" /> : dir === "2" ? <CompteAuPoste key="2" /> : dir === "3" ? <Cloture key="3" /> : <EtatsFinanciers key="4" />}
      <nav aria-label="Démonstration" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 12, maxWidth: "calc(100vw - 24px)", zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .45)" }}>
        <button onClick={() => setDemo((v) => !v)} aria-expanded={demo} style={b(false)}>{demo ? "×" : "Démo"}</button>
        {demo && DIRECTIONS.map((x) => <button key={x.id} onClick={() => (setDir(x.id), scrollTo(0, 0))} aria-current={dir === x.id ? "page" : undefined} style={b(dir === x.id)}>{x.lib}</button>)}
      </nav>
    </div>
  );
}
createRoot(document.getElementById("app")).render(<App />);
