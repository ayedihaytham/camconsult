// Maquette (non livrée) : le Stock d'une société (/stock et /stock/:societeId) refait de zéro sur la table (tapis encre, feuilles
// blanches, Big Shoulders Display et Familjen Grotesk). Rien de l'ancien écran : ni bandeau à métriques, ni volet latéral de
// mouvement, ni tableau récapitulatif à colonnes masquables, ni dialogue d'import à onglets.
// On garde seulement ce qui existe : des lots (mouvements) faits d'un achat (fournisseur, facture, devise, cours, produits en quantité
// et prix), d'une vente (client, facture, devise, cours, produits) et d'une déclaration douanière (numéro, date, type, taux, valeur,
// PTFN, exportateur, importateur) ; l'écart de quantité achat − vente par produit ; la marge en TND (ou en USD) ; les cours de change
// manquants ; les pièces jointes (achat, vente, douane) à classer dans Structuration ; les règlements fournisseur et client (circuit
// financier) ; l'import d'un lot depuis un PDF lu page par page (type deviné à confirmer) ; l'export Excel, CSV ou PDF.
//   1. Le registre : un lot par ligne, dense ; la ligne cliquée s'ouvre sur place en trois volets achat, douane, vente.
//   2. Les fiches de lot : un lot = une fiche à trois cases (achat, douane, vente) ; ce qui manque se voit sur la fiche ; les fiches
//      à compléter passent devant.
//   3. Le circuit : chaque lot suit l'argent, du fournisseur payé au client encaissé ; ce qui reste à payer et à encaisser en tête.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertTriangle, ArrowRight, Check, ChevronDown, Coins, Download, FileSpreadsheet, FileText, FolderInput, Layers, Pencil, Plus,
  Scale, Search, Ship, ShoppingCart, Trash2, Truck, Upload, Wallet,
} from "lucide-react";
import { Carte, Champ, Coin, Confirmer, Demo, Menu, sansAccents, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const nf3 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const montant = (n) => (Math.abs(n) < 0.0005 ? "–" : nf3.format(n));
const qte = (n) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(n);
const date = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "–");
const USD_TND = 3.12;

const LOTS = [
  {
    id: "L1", nature: "Dattes Deglet Nour",
    achat: { date: "2026-09-04", facture: "FA-2026-118", tiers: "Coopérative El Nakhla", devise: "TND", cours: 1, lignes: [{ p: "Dattes branchées cat. I", q: 24, u: "T", pu: 6200 }], piece: true },
    douane: { num: "26/EX/004512", date: "2026-09-18", type: "E", taux: 3.398, valeur: 151200, ptfn: 24000, exp: "Amilcar Conseil", imp: "Fruits du Sud SARL", piece: true },
    vente: { date: "2026-09-20", facture: "FV-0231", tiers: "Fruits du Sud SARL", devise: "EUR", cours: 3.398, lignes: [{ p: "Dattes branchées cat. I", q: 23.6, u: "T", pu: 2350 }], piece: true },
    paye: 148800, encaisse: 188461.28,
  },
  {
    id: "L2", nature: "Huile d'olive vierge extra",
    achat: { date: "2026-10-02", facture: "FA-2026-131", tiers: "Huilerie Ben Ammar", devise: "TND", cours: 1, lignes: [{ p: "Huile d'olive EVOO vrac", q: 18, u: "T", pu: 14500 }], piece: true },
    douane: { num: "26/EX/004871", date: "2026-10-14", type: "E", taux: 0, valeur: 0, ptfn: 18000, exp: "Amilcar Conseil", imp: "Oliva Iberica SL", piece: false },
    vente: { date: "2026-10-15", facture: "FV-0244", tiers: "Oliva Iberica SL", devise: "EUR", cours: 0, lignes: [{ p: "Huile d'olive EVOO vrac", q: 18, u: "T", pu: 4650 }], piece: true },
    paye: 120000, encaisse: 0,
  },
  {
    id: "L3", nature: "Phosphate de chaux",
    achat: { date: "2026-10-21", facture: "PI-77810", tiers: "Mediterranean Minerals Ltd", devise: "USD", cours: 3.115, lignes: [{ p: "Phosphate 30 % P2O5", q: 400, u: "T", pu: 162 }, { p: "Sacs big-bag", q: 400, u: "", pu: 4.5 }], piece: true },
    douane: { num: "26/IM/011204", date: "2026-10-30", type: "C", taux: 3.115, valeur: 207459, ptfn: 0, exp: "Mediterranean Minerals Ltd", imp: "Amilcar Conseil", piece: true },
    vente: null,
    paye: 207459, encaisse: 0,
  },
  {
    id: "L4", nature: "Tomate séchée",
    achat: { date: "2026-11-08", facture: "FA-2026-150", tiers: "Agri Kairouan", devise: "TND", cours: 1, lignes: [{ p: "Tomate séchée calibre 2", q: 6.5, u: "T", pu: 9800 }], piece: false },
    douane: null,
    vente: { date: "2026-11-25", facture: "FV-0262", tiers: "Delizie di Sicilia", devise: "EUR", cours: 3.402, lignes: [{ p: "Tomate séchée calibre 2", q: 6.8, u: "T", pu: 3350 }], piece: true },
    paye: 63700, encaisse: 40000,
  },
  {
    id: "L5", nature: "Dattes Deglet Nour",
    achat: { date: "2026-11-29", facture: "FA-2026-162", tiers: "Coopérative El Nakhla", devise: "TND", cours: 1, lignes: [{ p: "Dattes conditionnées 5 kg", q: 12, u: "T", pu: 7100 }], piece: true },
    douane: { num: "26/EX/005630", date: "2026-12-06", type: "E", taux: 3.405, valeur: 98745, ptfn: 12000, exp: "Amilcar Conseil", imp: "Fruits du Sud SARL", piece: true },
    vente: { date: "2026-12-07", facture: "FV-0270", tiers: "Fruits du Sud SARL", devise: "EUR", cours: 3.405, lignes: [{ p: "Dattes conditionnées 5 kg", q: 12, u: "T", pu: 2420 }], piece: true },
    paye: 85200, encaisse: 98884.2,
  },
];
const SOCIETES = [
  { id: "s1", code: "DEMO-02", nom: "Amilcar Conseil (démo)", lots: 5, manque: 3 },
  { id: "s2", code: "DEV-001", nom: "Atlas Conseil SARL", lots: 12, manque: 0 },
  { id: "s3", code: "DEV-009", nom: "Nour Distribution", lots: 31, manque: 4 },
  { id: "s4", code: "DEMO-11", nom: "Atelier Food Lab (démo)", lots: 0, manque: 0 },
];

