// Maquette (non livrée) : le Suivi fournisseur (/fournisseurs et /fournisseurs/:societeId) refait de zéro sur la table (tapis encre,
// feuilles blanches, Big Shoulders Display et Familjen Grotesk), avec l'en-tête « ligne de compte ». Rien de l'ancien écran : ni
// bandeau à métriques, ni tableau à 19 colonnes et cellules fusionnées, ni volet latéral de règlement, ni fenêtres grises.
// On garde seulement ce qui existe : les factures d'achat viennent du stock (fournisseur, n°, date, devise, cours, quantité,
// désignation, prix, montant, facture de vente et déclaration liées) ; les règlements (date, mode, référence, banque, devise, cours,
// retenue à la source en taux, n° et montant, note) couvrent une ou plusieurs factures (affectations) ; brut = factures couvertes,
// viré = brut − retenue ; le rapprochement avec un paiement du suivi bancaire ; le suivi d'une facture (proforma, date, montant et
// quantité de la proforma, état, titre, chargement, vu passé) ; les proformas (quantité annoncée, facturée, reste) ; les n° de
// facture en doublon ; le règlement daté avant sa facture ; le regroupement de deux écritures d'un fournisseur ; l'import d'un état
// Excel ; l'export Excel.
//   1. Le compte : chaque fournisseur est un compte ; ouvert, c'est son grand-livre (factures et règlements, solde courant).
//   2. Les factures à régler : les factures en attente sont des fiches qu'on coche ; le règlement se compose sous elles.
//   3. Le dossier d'achat : chaque facture suit son circuit, de la proforma au paiement passé en banque.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertTriangle, ArrowRight, Check, ChevronDown, ClipboardList, Download, FileSpreadsheet, Landmark, Link2, Merge, Pencil, Plus,
  Search, Trash2, Upload,
} from "lucide-react";
import { Carte, Champ, Coin, Confirmer, Demo, Entete, Menu, sansAccents, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const nf3 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const r3 = (n) => Math.round(n * 1000) / 1000;
const montant = (n) => (Math.abs(n) < 0.0005 ? "–" : `${n < 0 ? "−" : ""}${nf3.format(Math.abs(n))}`);
const qte = (n) => new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(n);
const date = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "–");
const MODES = { virement: "Virement", cheque: "Chèque", effet: "Effet", especes: "Espèces", autre: "Autre" };

const FOURNISSEURS = [
  { cle: "nakhla", nom: "Coopérative El Nakhla" },
  { cle: "benammar", nom: "Huilerie Ben Ammar" },
  { cle: "medmin", nom: "Mediterranean Minerals Ltd" },
  { cle: "agri", nom: "Agri Kairouan" },
];
const suivi = (x = {}) => ({ pro: "", dPro: null, mPro: 0, qPro: 0, ePro: "", titre: "", charg: "", vu: "", ...x });
const FACTURES = [
  { id: "f1", f: "nakhla", num: "FA-2026-118", d: "2026-09-04", dev: "TND", q: 24, des: "Dattes branchées cat. I", pu: 6200, mt: 148800, vente: "FV-0231", douane: "26/EX/004512", suivi: suivi({ pro: "PRO-EN-07", dPro: "2026-08-20", mPro: 372000, qPro: 60, ePro: "En cours", charg: "Chargé", vu: "Visé" }) },
  { id: "f2", f: "nakhla", num: "FA-2026-162", d: "2026-11-29", dev: "TND", q: 12, des: "Dattes conditionnées 5 kg", pu: 7100, mt: 85200, vente: "FV-0270", douane: "26/EX/005630", suivi: suivi({ pro: "PRO-EN-07", charg: "Chargé" }) },
  { id: "f3", f: "nakhla", num: "FA-2026-171", d: "2026-12-10", dev: "TND", q: 10, des: "Dattes branchées cat. I", pu: 7050, mt: 70500, vente: "", douane: "", suivi: suivi({ pro: "PRO-EN-07" }) },
  { id: "f4", f: "benammar", num: "FA-2026-131", d: "2026-10-02", dev: "TND", q: 18, des: "Huile d'olive EVOO vrac", pu: 14500, mt: 261000, vente: "FV-0244", douane: "26/EX/004871", suivi: suivi({ pro: "PRO-BA-12", dPro: "2026-09-15", mPro: 261000, qPro: 18, ePro: "Clôturée", charg: "Chargé", titre: "TE-26-3381", vu: "Visé" }) },
  { id: "f5", f: "medmin", num: "PI-77810", d: "2026-10-21", dev: "USD", cours: 3.115, q: 400, des: "Phosphate 30 % P2O5 et sacs", pu: 166.5, mt: 66600, vente: "", douane: "26/IM/011204", suivi: suivi({ pro: "MM-PF-2026-44", dPro: "2026-09-30", mPro: 66600, qPro: 400, ePro: "Clôturée", charg: "Débarqué", titre: "TI-26-0912", vu: "Visé" }) },
  { id: "f6", f: "agri", num: "FA-2026-150", d: "2026-11-08", dev: "TND", q: 6.5, des: "Tomate séchée calibre 2", pu: 9800, mt: 63700, vente: "FV-0262", douane: "", suivi: suivi() },
  { id: "f7", f: "agri", num: "FA-2026-150", d: "2026-11-22", dev: "TND", q: 2, des: "Tomate séchée calibre 2", pu: 9800, mt: 19600, vente: "", douane: "", suivi: suivi() },
];
const REGLEMENTS = [
  { id: "r1", f: "nakhla", d: "2026-10-03", mode: "virement", ref: "VE-4401", banque: "BIAT", dev: "TND", rsTaux: 0, rsNum: "", aff: [{ fac: "f1", mt: 148800 }], banqueOk: true, note: "" },
  { id: "r2", f: "medmin", d: "2026-10-29", mode: "virement", ref: "SW-0312", banque: "Attijari", dev: "USD", cours: 3.118, rsTaux: 0, rsNum: "", aff: [{ fac: "f5", mt: 66600 }], banqueOk: true, note: "" },
  { id: "r3", f: "benammar", d: "2026-09-28", mode: "cheque", ref: "0004433", banque: "BIAT", dev: "TND", rsTaux: 1.5, rsNum: "RS-2026-041", aff: [{ fac: "f4", mt: 141000 }], banqueOk: false, note: "Avance à la commande" },
];
/** Paiements du suivi bancaire sans règlement en face (ils arrivent de la Banque). */
const PAIEMENTS = [
  { id: "m5", f: "benammar", d: "2026-10-15", mt: 120000, ref: "VE-4423", banque: "BIAT", dev: "TND" },
  { id: "m9", f: "agri", d: "2026-11-12", mt: 63700, ref: "VE-4502", banque: "BIAT", dev: "TND" },
  { id: "m14", f: "nakhla", d: "2026-12-02", mt: 85200, ref: "VE-4588", banque: "BIAT", dev: "TND" },
];
const SOCIETES = [
  { id: "s1", code: "DEMO-02", nom: "Amilcar Conseil (démo)", fournisseurs: 4, impayees: 4, soldes: "275 700,000 TND", rapprocher: 3, doublons: 1 },
  { id: "s2", code: "DEV-001", nom: "Atlas Conseil SARL", fournisseurs: 7, impayees: 0, soldes: "", rapprocher: 0, doublons: 0 },
  { id: "s3", code: "DEV-009", nom: "Nour Distribution", fournisseurs: 12, impayees: 9, soldes: "412 380,500 TND, 18 400,000 EUR", rapprocher: 2, doublons: 0 },
  { id: "s4", code: "DEMO-11", nom: "Atelier Food Lab (démo)", fournisseurs: 0, impayees: 0, soldes: "", rapprocher: 0, doublons: 0 },
];

