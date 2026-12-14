// Maquette (non livrée) : le Suivi client devise refait de zéro sur la table (tapis encre, feuilles blanches, Big Shoulders Display et
// Familjen Grotesk), avec l'en-tête « ligne de compte ». Rien de l'ancien écran : ni registre à colonnes, ni volet latéral, ni fiche (sheet)
// de saisie, ni fenêtre d'import ou de reprise du stock ; tout s'ouvre à l'endroit cliqué.
// On garde seulement ce qui existe (src/store/suiviDevise.ts, src/lib/suiviDeviseListe.ts, server/mappers.js) :
//   - réservé à l'équipe du cabinet ; une société, puis une fiche par client, exercice et devise (report d'ouverture et note) ;
//   - factures (n°, date, mode de paiement, produit, tonnes, prix unitaire, montant) ; une facture « par lettre de crédit » appartient à un lot ;
//   - lot : libellé, incoterm, type d'écart (aucun, charges de transport, avoir) et valeur de référence ; écart = tonnes × (PU − référence) ;
//   - mouvements : charge de transport, avoir, règlement ; un règlement peut venir du Suivi bancaire et se répartit sur les factures ;
//   - solde = ventes par virement − (report + écarts des lots + charges + avoirs + règlements) ; positif : le client doit, négatif : en sa faveur ;
//   - les devises ne s'additionnent jamais ; reprise des ventes du stock (avec l'achat, pour la marge en même devise) ; import Excel
//     de factures (ajoutées, jamais remplacées) ; export Excel du relevé.
//   1. Le relevé : la fiche est le relevé de compte du client, ligne à ligne avec son solde courant ; une ligne s'ouvre dessous.
//   2. Les factures à encaisser : ce qui reste dû facture par facture ; un règlement non réparti se répartit sur place.
//   3. Les lots : la fiche rangée en chemises (virements, chaque lettre de crédit avec son écart, règlements, charges et avoirs),
//      le calcul du solde déroulé à côté comme un ruban de caisse.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Banknote, Check, ChevronDown, Download, FileSpreadsheet, Landmark, Package, Pencil, Plus, Search, Split, Trash2, Truck, Upload,
} from "lucide-react";
import { Coin, Demo, Entete, Menu, sansAccents, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r2 = (n) => Math.round(n * 100) / 100;
const mt = (n) => nf2.format(n);
const lire = (t) => { const n = Number(String(t).replace(/[\s  ]/g, "").replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
const date = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "–");
const AUJOURDHUI = "2026-12-14";
const jours = (d) => Math.round((Date.parse(AUJOURDHUI) - Date.parse(d)) / 86400000);
const TOL = 0.01;
const SOCIETE = "Oléa Export";

const FICHE = { id: "s1", client: "Aceites del Sur", devise: "EUR", exercice: 2026, ouverture: { montant: 1850, note: "Avoir reporté du 31/12/2025" } };
const LOTS = [
  { id: "l1", libelle: "LC 0457", banque: "Banco Sabadell", incoterm: "CFR Valence", type: "charges_trans_av", valeurReference: 3880 },
];
const TYPE_LOT = { aucun: "sans écart (EX WORK)", charges_trans_av: "écart en charges de transport", avoir: "écart en avoir" };
const FACTURES = [
  { id: "f1", n: "F26-031", date: "2026-02-12", mode: "Virement", produit: "Huile d'olive vierge extra", qte: 22, pu: 4150, lot: null, achat: { num: "A-0112", montant: 79860, devise: "EUR" } },
  { id: "f2", n: "F26-044", date: "2026-04-03", mode: "Virement", produit: "Huile d'olive vierge extra", qte: 18, pu: 4080, lot: null },
  { id: "f3", n: "F26-058", date: "2026-06-20", mode: "Lettre de crédit", produit: "Huile d'olive vierge", qte: 24, pu: 3950, lot: "l1" },
  { id: "f4", n: "F26-059", date: "2026-06-22", mode: "Lettre de crédit", produit: "Huile d'olive vierge", qte: 24, pu: 3950, lot: "l1" },
  { id: "f5", n: "F26-077", date: "2026-10-14", mode: "Virement", produit: "Huile d'olive bio", qte: 12, pu: 4300, lot: null, stock: true, achat: { num: "A-0388", montant: 47400, devise: "EUR" } },
];
const MOUVEMENTS = [
  { id: "m1", type: "reglement", date: "2026-03-05", libelle: "Virement reçu", montant: 91300, banque: { date: "2026-03-06", lib: "VIR SEPA ACEITES DEL SUR" }, aff: [{ f: "f1", m: 91300 }] },
  { id: "m2", type: "charge_transport", date: "2026-04-10", libelle: "Fret maritime refacturé", montant: 1240 },
  { id: "m3", type: "reglement", date: "2026-04-28", libelle: "Virement reçu", montant: 50000, banque: { date: "2026-04-29", lib: "VIR SEPA ACEITES DEL SUR 0428" }, aff: [{ f: "f2", m: 50000 }] },
  { id: "m4", type: "avoir", date: "2026-09-30", libelle: "Avoir qualité, acidité hors contrat", montant: 2100 },
  { id: "m5", type: "reglement", date: "2026-11-02", libelle: "Virement reçu", montant: 30000, banque: { date: "2026-11-03", lib: "VIR SEPA ACEITES DEL SUR 2611" }, aff: [] },
];
const TYPE_MVT = { reglement: "Règlement", charge_transport: "Charge de transport", avoir: "Avoir" };
const PIECE_MVT = { reglement: "Règlement", charge_transport: "Charge", avoir: "Avoir" };
const STOCK = [{ id: "st1", n: "F26-083", date: "2026-11-20", produit: "Huile d'olive vierge extra", qte: 9, pu: 4400, achat: { num: "A-0415", montant: 35100, devise: "EUR" } }];
const AUTRES = [
  { id: "s2", client: "Gulf Olive Trading", devise: "USD", exercice: 2026, ventes: 412000, solde: 128400, nbFactures: 9, dernier: "2026-10-18", stock: 2, aEncaisser: 3 },
  { id: "s5", client: "Gulf Olive Trading", devise: "EUR", exercice: 2026, ventes: 24000, solde: 24000, nbFactures: 1, dernier: null, stock: 0, aEncaisser: 1 },
  { id: "s4", client: "Oliva Nord GmbH", devise: "EUR", exercice: 2026, ventes: 58800, solde: -2310, nbFactures: 3, dernier: "2026-11-15", stock: 0, aEncaisser: 0 },
  { id: "s3", client: "Maison Zitoun", devise: "EUR", exercice: 2026, ventes: 96500, solde: 0, nbFactures: 4, dernier: "2026-09-02", stock: 0, aEncaisser: 0 },
];
const STOCK_SANS_FICHE = { client: "Atlas Foods Inc.", devise: "USD", nb: 3, montant: 88500 };
const SOCIETES = [
  { nom: "Domaine Chemlali", fiches: 2, dus: { EUR: 18400 }, stock: 0 },
  { nom: "Sfax Dattes Export", fiches: 6, dus: { USD: 51250, GBP: 9800 }, stock: 4 },
  { nom: "Kerkennah Pêche", fiches: 0, dus: {}, stock: 0 },
];

const etatSolde = (s) => (s > TOL ? "du" : s < -TOL ? "credit" : "solde");
const LIB_SOLDE = { du: "reste dû par le client", credit: "en faveur du client", solde: "soldée" };
const proposer = (libre, ouvertes) => { let r = libre; return ouvertes.map((f) => { const m = r2(Math.max(0, Math.min(r, f.reste))); r = r2(r - m); return { f: f.id, m }; }); };

function useSuivi() {
  const [factures, setFactures] = useState(FACTURES);
  const [mvts, setMvts] = useState(MOUVEMENTS);
  const [stock, setStock] = useState(STOCK);
  const [exercice, setExercice] = useState(2026);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState(null);
  const [ouverte, setOuverte] = useState(FICHE.id);
  const [ligne, setLigne] = useState(null);
  const [panneau, setPanneau] = useState(null);
  const [dire, annonce] = useAnnonce();
  const dev = FICHE.devise;

  const regle = (fid) => r2(mvts.reduce((s, m) => s + (m.aff ?? []).filter((x) => x.f === fid).reduce((t, x) => t + x.m, 0), 0));
  const fs = factures.map((f) => {
    const montant = r2(f.qte * f.pu);
    const lot = LOTS.find((l) => l.id === f.lot);
    const ecart = lot && lot.type !== "aucun" ? r2(lot.type === "avoir" ? montant - lot.valeurReference * f.qte : f.qte * (f.pu - lot.valeurReference)) : 0;
    const rg = lot ? 0 : regle(f.id);
    return { ...f, montant, lotObj: lot, ecart, regle: rg, reste: lot ? 0 : r2(montant - rg), marge: f.achat?.devise === dev ? r2(montant - f.achat.montant) : null };
  });
  const ms = mvts.map((m) => { const reparti = r2((m.aff ?? []).reduce((s, x) => s + x.m, 0)); return { ...m, reparti, libre: m.type === "reglement" ? r2(m.montant - reparti) : 0 }; });
  const somme = (xs, k = "montant") => r2(xs.reduce((s, x) => s + x[k], 0));
  const t = {
    ventes: somme(fs.filter((f) => !f.lot)),
    ventesLots: somme(fs.filter((f) => f.lot)),
    ecarts: somme(fs.filter((f) => f.lot), "ecart"),
    charges: somme(ms.filter((m) => m.type === "charge_transport")),
    avoirs: somme(ms.filter((m) => m.type === "avoir")),
    reglements: somme(ms.filter((m) => m.type === "reglement")),
    ouverture: FICHE.ouverture.montant,
  };
  t.solde = r2(t.ventes - (t.ouverture + t.ecarts + t.charges + t.avoirs + t.reglements));
  const dernier = ms.filter((m) => m.type === "reglement").map((m) => m.date).sort().at(-1);
  const ici = { ...FICHE, ventes: t.ventes, solde: t.solde, nbFactures: fs.length, dernier, stock: stock.length, aEncaisser: fs.filter((f) => f.reste > TOL).length, ici: true };
  const fiches = [ici, ...AUTRES];
  const cherche = (f) => !q.trim() || sansAccents(`${f.client} ${f.devise} ${f.ici ? fs.map((x) => x.n).join(" ") : ""}`).includes(sansAccents(q.trim()));
  const garde = (f) => !filtre || (filtre === "stock" ? f.stock > 0 : filtre === "soldees" ? etatSolde(f.solde) !== "du" : etatSolde(f.solde) === "du");
  const visibles = fiches.filter((f) => cherche(f) && garde(f));
  const dus = {};
  fiches.forEach((f) => { if (f.solde > TOL) dus[f.devise] = r2((dus[f.devise] ?? 0) + f.solde); });

  const actions = {
    repartir: (mid, aff) => {
      const avant = mvts;
      setMvts((xs) => xs.map((m) => (m.id === mid ? { ...m, aff: [...(m.aff ?? []), ...aff] } : m)));
      dire(`Règlement réparti sur ${aff.length} facture${aff.length > 1 ? "s" : ""}`, () => setMvts(avant));
    },
    reprendre: (ids) => {
      const pris = stock.filter((s) => ids.includes(s.id));
      setFactures((xs) => [...xs, ...pris.map((s) => ({ ...s, id: `r-${s.id}`, lot: null, mode: "Virement", stock: true }))]);
      setStock((xs) => xs.filter((s) => !ids.includes(s.id)));
      setPanneau(null);
      dire(`Reprise du stock : ${pris.map((p) => p.n).join(", ")} ajoutée${pris.length > 1 ? "s" : ""} à la fiche`);
    },
  };
  return { fs, ms, t, dev, stock, fiches, visibles, dus, exercice, setExercice, q, setQ, filtre, setFiltre, ouverte, setOuverte, ligne, setLigne, panneau, setPanneau, actions, dire, annonce };
}

/* ---------------------------------------------------------------- Pièces communes */
function EnteteSuivi({ a, phrase }) {
  const f = (e) => () => a.setFiltre(a.filtre === e ? null : e);
  const nbSoldees = a.fiches.filter((x) => etatSolde(x.solde) !== "du").length;
  const nbStock = a.fiches.reduce((s, x) => s + x.stock, 0) + STOCK_SANS_FICHE.nb;
  return (
    <Entete
      surtitre={`${SOCIETE}, ventes en devises`}
      titre={<>Suivi client devise <span className="sd-periode">{a.exercice}</span></>}
      phrase={phrase}
      totaux={[
        ...Object.entries(a.dus).map(([d, n]) => ({ n: mt(n), lib: `${d} restant dus`, actif: a.filtre === "du", onClick: f("du") })),
        { n: nbSoldees, lib: "fiches soldées ou en avoir", actif: a.filtre === "soldees", onClick: f("soldees") },
        { n: nbStock, lib: "ventes du stock à reprendre", alerte: nbStock > 0, actif: a.filtre === "stock", onClick: f("stock") },
      ]}
      outils={
        <>
          <div className="q-choix is-sombre" role="group" aria-label="Exercice">
            {[2025, 2026].map((x) => <button key={x} type="button" aria-pressed={a.exercice === x} onClick={() => a.setExercice(x)}>{x}</button>)}
          </div>
          <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher un client ou une facture</span>
            <input type="search" value={a.q} onChange={(e) => a.setQ(e.target.value)} placeholder="Client, devise, n° de facture" />
          </label>
        </>
      }
      actions={
        <>
          <button type="button" className="lc-b" onClick={() => a.dire("Export Excel de toutes les fiches de l'exercice")}><Download aria-hidden="true" />Exporter</button>
          <button type="button" className="lc-b is-plein" onClick={() => a.dire("Nouvelle fiche ouverte en tête de liste")}><Plus aria-hidden="true" />Nouvelle fiche</button>
        </>
      }
    />
  );
}

/** Entrée du module (/suivi-devise) : une ligne par société, ses soldes dus par devise, jamais additionnés entre devises. */
function Societes({ a, onOuvrir }) {
  const lignes = [{ nom: SOCIETE, fiches: a.fiches.length, dus: a.dus, stock: a.fiches.reduce((s, x) => s + x.stock, 0) + STOCK_SANS_FICHE.nb, ici: true }, ...SOCIETES];
  return (
    <main className="q-page">
      <Coin />
      <Entete surtitre="Cabinet, ventes en devises" titre="Suivi client devise" phrase="Pour chaque société exportatrice, ce que ses clients étrangers doivent encore, devise par devise."
        totaux={[{ n: lignes.filter((l) => l.fiches).length, lib: "sociétés suivies" }, { n: lignes.reduce((s, l) => s + l.stock, 0), lib: "ventes du stock à reprendre", alerte: true }]}
        outils={<label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher une société</span><input type="search" placeholder="Société, code" /></label>} />
      <ol className="sd-societes">
        {lignes.map((l) => (
          <li key={l.nom}>
            <button type="button" onClick={() => l.ici && onOuvrir()} aria-disabled={!l.ici}>
              <b>{l.nom}</b>
              <small>{l.fiches ? `${l.fiches} fiche${l.fiches > 1 ? "s" : ""} client` : "Aucune fiche : pas de vente en devise"}</small>
              <span className="sd-societes__dus">
                {Object.keys(l.dus).length ? Object.entries(l.dus).map(([d, n]) => <span key={d}>{mt(n)} <small>{d}</small></span>) : <span className="q-doux">–</span>}
              </span>
              <span className="sd-societes__etat">{l.stock > 0 && <span className="q-ton is-ambre"><Package aria-hidden="true" />{l.stock} à reprendre</span>}</span>
            </button>
          </li>
        ))}
      </ol>
      {a.annonce}
    </main>
  );
}

/** Le calcul du solde, en clair : en bande (1, 2) ou en ruban de caisse (3). */
function Calcul({ a, ruban }) {
  const { t, dev } = a;
  const e = etatSolde(t.solde);
  const lignes = [
    { lib: "Ventes par virement", n: t.ventes },
    { lib: "Report d'ouverture", n: t.ouverture, moins: true },
    { lib: "Écarts des lettres de crédit", n: t.ecarts, moins: true },
    { lib: "Charges de transport", n: t.charges, moins: true },
    { lib: "Avoirs", n: t.avoirs, moins: true },
    { lib: "Règlements", n: t.reglements, moins: true },
  ];
  return (
    <section className={`sd-calcul ${ruban ? "is-ruban" : ""}`} aria-label="Calcul du solde">
      {ruban && <h3>Le calcul</h3>}
      <ol>
        {lignes.map((l) => <li key={l.lib}><small>{l.lib}</small><b>{l.moins && <span className="sd-signe" aria-label="moins">−</span>}{mt(l.n)}</b></li>)}
      </ol>
      <p className={`sd-solde is-${e}`}><small>{e === "solde" ? "Fiche soldée" : LIB_SOLDE[e][0].toUpperCase() + LIB_SOLDE[e].slice(1)}</small><b>{mt(Math.abs(t.solde))} <span>{dev}</span></b></p>
      {t.ventesLots > 0 && <p className="sd-calcul__note">Ventes par lettre de crédit : {mt(t.ventesLots)} {dev}, payées par la banque ; seul leur écart entre dans le solde.</p>}
    </section>
  );
}

/** Les gestes de la fiche ; la reprise du stock et l'import s'ouvrent juste dessous. */
function OutilsFiche({ a }) {
  const p = (x) => () => a.setPanneau(a.panneau === x ? null : x);
  return (
    <>
      <div className="sd-outils">
        <button type="button" className="q-b is-petit is-plein" onClick={() => a.dire("Nouvelle facture ouverte en tête de la fiche")}><Plus aria-hidden="true" />Facture</button>
        <button type="button" className="q-b is-petit" onClick={() => a.dire("Nouveau règlement : choisir un encaissement du Suivi bancaire ou le saisir")}><Banknote aria-hidden="true" />Règlement</button>
        <button type="button" className="q-b is-petit" onClick={() => a.dire("Nouvelle charge ou nouvel avoir ouvert en tête de la fiche")}><Truck aria-hidden="true" />Charge ou avoir</button>
        {a.stock.length > 0 && <button type="button" className="q-b is-petit" aria-expanded={a.panneau === "stock"} onClick={p("stock")}><Package aria-hidden="true" />Reprendre du stock <b className="sd-compte">{a.stock.length}</b></button>}
        <span className="sd-outils__fin">
          <Menu libelle="Autres gestes de la fiche" items={[
            { lib: "Importer des factures (Excel)", icone: Upload, onClick: () => a.setPanneau("import") },
            { lib: "Exporter le relevé (Excel)", icone: FileSpreadsheet, onClick: () => a.dire("Relevé Aceites del Sur, EUR 2026, exporté") },
            { lib: "Modifier la fiche", icone: Pencil, onClick: () => a.dire("Client, devise, report et note se modifient en tête de fiche") },
            { lib: "Supprimer la fiche", icone: Trash2, rouge: true, onClick: () => a.dire("Suppression à confirmer sur place") },
          ]} />
        </span>
      </div>
      {a.panneau === "stock" && <Reprise a={a} />}
      {a.panneau === "import" && <Import a={a} />}
    </>
  );
}

function Reprise({ a }) {
  return (
    <div className="sd-panneau">
      <header><h4>Ventes du stock pas encore reprises</h4><small>Ventes à {FICHE.client} en {a.dev} enregistrées dans Stock. Reprises, elles deviennent des factures de la fiche, avec leur achat pour la marge.</small></header>
      <ul className="sd-pris">
        {a.stock.map((s) => (
          <li key={s.id}>
            <span><b>{s.n}</b><small>{date(s.date)}, {s.produit}, {s.qte} t à {mt(s.pu)}</small></span>
            <span className="sd-mt">{mt(r2(s.qte * s.pu))}<small>{a.dev}</small></span>
            <button type="button" className="q-b is-petit" onClick={() => a.actions.reprendre([s.id])}><Check aria-hidden="true" />Reprendre</button>
          </li>
        ))}
      </ul>
      <footer><button type="button" className="q-lien" onClick={() => a.setPanneau(null)}>Fermer</button></footer>
    </div>
  );
}

function Import({ a }) {
  return (
    <div className="sd-panneau">
      <header><h4>Importer des factures</h4><small>Le classeur au modèle du cabinet. Les factures du fichier s'ajoutent à la fiche ; rien n'est remplacé. Un aperçu vient avant tout enregistrement.</small></header>
      <button type="button" className="q-depot" onClick={() => a.dire("Choix du fichier")}><Upload aria-hidden="true" /><b>Choisir le classeur</b><span>.xlsx, une ligne par facture</span></button>
      <footer><button type="button" className="q-lien" onClick={() => a.dire("Modèle Excel vierge téléchargé")}><Download aria-hidden="true" />Modèle Excel vierge</button><span style={{ flex: 1 }} /><button type="button" className="q-lien" onClick={() => a.setPanneau(null)}>Fermer</button></footer>
    </div>
  );
}

/** Répartir un règlement : proposé de la plus ancienne facture à la plus récente, chaque montant se corrige. */
function Repartir({ a, m, onFini }) {
  const ouvertes = a.fs.filter((f) => !f.lot && f.reste > TOL).sort((x, y) => x.date.localeCompare(y.date));
  const [vals, setVals] = useState(() => Object.fromEntries(proposer(m.libre, ouvertes).map((x) => [x.f, x.m ? mt(x.m) : ""])));
  const lus = ouvertes.map((f) => ({ f, v: vals[f.id]?.trim() ? lire(vals[f.id]) : 0 }));
  const total = r2(lus.reduce((s, x) => s + (Number.isFinite(x.v) ? x.v : 0), 0));
  const trop = lus.find((x) => x.v > x.f.reste + TOL);
  const erreur = lus.some((x) => !Number.isFinite(x.v) || x.v < 0) ? "Un montant n'est pas lisible."
    : trop ? `${trop.f.n} : le montant dépasse son reste de ${mt(trop.f.reste)} ${a.dev}.`
    : total > m.libre + TOL ? `${mt(total)} ${a.dev} répartis pour ${mt(m.libre)} disponibles.` : null;
  if (!ouvertes.length) return <p className="sd-repartir is-vide">Aucune facture n'a de reste : ce règlement reste en avance du client.</p>;
  return (
    <div className="sd-repartir">
      <p><Split aria-hidden="true" /><span><b>{mt(m.libre)} {a.dev}</b> à répartir. Proposé de la plus ancienne facture à la plus récente.</span></p>
      <ul>
        {lus.map(({ f }) => (
          <li key={f.id}>
            <span><b>{f.n}</b><small>{date(f.date)}, reste {mt(f.reste)} {a.dev}</small></span>
            <label className="sd-mini"><span className="sr-only">Montant pour {f.n}</span><input inputMode="decimal" value={vals[f.id] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [f.id]: e.target.value }))} /><small>{a.dev}</small></label>
          </li>
        ))}
      </ul>
      <footer>
        {erreur ? <span className="sd-erreur" role="alert">{erreur}</span> : <span className="q-doux">Non réparti ensuite : {mt(r2(m.libre - total))} {a.dev}</span>}
        <span style={{ flex: 1 }} />
        <button type="button" className="q-b is-petit" onClick={onFini}>Annuler</button>
        <button type="button" className="q-b is-petit is-plein" disabled={!!erreur || total <= 0} onClick={() => { a.actions.repartir(m.id, lus.filter((x) => x.v > 0).map((x) => ({ f: x.f.id, m: r2(x.v) }))); onFini(); }}><Check aria-hidden="true" />Répartir</button>
      </footer>
    </div>
  );
}