const qteCote = (c) => (c ? c.lignes.filter((l) => l.u).reduce((t, l) => t + l.q, 0) : 0);
const devCote = (c) => (c ? c.lignes.reduce((t, l) => t + l.q * l.pu, 0) : 0);
const tndCote = (c) => (c && c.cours ? devCote(c) * c.cours : 0);
/** Ce qui manque à un lot, dans l'ordre où on le complète. */
function manques(l) {
  const m = [];
  if (!l.achat) m.push({ cle: "achat", lib: "Achat à saisir" });
  if (l.achat && !l.achat.cours) m.push({ cle: "cours-achat", lib: "Cours d'achat manquant" });
  if (!l.vente) m.push({ cle: "vente", lib: "Vente à venir" });
  if (l.vente && !l.vente.cours) m.push({ cle: "cours-vente", lib: `Cours ${l.vente.devise} du ${date(l.vente.date)} manquant` });
  if (!l.douane) m.push({ cle: "douane", lib: "Déclaration douanière absente" });
  if (l.douane && !l.douane.taux) m.push({ cle: "taux-douane", lib: "Taux de la déclaration à lire" });
  const sans = [l.achat && !l.achat.piece && "achat", l.vente && !l.vente.piece && "vente", l.douane && !l.douane.piece && "douane"].filter(Boolean);
  if (sans.length) m.push({ cle: "piece", lib: `Pièce ${sans.join(", ")} à joindre` });
  return m;
}
function bilan(l, base) {
  const achat = tndCote(l.achat);
  const vente = tndCote(l.vente);
  const div = base === "USD" ? USD_TND : 1;
  return {
    qa: qteCote(l.achat), qv: qteCote(l.vente), ecart: qteCote(l.achat) - qteCote(l.vente),
    achat: achat / div, vente: vente / div, marge: l.vente && l.vente.cours ? (vente - achat) / div : null,
    resteAPayer: Math.max(0, achat - l.paye) / div, resteAEncaisser: Math.max(0, vente - l.encaisse) / div,
  };
}
function totaux(lots, base) {
  return lots.reduce((t, l) => {
    const b = bilan(l, base);
    return { qa: t.qa + b.qa, qv: t.qv + b.qv, marge: t.marge + (b.marge ?? 0), payer: t.payer + b.resteAPayer, encaisser: t.encaisser + b.resteAEncaisser, cours: t.cours + manques(l).filter((m) => m.cle.startsWith("cours")).length };
  }, { qa: 0, qv: 0, marge: 0, payer: 0, encaisser: 0, cours: 0 });
}

/* ---------------------------------------------------------------- Pièces communes */
function useStock() {
  const [lots, setLots] = useState(LOTS);
  const [base, setBase] = useState("TND");
  const [q, setQ] = useState("");
  const [carte, setCarte] = useState(null);
  const [dire, annonce] = useAnnonce();
  const visibles = lots.filter((l) => sansAccents(`${l.nature} ${l.achat?.tiers ?? ""} ${l.vente?.tiers ?? ""} ${l.achat?.facture ?? ""} ${l.vente?.facture ?? ""}`).includes(sansAccents(q)));
  const supprimer = (l) => {
    const avant = lots;
    setLots((x) => x.filter((y) => y.id !== l.id));
    dire(`Lot « ${l.nature} » supprimé`, () => setLots(avant));
  };
  const majLot = (id, f) => setLots((x) => x.map((y) => (y.id === id ? f(y) : y)));
  return { lots, visibles, base, setBase, q, setQ, carte, setCarte, dire, annonce, supprimer, majLot };
}

function Tete({ s, titre, sous }) {
  return (
    <header className="u-tete">
      <div>
        <span className="u-code">DEMO-02, stock</span>
        <h1>{titre}</h1>
        <p>{sous}</p>
      </div>
      <span className="u-tete__actions">
        <button type="button" className="q-b is-clair" onClick={() => s.setCarte({ t: "nouveau" })}><Plus aria-hidden="true" />Nouveau lot</button>
        <Menu libelle="Plus d'actions sur le stock" sombre items={[
          { lib: "Importer un lot depuis un PDF", icone: Layers, onClick: () => s.setCarte({ t: "nouveau" }) },
          { lib: "Exporter en Excel", icone: FileSpreadsheet, onClick: () => s.dire("Stock : export Excel") },
          { lib: "Exporter en CSV", icone: Download, onClick: () => s.dire("Stock : export CSV") },
          { lib: "Récapitulatif en PDF", icone: FileText, onClick: () => s.dire("Récapitulatif : export PDF") },
          { lib: "Cours de change", icone: Coins, onClick: () => s.dire("Ouvre les cours de change") },
        ]} />
      </span>
    </header>
  );
}
function Outils({ s, extra }) {
  return (
    <div className="y-outils">
      <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher un lot</span>
        <input type="search" value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder="Produit, fournisseur, client, facture" />
      </label>
      {extra}
      <div className="q-choix is-sombre" role="group" aria-label="Monnaie des montants">
        {["TND", "USD"].map((m) => <button key={m} type="button" aria-pressed={s.base === m} onClick={() => s.setBase(m)}>En {m}</button>)}
      </div>
    </div>
  );
}
const CoteIcone = { achat: ShoppingCart, douane: Ship, vente: Truck };
const NOM_COTE = { achat: "Achat", douane: "Douane", vente: "Vente" };

