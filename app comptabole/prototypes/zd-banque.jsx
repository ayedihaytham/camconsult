// Maquette (non livrée) : le Suivi bancaire (/banque et /banque/:societeId) refait de zéro sur la table (tapis encre, feuilles
// blanches, Big Shoulders Display et Familjen Grotesk), avec l'en-tête « ligne de compte » des modules intégrés. Rien de l'ancien
// écran : ni bandeau à métriques, ni sélecteur de mois déroulant, ni boutons bascules, ni fenêtres de confirmation grises.
// On garde seulement ce qui existe : des comptes (banque, devise, numéro, solde de départ) ; des mouvements (date d'opération et de
// valeur, libellé, détails, référence, n° de pièce, débit et crédit de la banque, type) ; le rapprochement de chaque mois (départ,
// débit, crédit, solde calculé, solde réel du relevé à saisir, écart et ses pistes, opérations en cours, solde théorique) ; les
// lignes « à revoir » ; les paiements fournisseur à rapprocher d'un règlement ; les encaissements en devise à relier au suivi client
// devise ou à des changes ; les deux jambes d'un change à relier ; les frais bancaires ; la vue société (débit et crédit inversés) ;
// l'import d'un relevé, la saisie rapide, l'export Excel.
//   1. Le relevé : le compte est une feuille à intercalaires ; chaque mois est une ligne de rapprochement qui s'ouvre sur place.
//   2. Le pointage : l'année de chaque compte en douze cases ; la case cliquée s'ouvre sur la feuille de pointage du mois.
//   3. La corbeille : ce qui attend un geste (rapprocher, relier, saisir, revoir), chaque chose réglée là où elle est.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertTriangle, ArrowLeftRight, Check, ChevronDown, Download, FileSpreadsheet, Flag, Landmark, Link2, Pencil, Plus, Receipt,
  Search, Table2, Trash2, Upload, Wallet,
} from "lucide-react";
import { Carte, Champ, Coin, Confirmer, Demo, Entete, Menu, sansAccents, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const nf3 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const r3 = (n) => Math.round(n * 1000) / 1000;
const montant = (n) => (Math.abs(n) < 0.0005 ? "–" : `${n < 0 ? "−" : ""}${nf3.format(Math.abs(n))}`);
const date = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "–");
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const nomMois = (m) => `${MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const COURT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

const COMPTES = [
  { id: "c1", banque: "BIAT", devise: "TND", numero: "08 006 0001234 56", soldeDepart: 284250.4, dateDepart: "2026-09-30" },
  { id: "c2", banque: "BIAT", devise: "EUR", numero: "08 006 0009876 12", soldeDepart: 21400, dateDepart: "2026-09-30" },
  { id: "c3", banque: "Attijari", devise: "USD", numero: "04 102 0045678 90", soldeDepart: 5200, dateDepart: "2026-09-30" },
];
const m = (id, c, d, lib, det, piece, debit, credit, type, x = {}) => ({ id, c, d, lib, det, piece, debit, credit, type, revoir: false, note: "", ...x });
const MOUVEMENTS = [
  m("m1", "c1", "2026-10-03", "Virement émis", "Coopérative El Nakhla", "VE-4401", 148800, 0, "paiement_fournisseur", { regle: true }),
  m("m2", "c1", "2026-10-03", "Commission virement", "", "VE-4401", 38, 0, "frais"),
  m("m3", "c1", "2026-10-03", "TVA sur commission", "", "VE-4401", 7.22, 0, "frais"),
  m("m4", "c1", "2026-10-08", "Change EUR vers TND", "cours 3,3980", "CH-1180", 0, 152910, "change", { lie: "e2" }),
  m("m5", "c1", "2026-10-15", "Virement émis", "Huilerie Ben Ammar", "VE-4423", 120000, 0, "paiement_fournisseur", { regle: false, fournisseur: "Huilerie Ben Ammar" }),
  m("m2b", "c1", "2026-10-15", "Commission virement", "", "VE-4423", 38, 0, "frais"),
  m("m3b", "c1", "2026-10-15", "TVA sur commission", "", "VE-4423", 7.22, 0, "frais"),
  m("m6", "c1", "2026-10-28", "Remise de chèque", "Carthage Distribution", "RC-0091", 0, 18500, "encaissement_client"),
  m("m7", "c1", "2026-10-31", "Frais de tenue de compte", "", "", 25, 0, "frais"),
  m("m8", "c1", "2026-11-05", "Échéance crédit de gestion", "", "CG-26-11", 15000, 0, "credit"),
  m("m9", "c1", "2026-11-12", "Virement émis", "Agri Kairouan", "VE-4502", 63700, 0, "paiement_fournisseur", { regle: false, fournisseur: "Agri Kairouan" }),
  m("m10", "c1", "2026-11-14", "Prélèvement CNSS", "4e trimestre", "", 4820.6, 0, "autre"),
  m("m11", "c1", "2026-11-20", "Change EUR vers TND", "cours 3,4020", "CH-1233", 0, 136080, "change", { lie: null }),
  m("m12", "c1", "2026-11-27", "Virement reçu", "Carthage Distribution", "", 0, 9400, "encaissement_client", { revoir: true, note: "Quelle facture ? Le client n'en cite aucune." }),
  m("m13", "c1", "2026-11-30", "Frais de tenue de compte", "", "", 25, 0, "frais"),
  m("m14", "c1", "2026-12-02", "Virement émis", "Coopérative El Nakhla", "VE-4588", 85200, 0, "paiement_fournisseur", { regle: false, fournisseur: "Coopérative El Nakhla" }),
  m("m15", "c1", "2026-12-02", "Commission virement", "", "VE-4588", 38, 0, "frais"),
  m("m15b", "c1", "2026-12-02", "TVA sur commission", "", "VE-4588", 7.22, 0, "frais"),
  m("m16", "c1", "2026-12-09", "Change EUR vers TND", "cours 3,4050", "CH-1290", 0, 98745, "change", { lie: "e6" }),
  m("m17", "c1", "2026-12-10", "Agios", "4e trimestre", "", 1840.35, 0, "frais", { revoir: true, note: "Taux plus haut que le trimestre précédent." }),
  m("e1", "c2", "2026-10-06", "Virement reçu", "Fruits du Sud SARL", "FV-0231", 0, 55460, "encaissement_client", { converti: true }),
  m("e2", "c2", "2026-10-08", "Change EUR vers TND", "cours 3,3980", "CH-1180", 45000, 0, "change", { lie: "m4" }),
  m("e3", "c2", "2026-11-18", "Virement reçu", "Oliva Iberica SL", "FV-0244", 0, 40000, "encaissement_client", { converti: false, client: "Oliva Iberica SL" }),
  m("e4", "c2", "2026-11-20", "Change EUR vers TND", "cours 3,4020", "CH-1233", 40000, 0, "change", { lie: null }),
  m("e5", "c2", "2026-12-08", "Virement reçu", "Fruits du Sud SARL", "FV-0270", 0, 29040, "encaissement_client", { converti: true }),
  m("e6", "c2", "2026-12-09", "Change EUR vers TND", "cours 3,4050", "CH-1290", 29000, 0, "change", { lie: "m16" }),
  m("e7", "c2", "2026-12-09", "Frais SWIFT", "", "", 18, 0, "frais"),
  m("u1", "c3", "2026-10-22", "Financement import", "Ligne de crédit", "FI-077", 0, 70000, "credit"),
  m("u2", "c3", "2026-10-29", "Virement émis", "Mediterranean Minerals Ltd", "SW-0312", 66600, 0, "paiement_fournisseur", { regle: true }),
  m("u3", "c3", "2026-10-29", "Frais SWIFT", "", "SW-0312", 35, 0, "frais"),
];
/** Écart voulu entre le relevé et le calcul ; null = solde réel pas encore saisi. */
const RELEVES = { "c1|2026-10": 0, "c1|2026-11": -45.22, "c1|2026-12": null, "c2|2026-10": 0, "c2|2026-11": 0, "c2|2026-12": null, "c3|2026-10": 0 };
const EN_COURS = [
  { id: "o1", c: "c1", mois: "2026-11", des: "Chèque 0004512 à Agri Kairouan, pas encore débité", debit: 0, credit: 6500 },
  { id: "o2", c: "c1", mois: "2026-12", des: "Remise de chèques du 31/12", debit: 12000, credit: 0 },
];
const PISTES = {
  "c1|2026-11": [
    "45,220 = 38,000 + TVA 19 % : le virement du 12/11 à Agri Kairouan n'a ni commission ni TVA dans le tableau, la banque en a pris une.",
    "Pointez ensuite le relevé de novembre ligne à ligne avec le tableau.",
  ],
};
const TYPES = {
  encaissement_client: { lib: "Encaissement client", ton: "is-vert" },
  paiement_fournisseur: { lib: "Paiement fournisseur", ton: "is-ambre" },
  frais: { lib: "Frais bancaires", ton: "is-gris" },
  credit: { lib: "Crédit", ton: "is-bleu" },
  change: { lib: "Change", ton: "is-bleu" },
  autre: { lib: "Autre", ton: "is-gris" },
};
const SOCIETES = [
  { id: "s1", code: "DEMO-02", nom: "Amilcar Conseil (démo)", comptes: "BIAT TND, BIAT EUR, Attijari USD", rapprocher: 3, ecart: 1, saisir: 2, mois: [null, null, null, null, null, null, null, null, null, "ok", "ecart", "saisir"] },
  { id: "s2", code: "DEV-001", nom: "Atlas Conseil SARL", comptes: "STB TND", rapprocher: 0, ecart: 0, saisir: 0, mois: ["ok", "ok", "ok", "ok", "ok", "ok", "ok", "ok", "ok", "ok", "ok", "ok"] },
  { id: "s3", code: "DEV-009", nom: "Nour Distribution", comptes: "Zitouna TND, UIB EUR", rapprocher: 6, ecart: 2, saisir: 1, mois: ["ok", "ok", "ok", "ok", "ecart", "ok", "ok", "ok", "ok", "ecart", "ok", "saisir"] },
  { id: "s4", code: "DEMO-11", nom: "Atelier Food Lab (démo)", comptes: "", rapprocher: 0, ecart: 0, saisir: 0, mois: [] },
];

/** Les mois d'un compte, du plus ancien au plus récent : le rapprochement de chacun. */
function periodes(compte, mouvs, releves, enCours) {
  const lignes = mouvs.filter((x) => x.c === compte.id);
  const mois = [...new Set(lignes.map((x) => x.d.slice(0, 7)))].sort();
  let ouverture = compte.soldeDepart;
  return mois.map((mo) => {
    const l = lignes.filter((x) => x.d.startsWith(mo));
    const debit = r3(l.reduce((t, x) => t + x.debit, 0));
    const credit = r3(l.reduce((t, x) => t + x.credit, 0));
    const calcule = r3(ouverture - debit + credit);
    const cle = `${compte.id}|${mo}`;
    const decalage = releves[cle];
    const reel = decalage === null || decalage === undefined ? null : r3(calcule + decalage);
    const ec = enCours.filter((o) => o.c === compte.id && o.mois === mo);
    const p = {
      cle, mois: mo, ouverture, debit, credit, calcule, reel, ecart: reel === null ? null : r3(reel - calcule), enCours: ec,
      theorique: r3(calcule + ec.reduce((t, o) => t + o.debit - o.credit, 0)), lignes: l, revoir: l.filter((x) => x.revoir).length,
    };
    p.etat = p.ecart === null ? "saisir" : Math.abs(p.ecart) < 0.0005 ? "ok" : "ecart";
    ouverture = calcule;
    return p;
  });
}
const ETAT = { ok: { lib: "Tombe juste", ton: "is-vert" }, ecart: { lib: "Écart", ton: "is-rouge" }, saisir: { lib: "Solde réel à saisir", ton: "is-ambre" } };

/* ---------------------------------------------------------------- État commun */
function useBanque() {
  const [mouvs, setMouvs] = useState(MOUVEMENTS);
  const [releves, setReleves] = useState(RELEVES);
  const [enCours, setEnCours] = useState(EN_COURS);
  const [compteId, setCompteId] = useState("c1");
  const [vueSociete, setVueSociete] = useState(false);
  const [filtre, setFiltre] = useState(null);
  const [q, setQ] = useState("");
  const [carte, setCarte] = useState(null);
  const [dire, annonce] = useAnnonce();
  const compte = COMPTES.find((c) => c.id === compteId);
  const maj = (id, f) => setMouvs((x) => x.map((y) => (y.id === id ? f(y) : y)));
  const visible = (x) =>
    (!filtre || (filtre === "rapprocher" ? x.type === "paiement_fournisseur" && !x.regle : filtre === "revoir" ? x.revoir : x.type === "frais")) &&
    sansAccents(`${x.lib} ${x.det} ${x.piece}`).includes(sansAccents(q));
  const supprimer = (l) => {
    const avant = mouvs;
    setMouvs((x) => x.filter((y) => y.id !== l.id));
    dire(`Ligne « ${l.lib} » du ${date(l.d)} supprimée`, () => setMouvs(avant));
  };
  const saisirReel = (cle, calcule, v) => {
    setReleves((x) => ({ ...x, [cle]: v === null ? null : r3(v - calcule) }));
    dire(v === null ? "Solde réel effacé" : "Solde réel enregistré");
  };
  const ajouterEnCours = (o) => setEnCours((x) => [...x, { ...o, id: `o${Date.now()}` }]);
  const retirerEnCours = (o) => {
    const avant = enCours;
    setEnCours((x) => x.filter((y) => y.id !== o.id));
    dire(`« ${o.des} » retirée du rapprochement`, () => setEnCours(avant));
  };
  const comptesP = Object.fromEntries(COMPTES.map((c) => [c.id, periodes(c, mouvs, releves, enCours)]));
  const compteurs = {
    rapprocher: mouvs.filter((x) => x.type === "paiement_fournisseur" && !x.regle).length,
    revoir: mouvs.filter((x) => x.revoir).length,
    ecarts: Object.values(comptesP).flat().filter((p) => p.etat === "ecart").length,
    saisir: Object.values(comptesP).flat().filter((p) => p.etat === "saisir").length,
    frais: mouvs.filter((x) => x.type === "frais").length,
  };
  return {
    mouvs, setMouvs, compte, compteId, setCompteId, vueSociete, setVueSociete, filtre, setFiltre, q, setQ, carte, setCarte, dire, annonce,
    maj, visible, supprimer, saisirReel, ajouterEnCours, retirerEnCours, comptesP, compteurs,
  };
}

/* ---------------------------------------------------------------- Pièces communes */
function EnteteBanque({ s, phrase, sansFiltres }) {
  const filtrer = (k) => () => s.setFiltre(s.filtre === k ? null : k);
  return (
    <Entete
      surtitre="DEMO-02, suivi bancaire"
      titre="Amilcar Conseil (démo)"
      phrase={phrase}
      totaux={[
        { n: s.compteurs.rapprocher, lib: "paiements à rapprocher", alerte: s.compteurs.rapprocher > 0, actif: s.filtre === "rapprocher", onClick: sansFiltres ? undefined : filtrer("rapprocher") },
        { n: s.compteurs.ecarts, lib: s.compteurs.ecarts > 1 ? "mois en écart" : "mois en écart", alerte: s.compteurs.ecarts > 0 },
        { n: s.compteurs.saisir, lib: "soldes réels à saisir" },
        { n: s.compteurs.revoir, lib: "lignes à revoir", actif: s.filtre === "revoir", onClick: sansFiltres ? undefined : filtrer("revoir") },
      ]}
      outils={
        <>
          <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher une ligne</span>
            <input type="search" value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder="Libellé, tiers, n° de pièce" />
          </label>
          {!sansFiltres && (
            <button type="button" className="lc-b" aria-pressed={s.filtre === "frais"} onClick={filtrer("frais")} style={s.filtre === "frais" ? { borderColor: "var(--vif)" } : undefined}>
              <Receipt aria-hidden="true" />Frais bancaires <b>{s.compteurs.frais}</b>
            </button>
          )}
          <div className="q-choix is-sombre" role="group" aria-label="Sens des montants">
            <button type="button" aria-pressed={!s.vueSociete} onClick={() => s.setVueSociete(false)}>Comme la banque</button>
            <button type="button" aria-pressed={s.vueSociete} onClick={() => s.setVueSociete(true)}>Comme la société</button>
          </div>
        </>
      }
      actions={
        <>
          <button type="button" className="lc-b" onClick={() => s.dire("Compte exporté en Excel")}><Download aria-hidden="true" />Excel</button>
          <button type="button" className="lc-b" onClick={() => s.setCarte({ t: "rapide" })}><Table2 aria-hidden="true" />Saisie rapide</button>
          <button type="button" className="lc-b is-plein" onClick={() => s.setCarte({ t: "import" })}><Upload aria-hidden="true" />Importer un relevé</button>
        </>
      }
    />
  );
}

/** Débit et crédit dans le sens choisi : la banque (le débit sort du compte) ou la société (une entrée en banque est un débit). */
const sens = (s, x) => (s.vueSociete ? { d: x.credit, c: x.debit } : { d: x.debit, c: x.credit });
const titresSens = (s) => (s.vueSociete ? ["Débit société", "Crédit société"] : ["Débit", "Crédit"]);

/** Ce qui reste à faire sur une ligne, dit sur la ligne. */
function Marques({ x, s }) {
  return (
    <span className="zb-marques">
      {x.type === "paiement_fournisseur" && !x.regle && (
        <button type="button" className="q-ton is-ambre zb-geste" onClick={() => s.setCarte({ t: "regler", x })}><Link2 aria-hidden="true" />À rapprocher</button>
      )}
      {x.type === "paiement_fournisseur" && x.regle && <span className="q-ton is-vert"><Check aria-hidden="true" />Règlement</span>}
      {x.type === "change" && (x.lie ? <span className="q-ton is-bleu"><ArrowLeftRight aria-hidden="true" />Change relié</span>
        : <button type="button" className="q-ton is-ambre zb-geste" onClick={() => s.setCarte({ t: "changes" })}><ArrowLeftRight aria-hidden="true" />À relier</button>)}
      {x.type === "encaissement_client" && x.converti === false && (
        <button type="button" className="q-ton is-ambre zb-geste" onClick={() => s.setCarte({ t: "convertir", x })}><ArrowLeftRight aria-hidden="true" />À convertir</button>
      )}
      {x.revoir && <span className="q-ton is-rouge" title={x.note}><Flag aria-hidden="true" />À revoir</span>}
    </span>
  );
}

function MenuLigne({ x, s }) {
  return (
    <Menu libelle={`Actions sur « ${x.lib} » du ${date(x.d)}`} items={[
      { lib: "Modifier la ligne", icone: Pencil, onClick: () => s.setCarte({ t: "ligne", x }) },
      { lib: x.revoir ? "C'est revu" : "Marquer à revoir", icone: Flag, onClick: () => (s.maj(x.id, (y) => ({ ...y, revoir: !y.revoir })), s.dire(x.revoir ? "Ligne revue" : "Ligne marquée à revoir")) },
      x.type === "paiement_fournisseur" && !x.regle && { lib: "Créer le règlement fournisseur", icone: Link2, onClick: () => s.setCarte({ t: "regler", x }) },
      x.type === "encaissement_client" && { lib: "Relier au suivi client devise", icone: Link2, onClick: () => s.dire("Suivi client devise : fiche du client ouverte, règlement prérempli") },
      x.type === "change" && x.lie && { lib: "Délier le change", icone: ArrowLeftRight, onClick: () => (s.maj(x.id, (y) => ({ ...y, lie: null })), s.dire("Change délié")) },
      { lib: "Supprimer la ligne", icone: Trash2, rouge: true, onClick: () => s.setCarte({ t: "suppr", x }) },
    ]} />
  );
}

/** Les lignes d'un mois, regroupées par n° de pièce (opération, commission, TVA) ; le solde court à droite. */
function Lignes({ s, p, compte }) {
  const [d, c] = titresSens(s);
  let solde = p.ouverture;
  const soldes = new Map(p.lignes.map((x) => [x.id, (solde = r3(solde - x.debit + x.credit))]));
  const lignes = p.lignes.filter(s.visible);
  if (!lignes.length) return <p className="q-doux zb-rien">{p.lignes.length ? "Aucune ligne de ce mois ne correspond au filtre." : "Aucune ligne ce mois-ci."}</p>;
  return (
    <div className="q-defile">
      <table className="q-table zb-lignes">
        <caption className="sr-only">Lignes de {nomMois(p.mois)}, {compte.banque} {compte.devise}</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Libellé</th><th scope="col">Pièce</th><th scope="col">Type</th><th scope="col" className="is-n">{d}</th><th scope="col" className="is-n">{c}</th><th scope="col" className="is-n">Solde</th><th scope="col"><span className="sr-only">À faire</span></th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {lignes.map((x, i) => {
            const v = sens(s, x);
            const suite = i > 0 && x.piece && lignes[i - 1].piece === x.piece;
            return (
              <tr key={x.id} className={`${suite ? "is-suite" : ""} ${x.revoir ? "is-revoir" : ""}`}>
                <td>{suite ? "" : date(x.d)}</td>
                <th scope="row"><span className="zb-lib">{x.lib}{x.det && <small>{x.det}</small>}</span>{x.revoir && x.note && <small className="zb-note">{x.note}</small>}</th>
                <td className="zb-piece">{suite ? "" : x.piece || "–"}</td>
                <td><span className={`q-ton ${TYPES[x.type].ton}`}>{TYPES[x.type].lib}</span></td>
                <td className="is-n">{montant(v.d)}</td>
                <td className="is-n">{montant(v.c)}</td>
                <td className="is-n zb-solde">{montant(soldes.get(x.id))}</td>
                <td><Marques x={x} s={s} /></td>
                <td className="zb-menu"><MenuLigne x={x} s={s} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Le solde réel du relevé : saisi sur place, l'écart se recalcule aussitôt. */
function SoldeReel({ s, p, compte, grand }) {
  const [v, setV] = useState(p.reel === null ? "" : nf3.format(p.reel));
  const lire = (t) => (t.trim() === "" ? null : Number(t.replace(/\s| | /g, "").replace(",", ".")));
  const valider = () => {
    const n = lire(v);
    if (n !== null && Number.isNaN(n)) return;
    if (n === p.reel) return;
    s.saisirReel(p.cle, p.calcule, n);
  };
  return (
    <label className={`zb-reel ${grand ? "is-grand" : ""}`}>
      <span>Solde réel du relevé</span>
      <span className="zb-reel__champ">
        <input inputMode="decimal" value={v} placeholder="À saisir" onChange={(e) => setV(e.target.value)} onBlur={valider} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        <small>{compte.devise}</small>
      </span>
    </label>
  );
}

function Tampon({ p, devise }) {
  if (p.etat === "saisir") return <span className="zb-tampon is-ambre">Solde réel à saisir</span>;
  if (p.etat === "ok") return <span className="zb-tampon is-vert"><Check aria-hidden="true" />Tombe juste</span>;
  return <span className="zb-tampon is-rouge">Écart {montant(p.ecart)} {devise}</span>;
}

/** Ce qui explique l'écart : les pistes, puis les opérations écrites chez la société et pas encore passées en banque. */
function Explications({ s, p, compte }) {
  const [ajout, setAjout] = useState(false);
  const [des, setDes] = useState("");
  const [mt, setMt] = useState("");
  const [sensOp, setSensOp] = useState("credit");
  const pistes = PISTES[p.cle];
  return (
    <div className="zb-expl">
      {p.etat === "ecart" && pistes && (
        <section className="zb-pistes" aria-label={`Où chercher l'écart de ${nomMois(p.mois)}`}>
          <h4><AlertTriangle aria-hidden="true" />Où chercher l'écart de {montant(Math.abs(p.ecart))} {compte.devise}</h4>
          <ol>{pistes.map((t) => <li key={t}>{t}</li>)}</ol>
        </section>
      )}
      <section className="zb-encours" aria-label="Opérations en cours">
        <h4>Opérations en cours <small>écrites chez la société, pas encore passées en banque</small></h4>
        {p.enCours.length === 0 && !ajout && <p className="q-doux">Aucune ce mois-ci.</p>}
        {p.enCours.length > 0 && (
          <ul>
            {p.enCours.map((o) => (
              <li key={o.id}>
                <span>{o.des}</span>
                <b>{o.debit ? `+ ${montant(o.debit)}` : `− ${montant(o.credit)}`}</b>
                <button type="button" className="q-menu__bouton" aria-label={`Retirer « ${o.des} »`} onClick={() => s.retirerEnCours(o)}><Trash2 aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
        )}
        {ajout ? (
          <form className="zb-ajout" onSubmit={(e) => { e.preventDefault(); const n = Number(mt.replace(/\s/g, "").replace(",", ".")); if (!des.trim() || !n) return; s.ajouterEnCours({ c: compte.id, mois: p.mois, des, debit: sensOp === "debit" ? n : 0, credit: sensOp === "credit" ? n : 0 }); setAjout(false); setDes(""); setMt(""); s.dire("Opération en cours ajoutée"); }}>
            <input aria-label="Désignation" placeholder="Chèque émis, remise…" value={des} onChange={(e) => setDes(e.target.value)} autoFocus />
            <div className="q-choix" role="group" aria-label="Sens">
              <button type="button" aria-pressed={sensOp === "debit"} onClick={() => setSensOp("debit")}>Entrée attendue</button>
              <button type="button" aria-pressed={sensOp === "credit"} onClick={() => setSensOp("credit")}>Sortie à venir</button>
            </div>
            <input aria-label="Montant" inputMode="decimal" placeholder="Montant" value={mt} onChange={(e) => setMt(e.target.value)} className="zb-ajout__mt" />
            <button type="submit" className="q-b is-petit is-plein">Ajouter</button>
            <button type="button" className="q-b is-petit" onClick={() => setAjout(false)}>Annuler</button>
          </form>
        ) : (
          <button type="button" className="q-lien" onClick={() => setAjout(true)}><Plus aria-hidden="true" />Ajouter une opération en cours</button>
        )}
        {p.enCours.length > 0 && <p className="zb-theo">Solde théorique, opérations en cours comprises : <b>{montant(p.theorique)} {compte.devise}</b></p>}
      </section>
    </div>
  );
}

/** La ligne de rapprochement d'un mois : départ, débit, crédit, calculé, réel, écart. */
function LigneRappro({ s, p, compte }) {
  const [d, c] = titresSens(s);
  const v = s.vueSociete ? { d: p.credit, c: p.debit } : { d: p.debit, c: p.credit };
  return (
    <dl className="zb-rappro">
      <div><dt>Départ</dt><dd>{montant(p.ouverture)}</dd></div>
      <div><dt>{d}</dt><dd>{montant(v.d)}</dd></div>
      <div><dt>{c}</dt><dd>{montant(v.c)}</dd></div>
      <div className="is-fort"><dt>Solde calculé</dt><dd>{montant(p.calcule)}</dd></div>
      <div><dt>Solde réel</dt><dd>{p.reel === null ? <span className="zb-vide">à saisir</span> : montant(p.reel)}</dd></div>
      <div className={p.etat === "ecart" ? "is-rouge" : ""}><dt>Écart</dt><dd>{p.ecart === null ? "–" : montant(p.ecart)}</dd></div>
    </dl>
  );
}

/** Une nouvelle ligne écrite directement dans le mois ouvert. */
function NouvelleLigne({ s, compte, mois, onFermer }) {
  const [type, setType] = useState("autre");
  return (
    <form className="zb-nouvelle" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const n = (k) => Number(String(f.get(k) || "0").replace(/\s/g, "").replace(",", ".")) || 0;
      s.setMouvs((x) => [...x, m(`n${Date.now()}`, compte.id, String(f.get("d")), String(f.get("lib")), String(f.get("det")), String(f.get("piece")), n("debit"), n("credit"), type)].sort((a, b) => a.d.localeCompare(b.d)));
      onFermer();
      s.dire("Ligne ajoutée au relevé");
    }}>
      <h4>Nouvelle ligne, {nomMois(mois)}</h4>
      <div className="zb-nouvelle__champs">
        <Champ lib="Date d'opération"><input name="d" type="date" defaultValue={`${mois}-15`} required /></Champ>
        <Champ lib="Libellé"><input name="lib" required autoFocus /></Champ>
        <Champ lib="Détails"><input name="det" /></Champ>
        <Champ lib="N° de pièce"><input name="piece" /></Champ>
        <Champ lib={`Débit (sort du compte)`}><input name="debit" inputMode="decimal" /></Champ>
        <Champ lib={`Crédit (entre sur le compte)`}><input name="credit" inputMode="decimal" /></Champ>
      </div>
      <div className="q-choix" role="group" aria-label="Type de la ligne">
        {Object.entries(TYPES).map(([k, t]) => <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)}>{t.lib}</button>)}
      </div>
      <div className="zb-nouvelle__pied">
        <button type="button" className="q-b is-petit" onClick={onFermer}>Annuler</button>
        <button type="submit" className="q-b is-petit is-plein">Ajouter la ligne</button>
      </div>
    </form>
  );
}