function DetailFacture({ a, f }) {
  const par = a.ms.filter((m) => (m.aff ?? []).some((x) => x.f === f.id));
  return (
    <div className="sd-detail">
      <dl className="sd-dit">
        <div><dt>Produit</dt><dd>{f.produit}<small>{f.qte} t à {mt(f.pu)} {a.dev}</small></dd></div>
        <div><dt>Paiement</dt><dd>{f.mode}<small>{f.lotObj ? `${f.lotObj.libelle}, ${f.lotObj.banque}` : "hors lettre de crédit"}</small></dd></div>
        <div><dt>Origine</dt><dd>{f.stock ? "Reprise du stock" : "Saisie"}<small>{f.achat ? `achat ${f.achat.num}` : "aucun achat rattaché"}</small></dd></div>
        <div><dt>Marge</dt><dd>{f.marge != null ? `${mt(f.marge)} ${a.dev}` : "–"}<small>{f.marge != null ? `achat ${mt(f.achat.montant)} ${a.dev}` : "achat inconnu ou autre devise"}</small></dd></div>
      </dl>
      {f.lotObj ? (
        <p className="sd-note">Payée par lettre de crédit : elle n'entre pas dans le solde. Seul son écart compte : {f.qte} t × ({mt(f.pu)} − {mt(f.lotObj.valeurReference)}) = <b>{mt(f.ecart)} {a.dev}</b>.</p>
      ) : (
        <ul className="sd-par">
          {par.map((m) => <li key={m.id}><Banknote aria-hidden="true" /><span>{TYPE_MVT[m.type]} du {date(m.date)}</span><b>{mt(m.aff.filter((x) => x.f === f.id).reduce((s, x) => s + x.m, 0))} {a.dev}</b></li>)}
          {!par.length && <li className="q-doux">Aucun règlement réparti sur cette facture.</li>}
          <li className={f.reste > TOL ? "is-reste" : "is-ok"}><span>{f.reste > TOL ? "Reste à encaisser" : "Encaissée"}</span><b>{f.reste > TOL ? `${mt(f.reste)} ${a.dev}` : <Check aria-label="oui" />}</b></li>
        </ul>
      )}
      <div className="sd-gestes">
        <button type="button" className="q-b is-petit" onClick={() => a.dire(`${f.n} se modifie à sa place`)}><Pencil aria-hidden="true" />Modifier</button>
        <button type="button" className="q-b is-petit" onClick={() => a.dire(`Suppression de ${f.n} à confirmer`)}><Trash2 aria-hidden="true" />Supprimer</button>
      </div>
    </div>
  );
}