/** Un côté du lot (achat ou vente) : facture, tiers, devise et cours, produits ; ou ce qu'il faut faire s'il manque. */
function Cote({ cote, c, l, s, compact }) {
  const Icone = CoteIcone[cote];
  if (!c) {
    return (
      <section className="y-cote is-vide" aria-label={NOM_COTE[cote]}>
        <h4><Icone aria-hidden="true" />{NOM_COTE[cote]}</h4>
        <p>{cote === "vente" ? "Pas encore vendu." : cote === "douane" ? "Aucune déclaration." : "Achat à saisir."}</p>
        {s && <button type="button" className="q-b is-petit" onClick={() => s.setCarte({ t: "cote", cote, l })}><Plus aria-hidden="true" />{cote === "douane" ? "Ajouter la déclaration" : `Saisir ${cote === "vente" ? "la vente" : "l'achat"}`}</button>}
      </section>
    );
  }
  return (
    <section className="y-cote" aria-label={NOM_COTE[cote]}>
      <h4><Icone aria-hidden="true" />{NOM_COTE[cote]}
        {s && <button type="button" className="q-menu__bouton" aria-label={`Modifier ${NOM_COTE[cote].toLowerCase()}`} onClick={() => s.setCarte({ t: "cote", cote, l })}><Pencil aria-hidden="true" /></button>}
      </h4>
      {cote === "douane" ? (
        <dl className="y-dl">
          <div><dt>Déclaration</dt><dd>{c.num} <small>type {c.type}</small></dd></div>
          <div><dt>Date</dt><dd>{date(c.date)}</dd></div>
          <div><dt>Taux, valeur</dt><dd>{c.taux ? `${nf3.format(c.taux)} · ${montant(c.valeur)} TND` : <span className="q-ton is-ambre">Taux à lire</span>}</dd></div>
          {!compact && <div><dt>PTFN</dt><dd>{c.ptfn ? montant(c.ptfn) : "–"}</dd></div>}
          {!compact && <div><dt>Exportateur → importateur</dt><dd>{c.exp} → {c.imp}</dd></div>}
        </dl>
      ) : (
        <>
          <dl className="y-dl">
            <div><dt>{cote === "achat" ? "Fournisseur" : "Client"}</dt><dd>{c.tiers}</dd></div>
            <div><dt>Facture</dt><dd>{c.facture} <small>{date(c.date)}</small></dd></div>
            <div><dt>Devise, cours</dt><dd>{c.devise === "TND" ? "TND" : c.cours ? `${c.devise} · ${nf3.format(c.cours)}` : <span className="q-ton is-ambre"><Coins aria-hidden="true" />{c.devise}, cours manquant</span>}</dd></div>
          </dl>
          {!compact && (
            <table className="q-table y-lignes">
              <caption className="sr-only">Produits, {NOM_COTE[cote].toLowerCase()}</caption>
              <thead><tr><th scope="col">Produit</th><th scope="col" className="is-n">Quantité</th><th scope="col" className="is-n">Prix ({c.devise})</th><th scope="col" className="is-n">Total TND</th></tr></thead>
              <tbody>{c.lignes.map((x) => (
                <tr key={x.p}><th scope="row">{x.p}</th><td className="is-n">{qte(x.q)} {x.u}</td><td className="is-n">{nf2.format(x.pu)}</td><td className="is-n">{c.cours ? montant(x.q * x.pu * c.cours) : "–"}</td></tr>
              ))}</tbody>
            </table>
          )}
        </>
      )}
      <p className={`y-piece ${c.piece ? "" : "is-manque"}`}>
        <FileText aria-hidden="true" />
        {c.piece ? <button type="button" className="q-lien" onClick={() => s?.dire(`Pièce ${NOM_COTE[cote].toLowerCase()} ouverte`)}>Pièce {cote === "douane" ? c.num : c.facture}</button> : "Pièce à joindre"}
      </p>
    </section>
  );
}

/** Le bilan d'un lot : quantités, écart, marge, et l'argent qui reste à payer ou à encaisser. */
function BilanLot({ l, base }) {
  const b = bilan(l, base);
  return (
    <dl className="y-bilan">
      <div><dt>Acheté → vendu</dt><dd>{qte(b.qa)} → {l.vente ? qte(b.qv) : "…"} T</dd></div>
      <div className={Math.abs(b.ecart) > 0.0005 && l.vente ? "is-alerte" : ""}><dt>Écart</dt><dd>{l.vente ? `${b.ecart > 0 ? "+" : ""}${qte(b.ecart)} T` : "–"}</dd></div>
      <div className={b.marge !== null && b.marge < 0 ? "is-alerte" : ""}><dt>Marge</dt><dd>{b.marge === null ? "–" : `${montant(b.marge)} ${base}`}</dd></div>
      <div><dt>Reste à payer</dt><dd>{montant(b.resteAPayer)}</dd></div>
      <div><dt>Reste à encaisser</dt><dd>{montant(b.resteAEncaisser)}</dd></div>
    </dl>
  );
}

/** Le lot ouvert : trois volets, son bilan, ses gestes. Il s'ouvre là où on l'a choisi. */
function LotOuvert({ l, s }) {
  const m = manques(l);
  return (
    <div className="y-ouvert">
      {m.length > 0 && (
        <ul className="y-manques" aria-label="À compléter">
          {m.map((x) => <li key={x.cle}><AlertTriangle aria-hidden="true" />{x.lib}</li>)}
        </ul>
      )}
      <div className="y-trois">
        <Cote cote="achat" c={l.achat} l={l} s={s} />
        <Cote cote="douane" c={l.douane} l={l} s={s} />
        <Cote cote="vente" c={l.vente} l={l} s={s} />
      </div>
      <BilanLot l={l} base={s.base} />
      <div className="y-gestes">
        <button type="button" className="q-b is-petit" onClick={() => s.dire("Pièces classées dans Structuration, dossier Stock 2026")}><FolderInput aria-hidden="true" />Classer les pièces</button>
        <button type="button" className="q-b is-petit" onClick={() => s.setCarte({ t: "circuit", l })}><Wallet aria-hidden="true" />Règlements</button>
        <span className="y-reste" />
        <button type="button" className="q-b is-petit" onClick={() => s.setCarte({ t: "suppr", l })}><Trash2 aria-hidden="true" />Supprimer le lot</button>
      </div>
    </div>
  );
}

