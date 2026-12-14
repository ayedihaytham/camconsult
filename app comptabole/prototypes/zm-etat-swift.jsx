// Maquette (non livrée) : l'État SWIFT refait de zéro sur la table (tapis encre, feuilles blanches, Big Shoulders Display et
// Familjen Grotesk), avec l'en-tête « ligne de compte ». Rien de l'ancien écran : ni bandeau à métriques, ni tableau à badges, ni fenêtre
// de saisie, ni fenêtre « Voir », ni boîte de confirmation ; tout s'ouvre à l'endroit cliqué.
// On garde seulement ce qui existe (src/store/etatSwift.ts, server/routes/etatSwift.js, src/lib/swiftDoublons.ts) :
//   - le cabinet pose un virement SWIFT d'une société : date, montant en dinars (TND), libellé, banque ; brouillon puis « envoyé » ;
//   - envoyé, la société le voit (notification) et le justifie par ses factures d'achat : n°, fournisseur, montant en devise, devise,
//     taux, montant TND, pièce ; elle indique la devise du virement et son équivalent ;
//   - le contrôle se fait en devise : justifié quand les factures atteignent l'équivalent (à 0,001 près), écart quand elles le dépassent,
//     en cours entre les deux, à justifier sans facture ;
//   - doublons (même date, montant, libellé) : seuls ceux non envoyés et sans facture se retirent ;
//   - l'écran sert aussi dans une collecte de pièces, et la société a sa propre vue (elle lit le virement, saisit ses factures).
//   1. Les bordereaux : les virements rangés par état, chacun en bordereau ; ouvert, il montre ses factures et se complète dessous.
//   2. La balance : chaque virement est une jauge en devise que ses factures remplissent ; ouvert, le calcul virement − factures.
//   3. Le circuit : préparés, envoyés, en cours, justifiés ; un virement avance d'une colonne à l'autre et s'ouvre dans sa colonne.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { AlertTriangle, Building2, Check, ChevronDown, Eye, FileText, Paperclip, Pencil, Plus, Search, Send, Trash2, Upload } from "lucide-react";
import { Coin, Demo, Entete, Menu, sansAccents, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const nf3 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const r3 = (n) => Math.round(n * 1000) / 1000;
const tnd = (n) => nf3.format(n);
const dv = (n) => nf2.format(n);
const date = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "–");
const SOCIETE = { nom: "Sahel Textile Industries", code: "STI" };

const VIREMENTS = [
  { id: "v1", date: "2026-11-28", montant: 186420.5, libelle: "Règlement fournisseurs fils et teintures", banque: "BIAT", envoye: false, devise: "EUR", equivalent: null, factures: [] },
  { id: "v2", date: "2026-11-12", montant: 98740, libelle: "Achat machines à coudre", banque: "Attijari", envoye: true, devise: "EUR", equivalent: 28900, factures: [] },
  { id: "v3", date: "2026-10-30", montant: 254300.75, libelle: "Import tissu denim", banque: "BIAT", envoye: true, devise: "EUR", equivalent: 74450,
    factures: [
      { id: "f1", n: "INV-2026-0812", fournisseur: "Tessitura Lombarda", devise: "EUR", montant: 41200, taux: 3.4155, piece: "INV-0812.pdf" },
      { id: "f2", n: "INV-2026-0840", fournisseur: "Tessitura Lombarda", devise: "EUR", montant: 18650, taux: 3.4160, piece: "INV-0840.pdf" },
    ] },
  { id: "v4", date: "2026-10-08", montant: 61210.4, libelle: "Boutons et fermetures", banque: "UIB", envoye: true, devise: "USD", equivalent: 19800,
    factures: [
      { id: "f3", n: "YK-55102", fournisseur: "YKK Europe", devise: "USD", montant: 12400, taux: 3.0890, piece: "YK-55102.pdf" },
      { id: "f4", n: "YK-55188", fournisseur: "YKK Europe", devise: "USD", montant: 8150, taux: 3.0915, piece: null },
    ] },
  { id: "v5", date: "2026-09-15", montant: 132880, libelle: "Import coton peigné", banque: "BIAT", envoye: true, devise: "EUR", equivalent: 39000,
    factures: [
      { id: "f5", n: "CP-7731", fournisseur: "Filatura Biella", devise: "EUR", montant: 25000, taux: 3.4050, piece: "CP-7731.pdf" },
      { id: "f6", n: "CP-7745", fournisseur: "Filatura Biella", devise: "EUR", montant: 14000, taux: 3.4085, piece: "CP-7745.pdf" },
    ] },
  { id: "v6", date: "2026-11-28", montant: 186420.5, libelle: "Règlement fournisseurs fils et teintures", banque: "BIAT", envoye: false, devise: "EUR", equivalent: null, factures: [] },
];
const AUTRES_SOCIETES = [
  { nom: "Oléa Export", code: "OLE", virements: 4, aJustifier: 0, enCours: 1, justifies: 3, montant: 412800.25, dernier: "2026-11-20" },
  { nom: "Mécanique du Sud", code: "MDS", virements: 9, aJustifier: 3, enCours: 2, justifies: 4, montant: 1288450, dernier: "2026-12-02" },
  { nom: "Djerba Évasion", code: "DEV", virements: 0, aJustifier: 0, enCours: 0, justifies: 0, montant: 0, dernier: null },
];
const LIB = { brouillon: "Brouillon", a_justifier: "À justifier", en_cours: "En cours", justifie: "Justifié", ecart: "Écart" };
const TON = { brouillon: "gris", a_justifier: "ambre", en_cours: "bleu", justifie: "vert", ecart: "rouge" };

function calculer(v) {
  const justifieDevise = r3(v.factures.reduce((s, f) => s + f.montant, 0));
  const justifieTnd = r3(v.factures.reduce((s, f) => s + f.montant * f.taux, 0));
  const reste = v.equivalent ? r3(v.equivalent - justifieDevise) : null;
  const statut = !v.envoye ? "brouillon" : v.factures.length === 0 ? "a_justifier" : reste === null ? "en_cours" : Math.abs(reste) < 0.0005 ? "justifie" : reste < 0 ? "ecart" : "en_cours";
  return { ...v, justifieDevise, justifieTnd, reste, statut };
}
const cleDoublon = (v) => `${v.date}|${v.montant}|${v.libelle}`;