function DetailMouvement({ a, m }) {
  const [rep, setRep] = useState(false);
  return (
    <div className="sd-detail">
      {m.type === "reglement" && (
        <>
          <p className={`sd-banque ${m.banque ? "" : "is-sans"}`}><Landmark aria-hidden="true" />{m.banque ? <span>Encaissement du Suivi bancaire, {date(m.banque.date)} : <b>{m.banque.lib}</b></span> : <span>Saisi à la main, sans lien avec le Suivi bancaire.</span>}</p>
          <ul className="sd-par">
            {(m.aff ?? []).map((x) => { const f = a.fs.find((y) => y.id === x.f); return <li key={x.f}><Split aria-hidden="true" /><span>{f?.n}, du {date(f?.date)}</span><b>{mt(x.m)} {a.dev}</b></li>; })}
            {m.libre > TOL && <li className="is-reste"><span>Pas encore réparti</span><b>{mt(m.libre)} {a.dev}</b></li>}
          </ul>
          {rep && <Repartir a={a} m={m} onFini={() => setRep(false)} />}
        </>
      )}
      {m.type !== "reglement" && <p className="sd-note">{m.type === "avoir" ? "Un avoir accordé au client diminue ce qu'il doit." : "Une charge de transport supportée diminue ce que le client doit."}</p>}
      <div className="sd-gestes">
        {m.libre > TOL && !rep && <button type="button" className="q-b is-petit is-plein" onClick={() => setRep(true)}><Split aria-hidden="true" />Répartir {mt(m.libre)} {a.dev}</button>}
        <button type="button" className="q-b is-petit" onClick={() => a.dire("Le mouvement se modifie à sa place")}><Pencil aria-hidden="true" />Modifier</button>
        <button type="button" className="q-b is-petit" onClick={() => a.dire("Suppression à confirmer")}><Trash2 aria-hidden="true" />Supprimer</button>
      </div>
    </div>
  );
}