/** Les cartes du stock : nouveau lot depuis un PDF, modification d'un côté, règlements, suppression. */
function Cartes({ s }) {
  const c = s.carte;
  if (!c) return null;
  const fermer = () => s.setCarte(null);
  if (c.t === "suppr")
    return <Confirmer titre={`Supprimer le lot « ${c.l.nature} » ?`} action="Supprimer le lot" onFermer={fermer} onOui={() => s.supprimer(c.l)}
      texte="L'achat, la vente, la déclaration et leurs pièces jointes disparaissent du stock. Les règlements restent en banque." />;
  if (c.t === "nouveau") return <NouveauLot s={s} onFermer={fermer} />;
  if (c.t === "circuit") return <Circuit l={c.l} base={s.base} onFermer={fermer} />;
  const cote = c.l[c.cote];
  return (
    <Carte titre={`${cote ? "Modifier" : "Saisir"} ${c.cote === "douane" ? "la déclaration" : c.cote === "vente" ? "la vente" : "l'achat"}`} sous={c.l.nature} onFermer={fermer}
      pied={<><button type="button" className="q-b" onClick={fermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (fermer(), s.dire(`${NOM_COTE[c.cote]} enregistré`))}>Enregistrer</button></>}>
      <div className="q-grille">
        {c.cote === "douane" ? (
          <>
            <Champ lib="Numéro de déclaration"><input defaultValue={cote?.num} /></Champ>
            <Champ lib="Date"><input type="date" defaultValue={cote?.date} /></Champ>
            <Champ lib="Taux de change"><input inputMode="decimal" defaultValue={cote?.taux || ""} /></Champ>
            <Champ lib="Valeur en douane (TND)"><input inputMode="decimal" defaultValue={cote?.valeur || ""} /></Champ>
          </>
        ) : (
          <>
            <Champ lib={c.cote === "achat" ? "Fournisseur" : "Client"}><input defaultValue={cote?.tiers} /></Champ>
            <Champ lib="Facture"><input defaultValue={cote?.facture} /></Champ>
            <Champ lib="Date"><input type="date" defaultValue={cote?.date} /></Champ>
            <Champ lib="Cours (TND pour 1 unité)" aide={cote?.devise && cote.devise !== "TND" ? `Cours ${cote.devise} du jour de la facture.` : "1 pour une facture en dinars."}><input inputMode="decimal" defaultValue={cote?.cours || ""} /></Champ>
          </>
        )}
      </div>
      <div className="q-depot"><Upload aria-hidden="true" /><p><b>Déposez la pièce</b> (PDF ou image) ou choisissez-la ; elle sera classée avec le lot.</p></div>
    </Carte>
  );
}

/** Nouveau lot : un PDF qui peut réunir facture d'achat, facture de vente et déclaration ; chaque page est typée, à confirmer. */
function NouveauLot({ s, onFermer }) {
  const [etape, setEtape] = useState(0);
  const [pages, setPages] = useState([
    { n: 1, type: "achat", sur: "haute", lu: "FA-2026-171, Coopérative El Nakhla, 10 T de dattes à 7 050 TND" },
    { n: 2, type: "vente", sur: "moyenne", lu: "FV-0277, Fruits du Sud SARL, 10 T à 2 400 EUR" },
    { n: 3, type: "douane", sur: "faible", lu: "Déclaration 26/EX/005801, type E, taux illisible" },
  ]);
  return (
    <Carte titre="Nouveau lot" sous={etape === 0 ? "Déposez le PDF du lot : chaque page est lue et rangée en achat, vente ou douane." : "Vérifiez le type de chaque page ; un type peu sûr est à confirmer."} large onFermer={onFermer}
      pied={etape === 0
        ? <><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b" onClick={() => (onFermer(), s.dire("Lot vide créé : saisissez l'achat"))}>Saisir à la main</button><button type="button" className="q-b is-plein" onClick={() => setEtape(1)}>Lire le PDF (démo)</button></>
        : <><button type="button" className="q-b" onClick={() => setEtape(0)}>Retour</button><button type="button" className="q-b is-plein" onClick={() => (onFermer(), s.dire("Lot créé : 3 pages lues, cours de la douane à vérifier"))}>Créer le lot</button></>}>
      {etape === 0 ? (
        <div className="q-depot"><Upload aria-hidden="true" /><p><b>Déposez le PDF ici</b> ou choisissez-le. Factures et déclaration scannées ensemble sont acceptées.</p></div>
      ) : (
        <ol className="y-pages">
          {pages.map((p) => (
            <li key={p.n} className={p.sur === "faible" ? "is-doute" : ""}>
              <span className="y-pages__vignette" aria-hidden="true">{p.n}</span>
              <div>
                <div className="q-choix" role="group" aria-label={`Type de la page ${p.n}`}>
                  {["achat", "vente", "douane"].map((t) => <button key={t} type="button" aria-pressed={p.type === t} onClick={() => setPages((x) => x.map((y) => (y.n === p.n ? { ...y, type: t, sur: "haute" } : y)))}>{NOM_COTE[t]}</button>)}
                </div>
                <p>{p.lu}</p>
              </div>
              <span className={`q-ton ${p.sur === "haute" ? "is-vert" : p.sur === "moyenne" ? "is-ambre" : "is-rouge"}`}>{p.sur === "haute" ? "Sûr" : p.sur === "moyenne" ? "À vérifier" : "À confirmer"}</span>
            </li>
          ))}
        </ol>
      )}
    </Carte>
  );
}

