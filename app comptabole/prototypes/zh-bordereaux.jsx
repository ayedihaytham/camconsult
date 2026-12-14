// Maquette (non livrée) : les Bordereaux du cabinet (/bordereaux) refaits de zéro sur la table (tapis encre, feuilles blanches,
// Big Shoulders Display et Familjen Grotesk), avec l'en-tête « ligne de compte ». Rien de l'ancien écran : ni bandeau à métriques,
// ni onglets soulignés à pastilles, ni listes déroulantes, ni cartes empilées, ni volet latéral de saisie, ni fenêtre de confirmation grise.
// On garde seulement ce qui existe : un bordereau a un type (virement, remise de traites, remise de chèques), un volet (clients 411,
// fournisseurs 401), un n°, une date d'opération, une marque « pointé » et une note ; ses lignes portent le n° du chèque ou de l'effet,
// le tiers, le montant, la référence de facture et une remarque. Export Excel (une feuille par type), création, modification,
// suppression, pointer / dépointer.
//   1. La liasse : les bordereaux par mois, un par ligne ; ouvert, la feuille de remise telle qu'on la porte à la banque.
//   2. Le pointage : ce qui reste à pointer d'abord, le plus ancien en tête ; un geste par bordereau ; les pointés rangés dessous.
//   3. Les effets : une ligne par chèque, traite ou virement, pour retrouver « le chèque de tel client » et son bordereau.
// Données de démonstration ; aucune requête.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { Check, ChevronDown, Download, Pencil, Plus, Printer, RotateCcw, Search, Stamp, Trash2 } from "lucide-react";
import { Coin, Confirmer, Demo, Entete, Menu, sansAccents, useAnnonce } from "./table-base.jsx";

