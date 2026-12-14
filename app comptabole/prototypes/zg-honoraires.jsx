// Maquette (non livrée) : les Honoraires (/honoraires et /honoraires/:societeId) refaits de zéro sur la table (tapis encre, feuilles
// blanches, Big Shoulders Display et Familjen Grotesk), avec l'en-tête « ligne de compte ». Rien de l'ancien écran : ni bandeau à
// métriques, ni carte récapitulative, ni case « avec solde dû seulement », ni menu « Outils », ni volet latéral, ni fenêtres grises.
// On garde seulement ce qui existe : par société, les lignes de l'état client (type mensuelle, trimestrielle, annuelle, acompte 1 à
// 3, autre ; nature TVA, IS, CNSS, RS, TCL… ; période ; libellé proposé d'après les trois ; n° CNSS ; n° de quittance ; montant
// déclaré à reverser ; honoraire ; règlement reçu et sa date ; note ; pièce jointe) ; total = déclaré + honoraire ; solde cumulé
// depuis la première ligne ; le récapitulatif de tous les clients (déclaré, honoraires, total, règlements, solde, dernier règlement) ;
// l'état client en PDF, envoyé par la messagerie au responsable de la société seulement ; l'import de lignes d'un fichier. Le
// responsable de société ne voit que sa société, en lecture.
//   1. Le compte courant : une ligne par client ; ouverte, son compte (lignes, solde qui court) avec la ligne et le règlement saisis sur place.
//   2. L'année des déclarations : pour un client, l'année en cases par nature et période ; la case ouvre sa ligne.
//   3. Les relances : les clients rangés par l'ancienneté de ce qu'ils doivent ; l'état part au responsable depuis la ligne.
//   Côté client : ce que voit le responsable de la société, en lecture.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  AlertTriangle, Check, ChevronDown, Download, FileText, Paperclip, Pencil, Plus, Search, Send, Trash2, Upload, Wallet,
} from "lucide-react";
import { Carte, Champ, Coin, Confirmer, Demo, Entete, Menu, sansAccents, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const nf3 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const r3 = (n) => Math.round(n * 1000) / 1000;
const montant = (n) => (Math.abs(n) < 0.0005 ? "–" : `${n < 0 ? "−" : ""}${nf3.format(Math.abs(n))}`);
const date = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "–");
const AUJOURDHUI = "2026-12-14";
const jours = (d) => Math.round((new Date(AUJOURDHUI) - new Date(d)) / 86400000);
const TYPES = { mensuelle: "Mensuelle", trimestrielle: "Trimestrielle", annuelle: "Annuelle", acompte1: "Acompte 1", acompte2: "Acompte 2", acompte3: "Acompte 3", autre: "Autre" };
const NATURES = ["TVA", "IS", "CNSS", "RS", "TCL"];
const MOIS_C = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const libelle = (type, nature, periode) => {
  if (type === "mensuelle" && periode) return `${nature} ${MOIS[Number(periode.slice(5, 7)) - 1]} ${periode.slice(0, 4)}`;
  if (type === "trimestrielle") return `${nature} ${periode}`;
  if (type.startsWith("acompte")) return `${TYPES[type]} ${nature} ${periode}`;
  return [nature, periode].filter(Boolean).join(" ");
};

const SOCIETES = [
  { id: "s1", nom: "Fruits du Sud SARL", code: "FDS", responsable: "Karim Mansour" },
  { id: "s2", nom: "Carthage Distribution", code: "CDI", responsable: "Sonia Ben Salah" },
  { id: "s3", nom: "Huilerie Ben Ammar", code: "HBA", responsable: "Hédi Ben Ammar" },
  { id: "s4", nom: "Oliva Iberica Tunisie", code: "OIT", responsable: "Lucía Martín" },
  { id: "s5", nom: "Atelier Dar Zitouna", code: "ADZ", responsable: "Nadia Trabelsi" },
];
let n = 0;
const lig = (soc, type, nature, periode, decl, hon, x = {}) => ({ id: `h${++n}`, soc, type, nature, periode, libelle: libelle(type, nature, periode), cnss: "", quittance: "", decl, hon, regl: 0, dateRegl: null, note: "", piece: null, ...x });
const regl = (soc, d, montantRecu, note = "") => ({ id: `h${++n}`, soc, type: "autre", nature: "", periode: "", libelle: "Règlement reçu", cnss: "", quittance: "", decl: 0, hon: 0, regl: montantRecu, dateRegl: d, note, piece: null });
const LIGNES = [
  lig("s1", "mensuelle", "TVA", "2026-08", 1840.2, 150, { quittance: "Q-26-08-1184", piece: "quittance-tva-aout.pdf" }),
  lig("s1", "mensuelle", "CNSS", "2026-08", 3120, 80, { cnss: "211458-77" }),
  regl("s1", "2026-09-20", 5190.2, "Virement BIAT"),
  lig("s1", "mensuelle", "TVA", "2026-09", 2210.5, 150, { quittance: "Q-26-09-1302" }),
  lig("s1", "trimestrielle", "CNSS", "T3 2026", 9480, 120, { cnss: "211458-77" }),
  regl("s1", "2026-11-05", 6000, "Chèque 0004512"),
  lig("s1", "mensuelle", "TVA", "2026-10", 1975, 150, { quittance: "Q-26-10-1421" }),
  lig("s1", "mensuelle", "TVA", "2026-11", 2380.4, 150),
  lig("s2", "acompte1", "IS", "2026", 12400, 200, { quittance: "Q-26-06-0411" }),
  regl("s2", "2026-07-02", 12600),
  lig("s2", "acompte2", "IS", "2026", 12400, 200, { quittance: "Q-26-09-0587" }),
  lig("s2", "mensuelle", "TVA", "2026-09", 4410, 180),
  lig("s2", "mensuelle", "TVA", "2026-10", 3890.75, 180),
  lig("s2", "mensuelle", "RS", "2026-10", 860, 60),
  lig("s3", "mensuelle", "TVA", "2026-10", 1210, 120),
  lig("s3", "mensuelle", "CNSS", "2026-10", 2240, 80, { cnss: "300471-12" }),
  regl("s3", "2026-12-03", 3650),
  lig("s3", "mensuelle", "TVA", "2026-11", 1380.6, 120),
  lig("s4", "annuelle", "IS", "2025", 18400, 650, { quittance: "Q-26-03-0102" }),
  regl("s4", "2026-03-28", 19050),
  lig("s4", "trimestrielle", "TVA", "T3 2026", 0, 120, { note: "Exportateur : déclaration à néant." }),
  regl("s4", "2026-10-30", 120),
  lig("s5", "mensuelle", "TVA", "2026-11", 310, 60),
  regl("s5", "2026-12-12", 400, "Espèces, avance"),
];
/** Lignes d'une société avec leur total et leur solde cumulé, dans l'ordre. */
const compte = (lignes, soc) => {
  let solde = 0;
  return lignes.filter((x) => x.soc === soc).map((x) => ((solde = r3(solde + x.decl + x.hon - x.regl)), { ...x, total: r3(x.decl + x.hon), solde }));
};
const recap = (lignes, soc) => {
  const c = compte(lignes, soc);
  const sum = (k) => r3(c.reduce((t, x) => t + x[k], 0));
  const regls = c.filter((x) => x.regl > 0);
  const dernier = regls.length ? regls[regls.length - 1].dateRegl : null;
  // La plus ancienne ligne que les règlements ne couvrent pas encore.
  let couvert = sum("regl");
  const ouverte = c.find((x) => x.total > 0 && (couvert -= x.total) < -0.0005);
  return { lignes: c, decl: sum("decl"), hon: sum("hon"), regl: sum("regl"), solde: c.length ? c[c.length - 1].solde : 0, dernier, ouverte };
};