const brut = (r) => r3(r.aff.reduce((t, a) => t + a.mt, 0));
const rs = (r) => r3((brut(r) * r.rsTaux) / 100);
const vire = (r) => r3(brut(r) - rs(r));
function soldeFacture(f, regs) {
  const regle = r3(regs.reduce((t, r) => t + r.aff.filter((a) => a.fac === f.id).reduce((u, a) => u + a.mt, 0), 0));
  const reste = r3(f.mt - regle);
  return { regle, reste, statut: reste < 0.0005 ? "reglee" : regle > 0 ? "partielle" : "a_regler" };
}
const STATUT = { reglee: { lib: "Réglée", ton: "is-vert" }, partielle: { lib: "Partielle", ton: "is-ambre" }, a_regler: { lib: "À régler", ton: "is-rouge" } };
/** Une même facture saisie deux fois : même n°, même fournisseur. */
const doublons = (facs) => new Set(facs.filter((f) => facs.some((g) => g.id !== f.id && g.f === f.f && g.num === f.num)).map((f) => f.id));
const avantFacture = (r, facs) => r.aff.some((a) => (facs.find((f) => f.id === a.fac)?.d ?? "") > r.d);

/* ---------------------------------------------------------------- État commun */
function useFournisseurs() {
  const [regs, setRegs] = useState(REGLEMENTS);
  const [facs, setFacs] = useState(FACTURES);
  const [paiements, setPaiements] = useState(PAIEMENTS);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState(null);
  const [carte, setCarte] = useState(null);
  const [dire, annonce] = useAnnonce();
  const dbl = doublons(facs);
  const etat = (f) => soldeFacture(f, regs);
  const recap = FOURNISSEURS.map((x) => {
    const fs = facs.filter((f) => f.f === x.cle);
    const devs = [...new Set(fs.map((f) => f.dev))];
    return {
      ...x, factures: fs, devs,
      totaux: devs.map((dev) => {
        const d = fs.filter((f) => f.dev === dev);
        const rr = regs.filter((r) => r.f === x.cle && r.dev === dev);
        return { dev, facture: r3(d.reduce((t, f) => t + f.mt, 0)), regle: r3(d.reduce((t, f) => t + etat(f).regle, 0)), rs: r3(rr.reduce((t, r) => t + rs(r), 0)), solde: r3(d.reduce((t, f) => t + etat(f).reste, 0)) };
      }),
      impayees: fs.filter((f) => etat(f).statut !== "reglee").length,
      paiements: paiements.filter((p) => p.f === x.cle),
      alerte: fs.some((f) => dbl.has(f.id)) || regs.some((r) => r.f === x.cle && avantFacture(r, facs)),
    };
  });
  const enregistrer = (r, paiementId) => {
    setRegs((x) => (r.id ? x.map((y) => (y.id === r.id ? r : y)) : [...x, { ...r, id: `r${Date.now()}` }]));
    if (paiementId) setPaiements((x) => x.filter((p) => p.id !== paiementId));
    dire(r.id ? "Règlement modifié" : paiementId ? "Règlement enregistré et rapproché du paiement en banque" : "Règlement enregistré");
  };
  const supprimer = (r) => {
    const avant = regs;
    setRegs((x) => x.filter((y) => y.id !== r.id));
    dire(`Règlement du ${date(r.d)} supprimé : ses factures redeviennent à régler`, () => setRegs(avant));
  };
  const majSuivi = (id, s2) => (setFacs((x) => x.map((f) => (f.id === id ? { ...f, suivi: s2 } : f))), dire("Suivi enregistré"));
  const cherche = (x) => sansAccents(`${x.nom} ${x.factures.map((f) => f.num).join(" ")}`).includes(sansAccents(q));
  const soldeTotal = (dev) => r3(facs.filter((f) => f.dev === dev).reduce((t, f) => t + etat(f).reste, 0));
  return { regs, facs, paiements, q, setQ, filtre, setFiltre, carte, setCarte, dire, annonce, dbl, etat, recap, enregistrer, supprimer, majSuivi, cherche, soldeTotal };
}

/* ---------------------------------------------------------------- Pièces communes */
function EnteteFournisseurs({ s, phrase }) {
  const f = (k) => () => s.setFiltre(s.filtre === k ? null : k);
  const impayees = s.facs.filter((x) => s.etat(x).statut !== "reglee").length;
  return (
    <Entete
      surtitre="DEMO-02, suivi fournisseur"
      titre="Amilcar Conseil (démo)"
      phrase={phrase}
      totaux={[
        { n: impayees, lib: "factures à régler", actif: s.filtre === "regler", onClick: f("regler") },
        { n: s.paiements.length, lib: "paiements en banque à rapprocher", alerte: s.paiements.length > 0, actif: s.filtre === "banque", onClick: f("banque") },
        { n: montant(s.soldeTotal("TND")), lib: "dus en TND" },
        ...(s.soldeTotal("USD") ? [{ n: montant(s.soldeTotal("USD")), lib: "dus en USD" }] : []),
      ]}
      outils={
        <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher un fournisseur</span>
          <input type="search" value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder="Fournisseur, n° de facture" />
        </label>
      }
      actions={
        <>
          <button type="button" className="lc-b" onClick={() => s.setCarte({ t: "fusion" })}><Merge aria-hidden="true" />Regrouper</button>
          <button type="button" className="lc-b" onClick={() => s.dire("État fournisseur exporté en Excel")}><Download aria-hidden="true" />Excel</button>
          <button type="button" className="lc-b is-plein" onClick={() => s.setCarte({ t: "import" })}><Upload aria-hidden="true" />Importer un état</button>
        </>
      }
    />
  );
}

/** Un montant par devise : les devises ne s'additionnent pas. */
const parDevise = (totaux, k) => totaux.filter((t) => t[k]).map((t) => `${montant(t[k])} ${t.dev}`).join(", ") || "–";