function useSwift() {
  const [virements, setVirements] = useState(VIREMENTS);
  const [ouvert, setOuvert] = useState(null);
  const [societe, setSociete] = useState(false);
  const [filtre, setFiltre] = useState(null);
  const [q, setQ] = useState("");
  const [nouveau, setNouveau] = useState(false);
  const [dire, annonce] = useAnnonce();
  const vs = virements.map(calculer);
  const groupes = new Map();
  vs.forEach((v) => groupes.set(cleDoublon(v), [...(groupes.get(cleDoublon(v)) ?? []), v]));
  const doublons = [...groupes.values()].filter((g) => g.length > 1).flatMap((g) => g.slice(1));
  const retirables = doublons.filter((v) => !v.envoye && v.factures.length === 0);
  const visiblesSociete = societe ? vs.filter((v) => v.envoye) : vs;
  const cherche = (v) => !q.trim() || sansAccents(`${v.libelle} ${v.banque} ${v.factures.map((f) => `${f.n} ${f.fournisseur}`).join(" ")}`).includes(sansAccents(q.trim()));
  const garde = (v) => !filtre || (filtre === "attente" ? ["brouillon", "a_justifier", "ecart"].includes(v.statut) : v.statut === filtre);
  const visibles = visiblesSociete.filter((v) => cherche(v) && garde(v));
  const compte = (s) => visiblesSociete.filter((v) => v.statut === s).length;
  const maj = (id, f) => setVirements((xs) => xs.map((v) => (v.id === id ? f(v) : v)));
  const actions = {
    envoyer: (ids) => {
      const avant = virements;
      setVirements((xs) => xs.map((v) => (ids.includes(v.id) ? { ...v, envoye: true } : v)));
      dire(ids.length > 1 ? `${ids.length} virements envoyés : la société est prévenue` : "Virement envoyé : la société est prévenue", () => setVirements(avant));
    },
    supprimer: (id) => {
      const avant = virements;
      setVirements((xs) => xs.filter((v) => v.id !== id));
      setOuvert(null);
      dire("Virement supprimé avec ses factures", () => setVirements(avant));
    },
    retirerDoublons: () => {
      const avant = virements;
      const ids = retirables.map((v) => v.id);
      setVirements((xs) => xs.filter((v) => !ids.includes(v.id)));
      dire(`${ids.length} doublon${ids.length > 1 ? "s" : ""} vide${ids.length > 1 ? "s" : ""} retiré${ids.length > 1 ? "s" : ""}`, () => setVirements(avant));
    },
    ajouterFacture: (id, f) => {
      maj(id, (v) => ({ ...v, factures: [...v.factures, { ...f, id: `f${Date.now()}` }] }));
      dire(`Facture ${f.n} ajoutée`);
    },
    retirerFacture: (id, fid) => maj(id, (v) => ({ ...v, factures: v.factures.filter((f) => f.id !== fid) })),
    equivalent: (id, devise, montant) => maj(id, (v) => ({ ...v, devise, equivalent: montant })),
    creer: (v) => {
      setVirements((xs) => [{ ...v, id: `v${Date.now()}`, factures: [], equivalent: null, devise: "EUR" }, ...xs]);
      setNouveau(false);
      dire(v.envoye ? "Virement envoyé à la société" : "Virement enregistré en brouillon");
    },
  };
  return { vs, visibles, compte, doublons, retirables, ouvert, setOuvert, societe, setSociete, filtre, setFiltre, q, setQ, nouveau, setNouveau, actions, dire, annonce };
}

/* ---------------------------------------------------------------- Pièces communes */
function EnteteSwift({ a, phrase }) {
  const f = (e) => () => a.setFiltre(a.filtre === e ? null : e);
  const attente = a.compte("brouillon") + a.compte("a_justifier") + a.compte("ecart");
  const total = a.vs.filter((v) => !a.societe || v.envoye).reduce((s, v) => s + v.montant, 0);
  return (
    <Entete
      surtitre={`${SOCIETE.nom}, virements en devises`}
      titre="État SWIFT"
      phrase={phrase}
      totaux={[
        { n: tnd(total), lib: "TND virés à justifier" },
        { n: attente, lib: a.societe ? "attendent vos factures" : "attendent un geste", alerte: attente > 0, actif: a.filtre === "attente", onClick: f("attente") },
        { n: a.compte("en_cours"), lib: "en cours", actif: a.filtre === "en_cours", onClick: f("en_cours") },
        { n: a.compte("justifie"), lib: "justifiés", actif: a.filtre === "justifie", onClick: f("justifie") },
      ]}
      outils={
        <>
          <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher un virement ou une facture</span>
            <input type="search" value={a.q} onChange={(e) => a.setQ(e.target.value)} placeholder="Libellé, banque, n° de facture" />
          </label>
          <div className="q-choix is-sombre" role="group" aria-label="Vue de la démonstration">
            <button type="button" aria-pressed={!a.societe} onClick={() => a.setSociete(false)}>Vue du cabinet</button>
            <button type="button" aria-pressed={a.societe} onClick={() => a.setSociete(true)}>Vue de la société</button>
          </div>
        </>
      }
      actions={!a.societe && <button type="button" className="lc-b is-plein" aria-expanded={a.nouveau} onClick={() => a.setNouveau(!a.nouveau)}><Plus aria-hidden="true" />Nouveau virement</button>}
    />
  );
}