/* ---------------------------------------------------------------- Données */
const nf3 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const r3 = (n) => Math.round(n * 1000) / 1000;
const montant = (n) => (Math.abs(n) < 0.0005 ? "–" : nf3.format(n));
const date = (d) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "–");
const AUJOURDHUI = "2026-12-14";
const jours = (d) => Math.round((new Date(AUJOURDHUI) - new Date(d)) / 86400000);
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const nomMois = (m) => `${MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

const TYPES = { remise_cheque: "Remises de chèques", remise_traite: "Remises de traites", virement: "Virements" };
const TYPE_UN = { remise_cheque: "Remise de chèques", remise_traite: "Remise de traites", virement: "Ordre de virement" };
const EFFET = { remise_cheque: "N° chèque", remise_traite: "N° effet", virement: "Référence" };
const VOLETS = { client: "Clients (411)", fournisseur: "Fournisseurs (401)" };

let n = 0;
const li = (cheque, tiers, m, facture = "", remarque = "") => ({ id: `l${++n}`, cheque, tiers, montant: m, facture, remarque });
const bd = (id, type, volet, numero, d, pointe, lignes, note = "") => ({ id, type, volet, numero, dateOperation: d, pointe, note, lignes });
const BORDEREAUX = [
  bd("b1", "remise_cheque", "client", "RC-118", "2026-12-12", false, [li("4410231", "Fruits du Sud SARL", 12400, "FA 2026-311"), li("0098812", "Carthage Distribution", 3850.5, "FA 2026-318"), li("7710044", "Huilerie Ben Ammar", 1960, "FA 2026-320", "chèque daté du 15")]),
  bd("b2", "remise_traite", "client", "RT-042", "2026-12-09", false, [li("LC 552108", "Oliva Iberica Tunisie", 24000, "FA 2026-301", "échéance 31/01/2027"), li("LC 552109", "Oliva Iberica Tunisie", 24000, "FA 2026-301", "échéance 28/02/2027")]),
  bd("b3", "virement", "fournisseur", "OV-207", "2026-12-05", true, [li("VIR 26-1207", "Ciments du Nord", 18250, "F-8841"), li("VIR 26-1208", "Sables du Sud", 4300, "S-2210")]),
  bd("b4", "remise_cheque", "client", "RC-117", "2026-11-28", false, [li("3301987", "Boulangerie El Amen", 640, "FA 2026-290"), li("3301988", "Boulangerie El Amen", 640, "FA 2026-291")]),
  bd("b5", "remise_cheque", "client", "RC-116", "2026-11-20", true, [li("5518800", "Fruits du Sud SARL", 9800, "FA 2026-280"), li("1200456", "Carthage Distribution", 2275, "FA 2026-284")]),
  bd("b6", "virement", "fournisseur", "OV-206", "2026-11-14", true, [li("VIR 26-1114", "Transports Gharbi", 3120, "T-0412")]),
  bd("b7", "remise_traite", "client", "RT-041", "2026-11-03", true, [li("LC 551990", "Huilerie Ben Ammar", 15500, "FA 2026-262")]),
  bd("b8", "remise_cheque", "fournisseur", "RC-F-09", "2026-10-30", false, [li("0045120", "Emballages Médina", 2890.75, "E-771", "à reprendre avec la banque")]),
];
const total = (b) => r3(b.lignes.reduce((s, x) => s + (Number(x.montant) || 0), 0));

function useBordereaux() {
  const [liste, setListe] = useState(BORDEREAUX);
  const [q, setQ] = useState("");
  const [type, setType] = useState(null);
  const [volet, setVolet] = useState(null);
  const [filtre, setFiltre] = useState(null);
  const [aSupprimer, setASupprimer] = useState(null);
  const [dire, annonce] = useAnnonce();
  const maj = (id, patch) => setListe((ls) => ls.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const pointer = (b) => {
    maj(b.id, { pointe: !b.pointe });
    dire(b.pointe ? `${b.numero} dépointé` : `${b.numero} pointé avec le relevé`, () => maj(b.id, { pointe: b.pointe }));
  };
  const cherche = (b) => !q.trim() || sansAccents(`${b.numero} ${b.note} ${b.lignes.map((x) => `${x.cheque} ${x.tiers} ${x.facture} ${x.remarque}`).join(" ")}`).includes(sansAccents(q.trim()));
  const garde = (b) => (!type || b.type === type) && (!volet || b.volet === volet) && (filtre !== "apointer" || !b.pointe) && cherche(b);
  const nonPointes = liste.filter((b) => !b.pointe);
  const compte = { apointer: nonPointes.length, montantApointer: r3(nonPointes.reduce((s, b) => s + total(b), 0)), anciens: nonPointes.filter((b) => jours(b.dateOperation) > 30).length };
  const nouveau = () => {
    const b = bd(`b${Date.now()}`, type ?? "remise_cheque", volet ?? "client", "", AUJOURDHUI, false, [li("", "", "")]);
    setListe((ls) => [b, ...ls]);
    return b.id;
  };
  const enregistrer = (b) => (maj(b.id, b), dire(`Bordereau ${b.numero || "sans n°"} enregistré, ${montant(total(b))} TND`));
  const supprimer = (b) => {
    setListe((ls) => ls.filter((x) => x.id !== b.id));
    dire(`Bordereau ${b.numero} supprimé`);
  };
  return { liste, setListe, q, setQ, type, setType, volet, setVolet, filtre, setFiltre, aSupprimer, setASupprimer, dire, annonce, maj, pointer, garde, compte, nouveau, enregistrer, supprimer };
}

/* ---------------------------------------------------------------- Pièces communes */
function EnteteBordereaux({ s, phrase, sansNouveau }) {
  const f = (k) => () => s.setFiltre(s.filtre === k ? null : k);
  return (
    <Entete
      surtitre="Cabinet, remises à la banque"
      titre="Bordereaux"
      phrase={phrase}
      totaux={[
        { n: s.compte.apointer, lib: s.compte.apointer > 1 ? "bordereaux à pointer" : "bordereau à pointer", actif: s.filtre === "apointer", onClick: f("apointer") },
        { n: montant(s.compte.montantApointer), lib: "TND pas encore vus en banque" },
        { n: s.compte.anciens, lib: "à pointer depuis plus de 30 jours", alerte: s.compte.anciens > 0 },
      ]}
      outils={
        <>
          <label className="q-cherche"><Search aria-hidden="true" /><span className="sr-only">Chercher</span>
            <input type="search" value={s.q} onChange={(e) => s.setQ(e.target.value)} placeholder="N°, tiers, chèque, facture" />
          </label>
          <div className="q-choix is-sombre" role="group" aria-label="Type de bordereau">
            <button type="button" aria-pressed={!s.type} onClick={() => s.setType(null)}>Tous</button>
            {Object.entries(TYPES).map(([k, lib]) => <button key={k} type="button" aria-pressed={s.type === k} onClick={() => s.setType(s.type === k ? null : k)}>{lib.replace("Remises de c", "C").replace("Remises de t", "T")}</button>)}
          </div>
          <div className="q-choix is-sombre" role="group" aria-label="Volet">
            <button type="button" aria-pressed={!s.volet} onClick={() => s.setVolet(null)}>411 et 401</button>
            <button type="button" aria-pressed={s.volet === "client"} onClick={() => s.setVolet("client")}>Clients</button>
            <button type="button" aria-pressed={s.volet === "fournisseur"} onClick={() => s.setVolet("fournisseur")}>Fournisseurs</button>
          </div>
        </>
      }
      actions={
        <>
          <button type="button" className="lc-b" onClick={() => s.dire("Bordereaux_bancaires.xlsx : une feuille par type")}><Download aria-hidden="true" />Excel</button>
          {!sansNouveau && <button type="button" className="lc-b is-plein" onClick={() => s.onNouveau?.()}><Plus aria-hidden="true" />Nouveau bordereau</button>}
        </>
      }
    />
  );
}

function Tampon({ b, onClick }) {
  const retard = !b.pointe && jours(b.dateOperation) > 30;
  const texte = b.pointe ? "Pointé" : retard ? `À pointer, ${jours(b.dateOperation)} j` : "À pointer";
  const cls = `bo-tampon ${b.pointe ? "is-vert" : retard ? "is-rouge" : "is-ambre"}`;
  return onClick ? (
    <button type="button" className={cls} aria-pressed={b.pointe} aria-label={`${b.numero} : ${texte}. ${b.pointe ? "Dépointer" : "Pointer"}`} onClick={onClick}>
      {b.pointe && <Check aria-hidden="true" />}{texte}
    </button>
  ) : <span className={cls}>{texte}</span>;
}

/** La feuille de remise : en-tête, lignes et total ; en édition, les mêmes cases deviennent des champs. */
function Feuille({ s, b, edition, onFermerEdition }) {
  const [brouillon, setBrouillon] = useState(b);
  const ed = edition;
  const v = ed ? brouillon : b;
  const setL = (i, patch) => setBrouillon((x) => ({ ...x, lignes: x.lignes.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  const ajouter = () => setBrouillon((x) => ({ ...x, lignes: [...x.lignes, li("", "", "")] }));
  const t = total(v);
  return (
    <form className={`bo-feuille ${ed ? "is-edition" : ""}`} aria-label={`${TYPE_UN[v.type]} ${v.numero || "nouveau"}`}
      onSubmit={(e) => (e.preventDefault(), s.enregistrer({ ...brouillon, lignes: brouillon.lignes.filter((l) => l.tiers || l.montant) }), onFermerEdition())}>
      <header>
        {ed ? (
          <>
            <div className="q-choix" role="group" aria-label="Type">
              {Object.keys(TYPES).map((k) => <button key={k} type="button" aria-pressed={v.type === k} onClick={() => setBrouillon((x) => ({ ...x, type: k }))}>{TYPE_UN[k]}</button>)}
            </div>
            <div className="q-choix" role="group" aria-label="Volet">
              {Object.entries(VOLETS).map(([k, lib]) => <button key={k} type="button" aria-pressed={v.volet === k} onClick={() => setBrouillon((x) => ({ ...x, volet: k }))}>{lib}</button>)}
            </div>
            <label className="bo-case"><span>N°</span><input value={v.numero} onChange={(e) => setBrouillon((x) => ({ ...x, numero: e.target.value }))} placeholder="RC-119" autoFocus /></label>
            <label className="bo-case"><span>Date d'opération</span><input type="date" value={v.dateOperation ?? ""} onChange={(e) => setBrouillon((x) => ({ ...x, dateOperation: e.target.value }))} /></label>
          </>
        ) : (
          <>
            <div><small>{TYPE_UN[v.type]}</small><b>{v.numero}</b></div>
            <dl>
              <div><dt>Date d'opération</dt><dd>{date(v.dateOperation)}</dd></div>
              <div><dt>Volet</dt><dd>{VOLETS[v.volet]}</dd></div>
            </dl>
          </>
        )}
      </header>
      <div className="q-defile">
        <table className="q-table bo-lignes">
          <caption className="sr-only">Lignes du bordereau {v.numero}</caption>
          <thead><tr><th scope="col" className="is-n">N°</th><th scope="col">{EFFET[v.type]}</th><th scope="col">Tiers</th><th scope="col" className="is-n">Montant</th><th scope="col">Réf. facture</th><th scope="col">Remarque</th>{ed && <th scope="col"><span className="sr-only">Retirer</span></th>}</tr></thead>
          <tbody>
            {v.lignes.map((l, i) => (
              <tr key={l.id}>
                <td className="is-n bo-ordre">{i + 1}</td>
                {ed ? (
                  <>
                    <td><input aria-label={`${EFFET[v.type]}, ligne ${i + 1}`} value={l.cheque} onChange={(e) => setL(i, { cheque: e.target.value })} /></td>
                    <td><input aria-label={`Tiers, ligne ${i + 1}`} value={l.tiers} onChange={(e) => setL(i, { tiers: e.target.value })} /></td>
                    <td><input aria-label={`Montant, ligne ${i + 1}`} className="is-n" inputMode="decimal" value={l.montant} onChange={(e) => setL(i, { montant: e.target.value.replace(",", ".") })}
                      onKeyDown={(e) => i === v.lignes.length - 1 && e.key === "Enter" && (e.preventDefault(), ajouter())} /></td>
                    <td><input aria-label={`Facture, ligne ${i + 1}`} value={l.facture} onChange={(e) => setL(i, { facture: e.target.value })} /></td>
                    <td><input aria-label={`Remarque, ligne ${i + 1}`} value={l.remarque} onChange={(e) => setL(i, { remarque: e.target.value })} /></td>
                    <td><button type="button" className="q-menu__bouton" aria-label={`Retirer la ligne ${i + 1}`} disabled={v.lignes.length === 1}
                      onClick={() => setBrouillon((x) => ({ ...x, lignes: x.lignes.filter((_, j) => j !== i) }))}><Trash2 aria-hidden="true" /></button></td>
                  </>
                ) : (
                  <>
                    <td className="bo-effet">{l.cheque}</td><th scope="row">{l.tiers}</th><td className="is-n">{montant(Number(l.montant))}</td><td>{l.facture || "–"}</td><td className="q-doux">{l.remarque}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
          <tfoot><tr><th scope="row" colSpan={3}>Total, {v.lignes.length} ligne{v.lignes.length > 1 ? "s" : ""}</th><td className="is-n">{montant(t)}</td><td colSpan={ed ? 3 : 2}>TND</td></tr></tfoot>
        </table>
      </div>
      {ed ? (
        <footer>
          <button type="button" className="q-lien" onClick={ajouter}><Plus aria-hidden="true" />Ajouter une ligne</button>
          <small className="q-doux">Entrée sur le dernier montant ajoute une ligne.</small>
          <span className="bo-pied__droite">
            <button type="button" className="q-b" onClick={onFermerEdition}>Annuler</button>
            <button type="submit" className="q-b is-plein" disabled={!brouillon.numero.trim() || !t}>Enregistrer</button>
          </span>
        </footer>
      ) : (
        b.note && <p className="bo-note">{b.note}</p>
      )}
    </form>
  );
}

function GestesFeuille({ s, b, onModifier }) {
  return (
    <div className="bo-gestes">
      <button type="button" className={`q-b ${b.pointe ? "" : "is-plein"}`} onClick={() => s.pointer(b)}>
        {b.pointe ? <RotateCcw aria-hidden="true" /> : <Stamp aria-hidden="true" />}{b.pointe ? "Dépointer" : "Pointé avec le relevé"}
      </button>
      <button type="button" className="q-b" onClick={onModifier}><Pencil aria-hidden="true" />Modifier</button>
      <button type="button" className="q-b" onClick={() => s.dire(`Impression du bordereau ${b.numero}`)}><Printer aria-hidden="true" />Imprimer</button>
      <Menu libelle={`Autres gestes pour ${b.numero}`} items={[{ lib: "Supprimer le bordereau", icone: Trash2, rouge: true, onClick: () => s.setASupprimer(b) }]} />
    </div>
  );
}

function Cartes({ s }) {
  const b = s.aSupprimer;
  if (!b) return null;
  return <Confirmer titre={`Supprimer le bordereau ${b.numero} ?`} texte={`Ses ${b.lignes.length} ligne${b.lignes.length > 1 ? "s" : ""} (${montant(total(b))} TND) disparaissent avec lui.`} action="Supprimer" onFermer={() => s.setASupprimer(null)} onOui={() => s.supprimer(b)} />;
}

/** Une ligne de bordereau dans une liste : n°, date, type, tiers, total, tampon ; ouverte, sa feuille. */
function LigneBordereau({ s, b, ouvert, onOuvrir, edition, setEdition, avecType = true }) {
  const tiers = [...new Set(b.lignes.map((l) => l.tiers).filter(Boolean))];
  return (
    <li className={`bo-ligne ${ouvert ? "is-ouvert" : ""}`}>
      <div className="bo-ligne__tete">
        <span className="bo-date">{date(b.dateOperation).slice(0, 5)}</span>
        <h3><button type="button" aria-expanded={ouvert} onClick={onOuvrir}>{b.numero || "Nouveau"}</button></h3>
        <small className="bo-objet">{avecType && <b>{TYPE_UN[b.type]}, </b>}{tiers.slice(0, 2).join(", ")}{tiers.length > 2 ? ` et ${tiers.length - 2} autre${tiers.length > 3 ? "s" : ""}` : ""}</small>
        <span className={`q-ton ${b.volet === "client" ? "is-bleu" : "is-gris"}`}>{b.volet === "client" ? "411" : "401"}</span>
        <b className="bo-mt">{montant(total(b))}</b>
        <Tampon b={b} onClick={() => s.pointer(b)} />
        <ChevronDown className="bo-fleche" aria-hidden="true" />
      </div>
      {ouvert && (
        <div className="bo-ligne__corps">
          <Feuille key={edition ? "e" : "l"} s={s} b={b} edition={edition} onFermerEdition={() => setEdition(false)} />
          {!edition && <GestesFeuille s={s} b={b} onModifier={() => setEdition(true)} />}
        </div>
      )}
    </li>
  );
}

/* ---------------------------------------------------------------- 1. La liasse */
function Liasse() {
  const s = useBordereaux();
  const [ouvert, setOuvert] = useState("b1");
  const [edition, setEdition] = useState(false);
  s.onNouveau = () => { const id = s.nouveau(); setOuvert(id); setEdition(true); };
  const liste = s.liste.filter(s.garde).sort((a, b) => (b.dateOperation ?? "").localeCompare(a.dateOperation ?? ""));
  const mois = [...new Set(liste.map((b) => b.dateOperation.slice(0, 7)))];
  return (
    <main className="q-page">
      <Coin />
      <EnteteBordereaux s={s} phrase="Les bordereaux portés à la banque, du plus récent au plus ancien. Cliquez un n° : la feuille s'ouvre dessous, telle qu'elle part au guichet." />
      {liste.length === 0 ? <p className="q-vide bo-vide">Aucun bordereau ne répond. « Tous » et « 411 et 401 » remettent la liasse entière.</p> : mois.map((m) => {
        const du = liste.filter((b) => b.dateOperation.startsWith(m));
        return (
          <section key={m} className="bo-mois" aria-label={nomMois(m)}>
            <h2>{nomMois(m)} <small>{du.length} bordereau{du.length > 1 ? "x" : ""}, {montant(r3(du.reduce((t, b) => t + total(b), 0)))} TND</small></h2>
            <ol className="bo-liste">
              {du.map((b) => <LigneBordereau key={b.id} s={s} b={b} ouvert={ouvert === b.id} onOuvrir={() => (setOuvert(ouvert === b.id ? null : b.id), setEdition(false))} edition={ouvert === b.id && edition} setEdition={setEdition} />)}
            </ol>
          </section>
        );
      })}
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 2. Le pointage */
function Pointage() {
  const s = useBordereaux();
  const [ouvert, setOuvert] = useState(null);
  const [edition, setEdition] = useState(false);
  const [voirPointes, setVoirPointes] = useState(false);
  s.onNouveau = () => { const id = s.nouveau(); setOuvert(id); setEdition(true); };
  const liste = s.liste.filter(s.garde);
  const aPointer = liste.filter((b) => !b.pointe).sort((a, b) => a.dateOperation.localeCompare(b.dateOperation));
  const pointes = liste.filter((b) => b.pointe).sort((a, b) => b.dateOperation.localeCompare(a.dateOperation));
  const ligne = (b) => <LigneBordereau key={b.id} s={s} b={b} ouvert={ouvert === b.id} onOuvrir={() => (setOuvert(ouvert === b.id ? null : b.id), setEdition(false))} edition={ouvert === b.id && edition} setEdition={setEdition} />;
  return (
    <main className="q-page">
      <Coin />
      <EnteteBordereaux s={s} phrase="Relevé en main, on pointe ce que la banque a crédité ou débité : le plus ancien attend en tête. Le tampon d'une ligne la pointe d'un geste." />
      <section className="bo-pile" aria-labelledby="bo-apointer">
        <h2 id="bo-apointer">À pointer <small>{aPointer.length} bordereau{aPointer.length > 1 ? "x" : ""}, {montant(r3(aPointer.reduce((t, b) => t + total(b), 0)))} TND</small></h2>
        {aPointer.length ? <ol className="bo-liste">{aPointer.map(ligne)}</ol> : <p className="q-vide bo-vide is-clair"><Check aria-hidden="true" /> Tout est pointé : la banque a vu chaque bordereau.</p>}
      </section>
      <section className="bo-pile is-pointes" aria-labelledby="bo-pointes">
        <h2 id="bo-pointes">
          <button type="button" aria-expanded={voirPointes} onClick={() => setVoirPointes((v) => !v)}>
            Déjà pointés <small>{pointes.length} bordereau{pointes.length > 1 ? "x" : ""}</small><ChevronDown className="bo-fleche" aria-hidden="true" />
          </button>
        </h2>
        {voirPointes && <ol className="bo-liste">{pointes.map(ligne)}</ol>}
      </section>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- 3. Les effets */
function Effets() {
  const s = useBordereaux();
  const [ordre, setOrdre] = useState("date");
  const [ouvert, setOuvert] = useState(null);
  const [edition, setEdition] = useState(false);
  s.onNouveau = () => s.dire("Le nouveau bordereau s'ouvre en tête de la liasse");
  const qn = sansAccents(s.q.trim());
  const effets = s.liste
    .filter((b) => (!s.type || b.type === s.type) && (!s.volet || b.volet === s.volet) && (s.filtre !== "apointer" || !b.pointe))
    .flatMap((b) => b.lignes.map((l) => ({ ...l, b })))
    .filter((e) => !qn || sansAccents(`${e.cheque} ${e.tiers} ${e.facture} ${e.remarque} ${e.b.numero}`).includes(qn))
    .sort((a, b) => b.b.dateOperation.localeCompare(a.b.dateOperation));
  const groupes = ordre === "date" ? [[null, effets]] : [...new Set(effets.map((e) => e.tiers))].sort().map((t) => [t, effets.filter((e) => e.tiers === t)]);
  return (
    <main className="q-page">
      <Coin />
      <EnteteBordereaux s={s} phrase="Une ligne par chèque, traite ou virement : cherchez un tiers, un n° ou une facture, le bordereau qui l'a porté s'ouvre sous la ligne." />
      <div className="bo-ordre-choix">
        <div className="q-choix is-sombre" role="group" aria-label="Ranger">
          <button type="button" aria-pressed={ordre === "date"} onClick={() => setOrdre("date")}>Par date</button>
          <button type="button" aria-pressed={ordre === "tiers"} onClick={() => setOrdre("tiers")}>Par tiers</button>
        </div>
        <small>{effets.length} effet{effets.length > 1 ? "s" : ""}, {montant(r3(effets.reduce((t, e) => t + Number(e.montant), 0)))} TND</small>
      </div>
      <section className="bo-effets" aria-label="Chèques, traites et virements">
        {effets.length === 0 ? <p className="q-vide">Aucun effet ne répond à « {s.q} ».</p> : (
          <table className="q-table">
            <caption className="sr-only">Effets portés par les bordereaux</caption>
            <thead><tr><th scope="col">Date</th><th scope="col">N° chèque / effet</th><th scope="col">Tiers</th><th scope="col">Facture</th><th scope="col">Bordereau</th><th scope="col" className="is-n">Montant</th><th scope="col">Banque</th></tr></thead>
            {groupes.map(([t, es]) => (
              <tbody key={t ?? "tout"}>
                {t && <tr className="bo-groupe"><th scope="rowgroup" colSpan={5}>{t}</th><td className="is-n">{montant(r3(es.reduce((x, e) => x + Number(e.montant), 0)))}</td><td /></tr>}
                {es.map((e) => {
                  const o = ouvert === e.id;
                  return [
                    <tr key={e.id} className={o ? "is-ouvert" : ""}>
                      <td>{date(e.b.dateOperation)}</td>
                      <td className="bo-effet">{e.cheque}</td>
                      <th scope="row">{e.tiers}{e.remarque && <small>{e.remarque}</small>}</th>
                      <td>{e.facture || "–"}</td>
                      <td><button type="button" className="q-lien" aria-expanded={o} onClick={() => (setOuvert(o ? null : e.id), setEdition(false))}>{e.b.numero}</button> <span className="q-doux">{TYPE_UN[e.b.type].split(" ").pop()}</span></td>
                      <td className="is-n">{montant(Number(e.montant))}</td>
                      <td><Tampon b={e.b} /></td>
                    </tr>,
                    o && (
                      <tr key={`${e.id}-f`} className="bo-sous"><td colSpan={7}>
                        <Feuille key={edition ? "e" : "l"} s={s} b={e.b} edition={edition} onFermerEdition={() => setEdition(false)} />
                        {!edition && <GestesFeuille s={s} b={e.b} onModifier={() => setEdition(true)} />}
                      </td></tr>
                    ),
                  ];
                })}
              </tbody>
            ))}
          </table>
        )}
      </section>
      <Cartes s={s} />{s.annonce}
    </main>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.bo-mois, .bo-pile { margin-top:26px; }
.bo-mois > h2, .bo-pile > h2 { display:flex; align-items:baseline; flex-wrap:wrap; gap:4px 12px; margin:0 0 10px; color:var(--clair); font:800 26px/1 var(--titre); }
.bo-mois > h2 small, .bo-pile > h2 small { color:var(--doux); font:600 14px var(--corps); }
.bo-pile > h2 button { display:inline-flex; align-items:baseline; gap:12px; padding:0; border:0; background:none; font:inherit; color:inherit; }
.bo-pile > h2 button .bo-fleche { align-self:center; }
.bo-pile > h2 button[aria-expanded="true"] .bo-fleche { transform:rotate(180deg); }
.bo-pile.is-pointes { opacity:.92; }
.bo-liste { margin:0; padding:0; list-style:none; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow:hidden; }
.bo-ligne { border-bottom:1px solid var(--filet); border-left:5px solid transparent; }
.bo-ligne:last-child { border-bottom:0; }
.bo-ligne.is-ouvert { border-left-color:var(--kraft-2); background:linear-gradient(var(--pale), #fff 140px); }
.bo-ligne__tete { position:relative; display:grid; grid-template-columns:56px 110px minmax(0, 1fr) auto 140px 150px 22px; align-items:center; gap:14px; padding:12px 18px; }
.bo-date { color:var(--gris); font:800 20px var(--titre); font-variant-numeric:tabular-nums; }
.bo-ligne__tete h3 { margin:0; } .bo-ligne__tete h3 button { padding:0; border:0; background:none; font:800 22px/1 var(--titre); letter-spacing:.02em; }
.bo-ligne__tete h3 button::after { content:""; position:absolute; inset:0; }
.bo-ligne__tete:hover h3 button { text-decoration:underline; text-underline-offset:4px; }
.bo-objet { overflow:hidden; color:var(--gris); white-space:nowrap; text-overflow:ellipsis; } .bo-objet b { color:var(--encre); font-weight:600; }
.bo-mt { justify-self:end; font:800 21px var(--titre); font-variant-numeric:tabular-nums; }
.q-racine .bo-tampon { position:relative; z-index:1; display:inline-flex; align-items:center; justify-self:end; gap:5px; height:30px; padding:0 11px; border:2px solid currentColor; border-radius:6px; background:#fff; font:800 14px var(--titre); letter-spacing:.04em; text-transform:none; transform:rotate(-2deg); white-space:nowrap; }
.bo-tampon svg { width:15px; height:15px; }
.bo-tampon.is-vert { color:var(--vert); } .bo-tampon.is-ambre { color:var(--ambre); } .bo-tampon.is-rouge { color:var(--rouge); }
button.bo-tampon:hover { background:var(--pale); }
.bo-fleche { color:var(--gris); transition:transform .18s var(--courbe); }
.bo-ligne.is-ouvert .bo-fleche { transform:rotate(180deg); }
.bo-ligne__corps { display:grid; gap:12px; padding:0 18px 18px 88px; animation:q-fondu .18s ease-out; }
.bo-feuille { display:grid; gap:12px; padding:18px 20px; border:1px solid var(--ligne); border-radius:12px; background:#fff; box-shadow:0 1px 0 var(--filet); }
.bo-feuille > header { display:flex; flex-wrap:wrap; align-items:flex-end; justify-content:space-between; gap:12px 24px; padding-bottom:12px; border-bottom:2px solid var(--encre); }
.bo-feuille > header small { display:block; color:var(--gris); font-weight:600; } .bo-feuille > header b { font:800 32px/1 var(--titre); }
.bo-feuille > header dl { display:flex; gap:24px; margin:0; } .bo-feuille > header dt { color:var(--gris); font-size:12.5px; font-weight:600; } .bo-feuille > header dd { margin:0; font-weight:700; }
.bo-feuille.is-edition > header { justify-content:flex-start; align-items:center; }
.bo-case { display:grid; gap:3px; } .bo-case span { font-size:12.5px; font-weight:700; color:var(--gris); }
.bo-case input, .bo-lignes input { height:36px; min-width:0; width:100%; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; background:#fff; color:var(--encre); }
.bo-case input:focus, .bo-lignes input:focus { border-color:var(--encre); outline:2px solid var(--bleu-pale); }
.bo-lignes input.is-n { text-align:right; font-variant-numeric:tabular-nums; }
.bo-feuille.is-edition .bo-lignes td { padding:4px 4px; }
.bo-ordre { width:36px; color:var(--gris); }
.bo-effet { font-variant-numeric:tabular-nums; letter-spacing:.02em; }
.bo-feuille > footer { display:flex; flex-wrap:wrap; align-items:center; gap:8px 14px; }
.bo-pied__droite { display:flex; gap:8px; margin-left:auto; }
.bo-note { margin:0; padding:8px 12px; border-left:3px solid var(--kraft); background:var(--pale); color:var(--gris); }
.bo-gestes { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.bo-vide { margin-top:24px; border-color:var(--trait); color:var(--doux); }
.bo-vide.is-clair { display:flex; align-items:center; gap:10px; color:var(--texte); }
.bo-ordre-choix { display:flex; flex-wrap:wrap; align-items:center; gap:10px 16px; margin-top:22px; } .bo-ordre-choix small { color:var(--doux); }
.bo-effets { margin-top:12px; padding:6px 10px 10px; border-radius:16px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); overflow-x:auto; }
.bo-effets tbody th small { display:block; color:var(--gris); font-weight:400; font-size:12.5px; }
.bo-effets tr.is-ouvert > * { background:var(--pale); }
.bo-groupe > * { padding-top:16px !important; border-bottom:2px solid var(--encre) !important; font:800 18px var(--titre) !important; }
.bo-sous > td { padding:6px 0 16px !important; white-space:normal !important; background:var(--pale); }
.bo-sous .bo-feuille { margin:0 8px; } .bo-sous .bo-gestes { margin:10px 8px 0; }
@media (max-width: 1100px) {
  .bo-ligne__tete { grid-template-columns:56px minmax(0, 1fr) auto 22px; gap:4px 12px; }
  .bo-date { grid-row:1 / 4; } .bo-ligne__tete h3 { grid-column:2; } .bo-objet { grid-column:2 / 4; grid-row:2; white-space:normal; }
  .bo-ligne__tete .q-ton { grid-column:2; grid-row:3; justify-self:start; } .bo-mt { grid-column:3; grid-row:1; } .bo-tampon { grid-column:3; grid-row:3; }
  .bo-fleche { grid-column:4; grid-row:1; }
  .bo-ligne__corps { padding-left:18px; }
}
@media (max-width: 767px) {
  .bo-ligne__corps { padding:0 8px 12px; } .bo-feuille { padding:14px 12px; }
  .bo-lignes thead { display:none; } .bo-lignes, .bo-lignes tbody, .bo-lignes tfoot { display:block; }
  .bo-lignes tr { display:grid; grid-template-columns:28px minmax(0, 1fr) auto; gap:2px 8px; padding:8px 0; border-bottom:1px solid var(--filet); }
  .bo-lignes tr > * { padding:0 !important; border:0 !important; white-space:normal !important; }
  .bo-feuille:not(.is-edition) .bo-lignes tbody th { grid-column:2; grid-row:1; } .bo-feuille:not(.is-edition) .bo-lignes td:nth-child(2) { grid-column:2; grid-row:2; color:var(--gris); }
  .bo-feuille:not(.is-edition) .bo-lignes td:nth-child(4) { grid-column:3; grid-row:1; } .bo-feuille:not(.is-edition) .bo-lignes td:nth-child(5), .bo-feuille:not(.is-edition) .bo-lignes td:nth-child(6) { grid-column:2 / -1; color:var(--gris); }
  .bo-feuille.is-edition .bo-lignes tr { grid-template-columns:28px minmax(0, 1fr) minmax(0, 1fr) 40px; } .bo-feuille.is-edition .bo-lignes td:first-child { grid-row:1 / 4; }
  .bo-lignes tfoot tr { grid-template-columns:minmax(0, 1fr) auto; border-top:2px solid var(--encre); } .bo-lignes tfoot td:last-child { display:none; }
  .bo-ordre { text-align:left !important; }
  .bo-pied__droite { width:100%; } .bo-pied__droite > * { flex:1; }
  .bo-effets thead { display:none; } .bo-effets table, .bo-effets tbody { display:block; }
  .bo-effets tbody tr { display:grid; grid-template-columns:minmax(0, 1fr) auto; gap:2px 8px; padding:10px 4px; border-bottom:1px solid var(--filet); }
  .bo-effets tbody tr > * { padding:0 !important; border:0 !important; white-space:normal !important; }
  .bo-effets tbody th { grid-column:1; grid-row:1; } .bo-effets td:nth-child(6) { grid-column:2; grid-row:1; font-weight:700; } .bo-effets td:nth-child(7) { grid-column:2; grid-row:2 / 4; }
  .bo-effets td:first-child, .bo-effets td:nth-child(2), .bo-effets td:nth-child(4), .bo-effets td:nth-child(5) { grid-column:1; color:var(--gris); font-size:13.5px; }
  .bo-effets tr.bo-groupe, .bo-effets tr.bo-sous { display:block; }
}
@media (prefers-reduced-motion: reduce) { .bo-fleche { transition:none; } .bo-ligne__corps { animation:none; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [{ id: "1", lib: "1 · La liasse" }, { id: "2", lib: "2 · Le pointage" }, { id: "3", lib: "3 · Les effets" }];
function App() {
  return (
    <>
      <style>{css}</style>
      <Demo directions={DIRECTIONS} rendu={(d) => (d === "1" ? <Liasse key="1" /> : d === "2" ? <Pointage key="2" /> : <Effets key="3" />)} />
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