/** Le règlement se compose là où il est demandé : factures cochées (montant proposé = reste dû), retenue, mode, banque. */
function Reglement({ s, four, choix = [], paiement, existant, onFermer }) {
  const ouvertes = four.factures.filter((f) => s.etat(f).statut !== "reglee" || existant?.aff.some((a) => a.fac === f.id));
  const reste = (f) => r3(s.etat(f).reste + (existant?.aff.find((a) => a.fac === f.id)?.mt ?? 0));
  const [aff, setAff] = useState(() => Object.fromEntries(existant ? existant.aff.map((a) => [a.fac, a.mt]) : choix.map((id) => [id, reste(four.factures.find((f) => f.id === id))])));
  const [taux, setTaux] = useState(existant?.rsTaux ?? (paiement ? 0 : 1.5));
  const [mode, setMode] = useState(existant?.mode ?? "virement");
  const dev = four.factures[0]?.dev ?? "TND";
  const b = r3(Object.values(aff).reduce((t, v) => t + (Number(v) || 0), 0));
  const r = r3((b * taux) / 100);
  const ecartBanque = paiement ? r3(b - r - paiement.mt) : 0;
  return (
    <form className="zf-regl" onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      s.enregistrer({ ...(existant ?? {}), f: four.cle, d: String(fd.get("d")), mode, ref: String(fd.get("ref")), banque: String(fd.get("banque")), dev, rsTaux: taux, rsNum: String(fd.get("rsNum")), note: String(fd.get("note")), banqueOk: !!paiement || !!existant?.banqueOk,
        aff: Object.entries(aff).filter(([, v]) => Number(v) > 0).map(([fac, mt]) => ({ fac, mt: Number(mt) })) }, paiement?.id);
      onFermer();
    }}>
      <header>
        <h4>{existant ? `Règlement du ${date(existant.d)}` : "Nouveau règlement"}</h4>
        {paiement && <span className="q-ton is-bleu"><Landmark aria-hidden="true" />Paiement en banque du {date(paiement.d)}, {montant(paiement.mt)} {paiement.dev}</span>}
      </header>
      <fieldset className="zf-regl__factures">
        <legend>Factures couvertes</legend>
        {ouvertes.map((f) => {
          const coche = aff[f.id] !== undefined;
          return (
            <div key={f.id} className={coche ? "is-coche" : ""}>
              <label><input type="checkbox" checked={coche} onChange={() => setAff((x) => { const y = { ...x }; if (coche) delete y[f.id]; else y[f.id] = reste(f); return y; })} />
                <span><b>{f.num}</b> du {date(f.d)}{s.dbl.has(f.id) && <span className="q-ton is-rouge"><AlertTriangle aria-hidden="true" />N° en doublon</span>}<small>Reste dû {montant(reste(f))}</small></span>
              </label>
              {coche && <input aria-label={`Montant affecté à ${f.num}`} className="zf-regl__mt" inputMode="decimal" value={aff[f.id]} onChange={(e) => setAff((x) => ({ ...x, [f.id]: e.target.value.replace(",", ".") }))} />}
            </div>
          );
        })}
      </fieldset>
      <div className="zf-regl__champs">
        <Champ lib="Date"><input name="d" type="date" defaultValue={existant?.d ?? paiement?.d ?? "2026-12-13"} required /></Champ>
        <Champ lib="Référence"><input name="ref" defaultValue={existant?.ref ?? paiement?.ref} /></Champ>
        <Champ lib="Banque"><input name="banque" defaultValue={existant?.banque ?? paiement?.banque ?? "BIAT"} /></Champ>
        <Champ lib="Retenue à la source (%)"><input inputMode="decimal" value={taux} onChange={(e) => setTaux(Number(e.target.value.replace(",", ".")) || 0)} /></Champ>
        <Champ lib="N° du certificat de retenue"><input name="rsNum" defaultValue={existant?.rsNum} /></Champ>
        <Champ lib="Note"><input name="note" defaultValue={existant?.note} /></Champ>
      </div>
      <div className="q-choix" role="group" aria-label="Mode de règlement">
        {Object.entries(MODES).map(([k, l]) => <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>)}
      </div>
      <dl className="zf-regl__calcul">
        <div><dt>Brut (factures couvertes)</dt><dd>{montant(b)}</dd></div>
        <div><dt>Retenue {taux} %</dt><dd>− {montant(r)}</dd></div>
        <div className="is-fort"><dt>Viré</dt><dd>{montant(b - r)} <small>{dev}</small></dd></div>
      </dl>
      {paiement && Math.abs(ecartBanque) > 0.0005 && (
        <p className="zf-alerte"><AlertTriangle aria-hidden="true" />Le viré ({montant(b - r)}) ne tombe pas sur le paiement en banque ({montant(paiement.mt)}) : {ecartBanque > 0 ? "il le dépasse" : "il lui manque"} {montant(Math.abs(ecartBanque))} {dev}. Vérifiez la retenue ou les montants affectés.</p>
      )}
      <div className="zf-regl__pied">
        <button type="button" className="q-b is-petit" onClick={onFermer}>Annuler</button>
        <button type="submit" className="q-b is-petit is-plein" disabled={b <= 0}>{existant ? "Enregistrer" : paiement ? "Enregistrer et rapprocher" : "Enregistrer le règlement"}</button>
      </div>
    </form>
  );
}

/** Le suivi d'une facture d'achat (proforma, titre, chargement), modifié sur place. */
function Suivi({ s, f, onFermer }) {
  return (
    <form className="zf-suivi" onSubmit={(e) => {
      e.preventDefault();
      const fd = new FormData(e.currentTarget);
      const g = (k) => String(fd.get(k) ?? "");
      s.majSuivi(f.id, { pro: g("pro"), dPro: g("dPro") || null, mPro: Number(g("mPro").replace(/\s/g, "").replace(",", ".")) || 0, qPro: Number(g("qPro").replace(",", ".")) || 0, ePro: g("ePro"), titre: g("titre"), charg: g("charg"), vu: g("vu") });
      onFermer();
    }}>
      <h4>Suivi de {f.num}</h4>
      <div className="zf-suivi__champs">
        <Champ lib="N° de proforma"><input name="pro" defaultValue={f.suivi.pro} /></Champ>
        <Champ lib="Date de la proforma"><input name="dPro" type="date" defaultValue={f.suivi.dPro ?? ""} /></Champ>
        <Champ lib="Montant de la proforma"><input name="mPro" inputMode="decimal" defaultValue={f.suivi.mPro ? nf3.format(f.suivi.mPro) : ""} /></Champ>
        <Champ lib="Quantité de la proforma (T)"><input name="qPro" inputMode="decimal" defaultValue={f.suivi.qPro || ""} /></Champ>
        <Champ lib="État de la proforma"><input name="ePro" defaultValue={f.suivi.ePro} /></Champ>
        <Champ lib="N° du titre"><input name="titre" defaultValue={f.suivi.titre} /></Champ>
        <Champ lib="Chargement"><input name="charg" defaultValue={f.suivi.charg} /></Champ>
        <Champ lib="Vu passé"><input name="vu" defaultValue={f.suivi.vu} /></Champ>
      </div>
      <div className="zf-regl__pied">
        <button type="button" className="q-b is-petit" onClick={onFermer}>Annuler</button>
        <button type="submit" className="q-b is-petit is-plein">Enregistrer le suivi</button>
      </div>
    </form>
  );
}

/** Les proformas d'un fournisseur : quantité annoncée, déjà facturée, reste. */
function Proformas({ four }) {
  const groupes = {};
  four.factures.filter((f) => f.suivi.pro).forEach((f) => { (groupes[f.suivi.pro] ??= []).push(f); });
  const liste = Object.entries(groupes).map(([num, fs]) => {
    const base = fs.find((f) => f.suivi.qPro) ?? fs[0];
    const facturee = fs.reduce((t, f) => t + f.q, 0);
    const annoncee = base.suivi.qPro;
    return { num, fs, annoncee, facturee, statut: !annoncee ? "sans" : facturee > annoncee ? "depassee" : facturee === annoncee ? "close" : "ouverte" };
  });
  if (!liste.length) return null;
  return (
    <section className="zf-pros" aria-label="Proformas">
      <h4>Proformas</h4>
      {liste.map((p) => (
        <div key={p.num} className="zf-pro">
          <span><b>{p.num}</b><small>{p.fs.length} facture{p.fs.length > 1 ? "s" : ""}</small></span>
          {p.annoncee ? (
            <span className="zf-jauge" role="img" aria-label={`${qte(p.facturee)} T facturées sur ${qte(p.annoncee)} T`}><span style={{ width: `${Math.min(100, (p.facturee / p.annoncee) * 100)}%` }} className={p.statut === "depassee" ? "is-rouge" : ""} /></span>
          ) : <span className="q-doux">Quantité de la proforma à saisir</span>}
          <span className="zf-pro__n">{qte(p.facturee)} / {p.annoncee ? qte(p.annoncee) : "?"} T</span>
          <span className={`q-ton ${p.statut === "close" ? "is-vert" : p.statut === "depassee" ? "is-rouge" : p.statut === "sans" ? "is-gris" : "is-ambre"}`}>
            {p.statut === "close" ? "Clôturée" : p.statut === "depassee" ? "Dépassée" : p.statut === "sans" ? "À compléter" : `Reste ${qte(p.annoncee - p.facturee)} T`}
          </span>
        </div>
      ))}
    </section>
  );
}

/** Ce qui cloche chez un fournisseur, dit en tête de son compte. */
function Alertes({ s, four }) {
  const nums = [...new Set(four.factures.filter((f) => s.dbl.has(f.id)).map((f) => f.num))];
  const avant = s.regs.filter((r) => r.f === four.cle && avantFacture(r, s.facs));
  if (!nums.length && !avant.length) return null;
  return (
    <ul className="zf-alertes">
      {nums.map((n) => <li key={n}><AlertTriangle aria-hidden="true" /><span><b>{n} est saisie deux fois</b> dans le stock : corrigez-la dans Stock avant de régler, pour ne pas payer deux fois.</span></li>)}
      {avant.map((r) => <li key={r.id} className="is-ambre"><AlertTriangle aria-hidden="true" /><span><b>Règlement du {date(r.d)} daté avant sa facture.</b> Avance à la commande ou date à corriger ?</span></li>)}
    </ul>
  );
}

