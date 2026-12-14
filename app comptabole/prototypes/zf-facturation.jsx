// Maquette (non livrée) : la Facturation du cabinet (/facturation) refaite de zéro sur la table (tapis encre, feuilles blanches,
// Big Shoulders Display et Familjen Grotesk), avec l'en-tête « ligne de compte ». Rien de l'ancien écran : ni bandeau à métriques,
// ni cartes de chiffres, ni pastilles de filtre, ni registre à cases à cocher et menu déroulant, ni volet latéral, ni fenêtres grises.
// On garde seulement ce qui existe : une facture d'honoraires (société facturée, adresse, MF, RNE, n°, émission, échéance, taux de
// TVA, timbre, lignes désignation/quantité/montant HT, note, totaux HT/TVA/net calculés) ; ses statuts émise, payée (date),
// annulée, « en retard » quand l'échéance est passée ; la signature papier ; la facture électronique TEIF : préparée, signée avec le
// certificat du cabinet, déposée chez TTN, validée (référence, QR) ou rejetée (acquittements) ; la mise en route (identité du
// cabinet, certificat, accès TTN, essai) ; imprimer, PDF, XML, dupliquer, modifier tant qu'elle n'est pas signée, annuler.
//   1. Le carnet à souches : les factures dans l'ordre des n°, une souche par ligne ; ouverte, c'est la facture et sa chaîne TTN.
//   2. Le parapheur : les factures rangées par le geste qui les attend (signer, déposer, corriger, encaisser), traitées par lot.
//   3. Les clients : une ligne par client facturé (facturé, encaissé, en retard) ; ouvert, ses factures et « Facturer ce client ».
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertTriangle, Ban, Check, ChevronDown, Copy, Download, FileCode2, FileDown, FileKey2, Network, Pencil, PenLine, Plus, Printer,
  RotateCcw, Search, Send, Settings2, Wallet,
} from "lucide-react";
import { Carte, Champ, Coin, Confirmer, Demo, Entete, Menu, sansAccents, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const nf3 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const r3 = (n) => Math.round(n * 1000) / 1000;
const montant = (n) => (Math.abs(n) < 0.0005 ? "–" : `${n < 0 ? "−" : ""}${nf3.format(Math.abs(n))}`);
const date = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "–");
const AUJOURDHUI = "2026-12-14";
const jours = (d) => Math.round((new Date(AUJOURDHUI) - new Date(d)) / 86400000);
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const nomMois = (m) => `${MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

const CLIENTS = {
  s1: { nom: "Fruits du Sud SARL", adresse: "Route de Gabès km 4, Sfax", mf: "1234567/A/M/000", rne: "B0123452019" },
  s2: { nom: "Carthage Distribution", adresse: "12 rue d'Irak, Tunis", mf: "0987654/B/M/000", rne: "B0456782015" },
  s3: { nom: "Huilerie Ben Ammar", adresse: "Zone industrielle, Sousse", mf: "1478523/C/P/000", rne: "B0789632021" },
  s4: { nom: "Oliva Iberica Tunisie", adresse: "Les Berges du Lac, Tunis", mf: "1597534/D/M/000", rne: "B0147852022" },
};
const l = (description, quantite, montantHt) => ({ description, quantite, montantHt });
const fac = (id, cli, numero, emission, echeance, lignes, x = {}) => ({ id, cli, numero, emission, echeance, tvaTaux: 19, timbre: 1, statut: "emise", payeLe: null, signeeLe: null, note: "", ei: null, lignes, ...x });
const FACTURES = [
  fac("f1", "s1", "2026-041", "2026-09-30", "2026-10-30", [l("Tenue de la comptabilité, 3e trimestre 2026", 3, 2400), l("Déclarations fiscales mensuelles", 3, 450)], { statut: "payee", payeLe: "2026-10-21", signeeLe: "2026-09-30", ei: { statut: "validee", ref: "TTN-26-000418" } }),
  fac("f2", "s2", "2026-042", "2026-10-05", "2026-11-04", [l("Assistance à la clôture 2025", 1, 3800)], { ei: { statut: "validee", ref: "TTN-26-000431" } }),
  fac("f3", "s3", "2026-043", "2026-10-31", "2026-11-30", [l("Tenue de la comptabilité, octobre 2026", 1, 900), l("Paie, 14 salariés", 14, 22)], { ei: { statut: "rejetee", motif: "Matricule fiscal de l'acheteur absent du message." } }),
  fac("f4", "s4", "2026-044", "2026-11-10", "2026-12-10", [l("Dossier d'investissement APII", 1, 5200)], { ei: { statut: "deposee" } }),
  fac("f5", "s1", "2026-045", "2026-11-30", "2026-12-30", [l("Tenue de la comptabilité, novembre 2026", 1, 800), l("Déclaration de TVA", 1, 150)], { ei: { statut: "signee" } }),
  fac("f6", "s2", "2026-046", "2026-12-02", "2027-01-01", [l("Révision des comptes, 1er semestre", 1, 2600)], { ei: { statut: "prete" } }),
  fac("f7", "s3", "2026-047", "2026-12-08", "2027-01-07", [l("Tenue de la comptabilité, novembre 2026", 1, 900), l("Paie, 15 salariés", 15, 22)]),
  fac("f8", "s4", "2026-048", "2026-12-10", "2027-01-09", [l("Conseil fiscal, régime de l'exportation", 4, 350)], { statut: "annulee", note: "Remplacée par la 2026-049." }),
  fac("f9", "s4", "2026-049", "2026-12-11", "2027-01-10", [l("Conseil fiscal, régime de l'exportation", 3, 350)]),
];
const totaux = (f) => {
  const ht = r3(f.lignes.reduce((s, x) => s + x.montantHt, 0));
  const tva = r3((ht * f.tvaTaux) / 100);
  return { ht, tva, net: r3(ht + tva + f.timbre) };
};
const enRetard = (f) => f.statut === "emise" && f.echeance && f.echeance < AUJOURDHUI;
const ETAPES_EI = [["prete", "Préparée"], ["signee", "Signée"], ["deposee", "Déposée"], ["validee", "Validée"]];
const RANG_EI = { prete: 0, signee: 1, deposee: 2, validee: 3, rejetee: 2 };
/** Le prochain geste de la chaîne électronique. */
const gesteEi = (f) => {
  if (f.statut === "annulee") return null;
  const s = f.ei?.statut;
  return !s ? "Préparer" : s === "prete" ? "Signer" : s === "signee" ? "Déposer chez TTN" : s === "rejetee" ? "Corriger" : null;
};
const SUIVANT = { Préparer: "prete", Signer: "signee", "Déposer chez TTN": "deposee" };
/** Mise en route de la facture électronique (miseEnRoute.ts) : ici le certificat expire bientôt. */
const ETAPES_ROUTE = [
  { titre: "Identité du cabinet", detail: "Raison sociale, matricule fiscal et adresse renseignés.", etat: "ok" },
  { titre: "Certificat de signature", detail: "Valide jusqu'au 05/01/2027 (22 jours).", etat: "alerte", action: "Remplacer le certificat" },
  { titre: "Accès TTN", detail: "Enregistrés (environnement réel).", etat: "ok" },
  { titre: "Essai de connexion", detail: "Réussi le 02/12/2026.", etat: "ok" },
];

function useFacturation() {
  const [factures, setFactures] = useState(FACTURES);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState(null);
  const [carte, setCarte] = useState(null);
  const [dire, annonce] = useAnnonce();
  const maj = (id, patch) => setFactures((fs) => fs.map((f) => (f.id === id ? { ...f, ...(typeof patch === "function" ? patch(f) : patch) } : f)));
  const avancer = (f) => {
    const g = gesteEi(f);
    maj(f.id, { ei: { statut: SUIVANT[g] } });
    dire(g === "Préparer" ? `Facture ${f.numero} préparée (XML TEIF)` : g === "Signer" ? `Facture ${f.numero} signée avec le certificat du cabinet` : `Facture ${f.numero} déposée chez TTN`);
  };
  const payer = (f) => {
    const avant = { statut: f.statut, payeLe: f.payeLe };
    maj(f.id, f.statut === "payee" ? { statut: "emise", payeLe: null } : { statut: "payee", payeLe: AUJOURDHUI });
    dire(f.statut === "payee" ? `Paiement retiré de la ${f.numero}` : `Facture ${f.numero} payée le ${date(AUJOURDHUI)}`, () => maj(f.id, avant));
  };
  const signerPapier = (f) => (maj(f.id, { signeeLe: f.signeeLe ? null : AUJOURDHUI }), dire(f.signeeLe ? "Signature papier retirée" : `Facture ${f.numero} marquée signée (papier)`));
  const cherche = (f) => sansAccents(`${f.numero} ${CLIENTS[f.cli].nom} ${f.lignes.map((x) => x.description).join(" ")}`).includes(sansAccents(q));
  const valides = factures.filter((f) => f.statut !== "annulee");
  const compte = {
    signer: factures.filter((f) => ["Préparer", "Signer"].includes(gesteEi(f))).length,
    deposer: factures.filter((f) => gesteEi(f) === "Déposer chez TTN").length,
    rejetees: factures.filter((f) => f.ei?.statut === "rejetee" && f.statut !== "annulee").length,
    retard: factures.filter(enRetard).length,
    du: r3(valides.filter((f) => f.statut === "emise").reduce((s, f) => s + totaux(f).net, 0)),
    facture: r3(valides.reduce((s, f) => s + totaux(f).net, 0)),
  };
  const garde = (f) =>
    !filtre || (filtre === "signer" ? ["Préparer", "Signer"].includes(gesteEi(f)) : filtre === "deposer" ? gesteEi(f) === "Déposer chez TTN" : filtre === "rejetees" ? f.ei?.statut === "rejetee" && f.statut !== "annulee" : enRetard(f));
  return { factures, setFactures, q, setQ, filtre, setFiltre, carte, setCarte, dire, annonce, maj, avancer, payer, signerPapier, cherche, compte, garde };
}

/* ---------------------------------------------------------------- Pièces communes */
function EnteteFacturation({ s, phrase }) {
  const f = (k) => () => s.setFiltre(s.filtre === k ? null : k);
  return (
    <Entete
      surtitre="Cabinet, honoraires facturés"
      titre="Facturation"
      phrase={phrase}
      totaux={[
        { n: s.compte.signer, lib: "à préparer ou signer", actif: s.filtre === "signer", onClick: f("signer") },
        { n: s.compte.deposer, lib: "à déposer chez TTN", actif: s.filtre === "deposer", onClick: f("deposer") },
        { n: s.compte.rejetees, lib: "rejetée par TTN", alerte: s.compte.rejetees > 0, actif: s.filtre === "rejetees", onClick: f("rejetees") },
        { n: s.compte.retard, lib: "en retard de paiement", alerte: s.compte.retard > 0, actif: s.filtre === "retard", onClick: f("retard") },
        { n: montant(s.compte.du), lib: "TND à encaisser" },
      ]}
      outils={
        <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher une facture</span>
          <input type="search" value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder="N°, client, prestation" />
        </label>
      }
      actions={
        <>
          <Menu libelle="Réglages de la facturation" texte="Réglages" icone={Settings2} sombre items={[
            { lib: "Identité du cabinet", icone: Settings2, onClick: () => s.dire("Fiche du cabinet ouverte") },
            { lib: "Certificat de signature", icone: FileKey2, onClick: () => s.dire("Certificat ouvert") },
            { lib: "Accès TTN (El Fatoora)", icone: Network, onClick: () => s.dire("Accès TTN ouverts") },
          ]} />
          <button type="button" className="lc-b" onClick={() => s.dire("Registre exporté en Excel")}><Download aria-hidden="true" />Excel</button>
          <button type="button" className="lc-b is-plein" onClick={() => s.setCarte({ t: "nouvelle" })}><Plus aria-hidden="true" />Nouvelle facture</button>
        </>
      }
    />
  );
}

/** La mise en route : une ligne quand tout va, ses quatre étapes quand on l'ouvre ou qu'une étape attend. */
function MiseEnRoute() {
  const [ouvert, setOuvert] = useState(false);
  const alerte = ETAPES_ROUTE.find((e) => e.etat !== "ok");
  return (
    <section className={`fa-route ${alerte ? "is-alerte" : ""}`} aria-label="Mise en route de la facture électronique">
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        {alerte ? <AlertTriangle aria-hidden="true" /> : <Check aria-hidden="true" />}
        <span><b>Facture électronique {alerte ? `: ${alerte.titre.toLowerCase()} à surveiller` : "prête"}</b><small>{alerte ? alerte.detail : "Cabinet, certificat, accès TTN et essai sont en ordre."}</small></span>
        <ChevronDown className="fa-fleche" aria-hidden="true" />
      </button>
      {ouvert && (
        <ol>
          {ETAPES_ROUTE.map((e) => (
            <li key={e.titre} className={`is-${e.etat}`}>
              <span className="fa-route__marque">{e.etat === "ok" ? <Check aria-hidden="true" /> : <AlertTriangle aria-hidden="true" />}</span>
              <span><b>{e.titre}</b><small>{e.detail}</small></span>
              {e.action && <button type="button" className="q-b is-petit">{e.action}</button>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** La chaîne TTN en quatre cases ; la case rejetée prend la place de « Déposée ». */
function Chaine({ f, compacte }) {
  const s = f.ei?.statut;
  const rang = s ? RANG_EI[s] : -1;
  return (
    <span className={`fa-chaine ${compacte ? "is-compacte" : ""}`} role="img" aria-label={`Facture électronique : ${s ? (s === "rejetee" ? "rejetée par TTN" : ETAPES_EI[rang][1].toLowerCase()) : "pas préparée"}`}>
      {ETAPES_EI.map(([k, lib], i) => {
        const rejet = s === "rejetee" && i === 2;
        return <span key={k} className={rejet ? "is-rejet" : i <= rang ? "is-fait" : ""}>{compacte ? "" : rejet ? "Rejetée" : lib}</span>;
      })}
    </span>
  );
}

function Tampon({ f }) {
  if (f.statut === "annulee") return <span className="fa-tampon is-gris">Annulée</span>;
  if (f.statut === "payee") return <span className="fa-tampon is-vert">Payée {date(f.payeLe).slice(0, 5)}</span>;
  if (enRetard(f)) return <span className="fa-tampon is-rouge">{jours(f.echeance)} j de retard</span>;
  return <span className="fa-tampon is-bleu">Échéance {date(f.echeance).slice(0, 5)}</span>;
}

function menuFacture(s, f, extra = [], onModifier) {
  const ei = f.ei?.statut;
  const modifiable = f.statut !== "annulee" && (!ei || ei === "prete" || ei === "rejetee");
  return [
    ...extra,
    { lib: "Imprimer", icone: Printer, onClick: () => s.dire("Impression lancée") },
    { lib: "Télécharger le PDF", icone: FileDown, onClick: () => s.dire(`${f.numero}.pdf téléchargé`) },
    ...(ei && ei !== "rejetee" ? [{ lib: ei === "validee" ? "XML validé par TTN" : ei === "prete" ? "Télécharger le XML" : "XML signé", icone: FileCode2, onClick: () => s.dire("XML téléchargé") }] : []),
    ...(modifiable && onModifier ? [{ lib: "Modifier", icone: Pencil, onClick: onModifier }] : []),
    { lib: "Dupliquer", icone: Copy, onClick: () => s.setCarte({ t: "nouvelle", modele: f }) },
    ...(f.statut !== "annulee"
      ? [
          { lib: f.statut === "payee" ? "Retirer le paiement" : "Marquer payée", icone: f.statut === "payee" ? RotateCcw : Wallet, onClick: () => s.payer(f) },
          { lib: f.signeeLe ? "Retirer la signature papier" : "Marquer signée (papier)", icone: PenLine, onClick: () => s.signerPapier(f) },
          { lib: "Annuler la facture", icone: Ban, rouge: true, onClick: () => s.setCarte({ t: "annuler", f }) },
        ]
      : []),
  ];
}

/** La facture telle qu'elle sort : client, lignes, totaux, mentions ; la chaîne TTN et le geste suivant au pied. */
function Facture({ s, f, avecGestes = true, edition = false }) {
  const [edit, setEdit] = useState(edition);
  const t = totaux(f);
  const c = CLIENTS[f.cli];
  const g = gesteEi(f);
  if (edit) return <Saisie s={s} existante={f} surPlace onFermer={() => setEdit(false)} />;
  return (
    <article className="fa-papier" aria-label={`Facture ${f.numero}`}>
      <header>
        <div><small>Facture n°</small><b>{f.numero}</b></div>
        <dl>
          <div><dt>Émise le</dt><dd>{date(f.emission)}</dd></div>
          <div><dt>Échéance</dt><dd>{date(f.echeance)}</dd></div>
        </dl>
        <address><b>{c.nom}</b>{c.adresse}<small>MF {c.mf}, RNE {c.rne}</small></address>
      </header>
      <table className="q-table fa-lignes">
        <caption className="sr-only">Lignes de la facture {f.numero}</caption>
        <thead><tr><th scope="col">Désignation</th><th scope="col" className="is-n">Qté</th><th scope="col" className="is-n">Montant HT</th></tr></thead>
        <tbody>{f.lignes.map((x, i) => <tr key={i}><th scope="row">{x.description}</th><td className="is-n">{x.quantite}</td><td className="is-n">{montant(x.montantHt)}</td></tr>)}</tbody>
        <tfoot>
          <tr><th scope="row" colSpan={2}>Total HT</th><td className="is-n">{montant(t.ht)}</td></tr>
          <tr><th scope="row" colSpan={2}>TVA {f.tvaTaux} %</th><td className="is-n">{montant(t.tva)}</td></tr>
          <tr><th scope="row" colSpan={2}>Timbre fiscal</th><td className="is-n">{montant(f.timbre)}</td></tr>
          <tr className="is-net"><th scope="row" colSpan={2}>Net à payer</th><td className="is-n">{montant(t.net)} TND</td></tr>
        </tfoot>
      </table>
      {f.note && <p className="fa-note">{f.note}</p>}
      {f.ei?.statut === "rejetee" && <p className="fa-rejet"><AlertTriangle aria-hidden="true" /><span><b>TTN a rejeté le dépôt.</b> {f.ei.motif} Corrigez la facture, elle repart préparée.</span></p>}
      {f.ei?.statut === "validee" && <p className="fa-valide"><Check aria-hidden="true" />Validée par TTN, référence <b>{f.ei.ref}</b> ; le QR officiel est imprimé sur la facture.</p>}
      {avecGestes && (
        <footer>
          <Chaine f={f} />
          <span className="fa-papier__gestes">
            {f.signeeLe && <span className="q-ton is-gris"><PenLine aria-hidden="true" />Signée papier</span>}
            {f.statut === "emise" && <button type="button" className="q-b is-petit" onClick={() => s.payer(f)}><Wallet aria-hidden="true" />Marquer payée</button>}
            {g && <button type="button" className="q-b is-petit is-plein" onClick={() => (g === "Corriger" ? setEdit(true) : s.avancer(f))}>{g === "Corriger" ? <Pencil aria-hidden="true" /> : <Send aria-hidden="true" />}{g}</button>}
            <Menu libelle={`Autres gestes sur la facture ${f.numero}`} items={menuFacture(s, f, [], () => setEdit(true))} />
          </span>
        </footer>
      )}
    </article>
  );
}

/** La facture qu'on écrit : société, dates, lignes, TVA ; les totaux se calculent pendant la saisie. */
function Saisie({ s, modele, existante, onFermer, surPlace }) {
  const base = existante ?? modele;
  const [cli, setCli] = useState(base?.cli ?? "");
  const [emission, setEmission] = useState(existante?.emission ?? AUJOURDHUI);
  const [delai, setDelai] = useState(30);
  const [tva, setTva] = useState(base?.tvaTaux ?? 19);
  const [lignes, setLignes] = useState(base ? base.lignes.map((x) => ({ ...x, montantHt: nf3.format(x.montantHt) })) : [{ description: "", quantite: 1, montantHt: "" }]);
  const [note, setNote] = useState(existante?.note ?? "");
  const lu = (v) => Number(String(v).replace(/\s/g, "").replace(",", ".")) || 0;
  const ht = r3(lignes.reduce((t, x) => t + lu(x.montantHt), 0));
  const echeance = new Date(new Date(emission).getTime() + delai * 86400000).toISOString().slice(0, 10);
  const prochain = `2026-${String(50 + s.factures.length - 9).padStart(3, "0")}`;
  const enregistrer = () => {
    const data = { cli, emission, echeance, tvaTaux: tva, note, lignes: lignes.map((x) => ({ ...x, montantHt: lu(x.montantHt) })) };
    if (existante) s.maj(existante.id, { ...data, ...(existante.ei?.statut === "rejetee" ? { ei: { statut: "prete" } } : {}) });
    else s.setFactures((fs) => [...fs, fac(`n${fs.length}`, cli, prochain, emission, echeance, data.lignes, { tvaTaux: tva, note })]);
    s.dire(existante ? `Facture ${existante.numero} enregistrée` : `Facture ${prochain} émise`);
    onFermer();
  };
  return (
    <form className={`fa-saisie ${surPlace ? "is-sur-place" : ""}`} aria-label={existante ? `Modifier la facture ${existante.numero}` : "Nouvelle facture"} onSubmit={(e) => (e.preventDefault(), enregistrer())}>
      <header><h3>{existante ? `Facture ${existante.numero}` : modele ? `Nouvelle facture, d'après la ${modele.numero}` : "Nouvelle facture"}</h3>{!existante && <small>Elle prendra le n° {prochain}.</small>}</header>
      <div className="fa-saisie__champs">
        <div className="q-champ"><span>Société facturée</span>
          <Menu libelle="Société facturée" texte={cli ? CLIENTS[cli].nom : "Choisir la société"} icone={ChevronDown} gauche items={Object.entries(CLIENTS).map(([k, c]) => ({ lib: c.nom, icone: k === cli ? Check : Plus, onClick: () => setCli(k) }))} />
        </div>
        <Champ lib="Émise le"><input type="date" value={emission} onChange={(e) => setEmission(e.target.value)} /></Champ>
        <div className="q-champ"><span id="fa-delai">Échéance, le {date(echeance)}</span>
          <div className="q-choix" role="group" aria-labelledby="fa-delai">{[0, 15, 30, 60].map((d) => <button key={d} type="button" aria-pressed={delai === d} onClick={() => setDelai(d)}>{d ? `${d} j` : "À réception"}</button>)}</div>
        </div>
        <div className="q-champ"><span id="fa-tva">TVA</span>
          <div className="q-choix" role="group" aria-labelledby="fa-tva">{[19, 13, 7, 0].map((v) => <button key={v} type="button" aria-pressed={tva === v} onClick={() => setTva(v)}>{v} %</button>)}</div>
        </div>
      </div>
      {cli && <p className="fa-client"><b>{CLIENTS[cli].nom}</b> {CLIENTS[cli].adresse}, MF {CLIENTS[cli].mf}</p>}
      <fieldset className="fa-saisie__lignes">
        <legend>Prestations</legend>
        {lignes.map((x, i) => (
          <div key={i}>
            <input aria-label={`Désignation, ligne ${i + 1}`} value={x.description} placeholder="Désignation de la prestation" onChange={(e) => setLignes((ls) => ls.map((y, j) => (j === i ? { ...y, description: e.target.value } : y)))} />
            <input aria-label={`Quantité, ligne ${i + 1}`} className="is-n" inputMode="decimal" value={x.quantite} onChange={(e) => setLignes((ls) => ls.map((y, j) => (j === i ? { ...y, quantite: e.target.value } : y)))} />
            <input aria-label={`Montant HT, ligne ${i + 1}`} className="is-n" inputMode="decimal" value={x.montantHt} placeholder="0,000" onChange={(e) => setLignes((ls) => ls.map((y, j) => (j === i ? { ...y, montantHt: e.target.value } : y)))} />
            <button type="button" className="q-lien" disabled={lignes.length === 1} onClick={() => setLignes((ls) => ls.filter((_, j) => j !== i))}>Retirer</button>
          </div>
        ))}
        <button type="button" className="q-lien" onClick={() => setLignes((ls) => [...ls, { description: "", quantite: 1, montantHt: "" }])}><Plus aria-hidden="true" />Ajouter une ligne</button>
      </fieldset>
      <Champ lib="Mention en bas de la facture" large><input value={note} onChange={(e) => setNote(e.target.value)} /></Champ>
      <dl className="fa-saisie__totaux">
        <div><dt>Total HT</dt><dd>{montant(ht)}</dd></div>
        <div><dt>TVA {tva} %</dt><dd>{montant(r3((ht * tva) / 100))}</dd></div>
        <div><dt>Timbre</dt><dd>1,000</dd></div>
        <div className="is-fort"><dt>Net à payer</dt><dd>{montant(r3(ht + (ht * tva) / 100 + 1))} TND</dd></div>
      </dl>
      <div className="fa-saisie__pied">
        <button type="button" className="q-b" onClick={onFermer}>Annuler</button>
        <button type="submit" className="q-b is-plein" disabled={!cli || !ht}>{existante ? "Enregistrer" : "Émettre la facture"}</button>
      </div>
    </form>
  );
}