/** Les règlements d'un lot : ce qui est payé au fournisseur, encaissé du client, rapproché en banque. */
function Circuit({ l, base, onFermer }) {
  const b = bilan(l, base);
  return (
    <Carte titre="Règlements du lot" sous={`${l.nature} : l'argent du fournisseur au client.`} onFermer={onFermer} teinte="var(--vert)"
      pied={<button type="button" className="q-b is-plein" onClick={onFermer}>Fermer</button>}>
      <table className="q-table">
        <tbody>
          <tr><th scope="row">Facture d'achat {l.achat?.facture}</th><td className="is-n">{montant(b.achat)} {base}</td></tr>
          <tr><th scope="row">Payé au fournisseur (banque)</th><td className="is-n">{montant(l.paye / (base === "USD" ? USD_TND : 1))}</td></tr>
          <tr><th scope="row">Reste à payer</th><td className={`is-n ${b.resteAPayer ? "is-rouge" : ""}`}>{montant(b.resteAPayer)}</td></tr>
          <tr><th scope="row">Facture de vente {l.vente?.facture ?? ""}</th><td className="is-n">{montant(b.vente)}</td></tr>
          <tr><th scope="row">Encaissé du client (banque)</th><td className="is-n">{montant(l.encaisse / (base === "USD" ? USD_TND : 1))}</td></tr>
          <tr><th scope="row">Reste à encaisser</th><td className={`is-n ${b.resteAEncaisser ? "is-rouge" : ""}`}>{montant(b.resteAEncaisser)}</td></tr>
        </tbody>
      </table>
      <p className="q-doux">Les règlements viennent de la Banque : un paiement non rapproché n'apparaît pas ici.</p>
    </Carte>
  );
}

function Chiffres({ s }) {
  const t = totaux(s.lots, s.base);
  return (
    <div className="y-chiffres">
      <div className="is-fort"><span>Acheté → vendu</span><b>{qte(t.qa)} → {qte(t.qv)} <small>T</small></b><small>Reste en stock : {qte(t.qa - t.qv)} T</small></div>
      <div><span>Marge des lots vendus</span><b>{montant(t.marge)} <small>{s.base}</small></b><small>{t.cours ? `${t.cours} cours manquant${t.cours > 1 ? "s" : ""} : marge partielle` : "Tous les cours sont saisis"}</small></div>
      <div><span>À encaisser · à payer</span><b>{montant(t.encaisser)}</b><small>Reste à payer : {montant(t.payer)}</small></div>
    </div>
  );
}