/** Les paiements en banque de ce fournisseur qui n'ont pas encore de règlement. */
function PaiementsBanque({ four, onRegler }) {
  if (!four.paiements.length) return null;
  return (
    <ul className="zf-banque">
      {four.paiements.map((p) => (
        <li key={p.id}>
          <Landmark aria-hidden="true" />
          <span><b>{montant(p.mt)} {p.dev}</b> payés en banque le {date(p.d)} ({p.banque}, {p.ref}), sans règlement en face.</span>
          <button type="button" className="q-b is-petit is-plein" onClick={() => onRegler(p)}><Link2 aria-hidden="true" />Créer le règlement</button>
        </li>
      ))}
    </ul>
  );
}

function MenuReglement({ s, r, onModifier }) {
  return (
    <Menu libelle={`Actions sur le règlement du ${date(r.d)}`} items={[
      { lib: "Modifier le règlement", icone: Pencil, onClick: onModifier },
      { lib: "Supprimer le règlement", icone: Trash2, rouge: true, onClick: () => s.setCarte({ t: "suppr", r }) },
    ]} />
  );
}

function Cartes({ s }) {
  const c = s.carte;
  if (!c) return null;
  const fermer = () => s.setCarte(null);
  if (c.t === "suppr")
    return <Confirmer titre={`Supprimer le règlement du ${date(c.r.d)} ?`} action="Supprimer le règlement" onFermer={fermer} onOui={() => s.supprimer(c.r)}
      texte={`Ses ${c.r.aff.length} facture${c.r.aff.length > 1 ? "s" : ""} (${montant(brut(c.r))} ${c.r.dev}) redeviennent à régler.${c.r.banqueOk ? " Le paiement en banque redevient à rapprocher." : ""}`} />;
  if (c.t === "fusion")
    return (
      <Carte titre="Regrouper deux écritures d'un fournisseur" sous="Le même fournisseur écrit autrement dans le stock : ses factures se rejoignent ici, le stock n'est pas modifié." onFermer={fermer}
        pied={<><button type="button" className="q-b" onClick={fermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (fermer(), s.dire("Fournisseurs regroupés"))}>Regrouper</button></>}>
        <ul className="zf-fusion">
          <li><label><input type="radio" name="src" defaultChecked /> <span><b>Agri-Kairouan SARL</b><small>2 factures, écrit ainsi dans 2 lots de stock</small></span></label><ArrowRight aria-hidden="true" /><b>Agri Kairouan</b></li>
          <li><label><input type="radio" name="src" /> <span><b>Coop. El Nakhla</b><small>1 facture</small></span></label><ArrowRight aria-hidden="true" /><b>Coopérative El Nakhla</b></li>
        </ul>
      </Carte>
    );
  if (c.t === "import") return <Import s={s} onFermer={fermer} />;
  return null;
}