function DetailLot({ a, lot }) {
  const fs = a.fs.filter((f) => f.lot === lot.id);
  const qte = fs.reduce((s, f) => s + f.qte, 0);
  return (
    <div className="sd-detail">
      <p className="sd-formule"><span>{lot.incoterm}, {TYPE_LOT[lot.type]}</span><b>{qte} t × ({mt(fs[0]?.pu ?? 0)} − {mt(lot.valeurReference)}) = {mt(fs.reduce((s, f) => s + f.ecart, 0))} {a.dev}</b></p>
      <ul className="sd-par">{fs.map((f) => <li key={f.id}><FileSpreadsheet aria-hidden="true" /><span>{f.n}, {date(f.date)}, {f.qte} t, {mt(f.montant)} {a.dev}</span><b>{mt(f.ecart)}</b></li>)}</ul>
      <div className="sd-gestes"><button type="button" className="q-b is-petit" onClick={() => a.dire("Le lot se modifie à sa place")}><Pencil aria-hidden="true" />Modifier le lot</button></div>
    </div>
  );
}

/** La liste des fiches ; la fiche choisie s'ouvre à sa place, dans la liste. */
function Fiches({ a, sous, corps, parDevise }) {
  const rangee = (f) => {
    const e = etatSolde(f.solde);
    const ouvert = f.ici && a.ouverte === f.id;
    const part = f.ventes > 0 ? Math.max(0, Math.min(100, Math.round(((f.ventes - Math.max(0, f.solde)) / f.ventes) * 100))) : 100;
    return (
      <li key={f.id} className={`sd-fiche is-${e} ${ouvert ? "is-ouvert" : ""}`}>
        <div className="sd-fiche__tete">
          <h2><button type="button" aria-expanded={ouvert} aria-disabled={!f.ici} onClick={() => f.ici && a.setOuverte(ouvert ? null : f.id)}>{f.client}</button></h2>
          <span className="sd-fiche__dev">{f.devise}<small>{f.exercice}</small></span>
          <span className="sd-fiche__sous">{sous(f)}</span>
          <span className="sd-fiche__part" aria-label={`${part} % des ventes encaissées`}><span style={{ width: `${part}%` }} /></span>
          <span className={`sd-fiche__solde is-${e}`}>{e === "solde" ? "Soldée" : <>{mt(Math.abs(f.solde))}<small>{LIB_SOLDE[e]}</small></>}</span>
          <ChevronDown className="sd-fleche" aria-hidden="true" />
        </div>
        {ouvert && <div className="sd-fiche__corps"><OutilsFiche a={a} />{corps}</div>}
      </li>
    );
  };
  const devises = [...new Set(a.visibles.map((f) => f.devise))];
  return (
    <>
      {parDevise ? devises.map((d) => (
        <section key={d} className="sd-devise" aria-label={`Fiches en ${d}`}>
          <h2 className="sd-devise__titre">{d}<small>{a.dus[d] ? `${mt(a.dus[d])} ${d} restant dus` : "rien de dû"}</small></h2>
          <ol className="sd-fiches">{a.visibles.filter((f) => f.devise === d).map(rangee)}</ol>
        </section>
      )) : <ol className="sd-fiches">{a.visibles.map(rangee)}</ol>}
      {!a.visibles.length && <p className="q-vide">Aucune fiche ne correspond. Effacez la recherche ou le filtre.</p>}
      {(!a.filtre || a.filtre === "stock") && (
        <p className="sd-sans-fiche"><Package aria-hidden="true" /><span><b>{STOCK_SANS_FICHE.client}, {STOCK_SANS_FICHE.devise}</b> : {STOCK_SANS_FICHE.nb} ventes dans Stock ({mt(STOCK_SANS_FICHE.montant)} {STOCK_SANS_FICHE.devise}), pas encore de fiche.</span>
          <button type="button" className="q-b is-petit is-clair" onClick={() => a.dire("Fiche Atlas Foods Inc., USD 2026, créée avec ses 3 ventes du stock")}>Créer la fiche depuis le stock</button></p>
      )}
    </>
  );
}

