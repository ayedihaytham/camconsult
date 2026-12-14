// Maquette (non livrée) : la Souche de chèques refaite de zéro sur la table (tapis encre, feuilles blanches, Big Shoulders Display et
// Familjen Grotesk), avec l'en-tête « ligne de compte ». Rien de l'ancien écran : ni bandeau à métriques, ni cartes KPI empilées, ni
// tableau shadcn, ni listes déroulantes, ni fenêtre d'import grise, ni grille de collecte, ni barre de circuit à pastilles.
// On garde seulement ce qui existe :
//   - côté cabinet (/souche-cheques/:societeId) : un chèque a une banque, un n°, une date d'émission, un bénéficiaire, un motif, un montant
//     dans une devise (TND, EUR, USD), une marque « débité » et sa date de débit. Reste à débiter par devise (jamais de somme entre devises)
//     et par banque, chèques en attente au-delà de 30 jours, recherche, filtres, import Excel/CSV (doublon banque + n° ignoré), export Excel,
//     PDF, impression, ajout, modification, suppression ;
//   - côté client (/ma-souche) : une souche par période ; le client pose la plage de numéros de son carnet (une ligne par chèque, banque
//     commune), remplit date, bénéficiaire, motif, montant et observations, puis transfère au cabinet, même incomplet. Le cabinet valide
//     ou renvoie avec un motif ; transmise ou validée, la souche est en lecture seule.
//   1. Les carnets : un carnet par banque, chaque chèque est un talon dans l'ordre des n°, avec son tampon.
//   2. Le pointage : relevé en main, ce qui reste à débiter d'abord, le plus ancien en tête ; un geste par chèque.
//   3. Le registre : une feuille dense par mois, le reste à débiter par banque en tête, saisie dans la ligne.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, ChevronDown, Download, FileSpreadsheet, FileText, Lock, Pencil, Plus, Printer, RotateCcw, Search, Send, Stamp, Trash2, Upload, X } from "lucide-react";
import { Carte, Champ, Coin, Confirmer, Demo, Entete, Menu, sansAccents, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const nf3 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const r3 = (n) => Math.round(n * 1000) / 1000;
const montant = (n) => nf3.format(n);
const lire = (t) => { const n = Number(String(t).replace(/[\s  ]/g, "").replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
const date = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "–");
const AUJOURDHUI = "2026-12-14";
const SEUIL = 30;
const jours = (d) => Math.round((new Date(AUJOURDHUI) - new Date(d)) / 86400000);
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const nomMois = (m) => { const t = MOIS[Number(m.slice(5, 7)) - 1]; return `${t[0].toUpperCase()}${t.slice(1)} ${m.slice(0, 4)}`; };
const DEVISES = ["TND", "EUR", "USD"];
const SOCIETE = "Huilerie Ben Ammar";

let n = 0;
const c = (banque, num, emis, benef, motif, m, devise, debite, dateDebit) => ({ id: `c${++n}`, banque, num, emis, benef, motif, montant: m, devise, debite, dateDebit });
const CHEQUES = [
  c("BIAT", "4001001", "2026-10-28", "Ciments du Nord", "Facture F-8810", 18250, "TND", true, "2026-11-03"),
  c("BIAT", "4001002", "2026-11-02", "STEG", "Électricité octobre", 2140.6, "TND", true, "2026-11-06"),
  c("BIAT", "4001003", "2026-11-05", "Transports Gharbi", "Transport des olives", 3120, "TND", false, null),
  c("BIAT", "4001004", "2026-11-10", "Emballages Médina", "Bidons 5 L", 6480, "TND", false, null),
  c("BIAT", "4001005", "2026-11-21", "SONEDE", "Eau novembre", 412.35, "TND", true, "2026-11-26"),
  c("BIAT", "4001006", "2026-12-01", "Sables du Sud", "Facture S-2231", 4300, "TND", false, null),
  c("BIAT", "4001007", "2026-12-08", "CNSS", "Cotisations 3e trimestre", 9875.4, "TND", false, null),
  c("BIAT", "4001008", "2026-12-12", "Garage Ennour", "Entretien du camion", 760, "TND", false, null),
  c("ZITOUNA", "7700541", "2026-10-15", "Moulin Ben Salah", "Trituration", 12600, "TND", true, "2026-10-22"),
  c("ZITOUNA", "7700542", "2026-11-18", "Huiles & Co", "Avance sur commande", 15000, "TND", true, "2026-11-25"),
  c("ZITOUNA", "7700543", "2026-12-03", "Recette des finances", "Acompte IS", 7212, "TND", false, null),
  c("ZITOUNA", "7700544", "2026-12-10", "Imprimerie Wafa", "Étiquettes", 1335.5, "TND", false, null),
  c("ATTIJARI", "0912870", "2026-11-04", "Oliva Iberica SL", "Bouchons doseurs", 1200, "EUR", false, null),
  c("ATTIJARI", "0912871", "2026-11-30", "Vetro Italia", "Bouteilles 75 cl", 4860, "EUR", true, "2026-12-09"),
];
const AUTRES_SOCIETES = [
  { nom: "Fruits du Sud SARL", aDebiter: 3, reste: [["TND", 8940]], attente: 0, nb: 21 },
  { nom: "Oliva Iberica Tunisie", aDebiter: 1, reste: [["EUR", 1200]], attente: 1, nb: 4 },
  { nom: "Carthage Distribution", aDebiter: 0, reste: [], attente: 0, nb: 37 },
  { nom: "Boulangerie El Amen", aDebiter: 0, reste: [], attente: 0, nb: 0 },
];

const totauxDevise = (ls) => DEVISES.flatMap((d) => {
  const du = ls.filter((x) => x.devise === d);
  if (!du.length) return [];
  const emis = r3(du.reduce((s, x) => s + x.montant, 0));
  const debite = r3(du.filter((x) => x.debite).reduce((s, x) => s + x.montant, 0));
  return [{ devise: d, nb: du.length, emis, debite, reste: r3(emis - debite) }];
});
const enAttente = (x) => !x.debite && jours(x.emis) > SEUIL;

/* ---------------------------------------------------------------- État commun (cabinet) */
function useSouche() {
  const [liste, setListe] = useState(CHEQUES);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState(null);
  const [banque, setBanque] = useState(null);
  const [edition, setEdition] = useState(null);
  const [aSupprimer, setASupprimer] = useState(null);
  const [importer, setImporter] = useState(false);
  const [dire, annonce] = useAnnonce();
  const maj = (id, patch) => setListe((ls) => ls.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const debiter = (x, le = AUJOURDHUI) => {
    maj(x.id, { debite: !x.debite, dateDebit: x.debite ? null : le });
    dire(x.debite ? `Chèque ${x.num} remis à débiter` : `Chèque ${x.num} débité le ${date(le)}`, () => maj(x.id, { debite: x.debite, dateDebit: x.dateDebit }));
  };
  const nouveau = (base = {}) => {
    const x = { ...c(base.banque ?? "", "", AUJOURDHUI, "", "", 0, "TND", false, null), neuf: true, ...base };
    setListe((ls) => [...ls, x]);
    setEdition(x.id);
  };
  const enregistrer = (x) => {
    maj(x.id, { ...x, neuf: false });
    setEdition(null);
    dire(`Chèque ${x.num} enregistré, ${montant(x.montant)} ${x.devise}`);
  };
  const annulerEdition = (x) => {
    if (x.neuf) setListe((ls) => ls.filter((y) => y.id !== x.id));
    setEdition(null);
  };
  const supprimer = (x) => (setListe((ls) => ls.filter((y) => y.id !== x.id)), dire(`Chèque ${x.num} supprimé de la souche`));
  const cherche = (x) => !q.trim() || sansAccents(`${x.banque} ${x.num} ${x.benef} ${x.motif}`).includes(sansAccents(q.trim()));
  const garde = (x) => x.neuf || ((!banque || x.banque === banque) && (filtre !== "adebiter" || !x.debite) && (filtre !== "attente" || enAttente(x)) && cherche(x));
  const aDebiter = liste.filter((x) => !x.debite && !x.neuf);
  const banques = [...new Set(liste.map((x) => x.banque).filter(Boolean))].sort();
  return { liste, q, setQ, filtre, setFiltre, banque, setBanque, banques, edition, setEdition, aSupprimer, setASupprimer, importer, setImporter, dire, annonce, debiter, nouveau, enregistrer, annulerEdition, supprimer, garde, aDebiter };
}

/* ---------------------------------------------------------------- Pièces communes (cabinet) */
function EnteteSouche({ s, phrase }) {
  const f = (k) => () => s.setFiltre(s.filtre === k ? null : k);
  const restes = totauxDevise(s.aDebiter);
  const attente = s.liste.filter(enAttente).length;
  return (
    <Entete
      surtitre={`${SOCIETE}, chèques émis`}
      titre="Souche de chèques"
      phrase={phrase}
      totaux={[
        { n: s.aDebiter.length, lib: s.aDebiter.length > 1 ? "chèques à débiter" : "chèque à débiter", actif: s.filtre === "adebiter", onClick: f("adebiter") },
        ...restes.map((t) => ({ n: montant(t.reste), lib: `${t.devise} pas encore débités` })),
        { n: attente, lib: `émis il y a plus de ${SEUIL} jours`, alerte: attente > 0, actif: s.filtre === "attente", onClick: f("attente") },
      ]}
      outils={
        <>
          <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher un chèque</span>
            <input type="search" value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder="N°, bénéficiaire, motif, banque" />
          </label>
          <div className="q-choix is-sombre" role="group" aria-label="Banque">
            <button type="button" aria-pressed={!s.banque} onClick={() => s.setBanque(null)}>Toutes les banques</button>
            {s.banques.map((b) => <button key={b} type="button" aria-pressed={s.banque === b} onClick={() => s.setBanque(s.banque === b ? null : b)}>{b}</button>)}
          </div>
        </>
      }
      actions={
        <>
          <button type="button" className="lc-b" onClick={() => s.setImporter(true)}><Upload aria-hidden="true" />Importer</button>
          <Menu libelle="Exporter la souche" texte="Exporter" icone={Download} sombre items={[
            { lib: "Excel, avec le gabarit du cabinet", icone: FileSpreadsheet, onClick: () => s.dire(`Souche_cheques_${SOCIETE.replace(/ /g, "_")}.xlsx : ce qui est affiché`) },
            { lib: "PDF", icone: FileText, onClick: () => s.dire("PDF de la souche : ce qui est affiché, filtres compris") },
            { lib: "Imprimer", icone: Printer, onClick: () => s.dire("Impression de la souche") },
          ]} />
          <button type="button" className="lc-b is-plein" onClick={() => s.nouveau({ banque: s.banque ?? "" })}><Plus aria-hidden="true" />Nouveau chèque</button>
        </>
      }
    />
  );
}

/** Le tampon d'un chèque : débité (vert), à débiter (ambre) ou en attente au-delà de 30 jours (rouge). Cliqué, il débite aujourd'hui. */
function Tampon({ s, x }) {
  const j = jours(x.emis);
  const texte = x.debite ? `Débité le ${date(x.dateDebit).slice(0, 5)}` : enAttente(x) ? `À débiter, ${j} j` : "À débiter";
  return (
    <button type="button" className={`so-tampon ${x.debite ? "is-vert" : enAttente(x) ? "is-rouge" : "is-ambre"}`} aria-pressed={x.debite}
      aria-label={`Chèque ${x.num} : ${texte}. ${x.debite ? "Remettre à débiter" : "Marquer débité aujourd'hui"}`} onClick={() => s.debiter(x)}>
      {x.debite && <Check aria-hidden="true" />}{texte}
    </button>
  );
}

/** La saisie d'un chèque, ouverte à sa place. */
function Saisie({ s, x }) {
  const [b, setB] = useState({ ...x, montantTexte: x.montant ? montant(x.montant) : "" });
  const [erreur, setErreur] = useState(null);
  const ch = (k) => (e) => setB((v) => ({ ...v, [k]: e.target.value }));
  const valider = () => {
    const m = lire(b.montantTexte);
    if (!b.num.trim()) return setErreur({ num: "Le n° du chèque est obligatoire." });
    if (!(m > 0)) return setErreur({ montant: "Saisissez le montant, par exemple 1 250,500." });
    if (s.liste.some((y) => y.id !== b.id && y.banque.toLowerCase() === b.banque.toLowerCase() && y.num === b.num.trim())) return setErreur({ num: `Le chèque n° ${b.num} existe déjà pour ${b.banque || "cette banque"}.` });
    const { montantTexte, ...reste } = b;
    s.enregistrer({ ...reste, num: b.num.trim(), montant: m });
  };
  return (
    <form className="so-saisie" aria-label={x.neuf ? "Nouveau chèque" : `Modifier le chèque ${x.num}`} onSubmit={(e) => (e.preventDefault(), valider())}>
      <div className="so-saisie__grille">
        <Champ lib="Banque"><input list="so-banques" value={b.banque} onChange={ch("banque")} placeholder="ex. BIAT" /></Champ>
        <Champ lib="N° du chèque" erreur={erreur?.num}><input value={b.num} onChange={ch("num")} autoFocus inputMode="numeric" /></Champ>
        <Champ lib="Émis le"><input type="date" value={b.emis} onChange={ch("emis")} /></Champ>
        <Champ lib="Bénéficiaire"><input value={b.benef} onChange={ch("benef")} /></Champ>
        <Champ lib="Motif" large><input value={b.motif} onChange={ch("motif")} placeholder="Facture, objet du paiement" /></Champ>
        <Champ lib="Montant" erreur={erreur?.montant}><input className="is-n" value={b.montantTexte} onChange={ch("montantTexte")} inputMode="decimal" /></Champ>
        <div className="q-champ"><span>Devise</span>
          <div className="q-choix" role="group" aria-label="Devise">{DEVISES.map((d) => <button key={d} type="button" aria-pressed={b.devise === d} onClick={() => setB((v) => ({ ...v, devise: d }))}>{d}</button>)}</div>
        </div>
        <div className="q-champ"><span>Débit sur le compte</span>
          <div className="q-choix" role="group" aria-label="Débit">
            <button type="button" aria-pressed={!b.debite} onClick={() => setB((v) => ({ ...v, debite: false, dateDebit: null }))}>Pas encore</button>
            <button type="button" aria-pressed={b.debite} onClick={() => setB((v) => ({ ...v, debite: true, dateDebit: v.dateDebit ?? AUJOURDHUI }))}>Débité</button>
          </div>
        </div>
        {b.debite && <Champ lib="Débité le"><input type="date" value={b.dateDebit ?? ""} onChange={ch("dateDebit")} /></Champ>}
      </div>
      <datalist id="so-banques">{s.banques.map((v) => <option key={v} value={v} />)}</datalist>
      <footer>
        <button type="button" className="q-b" onClick={() => s.annulerEdition(x)}>Annuler</button>
        <button type="submit" className="q-b is-plein"><Check aria-hidden="true" />{x.neuf ? "Ajouter le chèque" : "Enregistrer"}</button>
      </footer>
    </form>
  );
}

const gestes = (s, x) => [
  { lib: "Modifier le chèque", icone: Pencil, onClick: () => s.setEdition(x.id) },
  { lib: "Supprimer le chèque", icone: Trash2, rouge: true, onClick: () => s.setASupprimer(x) },
];

function Cartes({ s }) {
  const x = s.aSupprimer;
  return (
    <>
      {x && <Confirmer titre={`Supprimer le chèque ${x.num} ?`} texte={`Le chèque de ${montant(x.montant)} ${x.devise} à ${x.benef || "un bénéficiaire non renseigné"} disparaît de la souche de ${SOCIETE}.`} action="Supprimer" onFermer={() => s.setASupprimer(null)} onOui={() => s.supprimer(x)} />}
      {s.importer && <Import s={s} />}
    </>
  );
}

/** L'import : le fichier choisi, puis ce qui sera ajouté (et ce qui sera ignoré, déjà dans la souche). */
function Import({ s }) {
  const [lu, setLu] = useState(false);
  const lignes = [
    { banque: "BIAT", num: "4001009", emis: "2026-12-13", benef: "Ste Ennakl", motif: "Pièces", montant: 980, devise: "TND", doublon: false },
    { banque: "BIAT", num: "4001010", emis: "2026-12-13", benef: "Tunisie Telecom", motif: "Téléphone", montant: 214.2, devise: "TND", doublon: false },
    { banque: "BIAT", num: "4001008", emis: "2026-12-12", benef: "Garage Ennour", motif: "Entretien du camion", montant: 760, devise: "TND", doublon: true },
  ];
  const nouveaux = lignes.filter((l) => !l.doublon);
  return (
    <Carte titre="Importer des chèques" sous="Modèle du cabinet : Banque, N° de chèque, Date d'émission, Bénéficiaire, Motif, Montant, Débité (Oui/Non), Date de débit, Devise (TND si absente)." onFermer={() => s.setImporter(false)} large
      pied={<>
        <button type="button" className="q-b" onClick={() => s.setImporter(false)}>Annuler</button>
        <button type="button" className="q-b is-plein" disabled={!lu} onClick={() => (s.setImporter(false), s.dire(`${nouveaux.length} chèques importés, 1 déjà dans la souche ignoré`))}><Upload aria-hidden="true" />Importer {lu ? `${nouveaux.length} chèques` : ""}</button>
      </>}>
      {!lu ? (
        <button type="button" className="q-depot" onClick={() => setLu(true)}><Upload aria-hidden="true" /><b>Choisir un fichier</b><span>.xlsx, .xls ou .csv</span></button>
      ) : (
        <>
          <p className="so-import__nom"><FileSpreadsheet aria-hidden="true" /><b>souche_decembre.xlsx</b> : {lignes.length} chèques lus, {nouveaux.length} nouveaux.</p>
          <table className="q-table so-import">
            <thead><tr><th>Banque</th><th>N°</th><th>Émis le</th><th>Bénéficiaire</th><th className="is-n">Montant</th><th /></tr></thead>
            <tbody>{lignes.map((l) => (
              <tr key={l.num} className={l.doublon ? "is-doublon" : ""}>
                <td>{l.banque}</td><td className="so-num">{l.num}</td><td>{date(l.emis)}</td><td>{l.benef}</td><td className="is-n">{montant(l.montant)} {l.devise}</td>
                <td>{l.doublon ? <span className="q-ton is-gris">Déjà dans la souche, ignoré</span> : <span className="q-ton is-vert">Nouveau</span>}</td>
              </tr>
            ))}</tbody>
          </table>
        </>
      )}
    </Carte>
  );
}

/** Entrée du module (/souche-cheques) : les sociétés, ce qui reste à débiter chez chacune. Lu en une seule synthèse côté serveur. */
function Societes({ onOuvrir, s }) {
  const restes = totauxDevise(s.aDebiter);
  const lignes = [{ nom: SOCIETE, aDebiter: s.aDebiter.length, reste: restes.map((t) => [t.devise, t.reste]), attente: s.liste.filter(enAttente).length, nb: s.liste.length, ici: true }, ...AUTRES_SOCIETES];
  return (
    <main className="q-page">
      <Coin />
      <Entete surtitre="Cabinet, chèques émis par les clients" titre="Souches de chèques" phrase="Pour chaque société, ce que la banque n'a pas encore débité. Une société s'ouvre sur sa souche."
        totaux={[{ n: lignes.reduce((t, l) => t + l.aDebiter, 0), lib: "chèques à débiter" }, { n: lignes.reduce((t, l) => t + l.attente, 0), lib: `en attente depuis plus de ${SEUIL} jours`, alerte: true }]}
        outils={<label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher une société</span><input type="search" placeholder="Société, code, RNE" /></label>} />
      <ol className="so-societes">
        {lignes.map((l) => (
          <li key={l.nom}>
            <button type="button" onClick={() => l.ici && onOuvrir()} aria-disabled={!l.ici}>
              <b>{l.nom}</b>
              <small>{l.nb ? `${l.nb} chèques dans la souche` : "Aucun chèque saisi"}</small>
              <span className="so-societes__reste">{l.reste.length ? l.reste.map(([d, m]) => <span key={d}>{montant(m)} <small>{d}</small></span>) : <span className="is-doux">{l.nb ? "Tout est débité" : "–"}</span>}</span>
              <span>{l.attente > 0 ? <span className="q-ton is-rouge">{l.attente} en attente</span> : l.aDebiter > 0 ? <span className="q-ton is-ambre">{l.aDebiter} à débiter</span> : null}</span>
            </button>
          </li>
        ))}
      </ol>
      {s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 1. Les carnets */
function Talon({ s, x }) {
  if (s.edition === x.id) return <li className="so-talon is-edition"><Saisie s={s} x={x} /></li>;
  return (
    <li className={`so-talon ${x.debite ? "is-debite" : ""}`}>
      <span className="so-talon__num">{x.num}</span>
      <span className="so-talon__date">{date(x.emis)}</span>
      <span className="so-talon__qui"><b>{x.benef}</b><small>{x.motif}</small></span>
      <b className="so-talon__mt">{montant(x.montant)} <small>{x.devise}</small></b>
      <Tampon s={s} x={x} />
      <Menu libelle={`Gestes pour le chèque ${x.num}`} items={gestes(s, x)} />
    </li>
  );
}

function Carnets() {
  const s = useSouche();
  const [liste, setListe] = useState(false);
  if (liste) return <Societes s={s} onOuvrir={() => setListe(false)} />;
  const visibles = s.liste.filter(s.garde);
  const banques = [...new Set(visibles.map((x) => x.banque))].sort();
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Sociétés", onClick: () => setListe(true) }} />
      <EnteteSouche s={s} phrase="Un carnet par banque, les chèques dans l'ordre de la souche. Le tampon d'un talon le marque débité d'un geste." />
      {banques.length === 0 && <p className="q-vide so-vide">Aucun chèque ne répond. « Toutes les banques » et un nouveau clic sur le total actif remettent la souche entière.</p>}
      <div className="so-carnets">
        {banques.map((b) => {
          const du = visibles.filter((x) => x.banque === b).sort((u, v) => (u.neuf ? 1 : v.neuf ? -1 : u.num.localeCompare(v.num)));
          const tout = s.liste.filter((x) => x.banque === b && !x.neuf);
          const restes = totauxDevise(tout.filter((x) => !x.debite));
          const nums = tout.map((x) => x.num).sort();
          return (
            <section key={b || "sans"} className="so-carnet" aria-label={`Carnet ${b || "sans banque"}`}>
              <header className="so-carnet__couv">
                <div><h2>{b || "Sans banque"}</h2><small>n° {nums[0]} à {nums[nums.length - 1]}, {tout.length} chèques</small></div>
                <p>{restes.length ? restes.map((t) => <span key={t.devise}><b>{montant(t.reste)}</b> {t.devise} à débiter</span>) : <span><Check aria-hidden="true" /> Tout est débité</span>}</p>
              </header>
              <ol className="so-talons">{du.map((x) => <Talon key={x.id} s={s} x={x} />)}</ol>
              <button type="button" className="so-ajout" onClick={() => s.nouveau({ banque: b })}><Plus aria-hidden="true" />Chèque suivant sur {b}</button>
            </section>
          );
        })}
      </div>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Le pointage */
function LignePointage({ s, x, ouvert, onOuvrir }) {
  const [le, setLe] = useState(AUJOURDHUI);
  if (s.edition === x.id) return <li className="so-pt is-edition"><Saisie s={s} x={x} /></li>;
  return (
    <li className={`so-pt ${ouvert ? "is-ouvert" : ""} ${enAttente(x) ? "is-attente" : ""}`}>
      <div className="so-pt__tete">
        <span className="so-pt__age">{x.debite ? date(x.dateDebit).slice(0, 5) : <>{jours(x.emis)}<small> j</small></>}</span>
        <h3><button type="button" aria-expanded={ouvert} onClick={onOuvrir}>{x.benef}</button></h3>
        <small className="so-pt__objet">{x.banque} n° {x.num}, émis le {date(x.emis)}{x.motif ? `, ${x.motif}` : ""}</small>
        <b className="so-pt__mt">{montant(x.montant)} <small>{x.devise}</small></b>
        {x.debite ? <Tampon s={s} x={x} /> : <button type="button" className="q-b is-plein so-pt__geste" onClick={() => s.debiter(x, le)}><Stamp aria-hidden="true" />Débité</button>}
        <ChevronDown className="so-fleche" aria-hidden="true" />
      </div>
      {ouvert && (
        <div className="so-pt__corps">
          {!x.debite && <Champ lib="Date du débit sur le relevé" aide="Aujourd'hui par défaut : le bouton « Débité » reprend cette date."><input type="date" value={le} onChange={(e) => setLe(e.target.value)} /></Champ>}
          <div className="so-gestes">
            <button type="button" className="q-b" onClick={() => s.setEdition(x.id)}><Pencil aria-hidden="true" />Modifier</button>
            <button type="button" className="q-b" onClick={() => s.setASupprimer(x)}><Trash2 aria-hidden="true" />Supprimer</button>
          </div>
        </div>
      )}
    </li>
  );
}

function Pointage() {
  const s = useSouche();
  const [liste, setListe] = useState(false);
  const [ouvert, setOuvert] = useState(null);
  const [voirDebites, setVoirDebites] = useState(false);
  if (liste) return <Societes s={s} onOuvrir={() => setListe(false)} />;
  const visibles = s.liste.filter(s.garde);
  const neufs = visibles.filter((x) => x.neuf);
  const aDebiter = visibles.filter((x) => !x.debite && !x.neuf).sort((u, v) => u.emis.localeCompare(v.emis));
  const debites = visibles.filter((x) => x.debite && !x.neuf).sort((u, v) => v.dateDebit.localeCompare(u.dateDebit));
  const ligne = (x) => <LignePointage key={x.id} s={s} x={x} ouvert={ouvert === x.id} onOuvrir={() => setOuvert(ouvert === x.id ? null : x.id)} />;
  const parBanque = s.banques.map((b) => ({ b, t: totauxDevise(s.aDebiter.filter((x) => x.banque === b)) })).filter((r) => r.t.length);
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Sociétés", onClick: () => setListe(true) }} />
      <EnteteSouche s={s} phrase="Relevé en main : ce que la banque n'a pas encore débité attend en tête, le plus ancien d'abord. « Débité » le range d'un geste." />
      <p className="so-banques">
        {parBanque.map(({ b, t }) => <button key={b} type="button" aria-pressed={s.banque === b} onClick={() => s.setBanque(s.banque === b ? null : b)}><b>{b}</b>{t.map((v) => <span key={v.devise}>{montant(v.reste)} {v.devise}</span>)}</button>)}
      </p>
      {neufs.length > 0 && <ol className="so-pile-liste">{neufs.map(ligne)}</ol>}
      <section className="so-pile" aria-labelledby="so-adebiter">
        <h2 id="so-adebiter">À débiter <small>{aDebiter.length} chèque{aDebiter.length > 1 ? "s" : ""}, le plus ancien en tête</small></h2>
        {aDebiter.length ? <ol className="so-pile-liste">{aDebiter.map(ligne)}</ol> : <p className="q-vide so-vide is-clair"><Check aria-hidden="true" /> La banque a débité chaque chèque de la souche.</p>}
      </section>
      <section className="so-pile is-faits" aria-labelledby="so-debites">
        <h2 id="so-debites">
          <button type="button" aria-expanded={voirDebites} onClick={() => setVoirDebites((v) => !v)}>Déjà débités <small>{debites.length} chèques</small><ChevronDown className="so-fleche" aria-hidden="true" /></button>
        </h2>
        {voirDebites && <ol className="so-pile-liste">{debites.map(ligne)}</ol>}
      </section>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 3. Le registre */
function Registre() {
  const s = useSouche();
  const [liste, setListe] = useState(false);
  if (liste) return <Societes s={s} onOuvrir={() => setListe(false)} />;
  const visibles = s.liste.filter(s.garde).sort((u, v) => v.emis.localeCompare(u.emis) || v.num.localeCompare(u.num));
  const mois = [...new Set(visibles.map((x) => x.emis.slice(0, 7)))];
  const parBanque = s.banques.flatMap((b) => totauxDevise(s.liste.filter((x) => x.banque === b && !x.neuf)).map((t) => ({ b, ...t })));
  return (
    <main className="q-page">
      <Coin retour={{ lib: "Sociétés", onClick: () => setListe(true) }} />
      <EnteteSouche s={s} phrase="La souche entière, mois par mois, comme on la reporte. Une ligne se corrige sur place ; le reste à débiter par banque est en tête." />
      <section className="so-feuille so-banque-table" aria-label="Reste à débiter par banque">
        <table className="q-table">
          <thead><tr><th>Banque</th><th>Devise</th><th className="is-n">Émis</th><th className="is-n">Débité</th><th className="is-n">Reste à débiter</th></tr></thead>
          <tbody>{parBanque.map((r) => (
            <tr key={r.b + r.devise}><th scope="row">{r.b}</th><td>{r.devise}</td><td className="is-n">{montant(r.emis)}</td><td className="is-n">{montant(r.debite)}</td><td className={`is-n so-reste ${r.reste > 0 ? "" : "is-nul"}`}>{montant(r.reste)}</td></tr>
          ))}</tbody>
        </table>
      </section>
      <section className="so-feuille" aria-label="Registre des chèques">
        <table className="q-table so-registre">
          <thead><tr><th>N°</th><th>Banque</th><th>Émis le</th><th>Bénéficiaire, motif</th><th className="is-n">Montant</th><th>Débit</th><th><span className="sr-only">Gestes</span></th></tr></thead>
          {visibles.filter((x) => x.neuf).map((x) => <tbody key={x.id}><tr className="so-edition"><td colSpan={7}><Saisie s={s} x={x} /></td></tr></tbody>)}
          {mois.map((m) => {
            const du = visibles.filter((x) => !x.neuf && x.emis.startsWith(m));
            if (!du.length) return null;
            return (
              <tbody key={m}>
                <tr className="so-mois"><th colSpan={7}>{nomMois(m)} <small>{du.length} chèques{totauxDevise(du).map((t) => `, ${montant(t.emis)} ${t.devise}`).join("")}</small></th></tr>
                {du.map((x) => s.edition === x.id ? (
                  <tr key={x.id} className="so-edition"><td colSpan={7}><Saisie s={s} x={x} /></td></tr>
                ) : (
                  <tr key={x.id} className={enAttente(x) ? "is-attente" : ""}>
                    <th scope="row" className="so-num">{x.num}</th>
                    <td>{x.banque}</td>
                    <td>{date(x.emis)}</td>
                    <td><b>{x.benef}</b> <small className="q-doux">{x.motif}</small></td>
                    <td className="is-n"><b>{montant(x.montant)}</b> <small className="q-doux">{x.devise}</small></td>
                    <td>{x.debite ? <span className="so-debit"><Check aria-hidden="true" />{date(x.dateDebit)}</span> : <button type="button" className={`so-marquer ${enAttente(x) ? "is-rouge" : ""}`} onClick={() => s.debiter(x)}>{enAttente(x) ? `${jours(x.emis)} j, marquer débité` : "Marquer débité"}</button>}</td>
                    <td><Menu libelle={`Gestes pour le chèque ${x.num}`} items={gestes(s, x)} /></td>
                  </tr>
                ))}
              </tbody>
            );
          })}
        </table>
        <footer className="so-feuille__pied">
          <small>{visibles.filter((x) => !x.neuf).length} chèques affichés. Les exports reprennent ce qui est affiché, filtres compris.</small>
          <button type="button" className="q-b" onClick={() => s.nouveau({ banque: s.banque ?? "" })}><Plus aria-hidden="true" />Ajouter un chèque</button>
        </footer>
      </section>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Côté client : « Ma souche » */
const vide = (num, banque) => ({ id: `l${++n}`, num, banque, date: "", benef: "", motif: "", montant: "", obs: "" });
const plein = (num, banque, d, benef, motif, m, obs = "") => ({ id: `l${++n}`, num, banque, date: d, benef, motif, montant: montant(m), obs });
const PERIODES = [
  { id: "dec", periode: "Décembre 2026", statut: "brouillon", motif: "", lignes: [
    plein("4001009", "BIAT", "2026-12-13", "Ste Ennakl", "Pièces du camion", 980),
    plein("4001010", "BIAT", "2026-12-13", "Tunisie Telecom", "Téléphone novembre", 214.2),
    vide("4001011", "BIAT"), vide("4001012", "BIAT"), vide("4001013", "BIAT"), vide("4001014", "BIAT"),
  ] },
  { id: "nov", periode: "Novembre 2026", statut: "a_corriger", motif: "Il manque le bénéficiaire du chèque 4001004, et le montant du 4001003 ne correspond pas au relevé (3 120,000 TND).", lignes: [
    plein("4001002", "BIAT", "2026-11-02", "STEG", "Électricité octobre", 2140.6),
    plein("4001003", "BIAT", "2026-11-05", "Transports Gharbi", "Transport des olives", 3210),
    { ...plein("4001004", "BIAT", "2026-11-10", "", "Bidons 5 L", 6480) },
    plein("4001005", "BIAT", "2026-11-21", "SONEDE", "Eau novembre", 412.35),
  ] },
  { id: "oct", periode: "Octobre 2026", statut: "valide", motif: "", lignes: [plein("4001001", "BIAT", "2026-10-28", "Ciments du Nord", "Facture F-8810", 18250)] },
];
const STATUT = {
  brouillon: { lib: "En cours de saisie", ton: "is-ambre", aide: "Remplissez les chèques puis transférez la souche au cabinet ; elle s'enregistre avant l'envoi." },
  a_corriger: { lib: "Renvoyée par le cabinet", ton: "is-rouge", aide: "Corrigez ce que le cabinet demande, puis transférez à nouveau." },
  transmis: { lib: "Transférée au cabinet", ton: "is-bleu", aide: "Le cabinet l'examine : elle ne se modifie plus tant qu'il ne l'a pas validée ou renvoyée." },
  valide: { lib: "Validée par le cabinet", ton: "is-vert", aide: "Lecture seule." },
};
const complet = (l) => l.date && l.benef && lire(l.montant) > 0;

function useMaSouche() {
  const [periodes, setPeriodes] = useState(PERIODES);
  const [choisie, setChoisie] = useState("dec");
  const [plage, setPlage] = useState(false);
  const [transfert, setTransfert] = useState(false);
  const [dire, annonce] = useAnnonce();
  const p = periodes.find((x) => x.id === choisie);
  const ouverte = p.statut === "brouillon" || p.statut === "a_corriger";
  const majP = (patch) => setPeriodes((ps) => ps.map((x) => (x.id === choisie ? { ...x, ...patch } : x)));
  const majL = (id, patch) => majP({ lignes: p.lignes.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const ajouterPlage = (du, au, banque) => {
    const a = Number(du), b = Number(au);
    const deja = new Set(p.lignes.map((l) => `${l.banque}|${l.num}`));
    const neufs = [];
    for (let i = a; i <= b; i++) { const num = String(i).padStart(du.length, "0"); if (!deja.has(`${banque}|${num}`)) neufs.push(vide(num, banque)); }
    majP({ lignes: [...p.lignes, ...neufs] });
    setPlage(false);
    dire(`${neufs.length} chèques ajoutés à la souche, du n° ${du} au n° ${au}`);
  };
  const manque = p.lignes.filter((l) => !complet(l));
  const transferer = () => (majP({ statut: "transmis", motif: "" }), setTransfert(false), dire(`Souche de ${p.periode} transférée au cabinet`));
  const total = r3(p.lignes.reduce((t, l) => t + (lire(l.montant) || 0), 0));
  return { periodes, choisie, setChoisie, p, ouverte, majL, plage, setPlage, ajouterPlage, transfert, setTransfert, transferer, manque, total, dire, annonce };
}

function EnteteClient({ m, phrase }) {
  const remplis = m.p.lignes.filter(complet).length;
  return (
    <Entete surtitre="Votre espace, Huilerie Ben Ammar" titre="Ma souche de chèques" phrase={phrase}
      totaux={[
        { n: m.p.lignes.length, lib: `chèques dans la souche de ${m.p.periode.toLowerCase()}` },
        { n: remplis, lib: remplis > 1 ? "remplis" : "rempli" },
        { n: montant(m.total), lib: "TND émis" },
      ]}
      outils={
        <div className="q-choix is-sombre" role="group" aria-label="Période">
          {m.periodes.map((x) => <button key={x.id} type="button" aria-pressed={m.choisie === x.id} onClick={() => m.setChoisie(x.id)}>{x.periode}</button>)}
        </div>
      }
      actions={m.ouverte && <button type="button" className="lc-b" onClick={() => m.setPlage(true)}><Plus aria-hidden="true" />Ajouter des n° de chèque</button>} />
  );
}

/** Où en est la souche, ce que le cabinet a demandé, et le seul geste qui compte : transférer. */
function Circuit({ m }) {
  const st = STATUT[m.p.statut];
  return (
    <section className={`so-circuit ${m.p.statut === "a_corriger" ? "is-renvoi" : ""}`} aria-label="Transfert au cabinet">
      <div>
        <span className={`q-ton ${st.ton}`}>{!m.ouverte && <Lock aria-hidden="true" />}{st.lib}</span>
        <p>{st.aide}</p>
        {m.p.statut === "a_corriger" && m.p.motif && <blockquote>« {m.p.motif} »</blockquote>}
      </div>
      {m.ouverte && <button type="button" className="q-b is-plein" onClick={() => (m.manque.length ? m.setTransfert(true) : m.transferer())}><Send aria-hidden="true" />Transférer au cabinet</button>}
    </section>
  );
}

function CartesClient({ m }) {
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [banque, setBanque] = useState(m.p.lignes[m.p.lignes.length - 1]?.banque ?? "");
  const nb = Number(au) - Number(du) + 1;
  const ok = /^\d+$/.test(du) && /^\d+$/.test(au) && nb > 0 && nb <= 200 && banque.trim();
  return (
    <>
      {m.plage && (
        <Carte titre="Ajouter des n° de chèque" sous="Du premier au dernier chèque de votre carnet : une ligne est créée par chèque, à remplir ensuite." onFermer={() => m.setPlage(false)}
          pied={<><button type="button" className="q-b" onClick={() => m.setPlage(false)}>Annuler</button><button type="button" className="q-b is-plein" disabled={!ok} onClick={() => m.ajouterPlage(du, au, banque.trim())}><Plus aria-hidden="true" />{ok ? `Ajouter ${nb} chèque${nb > 1 ? "s" : ""}` : "Ajouter"}</button></>}>
          <div className="so-plage">
            <Champ lib="Du n°"><input value={du} onChange={(e) => setDu(e.target.value)} inputMode="numeric" placeholder="ex. 4001015" autoFocus /></Champ>
            <Champ lib="Au n°"><input value={au} onChange={(e) => setAu(e.target.value)} inputMode="numeric" placeholder="ex. 4001025" /></Champ>
            <Champ lib="Banque" aide="La même pour tous ces chèques."><input value={banque} onChange={(e) => setBanque(e.target.value)} placeholder="ex. BIAT" /></Champ>
          </div>
        </Carte>
      )}
      {m.transfert && (
        <Carte titre="Transférer une souche incomplète ?" onFermer={() => m.setTransfert(false)}
          pied={<><button type="button" className="q-b" onClick={() => m.setTransfert(false)}>Continuer la saisie</button><button type="button" className="q-b is-plein" onClick={m.transferer}><Send aria-hidden="true" />Transférer quand même</button></>}>
          <p className="q-texte-carte">{m.manque.length} chèque{m.manque.length > 1 ? "s" : ""} sans date, bénéficiaire ou montant : n° {m.manque.map((l) => l.num).join(", ")}. Le cabinet les verra vides et pourra vous renvoyer la souche.</p>
        </Carte>
      )}
    </>
  );
}

/** Un chèque à remplir, ouvert à sa place. */
function Remplir({ m, l, onFini }) {
  const ch = (k) => (e) => m.majL(l.id, { [k]: e.target.value });
  return (
    <div className="so-remplir">
      <Champ lib="Émis le"><input type="date" value={l.date} onChange={ch("date")} autoFocus /></Champ>
      <Champ lib="Bénéficiaire"><input value={l.benef} onChange={ch("benef")} /></Champ>
      <Champ lib="Motif"><input value={l.motif} onChange={ch("motif")} placeholder="Facture, objet du paiement" /></Champ>
      <Champ lib="Montant (TND)"><input className="is-n" value={l.montant} onChange={ch("montant")} inputMode="decimal" onBlur={() => lire(l.montant) > 0 && m.majL(l.id, { montant: montant(lire(l.montant)) })} /></Champ>
      <Champ lib="Observations" large><input value={l.obs} onChange={ch("obs")} /></Champ>
      <button type="button" className="q-b is-plein" onClick={onFini}><Check aria-hidden="true" />Chèque suivant</button>
    </div>
  );
}

/* 1c. Mon carnet : les talons dans l'ordre, un talon s'ouvre pour être rempli. */
function CarnetClient() {
  const m = useMaSouche();
  const [ouvert, setOuvert] = useState(m.p.lignes.find((l) => !complet(l))?.id ?? null);
  const suivant = (l) => { const i = m.p.lignes.findIndex((x) => x.id === l.id); setOuvert(m.p.lignes.slice(i + 1).find((x) => !complet(x))?.id ?? null); };
  return (
    <main className="q-page">
      <Coin />
      <EnteteClient m={m} phrase="Votre carnet, talon par talon, dans l'ordre des n°. Un talon vide s'ouvre d'un clic ; « Chèque suivant » passe au talon d'après." />
      <Circuit m={m} />
      <section className="so-carnet" aria-label={`Souche de ${m.p.periode}`}>
        <header className="so-carnet__couv"><div><h2>{m.p.periode}</h2><small>{[...new Set(m.p.lignes.map((l) => l.banque))].join(", ")}</small></div><p><span><b>{montant(m.total)}</b> TND émis</span></p></header>
        <ol className="so-talons">
          {m.p.lignes.map((l) => {
            const est = ouvert === l.id && m.ouverte;
            return (
              <li key={l.id} className={`so-talon ${complet(l) ? "" : "is-vide"} ${est ? "is-edition" : ""}`}>
                <span className="so-talon__num">{l.num}</span>
                {est ? <Remplir m={m} l={l} onFini={() => suivant(l)} /> : (
                  <>
                    <span className="so-talon__date">{l.date ? date(l.date) : "–"}</span>
                    <span className="so-talon__qui"><b>{l.benef || (complet(l) ? "" : "À remplir")}</b><small>{l.motif}</small></span>
                    <b className={`so-talon__mt ${l.montant ? "" : "is-vide"}`}>{l.montant || "–"} {l.montant && <small>TND</small>}</b>
                    {m.ouverte ? <button type="button" className="q-b is-petit" aria-label={`Remplir le chèque ${l.num}`} onClick={() => setOuvert(l.id)}><Pencil aria-hidden="true" />{complet(l) ? "Modifier" : "Remplir"}</button> : <span />}
                  </>
                )}
              </li>
            );
          })}
        </ol>
        {m.ouverte && <button type="button" className="so-ajout" onClick={() => m.setPlage(true)}><Plus aria-hidden="true" />Ajouter des n° de chèque</button>}
      </section>
      <CartesClient m={m} />{m.annonce}
    </main>
  );
}

/* 2c. À remplir : ce qui manque d'abord, avec l'avancement ; les chèques remplis rangés dessous. */
function ARemplirClient() {
  const m = useMaSouche();
  const [ouvert, setOuvert] = useState(null);
  const [voir, setVoir] = useState(false);
  const aFaire = m.p.lignes.filter((l) => !complet(l));
  const faits = m.p.lignes.filter(complet);
  const pct = m.p.lignes.length ? Math.round((faits.length / m.p.lignes.length) * 100) : 0;
  const ligne = (l) => (
    <li key={l.id} className={`so-pt ${ouvert === l.id ? "is-ouvert" : ""}`}>
      <div className="so-pt__tete">
        <span className="so-pt__age so-num">{l.num.slice(-3)}</span>
        <h3><button type="button" aria-expanded={ouvert === l.id} disabled={!m.ouverte} onClick={() => setOuvert(ouvert === l.id ? null : l.id)}>{l.benef || `Chèque n° ${l.num}`}</button></h3>
        <small className="so-pt__objet">{l.banque} n° {l.num}{l.date ? `, émis le ${date(l.date)}` : ""}{l.motif ? `, ${l.motif}` : ""}</small>
        <b className={`so-pt__mt ${l.montant ? "" : "is-vide"}`}>{l.montant || "–"} {l.montant && <small>TND</small>}</b>
        {complet(l) ? <span className="q-ton is-vert"><Check aria-hidden="true" />Rempli</span> : <span className="q-ton is-ambre">Manque : {[!l.date && "date", !l.benef && "bénéficiaire", !(lire(l.montant) > 0) && "montant"].filter(Boolean).join(", ")}</span>}
        <ChevronDown className="so-fleche" aria-hidden="true" />
      </div>
      {ouvert === l.id && m.ouverte && <div className="so-pt__corps"><Remplir m={m} l={l} onFini={() => setOuvert(aFaire.find((x) => x.id !== l.id && !complet(x))?.id ?? null)} /></div>}
    </li>
  );
  return (
    <main className="q-page">
      <Coin />
      <EnteteClient m={m} phrase="Ce qui reste à remplir passe d'abord. Un chèque s'ouvre à sa place ; une fois complet, il rejoint les chèques remplis." />
      <div className="so-avance"><p><b>{faits.length}</b> sur {m.p.lignes.length} chèques remplis</p><div className="so-avance__barre" role="progressbar" aria-label="Chèques remplis" aria-valuemin={0} aria-valuemax={m.p.lignes.length} aria-valuenow={faits.length}><span style={{ width: `${pct}%` }} /></div></div>
      <Circuit m={m} />
      <section className="so-pile" aria-labelledby="so-afaire">
        <h2 id="so-afaire">À remplir <small>{aFaire.length} chèque{aFaire.length > 1 ? "s" : ""}</small></h2>
        {aFaire.length ? <ol className="so-pile-liste">{aFaire.map(ligne)}</ol> : <p className="q-vide so-vide is-clair"><Check aria-hidden="true" /> Chaque chèque est rempli : la souche peut partir au cabinet.</p>}
      </section>
      <section className="so-pile is-faits" aria-labelledby="so-faits">
        <h2 id="so-faits"><button type="button" aria-expanded={voir} onClick={() => setVoir((v) => !v)}>Remplis <small>{faits.length} chèques</small><ChevronDown className="so-fleche" aria-hidden="true" /></button></h2>
        {voir && <ol className="so-pile-liste">{faits.map(ligne)}</ol>}
      </section>
      <CartesClient m={m} />{m.annonce}
    </main>
  );
}

/* 3c. La feuille : chaque case se remplit directement, comme un tableur ; Entrée descend d'une ligne. */
function FeuilleClient() {
  const m = useMaSouche();
  const cols = [["date", "Émis le", "date"], ["benef", "Bénéficiaire"], ["motif", "Motif"], ["montant", "Montant (TND)", "n"], ["obs", "Observations"]];
  const bas = (e, i, k) => { if (e.key === "Enter") { e.preventDefault(); document.getElementById(`so-c-${i + 1}-${k}`)?.focus(); } };
  return (
    <main className="q-page">
      <Coin />
      <EnteteClient m={m} phrase="La souche comme une feuille : chaque case se remplit directement, Entrée passe à la ligne d'en dessous. Tout s'enregistre au fil de la saisie." />
      <Circuit m={m} />
      <section className="so-feuille" aria-label={`Souche de ${m.p.periode}`}>
        <table className="q-table so-tableur">
          <thead><tr><th>N°</th><th>Banque</th>{cols.map(([k, lib, t]) => <th key={k} className={t === "n" ? "is-n" : ""}>{lib}</th>)}</tr></thead>
          <tbody>{m.p.lignes.map((l, i) => (
            <tr key={l.id} className={complet(l) ? "" : "is-vide"}>
              <th scope="row" className="so-num">{l.num}</th>
              <td>{l.banque}</td>
              {cols.map(([k, lib, t]) => (
                <td key={k}>{m.ouverte ? (
                  <input id={`so-c-${i}-${k}`} aria-label={`${lib}, chèque ${l.num}`} type={t === "date" ? "date" : "text"} className={t === "n" ? "is-n" : ""} value={l[k]} inputMode={t === "n" ? "decimal" : undefined}
                    onChange={(e) => m.majL(l.id, { [k]: e.target.value })} onKeyDown={(e) => bas(e, i, k)} onBlur={() => t === "n" && lire(l.montant) > 0 && m.majL(l.id, { montant: montant(lire(l.montant)) })} />
                ) : <span className={t === "n" ? "so-lu is-n" : "so-lu"}>{t === "date" ? date(l[k]) : l[k] || "–"}</span>}</td>
              ))}
            </tr>
          ))}</tbody>
          <tfoot><tr><th colSpan={5}>Total de la souche</th><td className="is-n"><b>{montant(m.total)}</b></td><td /></tr></tfoot>
        </table>
        {m.ouverte && <footer className="so-feuille__pied"><small>{m.manque.length ? `${m.manque.length} chèques encore incomplets.` : "Tous les chèques sont remplis."}</small><button type="button" className="q-b" onClick={() => m.setPlage(true)}><Plus aria-hidden="true" />Ajouter des n° de chèque</button></footer>}
      </section>
      <CartesClient m={m} />{m.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.so-carnets { display:grid; gap:22px; margin-top:24px; }
.so-carnet { margin-top:22px; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.so-carnets .so-carnet { margin-top:0; }
.so-carnet__couv { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:8px 24px; padding:16px 20px 14px; border-bottom:2px solid var(--encre); background:linear-gradient(var(--kraft), var(--kraft)) top / 100% 8px no-repeat, var(--pale); }
.so-carnet__couv h2 { margin:6px 0 0; font:800 30px/1 var(--titre); } .so-carnet__couv small { color:var(--gris); font-weight:600; }
.so-carnet__couv p { display:flex; flex-wrap:wrap; gap:4px 18px; margin:0; color:var(--gris); font-weight:600; } .so-carnet__couv p b { color:var(--encre); font:800 22px var(--titre); font-variant-numeric:tabular-nums; }
.so-carnet__couv p svg { width:16px; height:16px; vertical-align:-3px; color:var(--vert); }
.so-talons { margin:0; padding:0; list-style:none; }
.so-talon { position:relative; display:grid; grid-template-columns:112px 96px minmax(0, 1fr) 170px 160px 36px; align-items:center; gap:14px; padding:11px 20px 11px 30px; border-bottom:1px dashed var(--ligne); }
.so-talon::before { content:""; position:absolute; left:14px; top:0; bottom:0; border-left:2px dotted var(--ligne); }
.so-talon:last-child { border-bottom:0; }
.so-talon.is-debite { background:linear-gradient(90deg, var(--vert-pale), transparent 30%); }
.so-talon.is-vide .so-talon__qui b { color:var(--ambre); font-weight:600; }
.so-talon.is-edition { display:block; padding:16px 20px 18px 30px; background:var(--pale); }
.so-talon.is-edition .so-talon__num { display:block; margin-bottom:10px; }
.so-talon__num, .so-num { font:800 20px var(--titre); letter-spacing:.03em; font-variant-numeric:tabular-nums; }
.so-talon__date { color:var(--gris); font-variant-numeric:tabular-nums; }
.so-talon__qui { min-width:0; } .so-talon__qui b, .so-talon__qui small { display:block; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; } .so-talon__qui small { color:var(--gris); }
.so-talon__mt, .so-pt__mt { justify-self:end; font:800 21px var(--titre); font-variant-numeric:tabular-nums; white-space:nowrap; } .so-talon__mt.is-vide, .so-pt__mt.is-vide { color:var(--ligne); }
.so-talon__mt small, .so-pt__mt small { color:var(--gris); font:600 12.5px var(--corps); }
.q-racine .so-tampon { display:inline-flex; align-items:center; justify-self:end; gap:5px; height:30px; padding:0 11px; border:2px solid currentColor; border-radius:6px; background:#fff; font:800 14px var(--titre); letter-spacing:.04em; transform:rotate(-2deg); cursor:pointer; white-space:nowrap; }
.so-tampon svg { width:15px; height:15px; } .so-tampon:hover { background:var(--pale); }
.so-tampon.is-vert { color:var(--vert); } .so-tampon.is-ambre { color:var(--ambre); } .so-tampon.is-rouge { color:var(--rouge); }
.so-ajout { display:flex; width:100%; align-items:center; gap:8px; padding:12px 30px; border:0; border-top:1px solid var(--filet); background:none; color:var(--gris); font:600 14px var(--corps); cursor:pointer; }
.so-ajout:hover { background:var(--pale); color:var(--encre); } .so-ajout svg { width:16px; height:16px; }
.so-saisie { display:grid; gap:12px; }
.so-saisie__grille { display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:10px 14px; }
.so-saisie__grille .is-large { grid-column:span 2; }
.so-saisie footer { display:flex; justify-content:flex-end; gap:8px; }
.q-racine .so-saisie input.is-n, .q-racine .so-remplir input.is-n { text-align:right; font-variant-numeric:tabular-nums; }
.so-vide { margin-top:24px; border-color:var(--trait); color:var(--doux); } .so-vide.is-clair { display:flex; align-items:center; gap:10px; color:var(--texte); }
.so-banques { display:flex; flex-wrap:wrap; gap:8px; margin:22px 0 0; }
.so-banques button { display:inline-flex; align-items:baseline; gap:10px; padding:8px 14px; border:1px solid var(--trait); border-radius:10px; background:var(--tapis-2); color:var(--texte); font:600 14px var(--corps); cursor:pointer; }
.so-banques button b { font:800 18px var(--titre); letter-spacing:.03em; } .so-banques button span { color:var(--doux); font-variant-numeric:tabular-nums; }
.so-banques button[aria-pressed="true"] { border-color:var(--clair); background:var(--clair); color:var(--encre); } .so-banques button[aria-pressed="true"] span { color:var(--gris); }
.so-pile { margin-top:26px; }
.so-pile > h2 { display:flex; align-items:baseline; flex-wrap:wrap; gap:4px 12px; margin:0 0 10px; color:var(--clair); font:800 26px/1 var(--titre); }
.so-pile > h2 small { color:var(--doux); font:600 14px var(--corps); }
.so-pile > h2 button { display:inline-flex; align-items:baseline; gap:12px; padding:0; border:0; background:none; font:inherit; color:inherit; cursor:pointer; }
.so-pile > h2 button .so-fleche { align-self:center; } .so-pile > h2 button[aria-expanded="true"] .so-fleche { transform:rotate(180deg); }
.so-pile-liste { margin:0; padding:0; list-style:none; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.q-page > .so-pile-liste { margin-top:22px; }
.so-pt { border-bottom:1px solid var(--filet); border-left:5px solid transparent; } .so-pt:last-child { border-bottom:0; }
.so-pt.is-attente { border-left-color:var(--rouge); } .so-pt.is-ouvert { border-left-color:var(--kraft-2); background:linear-gradient(var(--pale), #fff 140px); }
.so-pt.is-edition { padding:16px 20px; background:var(--pale); }
.so-pt__tete { position:relative; display:grid; grid-template-columns:56px minmax(0, 1fr) 170px auto 22px; grid-template-rows:auto auto; align-items:center; gap:2px 14px; padding:12px 18px; }
.so-pt__age { grid-row:1 / 3; color:var(--gris); font:800 24px var(--titre); font-variant-numeric:tabular-nums; } .so-pt__age small { font-size:14px; }
.so-pt.is-attente .so-pt__age { color:var(--rouge); }
.so-pt__tete h3 { grid-column:2; margin:0; } .so-pt__tete h3 button { padding:0; border:0; background:none; font:700 16px var(--corps); text-align:left; cursor:pointer; }
.so-pt__tete h3 button::after { content:""; position:absolute; inset:0; } .so-pt__tete h3 button:hover { text-decoration:underline; text-underline-offset:3px; }
.so-pt__objet { grid-column:2; grid-row:2; overflow:hidden; color:var(--gris); white-space:nowrap; text-overflow:ellipsis; }
.so-pt__mt { grid-column:3; grid-row:1 / 3; }
.so-pt__tete > .so-tampon, .so-pt__geste, .so-pt__tete > .q-ton { position:relative; z-index:1; grid-column:4; grid-row:1 / 3; justify-self:end; }
.so-pt__tete > .so-fleche { grid-column:5; grid-row:1 / 3; }
.so-fleche { color:var(--gris); transition:transform .18s var(--courbe); } .so-pt.is-ouvert .so-fleche { transform:rotate(180deg); }
.so-pt__corps { display:flex; flex-wrap:wrap; align-items:flex-end; gap:12px 18px; padding:0 18px 18px 88px; animation:q-fondu .18s ease-out; }
.so-gestes { display:flex; gap:8px; margin-left:auto; }
.so-feuille { margin-top:22px; padding:6px 12px 10px; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow-x:auto; }
.so-banque-table { max-width:760px; } .so-banque-table th[scope="row"] { font:800 18px var(--titre); letter-spacing:.03em; }
.so-reste { font-weight:800; color:var(--ambre); } .so-reste.is-nul { color:var(--vert); }
.so-registre { min-width:900px; }
.so-registre tr.so-mois th { padding-top:18px; border-bottom:2px solid var(--encre); font:800 22px var(--titre); text-transform:none; letter-spacing:0; color:var(--encre); }
.so-registre tr.so-mois small { margin-left:8px; color:var(--gris); font:600 13.5px var(--corps); }
.so-registre tr.is-attente > :first-child { box-shadow:inset 4px 0 var(--rouge); }
.so-registre td small.q-doux { margin-left:4px; }
.so-registre tr.so-edition td { padding:14px 8px; background:var(--pale); }
.so-debit { display:inline-flex; align-items:center; gap:5px; color:var(--vert); font-weight:600; } .so-debit svg { width:15px; height:15px; }
.so-marquer { height:28px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; background:#fff; color:var(--ambre); font:600 13px var(--corps); cursor:pointer; white-space:nowrap; }
.so-marquer:hover { border-color:var(--encre); } .so-marquer.is-rouge { border-color:var(--rouge); color:var(--rouge); }
.so-feuille__pied { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:12px 6px 4px; border-top:1px solid var(--filet); }
.so-feuille__pied small { color:var(--gris); }
.so-societes { display:grid; gap:0; margin:24px 0 0; padding:0; list-style:none; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.so-societes li { border-bottom:1px solid var(--filet); } .so-societes li:last-child { border-bottom:0; }
.so-societes button { display:grid; grid-template-columns:minmax(0, 1fr) 220px 220px 150px; align-items:center; gap:14px; width:100%; padding:14px 20px; border:0; background:none; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.so-societes button:hover { background:var(--pale); } .so-societes button[aria-disabled="true"] { cursor:default; }
.so-societes b { font:800 22px/1.1 var(--titre); } .so-societes small { color:var(--gris); }
.so-societes__reste { display:grid; justify-items:end; font:800 19px var(--titre); font-variant-numeric:tabular-nums; } .so-societes__reste small { font:600 12.5px var(--corps); } .so-societes__reste .is-doux { color:var(--gris); font:600 14px var(--corps); }
.so-societes button > span:last-child { justify-self:end; }
.so-import__nom { display:flex; align-items:center; gap:8px; margin:0 0 10px; } .so-import__nom svg { width:18px; height:18px; color:var(--vert); }
.so-import tr.is-doublon td { color:var(--gris); text-decoration:line-through; } .so-import tr.is-doublon td:last-child { text-decoration:none; }
.so-circuit { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px 24px; margin-top:22px; padding:14px 18px; border-radius:14px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); }
.so-circuit > div { display:grid; gap:6px; min-width:0; flex:1 1 360px; } .so-circuit p { margin:0; color:var(--gris); }
.so-circuit .q-ton { justify-self:start; } .so-circuit .q-ton svg { width:13px; height:13px; margin-right:4px; vertical-align:-2px; }
.so-circuit blockquote { margin:2px 0 0; padding:8px 12px; border-left:3px solid var(--rouge); background:var(--rouge-pale); color:var(--encre); }
.so-circuit.is-renvoi { box-shadow:inset 5px 0 var(--rouge), var(--ombre); }
.so-plage { display:grid; grid-template-columns:1fr 1fr; gap:10px 14px; } .so-plage .q-champ:last-child { grid-column:1 / -1; }
.so-remplir { display:grid; grid-template-columns:170px minmax(0, 1fr) minmax(0, 1.2fr) minmax(170px, max-content); align-items:end; gap:10px 14px; width:100%; }
.so-remplir .q-champ.is-large { grid-column:1 / 4; } .so-remplir > .q-b { justify-self:end; }
.so-avance { margin-top:22px; } .so-avance p { margin:0 0 8px; color:var(--doux); font-weight:600; } .so-avance p b { color:var(--clair); font:800 22px var(--titre); }
.so-avance__barre { height:10px; border-radius:6px; background:var(--tapis-3); overflow:hidden; } .so-avance__barre span { display:block; height:100%; border-radius:6px; background:var(--vif); transition:width .28s var(--courbe); }
.so-tableur { min-width:960px; } .so-tableur td { padding:3px 4px !important; }
.so-tableur input { width:100%; height:34px; padding:0 8px; border:1px solid transparent; border-radius:6px; background:transparent; color:var(--encre); font:inherit; }
.so-tableur input:hover { border-color:var(--ligne); } .so-tableur input:focus { border-color:var(--encre); outline:2px solid var(--bleu-pale); background:#fff; }
.so-tableur input.is-n { text-align:right; font-variant-numeric:tabular-nums; }
.so-tableur tr.is-vide { background:var(--ambre-pale); } .so-tableur tfoot th, .so-tableur tfoot td { border-top:2px solid var(--encre); font-weight:700; }
.so-lu { display:block; padding:0 8px; } .so-lu.is-n { text-align:right; }
@media (max-width: 1100px) {
  .so-talon { grid-template-columns:96px minmax(0, 1fr) auto 36px; grid-template-rows:auto auto; }
  .so-talon__num { grid-column:1; grid-row:1; } .so-talon__date { grid-column:1; grid-row:2; font-size:13px; }
  .so-talon__qui { grid-column:2; grid-row:1 / 3; } .so-talon__mt { grid-column:3; grid-row:1; } .so-talon > .so-tampon, .so-talon > .q-b { grid-column:3; grid-row:2; } .so-talon > .q-menu { grid-column:4; grid-row:1 / 3; }
  .so-saisie__grille { grid-template-columns:repeat(2, minmax(0, 1fr)); }
  .so-societes button { grid-template-columns:minmax(0, 1fr) auto; } .so-societes button > small { grid-column:1; } .so-societes__reste { grid-column:2; grid-row:1 / 3; } .so-societes button > span:last-child { grid-column:1; justify-self:start; }
  .so-remplir { grid-template-columns:1fr 1fr; } .so-remplir .q-champ.is-large { grid-column:1 / -1; }
}
@media (max-width: 767px) {
  .so-talon { grid-template-columns:minmax(0, 1fr) auto; padding-left:26px; gap:4px 10px; }
  .so-talon__num { grid-column:1; grid-row:1; font-size:18px; } .so-talon__date { grid-column:1; grid-row:3; }
  .so-talon__qui { grid-column:1; grid-row:2; } .so-talon__mt { grid-column:2; grid-row:1; } .so-talon > .so-tampon, .so-talon > .q-b { grid-column:2; grid-row:2 / 4; } .so-talon > .q-menu { position:absolute; right:6px; top:6px; }
  .so-talon:has(> .q-menu) { padding-right:46px; }
  .so-saisie__grille, .so-plage { grid-template-columns:1fr; } .so-saisie__grille .is-large { grid-column:auto; }
  .so-pt__tete { grid-template-columns:44px minmax(0, 1fr) auto; } .so-pt__mt { grid-column:3; grid-row:1; font-size:18px; }
  .so-pt__tete > .so-tampon, .so-pt__geste, .so-pt__tete > .q-ton { grid-column:2 / 4; grid-row:3; justify-self:start; margin-top:6px; } .so-pt__tete > .so-fleche { display:none; }
  .so-pt__corps { padding:0 14px 16px; } .so-gestes { margin-left:0; }
  .so-remplir { grid-template-columns:1fr; } .so-remplir .q-champ.is-large { grid-column:auto; } .so-remplir > .q-b { justify-self:stretch; }
  .so-carnet__couv h2 { font-size:26px; }
}
@media (prefers-reduced-motion: reduce) { .so-fleche, .so-avance__barre span { transition:none; } .so-pt__corps { animation:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [
  { id: "1", lib: "1 · Les carnets" }, { id: "1c", lib: "1 · client" },
  { id: "2", lib: "2 · Le pointage" }, { id: "2c", lib: "2 · client" },
  { id: "3", lib: "3 · Le registre" }, { id: "3c", lib: "3 · client" },
];
const ECRANS = { 1: Carnets, "1c": CarnetClient, 2: Pointage, "2c": ARemplirClient, 3: Registre, "3c": FeuilleClient };
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => { const E = ECRANS[d] ?? Carnets; return <E key={d} />; }} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