/** Entrée du module (/etat-swift) : une ligne par société, ce qui attend et le montant viré. */
function Societes({ onOuvrir, annonce }) {
  const ici = { nom: SOCIETE.nom, code: SOCIETE.code, virements: 6, aJustifier: 3, enCours: 2, justifies: 1, montant: 919872.15, dernier: "2026-11-28", ici: true };
  const lignes = [ici, ...AUTRES_SOCIETES].sort((a, b) => b.aJustifier - a.aJustifier || b.virements - a.virements);
  return (
    <main className="q-page">
      <Coin />
      <Entete surtitre="Cabinet, virements en devises" titre="État SWIFT" phrase="Pour chaque société, les virements SWIFT en dinars et les factures d'achat qui les justifient en devise."
        totaux={[{ n: lignes.reduce((s, l) => s + l.aJustifier, 0), lib: "virements à justifier", alerte: true }, { n: lignes.filter((l) => l.virements).length, lib: "sociétés suivies" }]}
        outils={<label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher une société</span><input type="search" placeholder="Société, code" /></label>} />
      <ol className="sw-societes">
        {lignes.map((l) => (
          <li key={l.nom}>
            <button type="button" onClick={() => l.ici && onOuvrir()} aria-disabled={!l.ici}>
              <span><b>{l.nom}</b><small>{l.code}, {l.virements ? `${l.virements} virement${l.virements > 1 ? "s" : ""}, dernier le ${date(l.dernier)}` : "aucun virement SWIFT"}</small></span>
              <span className="sw-mt">{l.virements ? <>{tnd(l.montant)}<small>TND</small></> : <span className="q-doux">–</span>}</span>
              <span className="sw-societes__etat">
                {l.aJustifier > 0 && <span className="q-ton is-ambre">{l.aJustifier} à justifier</span>}
                {l.enCours > 0 && <span className="q-ton is-bleu">{l.enCours} en cours</span>}
                {l.virements > 0 && l.aJustifier + l.enCours === 0 && <span className="q-ton is-vert"><Check aria-hidden="true" />tout justifié</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {annonce}
    </main>
  );
}

/** Nouveau virement : s'ouvre sous la barre d'outils, à l'endroit du bouton. */
function NouveauVirement({ a }) {
  const [v, setV] = useState({ date: "2026-12-14", montant: "", libelle: "", banque: "" });
  const ch = (k) => (e) => setV({ ...v, [k]: e.target.value });
  const montant = Number(String(v.montant).replace(/\s/g, "").replace(",", "."));
  const ok = v.libelle.trim() && v.banque.trim() && montant > 0;
  const creer = (envoye) => ok && a.actions.creer({ date: v.date, montant, libelle: v.libelle.trim(), banque: v.banque.trim(), envoye });
  return (
    <section className="sw-nouveau" aria-label="Nouveau virement">
      <div className="sw-nouveau__champs">
        <label className="q-champ"><span>Date</span><input type="date" value={v.date} onChange={ch("date")} /></label>
        <label className="q-champ"><span>Montant (TND)</span><input inputMode="decimal" value={v.montant} onChange={ch("montant")} placeholder="0,000" className="sw-chiffre" /></label>
        <label className="q-champ is-large"><span>Libellé</span><input value={v.libelle} onChange={ch("libelle")} placeholder="Ex. Règlement fournisseurs import" /></label>
        <label className="q-champ"><span>Banque</span><input value={v.banque} onChange={ch("banque")} placeholder="Ex. BIAT" /></label>
      </div>
      <footer>
        <small>La société ne voit le virement qu'une fois envoyé ; elle reçoit alors une notification avec le montant à justifier.</small>
        <button type="button" className="q-lien" onClick={() => a.setNouveau(false)}>Annuler</button>
        <button type="button" className="q-b is-petit" disabled={!ok} onClick={() => creer(false)}>Garder en brouillon</button>
        <button type="button" className="q-b is-petit is-plein" disabled={!ok} onClick={() => creer(true)}><Send aria-hidden="true" />Envoyer à la société</button>
      </footer>
    </section>
  );
}

function Doublons({ a }) {
  if (a.societe || a.doublons.length === 0) return null;
  return (
    <p className="sw-doublons" role="alert">
      <AlertTriangle aria-hidden="true" />
      <span><b>{a.doublons.length} virement{a.doublons.length > 1 ? "s" : ""} en double</b> (même date, montant et libellé), sans doute un import fait deux fois.
        {a.retirables.length === 0 && " Aucun ne peut être retiré : ils sont envoyés ou ont des factures."}</span>
      {a.retirables.length > 0 && <button type="button" className="q-b is-petit" onClick={a.actions.retirerDoublons}>Retirer {a.retirables.length} doublon{a.retirables.length > 1 ? "s" : ""} vide{a.retirables.length > 1 ? "s" : ""}</button>}
    </p>
  );
}

/** Ce que la société indique : la devise du virement et son équivalent (le contrôle se fait sur ce montant). */
function Equivalent({ a, v }) {
  const [ed, setEd] = useState(v.equivalent === null);
  const [devise, setDevise] = useState(v.devise);
  const [m, setM] = useState(v.equivalent ? String(v.equivalent).replace(".", ",") : "");
  if (!v.envoye) return null;
  if (!ed)
    return (
      <p className="sw-equiv">
        Équivalent en devise : <b>{dv(v.equivalent)} {v.devise}</b>
        {a.societe && <button type="button" className="q-lien" onClick={() => setEd(true)}><Pencil aria-hidden="true" />Modifier</button>}
      </p>
    );
  if (!a.societe) return <p className="sw-equiv is-attente">La société n'a pas encore indiqué l'équivalent en devise de ce virement.</p>;
  const n = Number(m.replace(/\s/g, "").replace(",", "."));
  return (
    <div className="sw-equiv is-saisie">
      <span>Ce virement correspond à</span>
      <input inputMode="decimal" aria-label="Équivalent en devise" className="sw-chiffre" value={m} onChange={(e) => setM(e.target.value)} placeholder="0,00" />
      <div className="sw-devises" role="group" aria-label="Devise du virement">
        {["EUR", "USD", "GBP"].map((d) => <button key={d} type="button" aria-pressed={devise === d} onClick={() => setDevise(d)}>{d}</button>)}
      </div>
      <button type="button" className="q-b is-petit is-plein" disabled={!(n > 0)} onClick={() => (a.actions.equivalent(v.id, devise, n), setEd(false))}>Valider</button>
    </div>
  );
}

/** Les factures d'achat d'un virement, et la ligne d'ajout (la société la remplit ; le cabinet corrige). */
function Factures({ a, v }) {
  const vide = { n: "", fournisseur: "", montant: "", taux: "", piece: null };
  const [f, setF] = useState(vide);
  const ch = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const num = (t) => Number(String(t).replace(/\s/g, "").replace(",", "."));
  const ok = f.n.trim() && num(f.montant) > 0 && num(f.taux) > 0;
  const ajouter = () => { if (!ok) return; a.actions.ajouterFacture(v.id, { n: f.n.trim(), fournisseur: f.fournisseur.trim(), devise: v.devise, montant: num(f.montant), taux: num(f.taux), piece: f.piece }); setF(vide); };
  const peutSaisir = v.equivalent !== null && (a.societe || v.factures.length > 0);
  return (
    <div className="sw-factures">
      {v.factures.length > 0 && (
        <table>
          <thead><tr><th scope="col">Facture</th><th scope="col">Fournisseur</th><th scope="col" className="is-n">{v.devise}</th><th scope="col" className="is-n">Taux</th><th scope="col" className="is-n">TND</th><th scope="col"><span className="sr-only">Pièce et retrait</span></th></tr></thead>
          <tbody>
            {v.factures.map((x) => (
              <tr key={x.id}>
                <th scope="row">{x.n}</th>
                <td>{x.fournisseur || <span className="q-doux">–</span>}</td>
                <td className="is-n">{dv(x.montant)}</td>
                <td className="is-n">{String(x.taux).replace(".", ",")}</td>
                <td className="is-n">{tnd(r3(x.montant * x.taux))}</td>
                <td className="is-fin">
                  {x.piece ? <button type="button" className="q-lien" onClick={() => a.dire(`Pièce ${x.piece} ouverte`)}><Paperclip aria-hidden="true" />{x.piece}</button> : <span className="q-ton is-ambre">pièce manquante</span>}
                  <button type="button" className="sw-x" aria-label={`Retirer la facture ${x.n}`} onClick={() => a.actions.retirerFacture(v.id, x.id)}><Trash2 aria-hidden="true" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {peutSaisir ? (
        <div className="sw-ajout" aria-label="Ajouter une facture">
          <input aria-label="N° de facture" value={f.n} onChange={ch("n")} placeholder="N° de facture" />
          <input aria-label="Fournisseur" value={f.fournisseur} onChange={ch("fournisseur")} placeholder="Fournisseur" />
          <input aria-label={`Montant en ${v.devise}`} className="sw-chiffre" value={f.montant} onChange={ch("montant")} placeholder={`Montant ${v.devise}`} />
          <input aria-label="Taux" className="sw-chiffre" value={f.taux} onChange={ch("taux")} placeholder="Taux" />
          <button type="button" className={`q-b is-petit ${f.piece ? "" : "is-pale"}`} onClick={() => setF({ ...f, piece: f.piece ? null : `${f.n || "facture"}.pdf` })}><Upload aria-hidden="true" />{f.piece ? "Pièce jointe" : "Pièce"}</button>
          <button type="button" className="q-b is-petit is-plein" disabled={!ok} onClick={ajouter}><Plus aria-hidden="true" />Ajouter</button>
        </div>
      ) : (
        v.factures.length === 0 && <p className="q-doux sw-factures__vide">{!v.envoye ? "Pas encore envoyé : la société ne voit pas ce virement." : v.equivalent === null ? "La société commence par indiquer l'équivalent en devise, puis ses factures." : "Aucune facture reçue de la société."}</p>
      )}
    </div>
  );
}

function Gestes({ a, v }) {
  if (a.societe) return null;
  return (
    <div className="sw-gestes">
      {!v.envoye && <button type="button" className="q-b is-petit is-plein" onClick={() => a.actions.envoyer([v.id])}><Send aria-hidden="true" />Envoyer à la société</button>}
      <button type="button" className="q-b is-petit" onClick={() => a.dire("Date, montant, libellé et banque se modifient sur place")}><Pencil aria-hidden="true" />Modifier</button>
      <Menu libelle={`Autres gestes : ${v.libelle}`} items={[{ lib: "Supprimer le virement", icone: Trash2, rouge: true, onClick: () => a.actions.supprimer(v.id) }]} />
    </div>
  );
}

const Etat = ({ v }) => <span className={`q-ton is-${TON[v.statut]}`}>{v.statut === "ecart" && <AlertTriangle aria-hidden="true" />}{LIB[v.statut]}</span>;
const Reste = ({ v }) =>
  !v.envoye ? <span className="q-doux">pas encore envoyé</span>
    : v.reste === null ? <span className="q-doux">équivalent à indiquer</span>
    : v.statut === "justifie" ? <span className="sw-reste is-ok"><Check aria-hidden="true" />{v.factures.length} facture{v.factures.length > 1 ? "s" : ""}, {dv(v.equivalent)} {v.devise}</span>
    : v.reste < 0 ? <span className="sw-reste is-rouge">{dv(-v.reste)} {v.devise} de trop</span>
    : <span className="sw-reste">reste {dv(v.reste)} {v.devise}</span>;

function Page({ a, phrase, children }) {
  return (
    <main className="q-page">
      <Coin retour={{ lib: "État SWIFT", onClick: () => a.setPage("societes") }} />
      <EnteteSwift a={a} phrase={phrase} />
      {a.nouveau && !a.societe && <NouveauVirement a={a} />}
      <Doublons a={a} />
      {a.societe && <p className="sw-bandeau">Vue de la société : date, montant, libellé et banque viennent du cabinet. Indiquez l'équivalent en devise, puis vos factures d'achat jusqu'à l'atteindre.</p>}
      {children}
      {a.visibles.length === 0 && <p className="sw-vide">Aucun virement ne correspond. <button type="button" className="q-lien" onClick={() => (a.setFiltre(null), a.setQ(""))}>Tout afficher</button></p>}
      {a.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 1. Les bordereaux */
const ORDRE = ["ecart", "a_justifier", "brouillon", "en_cours", "justifie"];
const TITRES = { ecart: "Factures au-delà du virement", a_justifier: "En attente des factures", brouillon: "Préparés, pas encore envoyés", en_cours: "En cours de justification", justifie: "Justifiés" };

function Bordereau({ a, v }) {
  const o = a.ouvert === v.id;
  return (
    <li className={`sw-bord ton-${TON[v.statut]} ${o ? "is-ouvert" : ""}`}>
      <div className="sw-bord__tete">
        <span className="sw-bord__date">{date(v.date)}<small>{v.banque}</small></span>
        <h3><button type="button" aria-expanded={o} onClick={() => a.setOuvert(o ? null : v.id)}>{v.libelle}</button></h3>
        <span className="sw-mt">{tnd(v.montant)}<small>TND</small></span>
        <span className="sw-bord__etat"><Etat v={v} /><Reste v={v} /></span>
        <ChevronDown className="sw-fleche" aria-hidden="true" />
      </div>
      {o && (
        <div className="sw-bord__corps">
          <Equivalent a={a} v={v} />
          <Factures a={a} v={v} />
          <Gestes a={a} v={v} />
        </div>
      )}
    </li>
  );
}

function DirectionBordereaux() {
  const a = usePage();
  if (a.page === "societes") return <Societes onOuvrir={() => a.setPage("releve")} annonce={a.annonce} />;
  return (
    <Page a={a} phrase="Chaque virement est un bordereau, rangé par ce qu'il attend ; un clic l'ouvre sur ses factures d'achat.">
      {ORDRE.map((s) => {
        const xs = a.visibles.filter((v) => v.statut === s);
        if (!xs.length) return null;
        return (
          <section key={s} className="sw-pile" aria-labelledby={`p-${s}`}>
            <h2 id={`p-${s}`}>{TITRES[s]} <small>{xs.length}</small>
              {s === "brouillon" && !a.societe && xs.length > 1 && <button type="button" className="q-b is-petit is-fantome" onClick={() => a.actions.envoyer(xs.map((v) => v.id))}><Send aria-hidden="true" />Envoyer les {xs.length}</button>}
            </h2>
            <ul className="sw-bords">{xs.map((v) => <Bordereau key={v.id} a={a} v={v} />)}</ul>
          </section>
        );
      })}
    </Page>
  );
}

/* ---------------------------------------------------------------- 2. La balance */
/** La jauge d'un virement : l'équivalent en devise vaut toute la longueur ; chaque facture en est un segment, le dépassement déborde en rouge. */
function Jauge({ v, grande }) {
  if (v.equivalent === null) return <div className="sw-jauge is-vide" aria-label="Équivalent en devise pas encore indiqué"><span>équivalent en devise à indiquer</span></div>;
  const base = Math.max(v.equivalent, v.justifieDevise);
  return (
    <div className={`sw-jauge ${grande ? "is-grande" : ""}`} role="img" aria-label={`${dv(v.justifieDevise)} ${v.devise} justifiés sur ${dv(v.equivalent)}`}>
      <div className="sw-jauge__piste" style={{ width: `${(v.equivalent / base) * 100}%` }} />
      <div className="sw-jauge__segments">
        {v.factures.map((f) => <span key={f.id} title={`${f.n} : ${dv(f.montant)} ${v.devise}`} style={{ width: `${(f.montant / base) * 100}%` }} className={v.statut === "ecart" ? "is-rouge" : v.statut === "justifie" ? "is-vert" : ""}>{grande && f.montant / base > 0.14 && <small>{f.n}</small>}</span>)}
      </div>
      {v.statut === "ecart" && <i className="sw-jauge__borne" style={{ left: `${(v.equivalent / base) * 100}%` }} aria-hidden="true" />}
    </div>
  );
}

function Balance({ a, v }) {
  return (
    <div className="sw-balance">
      <section>
        <h4>Le virement</h4>
        <dl>
          <div><dt>Viré le {date(v.date)}, {v.banque}</dt><dd>{tnd(v.montant)} <small>TND</small></dd></div>
          <div><dt>Équivalent indiqué par la société</dt><dd>{v.equivalent === null ? <span className="q-doux">–</span> : <>{dv(v.equivalent)} <small>{v.devise}</small></>}</dd></div>
        </dl>
        {a.societe && <Equivalent a={a} v={v} />}
      </section>
      <span className="sw-balance__moins" aria-hidden="true">−</span>
      <section>
        <h4>Les factures <small>{v.factures.length}</small></h4>
        <dl>
          <div><dt>Total en devise</dt><dd>{dv(v.justifieDevise)} <small>{v.devise}</small></dd></div>
          <div><dt>Contre-valeur au taux des factures</dt><dd>{tnd(v.justifieTnd)} <small>TND</small></dd></div>
        </dl>
      </section>
      <span className="sw-balance__egal" aria-hidden="true">=</span>
      <section className={`sw-balance__reste ton-${TON[v.statut]}`}>
        <h4>Reste</h4>
        <b>{v.reste === null ? "–" : dv(Math.abs(v.reste))} <small>{v.reste === null ? "" : v.devise}</small></b>
        <Etat v={v} />
      </section>
    </div>
  );
}

function DirectionBalance() {
  const a = usePage();
  if (a.page === "societes") return <Societes onOuvrir={() => a.setPage("releve")} annonce={a.annonce} />;
  return (
    <Page a={a} phrase="Chaque virement est une jauge en devise que ses factures d'achat remplissent ; justifié quand elle est pleine, en écart si elle déborde.">
      <ul className="sw-jauges">
        {a.visibles.map((v) => {
          const o = a.ouvert === v.id;
          return (
            <li key={v.id} className={o ? "is-ouvert" : ""}>
              <div className="sw-ligne">
                <span className="sw-bord__date">{date(v.date)}<small>{v.banque}</small></span>
                <h3><button type="button" aria-expanded={o} onClick={() => a.setOuvert(o ? null : v.id)}>{v.libelle}</button><small>{tnd(v.montant)} TND{!v.envoye && ", brouillon"}</small></h3>
                <Jauge v={v} />
                <span className="sw-ligne__etat"><Reste v={v} /></span>
                <ChevronDown className="sw-fleche" aria-hidden="true" />
              </div>
              {o && (
                <div className="sw-ligne__corps">
                  <Jauge v={v} grande />
                  <Balance a={a} v={v} />
                  <Factures a={a} v={v} />
                  <Gestes a={a} v={v} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Page>
  );
}

/* ---------------------------------------------------------------- 3. Le circuit */
const COLONNES = [
  { id: "prepare", lib: "Préparés", aide: "pas encore vus par la société", statuts: ["brouillon"] },
  { id: "envoye", lib: "Envoyés", aide: "la société n'a rien fourni", statuts: ["a_justifier"] },
  { id: "cours", lib: "En cours", aide: "factures en partie, ou au-delà", statuts: ["en_cours", "ecart"] },
  { id: "fait", lib: "Justifiés", aide: "les factures atteignent le virement", statuts: ["justifie"] },
];

function DirectionCircuit() {
  const a = usePage();
  if (a.page === "societes") return <Societes onOuvrir={() => a.setPage("releve")} annonce={a.annonce} />;
  const cols = a.societe ? COLONNES.slice(1) : COLONNES;
  return (
    <Page a={a} phrase="Le chemin d'un virement : préparé, envoyé à la société, justifié peu à peu par ses factures. Un virement s'ouvre dans sa colonne.">
      <div className="sw-circuit" style={{ "--n": cols.length }}>
        {cols.map((c) => {
          const xs = a.visibles.filter((v) => c.statuts.includes(v.statut));
          return (
            <section key={c.id} className="sw-col" aria-labelledby={`c-${c.id}`}>
              <header>
                <h2 id={`c-${c.id}`}>{c.lib} <small>{xs.length}</small></h2>
                <p>{c.aide}</p>
                {c.id === "prepare" && xs.length > 0 && <button type="button" className="q-b is-petit is-fantome" onClick={() => a.actions.envoyer(xs.map((v) => v.id))}><Send aria-hidden="true" />Tout envoyer</button>}
                {c.id === "envoye" && xs.length > 0 && !a.societe && <button type="button" className="q-b is-petit is-fantome" onClick={() => a.dire(`Rappel envoyé à ${SOCIETE.nom} pour ${xs.length} virement${xs.length > 1 ? "s" : ""}`)}><Building2 aria-hidden="true" />Rappeler la société</button>}
              </header>
              {xs.length === 0 ? <p className="sw-col__vide">Rien ici.</p> : (
                <ul>
                  {xs.map((v) => {
                    const o = a.ouvert === v.id;
                    return (
                      <li key={v.id} className={`sw-fiche ton-${TON[v.statut]} ${o ? "is-ouvert" : ""}`}>
                        <button type="button" className="sw-fiche__tete" aria-expanded={o} onClick={() => a.setOuvert(o ? null : v.id)}>
                          <span className="sw-fiche__date">{date(v.date)}, {v.banque}</span>
                          <b>{v.libelle}</b>
                          <span className="sw-mt">{tnd(v.montant)}<small>TND</small></span>
                          {v.envoye && <Jauge v={v} />}
                          <span className="sw-fiche__pied">{v.statut === "ecart" ? <Etat v={v} /> : null}<Reste v={v} />{v.factures.length > 0 && <small><FileText aria-hidden="true" />{v.factures.length}</small>}</span>
                        </button>
                        {o && (
                          <div className="sw-fiche__corps">
                            <Equivalent a={a} v={v} />
                            <Factures a={a} v={v} />
                            <Gestes a={a} v={v} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </Page>
  );
}

function usePage() {
  const a = useSwift();
  const [page, setPage] = useState("releve");
  return { ...a, page, setPage };
}

/* ---------------------------------------------------------------- Styles */
const css = `
.sw-mt { display:inline-flex; align-items:baseline; justify-content:flex-end; gap:5px; font:800 22px var(--titre); font-variant-numeric:tabular-nums; white-space:nowrap; }
.sw-mt small { color:var(--gris); font:600 12px var(--corps); }
.sw-chiffre { text-align:right; font-variant-numeric:tabular-nums; }
.q-b.is-pale { border-style:dashed; color:var(--gris); }

.sw-societes { display:grid; gap:10px; margin:22px 0 0; padding:0; list-style:none; }
.sw-societes button { display:grid; grid-template-columns:minmax(0, 1fr) auto minmax(220px, auto); align-items:center; gap:14px 24px; width:100%; padding:16px 20px; border:0; border-radius:14px; background:var(--carte); color:var(--encre); text-align:left; box-shadow:var(--ombre); }
.sw-societes button[aria-disabled="true"] { cursor:default; opacity:.82; }
.sw-societes button:not([aria-disabled="true"]):hover b { text-decoration:underline; text-underline-offset:3px; }
.sw-societes b { display:block; font:800 22px/1.1 var(--titre); } .sw-societes small { color:var(--gris); font-size:13.5px; }
.sw-societes__etat { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:6px; }

.sw-nouveau { margin-top:14px; padding:16px 18px; border-radius:14px; background:var(--carte); color:var(--encre); animation:sw-fondu .22s var(--courbe) both; }
.sw-nouveau__champs { display:grid; grid-template-columns:160px 200px minmax(0, 1fr) 200px; gap:12px; }
.sw-nouveau__champs .is-large { grid-column:auto; }
.sw-nouveau footer { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:10px 14px; margin-top:12px; }
.sw-nouveau footer small { margin-right:auto; max-width:62ch; color:var(--gris); font-size:13px; }
.sw-doublons { display:flex; flex-wrap:wrap; align-items:center; gap:10px 14px; margin:14px 0 0; padding:12px 16px; border-radius:12px; background:var(--ambre-pale); color:var(--ambre); }
.sw-doublons span { flex:1 1 360px; } .sw-doublons b { color:var(--ambre); }
.sw-bandeau { margin:14px 0 0; padding:10px 14px; border-radius:10px; background:var(--tapis-2); color:var(--texte); font-size:14px; }
.sw-vide { margin:24px 0 0; color:var(--doux); } .sw-vide .q-lien { color:var(--clair); }
.sw-fleche { color:var(--gris); transition:transform .2s var(--courbe); } [aria-expanded="true"] ~ .sw-fleche, .is-ouvert .sw-fleche { transform:rotate(180deg); }
.sw-reste { color:var(--ambre); font-size:13.5px; font-weight:600; white-space:nowrap; } .sw-reste.is-ok { display:inline-flex; align-items:center; gap:4px; color:var(--vert); } .sw-reste.is-ok svg { width:14px; height:14px; } .sw-reste.is-rouge { color:var(--rouge); }

/* Factures et saisie, partagées */
.sw-equiv { display:flex; flex-wrap:wrap; align-items:center; gap:8px 14px; margin:0; font-size:14px; } .sw-equiv b { font-variant-numeric:tabular-nums; }
.sw-equiv.is-attente { color:var(--ambre); font-weight:600; }
.sw-equiv.is-saisie { padding:10px 12px; border-radius:10px; background:var(--bleu-pale); }
.sw-equiv input { width:150px; height:34px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; background:#fff; color:var(--encre); }
.sw-devises { display:flex; gap:3px; padding:3px; border-radius:9px; background:#fff; }
.sw-devises button { height:28px; padding:0 10px; border:0; border-radius:6px; background:none; color:var(--gris); font-weight:700; font-size:13px; } .sw-devises button[aria-pressed="true"] { background:var(--encre); color:#fff; }
.sw-factures table { width:100%; border-collapse:collapse; font-size:14px; }
.sw-factures th, .sw-factures td { padding:7px 8px; border-bottom:1px solid var(--filet); text-align:left; }
.sw-factures thead th { color:var(--gris); font-size:12.5px; font-weight:600; }
.sw-factures tbody th { font-weight:700; } .sw-factures .is-n { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
.sw-factures .is-fin { display:flex; align-items:center; justify-content:flex-end; gap:8px; white-space:nowrap; }
.sw-x { display:grid; width:30px; height:30px; place-items:center; border:0; border-radius:7px; background:none; color:var(--gris); } .sw-x:hover { background:var(--rouge-pale); color:var(--rouge); } .sw-x svg { width:15px; height:15px; }
.sw-ajout { display:grid; grid-template-columns:minmax(120px, 1fr) minmax(120px, 1fr) 130px 90px auto auto; gap:8px; margin-top:10px; }
.sw-ajout input { min-width:0; height:32px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; background:#fff; color:var(--encre); }
.sw-ajout input:focus { border-color:var(--encre); outline:2px solid var(--bleu-pale); }
.sw-factures__vide { padding:4px 0; }
.sw-gestes { display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding-top:10px; border-top:1px solid var(--filet); }
.sw-gestes .q-menu { margin-left:auto; }

/* 1. Les bordereaux */
.sw-pile { margin-top:26px; }
.sw-pile h2 { display:flex; flex-wrap:wrap; align-items:center; gap:10px; margin:0 0 10px; color:var(--clair); font:800 24px var(--titre); }
.sw-pile h2 small { color:var(--doux); font:700 15px var(--corps); } .sw-pile h2 .q-b { margin-left:auto; font:600 13.5px var(--corps); }
.sw-bords { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.sw-bord { position:relative; border-radius:12px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.sw-bord::before { content:""; position:absolute; inset:10px auto 10px 0; width:4px; border-radius:0 4px 4px 0; background:var(--ton); }
.sw-bord.ton-gris { --ton:#A3ABB5; } .sw-bord.ton-ambre { --ton:var(--kraft-2); } .sw-bord.ton-bleu { --ton:var(--bleu); } .sw-bord.ton-vert { --ton:var(--vert); } .sw-bord.ton-rouge { --ton:var(--rouge); }
.sw-bord__tete { position:relative; display:grid; grid-template-columns:110px minmax(0, 1fr) auto minmax(200px, auto) 22px; align-items:center; gap:14px; padding:12px 16px 12px 20px; }
.sw-bord__date { display:grid; font-weight:700; font-size:14px; font-variant-numeric:tabular-nums; } .sw-bord__date small { color:var(--gris); font-weight:500; }
.sw-bord h3 { margin:0; font-size:16px; font-weight:700; } .sw-bord h3 button, .sw-ligne h3 button { padding:0; border:0; background:none; color:inherit; font:inherit; text-align:left; }
.sw-bord h3 button::after, .sw-ligne h3 button::after { content:""; position:absolute; inset:0; } .sw-bord h3 button:hover, .sw-ligne h3 button:hover { text-decoration:underline; text-underline-offset:3px; }
.sw-bord__etat { display:grid; justify-items:end; gap:3px; }
.sw-bord__corps, .sw-ligne__corps, .sw-fiche__corps { display:grid; gap:12px; padding:4px 16px 16px 20px; animation:sw-fondu .22s var(--courbe) both; }

/* 2. La balance */
.sw-jauges { display:grid; gap:8px; margin:22px 0 0; padding:0; list-style:none; }
.sw-jauges > li { border-radius:12px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.sw-ligne { position:relative; display:grid; grid-template-columns:110px minmax(180px, 1.1fr) minmax(200px, 1.4fr) 170px 22px; align-items:center; gap:16px; padding:12px 16px; }
.sw-ligne h3 { display:grid; margin:0; font-size:15.5px; font-weight:700; } .sw-ligne h3 small { color:var(--gris); font-weight:500; font-size:13px; font-variant-numeric:tabular-nums; }
.sw-ligne__etat { text-align:right; }
.sw-jauge { position:relative; height:12px; }
.sw-jauge__piste { position:absolute; inset:0 auto 0 0; border-radius:4px; background:var(--filet); }
.sw-jauge__segments { position:absolute; inset:0; display:flex; gap:2px; }
.sw-jauge__segments span { display:flex; align-items:center; min-width:3px; padding:0 6px; border-radius:4px; background:var(--bleu); color:#fff; overflow:hidden; }
.sw-jauge__segments span.is-vert { background:var(--vert); } .sw-jauge__segments span.is-rouge { background:var(--rouge); }
.sw-jauge__segments small { font-size:12px; font-weight:600; white-space:nowrap; }
.sw-jauge__borne { position:absolute; top:-4px; bottom:-4px; width:2px; margin-left:-1px; background:var(--encre); }
.sw-jauge.is-grande { height:26px; }
.sw-jauge.is-vide { display:flex; align-items:center; height:12px; } .sw-jauge.is-vide span { color:var(--gris); font-size:13px; font-style:italic; }
.sw-balance { display:grid; grid-template-columns:minmax(0, 1fr) auto minmax(0, 1fr) auto minmax(170px, .6fr); align-items:start; gap:12px; }
.sw-balance section { display:grid; gap:8px; padding:12px 14px; border-radius:10px; background:var(--pale); }
.sw-balance h4 { margin:0; font:800 18px var(--titre); } .sw-balance h4 small { color:var(--gris); font:600 13px var(--corps); }
.sw-balance dl { display:grid; gap:4px; margin:0; } .sw-balance dl div { display:flex; justify-content:space-between; gap:10px; font-size:14px; }
.sw-balance dt { color:var(--gris); } .sw-balance dd { margin:0; font-weight:700; font-variant-numeric:tabular-nums; white-space:nowrap; } .sw-balance dd small { color:var(--gris); font-weight:600; }
.sw-balance__moins, .sw-balance__egal { align-self:center; color:var(--gris); font:800 28px var(--titre); }
.sw-balance__reste { justify-items:start; } .sw-balance__reste b { font:800 30px var(--titre); font-variant-numeric:tabular-nums; } .sw-balance__reste b small { color:var(--gris); font:600 13px var(--corps); }
.sw-balance__reste.ton-vert { background:var(--vert-pale); } .sw-balance__reste.ton-rouge { background:var(--rouge-pale); } .sw-balance__reste.ton-ambre, .sw-balance__reste.ton-bleu { background:var(--ambre-pale); }

/* 3. Le circuit */
.sw-circuit { display:grid; grid-template-columns:repeat(var(--n), minmax(0, 1fr)); gap:14px; margin-top:22px; align-items:start; }
.sw-col { min-width:0; padding:12px; border-radius:16px; background:var(--tapis-2); }
.sw-col > header { display:grid; gap:2px; margin-bottom:10px; } .sw-col h2 { margin:0; color:var(--clair); font:800 22px var(--titre); } .sw-col h2 small { color:var(--doux); font:700 14px var(--corps); }
.sw-col > header p { margin:0; color:var(--doux); font-size:13px; } .sw-col > header .q-b { justify-self:start; margin-top:6px; }
.sw-col ul { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.sw-col__vide { margin:0; padding:14px; border:1px dashed var(--trait); border-radius:10px; color:var(--doux); font-size:13.5px; text-align:center; }
.sw-fiche { position:relative; border-radius:12px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.sw-fiche::before { content:""; position:absolute; inset:0 0 auto; height:4px; border-radius:12px 12px 0 0; background:var(--ton); }
.sw-fiche.ton-gris { --ton:#A3ABB5; } .sw-fiche.ton-ambre { --ton:var(--kraft-2); } .sw-fiche.ton-bleu { --ton:var(--bleu); } .sw-fiche.ton-vert { --ton:var(--vert); } .sw-fiche.ton-rouge { --ton:var(--rouge); }
.sw-fiche__tete { display:grid; gap:6px; width:100%; padding:14px 14px 12px; border:0; background:none; color:inherit; text-align:left; }
.sw-fiche__tete:hover b { text-decoration:underline; text-underline-offset:3px; }
.sw-fiche__date { color:var(--gris); font-size:13px; } .sw-fiche__tete b { font-size:15px; } .sw-fiche__tete .sw-mt { justify-content:flex-start; }
.sw-fiche__pied { display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; } .sw-fiche__pied small { display:inline-flex; align-items:center; gap:3px; margin-left:auto; color:var(--gris); } .sw-fiche__pied svg { width:14px; height:14px; }
.sw-fiche__corps { min-width:0; padding:0 14px 14px; }
.sw-fiche__corps .sw-ajout { grid-template-columns:minmax(0, 1fr) minmax(0, 1fr); } .sw-fiche__corps .sw-ajout > button:last-child { grid-column:1 / -1; }
/* Dans une colonne, chaque facture tient sur deux lignes : n° et montant, puis fournisseur, contre-valeur et pièce. */
.sw-fiche__corps .sw-factures table, .sw-fiche__corps .sw-factures tbody, .sw-fiche__corps .sw-factures tr { display:block; } .sw-fiche__corps .sw-factures thead { display:none; }
.sw-fiche__corps .sw-factures tr { display:grid; grid-template-columns:minmax(0, 1fr) auto; padding:8px 0; border-bottom:1px solid var(--filet); }
.sw-fiche__corps .sw-factures th, .sw-fiche__corps .sw-factures td { padding:1px 0; border:0; overflow-wrap:anywhere; }
.sw-fiche__corps .sw-factures td:nth-child(2) { grid-column:1; grid-row:2; color:var(--gris); } .sw-fiche__corps .sw-factures td:nth-child(3) { grid-column:2; grid-row:1; }
.sw-fiche__corps .sw-factures td:nth-child(4) { display:none; } .sw-fiche__corps .sw-factures td:nth-child(5) { grid-column:2; grid-row:2; color:var(--gris); }
.sw-fiche__corps .sw-factures .is-fin { grid-column:1 / -1; justify-content:flex-start; }

@keyframes sw-fondu { from { opacity:0; transform:translateY(-4px); } }
@media (max-width: 1100px) {
  .lc { grid-template-columns:minmax(0, 1fr); } .lc-compte { flex-wrap:wrap; row-gap:8px; } .lc-compte > li:first-child .lc-total { padding-left:0; } .lc-total { justify-items:start; text-align:left; }
  .sw-nouveau__champs { grid-template-columns:1fr 1fr; }
  .sw-ligne { grid-template-columns:100px minmax(0, 1fr) 150px 22px; } .sw-ligne .sw-jauge:not(.is-grande) { grid-column:2 / 4; grid-row:2; }
  .sw-balance { grid-template-columns:minmax(0, 1fr); } .sw-balance__moins, .sw-balance__egal { display:none; }
  .sw-circuit { grid-template-columns:repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 767px) {
  .sw-societes button { grid-template-columns:minmax(0, 1fr) auto; } .sw-societes__etat { grid-column:1 / -1; justify-content:flex-start; }
  .sw-nouveau__champs { grid-template-columns:minmax(0, 1fr); }
  .sw-bord__tete { grid-template-columns:minmax(0, 1fr) auto; gap:4px 10px; } .sw-bord__date { grid-column:1; grid-row:1; display:flex; gap:8px; } .sw-bord h3 { grid-column:1 / -1; grid-row:2; }
  .sw-bord__tete .sw-mt { grid-column:2; grid-row:1; } .sw-bord__etat { grid-column:1 / -1; grid-row:3; justify-items:start; display:flex; gap:10px; } .sw-bord__tete .sw-fleche { display:none; }
  .sw-ligne { grid-template-columns:minmax(0, 1fr) auto; gap:6px 10px; } .sw-ligne .sw-bord__date { display:flex; gap:8px; } .sw-ligne h3 { grid-column:1 / -1; grid-row:2; } .sw-ligne .sw-jauge:not(.is-grande) { grid-column:1 / -1; grid-row:3; }
  .sw-ligne__etat { grid-column:2; grid-row:1; } .sw-ligne .sw-fleche { display:none; }
  .sw-circuit { grid-template-columns:minmax(0, 1fr); }
  .sw-ajout { grid-template-columns:1fr 1fr; } .sw-ajout > button:last-child { grid-column:1 / -1; }
  .sw-factures table, .sw-factures tbody, .sw-factures tr { display:block; } .sw-factures thead { display:none; }
  .sw-factures tr { display:grid; grid-template-columns:minmax(0, 1fr) auto; padding:8px 0; border-bottom:1px solid var(--filet); }
  .sw-factures th, .sw-factures td { padding:2px 0; border:0; } .sw-factures td:nth-child(2) { grid-column:1; grid-row:2; color:var(--gris); }
  .sw-factures td:nth-child(3) { grid-column:2; grid-row:1; } .sw-factures td:nth-child(4) { display:none; } .sw-factures td:nth-child(5) { grid-column:2; grid-row:2; color:var(--gris); }
  .sw-factures .is-fin { grid-column:1 / -1; justify-content:flex-start; }
}
@media (prefers-reduced-motion: reduce) { .sw-nouveau, .sw-bord__corps, .sw-ligne__corps, .sw-fiche__corps { animation:none; } .sw-fleche { transition:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [
  { id: "1", lib: "1 · Les bordereaux" },
  { id: "2", lib: "2 · La balance" },
  { id: "3", lib: "3 · Le circuit" },
];
const ECRANS = { 1: DirectionBordereaux, 2: DirectionBalance, 3: DirectionCircuit };
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => { const E = ECRANS[d] ?? DirectionBordereaux; return <E key={d} />; }} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