function Page({ a, phrase, children }) {
  const [liste, setListe] = useState(false);
  if (liste) return <Societes a={a} onOuvrir={() => setListe(false)} />;
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Sociétés", onClick: () => setListe(true) }} />
      <EnteteSuivi a={a} phrase={phrase} />
      {children}
      {a.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 1. Le relevé */
function journal(a) {
  const ls = [{ id: "ouv", date: `${a.exercice}-01-01`, piece: "Report", lib: FICHE.ouverture.note, credit: a.t.ouverture }];
  a.fs.filter((f) => !f.lot).forEach((f) => ls.push({ id: f.id, date: f.date, piece: f.n, lib: `${f.produit}, ${f.qte} t`, debit: f.montant, f }));
  LOTS.forEach((lot) => {
    const fs = a.fs.filter((f) => f.lot === lot.id);
    if (fs.length) ls.push({ id: lot.id, date: fs.map((f) => f.date).sort().at(-1), piece: lot.libelle, lib: `Écart sur ${fs.length} factures par lettre de crédit`, credit: r2(fs.reduce((s, f) => s + f.ecart, 0)), lot });
  });
  a.ms.forEach((m) => ls.push({ id: m.id, date: m.date, piece: PIECE_MVT[m.type], lib: m.libelle, credit: m.montant, m }));
  ls.sort((x, y) => x.date.localeCompare(y.date));
  let s = 0;
  return ls.map((l) => { s = r2(s + (l.debit ?? 0) - (l.credit ?? 0)); return { ...l, solde: s }; });
}

function Releve({ a }) {
  const lignes = journal(a);
  return (
    <div className="sd-releve">
      <Calcul a={a} />
      <div className="sd-releve__tete" aria-hidden="true"><span>Date</span><span>Pièce</span><span>Libellé</span><span>Doit</span><span>Avoir</span><span>Solde</span></div>
      <ol className="sd-lignes">
        {lignes.map((l) => {
          const ouvert = a.ligne === l.id;
          const ouvrable = l.f || l.m || l.lot;
          return (
            <li key={l.id} className={`sd-ligne ${ouvert ? "is-ouvert" : ""} ${l.lot ? "is-lot" : ""}`}>
              <div className="sd-ligne__tete">
                <span className="sd-ligne__date">{date(l.date)}</span>
                <span className="sd-ligne__piece">{ouvrable ? <button type="button" aria-expanded={ouvert} onClick={() => a.setLigne(ouvert ? null : l.id)}>{l.piece}</button> : l.piece}</span>
                <span className="sd-ligne__lib">{l.lib}
                  {l.f?.reste > TOL && <span className="q-ton is-ambre">reste {mt(l.f.reste)}</span>}
                  {l.m?.libre > TOL && <span className="q-ton is-rouge">{mt(l.m.libre)} à répartir</span>}
                  {l.m?.banque && <Landmark className="sd-lien-banque" aria-label="lié au Suivi bancaire" />}
                </span>
                <span className="sd-ligne__n">{l.debit ? mt(l.debit) : ""}</span>
                <span className="sd-ligne__n is-avoir">{l.credit ? mt(l.credit) : ""}</span>
                <span className={`sd-ligne__n is-solde ${l.solde < -TOL ? "is-credit" : ""}`}>{mt(l.solde)}</span>
              </div>
              {ouvert && (l.f ? <DetailFacture a={a} f={l.f} /> : l.m ? <DetailMouvement a={a} m={l.m} /> : <DetailLot a={a} lot={l.lot} />)}
            </li>
          );
        })}
      </ol>
      <p className="sd-releve__pied"><span>Solde au {date(AUJOURDHUI)}</span><b>{mt(a.t.solde)} {a.dev}</b></p>
    </div>
  );
}

function DirectionReleve() {
  const a = useSuivi();
  return (
    <Page a={a} phrase="Une fiche par client et par devise. Ouverte, c'est le relevé de compte du client : ce qu'il doit, ce qui le diminue, le solde ligne à ligne.">
      <Fiches a={a} sous={(f) => `${f.nbFactures} facture${f.nbFactures > 1 ? "s" : ""}${f.dernier ? `, dernier règlement le ${date(f.dernier)}` : ", aucun règlement"}`} corps={<Releve a={a} />} />
    </Page>
  );
}

/* ---------------------------------------------------------------- 2. Les factures à encaisser */
function Encaisser({ a }) {
  const [rep, setRep] = useState(null);
  const [encaissees, setEncaissees] = useState(false);
  const libres = a.ms.filter((m) => m.libre > TOL);
  const dues = a.fs.filter((f) => !f.lot && f.reste > TOL).sort((x, y) => x.date.localeCompare(y.date));
  const faites = a.fs.filter((f) => !f.lot && f.reste <= TOL);
  const ligneFacture = (f) => {
    const ouvert = a.ligne === f.id;
    const pct = Math.round((f.regle / f.montant) * 100);
    return (
      <li key={f.id} className={`sd-due ${ouvert ? "is-ouvert" : ""}`}>
        <div className="sd-due__tete">
          <h4><button type="button" aria-expanded={ouvert} onClick={() => a.setLigne(ouvert ? null : f.id)}>{f.n}</button></h4>
          <span className="sd-due__qui">{date(f.date)}<small>{f.reste > TOL ? `il y a ${jours(f.date)} jours` : "encaissée"}</small></span>
          <span className="sd-due__barre" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${f.n} encaissée à ${pct} %`}><span style={{ width: `${pct}%` }} /><small>{mt(f.regle)} sur {mt(f.montant)}</small></span>
          <span className="sd-mt is-grand">{f.reste > TOL ? mt(f.reste) : <Check aria-label="encaissée" />}<small>{f.reste > TOL ? `${a.dev} à encaisser` : ""}</small></span>
        </div>
        {ouvert && <DetailFacture a={a} f={f} />}
      </li>
    );
  };
  return (
    <div className="sd-encaisser">
      <section className="sd-bloc" aria-labelledby="sd-libres">
        <h3 id="sd-libres">Encaissements à répartir<small>{libres.length ? "Un règlement reçu doit dire quelles factures il paie." : "Tous les règlements sont répartis."}</small></h3>
        {libres.map((m) => (
          <div key={m.id} className="sd-bordereau">
            <div className="sd-bordereau__tete">
              <Landmark aria-hidden="true" />
              <span><b>{m.libelle}, {date(m.date)}</b><small>{m.banque ? `Suivi bancaire : ${m.banque.lib}` : "saisi à la main"}</small></span>
              <span className="sd-mt is-grand">{mt(m.libre)}<small>{a.dev} libres</small></span>
              {rep !== m.id && <button type="button" className="q-b is-petit is-plein" onClick={() => setRep(m.id)}><Split aria-hidden="true" />Répartir</button>}
            </div>
            {rep === m.id && <Repartir a={a} m={m} onFini={() => setRep(null)} />}
          </div>
        ))}
      </section>
      <section className="sd-bloc" aria-labelledby="sd-dues">
        <h3 id="sd-dues">À encaisser<small>{dues.length ? `${dues.length} facture${dues.length > 1 ? "s" : ""}, de la plus ancienne à la plus récente` : "Plus rien à encaisser sur les virements."}</small></h3>
        <ol className="sd-dues">{dues.map(ligneFacture)}</ol>
        <button type="button" className="sd-repli" aria-expanded={encaissees} onClick={() => setEncaissees((v) => !v)}><ChevronDown aria-hidden="true" />{faites.length} facture{faites.length > 1 ? "s" : ""} encaissée{faites.length > 1 ? "s" : ""}</button>
        {encaissees && <ol className="sd-dues is-faites">{faites.map(ligneFacture)}</ol>}
      </section>
      <section className="sd-bloc" aria-labelledby="sd-lc">
        <h3 id="sd-lc">Par lettre de crédit<small>Payées par la banque ; seul l'écart diminue le solde.</small></h3>
        {LOTS.map((lot) => {
          const fs = a.fs.filter((f) => f.lot === lot.id);
          const ouvert = a.ligne === lot.id;
          return (
            <div key={lot.id} className={`sd-due ${ouvert ? "is-ouvert" : ""}`}>
              <div className="sd-due__tete">
                <h4><button type="button" aria-expanded={ouvert} onClick={() => a.setLigne(ouvert ? null : lot.id)}>{lot.libelle}</button></h4>
                <span className="sd-due__qui">{lot.banque}<small>{fs.length} factures, {mt(fs.reduce((s, f) => s + f.montant, 0))} {a.dev}</small></span>
                <span className="sd-due__qui">{lot.incoterm}<small>{TYPE_LOT[lot.type]}</small></span>
                <span className="sd-mt is-grand">−{mt(fs.reduce((s, f) => s + f.ecart, 0))}<small>{a.dev} d'écart</small></span>
              </div>
              {ouvert && <DetailLot a={a} lot={lot} />}
            </div>
          );
        })}
      </section>
      <section className="sd-bloc" aria-labelledby="sd-autres">
        <h3 id="sd-autres">Charges, avoirs et report<small>Ce qui diminue la dette sans être un règlement.</small></h3>
        <ul className="sd-par is-large">
          <li><span>Report d'ouverture : {FICHE.ouverture.note}</span><b>−{mt(a.t.ouverture)} {a.dev}</b></li>
          {a.ms.filter((m) => m.type !== "reglement").map((m) => <li key={m.id}><Truck aria-hidden="true" /><span>{TYPE_MVT[m.type]}, {date(m.date)} : {m.libelle}</span><b>−{mt(m.montant)} {a.dev}</b></li>)}
        </ul>
      </section>
      <Calcul a={a} />
    </div>
  );
}

function DirectionEncaisser() {
  const a = useSuivi();
  return (
    <Page a={a} phrase="Ce que chaque client doit encore, facture par facture. Un règlement reçu se répartit là où il est, sur les factures qu'il paie.">
      <Fiches a={a} sous={(f) => (f.aEncaisser ? `${f.aEncaisser} facture${f.aEncaisser > 1 ? "s" : ""} à encaisser` : "rien à encaisser")} corps={<Encaisser a={a} />} />
    </Page>
  );
}

/* ---------------------------------------------------------------- 3. Les lots */
function Chemise({ titre, sous, cote, teinte, children }) {
  return (
    <section className={`sd-chemise ${teinte ? `is-${teinte}` : ""}`}>
      <header className="sd-chemise__couv"><div><h3>{titre}</h3><small>{sous}</small></div>{cote}</header>
      {children}
    </section>
  );
}

function Lots({ a }) {
  const ligne = (id, debut, milieu, fin, detail, tag) => {
    const ouvert = a.ligne === id;
    return (
      <li key={id} className={`sd-piece ${ouvert ? "is-ouvert" : ""}`}>
        <div className="sd-piece__tete">
          <h4><button type="button" aria-expanded={ouvert} onClick={() => a.setLigne(ouvert ? null : id)}>{debut}</button></h4>
          <span className="sd-piece__qui">{milieu}{tag}</span>
          <span className="sd-mt">{fin}</span>
        </div>
        {ouvert && detail}
      </li>
    );
  };
  const virements = a.fs.filter((f) => !f.lot);
  const reglements = a.ms.filter((m) => m.type === "reglement");
  return (
    <div className="sd-lots">
      <div className="sd-lots__chemises">
        <Chemise titre="Virements" sous="Factures payées par virement : elles font la dette du client." cote={<span className="sd-cote">{mt(a.t.ventes)} <small>{a.dev}</small></span>}>
          <ol className="sd-pieces">{virements.map((f) => ligne(f.id, f.n, <>{date(f.date)}, {f.qte} t<small>{f.produit}{f.stock ? ", repris du stock" : ""}</small></>, mt(f.montant), <DetailFacture a={a} f={f} />, f.reste > TOL && <span className="q-ton is-ambre">reste {mt(f.reste)}</span>))}</ol>
        </Chemise>
        {LOTS.map((lot) => {
          const fs = a.fs.filter((f) => f.lot === lot.id);
          const qte = fs.reduce((s, f) => s + f.qte, 0);
          return (
            <Chemise key={lot.id} teinte="lc" titre={`${lot.libelle}, ${lot.banque}`} sous={`${lot.incoterm}, ${TYPE_LOT[lot.type]}`}
              cote={<span className="sd-cote">−{mt(fs.reduce((s, f) => s + f.ecart, 0))} <small>{a.dev} d'écart</small></span>}>
              <p className="sd-formule is-couv"><span>Écart du lot</span><b>{qte} t × ({mt(fs[0]?.pu ?? 0)} − {mt(lot.valeurReference)} de référence)</b></p>
              <ol className="sd-pieces">{fs.map((f) => ligne(f.id, f.n, <>{date(f.date)}, {f.qte} t à {mt(f.pu)}<small>{mt(f.montant)} {a.dev} payés par la banque</small></>, `−${mt(f.ecart)}`, <DetailFacture a={a} f={f} />))}</ol>
            </Chemise>
          );
        })}
        <Chemise titre="Règlements" sous="Encaissements reçus, chacun réparti sur les factures qu'il paie." cote={<span className="sd-cote">−{mt(a.t.reglements)} <small>{a.dev}</small></span>}>
          <ol className="sd-pieces">{reglements.map((m) => ligne(m.id, date(m.date), <>{m.libelle}<small>{m.banque ? m.banque.lib : "saisi à la main"}</small></>, `−${mt(m.montant)}`, <DetailMouvement a={a} m={m} />, m.libre > TOL && <span className="q-ton is-rouge">{mt(m.libre)} à répartir</span>))}</ol>
        </Chemise>
        <Chemise titre="Charges, avoirs et report" sous="Ce qui diminue la dette sans être un règlement." cote={<span className="sd-cote">−{mt(r2(a.t.charges + a.t.avoirs + a.t.ouverture))} <small>{a.dev}</small></span>}>
          <ol className="sd-pieces">
            <li className="sd-piece"><div className="sd-piece__tete"><h4>Report</h4><span className="sd-piece__qui">{FICHE.ouverture.note}</span><span className="sd-mt">−{mt(a.t.ouverture)}</span></div></li>
            {a.ms.filter((m) => m.type !== "reglement").map((m) => ligne(m.id, date(m.date), <>{m.libelle}<small>{TYPE_MVT[m.type]}</small></>, `−${mt(m.montant)}`, <DetailMouvement a={a} m={m} />))}
          </ol>
        </Chemise>
      </div>
      <aside className="sd-lots__ruban"><Calcul a={a} ruban /></aside>
    </div>
  );
}

function DirectionLots() {
  const a = useSuivi();
  return (
    <Page a={a} phrase="Les fiches rangées par devise. Ouverte, une fiche se range en chemises : les virements, chaque lettre de crédit avec son écart, les règlements, le reste ; le calcul se déroule à côté.">
      <Fiches a={a} parDevise sous={(f) => `${f.nbFactures} facture${f.nbFactures > 1 ? "s" : ""}`} corps={<Lots a={a} />} />
    </Page>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.sd-periode { margin-left:10px; color:var(--kraft); }
.sd-societes { margin:24px 0 0; padding:0; list-style:none; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.sd-societes li { border-bottom:1px solid var(--filet); } .sd-societes li:last-child { border-bottom:0; }
.sd-societes button { display:grid; grid-template-columns:minmax(0, 1fr) minmax(160px, auto) minmax(150px, auto); grid-template-rows:auto auto; align-items:center; gap:2px 18px; width:100%; padding:14px 20px; border:0; background:none; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.sd-societes button:hover { background:var(--pale); } .sd-societes button[aria-disabled="true"] { cursor:default; }
.sd-societes b { font:800 22px/1.1 var(--titre); } .sd-societes small { color:var(--gris); }
.sd-societes__dus { grid-column:2; grid-row:1 / 3; display:grid; justify-items:end; font:800 20px var(--titre); font-variant-numeric:tabular-nums; } .sd-societes__dus small { font:600 12.5px var(--corps); }
.sd-societes__etat { grid-column:3; grid-row:1 / 3; display:flex; justify-content:flex-end; }
.q-ton svg { width:13px; height:13px; margin-right:4px; vertical-align:-2px; }

/* Les fiches */
.sd-fiches { display:grid; gap:10px; margin:22px 0 0; padding:0; list-style:none; }
.sd-fiche { border-radius:14px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.sd-fiche__tete { position:relative; display:grid; grid-template-columns:minmax(0, 1.3fr) 70px minmax(0, 1fr) 120px minmax(170px, auto) 22px; align-items:center; gap:14px; padding:14px 18px; }
.sd-fiche.is-ouvert .sd-fiche__tete { border-bottom:2px solid var(--encre); background:linear-gradient(var(--kraft), var(--kraft)) top / 100% 6px no-repeat, var(--pale); }
.sd-fiche h2 { margin:0; min-width:0; } .sd-fiche h2 button { padding:0; border:0; background:none; color:inherit; font:800 24px/1.05 var(--titre); text-align:left; cursor:pointer; }
.sd-fiche h2 button::after { content:""; position:absolute; inset:0; } .sd-fiche h2 button[aria-disabled="true"] { cursor:default; }
.sd-fiche h2 button:not([aria-disabled="true"]):hover { text-decoration:underline; text-underline-offset:3px; }
.sd-fiche__dev { display:grid; justify-items:center; padding:4px 0; border:2px solid var(--encre); border-radius:8px; font:800 18px/1 var(--titre); letter-spacing:.04em; } .sd-fiche__dev small { color:var(--gris); font:600 11.5px var(--corps); letter-spacing:0; }
.sd-fiche__sous { color:var(--gris); font-size:14px; }
.sd-fiche__part { height:6px; border-radius:4px; background:var(--filet); overflow:hidden; } .sd-fiche__part span { display:block; height:100%; background:var(--vert); }
.sd-fiche__solde { justify-self:end; display:grid; justify-items:end; font:800 24px/1 var(--titre); font-variant-numeric:tabular-nums; white-space:nowrap; } .sd-fiche__solde small { color:var(--gris); font:600 12.5px var(--corps); }
.sd-fiche__solde.is-du { color:var(--rouge); } .sd-fiche__solde.is-credit { color:var(--bleu); } .sd-fiche__solde.is-solde { color:var(--vert); font-size:19px; }
.sd-fleche { color:var(--gris); transition:transform .18s var(--courbe); } .sd-fiche.is-ouvert .sd-fleche { transform:rotate(180deg); }
.sd-fiche__corps { display:grid; gap:14px; padding:14px 18px 20px; animation:sd-fondu .18s ease-out; }
.sd-outils { display:flex; flex-wrap:wrap; align-items:center; gap:8px; } .sd-outils__fin { margin-left:auto; }
.sd-compte { display:inline-grid; place-items:center; min-width:20px; height:20px; margin-left:2px; padding:0 5px; border-radius:10px; background:var(--ambre); color:#fff; font-size:12px; }
.sd-panneau { display:grid; gap:12px; padding:14px 16px; border:1px solid var(--ligne); border-radius:12px; background:var(--pale); animation:sd-fondu .18s ease-out; }
.sd-panneau h4 { margin:0; font:800 20px var(--titre); } .sd-panneau header small { color:var(--gris); }
.sd-panneau footer { display:flex; align-items:center; gap:10px; }
.sd-pris { display:grid; gap:6px; margin:0; padding:0; list-style:none; }
.sd-pris li { display:grid; grid-template-columns:minmax(0, 1fr) auto auto; align-items:center; gap:14px; padding:8px 10px; border-radius:9px; background:#fff; } .sd-pris small { display:block; color:var(--gris); }
.sd-mt { justify-self:end; font:800 18px var(--titre); font-variant-numeric:tabular-nums; white-space:nowrap; } .sd-mt small { margin-left:5px; color:var(--gris); font:600 12px var(--corps); }
.sd-mt.is-grand { font-size:22px; } .sd-mt svg { width:20px; height:20px; color:var(--vert); }
.sd-sans-fiche { display:flex; flex-wrap:wrap; align-items:center; gap:10px 14px; margin:14px 0 0; padding:12px 16px; border:1px dashed var(--trait); border-radius:12px; color:var(--doux); }
.sd-sans-fiche > svg { width:20px; height:20px; color:var(--kraft); } .sd-sans-fiche > span { flex:1 1 300px; } .sd-sans-fiche b { color:var(--texte); }
.sd-devise { margin-top:26px; } .sd-devise__titre { display:flex; align-items:baseline; gap:14px; margin:0; color:var(--clair); font:800 34px/1 var(--titre); letter-spacing:.04em; }
.sd-devise__titre small { color:var(--doux); font:600 14px var(--corps); letter-spacing:0; } .sd-devise .sd-fiches { margin-top:10px; }

/* Le calcul */
.sd-calcul { display:grid; grid-template-columns:minmax(0, 1fr) auto; align-items:end; gap:10px 24px; padding:14px 16px; border-radius:12px; background:var(--pale); }
.sd-calcul ol { display:flex; flex-wrap:wrap; gap:6px 18px; margin:0; padding:0; list-style:none; }
.sd-calcul li { display:grid; } .sd-calcul li small { color:var(--gris); font-size:12.5px; font-weight:600; }
.sd-calcul li b { font:800 19px var(--titre); font-variant-numeric:tabular-nums; white-space:nowrap; }
.sd-signe { margin-right:3px; color:var(--gris); }
.sd-solde { display:grid; justify-items:end; margin:0; padding-left:18px; border-left:2px solid var(--encre); }
.sd-solde small { color:var(--gris); font-weight:700; font-size:13px; } .sd-solde b { font:800 32px/1 var(--titre); font-variant-numeric:tabular-nums; white-space:nowrap; } .sd-solde b span { font-size:18px; }
.sd-solde.is-du b { color:var(--rouge); } .sd-solde.is-credit b { color:var(--bleu); } .sd-solde.is-solde b { color:var(--vert); }
.sd-calcul__note { grid-column:1 / -1; margin:0; color:var(--gris); font-size:13px; }
.sd-calcul.is-ruban { position:sticky; top:84px; grid-template-columns:1fr; gap:0; padding:16px 16px 12px; border-radius:4px 4px 0 0; background:#FBF8EF; box-shadow:var(--ombre);
  -webkit-mask:linear-gradient(#000, #000) top / 100% calc(100% - 8px) no-repeat, conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 12px 8px repeat-x;
  mask:linear-gradient(#000, #000) top / 100% calc(100% - 8px) no-repeat, conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 12px 8px repeat-x; padding-bottom:22px; }
.sd-calcul.is-ruban h3 { margin:0 0 8px; font:800 22px var(--titre); }
.sd-calcul.is-ruban ol { display:grid; gap:0; } .sd-calcul.is-ruban li { grid-template-columns:minmax(0, 1fr) auto; align-items:baseline; gap:10px; padding:6px 0; border-bottom:1px dotted var(--ligne); }
.sd-calcul.is-ruban li b { font-size:17px; } .sd-calcul.is-ruban .sd-solde { justify-items:stretch; margin-top:8px; padding:8px 0 0; border-left:0; border-top:3px double var(--encre); }
.sd-calcul.is-ruban .sd-solde b { font-size:28px; text-align:right; } .sd-calcul.is-ruban .sd-calcul__note { margin-top:10px; }

/* Les détails ouverts sur place */
.sd-detail { display:grid; gap:12px; padding:6px 14px 16px; animation:sd-fondu .18s ease-out; }
.sd-dit { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:10px 18px; margin:0; }
.sd-dit dt { color:var(--gris); font-size:12.5px; font-weight:700; } .sd-dit dd { margin:0; font-weight:600; } .sd-dit dd small { display:block; color:var(--gris); font-weight:500; }
.sd-note { margin:0; padding:10px 12px; border-radius:9px; background:var(--bleu-pale); }
.sd-par { display:grid; gap:4px; margin:0; padding:0; list-style:none; max-width:620px; }
.sd-par.is-large { max-width:none; }
.sd-par li { display:grid; grid-template-columns:18px minmax(0, 1fr) auto; align-items:center; gap:8px; padding:6px 10px; border-radius:8px; background:var(--pale); }
.sd-par li > span:first-child { grid-column:1 / 3; } .sd-par li > svg { width:16px; height:16px; color:var(--gris); }
.sd-par li b { font-variant-numeric:tabular-nums; white-space:nowrap; } .sd-par li b svg { width:18px; height:18px; color:var(--vert); vertical-align:-4px; }
.sd-par li.is-reste { background:var(--ambre-pale); font-weight:700; } .sd-par li.is-ok { background:var(--vert-pale); font-weight:700; }
.sd-banque { display:flex; align-items:center; gap:8px; margin:0; } .sd-banque svg { width:18px; height:18px; color:var(--vert); } .sd-banque.is-sans svg { color:var(--gris); }
.sd-formule { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:6px 16px; margin:0; padding:10px 12px; border-radius:9px; background:var(--pale); }
.sd-formule span { color:var(--gris); font-weight:600; } .sd-formule b { font:800 19px var(--titre); font-variant-numeric:tabular-nums; }
.sd-gestes { display:flex; flex-wrap:wrap; gap:8px; }
.sd-repartir { display:grid; gap:10px; padding:12px 14px; border:2px solid var(--encre); border-radius:12px; background:#fff; animation:sd-fondu .18s ease-out; }
.sd-repartir.is-vide { display:block; margin:0; border-style:dashed; color:var(--gris); }
.sd-repartir > p { display:flex; align-items:center; gap:8px; margin:0; } .sd-repartir > p svg { width:18px; height:18px; }
.sd-repartir ul { display:grid; gap:6px; margin:0; padding:0; list-style:none; }
.sd-repartir li { display:grid; grid-template-columns:minmax(0, 1fr) auto; align-items:center; gap:12px; } .sd-repartir li small { display:block; color:var(--gris); }
.sd-mini { display:flex; align-items:center; gap:6px; } .sd-mini small { color:var(--gris); font-weight:600; }
.sd-mini input { width:140px; height:34px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; background:#fff; color:var(--encre); font:600 15px var(--corps); text-align:right; font-variant-numeric:tabular-nums; }
.sd-mini input:focus { border-color:var(--encre); outline:2px solid var(--bleu-pale); }
.sd-repartir footer { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.sd-erreur { color:var(--rouge); font-weight:700; }

/* 1. Le relevé */
.sd-releve { display:grid; gap:0; }
.sd-releve .sd-calcul { margin-bottom:12px; }
.sd-releve__tete, .sd-ligne__tete { display:grid; grid-template-columns:92px 110px minmax(0, 1fr) 120px 120px 130px; align-items:center; gap:12px; padding:0 12px; }
.sd-releve__tete { padding-bottom:6px; border-bottom:2px solid var(--encre); color:var(--gris); font-size:12.5px; font-weight:700; } .sd-releve__tete span:nth-child(n+4) { text-align:right; }
.sd-lignes { margin:0; padding:0; list-style:none; }
.sd-ligne { border-bottom:1px solid var(--filet); } .sd-ligne.is-ouvert { background:linear-gradient(var(--pale), #fff 140px); }
.sd-ligne__tete { min-height:44px; padding-top:6px; padding-bottom:6px; font-size:14.5px; }
.sd-ligne__date { color:var(--gris); font-variant-numeric:tabular-nums; }
.sd-ligne__piece { font:800 17px var(--titre); letter-spacing:.02em; } .sd-ligne__piece button { padding:0; border:0; background:none; color:inherit; font:inherit; letter-spacing:inherit; cursor:pointer; text-decoration:underline; text-decoration-color:var(--ligne); text-underline-offset:3px; }
.sd-ligne__piece button:hover { text-decoration-color:var(--encre); }
.sd-ligne__lib { display:flex; flex-wrap:wrap; align-items:center; gap:4px 8px; min-width:0; }
.sd-lien-banque { width:15px; height:15px; color:var(--vert); }
.sd-ligne__n { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; } .sd-ligne__n.is-avoir { color:var(--gris); }
.sd-ligne__n.is-solde { font-weight:700; } .sd-ligne__n.is-credit { color:var(--bleu); }
.sd-ligne.is-lot .sd-ligne__piece { color:var(--kraft-2); }
.sd-releve__pied { display:flex; justify-content:space-between; align-items:baseline; margin:0; padding:10px 12px 0; border-top:3px double var(--encre); }
.sd-releve__pied span { color:var(--gris); font-weight:700; } .sd-releve__pied b { font:800 24px var(--titre); font-variant-numeric:tabular-nums; }

/* 2. Les factures à encaisser */
.sd-encaisser { display:grid; gap:18px; }
.sd-bloc h3 { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 14px; margin:0 0 8px; font:800 22px var(--titre); } .sd-bloc h3 small { color:var(--gris); font:500 14px var(--corps); }
.sd-bordereau { border-radius:12px; background:var(--ambre-pale); box-shadow:inset 4px 0 var(--ambre); } .sd-bordereau + .sd-bordereau { margin-top:8px; }
.sd-bordereau__tete { display:grid; grid-template-columns:22px minmax(0, 1fr) auto auto; align-items:center; gap:12px; padding:12px 14px 12px 18px; }
.sd-bordereau__tete > svg { width:20px; height:20px; color:var(--ambre); } .sd-bordereau__tete small { display:block; color:var(--gris); }
.sd-bordereau .sd-repartir { margin:0 12px 12px 18px; }
.sd-dues { display:grid; gap:0; margin:0; padding:0; list-style:none; border-top:1px solid var(--filet); }
.sd-due { border-bottom:1px solid var(--filet); } .sd-due.is-ouvert { background:linear-gradient(var(--pale), #fff 140px); }
.sd-due__tete { position:relative; display:grid; grid-template-columns:110px minmax(120px, 1fr) minmax(160px, 1.3fr) 190px; align-items:center; gap:14px; padding:10px 12px; }
.sd-due h4 { margin:0; } .sd-due h4 button { padding:0; border:0; background:none; color:inherit; font:800 19px var(--titre); letter-spacing:.02em; cursor:pointer; }
.sd-due h4 button::after { content:""; position:absolute; inset:0; } .sd-due h4 button:hover { text-decoration:underline; text-underline-offset:3px; }
.sd-due__qui { font-weight:600; } .sd-due__qui small { display:block; color:var(--gris); font-weight:500; }
.sd-due__barre { display:grid; gap:4px; } .sd-due__barre > span { display:block; height:8px; border-radius:5px; background:var(--vert); box-shadow:0 0 0 0 transparent; }
.sd-due__barre { background:none; } .sd-due__barre::before { content:""; grid-area:1 / 1; height:8px; border-radius:5px; background:var(--filet); } .sd-due__barre > span { grid-area:1 / 1; }
.sd-due__barre small { color:var(--gris); font-size:12.5px; font-variant-numeric:tabular-nums; }
.sd-repli { display:inline-flex; align-items:center; gap:6px; margin-top:8px; padding:4px 0; border:0; background:none; color:var(--gris); font:600 14px var(--corps); cursor:pointer; }
.sd-repli svg { width:16px; height:16px; transition:transform .18s; } .sd-repli[aria-expanded="true"] svg { transform:rotate(180deg); }
.sd-dues.is-faites { opacity:.85; }

/* 3. Les lots */
.sd-lots { display:grid; grid-template-columns:minmax(0, 1fr) 300px; align-items:start; gap:18px; }
.sd-lots__chemises { display:grid; gap:14px; min-width:0; }
.sd-chemise { border:1px solid var(--ligne); border-radius:12px; overflow:hidden; }
.sd-chemise__couv { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:6px 18px; padding:12px 14px 10px; border-bottom:2px solid var(--encre); background:linear-gradient(var(--kraft), var(--kraft)) top / 100% 6px no-repeat, var(--pale); }
.sd-chemise.is-lc .sd-chemise__couv { background:linear-gradient(var(--bleu), var(--bleu)) top / 100% 6px no-repeat, var(--bleu-pale); }
.sd-chemise h3 { margin:4px 0 0; font:800 22px/1.05 var(--titre); } .sd-chemise__couv small { color:var(--gris); font-weight:600; }
.sd-cote { font:800 22px var(--titre); font-variant-numeric:tabular-nums; white-space:nowrap; } .sd-cote small { color:var(--gris); font:600 12px var(--corps); }
.sd-formule.is-couv { border-radius:0; border-bottom:1px solid var(--filet); background:#fff; }
.sd-pieces { margin:0; padding:0; list-style:none; }
.sd-piece + .sd-piece { border-top:1px solid var(--filet); } .sd-piece.is-ouvert { background:linear-gradient(var(--pale), #fff 140px); }
.sd-piece__tete { position:relative; display:grid; grid-template-columns:110px minmax(0, 1fr) auto; align-items:center; gap:12px; padding:9px 14px; }
.sd-piece h4 { margin:0; font:800 17px var(--titre); letter-spacing:.02em; } .sd-piece h4 button { padding:0; border:0; background:none; color:inherit; font:inherit; letter-spacing:inherit; cursor:pointer; }
.sd-piece h4 button::after { content:""; position:absolute; inset:0; } .sd-piece h4 button:hover { text-decoration:underline; text-underline-offset:3px; }
.sd-piece__qui { display:flex; flex-wrap:wrap; align-items:center; gap:2px 10px; min-width:0; font-weight:600; } .sd-piece__qui small { flex-basis:100%; order:3; color:var(--gris); font-weight:500; }
.sd-lots__ruban { min-width:0; }

@media (max-width: 1100px) { .lc { grid-template-columns:minmax(0, 1fr); } .lc-compte { flex-wrap:wrap; row-gap:8px; } .lc-compte > li:first-child .lc-total { padding-left:0; } .lc-total { justify-items:start; text-align:left; } }
@keyframes sd-fondu { from { opacity:0; transform:translateY(-4px); } }
@media (max-width: 1100px) {
  .sd-fiche__tete { grid-template-columns:minmax(0, 1fr) 64px minmax(150px, auto) 22px; }
  .sd-fiche__sous { grid-column:1; grid-row:2; } .sd-fiche__part { grid-column:2 / 4; grid-row:2; }
  .sd-lots { grid-template-columns:minmax(0, 1fr); } .sd-calcul.is-ruban { position:static; }
}
@media (max-width: 767px) {
  .sd-societes button { grid-template-columns:minmax(0, 1fr) auto; } .sd-societes__etat { grid-column:1 / -1; grid-row:3; justify-content:flex-start; margin-top:6px; }
  .sd-fiche__tete { grid-template-columns:minmax(0, 1fr) auto; gap:6px 10px; padding:12px; }
  .sd-fiche h2 button { font-size:21px; } .sd-fiche__dev { grid-column:2; grid-row:1; padding:3px 8px; }
  .sd-fiche__sous { grid-column:1 / -1; grid-row:2; } .sd-fiche__part { grid-column:1 / -1; grid-row:4; }
  .sd-fiche__solde { grid-column:1 / -1; grid-row:3; justify-self:start; justify-items:start; } .sd-fleche { display:none; }
  .sd-fiche__corps { padding:12px 10px 16px; }
  .sd-outils__fin { margin-left:0; }
  .sd-calcul { grid-template-columns:minmax(0, 1fr); } .sd-solde { justify-items:start; padding:8px 0 0; border-left:0; border-top:2px solid var(--encre); }
  .sd-releve__tete { display:none; }
  .sd-ligne__tete { grid-template-columns:minmax(0, 1fr) auto; gap:2px 10px; padding:8px 6px; }
  .sd-ligne__date { grid-column:1; grid-row:1; font-size:13px; } .sd-ligne__piece { grid-column:1; grid-row:2; } .sd-ligne__lib { grid-column:1 / -1; grid-row:3; font-size:14px; }
  .sd-ligne__n { grid-column:2; grid-row:2; } .sd-ligne__n:empty { display:none; } .sd-ligne__n:not(.is-solde):not(.is-avoir)::before { content:"+ "; } .sd-ligne__n.is-avoir::before { content:"− "; } .sd-ligne__n.is-solde { grid-row:1; color:var(--gris); font-size:13px; font-weight:600; }
  .sd-dit { grid-template-columns:1fr 1fr; } .sd-detail { padding:6px 4px 14px; }
  .sd-due__tete { grid-template-columns:minmax(0, 1fr) auto; gap:4px 10px; } .sd-due__tete .sd-due__qui { grid-column:1; } .sd-due__barre { grid-column:1 / -1; }
  .sd-due__tete .sd-mt { grid-column:2; grid-row:1 / 3; }
  .sd-bordereau__tete { grid-template-columns:22px minmax(0, 1fr) auto; } .sd-bordereau__tete > button { grid-column:1 / -1; }
  .sd-bordereau .sd-repartir { margin:0 8px 8px; }
  .sd-repartir li { grid-template-columns:minmax(0, 1fr); } .sd-mini input { width:100%; } .sd-mini { width:100%; }
  .sd-pris li { grid-template-columns:minmax(0, 1fr) auto; } .sd-pris li > button { grid-column:1 / -1; }
  .sd-piece__tete { grid-template-columns:minmax(0, 1fr) auto; gap:2px 10px; } .sd-piece__qui { grid-column:1 / -1; grid-row:2; } .sd-piece__tete .sd-mt { grid-column:2; grid-row:1; }
  .sd-devise__titre { font-size:28px; flex-wrap:wrap; }
  .sd-periode { margin-left:6px; }
}
@media (prefers-reduced-motion: reduce) { .sd-fiche__corps, .sd-detail, .sd-panneau, .sd-repartir { animation:none; } .sd-fleche, .sd-repli svg { transition:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [
  { id: "1", lib: "1 · Le relevé" },
  { id: "2", lib: "2 · Les factures à encaisser" },
  { id: "3", lib: "3 · Les lots" },
];
const ECRANS = { 1: DirectionReleve, 2: DirectionEncaisser, 3: DirectionLots };
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => { const E = ECRANS[d] ?? DirectionReleve; return <E key={d} />; }} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