function useHonoraires() {
  const [lignes, setLignes] = useState(LIGNES);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState(null);
  const [carte, setCarte] = useState(null);
  const [dire, annonce] = useAnnonce();
  const ajouter = (x) => setLignes((ls) => [...ls, { id: `h${++n}`, ...x }]);
  const maj = (id, patch) => setLignes((ls) => ls.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const retirer = (id) => setLignes((ls) => ls.filter((x) => x.id !== id));
  const clients = SOCIETES.map((s) => ({ ...s, ...recap(lignes, s.id) }));
  const cabinet = { solde: r3(clients.reduce((t, c) => t + Math.max(0, c.solde), 0)), debiteurs: clients.filter((c) => c.solde > 0.0005).length, anciens: clients.filter((c) => c.solde > 0.0005 && (!c.dernier || jours(c.dernier) > 60)).length };
  const cherche = (c) => sansAccents(`${c.nom} ${c.code}`).includes(sansAccents(q));
  return { lignes, setLignes, q, setQ, filtre, setFiltre, carte, setCarte, dire, annonce, ajouter, maj, retirer, clients, cabinet, cherche };
}

/* ---------------------------------------------------------------- Pièces communes */
function EnteteHonoraires({ s, phrase }) {
  const f = (k) => () => s.setFiltre(s.filtre === k ? null : k);
  return (
    <Entete
      surtitre="Cabinet, état des clients"
      titre="Honoraires"
      phrase={phrase}
      totaux={[
        { n: s.cabinet.debiteurs, lib: "clients doivent au cabinet", actif: s.filtre === "doivent", onClick: f("doivent") },
        { n: s.cabinet.anciens, lib: "sans règlement depuis 60 jours", alerte: s.cabinet.anciens > 0, actif: s.filtre === "anciens", onClick: f("anciens") },
        { n: montant(s.cabinet.solde), lib: "TND à recevoir" },
      ]}
      outils={
        <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher un client</span>
          <input type="search" value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder="Client ou code" />
        </label>
      }
      actions={<button type="button" className="lc-b" onClick={() => s.dire("Récapitulatif exporté (CSV)")}><Download aria-hidden="true" />Récapitulatif</button>}
    />
  );
}
const garde = (s) => (c) => s.cherche(c) && (!s.filtre || (s.filtre === "doivent" ? c.solde > 0.0005 : c.solde > 0.0005 && (!c.dernier || jours(c.dernier) > 60)));

/** Une ligne de déclaration écrite sur place : type, nature et période proposent le libellé. */
function NouvelleLigne({ s, soc, existante, onFermer }) {
  const [v, setV] = useState(existante ?? { type: "mensuelle", nature: "TVA", periode: "2026-12", cnss: "", quittance: "", decl: "", hon: "", note: "", piece: null });
  const [libre, setLibre] = useState(existante ? existante.libelle !== libelle(existante.type, existante.nature, existante.periode) : false);
  const [lib, setLib] = useState(existante?.libelle ?? "");
  const lu = (x) => Number(String(x).replace(/\s/g, "").replace(",", ".")) || 0;
  const propose = libelle(v.type, v.nature, v.periode);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));
  const enregistrer = () => {
    const data = { ...v, soc, libelle: libre ? lib : propose, decl: lu(v.decl), hon: lu(v.hon), regl: existante?.regl ?? 0, dateRegl: existante?.dateRegl ?? null };
    existante ? s.maj(existante.id, data) : s.ajouter(data);
    s.dire(existante ? "Ligne modifiée" : `Ligne « ${data.libelle} » ajoutée`);
    onFermer();
  };
  return (
    <form className="hb-saisie" aria-label={existante ? `Modifier ${existante.libelle}` : "Nouvelle ligne de déclaration"} onSubmit={(e) => (e.preventDefault(), enregistrer())}>
      <h4>{existante ? existante.libelle : "Nouvelle déclaration"}</h4>
      <div className="q-champ is-large"><span id="hb-type">Type</span>
        <div className="q-choix hb-choix" role="group" aria-labelledby="hb-type">{Object.entries(TYPES).map(([k, l]) => <button key={k} type="button" aria-pressed={v.type === k} onClick={() => setV((x) => ({ ...x, type: k }))}>{l}</button>)}</div>
      </div>
      <div className="hb-saisie__champs">
        <div className="q-champ"><span id="hb-nature">Nature</span>
          <div className="hb-nature">
            <div className="q-choix" role="group" aria-labelledby="hb-nature">{NATURES.map((k) => <button key={k} type="button" aria-pressed={v.nature === k} onClick={() => setV((x) => ({ ...x, nature: k }))}>{k}</button>)}</div>
            <input aria-label="Autre nature" value={NATURES.includes(v.nature) ? "" : v.nature} placeholder="Autre" onChange={set("nature")} />
          </div>
        </div>
        <Champ lib="Période" aide={v.type === "mensuelle" ? "Mois déclaré" : "T3 2026, 2026…"}><input type={v.type === "mensuelle" ? "month" : "text"} value={v.periode} onChange={set("periode")} /></Champ>
        <Champ lib="Libellé" aide={libre ? <button type="button" className="q-lien" onClick={() => setLibre(false)}>Reprendre « {propose} »</button> : "Proposé d'après le type, la nature et la période"}>
          <input value={libre ? lib : propose} onChange={(e) => (setLibre(true), setLib(e.target.value))} />
        </Champ>
        <Champ lib="Montant déclaré (à reverser)"><input inputMode="decimal" className="hb-n" value={v.decl} onChange={set("decl")} placeholder="0,000" /></Champ>
        <Champ lib="Honoraire"><input inputMode="decimal" className="hb-n" value={v.hon} onChange={set("hon")} placeholder="0,000" /></Champ>
        <Champ lib="N° de quittance"><input value={v.quittance} onChange={set("quittance")} /></Champ>
        {v.nature === "CNSS" && <Champ lib="N° CNSS"><input value={v.cnss} onChange={set("cnss")} /></Champ>}
        <Champ lib="Note"><input value={v.note} onChange={set("note")} /></Champ>
      </div>
      <label className="hb-piece"><Paperclip aria-hidden="true" />{v.piece ?? "Joindre la quittance (PDF ou image)"}<input type="file" className="sr-only" onChange={(e) => setV((x) => ({ ...x, piece: e.target.files?.[0]?.name ?? null }))} /></label>
      <div className="hb-saisie__pied">
        <span className="hb-total">Total dû <b>{montant(r3(lu(v.decl) + lu(v.hon)))}</b></span>
        <button type="button" className="q-b" onClick={onFermer}>Annuler</button>
        <button type="submit" className="q-b is-plein" disabled={!lu(v.decl) && !lu(v.hon)}>{existante ? "Enregistrer" : "Ajouter la ligne"}</button>
      </div>
    </form>
  );
}