/** Le mois ouvert : ses lignes, une ligne à ajouter sur place, puis ce qui explique son écart. */
function MoisOuvert({ s, p, compte, sansLigne }) {
  const [nouvelle, setNouvelle] = useState(false);
  return (
    <div className="zb-mois">
      {!sansLigne && (
        <div className="zb-mois__tete">
          <SoldeReel key={`${p.cle}-${p.reel}`} s={s} p={p} compte={compte} />
          <span className="y-reste" />
          <button type="button" className="q-b is-petit" onClick={() => setNouvelle((v) => !v)} aria-expanded={nouvelle}><Plus aria-hidden="true" />Nouvelle ligne</button>
        </div>
      )}
      {nouvelle && <NouvelleLigne s={s} compte={compte} mois={p.mois} onFermer={() => setNouvelle(false)} />}
      <Lignes s={s} p={p} compte={compte} />
      <Explications s={s} p={p} compte={compte} />
    </div>
  );
}

/* ---------------------------------------------------------------- Cartes (import, saisie rapide, règlement, changes) */
function Cartes({ s }) {
  const c = s.carte;
  if (!c) return null;
  const fermer = () => s.setCarte(null);
  if (c.t === "suppr")
    return <Confirmer titre={`Supprimer « ${c.x.lib} » du ${date(c.x.d)} ?`} action="Supprimer la ligne" onFermer={fermer} onOui={() => s.supprimer(c.x)}
      texte={c.x.regle ? "Elle est rapprochée d'un règlement fournisseur : le règlement reste, sans lien bancaire." : "Cette ligne du relevé disparaît du compte et de son rapprochement."} />;
  if (c.t === "supprCompte")
    return <Confirmer titre={`Supprimer le compte ${s.compte.banque} ${s.compte.devise} ?`} action="Supprimer le compte" onFermer={fermer} onOui={() => s.dire("Compte supprimé")}
      texte={`Le compte et ses ${s.mouvs.filter((x) => x.c === s.compte.id).length} lignes sont supprimés. Les règlements fournisseur déjà rapprochés restent.`} />;
  if (c.t === "import") return <Import s={s} onFermer={fermer} />;
  if (c.t === "rapide")
    return (
      <Carte titre="Saisie rapide" sous={`Collez les lignes d'un tableau (date, libellé, débit, crédit) : elles s'ajoutent au compte ${s.compte.banque} ${s.compte.devise}.`} onFermer={fermer}
        pied={<><button type="button" className="q-b" onClick={fermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (fermer(), s.dire("3 lignes ajoutées, 1 déjà présente ignorée"))}>Ajouter les lignes</button></>}>
        <Champ lib="Lignes" aide="Une ligne par opération. Une ligne déjà présente (même date, libellé et montant) est ignorée."><textarea rows={7} defaultValue={"14/12/2026\tCommission virement\t38,000\t\n14/12/2026\tTVA sur commission\t7,220\t\n16/12/2026\tVirement reçu Carthage Distribution\t\t9 400,000"} /></Champ>
      </Carte>
    );
  if (c.t === "regler")
    return (
      <Carte titre="Créer le règlement fournisseur" sous={`Le paiement du ${date(c.x.d)} est reporté dans Fournisseurs, prêt à être affecté aux factures.`} onFermer={fermer} teinte="var(--vert)"
        pied={<><button type="button" className="q-b" onClick={fermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (s.maj(c.x.id, (y) => ({ ...y, regle: true })), fermer(), s.dire(`Règlement de ${c.x.fournisseur} créé et rapproché`))}>Ouvrir le règlement dans Fournisseurs</button></>}>
        <dl className="zb-recap">
          <div><dt>Fournisseur reconnu dans le libellé</dt><dd>{c.x.fournisseur ?? "À choisir"}</dd></div>
          <div><dt>Montant viré</dt><dd>{montant(c.x.debit)} {s.compte.devise}</dd></div>
          <div><dt>Date, référence</dt><dd>{date(c.x.d)}, {c.x.piece || "sans pièce"}</dd></div>
          <div><dt>Banque</dt><dd>{s.compte.banque}</dd></div>
        </dl>
        <p className="q-doux">Les factures à régler de ce fournisseur sont proposées ; la retenue à la source s'ajoute au montant viré.</p>
      </Carte>
    );
  if (c.t === "changes") return <Changes s={s} onFermer={fermer} />;
  if (c.t === "convertir")
    return (
      <Carte titre="Convertir l'encaissement en dinars" sous={`${c.x.det}, ${montant(c.x.credit)} EUR le ${date(c.x.d)} : choisissez les changes qui l'ont converti.`} onFermer={fermer}
        pied={<><button type="button" className="q-b" onClick={fermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (s.maj(c.x.id, (y) => ({ ...y, converti: true })), fermer(), s.dire("Encaissement relié à 1 change"))}>Relier</button></>}>
        <ul className="zb-choix">
          <li><label><input type="checkbox" defaultChecked /> <span>Change du 20/11/2026, 40 000,000 EUR à 3,4020</span><b>136 080,000 TND</b></label></li>
        </ul>
      </Carte>
    );
  if (c.t === "compte")
    return (
      <Carte titre={c.x ? `Modifier ${c.x.banque} ${c.x.devise}` : "Nouveau compte"} onFermer={fermer}
        pied={<><button type="button" className="q-b" onClick={fermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (fermer(), s.dire(c.x ? "Compte modifié" : "Compte créé"))}>{c.x ? "Enregistrer" : "Créer le compte"}</button></>}>
        <div className="q-grille">
          <Champ lib="Banque"><input defaultValue={c.x?.banque} /></Champ>
          <Champ lib="Devise"><input defaultValue={c.x?.devise ?? "TND"} /></Champ>
          <Champ lib="Numéro de compte" large><input defaultValue={c.x?.numero} /></Champ>
          <Champ lib="Solde de départ"><input inputMode="decimal" defaultValue={c.x ? nf3.format(c.x.soldeDepart) : ""} /></Champ>
          <Champ lib="Au"><input type="date" defaultValue={c.x?.dateDepart} /></Champ>
        </div>
      </Carte>
    );
  if (c.t === "ligne")
    return (
      <Carte titre="Modifier la ligne" sous={`${c.x.lib}, ${date(c.x.d)}`} onFermer={fermer}
        pied={<><button type="button" className="q-b" onClick={fermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (fermer(), s.dire("Ligne modifiée"))}>Enregistrer</button></>}>
        <div className="q-grille">
          <Champ lib="Date d'opération"><input type="date" defaultValue={c.x.d} /></Champ>
          <Champ lib="N° de pièce"><input defaultValue={c.x.piece} /></Champ>
          <Champ lib="Libellé"><input defaultValue={c.x.lib} /></Champ>
          <Champ lib="Détails"><input defaultValue={c.x.det} /></Champ>
          <Champ lib="Débit (sort du compte)"><input inputMode="decimal" defaultValue={c.x.debit ? nf3.format(c.x.debit) : ""} /></Champ>
          <Champ lib="Crédit (entre sur le compte)"><input inputMode="decimal" defaultValue={c.x.credit ? nf3.format(c.x.credit) : ""} /></Champ>
          <Champ lib="Note" large><input defaultValue={c.x.note} /></Champ>
        </div>
      </Carte>
    );
  return null;
}