function Import({ s, onFermer }) {
  const [lu, setLu] = useState(false);
  return (
    <Carte titre="Importer un état fournisseur" large sous={lu ? "Chaque ligne est rapprochée d'une facture du stock ; vérifiez celles qui ne le sont pas." : "Déposez l'état Excel tenu par la société (factures, règlements, suivi)."} onFermer={onFermer}
      pied={lu
        ? <><button type="button" className="q-b" onClick={() => setLu(false)}>Retour</button><button type="button" className="q-b is-plein" onClick={() => (onFermer(), s.dire("2 règlements créés, 1 ignoré (déjà présent), 3 suivis mis à jour"))}>Importer</button></>
        : <><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => setLu(true)}>Lire l'état (démo)</button></>}>
      {lu ? (
        <table className="q-table">
          <thead><tr><th scope="col">Ligne</th><th scope="col">Facture du stock</th><th scope="col" className="is-n">Règlement</th><th scope="col">Résultat</th></tr></thead>
          <tbody>
            <tr><td>4</td><th scope="row">FA-2026-131, Huilerie Ben Ammar</th><td className="is-n">120 000,000</td><td><span className="q-ton is-vert"><Check aria-hidden="true" />Créé</span></td></tr>
            <tr><td>5</td><th scope="row">FA-2026-162, Coopérative El Nakhla</th><td className="is-n">85 200,000</td><td><span className="q-ton is-vert"><Check aria-hidden="true" />Créé</span></td></tr>
            <tr><td>6</td><th scope="row">FA-2026-118, Coopérative El Nakhla</th><td className="is-n">148 800,000</td><td><span className="q-ton is-gris">Déjà présent</span></td></tr>
            <tr><td>9</td><th scope="row">FA-2026-199 introuvable dans le stock</th><td className="is-n">12 000,000</td><td><span className="q-ton is-rouge">Refusé</span></td></tr>
          </tbody>
        </table>
      ) : <div className="q-depot"><Upload aria-hidden="true" /><p><b>Déposez l'état ici</b> ou choisissez-le. Les factures sont reconnues par fournisseur et n°.</p></div>}
    </Carte>
  );
}

/* ---------------------------------------------------------------- 1. Le compte */
function GrandLivre({ s, four }) {
  const [forme, setForme] = useState(null);
  const [detail, setDetail] = useState(null);
  const regs = s.regs.filter((r) => r.f === four.cle);
  const lignes = [
    ...four.factures.map((f) => ({ k: f.id, d: f.d, type: "facture", f })),
    ...regs.map((r) => ({ k: r.id, d: r.d, type: "reglement", r })),
  ].sort((a, b) => a.d.localeCompare(b.d) || (a.type === "facture" ? -1 : 1));
  const dev = four.devs[0];
  let solde = 0;
  return (
    <div className="zf-livre">
      <Alertes s={s} four={four} />
      <PaiementsBanque four={four} onRegler={(p) => setForme({ paiement: p, choix: four.factures.filter((f) => s.etat(f).reste && Math.abs(s.etat(f).reste - p.mt) < 0.5).map((f) => f.id) })} />
      {forme && <Reglement s={s} four={four} {...forme} onFermer={() => setForme(null)} />}
      <div className="q-defile">
        <table className="q-table zf-table">
          <caption className="sr-only">Grand-livre de {four.nom}</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Pièce</th><th scope="col">Libellé</th><th scope="col" className="is-n">Facturé</th><th scope="col" className="is-n">Réglé</th><th scope="col" className="is-n">Retenue</th><th scope="col" className="is-n">Solde dû</th><th scope="col"><span className="sr-only">État</span></th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {lignes.map((l) => {
              if (l.type === "facture") {
                solde = r3(solde + l.f.mt);
                const e = s.etat(l.f);
                const o = detail === l.k;
                return [
                  <tr key={l.k} className="is-facture">
                    <td>{date(l.d)}</td>
                    <td><button type="button" className="q-lien" aria-expanded={o} onClick={() => setDetail(o ? null : l.k)}>{l.f.num}</button>{s.dbl.has(l.f.id) && <AlertTriangle className="zf-dbl" aria-label="N° en doublon" />}</td>
                    <th scope="row">Facture, {qte(l.f.q)} T {l.f.des.toLowerCase()}</th>
                    <td className="is-n">{montant(l.f.mt)}</td><td className="is-n" /><td className="is-n" />
                    <td className="is-n zf-solde">{montant(solde)}</td>
                    <td><span className={`q-ton ${STATUT[e.statut].ton}`}>{STATUT[e.statut].lib}</span></td>
                    <td className="zf-menu"><Menu libelle={`Actions sur ${l.f.num}`} items={[
                      { lib: "Suivi (proforma, chargement)", icone: ClipboardList, onClick: () => setDetail(l.k) },
                      e.statut !== "reglee" && { lib: "Régler cette facture", icone: Plus, onClick: () => setForme({ choix: [l.f.id] }) },
                    ]} /></td>
                  </tr>,
                  o && (
                    <tr key={`${l.k}-o`} className="zf-detail"><td colSpan={9}>
                      <dl className="zf-dl">
                        <div><dt>Quantité, prix</dt><dd>{qte(l.f.q)} T à {nf3.format(l.f.pu)} {l.f.dev}</dd></div>
                        <div><dt>Facture de vente</dt><dd>{l.f.vente || "–"}</dd></div>
                        <div><dt>Déclaration</dt><dd>{l.f.douane || "–"}</dd></div>
                        <div><dt>Réglé, reste</dt><dd>{montant(e.regle)}, {montant(e.reste)}</dd></div>
                      </dl>
                      <Suivi key={l.f.id + JSON.stringify(l.f.suivi)} s={s} f={l.f} onFermer={() => setDetail(null)} />
                    </td></tr>
                  ),
                ];
              }
              const r = l.r;
              solde = r3(solde - brut(r));
              return (
                <tr key={l.k} className="is-reglement">
                  <td>{date(l.d)}</td>
                  <td>{r.ref || "–"}</td>
                  <th scope="row">
                    {MODES[r.mode]} {r.banque}, pour {r.aff.map((a) => s.facs.find((f) => f.id === a.fac)?.num).join(", ")}
                    {r.dev !== "TND" && r.cours && <small> ≈ {montant(vire(r) * r.cours)} TND au cours {nf3.format(r.cours)}</small>}
                    {avantFacture(r, s.facs) && <small className="zf-ambre"> daté avant sa facture</small>}
                  </th>
                  <td className="is-n" /><td className="is-n">{montant(vire(r))}</td>
                  <td className="is-n" title={r.rsNum ? `Certificat ${r.rsNum}` : undefined}>{r.rsTaux ? `${montant(rs(r))}` : "–"}</td>
                  <td className="is-n zf-solde">{montant(solde)}</td>
                  <td>{r.banqueOk ? <span className="q-ton is-vert"><Landmark aria-hidden="true" />En banque</span> : <span className="q-ton is-gris">Hors banque</span>}</td>
                  <td className="zf-menu"><MenuReglement s={s} r={r} onModifier={() => setForme({ existant: r })} /></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr><th scope="row" colSpan={3}>Solde dû à {four.nom}</th><td className="is-n">{parDevise(four.totaux, "facture")}</td><td className="is-n">{parDevise(four.totaux, "regle")}</td><td className="is-n">{parDevise(four.totaux, "rs")}</td><td className="is-n">{montant(solde)} {dev}</td><td colSpan={2} /></tr></tfoot>
        </table>
      </div>
      {!forme && <button type="button" className="q-b is-petit zf-nouveau" onClick={() => setForme({})}><Plus aria-hidden="true" />Nouveau règlement</button>}
      <Proformas four={four} />
    </div>
  );
}

function Comptes() {
  const s = useFournisseurs();
  const [ouvert, setOuvert] = useState("agri");
  const liste = s.recap.filter((x) => s.cherche(x) && (!s.filtre || (s.filtre === "regler" ? x.impayees : x.paiements.length)));
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Fournisseurs", onClick: () => {} }} />
      <EnteteFournisseurs s={s} phrase="Chaque fournisseur est un compte. Ouvert, c'est son grand-livre : factures et règlements, le solde dû court à droite." />
      <ol className="z1-comptes">
        {liste.map((x) => {
          const o = ouvert === x.cle;
          return (
            <li key={x.cle} className={o ? "is-ouvert" : ""}>
              <button type="button" className="z1-compte" aria-expanded={o} onClick={() => setOuvert(o ? null : x.cle)}>
                <span className="z1-nom"><b>{x.nom}</b><small>{x.factures.length} facture{x.factures.length > 1 ? "s" : ""}{x.impayees ? `, ${x.impayees} à régler` : ""}</small></span>
                <span className="z1-n"><small>Facturé</small>{parDevise(x.totaux, "facture")}</span>
                <span className="z1-n"><small>Réglé</small>{parDevise(x.totaux, "regle")}</span>
                <span className={`z1-n is-fort ${x.totaux.some((t) => t.solde) ? "is-rouge" : ""}`}><small>Solde dû</small>{parDevise(x.totaux, "solde")}</span>
                <span className="z1-marques">
                  {x.paiements.length > 0 && <span className="q-ton is-bleu"><Landmark aria-hidden="true" />{x.paiements.length} en banque</span>}
                  {x.alerte && <span className="q-ton is-rouge"><AlertTriangle aria-hidden="true" />À vérifier</span>}
                  {!x.impayees && <span className="q-ton is-vert"><Check aria-hidden="true" />Soldé</span>}
                </span>
                <ChevronDown className="z1-fleche" aria-hidden="true" />
              </button>
              {o && <GrandLivre s={s} four={x} />}
            </li>
          );
        })}
        {!liste.length && <li className="q-vide">Aucun fournisseur ne correspond.</li>}
      </ol>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Les factures à régler */
function Fiches() {
  const s = useFournisseurs();
  const [coches, setCoches] = useState({});
  const [forme, setForme] = useState(null);
  const [reglees, setReglees] = useState(null);
  const liste = s.recap.filter((x) => s.cherche(x) && (!s.filtre || (s.filtre === "regler" ? x.impayees : x.paiements.length)));
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Fournisseurs", onClick: () => {} }} />
      <EnteteFournisseurs s={s} phrase="Les factures en attente sont des fiches. Cochez celles que vous payez : le règlement se compose juste dessous." />
      <div className="z2-fournisseurs">
        {[...liste].sort((a, b) => b.impayees - a.impayees).map((x) => {
          const attente = x.factures.filter((f) => s.etat(f).statut !== "reglee");
          const faites = x.factures.filter((f) => s.etat(f).statut === "reglee");
          const choix = coches[x.cle] ?? [];
          const total = r3(choix.reduce((t, id) => t + s.etat(x.factures.find((f) => f.id === id)).reste, 0));
          const basculer = (id) => setCoches((c) => ({ ...c, [x.cle]: choix.includes(id) ? choix.filter((y) => y !== id) : [...choix, id] }));
          const f2 = forme?.cle === x.cle ? forme : null;
          return (
            <section key={x.cle} className={`z2-four ${attente.length ? "" : "is-solde"} ${f2 ? "is-large" : ""}`} aria-labelledby={`z2-${x.cle}`}>
              <header>
                <h2 id={`z2-${x.cle}`}>{x.nom}</h2>
                <span className={x.totaux.some((t) => t.solde) ? "z2-du" : "z2-du is-zero"}>{attente.length ? `${parDevise(x.totaux, "solde")} dus` : "Soldé"}</span>
              </header>
              <Alertes s={s} four={x} />
              <PaiementsBanque four={x} onRegler={(p) => setForme({ cle: x.cle, paiement: p, choix: attente.filter((f) => Math.abs(s.etat(f).reste - p.mt) < 0.5).map((f) => f.id) })} />
              {attente.length > 0 && (
                <ul className="z2-fiches">
                  {attente.map((f) => {
                    const e = s.etat(f);
                    const c = choix.includes(f.id);
                    return (
                      <li key={f.id} className={`${c ? "is-coche" : ""} ${s.dbl.has(f.id) ? "is-doublon" : ""}`}>
                        <label>
                          <input type="checkbox" checked={c} onChange={() => basculer(f.id)} />
                          <span className="z2-fiche__num">{f.num}</span>
                          <span className="z2-fiche__d">{date(f.d)}, {qte(f.q)} T</span>
                          <b>{montant(e.reste)} <small>{f.dev}</small></b>
                          {e.statut === "partielle" && <small className="z2-fiche__part">sur {montant(f.mt)}, {montant(e.regle)} déjà réglés</small>}
                          {s.dbl.has(f.id) && <span className="z2-tampon">Doublon</span>}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
              {choix.length > 0 && !f2 && (
                <div className="z2-plateau">
                  <span>{choix.length} facture{choix.length > 1 ? "s" : ""} cochée{choix.length > 1 ? "s" : ""}, <b>{montant(total)} {x.devs[0]}</b></span>
                  <button type="button" className="q-b is-petit is-plein" onClick={() => setForme({ cle: x.cle, choix })}>Régler {choix.length > 1 ? "ces factures" : "cette facture"}</button>
                </div>
              )}
              {f2 && <Reglement s={s} four={x} choix={f2.choix} paiement={f2.paiement} existant={f2.existant} onFermer={() => (setForme(null), setCoches((c2) => ({ ...c2, [x.cle]: [] })))} />}
              {faites.length > 0 && (
                <div className="z2-faites">
                  <button type="button" className="q-lien" aria-expanded={reglees === x.cle} onClick={() => setReglees(reglees === x.cle ? null : x.cle)}>
                    <Check aria-hidden="true" />{faites.length} facture{faites.length > 1 ? "s" : ""} réglée{faites.length > 1 ? "s" : ""}, {s.regs.filter((r) => r.f === x.cle).length} règlement{s.regs.filter((r) => r.f === x.cle).length > 1 ? "s" : ""}
                  </button>
                  {reglees === x.cle && (
                    <ul className="z2-agrafes">
                      {s.regs.filter((r) => r.f === x.cle).map((r) => (
                        <li key={r.id}>
                          <span><b>{date(r.d)}, {MODES[r.mode].toLowerCase()} {r.ref}</b><small>{r.aff.map((a) => s.facs.find((f) => f.id === a.fac)?.num).join(", ")}{r.rsTaux ? `, retenue ${montant(rs(r))}` : ""}</small></span>
                          <span className="z2-agrafes__mt">{montant(vire(r))} {r.dev}</span>
                          {r.banqueOk ? <span className="q-ton is-vert"><Landmark aria-hidden="true" />En banque</span> : <span className="q-ton is-gris">Hors banque</span>}
                          <MenuReglement s={s} r={r} onModifier={() => setForme({ cle: x.cle, existant: r })} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <Proformas four={x} />
            </section>
          );
        })}
      </div>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 3. Le dossier d'achat */
function Dossiers() {
  const s = useFournisseurs();
  const [ouvert, setOuvert] = useState("f6");
  const [forme, setForme] = useState(null);
  const etapes = (f) => {
    const e = s.etat(f);
    const regs = s.regs.filter((r) => r.aff.some((a) => a.fac === f.id));
    const pay = s.paiements.find((p) => p.f === f.f && Math.abs(p.mt - e.reste) < 0.5);
    return [
      { k: "pro", lib: "Proforma", ok: !!f.suivi.pro, dit: f.suivi.pro || "Non saisie" },
      { k: "fac", lib: "Facture", ok: !s.dbl.has(f.id), dit: s.dbl.has(f.id) ? `${f.num}, en doublon` : f.num, faute: s.dbl.has(f.id) },
      { k: "charg", lib: "Chargement", ok: !!f.suivi.charg, dit: f.suivi.charg || "À suivre" },
      { k: "douane", lib: "Douane", ok: !!f.douane, dit: f.douane || "Aucune déclaration" },
      { k: "regle", lib: "Réglée", ok: e.statut === "reglee", dit: e.statut === "reglee" ? `${regs.length} règlement${regs.length > 1 ? "s" : ""}` : `Reste ${montant(e.reste)}` },
      { k: "banque", lib: "En banque", ok: e.statut === "reglee" && regs.every((r) => r.banqueOk), dit: e.statut !== "reglee" ? (pay ? "Paiement à rapprocher" : "–") : regs.every((r) => r.banqueOk) ? "Rapproché" : "Hors banque" },
    ];
  };
  const liste = s.recap.filter((x) => s.cherche(x));
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Fournisseurs", onClick: () => {} }} />
      <EnteteFournisseurs s={s} phrase="Chaque facture d'achat suit son circuit, de la proforma au paiement passé en banque. Ce qui manque se voit sur la ligne." />
      {liste.map((x) => {
        const facs = x.factures.filter((f) => !s.filtre || (s.filtre === "regler" ? s.etat(f).statut !== "reglee" : x.paiements.some((p) => Math.abs(p.mt - s.etat(f).reste) < 0.5)));
        if (!facs.length) return null;
        return (
          <section key={x.cle} className="z3-four" aria-labelledby={`z3-${x.cle}`}>
            <h2 id={`z3-${x.cle}`}>{x.nom} <small>{parDevise(x.totaux, "solde") === "–" ? "soldé" : `${parDevise(x.totaux, "solde")} dus`}</small></h2>
            <ol className="z3-factures">
              {facs.map((f) => {
                const o = ouvert === f.id;
                const e = s.etat(f);
                const pay = x.paiements.find((p) => Math.abs(p.mt - e.reste) < 0.5);
                return (
                  <li key={f.id} className={o ? "is-ouvert" : ""}>
                    <button type="button" className="z3-tete" aria-expanded={o} onClick={() => (setOuvert(o ? null : f.id), setForme(null))}>
                      <b>{f.num}</b><small>{date(f.d)}, {qte(f.q)} T {f.des.toLowerCase()}</small>
                      <span className="z3-mt">{montant(f.mt)} {f.dev}</span>
                      <ChevronDown aria-hidden="true" />
                    </button>
                    <ol className="z3-circuit" aria-label={`Circuit de ${f.num}`}>
                      {etapes(f).map((et, i) => (
                        <li key={et.k} className={et.faute ? "is-faute" : et.ok ? "is-ok" : "is-attente"}>
                          <span className="z3-pastille" aria-hidden="true">{et.ok ? <Check /> : et.faute ? "!" : i + 1}</span>
                          <span><b>{et.lib}</b><small>{et.dit}</small></span>
                        </li>
                      ))}
                    </ol>
                    {o && (
                      <div className="z3-ouvert">
                        <Alertes s={s} four={{ ...x, factures: [f] }} />
                        {pay && !forme && (
                          <PaiementsBanque four={{ paiements: [pay] }} onRegler={(p) => setForme({ paiement: p, choix: [f.id] })} />
                        )}
                        {forme ? <Reglement s={s} four={x} {...forme} onFermer={() => setForme(null)} /> : (
                          <div className="z3-gestes">
                            {e.statut !== "reglee" && <button type="button" className="q-b is-petit" onClick={() => setForme({ choix: [f.id] })}><Plus aria-hidden="true" />Régler cette facture</button>}
                            <span className="q-doux">Vente {f.vente || "à venir"}, déclaration {f.douane || "absente"} : liées dans Stock.</span>
                          </div>
                        )}
                        <Suivi key={f.id + JSON.stringify(f.suivi)} s={s} f={f} onFermer={() => setOuvert(null)} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Écran : les sociétés */
function Societes() {
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState(null);
  const traiter = (x) => x.impayees || x.rapprocher || x.doublons;
  const liste = SOCIETES.filter((x) => (!filtre || (filtre === "traiter" ? traiter(x) : filtre === "jour" ? x.fournisseurs && !traiter(x) : !x.fournisseurs)) && sansAccents(`${x.nom} ${x.code}`).includes(sansAccents(q)));
  const f = (k) => () => setFiltre(filtre === k ? null : k);
  return (
    <main className="q-page">
      <Coin />
      <Entete titre="Fournisseurs" phrase="Les sociétés dont vous suivez les factures d'achat et leurs règlements. Celles qui ont du travail passent devant."
        totaux={[
          { n: SOCIETES.filter(traiter).length, lib: "à traiter", alerte: true, actif: filtre === "traiter", onClick: f("traiter") },
          { n: SOCIETES.filter((x) => x.fournisseurs && !traiter(x)).length, lib: "à jour", actif: filtre === "jour", onClick: f("jour") },
          { n: SOCIETES.filter((x) => !x.fournisseurs).length, lib: "sans facture d'achat", actif: filtre === "sans", onClick: f("sans") },
        ]}
        outils={<label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher une société</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société, code ou RNE" /></label>}
      />
      <ul className="z0-societes">
        {[...liste].sort((a, b) => (traiter(b) ? 1 : 0) - (traiter(a) ? 1 : 0)).map((x) => (
          <li key={x.id}>
            <a href="?d=1">
              <span className="z0-code">{x.code}</span><b>{x.nom}</b>
              <small>{x.fournisseurs ? `${x.fournisseurs} fournisseurs` : "Aucune facture d'achat dans le stock"}</small>
              {x.soldes && <span className="z0-du">{x.soldes} <small>dus</small></span>}
              <span className="z0-etat">
                {x.impayees > 0 && <span className="q-ton is-ambre">{x.impayees} factures à régler</span>}
                {x.rapprocher > 0 && <span className="q-ton is-bleu">{x.rapprocher} paiements en banque</span>}
                {x.doublons > 0 && <span className="q-ton is-rouge">{x.doublons} n° en doublon</span>}
                {x.fournisseurs > 0 && !traiter(x) && <span className="q-ton is-vert"><Check aria-hidden="true" />À jour</span>}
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
.zf-alerte { display:flex; align-items:flex-start; gap:8px; margin:0; padding:8px 12px; border-radius:10px; background:var(--rouge-pale); color:var(--rouge); font-size:14px; font-weight:600; }
.zf-alertes { display:grid; gap:6px; margin:0; padding:0; list-style:none; }
.zf-alertes li { display:flex; align-items:flex-start; gap:8px; padding:8px 12px; border-radius:10px; background:var(--rouge-pale); color:var(--rouge); font-size:14px; }
.zf-alertes li.is-ambre { background:var(--ambre-pale); color:var(--ambre); }
.zf-alertes svg { width:16px; height:16px; margin-top:2px; }
.zf-banque { display:grid; gap:6px; margin:0; padding:0; list-style:none; }
.zf-banque li { display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:10px 12px; border:1px solid var(--bleu-pale); border-radius:12px; background:#F4F6FF; font-size:14px; }
.zf-banque li > svg { color:var(--bleu); }
.zf-banque li > span { flex:1 1 260px; }
.zf-regl { display:grid; gap:12px; padding:14px 16px; border:2px solid var(--encre); border-radius:14px; background:#fff; }
.zf-regl > header { display:flex; flex-wrap:wrap; align-items:center; gap:10px; }
.zf-regl h4, .zf-suivi h4 { margin:0; font:800 22px var(--titre); }
.zf-regl__factures { display:grid; gap:6px; margin:0; padding:0; border:0; }
.zf-regl__factures legend { margin-bottom:6px; font-size:13.5px; font-weight:700; }
.zf-regl__factures > div { display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:8px 10px; border:1px solid var(--filet); border-radius:10px; }
.zf-regl__factures > div.is-coche { border-color:var(--encre); background:var(--pale); }
.zf-regl__factures label { display:flex; flex:1 1 260px; align-items:center; gap:10px; }
.zf-regl__factures label > span { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 8px; }
.zf-regl__factures small { color:var(--gris); }
.zf-regl input[type="checkbox"], .zf-fusion input { width:18px; height:18px; accent-color:var(--encre); }
.zf-regl__mt { width:150px; height:34px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; text-align:right; font-variant-numeric:tabular-nums; }
.zf-regl__champs, .zf-suivi__champs { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px 12px; }
.zf-suivi__champs { grid-template-columns:repeat(4, minmax(0, 1fr)); }
.zf-regl__calcul { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:6px 26px; margin:0; padding-top:10px; border-top:1px solid var(--filet); }
.zf-regl__calcul > div { display:grid; justify-items:end; }
.zf-regl__calcul dt { color:var(--gris); font-size:12.5px; } .zf-regl__calcul dd { margin:0; font-weight:700; font-variant-numeric:tabular-nums; }
.zf-regl__calcul .is-fort dd { font:800 26px var(--titre); } .zf-regl__calcul small { font-size:.6em; color:var(--gris); }
.zf-regl__pied { display:flex; justify-content:flex-end; gap:8px; }
.zf-suivi { display:grid; gap:12px; padding:14px 16px; border:1px dashed var(--ligne); border-radius:14px; }
.zf-pros { display:grid; gap:6px; }
.zf-pros h4 { margin:0; font:800 20px var(--titre); }
.zf-pro { display:grid; grid-template-columns:minmax(0, 150px) minmax(60px, 1fr) auto auto; align-items:center; gap:12px; font-size:14px; }
.zf-pro > span:first-child { display:grid; } .zf-pro small { color:var(--gris); font-size:12.5px; }
.zf-pro__n { text-align:right; font-variant-numeric:tabular-nums; font-weight:600; }
.zf-jauge { display:block; height:10px; overflow:hidden; border-radius:99px; background:var(--filet); }
.zf-jauge > span { display:block; height:100%; border-radius:99px; background:var(--kraft-2); } .zf-jauge > span.is-rouge { background:var(--rouge); }
.zf-fusion { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.zf-fusion li { display:flex; flex-wrap:wrap; align-items:center; gap:12px; padding:10px 12px; border:1px solid var(--filet); border-radius:10px; }
.zf-fusion label { display:flex; flex:1; align-items:center; gap:10px; } .zf-fusion label > span { display:grid; } .zf-fusion small { color:var(--gris); }
.zf-dl { display:flex; flex-wrap:wrap; gap:6px 28px; margin:0 0 10px; }
.zf-dl dt { color:var(--gris); font-size:12.5px; } .zf-dl dd { margin:0; font-weight:600; }
/* 1. le compte */
.z1-comptes { display:grid; gap:8px; margin:22px 0 0; padding:0; list-style:none; }
.z1-comptes > li:not(.q-vide) { border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.z1-compte { display:grid; grid-template-columns:minmax(0, 1.6fr) repeat(3, minmax(0, 1fr)) 210px 22px; align-items:center; gap:16px; width:100%; padding:14px 18px; border:0; background:none; text-align:left; }
.z1-nom { display:grid; min-width:0; } .z1-nom b { font:800 24px/1.05 var(--titre); } .z1-nom small { color:var(--gris); }
.z1-n { display:grid; justify-items:end; font-variant-numeric:tabular-nums; font-weight:600; }
.z1-n small { color:var(--gris); font-size:12px; font-weight:600; }
.z1-n.is-fort { font:800 20px var(--titre); } .z1-n.is-rouge { color:var(--rouge); } .z1-n.is-fort small { font:600 12px var(--corps); }
.z1-marques { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:4px; }
.z1-fleche { color:var(--gris); transition:transform .2s var(--courbe); } .is-ouvert .z1-fleche { transform:rotate(180deg); }
.is-ouvert > .z1-compte { border-bottom:1px solid var(--filet); }
.zf-livre { display:grid; gap:12px; padding:14px 18px 18px; }
.zf-table { font-size:13.5px; }
.zf-table th, .zf-table td { padding:7px 8px; }
.zf-table tbody th { font-weight:500; white-space:normal; min-width:240px; }
.zf-table tbody th small { color:var(--gris); }
.zf-table tr.is-reglement { background:#F7FAF8; }
.zf-table tr.is-reglement td:nth-child(5) { color:var(--vert); font-weight:700; }
.zf-table tr.zf-detail > td { padding:12px; background:var(--pale); white-space:normal; }
.zf-solde { font-weight:700; }
.zf-dbl { width:15px !important; height:15px !important; margin-left:4px; color:var(--rouge); vertical-align:-2px; }
.zf-ambre { color:var(--ambre); font-weight:600; }
.zf-menu { width:40px; padding:0 !important; }
.zf-nouveau { justify-self:start; }
/* 2. les factures à régler */
.z2-fournisseurs { display:grid; grid-template-columns:repeat(auto-fill, minmax(420px, 1fr)); align-items:start; gap:16px; margin-top:22px; }
.z2-four { display:grid; grid-template-columns:minmax(0, 1fr); min-width:0; gap:12px; padding:16px 18px; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.z2-four.is-large { grid-column:1 / -1; }
.z2-four.is-solde { background:var(--pale); }
.z2-four > header { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:4px 12px; }
.z2-four h2 { margin:0; font:800 28px/1 var(--titre); }
.z2-du { color:var(--rouge); font:800 20px var(--titre); font-variant-numeric:tabular-nums; } .z2-du.is-zero { color:var(--vert); }
.z2-fiches { display:grid; grid-template-columns:repeat(auto-fill, minmax(180px, 1fr)); gap:10px; margin:0; padding:0; list-style:none; }
.z2-fiches li label { position:relative; display:grid; gap:2px; padding:12px 12px 12px 40px; border:1px solid var(--ligne); border-radius:4px 4px 12px 4px; background:linear-gradient(#fff, #fff) padding-box; cursor:pointer; box-shadow:0 2px 0 var(--filet); transition:transform .15s var(--courbe); }
.z2-fiches li label:hover { transform:translateY(-2px); }
.z2-fiches li.is-coche label { border-color:var(--encre); background:var(--pale); box-shadow:0 0 0 2px var(--encre); }
.z2-fiches input { position:absolute; top:13px; left:12px; width:18px; height:18px; accent-color:var(--encre); }
.z2-fiche__num { font:800 19px/1 var(--titre); } .z2-fiche__d { color:var(--gris); font-size:12.5px; }
.z2-fiches b { margin-top:4px; font-variant-numeric:tabular-nums; } .z2-fiches b small { color:var(--gris); font-weight:500; }
.z2-fiche__part { color:var(--ambre); font-size:12px; }
.z2-tampon { position:absolute; top:8px; right:8px; padding:0 6px; border:2px solid var(--rouge); border-radius:5px; color:var(--rouge); font:800 13px var(--titre); transform:rotate(4deg); }
.z2-plateau { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border-radius:12px; background:var(--encre); color:#fff; }
.z2-plateau b { font-variant-numeric:tabular-nums; }
.z2-plateau .q-b.is-plein { border-color:#fff; background:#fff; color:var(--encre); }
.z2-faites .q-lien { color:var(--vert); }
.z2-agrafes { display:grid; gap:6px; margin:8px 0 0; padding:0; list-style:none; }
.z2-agrafes li { display:grid; grid-template-columns:minmax(0, 1fr) auto auto 36px; align-items:center; gap:10px; padding:8px 10px; border-left:4px solid var(--vert); border-radius:8px; background:var(--pale); font-size:14px; }
.z2-agrafes li > span:first-child { display:grid; } .z2-agrafes small { color:var(--gris); }
.z2-agrafes__mt { font-weight:700; font-variant-numeric:tabular-nums; }
/* 3. le dossier d'achat */
.z3-four { margin-top:24px; }
.z3-four h2 { margin:0 0 10px; color:var(--clair); font:800 28px var(--titre); } .z3-four h2 small { color:var(--doux); font-size:.6em; }
.z3-factures { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.z3-factures > li { border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.z3-tete { display:flex; align-items:baseline; gap:12px; width:100%; padding:12px 18px 4px; border:0; background:none; text-align:left; }
.z3-tete b { font:800 22px var(--titre); } .z3-tete small { overflow:hidden; color:var(--gris); text-overflow:ellipsis; white-space:nowrap; }
.z3-mt { margin-left:auto; font-weight:700; font-variant-numeric:tabular-nums; white-space:nowrap; }
.z3-tete > svg { align-self:center; color:var(--gris); }
.z3-circuit { display:grid; grid-template-columns:repeat(6, minmax(0, 1fr)); gap:4px; margin:0; padding:8px 18px 14px; list-style:none; }
.z3-circuit li { display:flex; align-items:center; gap:8px; min-width:0; padding:7px 9px; border-radius:10px; }
.z3-circuit li.is-ok { background:var(--vert-pale); } .z3-circuit li.is-attente { background:var(--ambre-pale); } .z3-circuit li.is-faute { background:var(--rouge-pale); }
.z3-circuit li > span:nth-child(2) { display:grid; min-width:0; }
.z3-circuit b { font-size:13px; } .z3-circuit small { overflow:hidden; color:var(--gris); font-size:12px; text-overflow:ellipsis; white-space:nowrap; }
.z3-pastille { display:grid; width:22px; height:22px; flex:none; place-items:center; border-radius:50%; background:#fff; font-size:12px; font-weight:700; }
.z3-pastille svg { width:13px; height:13px; color:var(--vert); }
.is-faute .z3-pastille { color:var(--rouge); }
.z3-ouvert { display:grid; gap:12px; padding:0 18px 18px; }
.z3-gestes { display:flex; flex-wrap:wrap; align-items:center; gap:10px; }
/* sociétés */
.z0-societes { display:grid; grid-template-columns:repeat(auto-fill, minmax(320px, 1fr)); gap:14px; margin:22px 0 0; padding:0; list-style:none; }
.z0-societes a { display:grid; gap:6px; height:100%; padding:16px 20px; border-left:7px solid var(--kraft); border-radius:16px; background:var(--carte); color:var(--encre); text-decoration:none; }
.z0-societes a:hover b { text-decoration:underline; text-underline-offset:3px; }
.z0-code { color:var(--gris); font:800 22px/1 var(--titre); }
.z0-societes b { font-size:17px; } .z0-societes a > small { color:var(--gris); }
.z0-du { color:var(--rouge); font:800 20px var(--titre); font-variant-numeric:tabular-nums; } .z0-du small { color:var(--gris); font:500 13px var(--corps); }
.z0-etat { display:flex; flex-wrap:wrap; gap:5px; }
@media (max-width: 1100px) {
  .z1-compte { grid-template-columns:minmax(0, 1fr) auto 22px; }
  .z1-compte > .z1-n:not(.is-fort) { display:none; }
  .z1-marques { grid-column:1 / -1; grid-row:2; justify-content:flex-start; }
  .z3-circuit { grid-template-columns:repeat(3, minmax(0, 1fr)); }
  .zf-suivi__champs { grid-template-columns:repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 767px) {
  .z1-compte { padding:12px; } .zf-livre, .z3-ouvert { padding-left:12px; padding-right:12px; }
  .zf-regl__champs, .zf-suivi__champs { grid-template-columns:minmax(0, 1fr); }
  .zf-pro { grid-template-columns:minmax(0, 1fr) auto; } .zf-jauge { grid-column:1 / -1; grid-row:2; }
  .z2-fournisseurs { grid-template-columns:minmax(0, 1fr); }
  .z2-fiches { grid-template-columns:minmax(0, 1fr); }
  .z2-agrafes li { grid-template-columns:minmax(0, 1fr) 36px; } .z2-agrafes li > :nth-child(2), .z2-agrafes li > :nth-child(3) { grid-column:1; }
  .z3-circuit { grid-template-columns:repeat(2, minmax(0, 1fr)); padding:8px 12px 12px; }
  .z3-tete { flex-wrap:wrap; padding:12px 12px 4px; } .z3-tete small { flex-basis:100%; order:3; white-space:normal; }
  .zf-table thead { display:none; }
  .zf-table, .zf-table tbody, .zf-table tfoot { display:block; }
  .zf-table tr { display:grid; grid-template-columns:minmax(0, 1fr) minmax(0, 1fr) 40px; gap:2px 8px; padding:8px 0; border-bottom:1px solid var(--filet); }
  .zf-table tr > * { padding:0 !important; border:0 !important; white-space:normal; }
  .zf-table tbody th { grid-column:1 / -1; grid-row:1; min-width:0; }
  .zf-table td:empty, .zf-table tbody td:nth-child(6), .zf-table tbody td:nth-child(7) { display:none; }
  .zf-table tbody td:nth-child(1) { grid-column:1; grid-row:2; } .zf-table tbody td:nth-child(2) { grid-column:2; grid-row:2; }
  .zf-table tbody td:nth-child(4), .zf-table tbody td:nth-child(5) { grid-column:1; grid-row:3; text-align:left; font-weight:700; }
  .zf-table tbody td:nth-child(8) { grid-column:2; grid-row:3; } .zf-table tbody td:nth-child(9) { grid-column:3; grid-row:2 / 4; }
  .zf-table tr.zf-detail { display:block; } .zf-table tr.zf-detail > td { display:block; padding:10px !important; }
  .zf-table tfoot tr { grid-template-columns:minmax(0, 1fr) auto; } .zf-table tfoot td:nth-of-type(1), .zf-table tfoot td:nth-of-type(2), .zf-table tfoot td:nth-of-type(3) { display:none; }
  .zf-livre .q-defile { overflow:visible; }
}
@media (prefers-reduced-motion: reduce) { .z1-fleche, .z2-fiches li label { transition:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [{ id: "0", lib: "Sociétés" }, { id: "1", lib: "1 · Le compte" }, { id: "2", lib: "2 · Les factures à régler" }, { id: "3", lib: "3 · Le dossier d'achat" }];
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => (d === "0" ? <Societes /> : d === "1" ? <Comptes key="1" /> : d === "2" ? <Fiches key="2" /> : <Dossiers key="3" />)} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