/** Un règlement reçu : montant et date, il réduit le solde. */
function Reglement({ s, c, onFermer }) {
  const [m, setM] = useState(c.solde > 0 ? nf3.format(c.solde) : "");
  const [d, setD] = useState(AUJOURDHUI);
  const [note, setNote] = useState("");
  const lu = Number(m.replace(/\s/g, "").replace(",", ".")) || 0;
  return (
    <form className="hb-regl" aria-label={`Règlement reçu de ${c.nom}`} onSubmit={(e) => (e.preventDefault(), s.ajouter({ soc: c.id, type: "autre", nature: "", periode: "", libelle: "Règlement reçu", cnss: "", quittance: "", decl: 0, hon: 0, regl: lu, dateRegl: d, note, piece: null }), s.dire(`Règlement de ${montant(lu)} TND enregistré`), onFermer())}>
      <Wallet aria-hidden="true" />
      <Champ lib="Montant reçu"><input inputMode="decimal" className="hb-n" value={m} onChange={(e) => setM(e.target.value)} /></Champ>
      <Champ lib="Reçu le"><input type="date" value={d} onChange={(e) => setD(e.target.value)} /></Champ>
      <Champ lib="Comment (chèque, virement…)"><input value={note} onChange={(e) => setNote(e.target.value)} /></Champ>
      <span className="hb-regl__reste">Reste après : <b>{montant(r3(c.solde - lu))}</b></span>
      <span className="hb-regl__pied">
        <button type="button" className="q-b is-petit" onClick={onFermer}>Annuler</button>
        <button type="submit" className="q-b is-petit is-plein" disabled={!lu}>Enregistrer le règlement</button>
      </span>
    </form>
  );
}

/** L'état client part au responsable de la société, et à lui seul ; le message est prêt, rien ne part sans le bouton. */
function Envoi({ s, c, onFermer }) {
  const [texte, setTexte] = useState(`Bonjour ${c.responsable.split(" ")[0]},\n\nVous trouverez ci-joint votre état au ${date(AUJOURDHUI)} : le solde dû au cabinet est de ${montant(c.solde)} TND${c.ouverte ? `, depuis la ligne « ${c.ouverte.libelle} »` : ""}.\n\nCordialement,`);
  return (
    <form className="hb-envoi" aria-label={`Envoyer l'état à ${c.responsable}`} onSubmit={(e) => (e.preventDefault(), s.dire(`État envoyé à ${c.responsable} par la messagerie`), onFermer())}>
      <header><Send aria-hidden="true" /><span>À <b>{c.responsable}</b>, responsable de {c.nom}</span><span className="q-ton is-gris"><FileText aria-hidden="true" />etat-{c.code.toLowerCase()}-{AUJOURDHUI}.pdf</span></header>
      <label className="sr-only" htmlFor={`hb-msg-${c.id}`}>Message</label>
      <textarea id={`hb-msg-${c.id}`} rows={6} value={texte} onChange={(e) => setTexte(e.target.value)} />
      <span className="hb-envoi__pied">
        <button type="button" className="q-b is-petit" onClick={onFermer}>Annuler</button>
        <button type="submit" className="q-b is-petit is-plein"><Send aria-hidden="true" />Envoyer par la messagerie</button>
      </span>
    </form>
  );
}