function Import({ s, onFermer }) {
  const [lu, setLu] = useState(false);
  const lignes = [
    { d: "14/12/2026", lib: "Commission virement", mt: "− 38,000", deja: false },
    { d: "14/12/2026", lib: "TVA sur commission", mt: "− 7,220", deja: false },
    { d: "16/12/2026", lib: "Virement reçu Carthage Distribution", mt: "+ 9 400,000", deja: false },
    { d: "09/12/2026", lib: "Change EUR vers TND", mt: "+ 98 745,000", deja: true },
  ];
  return (
    <Carte titre="Importer un relevé" large sous={lu ? "Vérifiez les lignes lues : celles déjà dans le compte sont ignorées." : `Déposez le relevé de ${s.compte.banque} ${s.compte.devise} (Excel, CSV ou PDF).`} onFermer={onFermer}
      pied={lu
        ? <><button type="button" className="q-b" onClick={() => setLu(false)}>Retour</button><button type="button" className="q-b is-plein" onClick={() => (onFermer(), s.dire("3 lignes importées, 1 déjà présente ignorée ; solde réel de décembre repris du relevé"))}>Importer 3 lignes</button></>
        : <><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => setLu(true)}>Lire le relevé (démo)</button></>}>
      {lu ? (
        <>
          <table className="q-table">
            <thead><tr><th scope="col">Date</th><th scope="col">Libellé</th><th scope="col" className="is-n">Montant</th><th scope="col">Import</th></tr></thead>
            <tbody>{lignes.map((l) => (
              <tr key={l.lib + l.d}><td>{l.d}</td><th scope="row">{l.lib}</th><td className="is-n">{l.mt}</td><td>{l.deja ? <span className="q-ton is-gris">Déjà présente</span> : <span className="q-ton is-vert"><Check aria-hidden="true" />Nouvelle</span>}</td></tr>
            ))}</tbody>
          </table>
          <p className="q-doux">Le relevé indique un solde de 52 361,488 TND au 31/12/2026 : il devient le solde réel de décembre.</p>
        </>
      ) : (
        <div className="q-depot"><Upload aria-hidden="true" /><p><b>Déposez le relevé ici</b> ou choisissez-le. Les soldes de fin de mois lus dans un classeur sont repris avec les lignes.</p></div>
      )}
    </Carte>
  );
}