/* ---------------------------------------------------------------- 1. Le registre */
function Registre() {
  const s = useStock();
  const [ouvert, setOuvert] = useState("L2");
  const [vue, setVue] = useState("lots");
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Stock", onClick: () => {} }} />
      <Tete s={s} titre="Amilcar Conseil (démo)" sous="Un lot par ligne. Cliquez un lot : son achat, sa douane et sa vente s'ouvrent juste dessous." />
      <Chiffres s={s} />
      <Outils s={s} extra={
        <div className="q-choix is-sombre" role="group" aria-label="Présentation">
          {[["lots", "Lots"], ["recap", "Récapitulatif"]].map(([k, t]) => <button key={k} type="button" aria-pressed={vue === k} onClick={() => setVue(k)}>{t}</button>)}
        </div>} />
      {vue === "lots" ? (
        <ol className="y1-registre">
          {s.visibles.map((l) => {
            const b = bilan(l, s.base);
            const m = manques(l);
            const o = ouvert === l.id;
            return (
              <li key={l.id} className={o ? "is-ouvert" : ""}>
                <button type="button" className="y1-ligne" aria-expanded={o} onClick={() => setOuvert(o ? null : l.id)}>
                  <span className="y1-nature"><b>{l.nature}</b><small>{l.achat?.tiers} → {l.vente?.tiers ?? "à vendre"}</small></span>
                  <span className="y1-n">{qte(b.qa)} → {l.vente ? qte(b.qv) : "…"} T</span>
                  <span className={`y1-n ${l.vente && Math.abs(b.ecart) > 0.0005 ? "is-rouge" : ""}`}>{l.vente ? `${b.ecart > 0 ? "+" : ""}${qte(b.ecart)}` : "–"}</span>
                  <span className="y1-n">{b.marge === null ? "–" : montant(b.marge)}</span>
                  <span className="y1-etat">{m.length ? <span className="q-ton is-ambre">{m.length} à compléter</span> : <span className="q-ton is-vert"><Check aria-hidden="true" />Complet</span>}</span>
                  <ChevronDown className="y1-fleche" aria-hidden="true" />
                </button>
                {o && <LotOuvert l={l} s={s} />}
              </li>
            );
          })}
          {!s.visibles.length && <li className="q-vide">Aucun lot ne correspond à cette recherche.</li>}
        </ol>
      ) : (
        <div className="y-feuille q-defile">
          <table className="q-table">
            <caption className="sr-only">Récapitulatif des lots</caption>
            <thead><tr><th scope="col">Lot</th><th scope="col">Achat</th><th scope="col" className="is-n">Qté</th><th scope="col" className="is-n">Achat {s.base}</th><th scope="col">Douane</th><th scope="col">Vente</th><th scope="col" className="is-n">Qté</th><th scope="col" className="is-n">Vente {s.base}</th><th scope="col" className="is-n">Écart</th><th scope="col" className="is-n">Marge</th></tr></thead>
            <tbody>{s.visibles.map((l) => { const b = bilan(l, s.base); return (
              <tr key={l.id}><th scope="row">{l.nature}</th><td>{l.achat?.facture}</td><td className="is-n">{qte(b.qa)}</td><td className="is-n">{montant(b.achat)}</td><td>{l.douane?.num ?? "–"}</td><td>{l.vente?.facture ?? "–"}</td><td className="is-n">{l.vente ? qte(b.qv) : "–"}</td><td className="is-n">{montant(b.vente)}</td><td className="is-n">{l.vente ? qte(b.ecart) : "–"}</td><td className="is-n">{b.marge === null ? "–" : montant(b.marge)}</td></tr>
            ); })}</tbody>
          </table>
        </div>
      )}
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Les fiches de lot */
function Fiches() {
  const s = useStock();
  const [ouverte, setOuverte] = useState(null);
  const aFaire = s.visibles.filter((l) => manques(l).length);
  const complets = s.visibles.filter((l) => !manques(l).length);
  const fiche = (l) => {
    const b = bilan(l, s.base);
    const m = manques(l);
    const o = ouverte === l.id;
    return (
      <li key={l.id} className={`y2-fiche ${o ? "is-ouverte" : ""}`}>
        <button type="button" className="y2-fiche__tete" aria-expanded={o} onClick={() => setOuverte(o ? null : l.id)}>
          <span><small>{date(l.achat?.date)}</small><b>{l.nature}</b></span>
          {l.vente && Math.abs(b.ecart) > 0.0005 && <span className="y2-tampon">Écart {b.ecart > 0 ? "+" : ""}{qte(b.ecart)} T</span>}
        </button>
        <ol className="y2-cases" aria-label="Achat, douane, vente">
          {["achat", "douane", "vente"].map((k) => {
            const c = l[k];
            const Icone = CoteIcone[k];
            const faute = !c || !c.piece || (k !== "douane" && c && !c.cours) || (k === "douane" && c && !c.taux);
            return (
              <li key={k} className={!c ? "is-vide" : faute ? "is-faute" : "is-ok"}>
                <Icone aria-hidden="true" />
                <span><b>{NOM_COTE[k]}</b><small>{!c ? (k === "vente" ? "À venir" : "Absente") : k === "douane" ? c.num : `${c.tiers}`}</small></span>
              </li>
            );
          })}
        </ol>
        {!o && (
          <p className="y2-pied">
            {m.length ? <><AlertTriangle aria-hidden="true" />{m[0].lib}{m.length > 1 ? `, et ${m.length - 1} autre${m.length > 2 ? "s" : ""}` : ""}</> : <><Check aria-hidden="true" />Marge {montant(b.marge)} {s.base}</>}
          </p>
        )}
        {o && <LotOuvert l={l} s={s} />}
      </li>
    );
  };
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Stock", onClick: () => {} }} />
      <Tete s={s} titre="Amilcar Conseil (démo)" sous="Une fiche par lot : achat, douane, vente. Ce qui manque se voit sur la fiche ; les fiches à compléter passent devant." />
      <Chiffres s={s} />
      <Outils s={s} />
      {aFaire.length > 0 && (<section className="y2-pile" aria-labelledby="y2-a"><h2 id="y2-a">À compléter <small>{aFaire.length}</small></h2><ul className="y2-fiches">{aFaire.map(fiche)}</ul></section>)}
      {complets.length > 0 && (<section className="y2-pile" aria-labelledby="y2-c"><h2 id="y2-c">Complets <small>{complets.length}</small></h2><ul className="y2-fiches">{complets.map(fiche)}</ul></section>)}
      {!s.visibles.length && <p className="q-vide y-sombre">Aucun lot ne correspond à cette recherche.</p>}
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 3. Le circuit */
function CircuitVue() {
  const s = useStock();
  const [ouvert, setOuvert] = useState(null);
  const t = totaux(s.lots, s.base);
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Stock", onClick: () => {} }} />
      <Tete s={s} titre="Amilcar Conseil (démo)" sous="Chaque lot suit l'argent : payé au fournisseur, dédouané, vendu, encaissé. Ce qui reste dû est en tête." />
      <div className="y3-dus">
        <div><Wallet aria-hidden="true" /><span>Reste à payer aux fournisseurs</span><b>{montant(t.payer)} <small>{s.base}</small></b></div>
        <div><Wallet aria-hidden="true" /><span>Reste à encaisser des clients</span><b>{montant(t.encaisser)} <small>{s.base}</small></b></div>
        <div><Scale aria-hidden="true" /><span>Marge des lots vendus</span><b>{montant(t.marge)} <small>{s.base}</small></b></div>
      </div>
      <Outils s={s} />
      <ol className="y3-lots">
        {s.visibles.map((l) => {
          const b = bilan(l, s.base);
          const o = ouvert === l.id;
          const etapes = [
            { k: "paye", lib: "Payé", ok: b.resteAPayer < 0.5, dit: b.resteAPayer < 0.5 ? l.achat?.tiers : `Reste ${montant(b.resteAPayer)}` },
            { k: "achat", lib: "Acheté", ok: !!l.achat?.piece && !!l.achat?.cours, dit: `${qte(b.qa)} T` },
            { k: "douane", lib: "Dédouané", ok: !!l.douane?.taux && !!l.douane?.piece, dit: l.douane ? l.douane.num : "Absente" },
            { k: "vente", lib: "Vendu", ok: !!l.vente?.cours && !!l.vente?.piece, dit: l.vente ? `${qte(b.qv)} T` : "À venir" },
            { k: "encaisse", lib: "Encaissé", ok: !!l.vente && b.resteAEncaisser < 0.5, dit: !l.vente ? "–" : b.resteAEncaisser < 0.5 ? l.vente.tiers : `Reste ${montant(b.resteAEncaisser)}` },
          ];
          return (
            <li key={l.id} className={o ? "is-ouvert" : ""}>
              <button type="button" className="y3-tete" aria-expanded={o} onClick={() => setOuvert(o ? null : l.id)}>
                <b>{l.nature}</b><small>{date(l.achat?.date)}</small>
                <span className="y3-marge">{b.marge === null ? "Marge à venir" : `Marge ${montant(b.marge)}`}</span>
                <ChevronDown aria-hidden="true" />
              </button>
              <ol className="y3-flux" aria-label={`Circuit du lot ${l.nature}`}>
                {etapes.map((e, i) => (
                  <li key={e.k} className={e.ok ? "is-ok" : "is-attente"}>
                    <span className="y3-pastille" aria-hidden="true">{e.ok ? <Check /> : i + 1}</span>
                    <span><b>{e.lib}</b><small>{e.dit}</small></span>
                    {i < etapes.length - 1 && <ArrowRight className="y3-fleche" aria-hidden="true" />}
                  </li>
                ))}
              </ol>
              {o && <LotOuvert l={l} s={s} />}
            </li>
          );
        })}
      </ol>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Écran : les sociétés */
function Societes() {
  return (
    <main className="q-page">
      <Coin />
      <header className="u-tete"><div><h1>Stock</h1><p>Les sociétés qui achètent et revendent de la marchandise. Choisissez celle dont vous tenez les lots.</p></div></header>
      <ul className="y0-chemises">
        {SOCIETES.map((x) => (
          <li key={x.id}>
            <a href="?d=1">
              <span className="y0-code">{x.code}</span><b>{x.nom}</b>
              <small>{x.lots ? `${x.lots} lot${x.lots > 1 ? "s" : ""}` : "Aucun lot"}{x.manque ? `, ${x.manque} à compléter` : ""}</small>
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.y-sombre { color:var(--doux); border-color:var(--trait); }
.y-outils { display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin-top:22px; }
.y-chiffres { display:grid; grid-template-columns:1.3fr 1fr 1fr; gap:14px; margin-top:24px; }
.y-chiffres > div { display:grid; gap:2px; padding:16px 20px; border-radius:16px; background:var(--tapis-2); }
.y-chiffres > div.is-fort { background:var(--carte); color:var(--encre); }
.y-chiffres span { color:var(--doux); font-size:14px; font-weight:600; }
.y-chiffres .is-fort span, .y-chiffres .is-fort small { color:var(--gris); }
.y-chiffres b { font:800 clamp(26px, 2.8vw, 38px) var(--titre); font-variant-numeric:tabular-nums; }
.y-chiffres b small { font-size:.55em; }
.y-chiffres > div > small { color:var(--doux); font-size:13px; }
.y-feuille { margin-top:16px; padding:8px 14px 14px; border-radius:16px; background:var(--carte); color:var(--encre); }
/* lot ouvert */
.y-ouvert { display:grid; gap:14px; padding:4px 18px 18px; color:var(--encre); }
.y-manques { display:flex; flex-wrap:wrap; gap:6px; margin:0; padding:0; list-style:none; }
.y-manques li { display:inline-flex; align-items:center; gap:6px; padding:4px 10px; border-radius:8px; background:var(--ambre-pale); color:var(--ambre); font-size:13.5px; font-weight:600; }
.y-manques svg { width:15px; height:15px; }
.y-trois { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:12px; }
.y-cote { display:grid; align-content:start; gap:8px; min-width:0; padding:14px 16px; border:1px solid var(--filet); border-radius:14px; background:var(--pale); }
.y-cote.is-vide { border-style:dashed; background:none; color:var(--gris); }
.y-cote.is-vide p { margin:0; }
.y-cote h4 { display:flex; align-items:center; gap:8px; margin:0; color:var(--encre); font:800 20px var(--titre); }
.y-cote h4 .q-menu__bouton { width:30px; height:30px; margin-left:auto; }
.y-cote h4 svg { width:18px; height:18px; }
.y-dl { display:grid; gap:6px; margin:0; }
.y-dl > div { display:grid; grid-template-columns:120px minmax(0, 1fr); gap:8px; font-size:14px; }
.y-dl dt { color:var(--gris); }
.y-dl dd { margin:0; font-weight:600; overflow-wrap:anywhere; }
.y-dl small { color:var(--gris); font-weight:500; }
.y-lignes { font-size:13px; } .y-lignes th, .y-lignes td { padding:5px 6px; background:none; }
.y-piece { display:flex; align-items:center; gap:6px; margin:0; font-size:13.5px; }
.y-piece svg { width:15px; height:15px; color:var(--gris); }
.y-piece.is-manque { color:var(--ambre); font-weight:600; } .y-piece.is-manque svg { color:var(--ambre); }
.y-bilan { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:10px; margin:0; padding:12px 16px; border-radius:12px; background:var(--pale); }
.y-bilan > div { display:grid; gap:2px; }
.y-bilan dt { color:var(--gris); font-size:12.5px; font-weight:600; }
.y-bilan dd { margin:0; font:800 20px var(--titre); font-variant-numeric:tabular-nums; }
.y-bilan .is-alerte dd { color:var(--rouge); }
.y-gestes { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.y-reste { flex:1; }
.y-pages { display:grid; gap:10px; margin:0; padding:0; list-style:none; }
.y-pages > li { display:grid; grid-template-columns:54px minmax(0, 1fr) auto; align-items:center; gap:14px; padding:10px 12px; border:1px solid var(--filet); border-radius:12px; }
.y-pages > li.is-doute { border-color:var(--rouge); }
.y-pages__vignette { display:grid; height:70px; place-items:center; border:1px solid var(--ligne); border-radius:6px; background:var(--pale); color:var(--gris); font:800 22px var(--titre); }
.y-pages p { margin:6px 0 0; color:var(--gris); font-size:13.5px; }
/* 1. registre */
.y1-registre { display:grid; gap:6px; margin:16px 0 0; padding:0; list-style:none; }
.y1-registre > li:not(.q-vide) { border-radius:14px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.y1-ligne { display:grid; grid-template-columns:minmax(0, 2.2fr) 150px 90px 140px 150px 24px; align-items:center; gap:12px; width:100%; padding:12px 16px; border:0; background:none; text-align:left; }
.y1-nature { display:grid; min-width:0; }
.y1-nature b { font-weight:700; }
.y1-nature small { overflow:hidden; color:var(--gris); text-overflow:ellipsis; white-space:nowrap; }
.y1-n { text-align:right; font-variant-numeric:tabular-nums; }
.y1-etat { justify-self:end; }
.y1-fleche { color:var(--gris); transition:transform .2s var(--courbe); }
.is-ouvert > .y1-ligne .y1-fleche { transform:rotate(180deg); }
.is-ouvert > .y1-ligne { border-bottom:1px solid var(--filet); }
/* 2. fiches */
.y2-pile { margin-top:26px; }
.y2-pile h2 { margin:0 0 10px; color:var(--clair); font:800 26px var(--titre); }
.y2-pile h2 small { color:var(--doux); font-size:.7em; }
.y2-fiches { display:grid; grid-template-columns:repeat(auto-fill, minmax(330px, 1fr)); gap:14px; margin:0; padding:0; list-style:none; }
.y2-fiche { position:relative; display:grid; align-content:start; gap:10px; padding:14px 16px 12px 22px; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.y2-fiche::before { content:""; position:absolute; inset:0 auto 0 0; width:7px; border-radius:16px 0 0 16px; background:var(--kraft); }
.y2-fiche.is-ouverte { grid-column:1 / -1; }
.y2-fiche.is-ouverte .y-ouvert { padding:4px 0 4px; }
.y2-fiche__tete { display:flex; align-items:flex-start; justify-content:space-between; gap:10px; padding:0; border:0; background:none; text-align:left; }
.y2-fiche__tete > span:first-child { display:grid; }
.y2-fiche__tete small { color:var(--gris); font-size:12.5px; }
.y2-fiche__tete b { font:800 24px/1.05 var(--titre); }
.y2-tampon { padding:2px 8px; border:2px solid var(--rouge); border-radius:6px; color:var(--rouge); font:800 15px var(--titre); transform:rotate(3deg); white-space:nowrap; }
.y2-cases { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:6px; margin:0; padding:0; list-style:none; }
.y2-cases li { display:flex; align-items:flex-start; gap:7px; min-width:0; padding:8px; border-radius:10px; background:var(--vert-pale); }
.y2-cases li.is-faute { background:var(--ambre-pale); }
.y2-cases li.is-vide { border:1px dashed var(--ligne); background:none; color:var(--gris); }
.y2-cases li > span { display:grid; min-width:0; }
.y2-cases b { font-size:13.5px; }
.y2-cases small { overflow:hidden; color:var(--gris); font-size:12px; text-overflow:ellipsis; white-space:nowrap; }
.y2-cases svg { width:16px; height:16px; margin-top:2px; }
.y2-cases .is-ok svg { color:var(--vert); } .y2-cases .is-faute svg { color:var(--ambre); }
.y2-pied { display:flex; align-items:center; gap:6px; margin:0; color:var(--gris); font-size:13.5px; }
.y2-pied svg { width:15px; height:15px; }
/* 3. circuit */
.y3-dus { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:14px; margin-top:24px; }
.y3-dus > div { display:grid; grid-template-columns:auto 1fr; align-items:center; gap:2px 12px; padding:16px 20px; border-radius:16px; background:var(--carte); color:var(--encre); }
.y3-dus svg { grid-row:span 2; width:26px; height:26px; color:var(--kraft-2); }
.y3-dus span { color:var(--gris); font-size:14px; font-weight:600; }
.y3-dus b { font:800 30px var(--titre); font-variant-numeric:tabular-nums; } .y3-dus b small { font-size:.55em; }
.y3-lots { display:grid; gap:10px; margin:16px 0 0; padding:0; list-style:none; }
.y3-lots > li { border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.y3-tete { display:flex; align-items:baseline; gap:10px; width:100%; padding:14px 18px 4px; border:0; background:none; text-align:left; }
.y3-tete b { font:800 22px var(--titre); }
.y3-tete small { color:var(--gris); }
.y3-marge { margin-left:auto; font-weight:700; font-variant-numeric:tabular-nums; }
.y3-tete svg { align-self:center; color:var(--gris); }
.y3-flux { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:4px; margin:0; padding:8px 18px 16px; list-style:none; }
.y3-flux li { position:relative; display:flex; align-items:center; gap:8px; min-width:0; padding:8px 10px; border-radius:10px; background:var(--pale); }
.y3-flux li.is-ok { background:var(--vert-pale); }
.y3-flux li.is-attente { background:var(--ambre-pale); }
.y3-flux li > span:nth-child(2) { display:grid; min-width:0; }
.y3-flux b { font-size:13.5px; } .y3-flux small { overflow:hidden; color:var(--gris); font-size:12px; text-overflow:ellipsis; white-space:nowrap; }
.y3-pastille { display:grid; width:24px; height:24px; flex:none; place-items:center; border-radius:50%; background:#fff; font-size:12px; font-weight:700; }
.y3-pastille svg { width:14px; height:14px; color:var(--vert); }
.y3-fleche { position:absolute; right:-11px; z-index:1; width:16px !important; height:16px !important; color:var(--gris); }
/* sociétés */
.y0-chemises { display:grid; grid-template-columns:repeat(auto-fill, minmax(280px, 1fr)); gap:14px; margin:26px 0 0; padding:0; list-style:none; }
.y0-chemises a { display:grid; gap:2px; padding:16px 20px; border-left:7px solid var(--kraft); border-radius:16px; background:var(--carte); color:var(--encre); text-decoration:none; }
.y0-code { color:var(--gris); font:800 24px var(--titre); }
.y0-chemises small { color:var(--gris); }
@media (max-width: 1100px) {
  .y-trois { grid-template-columns:minmax(0, 1fr); }
  .y-bilan { grid-template-columns:repeat(3, minmax(0, 1fr)); }
  .y1-ligne { grid-template-columns:minmax(0, 1fr) 120px 24px; }
  .y1-ligne > .y1-n:nth-child(n+3), .y1-ligne > .y1-n:nth-child(4) { display:none; }
  .y1-ligne .y1-etat { grid-column:1; justify-self:start; }
  .y3-flux { grid-template-columns:repeat(3, minmax(0, 1fr)); }
  .y3-fleche { display:none; }
}
@media (max-width: 767px) {
  .y-chiffres, .y3-dus { grid-template-columns:minmax(0, 1fr); }
  .y-bilan { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .y1-ligne { grid-template-columns:minmax(0, 1fr) 24px; }
  .y1-ligne > .y1-n { display:none; }
  .y-ouvert { padding:4px 12px 14px; }
  .y2-fiches { grid-template-columns:minmax(0, 1fr); }
  .y3-flux { grid-template-columns:minmax(0, 1fr); }
  .y-pages > li { grid-template-columns:40px minmax(0, 1fr); }
  .y-pages > li > .q-ton { grid-column:2; justify-self:start; }
  .y-dl > div { grid-template-columns:minmax(0, 1fr); gap:0; }
}
@media (prefers-reduced-motion: reduce) { .y1-fleche { transition:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [{ id: "0", lib: "Sociétés" }, { id: "1", lib: "1 · Le registre" }, { id: "2", lib: "2 · Les fiches de lot" }, { id: "3", lib: "3 · Le circuit" }];
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => (d === "0" ? <Societes /> : d === "1" ? <Registre key="1" /> : d === "2" ? <Fiches key="2" /> : <CircuitVue key="3" />)} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