/** Le compte d'un client : ses lignes dans l'ordre, le solde qui court ; lecture seule côté client. */
function Livre({ s, c, lecture, surligne }) {
  const [edit, setEdit] = useState(null);
  return (
    <div className="q-defile">
      <table className="q-table hb-table">
        <caption className="sr-only">État de {c.nom}</caption>
        <thead><tr><th scope="col">Période</th><th scope="col">Libellé</th><th scope="col">Quittance</th><th scope="col" className="is-n">Déclaré</th><th scope="col" className="is-n">Honoraire</th><th scope="col" className="is-n">Reçu</th><th scope="col" className="is-n">Solde</th><th scope="col"><span className="sr-only">Pièce et gestes</span></th></tr></thead>
        <tbody>
          {c.lignes.map((x) =>
            edit === x.id ? (
              <tr key={x.id} className="hb-edit"><td colSpan={8}><NouvelleLigne s={s} soc={c.id} existante={s.lignes.find((y) => y.id === x.id)} onFermer={() => setEdit(null)} /></td></tr>
            ) : (
              <tr key={x.id} className={`${x.regl ? "is-regl" : ""} ${surligne === x.id ? "is-surligne" : ""} ${c.ouverte?.id === x.id ? "is-ouverte" : ""}`}>
                <td>{x.regl ? date(x.dateRegl) : x.type === "mensuelle" ? `${MOIS[Number(x.periode.slice(5, 7)) - 1].slice(0, 4)}. ${x.periode.slice(0, 4)}` : x.periode}</td>
                <th scope="row">{x.libelle}<small>{x.regl ? x.note : [TYPES[x.type], x.cnss && `CNSS ${x.cnss}`, x.note].filter(Boolean).join(", ")}</small></th>
                <td>{x.quittance || "–"}</td>
                <td className="is-n">{montant(x.decl)}</td>
                <td className="is-n">{montant(x.hon)}</td>
                <td className="is-n hb-recu">{montant(x.regl)}</td>
                <td className="is-n hb-solde">{montant(x.solde)}</td>
                <td className="hb-gestes">
                  {x.piece && <button type="button" className="q-menu__bouton" aria-label={`Ouvrir la pièce ${x.piece}`} title={x.piece} onClick={() => s.dire(`${x.piece} ouverte`)}><Paperclip aria-hidden="true" /></button>}
                  {!lecture && <Menu libelle={`Gestes sur ${x.libelle}`} items={[
                    { lib: "Modifier", icone: Pencil, onClick: () => setEdit(x.id) },
                    { lib: "Supprimer", icone: Trash2, rouge: true, onClick: () => s.setCarte({ t: "suppr", x }) },
                  ]} />}
                </td>
              </tr>
            ),
          )}
        </tbody>
        <tfoot>
          <tr><th scope="row" colSpan={3}>Au {date(AUJOURDHUI)}</th><td className="is-n">{montant(c.decl)}</td><td className="is-n">{montant(c.hon)}</td><td className="is-n">{montant(c.regl)}</td><td className="is-n hb-solde">{montant(c.solde)}</td><td /></tr>
        </tfoot>
      </table>
    </div>
  );
}

function Cartes({ s }) {
  const c = s.carte;
  if (!c) return null;
  const fermer = () => s.setCarte(null);
  if (c.t === "suppr") return <Confirmer titre={`Supprimer « ${c.x.libelle} » ?`} texte={`La ligne et sa pièce jointe disparaissent ; le solde des lignes suivantes est recalculé (${montant(c.x.decl + c.x.hon - c.x.regl)} TND de moins).`} action="Supprimer la ligne" onFermer={fermer} onOui={() => (s.retirer(c.x.id), s.dire("Ligne supprimée"))} />;
  if (c.t === "import")
    return (
      <Carte titre="Importer des lignes" sous={`Dans l'état de ${c.c.nom} : un classeur (Excel, CSV) avec libellé, quittance, déclaration, honoraire et règlement.`} onFermer={fermer}
        pied={<><button type="button" className="q-b" onClick={fermer}>Annuler</button><button type="button" className="q-b is-plein" onClick={() => (s.dire("3 lignes importées"), fermer())}>Importer 3 lignes</button></>}>
        <label className="q-depot"><Upload aria-hidden="true" /><p><b>Déposez le fichier ici</b>, ou cliquez pour le choisir.</p><input type="file" className="sr-only" /></label>
      </Carte>
    );
  return null;
}

/** Ce qu'on fait dans le compte d'un client : ligne, règlement, état ; un seul à la fois, sous les boutons. */
function Gestes({ s, c }) {
  const [g, setG] = useState(null);
  return (
    <>
      <div className="hb-gestes-compte">
        <button type="button" className="q-b is-petit is-plein" aria-expanded={g === "ligne"} onClick={() => setG(g === "ligne" ? null : "ligne")}><Plus aria-hidden="true" />Nouvelle déclaration</button>
        <button type="button" className="q-b is-petit" aria-expanded={g === "regl"} onClick={() => setG(g === "regl" ? null : "regl")}><Wallet aria-hidden="true" />Règlement reçu</button>
        <button type="button" className="q-b is-petit" aria-expanded={g === "envoi"} onClick={() => setG(g === "envoi" ? null : "envoi")}><Send aria-hidden="true" />Envoyer l'état</button>
        <Menu libelle={`Autres gestes pour ${c.nom}`} items={[
          { lib: "Enregistrer l'état en PDF", icone: FileText, onClick: () => s.dire("État client enregistré en PDF") },
          { lib: "Importer des lignes", icone: Upload, onClick: () => s.setCarte({ t: "import", c }) },
        ]} />
      </div>
      {g === "ligne" && <NouvelleLigne s={s} soc={c.id} onFermer={() => setG(null)} />}
      {g === "regl" && <Reglement s={s} c={c} onFermer={() => setG(null)} />}
      {g === "envoi" && <Envoi s={s} c={c} onFermer={() => setG(null)} />}
    </>
  );
}