function Changes({ s, onFermer }) {
  return (
    <Carte titre="Relier les changes" sous="Une sortie d'un compte et l'entrée de l'autre, même jour : ce sont les deux jambes d'un même change." onFermer={onFermer}
      pied={<><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (s.setMouvs((x) => x.map((y) => (y.id === "m11" ? { ...y, lie: "e4" } : y.id === "e4" ? { ...y, lie: "m11" } : y))), onFermer(), s.dire("1 change relié"))}>Relier 1 change</button></>}>
      <ul className="zb-choix">
        <li><label><input type="checkbox" defaultChecked /> <span>20/11/2026 : 40 000,000 EUR sortis de BIAT EUR, 136 080,000 TND entrés sur BIAT TND</span><b>cours réel 3,4020</b></label></li>
      </ul>
    </Carte>
  );
}

/* ---------------------------------------------------------------- 1. Le relevé */
function Releve() {
  const s = useBanque();
  const ps = s.comptesP[s.compteId];
  const [ouvert, setOuvert] = useState("2026-11");
  const dernier = ps[ps.length - 1];
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Banque", onClick: () => {} }} />
      <EnteteBanque s={s} phrase="Le compte est une feuille ; chaque mois est sa ligne de rapprochement. Cliquez un mois : ses lignes et son écart s'ouvrent dessous." />
      <div className="z1-intercalaires" role="tablist" aria-label="Comptes">
        {COMPTES.map((c) => {
          const p = s.comptesP[c.id];
          const fin = p[p.length - 1];
          const alerte = p.some((x) => x.etat === "ecart");
          return (
            <button key={c.id} type="button" role="tab" aria-selected={s.compteId === c.id} onClick={() => (s.setCompteId(c.id), setOuvert(null))}>
              <b>{c.banque} {c.devise}</b><small>{montant(fin?.calcule ?? c.soldeDepart)}{alerte && <AlertTriangle aria-label="Mois en écart" />}</small>
            </button>
          );
        })}
        <button type="button" className="z1-nouveau" onClick={() => s.setCarte({ t: "compte" })}><Plus aria-hidden="true" />Compte</button>
      </div>
      <section className="z1-feuille" aria-label={`Relevé ${s.compte.banque} ${s.compte.devise}`}>
        <header className="z1-feuille__tete">
          <Landmark aria-hidden="true" />
          <div><b>{s.compte.banque} {s.compte.devise}</b><small>N° {s.compte.numero}, départ {montant(s.compte.soldeDepart)} {s.compte.devise} au {date(s.compte.dateDepart)}</small></div>
          <Menu libelle="Actions sur le compte" items={[
            { lib: "Modifier le compte", icone: Pencil, onClick: () => s.setCarte({ t: "compte", x: s.compte }) },
            { lib: "Exporter en Excel", icone: FileSpreadsheet, onClick: () => s.dire("Compte exporté en Excel") },
            { lib: "Supprimer le compte", icone: Trash2, rouge: true, onClick: () => s.setCarte({ t: "supprCompte" }) },
          ]} />
        </header>
        <ol className="z1-mois">
          {[...ps].reverse().map((p) => {
            const o = ouvert === p.mois;
            const n = p.lignes.filter(s.visible).length;
            if ((s.filtre || s.q) && !n) return null;
            return (
              <li key={p.mois} className={`${o ? "is-ouvert" : ""} is-${p.etat}`}>
                <button type="button" className="z1-mois__ligne" aria-expanded={o} onClick={() => setOuvert(o ? null : p.mois)}>
                  <span className="z1-mois__nom"><b>{nomMois(p.mois)}</b><small>{p.lignes.length} lignes{p.revoir ? `, ${p.revoir} à revoir` : ""}</small></span>
                  <LigneRappro s={s} p={p} compte={s.compte} />
                  <Tampon p={p} devise={s.compte.devise} />
                  <ChevronDown className="z1-fleche" aria-hidden="true" />
                </button>
                {o && <MoisOuvert s={s} p={p} compte={s.compte} />}
              </li>
            );
          })}
        </ol>
        {dernier && (
          <footer className="z1-pied">
            <span>Solde calculé fin {nomMois(dernier.mois)}</span><b>{montant(dernier.calcule)} {s.compte.devise}</b>
            <span>Solde réel</span><b>{dernier.reel === null ? "à saisir" : montant(dernier.reel)}</b>
          </footer>
        )}
      </section>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Le pointage */
function Pointage() {
  const s = useBanque();
  const [ouvert, setOuvert] = useState("c1|2026-11");
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Banque", onClick: () => {} }} />
      <EnteteBanque s={s} phrase="L'année de chaque compte en douze cases : vert, le mois tombe juste ; rouge, un écart ; ambre, le solde réel manque. Cliquez une case." />
      <ul className="z2-comptes">
        {COMPTES.map((c) => {
          const ps = s.comptesP[c.id];
          const fin = ps[ps.length - 1];
          const p = ps.find((x) => x.cle === ouvert);
          return (
            <li key={c.id} className="z2-compte">
              <header>
                <div className="z2-nom"><b>{c.banque} {c.devise}</b><small>N° {c.numero}</small></div>
                <div className="z2-solde"><small>Solde calculé</small><b>{montant(fin?.calcule ?? c.soldeDepart)} <small>{c.devise}</small></b></div>
                <Menu libelle={`Actions sur ${c.banque} ${c.devise}`} items={[
                  { lib: "Modifier le compte", icone: Pencil, onClick: () => s.setCarte({ t: "compte", x: c }) },
                  { lib: "Importer un relevé", icone: Upload, onClick: () => (s.setCompteId(c.id), s.setCarte({ t: "import" })) },
                  { lib: "Supprimer le compte", icone: Trash2, rouge: true, onClick: () => (s.setCompteId(c.id), s.setCarte({ t: "supprCompte" })) },
                ]} />
              </header>
              <ol className="z2-annee" aria-label={`Mois de 2026, ${c.banque} ${c.devise}`}>
                {COURT.map((nom, i) => {
                  const mo = `2026-${String(i + 1).padStart(2, "0")}`;
                  const x = ps.find((y) => y.mois === mo);
                  if (!x) return <li key={mo} className="is-rien"><span>{nom}</span><small>–</small></li>;
                  const o = ouvert === x.cle;
                  return (
                    <li key={mo} className={`is-${x.etat} ${o ? "is-choisi" : ""}`}>
                      <button type="button" aria-expanded={o} aria-label={`${nomMois(mo)} : ${ETAT[x.etat].lib}`} onClick={() => setOuvert(o ? null : x.cle)}>
                        <span>{nom}</span><small>{x.etat === "ok" ? <Check aria-hidden="true" /> : x.etat === "ecart" ? montant(x.ecart) : "à saisir"}</small>
                      </button>
                    </li>
                  );
                })}
              </ol>
              {p && (
                <div className="z2-pointage">
                  <h3>Pointage de {nomMois(p.mois)}</h3>
                  <div className="z2-balance">
                    <div className="z2-calcul">
                      <span>Le calcul</span>
                      <dl>
                        <div><dt>Départ</dt><dd>{montant(p.ouverture)}</dd></div>
                        <div><dt>+ entrées</dt><dd>{montant(p.credit)}</dd></div>
                        <div><dt>− sorties</dt><dd>{montant(p.debit)}</dd></div>
                        <div className="is-total"><dt>= solde calculé</dt><dd>{montant(p.calcule)}</dd></div>
                      </dl>
                    </div>
                    <div className="z2-verdict"><Tampon p={p} devise={c.devise} /></div>
                    <div className="z2-banque">
                      <span>La banque</span>
                      <SoldeReel key={`${p.cle}-${p.reel}`} s={s} p={p} compte={c} grand />
                      {p.enCours.length > 0 && <small>Théorique, en cours comprises : {montant(p.theorique)}</small>}
                    </div>
                  </div>
                  <MoisOuvert s={s} p={p} compte={c} sansLigne />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 3. La corbeille */
function Corbeille() {
  const s = useBanque();
  const [faits, setFaits] = useState([]);
  const [ouvert, setOuvert] = useState(null);
  const fait = (id, texte) => (setFaits((x) => [...x, id]), setOuvert(null), s.dire(texte));
  const cpt = (id) => COMPTES.find((c) => c.id === id);
  const tous = Object.values(s.comptesP).flat();
  const piles = [
    {
      k: "rapprocher", titre: "Paiements à rapprocher", aide: "Un virement à un fournisseur sans règlement en face.",
      items: s.mouvs.filter((x) => x.type === "paiement_fournisseur" && !x.regle).map((x) => ({
        id: x.id, titre: `${x.det}`, sous: `${date(x.d)}, ${cpt(x.c).banque} ${cpt(x.c).devise}, ${x.piece}`, mt: `${montant(x.debit)} ${cpt(x.c).devise}`,
        corps: (
          <>
            <p>Le règlement est créé dans Fournisseurs avec ce montant, cette date et cette référence ; vous l'affectez ensuite aux factures de {x.fournisseur}.</p>
            <div className="z3-gestes"><button type="button" className="q-b is-petit is-plein" onClick={() => (s.maj(x.id, (y) => ({ ...y, regle: true })), fait(x.id, `Règlement de ${x.fournisseur} créé et rapproché`))}><Link2 aria-hidden="true" />Créer le règlement</button></div>
          </>
        ),
      })),
    },
    {
      k: "changes", titre: "Changes à relier", aide: "Une sortie en devise et une entrée en dinars le même jour.",
      items: s.mouvs.filter((x) => x.type === "change" && !x.lie && x.c === "c1").map((x) => ({
        id: x.id, titre: "40 000,000 EUR → 136 080,000 TND", sous: `${date(x.d)}, BIAT EUR vers BIAT TND`, mt: "cours 3,4020",
        corps: <div className="z3-gestes"><button type="button" className="q-b is-petit is-plein" onClick={() => (s.setMouvs((m2) => m2.map((y) => (y.id === "m11" ? { ...y, lie: "e4" } : y.id === "e4" ? { ...y, lie: "m11" } : y))), fait(x.id, "Change relié"))}><ArrowLeftRight aria-hidden="true" />Relier les deux lignes</button></div>,
      })),
    },
    {
      k: "convertir", titre: "Encaissements en devise", aide: "À relier au suivi client devise et aux changes qui les ont convertis.",
      items: s.mouvs.filter((x) => x.type === "encaissement_client" && x.converti === false).map((x) => ({
        id: x.id, titre: x.det, sous: `${date(x.d)}, ${cpt(x.c).banque} ${cpt(x.c).devise}, ${x.piece}`, mt: `${montant(x.credit)} ${cpt(x.c).devise}`,
        corps: (
          <div className="z3-gestes">
            <button type="button" className="q-b is-petit" onClick={() => s.dire("Suivi client devise : fiche d'Oliva Iberica SL ouverte")}><Link2 aria-hidden="true" />Relier au suivi client</button>
            <button type="button" className="q-b is-petit is-plein" onClick={() => (s.maj(x.id, (y) => ({ ...y, converti: true })), fait(x.id, "Encaissement relié au change du 20/11"))}><ArrowLeftRight aria-hidden="true" />Relier au change du 20/11</button>
          </div>
        ),
      })),
    },
    {
      k: "saisir", titre: "Soldes réels à saisir", aide: "Le solde de fin de mois lu sur le relevé de la banque.",
      items: tous.filter((p) => p.etat === "saisir").map((p) => {
        const c = cpt(p.cle.split("|")[0]);
        return { id: p.cle, titre: `${c.banque} ${c.devise}, ${nomMois(p.mois)}`, sous: `Solde calculé ${montant(p.calcule)}`, mt: "", ouvertParDefaut: true,
          corps: <SoldeReel key={`${p.cle}-${p.reel}`} s={s} p={p} compte={c} /> };
      }),
    },
    {
      k: "ecarts", titre: "Écarts à expliquer", aide: "Le relevé et le calcul ne tombent pas juste.",
      items: tous.filter((p) => p.etat === "ecart").map((p) => {
        const c = cpt(p.cle.split("|")[0]);
        return { id: p.cle, titre: `${c.banque} ${c.devise}, ${nomMois(p.mois)}`, sous: `Calculé ${montant(p.calcule)}, réel ${montant(p.reel)}`, mt: `${montant(p.ecart)} ${c.devise}`, rouge: true,
          corps: <MoisOuvert s={s} p={p} compte={c} /> };
      }),
    },
    {
      k: "revoir", titre: "Lignes à revoir", aide: "Marquées par l'équipe, avec leur note.",
      items: s.mouvs.filter((x) => x.revoir).map((x) => ({
        id: x.id, titre: `${x.lib}${x.det ? `, ${x.det}` : ""}`, sous: `${date(x.d)}, ${cpt(x.c).banque} ${cpt(x.c).devise}`, mt: `${montant(x.credit || x.debit)} ${cpt(x.c).devise}`,
        corps: (
          <>
            {x.note && <p className="z3-note">« {x.note} »</p>}
            <div className="z3-gestes">
              <button type="button" className="q-b is-petit" onClick={() => s.setCarte({ t: "ligne", x })}><Pencil aria-hidden="true" />Corriger la ligne</button>
              <button type="button" className="q-b is-petit is-plein" onClick={() => (s.maj(x.id, (y) => ({ ...y, revoir: false })), fait(x.id, "Ligne revue"))}><Check aria-hidden="true" />C'est revu</button>
            </div>
          </>
        ),
      })),
    },
  ].map((p) => ({ ...p, items: p.items.filter((i) => !faits.includes(i.id) && sansAccents(`${i.titre} ${i.sous}`).includes(sansAccents(s.q))) }));
  const reste = piles.reduce((t, p) => t + p.items.length, 0);
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Banque", onClick: () => {} }} />
      <EnteteBanque s={s} sansFiltres phrase="Tout ce qui attend un geste, rangé par geste. Chaque chose se règle là où elle est ; le relevé complet reste dessous." />
      {reste === 0 ? <p className="z3-fini"><Check aria-hidden="true" />Rien n'attend : tous les comptes tombent juste.</p> : (
        <div className="z3-piles">
          {piles.filter((p) => p.items.length).map((p) => (
            <section key={p.k} className="z3-pile" aria-labelledby={`z3-${p.k}`}>
              <h2 id={`z3-${p.k}`}>{p.titre} <small>{p.items.length}</small></h2>
              <p className="z3-aide">{p.aide}</p>
              <ul>
                {p.items.map((i) => {
                  const o = ouvert === i.id || (i.ouvertParDefaut && ouvert !== `-${i.id}`);
                  return (
                    <li key={i.id} className={o ? "is-ouvert" : ""}>
                      <button type="button" className="z3-item" aria-expanded={o} onClick={() => setOuvert(o ? (i.ouvertParDefaut ? `-${i.id}` : null) : i.id)}>
                        <span><b>{i.titre}</b><small>{i.sous}</small></span>
                        {i.mt && <span className={`z3-mt ${i.rouge ? "is-rouge" : ""}`}>{i.mt}</span>}
                        <ChevronDown aria-hidden="true" />
                      </button>
                      {o && <div className="z3-corps">{i.corps}</div>}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      <details className="z3-releve">
        <summary><Wallet aria-hidden="true" />Le relevé complet des trois comptes</summary>
        {COMPTES.map((c) => (
          <section key={c.id} className="z3-compte" aria-label={`${c.banque} ${c.devise}`}>
            <h3>{c.banque} {c.devise}</h3>
            {[...s.comptesP[c.id]].reverse().map((p) => (
              <div key={p.mois} className="z3-moisligne"><b>{nomMois(p.mois)}</b><LigneRappro s={s} p={p} compte={c} /><Tampon p={p} devise={c.devise} /></div>
            ))}
          </section>
        ))}
      </details>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Écran : les sociétés */
function Societes() {
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState(null);
  const traiter = SOCIETES.filter((x) => x.rapprocher || x.ecart || x.saisir);
  const liste = SOCIETES.filter((x) => (!filtre || (filtre === "traiter" ? traiter.includes(x) : filtre === "jour" ? x.comptes && !traiter.includes(x) : !x.comptes)) && sansAccents(`${x.nom} ${x.code}`).includes(sansAccents(q)));
  const f = (k) => () => setFiltre(filtre === k ? null : k);
  return (
    <main className="q-page">
      <Coin />
      <Entete titre="Banque" phrase="Les sociétés dont vous suivez les comptes. Celles qui ont du travail passent devant."
        totaux={[
          { n: traiter.length, lib: "à traiter", alerte: true, actif: filtre === "traiter", onClick: f("traiter") },
          { n: SOCIETES.filter((x) => x.comptes && !traiter.includes(x)).length, lib: "à jour", actif: filtre === "jour", onClick: f("jour") },
          { n: SOCIETES.filter((x) => !x.comptes).length, lib: "sans compte", actif: filtre === "sans", onClick: f("sans") },
        ]}
        outils={<label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher une société</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société, code ou RNE" /></label>}
      />
      <ul className="z0-societes">
        {[...liste].sort((a, b) => (b.rapprocher + b.ecart + b.saisir) - (a.rapprocher + a.ecart + a.saisir)).map((x) => (
          <li key={x.id}>
            <a href="?d=1">
              <span className="z0-code">{x.code}</span><b>{x.nom}</b>
              <small>{x.comptes || "Aucun compte bancaire"}</small>
              {x.mois.length > 0 && (
                <ol className="z0-annee" aria-label="Mois de 2026">
                  {x.mois.map((e, i) => <li key={COURT[i]} className={e ? `is-${e}` : ""} title={`${MOIS[i]} : ${e ? ETAT[e].lib : "aucune ligne"}`}><span>{COURT[i][0].toUpperCase()}</span></li>)}
                </ol>
              )}
              <span className="z0-etat">
                {x.rapprocher > 0 && <span className="q-ton is-ambre">{x.rapprocher} à rapprocher</span>}
                {x.ecart > 0 && <span className="q-ton is-rouge">{x.ecart} mois en écart</span>}
                {x.saisir > 0 && <span className="q-ton is-gris">{x.saisir} solde{x.saisir > 1 ? "s" : ""} à saisir</span>}
                {x.comptes && !(x.rapprocher || x.ecart || x.saisir) && <span className="q-ton is-vert"><Check aria-hidden="true" />À jour</span>}
              </span>
            </a>
          </li>
        ))}
        {!liste.length && <li className="q-vide">Aucune société ne correspond.</li>}
      </ul>
    </main>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.y-reste { flex:1; }
.lc-b b { padding:0 6px; border-radius:99px; background:var(--tapis-3); font-size:12px; }
.zb-marques { display:inline-flex; flex-wrap:wrap; gap:4px; }
.zb-geste { border:0; cursor:pointer; }
.zb-geste:hover { text-decoration:underline; text-underline-offset:2px; }
.zb-lignes { font-size:13.5px; }
.zb-lignes th, .zb-lignes td { padding:6px 8px; }
.zb-lignes tbody th { font-weight:500; white-space:normal; min-width:220px; }
.zb-lignes tr.is-suite td, .zb-lignes tr.is-suite th { border-top:0; color:var(--gris); }
.zb-lignes tr.is-revoir { background:#FFF8E6; }
.zb-lib { display:grid; } .zb-lib small { color:var(--gris); }
.zb-note { display:block; color:var(--ambre); font-weight:600; }
.zb-piece { color:var(--gris); }
.zb-solde { color:var(--gris); }
.zb-menu { width:40px; padding:0 !important; }
.zb-rien { padding:16px 4px; }
.zb-rappro { display:grid; grid-template-columns:repeat(6, minmax(0, 1fr)); gap:8px; min-width:0; margin:0; }
.zb-rappro > div { display:grid; gap:1px; min-width:0; }
.zb-rappro dt { color:var(--gris); font-size:12px; font-weight:600; }
.zb-rappro dd { margin:0; font-variant-numeric:tabular-nums; font-weight:600; white-space:nowrap; }
.zb-rappro .is-fort dd { font-weight:800; }
.zb-rappro .is-rouge dd { color:var(--rouge); font-weight:800; }
.zb-vide { color:var(--ambre); }
.zb-tampon { display:inline-flex; align-items:center; gap:5px; padding:3px 10px; border:2px solid currentColor; border-radius:6px; font:800 16px/1.1 var(--titre); letter-spacing:.02em; white-space:nowrap; transform:rotate(-2deg); }
.zb-tampon svg { width:15px; height:15px; }
.zb-tampon.is-vert { color:var(--vert); } .zb-tampon.is-rouge { color:var(--rouge); } .zb-tampon.is-ambre { color:var(--ambre); }
.zb-mois { display:grid; gap:14px; padding:6px 18px 18px; }
.zb-mois__tete { display:flex; flex-wrap:wrap; align-items:end; gap:10px; }
.zb-reel { display:grid; gap:4px; }
.zb-reel > span:first-child { color:var(--gris); font-size:12.5px; font-weight:700; }
.zb-reel__champ { display:inline-flex; align-items:center; gap:6px; }
.zb-reel input { width:170px; height:38px; padding:0 10px; border:1px solid var(--ligne); border-radius:9px; text-align:right; font-variant-numeric:tabular-nums; }
.zb-reel input:placeholder-shown { border-color:var(--kraft-2); background:var(--ambre-pale); }
.zb-reel input:focus { border-color:var(--encre); outline:2px solid var(--bleu-pale); }
.zb-reel small { color:var(--gris); }
.zb-reel.is-grand input { width:100%; height:48px; font:800 26px var(--titre); }
.zb-expl { display:grid; grid-template-columns:repeat(auto-fit, minmax(300px, 1fr)); gap:12px; }
.zb-pistes, .zb-encours { padding:12px 14px; border-radius:12px; background:var(--pale); }
.zb-pistes { background:var(--rouge-pale); }
.zb-pistes h4, .zb-encours h4 { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 8px; margin:0 0 6px; font-size:14.5px; }
.zb-pistes h4 { color:var(--rouge); } .zb-pistes h4 svg { width:16px; height:16px; align-self:center; }
.zb-encours h4 small { color:var(--gris); font-weight:500; font-size:12.5px; }
.zb-pistes ol { margin:0; padding-left:20px; font-size:14px; } .zb-pistes li + li { margin-top:4px; }
.zb-encours ul { display:grid; gap:2px; margin:0 0 8px; padding:0; list-style:none; }
.zb-encours li { display:grid; grid-template-columns:minmax(0, 1fr) auto 36px; align-items:center; gap:10px; font-size:14px; }
.zb-encours li b { font-variant-numeric:tabular-nums; }
.zb-theo { margin:8px 0 0; font-size:14px; color:var(--gris); } .zb-theo b { color:var(--encre); font-variant-numeric:tabular-nums; }
.zb-ajout { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
.zb-ajout > input { height:34px; min-width:0; flex:1 1 200px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; }
.zb-ajout .zb-ajout__mt { flex:0 1 130px; text-align:right; }
.zb-ajout .q-choix { padding:2px; } .zb-ajout .q-choix > button { height:28px; padding:0 10px; font-size:13px; }
.zb-nouvelle { display:grid; gap:12px; padding:14px; border:2px dashed var(--ligne); border-radius:12px; }
.zb-nouvelle h4 { margin:0; font:800 20px var(--titre); }
.zb-nouvelle__champs { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px 12px; }
.zb-nouvelle__pied { display:flex; justify-content:flex-end; gap:8px; }
.zb-nouvelle .q-choix > button { height:30px; font-size:13px; }
.zb-recap { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px 16px; margin:0; }
.zb-recap dt { color:var(--gris); font-size:13px; } .zb-recap dd { margin:0; font-weight:700; font-variant-numeric:tabular-nums; }
.zb-choix { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.zb-choix label { display:grid; grid-template-columns:auto minmax(0, 1fr) auto; align-items:center; gap:10px; padding:10px 12px; border:1px solid var(--filet); border-radius:10px; }
.zb-choix input { width:18px; height:18px; accent-color:var(--encre); }
.zb-choix b { font-variant-numeric:tabular-nums; }
/* 1. le relevé */
.z1-intercalaires { display:flex; flex-wrap:wrap; align-items:end; gap:4px; margin-top:22px; padding-left:18px; }
.z1-intercalaires > button { display:grid; justify-items:start; gap:0; min-width:150px; padding:9px 16px 8px; border:0; border-radius:12px 12px 0 0; background:var(--tapis-3); color:var(--doux); text-align:left; }
.z1-intercalaires > button b { font:800 20px/1.1 var(--titre); }
.z1-intercalaires > button small { display:inline-flex; align-items:center; gap:5px; font-variant-numeric:tabular-nums; }
.z1-intercalaires > button small svg { width:14px; height:14px; color:#F08A7E; }
.z1-intercalaires > button[aria-selected="true"] { padding-bottom:12px; background:var(--carte); color:var(--encre); }
.z1-intercalaires > button[aria-selected="true"] small svg { color:var(--rouge); }
.z1-intercalaires > .z1-nouveau { min-width:0; display:inline-flex; align-items:center; gap:6px; align-self:center; background:none; border:1px dashed var(--trait); border-radius:10px; padding:8px 12px; color:var(--doux); font-weight:600; }
.z1-feuille { border-radius:6px 18px 18px 18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.z1-feuille__tete { display:flex; align-items:center; gap:12px; padding:16px 18px; border-bottom:1px solid var(--filet); }
.z1-feuille__tete > svg { width:26px; height:26px; color:var(--kraft-2); }
.z1-feuille__tete > div { display:grid; flex:1; min-width:0; }
.z1-feuille__tete b { font:800 26px/1 var(--titre); }
.z1-feuille__tete small { color:var(--gris); }
.z1-mois { margin:0; padding:0; list-style:none; }
.z1-mois > li { border-bottom:1px solid var(--filet); border-left:5px solid transparent; }
.z1-mois > li.is-ecart { border-left-color:var(--rouge); } .z1-mois > li.is-saisir { border-left-color:var(--kraft); }
.z1-mois > li.is-ouvert { background:linear-gradient(var(--pale), var(--carte) 120px); }
.z1-mois__ligne { display:grid; grid-template-columns:170px minmax(0, 1fr) 200px 22px; align-items:center; gap:18px; width:100%; padding:14px 18px; border:0; background:none; text-align:left; }
.z1-mois__ligne:hover .z1-mois__nom b { text-decoration:underline; text-underline-offset:4px; }
.z1-mois__nom { display:grid; }
.z1-mois__nom b { font:800 24px/1 var(--titre); text-transform:capitalize; }
.z1-mois__nom small { color:var(--gris); }
.z1-mois__ligne .zb-tampon { justify-self:end; }
.z1-fleche { color:var(--gris); transition:transform .2s var(--courbe); }
.is-ouvert .z1-fleche { transform:rotate(180deg); }
.z1-pied { display:grid; grid-template-columns:auto auto 1fr auto auto; align-items:baseline; gap:4px 14px; padding:14px 18px; border-top:2px solid var(--encre); border-radius:0 0 18px 18px; }
.z1-pied span { color:var(--gris); font-size:14px; }
.z1-pied b { font:800 24px var(--titre); font-variant-numeric:tabular-nums; }
.z1-pied span:nth-of-type(2) { grid-column:4; }
/* 2. le pointage */
.z2-comptes { display:grid; gap:14px; margin:22px 0 0; padding:0; list-style:none; }
.z2-compte { border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.z2-compte > header { display:flex; align-items:center; gap:18px; padding:16px 18px 10px; }
.z2-nom { display:grid; flex:1; min-width:0; } .z2-nom b { font:800 28px/1 var(--titre); } .z2-nom small { color:var(--gris); }
.z2-solde { display:grid; justify-items:end; } .z2-solde > small { color:var(--gris); font-size:12.5px; }
.z2-solde b { font:800 30px/1 var(--titre); font-variant-numeric:tabular-nums; } .z2-solde b small { font-size:.55em; color:var(--gris); }
.z2-annee { display:grid; grid-template-columns:repeat(12, minmax(0, 1fr)); gap:4px; margin:0; padding:0 18px 16px; list-style:none; }
.z2-annee li > button, .z2-annee li.is-rien { display:grid; justify-items:center; gap:2px; width:100%; min-height:58px; padding:7px 2px; border:0; border-radius:9px; background:var(--pale); color:var(--gris); }
.z2-annee li span { font-weight:700; font-size:13px; text-transform:capitalize; }
.z2-annee li small { display:flex; align-items:center; min-height:18px; font-size:11.5px; font-variant-numeric:tabular-nums; }
.z2-annee li small svg { width:16px; height:16px; }
.z2-annee li.is-rien { opacity:.55; }
.z2-annee li.is-ok > button { background:var(--vert-pale); color:var(--vert); }
.z2-annee li.is-ecart > button { background:var(--rouge-pale); color:var(--rouge); }
.z2-annee li.is-saisir > button { background:var(--ambre-pale); color:var(--ambre); }
.z2-annee li.is-choisi > button { box-shadow:inset 0 0 0 2px var(--encre); }
.z2-annee li.is-choisi { position:relative; }
.z2-annee li.is-choisi::after { content:""; position:absolute; left:50%; bottom:-14px; width:14px; height:14px; background:var(--pale); transform:translateX(-50%) rotate(45deg); }
.z2-pointage { display:grid; gap:12px; margin:0 10px 10px; padding:16px 8px 4px; border-radius:14px; background:var(--pale); }
.z2-pointage h3 { margin:0 10px; font:800 24px var(--titre); }
.z2-pointage .zb-mois { padding:0 10px 10px; }
.z2-pointage .q-table thead th { background:var(--pale); }
.z2-balance { display:grid; grid-template-columns:minmax(0, 1fr) auto minmax(0, 1fr); align-items:center; gap:18px; margin:0 10px; }
.z2-calcul, .z2-banque { display:grid; gap:8px; align-content:start; padding:14px 16px; border-radius:12px; background:var(--carte); }
.z2-calcul > span, .z2-banque > span { font:800 18px var(--titre); color:var(--gris); }
.z2-calcul dl { display:grid; gap:3px; margin:0; }
.z2-calcul dl > div { display:flex; justify-content:space-between; gap:10px; font-variant-numeric:tabular-nums; }
.z2-calcul dt { color:var(--gris); } .z2-calcul dd { margin:0; font-weight:600; }
.z2-calcul .is-total { margin-top:4px; padding-top:6px; border-top:2px solid var(--encre); } .z2-calcul .is-total dd { font:800 22px var(--titre); }
.z2-banque > small { color:var(--gris); }
.z2-verdict .zb-tampon { font-size:22px; padding:6px 14px; }
/* 3. la corbeille */
.z3-piles { display:grid; grid-template-columns:repeat(auto-fill, minmax(380px, 1fr)); align-items:start; gap:16px; margin-top:22px; }
.z3-pile { padding:16px 16px 12px; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.z3-pile:has(.is-ouvert .zb-mois) { grid-column:1 / -1; }
.z3-pile h2 { margin:0; font:800 26px/1 var(--titre); } .z3-pile h2 small { color:var(--gris); font-size:.7em; }
.z3-aide { margin:4px 0 10px; color:var(--gris); font-size:14px; }
.z3-pile ul { display:grid; gap:6px; margin:0; padding:0; list-style:none; }
.z3-pile li { border:1px solid var(--filet); border-radius:12px; }
.z3-pile li.is-ouvert { border-color:var(--ligne); background:var(--pale); }
.z3-item { display:grid; grid-template-columns:minmax(0, 1fr) auto 20px; align-items:center; gap:10px; width:100%; padding:10px 12px; border:0; background:none; text-align:left; }
.z3-item > span:first-child { display:grid; min-width:0; } .z3-item small { color:var(--gris); font-size:13px; }
.z3-item > svg { color:var(--gris); transition:transform .2s var(--courbe); } .is-ouvert > .z3-item > svg { transform:rotate(180deg); }
.z3-mt { font-weight:700; font-variant-numeric:tabular-nums; white-space:nowrap; }
.z3-corps { display:grid; gap:10px; padding:0 12px 12px; font-size:14px; }
.z3-corps p { margin:0; }
.z3-corps .zb-mois { padding:0; } .z3-corps .q-table thead th { background:var(--pale); }
.z3-note { color:var(--ambre); font-weight:600; }
.z3-gestes { display:flex; flex-wrap:wrap; gap:8px; }
.z3-fini { display:flex; align-items:center; gap:10px; margin-top:26px; padding:22px; border-radius:16px; background:var(--carte); color:var(--vert); font:800 24px var(--titre); }
.z3-releve { margin-top:22px; border-radius:18px; background:var(--tapis-2); }
.z3-releve > summary { display:flex; align-items:center; gap:10px; padding:16px 18px; color:var(--clair); font:800 22px var(--titre); cursor:pointer; }
.z3-compte { margin:0 12px 12px; padding:12px 16px; border-radius:14px; background:var(--carte); color:var(--encre); }
.z3-compte h3 { margin:0 0 6px; font:800 22px var(--titre); }
.z3-moisligne { display:grid; grid-template-columns:150px minmax(0, 1fr) 190px; align-items:center; gap:14px; padding:8px 0; border-top:1px solid var(--filet); }
.z3-moisligne > b { text-transform:capitalize; }
.z3-moisligne .zb-tampon { justify-self:end; }
/* sociétés */
.z0-societes { display:grid; grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); gap:14px; margin:22px 0 0; padding:0; list-style:none; }
.z0-societes a { display:grid; gap:6px; height:100%; padding:16px 20px; border-left:7px solid var(--kraft); border-radius:16px; background:var(--carte); color:var(--encre); text-decoration:none; }
.z0-societes a:hover b { text-decoration:underline; text-underline-offset:3px; }
.z0-code { color:var(--gris); font:800 22px/1 var(--titre); }
.z0-societes b { font-size:17px; } .z0-societes a > small { color:var(--gris); }
.z0-annee { display:grid; grid-template-columns:repeat(12, minmax(0, 1fr)); gap:3px; margin:4px 0 0; padding:0; list-style:none; }
.z0-annee li { display:grid; height:26px; place-items:center; border-radius:5px; background:var(--pale); color:var(--gris); font-size:11px; font-weight:700; }
.z0-annee li.is-ok { background:var(--vert-pale); color:var(--vert); } .z0-annee li.is-ecart { background:var(--rouge); color:#fff; } .z0-annee li.is-saisir { background:var(--ambre-pale); color:var(--ambre); }
.z0-etat { display:flex; flex-wrap:wrap; gap:5px; }
@media (max-width: 1100px) {
  .z1-mois__ligne { grid-template-columns:minmax(0, 1fr) auto 22px; }
  .z1-mois__ligne .zb-rappro { grid-column:1 / -1; grid-row:2; grid-template-columns:repeat(3, minmax(0, 1fr)); }
  .zb-nouvelle__champs { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .z2-annee { grid-template-columns:repeat(6, minmax(0, 1fr)); }
  .z2-annee li.is-choisi::after { display:none; }
  .z3-moisligne { grid-template-columns:minmax(0, 1fr) auto; } .z3-moisligne .zb-rappro { grid-column:1 / -1; grid-row:2; grid-template-columns:repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 767px) {
  .z1-intercalaires { padding-left:0; } .z1-intercalaires > button { min-width:0; flex:1 1 30%; padding:8px 10px; } .z1-intercalaires > button b { font-size:17px; }
  .z1-mois__ligne { padding:12px; gap:10px; } .z1-mois__ligne .zb-rappro { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .zb-mois { padding:4px 10px 14px; }
  .zb-nouvelle__champs { grid-template-columns:minmax(0, 1fr); }
  .z1-pied { grid-template-columns:auto 1fr; } .z1-pied span:nth-of-type(2) { grid-column:1; }
  .z2-compte > header { flex-wrap:wrap; } .z2-solde { justify-items:start; }
  .z2-annee { grid-template-columns:repeat(4, minmax(0, 1fr)); }
  .z2-balance { grid-template-columns:minmax(0, 1fr); } .z2-verdict { justify-self:center; }
  .z3-piles { grid-template-columns:minmax(0, 1fr); }
  .zb-lignes thead { display:none; }
  .zb-lignes, .zb-lignes tbody { display:block; }
  .zb-lignes tr { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr) 40px; grid-template-areas:"lib lib menu" "date type type" "deb cre cre" "marq marq marq"; gap:2px 8px; padding:8px 0; border-bottom:1px solid var(--filet); }
  .zb-lignes tr > * { padding:0 !important; border:0 !important; white-space:normal; }
  .zb-lignes tbody th { grid-area:lib; min-width:0; font-weight:600; }
  .zb-lignes td:nth-child(1) { grid-area:date; } .zb-lignes td:nth-child(3) { display:none; } .zb-lignes td:nth-child(4) { grid-area:type; justify-self:end; }
  .zb-lignes td:nth-child(5) { grid-area:deb; text-align:left; } .zb-lignes td:nth-child(6) { grid-area:cre; text-align:left; } .zb-lignes td:nth-child(7) { display:none; }
  .zb-lignes td:nth-child(5)::before { content:"Débit "; color:var(--gris); font-size:12px; } .zb-lignes td:nth-child(6)::before { content:"Crédit "; color:var(--gris); font-size:12px; }
  .zb-lignes td:nth-child(8) { grid-area:marq; } .zb-lignes td:nth-child(9) { grid-area:menu; }
  .zb-lignes tr.is-suite td:nth-child(1) { display:none; }
  .zb-mois .q-defile { overflow:visible; }
  .zb-recap { grid-template-columns:minmax(0, 1fr); }
}
@media (prefers-reduced-motion: reduce) { .z1-fleche, .z3-item > svg { transition:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [{ id: "0", lib: "Sociétés" }, { id: "1", lib: "1 · Le relevé" }, { id: "2", lib: "2 · Le pointage" }, { id: "3", lib: "3 · La corbeille" }];
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => (d === "0" ? <Societes /> : d === "1" ? <Releve key="1" /> : d === "2" ? <Pointage key="2" /> : <Corbeille key="3" />)} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