function Cartes({ s }) {
  const c = s.carte;
  if (!c) return null;
  const fermer = () => s.setCarte(null);
  if (c.t === "annuler")
    return <Confirmer titre={`Annuler la facture ${c.f.numero} ?`} texte={`Elle reste dans le carnet, barrée « Annulée », et sort des montants à encaisser (${montant(totaux(c.f).net)} TND). Le n° n'est pas réutilisé.`} action="Annuler la facture" onFermer={fermer} onOui={() => (s.maj(c.f.id, { statut: "annulee" }), s.dire(`Facture ${c.f.numero} annulée`))} />;
  return null;
}

/* ---------------------------------------------------------------- 1. Le carnet à souches */
function Carnet() {
  const s = useFacturation();
  const [ouvert, setOuvert] = useState("f3");
  const liste = [...s.factures].filter((f) => s.cherche(f) && s.garde(f)).sort((a, b) => b.numero.localeCompare(a.numero));
  const parMois = liste.reduce((acc, f) => ((acc[f.emission.slice(0, 7)] ??= []).push(f), acc), {});
  const nouvelle = s.carte?.t === "nouvelle";
  return (
    <main className="q-page">
      <Coin />
      <EnteteFacturation s={s} phrase="Le carnet du cabinet : une souche par facture, dans l'ordre des n°. Ouverte, c'est la facture et sa chaîne TTN." />
      <MiseEnRoute />
      <section className="fa-carnet" aria-label="Carnet des factures">
        {nouvelle && <Saisie s={s} modele={s.carte.modele} surPlace onFermer={() => s.setCarte(null)} />}
        {Object.entries(parMois).map(([mois, fs]) => (
          <div key={mois} className="fa-mois">
            <h2>{nomMois(mois)} <small>{fs.length} facture{fs.length > 1 ? "s" : ""}, {montant(fs.filter((f) => f.statut !== "annulee").reduce((t, f) => t + totaux(f).net, 0))} TND</small></h2>
            <ol>
              {fs.map((f) => {
                const o = ouvert === f.id;
                const c = CLIENTS[f.cli];
                return (
                  <li key={f.id} className={`fa-souche ${o ? "is-ouvert" : ""} ${f.statut === "annulee" ? "is-annulee" : ""}`}>
                    <div className="fa-souche__ligne">
                      <span className="fa-num">{f.numero.slice(5)}</span>
                      <h3><button type="button" aria-expanded={o} onClick={() => setOuvert(o ? null : f.id)}>{c.nom}</button></h3>
                      <small className="fa-souche__objet">{f.lignes[0].description}{f.lignes.length > 1 ? ` et ${f.lignes.length - 1} autre${f.lignes.length > 2 ? "s" : ""}` : ""}</small>
                      <b className="fa-souche__mt">{montant(totaux(f).net)}</b>
                      <Chaine f={f} compacte />
                      <Tampon f={f} />
                      <ChevronDown className="fa-fleche" aria-hidden="true" />
                    </div>
                    {o && (
                      <div className="fa-souche__corps">
                        <Facture s={s} f={f} />
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
        {!liste.length && <p className="q-vide">Aucune facture ne correspond.</p>}
      </section>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Le parapheur */
const CASES = [
  { id: "signer", titre: "À préparer et signer", phrase: "Le XML TEIF se prépare, puis se signe avec le certificat du cabinet.", garde: (f) => ["Préparer", "Signer"].includes(gesteEi(f)), lot: "Signer la sélection" },
  { id: "deposer", titre: "À déposer chez TTN", phrase: "Signées : elles partent chez TTN, qui les valide ou les rejette.", garde: (f) => gesteEi(f) === "Déposer chez TTN", lot: "Déposer la sélection" },
  { id: "corriger", titre: "Rejetées, à corriger", phrase: "TTN a dit pourquoi ; la facture corrigée repart préparée.", garde: (f) => f.ei?.statut === "rejetee" && f.statut !== "annulee" },
  { id: "encaisser", titre: "À encaisser", phrase: "Émises et pas encore payées, les plus en retard d'abord.", garde: (f) => f.statut === "emise" && !gesteEi(f), lot: "Marquer payées" },
  { id: "classees", titre: "Classées", phrase: "Payées ou annulées.", garde: (f) => f.statut !== "emise" },
];
function Parapheur() {
  const s = useFacturation();
  const [sel, setSel] = useState({});
  const [ouverte, setOuverte] = useState(null); // { id, edit }
  const [replie, setReplie] = useState({ classees: true });
  const lot = (k, fs) => {
    const choisies = fs.filter((f) => sel[f.id]);
    choisies.forEach((f) => (k === "encaisser" ? s.maj(f.id, { statut: "payee", payeLe: AUJOURDHUI }) : s.maj(f.id, { ei: { statut: k === "signer" ? "signee" : "deposee" } })));
    setSel({});
    s.dire(`${choisies.length} facture${choisies.length > 1 ? "s" : ""} ${k === "encaisser" ? "payée" : k === "signer" ? "signée" : "déposée"}${choisies.length > 1 ? "s" : ""}`);
  };
  return (
    <main className="q-page">
      <Coin />
      <EnteteFacturation s={s} phrase="Chaque facture est rangée dans la case du geste qui l'attend. Cochez-en plusieurs pour les traiter d'un coup." />
      <MiseEnRoute />
      {s.carte?.t === "nouvelle" && <div className="fa-seule"><Saisie s={s} modele={s.carte.modele} surPlace onFermer={() => s.setCarte(null)} /></div>}
      <div className="fa-parapheur">
        {CASES.map((c) => {
          const fs = s.factures.filter((f) => c.garde(f) && s.cherche(f) && s.garde(f)).sort((a, b) => (c.id === "encaisser" ? a.echeance.localeCompare(b.echeance) : b.numero.localeCompare(a.numero)));
          const nbSel = fs.filter((f) => sel[f.id]).length;
          const r = replie[c.id];
          return (
            <section key={c.id} className={`fa-case is-${c.id}`} aria-labelledby={`fa-c-${c.id}`}>
              <header>
                <h2 id={`fa-c-${c.id}`}><button type="button" aria-expanded={!r} onClick={() => setReplie((x) => ({ ...x, [c.id]: !r }))}>{c.titre} <b>{fs.length}</b></button></h2>
                <p>{c.phrase}</p>
                {c.lot && nbSel > 0 && <button type="button" className="q-b is-petit is-plein" onClick={() => lot(c.id, fs)}>{c.lot} ({nbSel})</button>}
              </header>
              {!r && (
                <ul>
                  {fs.map((f) => {
                    const o = ouverte?.id === f.id;
                    return (
                      <li key={f.id} className={o ? "is-ouvert" : ""}>
                        <div className="fa-dossier">
                          {c.lot ? <input type="checkbox" aria-label={`Choisir la facture ${f.numero}`} checked={!!sel[f.id]} onChange={() => setSel((x) => ({ ...x, [f.id]: !x[f.id] }))} /> : <span />}
                          <button type="button" className="fa-dossier__titre" aria-expanded={o} onClick={() => setOuverte(o ? null : { id: f.id })}>
                            <b>{f.numero}</b><span>{CLIENTS[f.cli].nom}</span>
                          </button>
                          <b className="fa-souche__mt">{montant(totaux(f).net)}</b>
                          <Tampon f={f} />
                          {c.id === "corriger" ? (
                            <button type="button" className="q-b is-petit" onClick={() => setOuverte({ id: f.id, edit: true })}>Corriger</button>
                          ) : gesteEi(f) ? (
                            <button type="button" className="q-b is-petit" onClick={() => s.avancer(f)}>{gesteEi(f)}</button>
                          ) : f.statut === "emise" ? (
                            <button type="button" className="q-b is-petit" onClick={() => s.payer(f)}>Payée</button>
                          ) : <span />}
                          <Menu libelle={`Autres gestes sur la facture ${f.numero}`} items={menuFacture(s, f, [], () => setOuverte({ id: f.id, edit: true }))} />
                        </div>
                        {o && <div className="fa-dossier__corps"><Facture key={String(ouverte.edit)} s={s} f={f} edition={ouverte.edit} /></div>}
                      </li>
                    );
                  })}
                  {!fs.length && <li className="q-doux fa-case__vide">Rien ici.</li>}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 3. Les clients */
function Clients() {
  const s = useFacturation();
  const [ouvert, setOuvert] = useState("s3");
  const [facturer, setFacturer] = useState(null);
  const [vue, setVue] = useState(null);
  const clients = Object.entries(CLIENTS).map(([k, c]) => {
    const fs = s.factures.filter((f) => f.cli === k);
    const v = fs.filter((f) => f.statut !== "annulee");
    return {
      k, ...c, fs,
      facture: r3(v.reduce((t, f) => t + totaux(f).net, 0)),
      encaisse: r3(v.filter((f) => f.statut === "payee").reduce((t, f) => t + totaux(f).net, 0)),
      retard: v.filter(enRetard),
      derniere: [...fs].sort((a, b) => b.emission.localeCompare(a.emission))[0],
    };
  }).filter((c) => c.fs.some((f) => s.cherche(f) && s.garde(f)));
  return (
    <main className="q-page">
      <Coin />
      <EnteteFacturation s={s} phrase="Une ligne par client facturé : ce qui a été facturé, encaissé, ce qui est en retard. Ouvert, ses factures, et de quoi le refacturer." />
      <MiseEnRoute />
      {s.carte?.t === "nouvelle" && <div className="fa-seule"><Saisie s={s} modele={s.carte.modele} surPlace onFermer={() => s.setCarte(null)} /></div>}
      <ol className="fa-clients">
        {clients.map((c) => {
          const o = ouvert === c.k;
          const du = r3(c.facture - c.encaisse);
          return (
            <li key={c.k} className={o ? "is-ouvert" : ""}>
              <div className="fa-client__ligne">
                <h2><button type="button" aria-expanded={o} onClick={() => (setOuvert(o ? null : c.k), setFacturer(null), setVue(null))}>{c.nom}</button></h2>
                <small>{c.fs.length} facture{c.fs.length > 1 ? "s" : ""}, la dernière le {date(c.derniere.emission)}</small>
                <dl>
                  <div><dt>Facturé</dt><dd>{montant(c.facture)}</dd></div>
                  <div><dt>Encaissé</dt><dd>{montant(c.encaisse)}</dd></div>
                  <div className={du ? "is-fort" : ""}><dt>Reste dû</dt><dd>{montant(du)}</dd></div>
                </dl>
                <span className="fa-client__marques">
                  {c.retard.length > 0 && <span className="q-ton is-rouge"><AlertTriangle aria-hidden="true" />{c.retard.length} en retard</span>}
                  {c.fs.some((f) => f.ei?.statut === "rejetee") && <span className="q-ton is-ambre">Rejet TTN</span>}
                  {!du && <span className="q-ton is-vert"><Check aria-hidden="true" />À jour</span>}
                </span>
                <ChevronDown className="fa-fleche" aria-hidden="true" />
              </div>
              {o && (
                <div className="fa-client__corps">
                  <table className="q-table fa-releve">
                    <caption className="sr-only">Factures de {c.nom}</caption>
                    <thead><tr><th scope="col">N°</th><th scope="col">Prestation</th><th scope="col">Émise</th><th scope="col" className="is-n">Net à payer</th><th scope="col">Paiement</th><th scope="col">TTN</th><th scope="col"><span className="sr-only">Gestes</span></th></tr></thead>
                    <tbody>
                      {[...c.fs].sort((a, b) => b.numero.localeCompare(a.numero)).map((f) => (
                        <tr key={f.id} className={f.statut === "annulee" ? "is-annulee" : ""}>
                          <td><button type="button" className="q-lien" aria-expanded={vue?.id === f.id} onClick={() => setVue(vue?.id === f.id ? null : { id: f.id })}>{f.numero}</button></td>
                          <th scope="row">{f.lignes[0].description}</th>
                          <td>{date(f.emission)}</td>
                          <td className="is-n">{montant(totaux(f).net)}</td>
                          <td><Tampon f={f} /></td>
                          <td><Chaine f={f} compacte /></td>
                          <td><Menu libelle={`Gestes sur la facture ${f.numero}`} items={menuFacture({ ...s, setCarte: (x) => (x?.t === "nouvelle" ? setFacturer(x.modele) : s.setCarte(x)) }, f, gesteEi(f) && gesteEi(f) !== "Corriger" ? [{ lib: gesteEi(f), icone: Send, onClick: () => s.avancer(f) }] : [], () => setVue({ id: f.id, edit: true }))} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {vue && <Facture key={`${vue.id}-${!!vue.edit}`} s={s} f={s.factures.find((x) => x.id === vue.id)} edition={vue.edit} />}
                  {facturer ? (
                    <Saisie s={s} modele={facturer} surPlace onFermer={() => setFacturer(null)} />
                  ) : (
                    <p className="fa-client__pied">
                      <button type="button" className="q-b is-petit is-plein" onClick={() => setFacturer(c.derniere)}><Plus aria-hidden="true" />Facturer {c.nom}</button>
                      <small>Reprend les prestations de la {c.derniere.numero} ; vous changez ce qui a bougé.</small>
                    </p>
                  )}
                </div>
              )}
            </li>
          );
        })}
        {!clients.length && <li className="q-vide">Aucun client ne correspond.</li>}
      </ol>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.fa-fleche { color:var(--gris); transition:transform .2s var(--courbe); }
[aria-expanded="true"] > .fa-fleche, .is-ouvert > div > .fa-fleche { transform:rotate(180deg); }
.fa-route { margin-top:18px; border-radius:14px; background:var(--carte); color:var(--encre); box-shadow:inset 5px 0 0 var(--vert), var(--ombre); }
.fa-route.is-alerte { box-shadow:inset 5px 0 0 var(--ambre), var(--ombre); }
.fa-route > button { display:flex; align-items:center; gap:10px; width:100%; padding:11px 16px 11px 20px; border:0; background:none; text-align:left; }
.fa-route > button > svg:first-child { color:var(--vert); } .fa-route.is-alerte > button > svg:first-child { color:var(--ambre); }
.fa-route > button > span { display:grid; flex:1; } .fa-route small { color:var(--gris); }
.fa-route > button[aria-expanded="true"] .fa-fleche { transform:rotate(180deg); }
.fa-route ol { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:10px; margin:0; padding:0 16px 14px 20px; list-style:none; counter-reset:e; }
.fa-route li { display:grid; grid-template-columns:auto minmax(0, 1fr); align-content:start; gap:4px 8px; padding:10px; border-radius:10px; background:var(--pale); }
.fa-route li > span:nth-child(2) { display:grid; } .fa-route li .q-b { grid-column:1 / -1; justify-self:start; }
.fa-route__marque { display:grid; width:24px; height:24px; place-items:center; border-radius:50%; background:var(--vert-pale); color:var(--vert); }
.fa-route li.is-alerte .fa-route__marque { background:var(--ambre-pale); color:var(--ambre); }
.fa-route__marque svg { width:14px; height:14px; }

.fa-chaine { display:inline-grid; grid-template-columns:repeat(4, auto); gap:3px; }
.fa-chaine > span { padding:2px 7px; border-radius:4px; background:var(--pale); color:var(--gris); font-size:12px; font-weight:600; }
.fa-chaine > span.is-fait { background:var(--bleu-pale); color:var(--bleu); }
.fa-chaine > span.is-rejet { background:var(--rouge); color:#fff; }
.fa-chaine.is-compacte > span { width:14px; height:14px; padding:0; border-radius:3px; background:var(--filet); }
.fa-chaine.is-compacte > span.is-fait { background:var(--bleu); } .fa-chaine.is-compacte > span.is-rejet { background:var(--rouge); }
.fa-tampon { display:inline-flex; padding:2px 9px; border:2px solid currentColor; border-radius:6px; font:800 15px/1.1 var(--titre); white-space:nowrap; transform:rotate(-2deg); justify-self:start; }
.fa-tampon.is-vert { color:var(--vert); } .fa-tampon.is-rouge { color:var(--rouge); } .fa-tampon.is-bleu { color:var(--bleu); } .fa-tampon.is-gris { color:var(--gris); }

/* La facture « papier ». */
.fa-papier { display:grid; gap:12px; max-width:820px; padding:20px 22px; border:1px solid var(--filet); border-radius:4px 14px 14px 14px; background:#fff; color:var(--encre); box-shadow:0 1px 0 var(--filet), 0 12px 24px -18px rgb(0 0 0 / .5); }
.fa-papier > header { display:grid; grid-template-columns:auto auto minmax(0, 1fr); align-items:start; gap:10px 28px; padding-bottom:12px; border-bottom:2px solid var(--encre); }
.fa-papier > header > div { display:grid; } .fa-papier > header small { color:var(--gris); }
.fa-papier > header > div b { font:800 34px/1 var(--titre); }
.fa-papier dl { display:grid; gap:2px; margin:0; } .fa-papier dl div { display:flex; gap:8px; } .fa-papier dt { color:var(--gris); } .fa-papier dd { margin:0; font-weight:600; }
.fa-papier address { display:grid; justify-self:end; text-align:right; font-style:normal; }
.fa-papier .fa-lignes tbody th { white-space:normal; }
.fa-papier .fa-lignes th, .fa-papier .fa-lignes td { padding-left:6px; padding-right:6px; }
.fa-papier .fa-lignes tfoot th, .fa-papier .fa-lignes tfoot td { padding-top:3px; padding-bottom:3px; border-top:0; border-bottom:0; }
.fa-papier .fa-lignes tfoot th { text-align:right; font-weight:500; color:var(--gris); }
.fa-papier .fa-lignes tfoot tr:first-child > * { padding-top:10px; border-top:2px solid var(--encre); }
.fa-papier .fa-lignes tfoot .is-net th, .fa-papier .fa-lignes tfoot .is-net td { padding-top:8px; color:var(--encre); font:800 22px var(--titre); border-top:1px solid var(--ligne); }
.fa-note { margin:0; color:var(--gris); font-style:italic; }
.fa-rejet, .fa-valide { display:flex; align-items:flex-start; gap:8px; margin:0; padding:9px 12px; border-radius:10px; font-size:14px; }
.fa-rejet { background:var(--rouge-pale); color:var(--rouge); } .fa-valide { background:var(--vert-pale); color:var(--vert); }
.fa-rejet svg, .fa-valide svg { margin-top:2px; }
.fa-papier > footer { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding-top:10px; border-top:1px solid var(--filet); }
.fa-papier__gestes { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }

/* La saisie. */
.fa-saisie { display:grid; gap:12px; max-width:880px; padding:16px 18px; border:2px dashed var(--ligne); border-radius:14px; background:#fff; color:var(--encre); }
.fa-saisie.is-sur-place { animation:q-pose .22s var(--courbe); }
.fa-saisie > header { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px; } .fa-saisie h3 { margin:0; font:800 24px var(--titre); } .fa-saisie header small { color:var(--gris); }
.fa-saisie__champs { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:10px 12px; }
.fa-saisie .q-champ .q-menu .q-b { justify-content:space-between; width:100%; height:40px; }
.fa-client { margin:0; color:var(--gris); font-size:14px; } .fa-client b { color:var(--encre); }
.fa-saisie__lignes { display:grid; gap:6px; margin:0; padding:0; border:0; }
.fa-saisie__lignes legend { margin-bottom:6px; font-size:13.5px; font-weight:700; }
.fa-saisie__lignes > div { display:grid; grid-template-columns:minmax(0, 1fr) 70px 150px auto; gap:6px; align-items:center; }
.fa-saisie__lignes input { height:38px; min-width:0; padding:0 10px; border:1px solid var(--ligne); border-radius:9px; }
.fa-saisie__lignes input.is-n { text-align:right; font-variant-numeric:tabular-nums; }
.fa-saisie__lignes > .q-lien { justify-self:start; }
.fa-saisie__totaux { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:6px 26px; margin:0; padding-top:10px; border-top:1px solid var(--filet); }
.fa-saisie__totaux > div { display:grid; justify-items:end; } .fa-saisie__totaux dt { color:var(--gris); font-size:12.5px; } .fa-saisie__totaux dd { margin:0; font-weight:700; font-variant-numeric:tabular-nums; }
.fa-saisie__totaux .is-fort dd { font:800 24px var(--titre); }
.fa-saisie__pied { display:flex; justify-content:flex-end; gap:8px; }
.fa-seule { margin-top:18px; }

/* 1. Le carnet. */
.fa-carnet { display:grid; grid-template-columns:minmax(0, 1fr); gap:18px; margin-top:18px; }
.fa-mois h2 { margin:0 0 8px 6px; color:var(--clair); font:800 26px var(--titre); }
.fa-mois h2::first-letter { text-transform:uppercase; } .fa-mois h2 small { color:var(--doux); font:500 14px var(--corps); }
.fa-mois ol { margin:0; padding:0; list-style:none; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.fa-souche { border-bottom:1px dashed var(--ligne); }
.fa-souche:last-child { border-bottom:0; }
.fa-souche.is-ouvert { background:linear-gradient(var(--pale), #fff 160px); }
.fa-souche__ligne { position:relative; display:grid; grid-template-columns:64px minmax(160px, 1fr) minmax(0, 1.4fr) 130px auto 150px 22px; align-items:center; gap:14px; padding:12px 16px 12px 0; }
.fa-num { align-self:stretch; display:grid; place-items:center; border-right:2px dotted var(--ligne); color:var(--kraft-2); font:800 26px var(--titre); }
.fa-souche h3 { margin:0; font:inherit; min-width:0; }
.fa-souche h3 button { padding:0; border:0; background:none; font:800 20px/1.1 var(--titre); text-align:left; }
.fa-souche h3 button::after { content:""; position:absolute; inset:0; }
.fa-souche__ligne:hover h3 button { text-decoration:underline; text-underline-offset:3px; }
.fa-souche__objet { overflow:hidden; color:var(--gris); text-overflow:ellipsis; white-space:nowrap; }
.fa-souche__mt { font-variant-numeric:tabular-nums; text-align:right; font-weight:700; }
.fa-souche.is-annulee .fa-souche__ligne > :not(.fa-tampon):not(.fa-fleche) { text-decoration:line-through; color:var(--gris); }
.fa-souche.is-ouvert .fa-fleche { transform:rotate(180deg); }
.fa-souche__corps { padding:4px 16px 18px 80px; animation:q-fondu .18s ease-out; }

/* 2. Le parapheur. */
.fa-parapheur { display:grid; grid-template-columns:minmax(0, 1fr); gap:14px; margin-top:18px; }
.fa-case { border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.fa-case > header { display:flex; flex-wrap:wrap; align-items:center; gap:4px 14px; padding:12px 16px; border-bottom:1px solid var(--filet); }
.fa-case > header:last-child { border-bottom:0; }
.fa-case h2 { margin:0; } .fa-case h2 button { padding:0; border:0; background:none; font:800 24px var(--titre); }
.fa-case h2 b { display:inline-grid; min-width:28px; height:26px; margin-left:6px; place-items:center; border-radius:99px; background:var(--encre); color:#fff; font:700 14px var(--corps); vertical-align:3px; }
.fa-case.is-corriger h2 b { background:var(--rouge); }
.fa-case > header p { flex:1 1 260px; margin:0; color:var(--gris); font-size:14px; }
.fa-case ul { margin:0; padding:0; list-style:none; }
.fa-case li { border-bottom:1px solid var(--filet); } .fa-case li:last-child { border-bottom:0; }
.fa-case li.is-ouvert { background:var(--pale); }
.fa-dossier { display:grid; grid-template-columns:22px minmax(0, 1fr) 130px 150px 150px 40px; align-items:center; gap:12px; padding:9px 16px; }
.fa-dossier input { width:18px; height:18px; accent-color:var(--encre); }
.fa-dossier__titre { display:flex; flex-wrap:wrap; align-items:baseline; gap:2px 12px; padding:0; border:0; background:none; text-align:left; }
.fa-dossier__titre b { font:800 19px var(--titre); } .fa-dossier__titre span { color:var(--gris); }
.fa-dossier__titre:hover b { text-decoration:underline; }
.fa-dossier > .q-b { justify-self:start; }
.fa-dossier__corps { padding:0 16px 16px 50px; }
.fa-case__vide { padding:12px 16px; }

/* 3. Les clients. */
.fa-clients { display:grid; gap:0; margin:18px 0 0; padding:0; list-style:none; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.fa-clients > li { border-bottom:1px solid var(--filet); border-left:5px solid transparent; } .fa-clients > li:last-child { border-bottom:0; }
.fa-clients > li.is-ouvert { border-left-color:var(--encre); background:linear-gradient(var(--pale), #fff 160px); }
.fa-client__ligne { position:relative; display:grid; grid-template-columns:minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 2fr) 170px 22px; align-items:center; gap:16px; padding:14px 18px; }
.fa-client__ligne h2 { margin:0; } .fa-client__ligne h2 button { padding:0; border:0; background:none; font:800 23px/1.05 var(--titre); text-align:left; }
.fa-client__ligne h2 button::after { content:""; position:absolute; inset:0; }
.fa-client__ligne:hover h2 button { text-decoration:underline; text-underline-offset:4px; }
.fa-client__ligne > small { color:var(--gris); }
.fa-client__ligne dl { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px; margin:0; }
.fa-client__ligne dl > div { display:grid; justify-items:end; } .fa-client__ligne dt { color:var(--gris); font-size:11.5px; font-weight:600; }
.fa-client__ligne dd { margin:0; font-weight:600; font-variant-numeric:tabular-nums; } .fa-client__ligne .is-fort dd { font:800 19px var(--titre); color:var(--rouge); }
.fa-client__marques { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:4px; }
.fa-clients > li.is-ouvert .fa-fleche { transform:rotate(180deg); }
.fa-client__corps { display:grid; gap:12px; padding:0 18px 18px; animation:q-fondu .18s ease-out; }
.fa-releve tr.is-annulee > * { color:var(--gris); text-decoration:line-through; }
.fa-client__pied { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; margin:0; } .fa-client__pied small { color:var(--gris); }

@media (max-width: 1100px) {
  .fa-route ol { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .fa-souche__ligne { grid-template-columns:56px minmax(0, 1fr) auto 22px; gap:4px 12px; }
  .fa-souche__objet { grid-column:2 / 4; grid-row:2; white-space:normal; }
  .fa-souche__ligne .fa-chaine { grid-column:2; grid-row:3; justify-self:start; } .fa-souche__ligne .fa-tampon { grid-column:3; grid-row:3; justify-self:end; }
  .fa-num { grid-row:1 / 4; } .fa-fleche { grid-column:4; grid-row:1; }
  .fa-souche__corps { padding-left:16px; }
  .fa-saisie__champs { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .fa-dossier { grid-template-columns:22px minmax(0, 1fr) auto 40px; } .fa-dossier > .fa-souche__mt { grid-column:3; } .fa-dossier > .fa-tampon { grid-column:2; grid-row:2; } .fa-dossier > .q-b { grid-column:3; grid-row:2; }
  .fa-client__ligne { grid-template-columns:minmax(0, 1fr) auto 22px; gap:6px 14px; }
  .fa-client__ligne > small { grid-column:1; grid-row:2; } .fa-client__ligne dl { grid-column:1 / -1; grid-row:3; } .fa-client__marques { grid-column:2; grid-row:1 / 3; } .fa-client__ligne .fa-fleche { grid-column:3; grid-row:1; }
}
@media (max-width: 767px) {
  .fa-route ol, .fa-saisie__champs { grid-template-columns:minmax(0, 1fr); }
  .fa-papier { padding:14px; } .fa-papier > header { grid-template-columns:minmax(0, 1fr); } .fa-papier address { justify-self:start; text-align:left; }
  .fa-saisie__lignes > div { grid-template-columns:minmax(0, 1fr) 70px; } .fa-saisie__lignes > div > input:first-child { grid-column:1 / -1; }
  .fa-dossier__corps, .fa-souche__corps { padding:0 8px 12px; }
  .fa-releve thead { display:none; } .fa-releve, .fa-releve tbody { display:block; }
  .fa-releve tr { display:grid; grid-template-columns:minmax(0, 1fr) auto 40px; gap:2px 8px; padding:8px 0; border-bottom:1px solid var(--filet); }
  .fa-releve tr > * { padding:0 !important; border:0 !important; } .fa-releve tbody th { grid-column:1 / 3; grid-row:2; }
  .fa-releve td:nth-child(3), .fa-releve td:nth-child(6) { display:none; } .fa-releve td:nth-child(7) { grid-column:3; grid-row:1 / 3; }
  .fa-client__corps .q-defile { overflow:visible; }
}
@media (prefers-reduced-motion: reduce) { .fa-fleche { transition:none; } .fa-saisie, .fa-souche__corps, .fa-client__corps { animation:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [{ id: "1", lib: "1 · Le carnet à souches" }, { id: "2", lib: "2 · Le parapheur" }, { id: "3", lib: "3 · Les clients" }];
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => (d === "1" ? <Carnet key="1" /> : d === "2" ? <Parapheur key="2" /> : <Clients key="3" />)} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