/* ---------------------------------------------------------------- 1. Le compte courant */
function CompteCourant() {
  const s = useHonoraires();
  const [ouvert, setOuvert] = useState("s1");
  const liste = s.clients.filter(garde(s)).sort((a, b) => b.solde - a.solde);
  return (
    <main className="q-page">
      <Coin />
      <EnteteHonoraires s={s} phrase="Une ligne par client : ce que le cabinet a déclaré pour lui, ses honoraires, ce qu'il a réglé. Ouverte, c'est son compte." />
      <ol className="hb-clients">
        {liste.map((c) => {
          const o = ouvert === c.id;
          return (
            <li key={c.id} className={o ? "is-ouvert" : ""}>
              <div className="hb-client">
                <span className="hb-code">{c.code}</span>
                <h2><button type="button" aria-expanded={o} onClick={() => setOuvert(o ? null : c.id)}>{c.nom}</button></h2>
                <dl>
                  <div><dt>Déclaré</dt><dd>{montant(c.decl)}</dd></div>
                  <div><dt>Honoraires</dt><dd>{montant(c.hon)}</dd></div>
                  <div><dt>Reçu</dt><dd>{montant(c.regl)}</dd></div>
                  <div className={`is-fort ${c.solde > 0.0005 ? "is-du" : ""}`}><dt>{c.solde < -0.0005 ? "En avance" : "Solde dû"}</dt><dd>{montant(Math.abs(c.solde))}</dd></div>
                </dl>
                <small className="hb-dernier">{c.dernier ? `Dernier règlement le ${date(c.dernier)}` : "Aucun règlement"}</small>
                <ChevronDown className="hb-fleche" aria-hidden="true" />
              </div>
              {o && (
                <div className="hb-corps">
                  <Gestes s={s} c={c} />
                  <Livre s={s} c={c} />
                </div>
              )}
            </li>
          );
        })}
        {!liste.length && <li className="q-vide">Aucun client ne correspond.</li>}
      </ol>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 2. L'année des déclarations */
const COLONNES = [...MOIS_C.map((m, i) => ({ k: `2026-${String(i + 1).padStart(2, "0")}`, lib: m, long: `${MOIS[i]} 2026` })), { k: "T", lib: "Trim.", long: "trimestres" }, { k: "A", lib: "Ann.", long: "annuelle et acomptes" }];
function Annee() {
  const s = useHonoraires();
  const [soc, setSoc] = useState("s1");
  const [cle, setCle] = useState(null);
  const c = s.clients.find((x) => x.id === soc);
  const decls = c.lignes.filter((x) => !x.regl);
  const natures = [...new Set(decls.map((x) => x.nature))];
  const dans = (x, k) => (k === "T" ? x.type === "trimestrielle" : k === "A" ? x.type === "annuelle" || x.type.startsWith("acompte") : x.type === "mensuelle" && x.periode === k);
  const choisie = cle && decls.filter((x) => x.nature === cle.nature && dans(x, cle.k));
  return (
    <main className="q-page">
      <Coin />
      <EnteteHonoraires s={s} phrase="L'année d'un client, par nature et par période : chaque case dit ce qui est déclaré et si c'est réglé. Une case ouvre sa ligne." />
      <ul className="hb-onglets" aria-label="Clients">
        {s.clients.filter(garde(s)).map((x) => (
          <li key={x.id}><button type="button" aria-pressed={x.id === soc} onClick={() => (setSoc(x.id), setCle(null))}><b>{x.nom}</b><small className={x.solde > 0.0005 ? "is-du" : ""}>{x.solde > 0.0005 ? `${montant(x.solde)} dus` : "Soldé"}</small></button></li>
        ))}
      </ul>
      <section className="hb-feuille" aria-label={`Année 2026 de ${c.nom}`}>
        <header className="hb-feuille__tete">
          <div><h2>{c.nom}</h2><small>{decls.length} déclarations, {montant(c.solde)} TND dus, {c.dernier ? `dernier règlement le ${date(c.dernier)}` : "aucun règlement"}</small></div>
          <Gestes s={s} c={c} />
        </header>
        <div className="q-defile">
          <table className="hb-grille">
            <caption className="sr-only">Déclarations 2026 par nature et période</caption>
            <thead><tr><th scope="col">Nature</th>{COLONNES.map((k) => <th key={k.k} scope="col" title={k.long}>{k.lib}</th>)}</tr></thead>
            <tbody>
              {natures.map((nat) => (
                <tr key={nat}>
                  <th scope="row">{nat}</th>
                  {COLONNES.map((k) => {
                    const xs = decls.filter((x) => x.nature === nat && dans(x, k.k));
                    if (!xs.length) return <td key={k.k} className="is-rien" />;
                    const regle = xs.every((x) => !c.ouverte || c.lignes.indexOf(x) < c.lignes.findIndex((y) => y.id === c.ouverte.id));
                    const actif = cle?.nature === nat && cle?.k === k.k;
                    return (
                      <td key={k.k}>
                        <button type="button" className={`hb-case ${regle ? "is-regle" : "is-du"}`} aria-pressed={actif} aria-label={`${nat} ${k.long} : ${montant(xs.reduce((t, x) => t + x.total, 0))}, ${regle ? "réglé" : "à régler"}`} onClick={() => setCle(actif ? null : { nature: nat, k: k.k })}>
                          {nf3.format(xs.reduce((t, x) => t + x.total, 0)).split(",")[0]}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="hb-legende"><span className="hb-case is-regle" aria-hidden="true">  </span>réglé <span className="hb-case is-du" aria-hidden="true">  </span>à régler, montant total (déclaré et honoraire) arrondi au dinar</p>
        {choisie && (
          <div className="hb-choisie">
            {choisie.map((x) => (
              <dl key={x.id}>
                <div className="is-titre"><dt>Ligne</dt><dd>{x.libelle}</dd></div>
                <div><dt>Quittance</dt><dd>{x.quittance || "–"}</dd></div>
                <div><dt>Déclaré</dt><dd>{montant(x.decl)}</dd></div>
                <div><dt>Honoraire</dt><dd>{montant(x.hon)}</dd></div>
                <div><dt>Solde après</dt><dd>{montant(x.solde)}</dd></div>
                {x.piece && <div><dt>Pièce</dt><dd><button type="button" className="q-lien" onClick={() => s.dire(`${x.piece} ouverte`)}><Paperclip aria-hidden="true" />{x.piece}</button></dd></div>}
              </dl>
            ))}
          </div>
        )}
        <details className="hb-tout">
          <summary>Le compte complet, ligne par ligne</summary>
          <Livre s={s} c={c} surligne={choisie?.[0]?.id} />
        </details>
      </section>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 3. Les relances */
const TRANCHES = [
  { id: "90", titre: "Rien reçu depuis plus de 90 jours", garde: (c) => c.solde > 0.0005 && (!c.dernier || jours(c.dernier) > 90) },
  { id: "30", titre: "Dernier règlement il y a 30 à 90 jours", garde: (c) => c.solde > 0.0005 && c.dernier && jours(c.dernier) > 30 && jours(c.dernier) <= 90 },
  { id: "0", titre: "Réglé il y a moins de 30 jours", garde: (c) => c.solde > 0.0005 && c.dernier && jours(c.dernier) <= 30 },
  { id: "ok", titre: "Soldés ou en avance", garde: (c) => c.solde <= 0.0005 },
];
function Relances() {
  const s = useHonoraires();
  const [geste, setGeste] = useState({ id: "s2", g: "envoi" });
  const [vu, setVu] = useState(null);
  return (
    <main className="q-page">
      <Coin />
      <EnteteHonoraires s={s} phrase="Les clients rangés par l'ancienneté de ce qu'ils doivent. L'état part au responsable depuis sa ligne ; un règlement reçu s'écrit au même endroit." />
      {TRANCHES.map((t) => {
        const cs = s.clients.filter((c) => t.garde(c) && garde(s)(c)).sort((a, b) => b.solde - a.solde);
        if (!cs.length) return null;
        return (
          <section key={t.id} className={`hb-tranche is-${t.id}`} aria-labelledby={`hb-t-${t.id}`}>
            <h2 id={`hb-t-${t.id}`}>{t.titre} <small>{cs.length} client{cs.length > 1 ? "s" : ""}{t.id !== "ok" ? `, ${montant(cs.reduce((x, c) => x + Math.max(0, c.solde), 0))} TND` : ""}</small></h2>
            <ul>
              {cs.map((c) => {
                const g = geste?.id === c.id ? geste.g : null;
                return (
                  <li key={c.id}>
                    <div className="hb-relance">
                      <span className="hb-relance__qui"><b>{c.nom}</b><small>{c.responsable}, {c.dernier ? `dernier règlement il y a ${jours(c.dernier)} jours` : "jamais réglé"}</small></span>
                      <span className="hb-relance__depuis">{c.ouverte ? <>dû depuis <b>{c.ouverte.libelle}</b></> : c.solde < -0.0005 ? `${montant(-c.solde)} TND d'avance` : "Rien à régler"}</span>
                      <b className={`hb-relance__mt ${c.solde > 0.0005 ? "is-du" : ""}`}>{montant(Math.max(0, c.solde))}</b>
                      <span className="hb-relance__gestes">
                        {c.solde > 0.0005 && <button type="button" className={`q-b is-petit ${t.id === "90" ? "is-plein" : ""}`} aria-expanded={g === "envoi"} onClick={() => setGeste(g === "envoi" ? null : { id: c.id, g: "envoi" })}><Send aria-hidden="true" />Envoyer l'état</button>}
                        <button type="button" className="q-b is-petit" aria-expanded={g === "regl"} onClick={() => setGeste(g === "regl" ? null : { id: c.id, g: "regl" })}><Wallet aria-hidden="true" />Règlement reçu</button>
                        <button type="button" className="q-lien" aria-expanded={vu === c.id} onClick={() => setVu(vu === c.id ? null : c.id)}>Le compte</button>
                      </span>
                    </div>
                    {g === "envoi" && <Envoi s={s} c={c} onFermer={() => setGeste(null)} />}
                    {g === "regl" && <Reglement s={s} c={c} onFermer={() => setGeste(null)} />}
                    {vu === c.id && <div className="hb-relance__compte"><Livre s={s} c={c} /></div>}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Côté client */
function CoteClient() {
  const s = useHonoraires();
  const c = s.clients.find((x) => x.id === "s1");
  return (
    <main className="q-page">
      <Coin />
      <Entete surtitre="Votre cabinet, Amilcar Conseil" titre="Votre état" phrase="Les déclarations que le cabinet a faites pour vous, ses honoraires et vos règlements. Le solde court à droite."
        totaux={[{ n: montant(c.solde), lib: "TND à régler au cabinet", alerte: c.solde > 0.0005 }, { n: date(c.dernier), lib: "votre dernier règlement" }]}
        actions={<button type="button" className="lc-b" onClick={() => s.dire("État enregistré en PDF")}><FileText aria-hidden="true" />Enregistrer en PDF</button>} />
      <section className="hb-feuille">
        {c.ouverte && <p className="hb-note"><AlertTriangle aria-hidden="true" />Votre solde court depuis « {c.ouverte.libelle} ». Pour toute question, écrivez au cabinet depuis la messagerie.</p>}
        <Livre s={s} c={c} lecture />
      </section>
      {s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.hb-n { text-align:right; font-variant-numeric:tabular-nums; }
.hb-fleche { color:var(--gris); transition:transform .2s var(--courbe); }
/* 1. Le compte courant. */
.hb-clients { margin:18px 0 0; padding:0; list-style:none; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.hb-clients > li { border-bottom:1px solid var(--filet); border-left:5px solid transparent; } .hb-clients > li:last-child { border-bottom:0; }
.hb-clients > li.is-ouvert { border-left-color:var(--encre); background:linear-gradient(var(--pale), #fff 160px); }
.hb-clients > li.is-ouvert .hb-fleche { transform:rotate(180deg); }
.hb-client { position:relative; display:grid; grid-template-columns:56px minmax(0, 1.1fr) minmax(0, 2.6fr) 170px 22px; align-items:center; gap:16px; padding:14px 18px 14px 0; }
.hb-code { align-self:stretch; display:grid; place-items:center; border-right:2px dotted var(--ligne); color:var(--kraft-2); font:800 17px var(--titre); }
.hb-client h2 { margin:0; min-width:0; } .hb-client h2 button { padding:0; border:0; background:none; font:800 23px/1.05 var(--titre); text-align:left; }
.hb-client h2 button::after { content:""; position:absolute; inset:0; }
.hb-client:hover h2 button { text-decoration:underline; text-underline-offset:4px; }
.hb-client dl { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:10px; margin:0; }
.hb-client dl > div { display:grid; justify-items:end; } .hb-client dt { color:var(--gris); font-size:11.5px; font-weight:600; }
.hb-client dd { margin:0; font-weight:600; font-variant-numeric:tabular-nums; } .hb-client .is-fort dd { font:800 20px var(--titre); } .hb-client .is-du dd { color:var(--rouge); }
.hb-dernier { color:var(--gris); text-align:right; }
.hb-corps { display:grid; gap:12px; padding:0 18px 18px 56px; animation:q-fondu .18s ease-out; }
.hb-gestes-compte { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.hb-table tbody th { min-width:200px; white-space:normal; } .hb-table tbody th small { display:block; color:var(--gris); font-weight:400; }
.hb-table tr.is-regl > * { background:var(--vert-pale); } .hb-table tr.is-regl th { color:var(--vert); }
.hb-table tr.is-ouverte > td:first-child { box-shadow:inset 4px 0 0 var(--rouge); }
.hb-table tr.is-surligne > * { background:var(--bleu-pale); }
.hb-recu { color:var(--vert); font-weight:700; } .hb-solde { font-weight:700; }
.hb-gestes { width:84px; text-align:right; white-space:nowrap; } .hb-gestes > *, .hb-gestes .q-menu { display:inline-flex; vertical-align:middle; }
.hb-edit > td { padding:10px !important; background:var(--pale); }
/* Saisies. */
.hb-saisie { display:grid; gap:12px; padding:14px 16px; border:2px dashed var(--ligne); border-radius:14px; background:#fff; color:var(--encre); animation:q-pose .22s var(--courbe); }
.hb-saisie h4 { margin:0; font:800 22px var(--titre); }
.hb-saisie__champs { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:10px 12px; }
.hb-choix { flex-wrap:wrap; justify-self:start; }
.hb-nature { display:flex; flex-wrap:wrap; gap:6px; } .hb-nature input { width:90px; height:38px; padding:0 10px; border:1px solid var(--ligne); border-radius:9px; }
.hb-piece { display:inline-flex; align-items:center; gap:8px; justify-self:start; padding:8px 12px; border:1px dashed var(--ligne); border-radius:10px; color:var(--gris); cursor:pointer; }
.hb-piece:hover { border-color:var(--encre); color:var(--encre); }
.hb-saisie__pied { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px 12px; }
.hb-total { margin-right:auto; color:var(--gris); } .hb-total b { color:var(--encre); font:800 22px var(--titre); }
.hb-regl { display:grid; grid-template-columns:auto 160px 170px minmax(0, 1fr); align-items:end; gap:10px 12px; padding:12px 14px; border:2px solid var(--vert); border-radius:14px; background:#fff; color:var(--encre); animation:q-pose .22s var(--courbe); }
.hb-regl > svg { align-self:center; color:var(--vert); width:22px; height:22px; }
.hb-regl__reste { grid-column:2 / 4; color:var(--gris); } .hb-regl__reste b { color:var(--encre); }
.hb-regl__pied { display:flex; justify-content:flex-end; gap:8px; }
.hb-envoi { display:grid; gap:10px; padding:12px 14px; border:2px solid var(--bleu); border-radius:14px; background:#fff; color:var(--encre); animation:q-pose .22s var(--courbe); }
.hb-envoi header { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; } .hb-envoi header > svg { color:var(--bleu); }
.hb-envoi textarea { width:100%; padding:10px 12px; border:1px solid var(--ligne); border-radius:10px; font:inherit; resize:vertical; }
.hb-envoi__pied { display:flex; justify-content:flex-end; gap:8px; }
/* 2. L'année. */
.hb-onglets { display:flex; flex-wrap:wrap; gap:4px; margin:18px 0 0; padding:0 0 0 18px; list-style:none; }
.hb-onglets button { display:grid; justify-items:start; padding:9px 16px 8px; border:0; border-radius:12px 12px 0 0; background:var(--tapis-3); color:var(--doux); text-align:left; }
.hb-onglets button b { font:800 19px/1.1 var(--titre); } .hb-onglets small { font-variant-numeric:tabular-nums; } .hb-onglets small.is-du { color:#F29C8C; }
.hb-onglets button[aria-pressed="true"] { padding-bottom:12px; background:var(--carte); color:var(--encre); } .hb-onglets button[aria-pressed="true"] small.is-du { color:var(--rouge); }
.hb-feuille { display:grid; gap:14px; padding:16px 18px 18px; border-radius:6px 18px 18px 18px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.hb-feuille__tete { display:grid; gap:10px; } .hb-feuille__tete h2 { margin:0; font:800 30px var(--titre); } .hb-feuille__tete small { color:var(--gris); }
.hb-grille { width:100%; min-width:760px; table-layout:fixed; border-collapse:separate; border-spacing:3px; font-variant-numeric:tabular-nums; }
.hb-grille thead th:first-child { width:90px; } .hb-grille thead th:nth-last-child(-n+2) { width:76px; }
.hb-grille th { padding:4px; color:var(--gris); font-size:12.5px; font-weight:700; text-align:center; }
.hb-grille tbody th { text-align:left; color:var(--encre); font-size:15px; }
.hb-grille td { height:44px; padding:0; } .hb-grille td.is-rien { border-radius:6px; background:var(--pale); }
.hb-case { display:grid; width:100%; height:100%; min-width:52px; place-items:center; border:0; border-radius:6px; font-size:13px; font-weight:700; }
.hb-case.is-regle { background:var(--vert-pale); color:var(--vert); } .hb-case.is-du { background:var(--rouge-pale); color:var(--rouge); box-shadow:inset 0 0 0 1px var(--rouge); }
.hb-case[aria-pressed="true"] { outline:3px solid var(--encre); outline-offset:1px; }
.hb-legende { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:0; color:var(--gris); font-size:13px; } .hb-legende .hb-case { display:inline-block; width:18px; min-width:0; height:14px; }
.hb-choisie { display:grid; gap:8px; } .hb-choisie dl { display:flex; flex-wrap:wrap; gap:8px 26px; margin:0; padding:12px 14px; border-radius:12px; background:var(--pale); animation:q-fondu .18s ease-out; }
.hb-choisie dt { color:var(--gris); font-size:12px; font-weight:600; } .hb-choisie dd { margin:0; font-weight:700; font-variant-numeric:tabular-nums; } .hb-choisie .is-titre dd { font:800 20px var(--titre); }
.hb-tout summary { color:var(--gris); font-weight:600; cursor:pointer; } .hb-tout[open] summary { margin-bottom:8px; }
/* 3. Les relances. */
.hb-tranche { margin-top:20px; } .hb-tranche h2 { margin:0 0 8px 6px; color:var(--clair); font:800 24px var(--titre); } .hb-tranche h2 small { color:var(--doux); font:500 14px var(--corps); }
.hb-tranche ul { margin:0; padding:0; list-style:none; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.hb-tranche.is-90 ul { box-shadow:inset 5px 0 0 var(--rouge), var(--ombre); } .hb-tranche.is-30 ul { box-shadow:inset 5px 0 0 var(--ambre), var(--ombre); }
.hb-tranche li { display:grid; gap:10px; padding:12px 18px; border-bottom:1px solid var(--filet); } .hb-tranche li:last-child { border-bottom:0; }
.hb-relance { display:grid; grid-template-columns:minmax(0, 1.2fr) minmax(0, 1.2fr) 140px auto; align-items:center; gap:14px; }
.hb-relance__qui { display:grid; } .hb-relance__qui b { font:800 21px/1.1 var(--titre); } .hb-relance__qui small, .hb-relance__depuis { color:var(--gris); font-size:14px; } .hb-relance__depuis b { color:var(--encre); }
.hb-relance__mt { text-align:right; font:800 22px var(--titre); font-variant-numeric:tabular-nums; } .hb-relance__mt.is-du { color:var(--rouge); }
.hb-relance__gestes { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:6px 8px; }
/* Côté client. */
.hb-feuille { margin-top:18px; }
.hb-note { display:flex; align-items:flex-start; gap:8px; margin:0; padding:10px 12px; border-radius:10px; background:var(--ambre-pale); color:var(--ambre); font-size:14px; }

@media (max-width: 1100px) {
  .hb-client { grid-template-columns:56px minmax(0, 1fr) 22px; gap:6px 14px; }
  .hb-code { grid-row:1 / 4; } .hb-client dl { grid-column:2 / 4; grid-row:2; } .hb-dernier { grid-column:2 / 4; grid-row:3; text-align:left; } .hb-client .hb-fleche { grid-column:3; grid-row:1; }
  .hb-corps { padding-left:18px; }
  .hb-saisie__champs { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .hb-relance { grid-template-columns:minmax(0, 1fr) auto; } .hb-relance__depuis { grid-column:1; } .hb-relance__mt { grid-column:2; grid-row:1; } .hb-relance__gestes { grid-column:1 / -1; justify-content:flex-start; }
}
@media (max-width: 767px) {
  .hb-client dl { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .hb-corps { padding:0 10px 14px; }
  .hb-saisie__champs { grid-template-columns:minmax(0, 1fr); }
  .hb-regl { grid-template-columns:minmax(0, 1fr); } .hb-regl > svg { display:none; } .hb-regl__reste { grid-column:auto; }
  .hb-onglets { padding-left:0; } .hb-onglets li { flex:1 1 45%; } .hb-onglets button { width:100%; padding:8px 10px; }
  .hb-feuille { padding:12px; }
  .hb-table thead { display:none; } .hb-table, .hb-table tbody, .hb-table tfoot { display:block; }
  .hb-table tr { display:grid; grid-template-columns:minmax(0, 1fr) auto; gap:2px 10px; padding:8px 4px; border-bottom:1px solid var(--filet); }
  .hb-table tr > * { padding:0 !important; border:0 !important; background:none !important; }
  .hb-table tbody th { grid-column:1; grid-row:1; min-width:0; } .hb-table td:nth-child(1) { grid-column:1; grid-row:2; color:var(--gris); }
  .hb-table td:nth-child(3), .hb-table td:nth-child(4), .hb-table td:nth-child(5), .hb-table tbody tr:not(.is-regl) td:nth-child(6) { display:none; }
  .hb-table tbody td:nth-child(7) { grid-column:2; grid-row:1; }
  .hb-table tbody td:nth-child(8) { display:flex; gap:4px; grid-column:2; grid-row:2; width:auto; justify-self:end; }
  .hb-table tbody tr.is-regl td:nth-child(6) { grid-column:1; grid-row:3; text-align:left; }
  .hb-table tbody tr.is-regl td:nth-child(6)::before { content:"Reçu "; color:var(--gris); font-weight:500; }
  .hb-table tbody td:nth-child(7)::before { content:"Solde "; color:var(--gris); font-size:12px; font-weight:500; }
  .hb-table tfoot tr > :nth-child(2), .hb-table tfoot tr > :nth-child(3), .hb-table tfoot tr > :nth-child(4), .hb-table tfoot tr > :nth-child(6) { display:none; }
  .hb-table tr.hb-edit { display:block; }
  .q-defile:has(.hb-table) { overflow:visible; }
}
@media (prefers-reduced-motion: reduce) { .hb-fleche { transition:none; } .hb-corps, .hb-saisie, .hb-regl, .hb-envoi, .hb-choisie dl { animation:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [{ id: "1", lib: "1 · Le compte courant" }, { id: "2", lib: "2 · L'année" }, { id: "3", lib: "3 · Les relances" }, { id: "c", lib: "Côté client" }];
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => (d === "1" ? <CompteCourant key="1" /> : d === "2" ? <Annee key="2" /> : d === "3" ? <Relances key="3" /> : <CoteClient key="c" />)} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
