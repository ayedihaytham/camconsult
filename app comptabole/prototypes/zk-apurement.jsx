// Maquette (non livrée) : l'Apurement TVA refait de zéro sur la table (tapis encre, feuilles blanches, Big Shoulders Display et Familjen
// Grotesk), avec l'en-tête « ligne de compte ». Rien de l'ancien écran : ni bandeau à métriques, ni menu « Dossier… » en liste déroulante,
// ni tableau shadcn, ni fiche latérale (sheet), ni panneaux empilés.
// On garde seulement ce qui existe (docs/apurement/GUIDE_UTILISATION.md, server/apurement/controls.js) :
//   - réservé à l'équipe du cabinet ; une société, une année, un trimestre (T1 à T4) ;
//   - une facture d'achat en suspension : n°, date (jour, ou seulement le mois), HT, taux, TVA calculée (correction manuelle = exception),
//     fournisseur, bon de commande (BC) ; un BC relève d'une autorisation ; une autorisation couvre plusieurs BC ;
//   - justificatifs joints (fichier, ou pièce existante de Structuration, Collecte, Stock) ; origine : saisie, import, reprise de Stock ;
//   - contrôles : blocage (BC manquant, date incomplète, matricule fiscal à vérifier, date du BC manquante, hors trimestre sans motif) ou
//     avertissement (TVA corrigée à la main, facture antérieure au BC, identité corrigée) ; un avertissement est « revu » avec un motif ;
//   - déclaration du trimestre : brouillon → à valider → validée (version figée) ; puis dépôt (date, référence, preuve) accepté ou rejeté ;
//     un rejet ouvre une nouvelle version. Excel/PDF sont des rapports internes ; rien n'est déposé automatiquement.
//   1. Les autorisations : une chemise par autorisation, ses BC en intercalaires, les factures dessous ; « À affecter » d'abord.
//   2. Le circuit : le trimestre comme un parcours en quatre étapes (saisir, compléter, faire valider, suivre le dépôt), l'étape ouverte sur place.
//   3. Le récapitulatif : la feuille de la déclaration elle-même, ligne par ligne, les blocages notés dans la marge ; une ligne se corrige dessous.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertTriangle, Check, CheckCircle2, ChevronDown, Download, Eye, FileSpreadsheet, FileText, Link2, Lock, Paperclip, Pencil, Plus,
  Search, Send, ShieldCheck, Stamp, Upload, X,
} from "lucide-react";
import { Carte, Champ, Coin, Demo, Entete, Menu, sansAccents, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const nf3 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const r3 = (n) => Math.round(n * 1000) / 1000;
const montant = (n) => nf3.format(n);
const lire = (t) => { const n = Number(String(t).replace(/[\s  ]/g, "").replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
const date = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "–");
const SOCIETE = "Huilerie Ben Ammar";
const ANNEE = 2026;
const MOIS_T = { T1: "janvier à mars", T2: "avril à juin", T3: "juillet à septembre", T4: "octobre à décembre" };

const AUTORISATIONS = [
  { id: "a1", numero: "AUT-2026-014", objet: "Matières et emballages pour l'export", du: "2026-01-01", au: "2026-12-31", plafond: 250000, consomme: 52000 },
  { id: "a2", numero: "AUT-2025-221", objet: "Pièces de rechange des lignes de trituration", du: "2025-07-01", au: "2026-06-30", plafond: 60000, consomme: 43400 },
];
const FOURNISSEURS = [
  { id: "f1", nom: "Emballages Médina", mf: "1234567/A/M/000", verifie: true },
  { id: "f2", nom: "Vetro Tunisie", mf: "0987654/B/A/000", verifie: true },
  { id: "f3", nom: "Sotupa Pièces", mf: "1122334/C", verifie: false },
  { id: "f4", nom: "Cartonnerie du Cap Bon", mf: "5566778/D/M/000", verifie: true },
];
const BCS = [
  { id: "b1", numero: "BC-118", date: "2026-10-02", autorisation: "a1", fournisseur: "f1" },
  { id: "b2", numero: "BC-121", date: "2026-10-20", autorisation: "a1", fournisseur: "f2" },
  { id: "b3", numero: "BC-125", date: "2026-11-12", autorisation: "a1", fournisseur: "f4" },
  { id: "b4", numero: "BC-130", date: null, autorisation: "a2", fournisseur: "f3" },
];
let k = 0;
const fa = (num, d, prec, f, bc, ht, taux, o = {}) => ({ id: `x${++k}`, num, date: d, precision: prec, fournisseur: f, bc, ht, taux, tvaManuelle: false, motifs: {}, pieces: 1, origine: "saisie", ...o });
const FACTURES = [
  fa("EM-2041", "2026-10-06", "day", "f1", "b1", 18400, 19),
  fa("EM-2077", "2026-10-29", "day", "f1", "b1", 9250.5, 19, { origine: "import" }),
  fa("VT-5512", "2026-10-15", "day", "f2", "b2", 42600, 19),
  fa("VT-5590", "2026-11-18", "day", "f2", "b2", 27310, 19, { tvaManuelle: true, tvaCorrigee: 5188.9 }),
  fa("CCB-0931", "2026-11-25", "day", "f4", "b3", 6120, 19, { origine: "stock" }),
  fa("CCB-0950", "2026-12", "month", "f4", "b3", 3980, 19, { pieces: 0 }),
  fa("STP-77", "2026-12-03", "day", "f3", "b4", 11240, 19),
  fa("EM-2102", "2026-12-08", "day", "f1", null, 7600, 19, { pieces: 0 }),
  fa("VT-5633", "2026-12-11", "day", "f2", null, 15800, 19),
];
const AUTRES_SOCIETES = [
  { nom: "Fruits du Sud SARL", factures: 14, tva: 21480.6, blocages: 0, decl: "pret_a_valider" },
  { nom: "Oliva Iberica Tunisie", factures: 6, tva: 9105, blocages: 2, decl: null },
  { nom: "Carthage Distribution", factures: 22, tva: 48210.35, blocages: 0, decl: "valide" },
  { nom: "Boulangerie El Amen", factures: 0, tva: 0, blocages: 0, decl: null },
];
const HISTORIQUE = { T1: { statut: "accepte", ref: "DEP-2026-T1-0042", le: "2026-04-24" }, T2: { statut: "accepte", ref: "DEP-2026-T2-0117", le: "2026-07-21" }, T3: { statut: "rejete", ref: "DEP-2026-T3-0088", le: "2026-10-22", v2: "depose" } };

const fournisseur = (id) => FOURNISSEURS.find((f) => f.id === id);
const bcDe = (id) => BCS.find((b) => b.id === id);
const autDe = (id) => AUTORISATIONS.find((a) => a.id === id);
const tvaDe = (f) => (f.tvaManuelle ? f.tvaCorrigee : r3((f.ht * f.taux) / 100));

/** Les contrôles d'une facture, comme le serveur : blocages d'abord, puis avertissements (un avertissement revu porte son motif). */
function controles(f, fs) {
  const out = [];
  const four = fs.find((x) => x.id === f.fournisseur);
  const bc = bcDe(f.bc);
  if (!f.bc) out.push({ code: "BC", grave: true, action: "Affecter un bon de commande" });
  if (f.precision !== "day") out.push({ code: "DATE", grave: true, action: "Compléter la date de facture" });
  if (four && !four.verifie) out.push({ code: "MF", grave: true, action: `Vérifier le matricule fiscal de ${four.nom}` });
  if (bc && !bc.date) out.push({ code: "DATEBC", grave: true, action: `Compléter la date du ${bc.numero}` });
  if (f.tvaManuelle) out.push({ code: "TVA", grave: false, action: "TVA corrigée à la main : contrôler le justificatif", revu: f.motifs.TVA });
  if (bc?.date && f.precision === "day" && f.date < bc.date) out.push({ code: "AVANT", grave: false, action: `Facture antérieure au ${bc.numero}`, revu: f.motifs.AVANT });
  return out;
}
const etat = (cs) => (cs.some((c) => c.grave) ? "corriger" : cs.some((c) => !c.grave && !c.revu) ? "revoir" : "prete");
const ETAT = { corriger: { lib: "À corriger", ton: "is-rouge" }, revoir: { lib: "À faire revoir", ton: "is-ambre" }, prete: { lib: "Prête", ton: "is-vert" } };
const DECL = {
  null: { lib: "Pas encore préparée", ton: "is-gris" },
  brouillon: { lib: "Brouillon", ton: "is-gris" },
  pret_a_valider: { lib: "À valider par le responsable", ton: "is-bleu" },
  valide: { lib: "Validée, version figée", ton: "is-vert" },
};

/* ---------------------------------------------------------------- État commun */
function useApurement() {
  const [factures, setFactures] = useState(FACTURES);
  const [fours, setFours] = useState(FOURNISSEURS);
  const [trimestre, setTrimestre] = useState("T4");
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState(null);
  const [ouverte, setOuverte] = useState(null);
  const [decl, setDecl] = useState({ statut: null, version: 1, depot: null });
  const [carte, setCarte] = useState(null);
  const [dire, annonce] = useAnnonce();

  const avec = factures.map((f) => ({ ...f, cs: controles(f, fours) })).map((f) => ({ ...f, etat: etat(f.cs) }));
  const cherche = (f) => !q.trim() || sansAccents(`${f.num} ${fournisseur(f.fournisseur)?.nom} ${bcDe(f.bc)?.numero ?? ""}`).includes(sansAccents(q.trim()));
  const visibles = avec.filter((f) => cherche(f) && (!filtre || f.etat === filtre));
  const ht = r3(avec.reduce((s, f) => s + f.ht, 0));
  const tva = r3(avec.reduce((s, f) => s + tvaDe(f), 0));
  const nb = (e) => avec.filter((f) => f.etat === e).length;
  const maj = (id, patch) => setFactures((fs) => fs.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const actions = {
    affecter: (f, bc) => (maj(f.id, { bc }), dire(`${f.num} rattachée au ${bcDe(bc).numero}`, () => maj(f.id, { bc: null }))),
    dater: (f, d) => (maj(f.id, { date: d, precision: "day" }), dire(`Date de ${f.num} complétée`)),
    verifier: (fid) => (setFours((xs) => xs.map((x) => (x.id === fid ? { ...x, verifie: true } : x))), dire(`Matricule fiscal de ${fournisseur(fid).nom} vérifié`)),
    revoir: (f, code, motif) => (maj(f.id, { motifs: { ...f.motifs, [code]: motif } }), dire(`Avertissement revu pour ${f.num}`)),
    joindre: (f) => (maj(f.id, { pieces: f.pieces + 1 }), dire(`Justificatif joint à ${f.num}`)),
    preparer: () => (setDecl((d) => ({ ...d, statut: "brouillon" })), dire(`Déclaration ${trimestre} ${ANNEE} préparée en brouillon`)),
    soumettre: () => (setDecl((d) => ({ ...d, statut: "pret_a_valider" })), dire("Déclaration soumise à validation")),
    valider: () => (setDecl((d) => ({ ...d, statut: "valide" })), dire(`Version ${decl.version} validée : elle est figée`)),
    deposer: (le, ref) => (setDecl((d) => ({ ...d, depot: { le, ref, statut: "depose" } })), setCarte(null), dire(`Dépôt ${ref} enregistré`)),
    reponse: (statut) => (setDecl((d) => (statut === "rejete" ? { statut: "brouillon", version: d.version + 1, depot: null, rejet: d.depot } : { ...d, depot: { ...d.depot, statut } })), dire(statut === "accepte" ? "Dépôt accepté : le trimestre est clos" : "Dépôt rejeté : une version 2 est ouverte en brouillon")),
  };
  const bloque = nb("corriger") > 0;
  return { factures: avec, visibles, fours, trimestre, setTrimestre, q, setQ, filtre, setFiltre, ouverte, setOuverte, decl, carte, setCarte, ht, tva, nb, actions, bloque, dire, annonce };
}

/* ---------------------------------------------------------------- Pièces communes */
function EnteteApurement({ a, phrase, outilsEnPlus }) {
  const f = (e) => () => a.setFiltre(a.filtre === e ? null : e);
  return (
    <Entete
      surtitre={`${SOCIETE}, achats en suspension de TVA`}
      titre={<>Apurement TVA <span className="ap-periode">{a.trimestre} {ANNEE}</span></>}
      phrase={phrase}
      totaux={[
        { n: a.factures.length, lib: `factures, ${MOIS_T[a.trimestre]}` },
        { n: montant(a.tva), lib: "TND de TVA suspendue" },
        { n: a.nb("corriger"), lib: "à corriger", alerte: a.nb("corriger") > 0, actif: a.filtre === "corriger", onClick: f("corriger") },
        { n: a.nb("revoir"), lib: "à faire revoir", actif: a.filtre === "revoir", onClick: f("revoir") },
      ]}
      outils={
        <>
          <div className="q-choix is-sombre" role="group" aria-label={`Trimestre ${ANNEE}`}>
            {["T1", "T2", "T3", "T4"].map((t) => <button key={t} type="button" aria-pressed={a.trimestre === t} onClick={() => a.setTrimestre(t)}>{t} {ANNEE}</button>)}
          </div>
          <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher une facture</span>
            <input type="search" value={a.q} onChange={(e) => a.setQ(e.target.value)} placeholder="Facture, fournisseur, BC" />
          </label>
          {outilsEnPlus}
        </>
      }
      actions={
        <>
          <Menu libelle="Le dossier de la société" texte="Dossier" icone={ChevronDown} sombre items={[
            { lib: "Fournisseurs et matricules", icone: ShieldCheck, onClick: () => a.dire("Les fournisseurs s'ouvrent ici") },
            { lib: "Autorisations", icone: Stamp, onClick: () => a.dire("Les autorisations s'ouvrent ici") },
            { lib: "Bons de commande", icone: FileText, onClick: () => a.dire("Les bons de commande s'ouvrent ici") },
            { lib: "Profil fiscal et rappels", icone: Pencil, onClick: () => a.dire("Le profil fiscal s'ouvre ici") },
          ]} />
          <button type="button" className="lc-b" onClick={() => a.setCarte({ t: "import" })}><Upload aria-hidden="true" />Importer des achats</button>
          <button type="button" className="lc-b is-plein" onClick={() => a.dire("Nouvelle facture ouverte à sa place")}><Plus aria-hidden="true" />Ajouter une facture</button>
        </>
      }
    />
  );
}

/** Ce qui manque à une facture, chaque blocage avec son geste ; un avertissement se revoit avec un motif. */
function Gestes({ a, f, compact }) {
  const [motif, setMotif] = useState({});
  const [jour, setJour] = useState("");
  const bcsPossibles = BCS.filter((b) => b.fournisseur === f.fournisseur);
  if (f.cs.length === 0) return <p className="ap-ok"><CheckCircle2 aria-hidden="true" />Rien à compléter : la facture entre dans la déclaration.</p>;
  return (
    <ul className={`ap-gestes ${compact ? "is-compact" : ""}`}>
      {f.cs.map((c) => (
        <li key={c.code} className={c.grave ? "is-grave" : c.revu ? "is-revu" : "is-avert"}>
          <span className="ap-gestes__quoi">
            {c.grave ? <AlertTriangle aria-hidden="true" /> : c.revu ? <Check aria-hidden="true" /> : <Eye aria-hidden="true" />}
            <span><b>{c.action}</b>{c.revu && <small>Revu : « {c.revu} »</small>}</span>
          </span>
          {c.code === "BC" && (
            <span className="ap-gestes__faire">
              {bcsPossibles.length ? (
                bcsPossibles.map((b) => <button key={b.id} type="button" className="q-b is-petit" onClick={() => a.actions.affecter(f, b.id)}><Link2 aria-hidden="true" />Rattacher au {b.numero}, {date(b.date)}</button>)
              ) : <span className="q-doux">Aucun BC pour ce fournisseur.</span>}
              <button type="button" className="q-lien" onClick={() => a.dire("Création du BC ouverte ici")}><Plus aria-hidden="true" />Créer le BC ici</button>
            </span>
          )}
          {c.code === "DATE" && (
            <span className="ap-gestes__faire">
              <label className="ap-mini"><span className="sr-only">Jour de la facture {f.num}</span>
                <input type="date" min={`${f.date}-01`} max={`${f.date}-31`} value={jour} onChange={(e) => setJour(e.target.value)} />
              </label>
              <button type="button" className="q-b is-petit is-plein" disabled={!jour} onClick={() => a.actions.dater(f, jour)}><Check aria-hidden="true" />Compléter</button>
            </span>
          )}
          {c.code === "MF" && (
            <span className="ap-gestes__faire">
              <span className="q-doux">Saisi : {fournisseur(f.fournisseur).mf}</span>
              <button type="button" className="q-b is-petit" onClick={() => a.actions.verifier(f.fournisseur)}><ShieldCheck aria-hidden="true" />Vérifié sur le document</button>
            </span>
          )}
          {c.code === "DATEBC" && <span className="ap-gestes__faire"><button type="button" className="q-b is-petit" onClick={() => a.dire("Le BC s'ouvre pour sa date")}><Pencil aria-hidden="true" />Ouvrir le BC</button></span>}
          {!c.grave && !c.revu && (
            <span className="ap-gestes__faire">
              <label className="ap-mini is-large"><span className="sr-only">Motif de la revue</span>
                <input value={motif[c.code] ?? ""} onChange={(e) => setMotif((m) => ({ ...m, [c.code]: e.target.value }))} placeholder="Motif du responsable" />
              </label>
              <button type="button" className="q-b is-petit" disabled={!motif[c.code]?.trim()} onClick={() => a.actions.revoir(f, c.code, motif[c.code].trim())}><Check aria-hidden="true" />Revu</button>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** La fiche d'une facture, ouverte à sa place : ce qu'elle dit, ses pièces, ce qui manque. */
function Fiche({ a, f }) {
  const four = fournisseur(f.fournisseur);
  const bc = bcDe(f.bc);
  return (
    <div className="ap-fiche">
      <dl className="ap-fiche__dit">
        <div><dt>Fournisseur</dt><dd>{four.nom}<small>{four.mf}{four.verifie ? "" : ", à vérifier"}</small></dd></div>
        <div><dt>Date</dt><dd>{f.precision === "day" ? date(f.date) : `Mois connu : ${f.date.slice(5)}/${f.date.slice(0, 4)}`}</dd></div>
        <div><dt>Bon de commande</dt><dd>{bc ? <>{bc.numero}<small>{autDe(bc.autorisation).numero}</small></> : "À affecter"}</dd></div>
        <div><dt>HT, taux</dt><dd>{montant(f.ht)} TND<small>{f.taux} %</small></dd></div>
        <div><dt>TVA suspendue</dt><dd>{montant(tvaDe(f))} TND<small>{f.tvaManuelle ? `calculée ${montant(r3((f.ht * f.taux) / 100))}, corrigée` : "calculée"}</small></dd></div>
      </dl>
      <div className="ap-fiche__pieces">
        <span><Paperclip aria-hidden="true" />{f.pieces ? `${f.pieces} justificatif${f.pieces > 1 ? "s" : ""}` : "Aucun justificatif"}</span>
        <button type="button" className="q-b is-petit" onClick={() => a.actions.joindre(f)}><Upload aria-hidden="true" />Joindre</button>
        <button type="button" className="q-b is-petit" onClick={() => a.dire("Les pièces de Structuration, Collecte et Stock s'ouvrent ici")}><Link2 aria-hidden="true" />Pièce existante</button>
        <button type="button" className="q-b is-petit is-fantome-clair" onClick={() => a.dire("Modification de la facture")}><Pencil aria-hidden="true" />Modifier</button>
      </div>
      <Gestes a={a} f={f} />
    </div>
  );
}

const origine = (f) => (f.origine === "import" ? "importée" : f.origine === "stock" ? "reprise de Stock" : null);

/** La bande de la déclaration : où en est le trimestre, et le geste suivant. */
function Declaration({ a, compact }) {
  const d = a.decl;
  const st = DECL[d.statut];
  const geste = d.depot
    ? d.depot.statut === "depose" && (
        <span className="ap-decl__gestes">
          <button type="button" className="q-b is-petit" onClick={() => a.actions.reponse("accepte")}><Check aria-hidden="true" />Accepté, preuve jointe</button>
          <button type="button" className="q-b is-petit" onClick={() => a.actions.reponse("rejete")}><X aria-hidden="true" />Rejeté</button>
        </span>
      )
    : d.statut === null ? <button type="button" className="q-b is-plein" disabled={a.bloque} onClick={a.actions.preparer}><FileText aria-hidden="true" />Préparer la déclaration</button>
    : d.statut === "brouillon" ? <button type="button" className="q-b is-plein" disabled={a.bloque} onClick={a.actions.soumettre}><Send aria-hidden="true" />Soumettre à validation</button>
    : d.statut === "pret_a_valider" ? <button type="button" className="q-b is-plein" onClick={a.actions.valider}><Stamp aria-hidden="true" />Valider (responsable)</button>
    : <button type="button" className="q-b is-plein" onClick={() => a.setCarte({ t: "depot" })}><Send aria-hidden="true" />Enregistrer le dépôt</button>;
  return (
    <section className={`ap-decl ${compact ? "is-compact" : ""}`} aria-label={`Déclaration ${a.trimestre} ${ANNEE}`}>
      <div className="ap-decl__etat">
        <h2>Déclaration {a.trimestre} {ANNEE}{d.version > 1 ? `, version ${d.version}` : ""}</h2>
        <span className={`q-ton ${d.depot ? (d.depot.statut === "accepte" ? "is-vert" : "is-bleu") : st.ton}`}>
          {d.statut === "valide" && <Lock aria-hidden="true" />}
          {d.depot ? (d.depot.statut === "accepte" ? `Dépôt ${d.depot.ref} accepté` : `Déposée le ${date(d.depot.le)}, ${d.depot.ref}, réponse attendue`) : st.lib}
        </span>
        <p>
          {a.bloque && !d.depot && d.statut !== "valide"
            ? `${a.nb("corriger")} facture${a.nb("corriger") > 1 ? "s" : ""} à corriger avant de ${d.statut ? "soumettre" : "préparer"}.`
            : d.rejet ? `Version 1 rejetée (${d.rejet.ref}) : corrigez puis faites valider cette version.`
            : d.statut === "valide" && !d.depot ? "Le dépôt se fait hors de l'application ; enregistrez ensuite sa date, sa référence et sa preuve."
            : "Excel et PDF restent des rapports internes : télécharger n'est pas déposer."}
        </p>
      </div>
      <span className="ap-decl__geste">
        {d.statut && <Menu libelle="Exporter la déclaration" texte="Exporter" icone={Download} items={[
          { lib: d.statut === "valide" ? "Excel, version validée" : "Excel, brouillon non validé", icone: FileSpreadsheet, onClick: () => a.dire("Excel téléchargé") },
          { lib: d.statut === "valide" ? "PDF, version validée" : "PDF, brouillon non validé", icone: FileText, onClick: () => a.dire("PDF téléchargé") },
        ]} />}
        {geste}
      </span>
    </section>
  );
}

function Cartes({ a }) {
  const [le, setLe] = useState("2026-12-14");
  const [ref, setRef] = useState("");
  if (!a.carte) return null;
  if (a.carte.t === "depot")
    return (
      <Carte titre={`Dépôt de la déclaration ${a.trimestre} ${ANNEE}`} sous="Le dépôt se fait auprès du destinataire compétent ; on enregistre ici ce qui prouve qu'il a eu lieu." onFermer={() => a.setCarte(null)}
        pied={<><button type="button" className="q-b" onClick={() => a.setCarte(null)}>Annuler</button><button type="button" className="q-b is-plein" disabled={!ref.trim()} onClick={() => a.actions.deposer(le, ref.trim())}><Check aria-hidden="true" />Enregistrer le dépôt</button></>}>
        <div className="q-grille">
          <Champ lib="Déposée le"><input type="date" value={le} onChange={(e) => setLe(e.target.value)} /></Champ>
          <Champ lib="Référence du dépôt"><input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="ex. DEP-2026-T4-0131" autoFocus /></Champ>
          <Champ lib="Preuve" large aide="Accusé de réception, capture du dépôt."><button type="button" className="q-b"><Paperclip aria-hidden="true" />Joindre la preuve</button></Champ>
        </div>
      </Carte>
    );
  return (
    <Carte titre="Importer un fichier d'achats" sous="Le classeur au modèle du cabinet, une ligne par facture. L'aperçu n'enregistre rien ; un même fichier ne s'importe pas deux fois." onFermer={() => a.setCarte(null)} large
      pied={<><button type="button" className="q-lien" onClick={() => a.dire("Modèle Excel vierge téléchargé")}><Download aria-hidden="true" />Modèle Excel vierge</button><span style={{ flex: 1 }} /><button type="button" className="q-b" onClick={() => a.setCarte(null)}>Annuler</button><button type="button" className="q-b is-plein" disabled><Upload aria-hidden="true" />Prévisualiser</button></>}>
      <button type="button" className="q-depot" onClick={() => a.dire("Choix du fichier")}><Upload aria-hidden="true" /><b>Choisir le classeur</b><span>.xlsx, au modèle du cabinet</span></button>
    </Carte>
  );
}

/** Entrée du module (/apurement) : une ligne par société, son trimestre en cours. */
function Societes({ a, onOuvrir }) {
  const ici = { nom: SOCIETE, factures: a.factures.length, tva: a.tva, blocages: a.nb("corriger"), decl: a.decl.statut, ici: true };
  const lignes = [ici, ...AUTRES_SOCIETES];
  const total = lignes.reduce((s, l) => s + l.blocages, 0);
  return (
    <main className="q-page">
      <Coin />
      <Entete surtitre="Cabinet, achats en suspension de TVA" titre="Apurement TVA" phrase={`Pour chaque société, le ${a.trimestre} ${ANNEE} : ce qui reste à corriger, puis où en est la déclaration.`}
        totaux={[{ n: lignes.filter((l) => l.factures).length, lib: "sociétés avec des factures" }, { n: total, lib: "factures à corriger", alerte: total > 0 }, { n: lignes.filter((l) => l.decl === "pret_a_valider").length, lib: "déclaration à valider" }]}
        outils={<>
          <div className="q-choix is-sombre" role="group" aria-label="Trimestre">{["T1", "T2", "T3", "T4"].map((t) => <button key={t} type="button" aria-pressed={a.trimestre === t} onClick={() => a.setTrimestre(t)}>{t} {ANNEE}</button>)}</div>
          <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher une société</span><input type="search" placeholder="Société, code, RNE" /></label>
        </>} />
      <ol className="ap-societes">
        {lignes.map((l) => (
          <li key={l.nom}>
            <button type="button" onClick={() => l.ici && onOuvrir()} aria-disabled={!l.ici}>
              <b>{l.nom}</b>
              <small>{l.factures ? `${l.factures} facture${l.factures > 1 ? "s" : ""} au ${a.trimestre}` : "Aucune facture ce trimestre"}</small>
              <span className="ap-societes__tva">{l.factures ? <>{montant(l.tva)} <small>TND suspendus</small></> : <span className="q-doux">–</span>}</span>
              <span className="ap-societes__etat">
                {l.blocages > 0 && <span className="q-ton is-rouge">{l.blocages} à corriger</span>}
                {l.factures > 0 && <span className={`q-ton ${DECL[l.decl].ton}`}>{DECL[l.decl].lib}</span>}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {a.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 1. Les autorisations */
function LigneFacture({ a, f }) {
  const ouvert = a.ouverte === f.id;
  const four = fournisseur(f.fournisseur);
  return (
    <li className={`ap-ligne ${ouvert ? "is-ouvert" : ""} is-${f.etat}`}>
      <div className="ap-ligne__tete">
        <h4><button type="button" aria-expanded={ouvert} onClick={() => a.setOuverte(ouvert ? null : f.id)}>{f.num}</button></h4>
        <span className="ap-ligne__qui">{four.nom}<small>{f.precision === "day" ? date(f.date) : "jour inconnu"}{origine(f) ? `, ${origine(f)}` : ""}</small></span>
        <span className="ap-mt">{montant(f.ht)}<small>HT</small></span>
        <span className="ap-mt is-tva">{montant(tvaDe(f))}<small>TVA</small></span>
        <span className="ap-ligne__etat"><span className={`q-ton ${ETAT[f.etat].ton}`}>{ETAT[f.etat].lib}</span>{!f.pieces && <span className="q-ton is-gris"><Paperclip aria-hidden="true" />0</span>}</span>
        <ChevronDown className="ap-fleche" aria-hidden="true" />
      </div>
      {ouvert && <Fiche a={a} f={f} />}
    </li>
  );
}

function Autorisations() {
  const a = useApurement();
  const [liste, setListe] = useState(false);
  if (liste) return <Societes a={a} onOuvrir={() => setListe(false)} />;
  const sansBc = a.visibles.filter((f) => !f.bc);
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Sociétés", onClick: () => setListe(true) }} />
      <EnteteApurement a={a} phrase="Une chemise par autorisation, ses bons de commande en intercalaires, les factures du trimestre dessous. Une facture s'ouvre sur place." />
      {sansBc.length > 0 && (
        <section className="ap-chemise is-affecter" aria-label="Factures à affecter">
          <header className="ap-chemise__couv"><div><h2>À affecter</h2><small>Factures sans bon de commande : elles ne peuvent pas entrer dans la déclaration.</small></div></header>
          <ol className="ap-lignes">{sansBc.map((f) => <LigneFacture key={f.id} a={a} f={f} />)}</ol>
        </section>
      )}
      {AUTORISATIONS.map((au) => {
        const bcs = BCS.filter((b) => b.autorisation === au.id);
        const fs = a.visibles.filter((f) => bcs.some((b) => b.id === f.bc));
        const duT = a.factures.filter((f) => bcs.some((b) => b.id === f.bc));
        const pct = Math.min(100, Math.round(((au.consomme + duT.reduce((s, f) => s + f.ht, 0)) / au.plafond) * 100));
        if (!fs.length && (a.q || a.filtre)) return null;
        return (
          <section key={au.id} className="ap-chemise" aria-labelledby={`ap-${au.id}`}>
            <header className="ap-chemise__couv">
              <div>
                <h2 id={`ap-${au.id}`}>{au.numero}</h2>
                <small>{au.objet}, du {date(au.du)} au {date(au.au)}</small>
              </div>
              <div className="ap-plafond">
                <span><b>{pct} %</b> du plafond de {montant(au.plafond)} TND HT</span>
                <span className="ap-plafond__barre" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Plafond de ${au.numero} consommé`}><span style={{ width: `${pct}%` }} className={pct >= 90 ? "is-haut" : ""} /></span>
              </div>
            </header>
            {bcs.map((b) => {
              const duBc = fs.filter((f) => f.bc === b.id);
              if (!duBc.length && (a.q || a.filtre)) return null;
              return (
                <div key={b.id} className="ap-bc">
                  <h3 className="ap-bc__onglet">
                    <span>{b.numero}</span>
                    <small>{b.date ? date(b.date) : <span className="is-rouge">date à compléter</span>}, {fournisseur(b.fournisseur).nom}</small>
                  </h3>
                  {duBc.length ? <ol className="ap-lignes">{duBc.map((f) => <LigneFacture key={f.id} a={a} f={f} />)}</ol> : <p className="ap-bc__vide">Aucune facture ce trimestre.</p>}
                </div>
              );
            })}
          </section>
        );
      })}
      <Declaration a={a} />
      <Cartes a={a} />{a.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Le circuit */
const ETAPES = [
  { id: "saisir", lib: "Saisir", aide: "Factures, imports, reprises de Stock" },
  { id: "completer", lib: "Compléter", aide: "Ce qui manque, ce qui est à revoir" },
  { id: "valider", lib: "Faire valider", aide: "Récapitulatif et validation" },
  { id: "depot", lib: "Suivre le dépôt", aide: "Date, référence, réponse" },
];

function Circuit() {
  const a = useApurement();
  const [liste, setListe] = useState(false);
  const [etape, setEtape] = useState("completer");
  if (liste) return <Societes a={a} onOuvrir={() => setListe(false)} />;
  const aCompleter = a.visibles.filter((f) => f.etat !== "prete");
  const ORDRE = ["BC", "DATE", "MF", "DATEBC", "AVANT", "TVA"];
  const groupes = [...new Set(aCompleter.flatMap((f) => f.cs.filter((c) => c.grave || !c.revu).map((c) => c.code)))].sort((x, y) => ORDRE.indexOf(x) - ORDRE.indexOf(y));
  const etat = {
    saisir: { n: a.factures.length, ok: a.factures.length > 0 },
    completer: { n: a.nb("corriger") + a.nb("revoir"), ok: a.nb("corriger") + a.nb("revoir") === 0 },
    valider: { n: null, ok: a.decl.statut === "valide" },
    depot: { n: null, ok: a.decl.depot?.statut === "accepte" },
  };
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Sociétés", onClick: () => setListe(true) }} />
      <EnteteApurement a={a} phrase="Le trimestre est un parcours : saisir, compléter, faire valider, suivre le dépôt. L'étape choisie s'ouvre dessous." />
      <ol className="ap-circuit" aria-label="Étapes du trimestre">
        {ETAPES.map((e, i) => (
          <li key={e.id}>
            <button type="button" aria-current={etape === e.id ? "step" : undefined} onClick={() => setEtape(e.id)} className={etat[e.id].ok ? "is-fait" : ""}>
              <span className="ap-circuit__n">{etat[e.id].ok ? <Check aria-hidden="true" /> : i + 1}</span>
              <span><b>{e.lib}</b><small>{e.id === "completer" && etat.completer.n ? `${etat.completer.n} facture${etat.completer.n > 1 ? "s" : ""}` : e.id === "saisir" ? `${etat.saisir.n} factures` : e.id === "valider" ? DECL[a.decl.statut].lib : a.decl.depot ? a.decl.depot.ref : e.aide}</small></span>
            </button>
          </li>
        ))}
      </ol>

      {etape === "saisir" && (
        <section className="ap-feuille" aria-label="Factures du trimestre">
          <ol className="ap-lignes">{a.visibles.map((f) => <LigneFacture key={f.id} a={a} f={f} />)}</ol>
          <button type="button" className="ap-ajout" onClick={() => a.dire("Nouvelle facture ouverte ici")}><Plus aria-hidden="true" />Ajouter une facture</button>
        </section>
      )}

      {etape === "completer" && (
        aCompleter.length === 0 ? (
          <p className="q-vide ap-vide"><CheckCircle2 aria-hidden="true" />Tout est complet pour le {a.trimestre} : passez à la validation.</p>
        ) : (
          <div className="ap-piles">
            {groupes.map((code) => {
              const fs = aCompleter.filter((f) => f.cs.some((c) => c.code === code && (c.grave || !c.revu)));
              const ex = fs[0].cs.find((c) => c.code === code);
              return (
                <section key={code} className={`ap-pile ${ex.grave ? "is-grave" : ""}`} aria-labelledby={`ap-p-${code}`}>
                  <h2 id={`ap-p-${code}`}>{ex.grave ? <AlertTriangle aria-hidden="true" /> : <Eye aria-hidden="true" />}{code === "MF" ? "Vérifier un matricule fiscal" : code === "TVA" ? "Contrôler une TVA corrigée à la main" : code === "AVANT" ? "Facture antérieure à son BC" : ex.action}<small>{fs.length} facture{fs.length > 1 ? "s" : ""}{ex.grave ? ", bloquant" : ", à motiver par le responsable"}</small></h2>
                  <ul>
                    {fs.map((f) => (
                      <li key={f.id}>
                        <span className="ap-pile__qui"><b>{f.num}</b><small>{fournisseur(f.fournisseur).nom}, {montant(f.ht)} HT</small></span>
                        <Gestes a={a} f={{ ...f, cs: f.cs.filter((c) => c.code === code) }} compact />
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        )
      )}

      {(etape === "valider" || etape === "depot") && (
        <>
          <section className="ap-feuille ap-recap" aria-label="Récapitulatif">
            <table className="q-table">
              <thead><tr><th scope="col">Autorisation</th><th scope="col" className="is-n">Factures</th><th scope="col" className="is-n">HT</th><th scope="col" className="is-n">TVA suspendue</th></tr></thead>
              <tbody>
                {AUTORISATIONS.map((au) => { const fs = a.factures.filter((f) => bcDe(f.bc)?.autorisation === au.id); return <tr key={au.id}><th scope="row">{au.numero}</th><td className="is-n">{fs.length}</td><td className="is-n">{montant(r3(fs.reduce((s, f) => s + f.ht, 0)))}</td><td className="is-n">{montant(r3(fs.reduce((s, f) => s + tvaDe(f), 0)))}</td></tr>; })}
                {a.factures.some((f) => !f.bc) && <tr className="is-hors"><th scope="row">Sans BC, hors déclaration</th><td className="is-n">{a.factures.filter((f) => !f.bc).length}</td><td className="is-n">{montant(r3(a.factures.filter((f) => !f.bc).reduce((s, f) => s + f.ht, 0)))}</td><td className="is-n">–</td></tr>}
              </tbody>
              <tfoot><tr><th scope="row">{a.trimestre} {ANNEE}</th><td className="is-n">{a.factures.length}</td><td className="is-n">{montant(a.ht)}</td><td className="is-n">{montant(a.tva)}</td></tr></tfoot>
            </table>
          </section>
          <Declaration a={a} />
          <ol className="ap-histo" aria-label={`Déclarations ${ANNEE}`}>
            {Object.entries(HISTORIQUE).map(([t, h]) => (
              <li key={t}><b>{t}</b><span className={`q-ton ${h.v2 ? "is-bleu" : h.statut === "accepte" ? "is-vert" : "is-rouge"}`}>{h.v2 ? "Version 2 déposée" : h.statut === "accepte" ? "Acceptée" : "Rejetée"}</span><small>{h.ref}, {date(h.le)}</small></li>
            ))}
          </ol>
        </>
      )}
      <Cartes a={a} />{a.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 3. Le récapitulatif */
function Recapitulatif() {
  const a = useApurement();
  const [liste, setListe] = useState(false);
  const [version, setVersion] = useState(null);
  if (liste) return <Societes a={a} onOuvrir={() => setListe(false)} />;
  const d = a.decl;
  const tampon = d.depot?.statut === "accepte" ? { t: "Accepté", c: "is-vert" } : d.statut === "valide" ? { t: "Validé", c: "is-vert" } : d.statut === "pret_a_valider" ? { t: "À valider", c: "is-bleu" } : { t: "Brouillon", c: "is-gris" };
  const declarees = a.factures.filter((f) => f.bc);
  const lignes = [...a.visibles].sort((x, y) => (bcDe(x.bc)?.autorisation ?? "z").localeCompare(bcDe(y.bc)?.autorisation ?? "z") || fournisseur(x.fournisseur).nom.localeCompare(fournisseur(y.fournisseur).nom));
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Sociétés", onClick: () => setListe(true) }} />
      <EnteteApurement a={a} phrase="La déclaration telle qu'elle sera validée, ligne par ligne. Ce qui bloque est noté dans la marge ; une ligne se corrige dessous." />
      <section className="ap-releve" aria-label={`Récapitulatif ${a.trimestre} ${ANNEE}`}>
        <header className="ap-releve__tete">
          <div>
            <h2>Récapitulatif {a.trimestre} {ANNEE}</h2>
            <small>{SOCIETE}, matricule 1456789/N/A/M/000, achats en suspension du {MOIS_T[a.trimestre]}</small>
          </div>
          <div className="q-choix" role="group" aria-label="Version">
            <button type="button" aria-pressed={version === null} onClick={() => setVersion(null)}>Version {d.version}, en cours</button>
            {d.version > 1 && <button type="button" aria-pressed={version === 1} onClick={() => setVersion(1)}>Version 1, rejetée</button>}
          </div>
          <span className={`ap-tampon ${tampon.c}`} aria-label={`État : ${tampon.t}`}>{tampon.t}</span>
        </header>
        <div className="ap-releve__defile">
          <table className="q-table ap-table">
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">Marge</span></th>
                <th scope="col">Fournisseur</th><th scope="col">Facture</th><th scope="col">Date</th><th scope="col">BC, autorisation</th>
                <th scope="col" className="is-n">HT</th><th scope="col" className="is-n">Taux</th><th scope="col" className="is-n">TVA suspendue</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((f) => {
                const four = fournisseur(f.fournisseur);
                const bc = bcDe(f.bc);
                const ouvert = a.ouverte === f.id;
                const premier = f.cs.find((c) => c.grave) ?? f.cs.find((c) => !c.revu);
                return [
                  <tr key={f.id} className={`is-${f.etat} ${ouvert ? "is-ouvert" : ""}`} onClick={() => a.setOuverte(ouvert ? null : f.id)}>
                    <td className="ap-marge">{premier && <span className={premier.grave ? "is-grave" : "is-avert"} title={premier.action}>{premier.grave ? "!" : "?"}</span>}</td>
                    <td><b>{four.nom}</b><small className={four.verifie ? "" : "is-rouge"}>{four.mf}</small></td>
                    <td><button type="button" className="ap-num" aria-expanded={ouvert} onClick={(e) => (e.stopPropagation(), a.setOuverte(ouvert ? null : f.id))}>{f.num}</button>{premier && <small className={premier.grave ? "is-rouge" : "ap-avert"}>{premier.action}{f.cs.filter((c) => c.grave || !c.revu).length > 1 ? `, +${f.cs.filter((c) => c.grave || !c.revu).length - 1}` : ""}</small>}</td>
                    <td className={f.precision === "day" ? "" : "is-rouge"}>{f.precision === "day" ? date(f.date) : `../${f.date.slice(5)}/${f.date.slice(0, 4)}`}</td>
                    <td>{bc ? <>{bc.numero}<small>{autDe(bc.autorisation).numero}</small></> : <span className="is-rouge">à affecter</span>}</td>
                    <td className="is-n">{montant(f.ht)}</td>
                    <td className="is-n">{f.taux} %</td>
                    <td className="is-n">{montant(tvaDe(f))}{f.tvaManuelle && <small className="ap-avert">corrigée</small>}</td>
                  </tr>,
                  ouvert && <tr key={`${f.id}-o`} className="ap-dessous"><td /><td colSpan={7}><Fiche a={a} f={f} /></td></tr>,
                ];
              })}
            </tbody>
            <tfoot>
              <tr><td /><th scope="row" colSpan={4}>{declarees.length} factures déclarées{a.factures.length > declarees.length ? `, ${a.factures.length - declarees.length} sans BC restent hors déclaration` : ""}</th><td className="is-n">{montant(r3(declarees.reduce((t, f) => t + f.ht, 0)))}</td><td /><td className="is-n">{montant(r3(declarees.reduce((t, f) => t + tvaDe(f), 0)))}</td></tr>
            </tfoot>
          </table>
        </div>
        <Declaration a={a} compact />
      </section>
      <Cartes a={a} />{a.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.ap-periode { margin-left:10px; color:var(--kraft); }
.ap-societes { margin:24px 0 0; padding:0; list-style:none; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.ap-societes li { border-bottom:1px solid var(--filet); } .ap-societes li:last-child { border-bottom:0; }
.ap-societes button { display:grid; grid-template-columns:minmax(0, 1fr) 220px minmax(220px, auto); grid-template-rows:auto auto; align-items:center; gap:2px 18px; width:100%; padding:14px 20px; border:0; background:none; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.ap-societes button:hover { background:var(--pale); } .ap-societes button[aria-disabled="true"] { cursor:default; }
.ap-societes b { font:800 22px/1.1 var(--titre); } .ap-societes small { color:var(--gris); }
.ap-societes__tva { grid-column:2; grid-row:1 / 3; justify-self:end; font:800 20px var(--titre); font-variant-numeric:tabular-nums; } .ap-societes__tva small { font:600 12.5px var(--corps); }
.ap-societes__etat { grid-column:3; grid-row:1 / 3; display:flex; flex-wrap:wrap; justify-content:flex-end; gap:6px; }

/* 1. Les chemises */
.ap-chemise { margin-top:22px; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.ap-chemise__couv { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:10px 28px; padding:16px 20px 14px; border-bottom:2px solid var(--encre); background:linear-gradient(var(--kraft), var(--kraft)) top / 100% 8px no-repeat, var(--pale); }
.ap-chemise.is-affecter .ap-chemise__couv { background:linear-gradient(var(--ambre), var(--ambre)) top / 100% 8px no-repeat, var(--ambre-pale); }
.ap-chemise__couv h2 { margin:6px 0 2px; font:800 30px/1 var(--titre); } .ap-chemise__couv small { color:var(--gris); font-weight:600; }
.ap-plafond { display:grid; gap:6px; min-width:260px; color:var(--gris); font-size:13.5px; font-weight:600; } .ap-plafond b { color:var(--encre); font:800 22px var(--titre); }
.ap-plafond__barre { height:8px; border-radius:5px; background:var(--filet); overflow:hidden; } .ap-plafond__barre span { display:block; height:100%; background:var(--kraft-2); } .ap-plafond__barre span.is-haut { background:var(--rouge); }
.ap-bc + .ap-bc { border-top:1px solid var(--filet); }
.ap-bc__onglet { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px; margin:0; padding:14px 20px 4px; }
.ap-bc__onglet > span { display:inline-block; padding:2px 12px; border-radius:8px 8px 0 0; background:var(--encre); color:#fff; font:800 18px var(--titre); letter-spacing:.03em; }
.ap-bc__onglet small { color:var(--gris); font:600 13.5px var(--corps); } .ap-bc__onglet small .is-rouge { font-weight:700; }
.ap-bc__vide { margin:0; padding:6px 20px 14px; color:var(--gris); font-size:14px; }
.ap-lignes { margin:0; padding:0 0 6px; list-style:none; }
.ap-ligne { border-left:5px solid transparent; } .ap-ligne + .ap-ligne { border-top:1px solid var(--filet); }
.ap-ligne.is-corriger { border-left-color:var(--rouge); } .ap-ligne.is-revoir { border-left-color:var(--ambre); }
.ap-ligne.is-ouvert { background:linear-gradient(var(--pale), #fff 160px); }
.ap-ligne__tete { position:relative; display:grid; grid-template-columns:120px minmax(0, 1fr) 140px 130px minmax(150px, auto) 22px; align-items:center; gap:12px; padding:10px 15px; }
.ap-ligne__tete h4 { margin:0; } .ap-ligne__tete h4 button { padding:0; border:0; background:none; font:800 19px var(--titre); letter-spacing:.02em; cursor:pointer; text-align:left; }
.ap-ligne__tete h4 button::after { content:""; position:absolute; inset:0; } .ap-ligne__tete h4 button:hover { text-decoration:underline; text-underline-offset:3px; }
.ap-ligne__qui { min-width:0; font-weight:600; } .ap-ligne__qui small { display:block; color:var(--gris); font-weight:500; }
.ap-mt { justify-self:end; color:var(--gris); font:800 17px var(--titre); font-variant-numeric:tabular-nums; white-space:nowrap; } .ap-mt small { margin-left:5px; color:var(--gris); font:600 12px var(--corps); }
.ap-mt.is-tva { color:var(--encre); font-size:20px; }
.ap-ligne__etat { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:5px; }
.ap-fleche { color:var(--gris); transition:transform .18s var(--courbe); } .ap-ligne.is-ouvert .ap-fleche { transform:rotate(180deg); }

.ap-fiche { display:grid; gap:14px; padding:4px 20px 18px 140px; animation:ap-fondu .18s ease-out; }
.ap-fiche__dit { display:grid; grid-template-columns:repeat(5, minmax(0, 1fr)); gap:10px 18px; margin:0; }
.ap-fiche__dit dt { color:var(--gris); font-size:12.5px; font-weight:700; } .ap-fiche__dit dd { margin:0; font-weight:600; } .ap-fiche__dit dd small { display:block; color:var(--gris); font-weight:500; }
.ap-fiche__pieces { display:flex; flex-wrap:wrap; align-items:center; gap:8px; } .ap-fiche__pieces > span { display:inline-flex; align-items:center; gap:6px; margin-right:6px; color:var(--gris); font-weight:600; }
.q-racine .is-fantome-clair { border-color:transparent; background:none; }
.ap-gestes { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.ap-gestes > li { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px 16px; padding:10px 12px; border-radius:10px; background:var(--pale); }
.ap-gestes > li.is-grave { box-shadow:inset 3px 0 var(--rouge); } .ap-gestes > li.is-avert { box-shadow:inset 3px 0 var(--ambre); } .ap-gestes > li.is-revu { box-shadow:inset 3px 0 var(--vert); }
.ap-gestes__quoi { display:flex; align-items:flex-start; gap:8px; min-width:0; } .ap-gestes__quoi svg { flex:none; width:17px; height:17px; margin-top:2px; }
.is-grave .ap-gestes__quoi svg { color:var(--rouge); } .is-avert .ap-gestes__quoi svg { color:var(--ambre); } .is-revu .ap-gestes__quoi svg { color:var(--vert); }
.ap-gestes__quoi small { display:block; color:var(--gris); }
.ap-gestes__faire { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.ap-gestes.is-compact > li { padding:0; background:none; box-shadow:none; }
.ap-mini input { height:32px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; background:#fff; color:var(--encre); font:inherit; }
.ap-mini.is-large input { width:min(260px, 60vw); }
.ap-ok { display:flex; align-items:center; gap:8px; margin:0; color:var(--vert); font-weight:600; }

/* La déclaration */
.ap-decl { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px 24px; margin-top:22px; padding:16px 20px; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.ap-decl.is-compact { margin-top:0; border-top:2px solid var(--encre); border-radius:0; box-shadow:none; }
.ap-decl__etat { display:grid; gap:6px; flex:1 1 380px; min-width:0; } .ap-decl__etat h2 { margin:0; font:800 26px/1 var(--titre); } .ap-decl__etat .q-ton { justify-self:start; } .ap-decl__etat p { margin:0; color:var(--gris); }
.ap-decl__geste, .ap-decl__gestes { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }

/* 2. Le circuit */
.ap-circuit { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:10px; margin:24px 0 0; padding:0; list-style:none; counter-reset:e; }
.ap-circuit button { display:flex; align-items:center; gap:12px; width:100%; height:100%; padding:12px 14px; border:1px solid var(--trait); border-radius:14px; background:var(--tapis-2); color:var(--texte); font:inherit; text-align:left; cursor:pointer; }
.ap-circuit button:hover { border-color:var(--doux); }
.ap-circuit button[aria-current="step"] { border-color:var(--clair); background:var(--clair); color:var(--encre); }
.ap-circuit__n { display:grid; flex:none; width:36px; height:36px; place-items:center; border:2px solid currentColor; border-radius:50%; font:800 18px var(--titre); }
.ap-circuit button.is-fait .ap-circuit__n { border-color:var(--vif); background:var(--vif); color:var(--vif-texte); }
.ap-circuit b { display:block; font:800 20px/1.1 var(--titre); } .ap-circuit small { color:var(--doux); } .ap-circuit button[aria-current="step"] small { color:var(--gris); }
.ap-feuille { margin-top:22px; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.ap-ajout { display:flex; width:100%; align-items:center; gap:8px; padding:12px 20px; border:0; border-top:1px solid var(--filet); background:none; color:var(--gris); font:600 14px var(--corps); cursor:pointer; } .ap-ajout:hover { background:var(--pale); color:var(--encre); }
.ap-vide { display:flex; align-items:center; gap:10px; margin-top:22px; border-color:var(--trait); color:var(--texte); }
.ap-piles { display:grid; gap:18px; margin-top:22px; }
.ap-pile { border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.ap-pile > h2 { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 10px; margin:0; padding:14px 18px; border-bottom:1px solid var(--filet); font:800 24px/1.1 var(--titre); }
.ap-pile > h2 svg { align-self:center; width:20px; height:20px; color:var(--ambre); } .ap-pile.is-grave > h2 svg { color:var(--rouge); }
.ap-pile > h2 small { color:var(--gris); font:600 14px var(--corps); }
.ap-pile ul { margin:0; padding:0; list-style:none; }
.ap-pile > ul > li { display:grid; grid-template-columns:minmax(160px, 240px) minmax(0, 1fr); align-items:center; gap:10px 18px; padding:10px 18px; } .ap-pile > ul > li + li { border-top:1px solid var(--filet); }
.ap-pile__qui b { display:block; font:800 19px var(--titre); } .ap-pile__qui small { color:var(--gris); }
.ap-pile .ap-gestes__quoi { display:none; } .ap-pile .ap-gestes > li { justify-content:flex-start; }
.ap-recap { padding:6px 12px 8px; overflow-x:auto; } .ap-recap tr.is-hors td, .ap-recap tr.is-hors th { color:var(--gris); }
.ap-histo { display:flex; flex-wrap:wrap; gap:10px; margin:18px 0 0; padding:0; list-style:none; }
.ap-histo li { display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; padding:8px 14px; border:1px solid var(--trait); border-radius:12px; color:var(--texte); }
.ap-histo b { font:800 20px var(--titre); } .ap-histo small { color:var(--doux); }

/* 3. Le récapitulatif */
.ap-releve { margin-top:22px; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.ap-releve__tete { position:relative; display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:12px 24px; padding:18px 150px 16px 20px; border-bottom:2px solid var(--encre); background:linear-gradient(var(--kraft), var(--kraft)) top / 100% 8px no-repeat, var(--pale); }
.ap-releve__tete h2 { margin:6px 0 2px; font:800 30px/1 var(--titre); } .ap-releve__tete small { color:var(--gris); font-weight:600; }
.ap-tampon { position:absolute; right:22px; top:22px; padding:4px 12px; border:3px solid currentColor; border-radius:8px; font:800 22px var(--titre); letter-spacing:.06em; text-transform:none; transform:rotate(-6deg); opacity:.85; }
.ap-tampon.is-gris { color:var(--gris); } .ap-tampon.is-bleu { color:var(--bleu); } .ap-tampon.is-vert { color:var(--vert); }
.ap-releve__defile { overflow-x:auto; }
.ap-table { min-width:1040px; } .ap-table td, .ap-table th { vertical-align:top; } .ap-table td small { display:block; color:var(--gris); font-size:12.5px; }
.ap-table tbody tr { cursor:pointer; } .ap-table tbody tr:hover:not(.ap-dessous) { background:var(--pale); }
.ap-table tbody tr.is-ouvert { background:var(--pale); }
.ap-table td small.is-rouge, .ap-table td.is-rouge { color:var(--rouge); font-weight:600; }
.ap-table td small.ap-avert { color:var(--ambre); font-weight:600; }
.ap-marge { width:34px; padding-right:0 !important; }
.ap-marge span { display:grid; width:24px; height:24px; place-items:center; border-radius:50%; color:#fff; font:800 15px var(--titre); }
.ap-marge .is-grave { background:var(--rouge); } .ap-marge .is-avert { background:var(--ambre); }
.ap-table .ap-num { padding:0; border:0; background:none; font:800 18px var(--titre); letter-spacing:.02em; cursor:pointer; }
.ap-dessous > td { padding:0 !important; background:var(--pale); white-space:normal !important; cursor:default; }
.ap-dessous .ap-fiche { padding:4px 16px 16px 4px; }

@keyframes ap-fondu { from { opacity:0; transform:translateY(-4px); } to { opacity:1; transform:none; } }
@media (max-width: 1100px) {
  .ap-ligne__tete { grid-template-columns:96px minmax(0, 1fr) auto 22px; grid-template-rows:auto auto; }
  .ap-ligne__tete h4 { grid-row:1 / 3; } .ap-ligne__qui { grid-column:2; grid-row:1; } .ap-ligne__etat { grid-column:2; grid-row:2; justify-content:flex-start; }
  .ap-mt { grid-column:3; grid-row:1; } .ap-mt.is-tva { grid-row:2; } .ap-fleche { grid-column:4; grid-row:1 / 3; }
  .ap-fiche { padding-left:20px; } .ap-fiche__dit { grid-template-columns:repeat(3, minmax(0, 1fr)); }
  .ap-circuit { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .ap-societes button { grid-template-columns:minmax(0, 1fr) auto; } .ap-societes__tva { grid-column:2; grid-row:1; } .ap-societes__etat { grid-column:1 / -1; grid-row:3; justify-content:flex-start; }
}
@media (max-width: 767px) {
  .ap-ligne__tete { grid-template-columns:minmax(0, 1fr) auto; gap:4px 10px; padding:10px 12px; }
  .ap-ligne__tete h4 { grid-row:1; } .ap-ligne__qui { grid-column:1; grid-row:2; } .ap-ligne__etat { grid-column:1 / -1; grid-row:4; }
  .ap-mt { grid-column:2; grid-row:1; } .ap-mt.is-tva { grid-column:2; grid-row:2; } .ap-fleche { display:none; }
  .ap-fiche { padding:4px 12px 16px; } .ap-fiche__dit { grid-template-columns:1fr 1fr; }
  .ap-plafond { min-width:0; width:100%; }
  .ap-circuit { grid-template-columns:1fr 1fr; gap:8px; } .ap-circuit button { padding:10px; gap:8px; } .ap-circuit__n { width:30px; height:30px; } .ap-circuit small { display:none; }
  .ap-pile > ul > li { grid-template-columns:1fr; }
  .ap-releve__tete { padding-right:20px; } .ap-tampon { position:static; transform:rotate(-4deg); }
  .ap-chemise__couv h2, .ap-releve__tete h2 { font-size:26px; }
  .ap-periode { display:block; margin:4px 0 0; }
}
@media (prefers-reduced-motion: reduce) { .ap-fiche { animation:none; } .ap-fleche { transition:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [
  { id: "1", lib: "1 · Les autorisations" },
  { id: "2", lib: "2 · Le circuit" },
  { id: "3", lib: "3 · Le récapitulatif" },
];
const ECRANS = { 1: Autorisations, 2: Circuit, 3: Recapitulatif };
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => { const E = ECRANS[d] ?? Autorisations; return <E key={d} />; }} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
