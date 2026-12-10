// Maquette (non livrée) : l'éditeur complet d'une collecte (/collectes/:id) refait de zéro, trois directions de STRUCTURE, dans le langage
// de la table (tapis encre, feuilles blanches, Big Shoulders Display et Familjen Grotesk), comme les enveloppes.
// Rien de l'ancien éditeur : ni onglets du haut, ni barre d'outils collante, ni « checklist », ni volet de circuit, ni bande Exercice.
// On garde seulement les gestes réels de l'éditeur :
//   saisir une grille (Entrée descend, « ? » dans une case demande une précision au client, colonnes calculées, pièce par ligne),
//   bordereaux à répartir (avancement de chaque bordereau), souche de chèques créée d'une plage de numéros, import du grand-livre
//   (chaque ligne proposée dans un tableau, « à classer à la main » sinon), export, récap des demandes envoyé au client,
//   circuit de chaque tableau (demander, valider, renvoyer avec motif), consigne, relance, pièces, historique.
//   1. Le classeur : des intercalaires sur le bord ; la page de garde est le récap ; chaque tableau est une page en grand.
//   2. La table de travail : les tableaux en petites fiches au-dessus ; à droite, le bordereau d'envoi se remplit de ce qu'on demande ;
//      l'import du grand-livre pose des fiches à ranger sur la table.
//   3. Le tableur : la grille occupe tout l'écran, les tableaux en onglets de papier en bas, la ligne choisie en grand au-dessus.
// Données de démonstration ; aucune requête.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft, Bell, Check, ChevronDown, CircleHelp, Download, FileText, History, Inbox, MoreHorizontal, Paperclip, Plus, Send,
  Trash2, Undo2, Upload, X, Archive, Eye, Layers,
} from "lucide-react";

/* ---------------------------------------------------------------- Données */
const nf = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const montant = (v) => (v === "" || v === undefined || v === null || v === "?" ? "" : nf.format(Number(String(v).replace(",", ".")) || 0));
const num = (v) => Number(String(v ?? "").replace(/\s/g, "").replace(",", ".")) || 0;
const pl = (n, m, p = m.endsWith("eau") ? `${m}x` : `${m}s`) => `${n} ${n > 1 ? p : m}`;

const C = (key, label, type = "text", extra = {}) => ({ key, label, type, ...extra });
const MODELES = {
  virements_recus: { label: "Virements reçus", total: "montant", cols: [C("date", "Date", "date"), C("tiers", "Donneur d'ordre"), C("motif", "Motif"), C("montant", "Montant", "number"), C("compte", "Compte crédité")] },
  virements_emis: { label: "Virements émis", total: "montant", cols: [C("date", "Date", "date"), C("tiers", "Bénéficiaire"), C("motif", "Motif"), C("montant", "Montant", "number"), C("compte", "Compte débité")] },
  bordereaux_remise_cheques: {
    label: "Bordereaux de remise de chèques", total: "montant_cheque", groupe: true,
    cols: [C("date", "Date de remise", "date"), C("bordereau", "N° bordereau"), C("montant", "Montant du bordereau", "number"), C("num", "N° chèque"), C("tiers", "Client émetteur"), C("montant_cheque", "Montant du chèque", "number")],
  },
  souche_cheques: { label: "Souche de chèques", total: "montant", souche: true, cols: [C("num", "N° chèque"), C("date", "Date", "date"), C("tiers", "Bénéficiaire"), C("motif", "Motif"), C("montant", "Montant", "number")] },
  chiffre_affaires: {
    label: "Chiffre d'affaires", total: "ttc",
    cols: [C("date", "Date", "date"), C("facture", "N° facture"), C("tiers", "Client"), C("ht", "Montant HT", "number"), C("tva", "TVA", "number"), C("ttc", "TTC", "number", { calcule: (r) => (r.ht === "" && r.tva === "" ? "" : num(r.ht) + num(r.tva)) })],
  },
  etat_caisse: { label: "État de caisse", total: null, cols: [C("date", "Date", "date"), C("libelle", "Libellé"), C("entree", "Entrée", "number"), C("sortie", "Sortie", "number"), C("solde", "Solde", "number", { calcule: "solde" })] },
};
const ETAT = {
  pas_demande: { lib: "Pas encore demandé", ton: "gris", teinte: "#AEB6C0" },
  chez_client: { lib: "Chez le client", ton: "ambre", teinte: "#D8B878" },
  transmis: { lib: "À examiner", ton: "bleu", teinte: "#7C93F7" },
  a_corriger: { lib: "Renvoyé", ton: "rouge", teinte: "#C2412B" },
  valide: { lib: "Validé", ton: "vert", teinte: "#2F7A55" },
};
const R = (o) => ({ id: Math.random().toString(36).slice(2), piece: false, ...o });
const TABLEAUX0 = [
  { key: "virements_recus", etat: "transmis", lignes: [
    R({ date: "2026-11-03", tiers: "Atlas Distribution", motif: "Facture F-1182", montant: "12500", compte: "BIAT 0451", piece: true }),
    R({ date: "2026-11-09", tiers: "Société Lumen", motif: "Acompte commande", montant: "4800", compte: "BIAT 0451", piece: true }),
    R({ date: "2026-11-14", tiers: "?", motif: "Virement sans référence", montant: "2350.5", compte: "STB 2210" }),
    R({ date: "2026-11-21", tiers: "Les Berges Immobilier", motif: "Facture F-1197", montant: "9100", compte: "BIAT 0451", piece: true }),
    R({ date: "2026-11-27", tiers: "Imprimerie Nour", motif: "", montant: "1640", compte: "STB 2210" }),
  ] },
  { key: "virements_emis", etat: "valide", lignes: [
    R({ date: "2026-11-05", tiers: "STEG", motif: "Électricité octobre", montant: "1284.6", compte: "BIAT 0451", piece: true }),
    R({ date: "2026-11-12", tiers: "Transports Sahel", motif: "Fret export", montant: "6350", compte: "BIAT 0451", piece: true }),
    R({ date: "2026-11-28", tiers: "CNSS", motif: "Cotisations T3", montant: "8920.4", compte: "STB 2210", piece: true }),
  ] },
  { key: "bordereaux_remise_cheques", etat: "chez_client", lignes: [
    R({ date: "2026-11-08", bordereau: "REM-0481", montant: "6450", num: "771201", tiers: "Carthage Digital", montant_cheque: "2500" }),
    R({ date: "2026-11-08", bordereau: "REM-0481", montant: "", num: "771202", tiers: "Medina Textile", montant_cheque: "3950" }),
    R({ date: "2026-11-19", bordereau: "REM-0482", montant: "12000", num: "550317", tiers: "Djerba Évasion", montant_cheque: "4000" }),
    R({ date: "2026-11-19", bordereau: "REM-0482", montant: "", num: "550318", tiers: "Atlas Conseil", montant_cheque: "5000" }),
  ] },
  { key: "souche_cheques", etat: "pas_demande", lignes: [] },
  { key: "chiffre_affaires", etat: "pas_demande", lignes: [
    R({ date: "2026-11-02", facture: "F-2026-311", tiers: "Atlas Distribution", ht: "10504.2", tva: "1995.8" }),
    R({ date: "2026-11-16", facture: "F-2026-312", tiers: "Les Berges Immobilier", ht: "7647.06", tva: "?" }),
  ] },
  { key: "etat_caisse", etat: "a_corriger", motif: "Le solde de départ manque : ajoutez la première ligne.", lignes: [
    R({ date: "2026-11-04", libelle: "Achat fournitures", entree: "", sortie: "86.4" }),
    R({ date: "2026-11-18", libelle: "Recette comptoir", entree: "420", sortie: "" }),
  ] },
];
const GRAND_LIVRE = [
  { id: "g1", date: "2026-11-06", libelle: "VIR RECU ATLAS DISTRIB F1190", montant: "3200", vers: "virements_recus" },
  { id: "g2", date: "2026-11-11", libelle: "VIR EMIS TUNISIE TELECOM", montant: "245.9", vers: "virements_emis" },
  { id: "g3", date: "2026-11-15", libelle: "REM CHQ BORD 0483", montant: "7300", vers: "bordereaux_remise_cheques" },
  { id: "g4", date: "2026-11-17", libelle: "FRAIS TENUE DE COMPTE", montant: "18", vers: null },
  { id: "g5", date: "2026-11-23", libelle: "VIR RECU SOCIETE LUMEN SOLDE", montant: "5200", vers: "virements_recus" },
  { id: "g6", date: "2026-11-03", libelle: "VIR RECU ATLAS DISTRIBUTION F-1182", montant: "12500", vers: "virements_recus", deja: true },
];
const PIECES0 = [
  { id: "p1", texte: "Relevé BIAT de novembre", cat: "Client", fournie: true },
  { id: "p2", texte: "Facture Imprimerie Nour du 27 novembre", cat: "Fournisseur", fournie: false },
];
const HISTOIRE0 = [
  ["2 déc.", "Youssef Karray", "Collecte créée, 6 tableaux"],
  ["2 déc.", "Youssef Karray", "Demandé au client : virements reçus, bordereaux de chèques, état de caisse"],
  ["6 déc.", "Nabil Gharbi (client)", "Transmis : virements émis"],
  ["7 déc.", "Youssef Karray", "Validé : virements émis"],
  ["8 déc.", "Youssef Karray", "Renvoyé : état de caisse (solde de départ)"],
  ["9 déc.", "Nabil Gharbi (client)", "Transmis : virements reçus (incomplet)"],
];

/* ---------------------------------------------------------------- Règles */
function lignesCalculees(m, lignes) {
  let solde = 0;
  return lignes.map((r) => {
    const o = { ...r };
    for (const c of m.cols) {
      if (c.calcule === "solde") { solde += num(r.entree) - num(r.sortie); o[c.key] = r.entree === "" && r.sortie === "" ? "" : solde; }
      else if (c.calcule) o[c.key] = c.calcule(r);
    }
    return o;
  });
}
/** Une case manque si elle porte « ? » ou si elle est vide sur une ligne commencée. */
function manques(t) {
  const m = MODELES[t.key];
  const n = [];
  t.lignes.forEach((r, i) => m.cols.forEach((c) => {
    if (c.calcule || (m.groupe && c.key === "montant")) return;
    if (r[c.key] === "?" || r[c.key] === "") n.push({ i, col: c.key });
  }));
  return n;
}
function bordereaux(t) {
  const g = new Map();
  for (const r of t.lignes) {
    if (!r.bordereau) continue;
    const b = g.get(r.bordereau) ?? { num: r.bordereau, attendu: 0, saisi: 0, n: 0 };
    if (num(r.montant)) b.attendu = num(r.montant);
    b.saisi += num(r.montant_cheque);
    b.n += 1;
    g.set(r.bordereau, b);
  }
  return [...g.values()];
}

function useEditeur() {
  const [tableaux, setTableaux] = useState(TABLEAUX0);
  const [pieces, setPieces] = useState(PIECES0);
  const [histoire, setHistoire] = useState(HISTOIRE0);
  const [consigne, setConsigne] = useState("Joignez le relevé des deux banques et les factures des virements de plus de 5 000 TND.");
  const [annonce, setAnnonce] = useState(null);
  const [relance, setRelance] = useState("il y a 3 jours");
  const dire = (texte, annuler) => setAnnonce({ texte, annuler, k: Date.now() });
  const noter = (t) => setHistoire((h) => [...h, ["10 déc.", "Mohamed Ayedi", t]]);
  const maj = (key, f) => setTableaux((l) => l.map((t) => (t.key === key ? f(t) : t)));
  const lib = (key) => MODELES[key].label.toLowerCase();
  const act = {
    cellule: (key, id, col, v) => maj(key, (t) => ({ ...t, lignes: t.lignes.map((r) => (r.id === id ? { ...r, [col]: v } : r)) })),
    ajouter: (key, apres) => {
      const r = R(Object.fromEntries(MODELES[key].cols.map((c) => [c.key, ""])));
      maj(key, (t) => {
        const i = apres ? t.lignes.findIndex((x) => x.id === apres) + 1 : t.lignes.length;
        return { ...t, lignes: [...t.lignes.slice(0, i), r, ...t.lignes.slice(i)] };
      });
      return r.id;
    },
    retirer: (key, id) => maj(key, (t) => ({ ...t, lignes: t.lignes.filter((r) => r.id !== id) })),
    piece: (key, id) => maj(key, (t) => ({ ...t, lignes: t.lignes.map((r) => (r.id === id ? { ...r, piece: !r.piece } : r)) })),
    souche: (du, au) => {
      const n = Math.min(Math.max(0, au - du + 1), 50);
      maj("souche_cheques", (t) => ({ ...t, lignes: Array.from({ length: n }, (_, i) => R({ num: String(du + i), date: "", tiers: "", motif: "", montant: "" })) }));
      noter(`Souche de chèques : ${n} chèques créés (n° ${du} à ${au})`);
      dire(`${pl(n, "chèque")} créé${n > 1 ? "s" : ""} dans la souche`);
    },
    importer: (choix) => {
      for (const [key, lignes] of Object.entries(choix)) {
        maj(key, (t) => ({ ...t, lignes: [...t.lignes, ...lignes.map((g) => R(ligneDepuis(key, g)))] }));
      }
      const n = Object.values(choix).flat().length;
      noter(`Import du grand-livre : ${pl(n, "ligne rangée", "lignes rangées")}`);
      dire(`${pl(n, "ligne rangée", "lignes rangées")} dans les tableaux`);
    },
    demander: (keys) => {
      setTableaux((l) => l.map((t) => (keys.includes(t.key) ? { ...t, etat: "chez_client", motif: undefined } : t)));
      noter(`Demandé au client : ${keys.map(lib).join(", ")}`);
      dire(keys.length > 1 ? `${pl(keys.length, "tableau demandé", "tableaux demandés")} au client` : `« ${MODELES[keys[0]].label} » demandé au client`);
    },
    valider: (key) => {
      const avant = tableaux.find((t) => t.key === key);
      maj(key, (t) => ({ ...t, etat: "valide" }));
      noter(`Validé : ${lib(key)}`);
      dire(`« ${MODELES[key].label} » validé`, () => (maj(key, () => avant), setAnnonce(null)));
    },
    renvoyer: (key, motif) => {
      maj(key, (t) => ({ ...t, etat: "a_corriger", motif }));
      noter(`Renvoyé : ${lib(key)} (${motif})`);
      dire(`« ${MODELES[key].label} » renvoyé au client`);
    },
    exporter: (key, format) => dire(`« ${MODELES[key].label} » exporté en ${format}`),
    relancer: () => (setRelance("à l'instant"), noter("Relance envoyée à Nabil Gharbi"), dire("Relance envoyée à Nabil Gharbi")),
    demanderPiece: (texte, cat) => (setPieces((p) => [...p, { id: Math.random().toString(36), texte, cat, fournie: false }]), dire("Pièce demandée au client")),
    retirerPiece: (id) => setPieces((p) => p.filter((x) => x.id !== id)),
    consigne: (v) => (setConsigne(v), dire(v ? "Consigne enregistrée : le client la voit" : "Consigne retirée")),
  };
  return { tableaux, pieces, histoire, consigne, relance, annonce, setAnnonce, act };
}
function ligneDepuis(key, g) {
  const base = Object.fromEntries(MODELES[key].cols.map((c) => [c.key, ""]));
  if (key === "bordereaux_remise_cheques") return { ...base, date: g.date, bordereau: (g.libelle.match(/\d{4}/) ?? [""])[0] ? `REM-${g.libelle.match(/\d{4}/)[0]}` : "", montant: g.montant };
  if (key === "etat_caisse") return { ...base, date: g.date, libelle: g.libelle, sortie: g.montant };
  if (key === "chiffre_affaires") return { ...base, date: g.date, tiers: g.libelle, ht: g.montant };
  return { ...base, date: g.date, motif: g.libelle, montant: g.montant };
}

/* ---------------------------------------------------------------- Pièces communes */
const dateCourte = (iso) => (iso ? `${+iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
const Ton = ({ etat }) => <span className={`q-ton is-${ETAT[etat].ton}`}>{ETAT[etat].lib}</span>;

function Coin() {
  return (
    <div className="q-coin">
      <a className="q-retour" href="./t-collectes.html?d=1"><ArrowLeft aria-hidden="true" />Les collectes</a>
      <span className="q-coin__outils">
        <button type="button" className="q-pastille is-claire"><span className="q-point" aria-hidden="true" />Sahara Export</button>
        <button type="button" className="q-pastille"><CircleHelp aria-hidden="true" />Aide</button>
        <button type="button" className="q-pastille"><Inbox aria-hidden="true" />Courrier <b>3</b></button>
        <span className="q-avatar" title="Mohamed Ayedi">MA</span>
      </span>
    </div>
  );
}
function Menu({ libelle, items, icone: Icone = MoreHorizontal, texte }) {
  const [ouvert, setOuvert] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!ouvert) return undefined;
    const f = (e) => !ref.current?.contains(e.target) && setOuvert(false);
    document.addEventListener("pointerdown", f);
    return () => document.removeEventListener("pointerdown", f);
  }, [ouvert]);
  return (
    <span className="q-menu" ref={ref}>
      <button type="button" className={texte ? "q-b is-petit" : "q-menu__bouton"} aria-label={texte ? undefined : libelle} aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}>
        <Icone aria-hidden="true" />{texte}
      </button>
      {ouvert && (
        <ul className="q-menu__liste" role="menu">
          {items.map((it) => (
            <li key={it.lib} role="menuitem" tabIndex={0} className={it.rouge ? "is-rouge" : ""} onClick={() => (it.onClick?.(), setOuvert(false))}>
              <it.icone aria-hidden="true" />{it.lib}
            </li>
          ))}
        </ul>
      )}
    </span>
  );
}
function Annonce({ a, onFin }) {
  useEffect(() => {
    if (!a) return undefined;
    const t = setTimeout(onFin, a.annuler ? 6000 : 2600);
    return () => clearTimeout(t);
  }, [a, onFin]);
  if (!a) return null;
  return (
    <div className="q-annonce" role="status" key={a.k}>
      <Check aria-hidden="true" />{a.texte}
      {a.annuler && <button type="button" className="q-lien" onClick={a.annuler}><Undo2 aria-hidden="true" />Annuler</button>}
    </div>
  );
}
function Voile({ libelle, onFermer, children, large }) {
  useEffect(() => {
    const f = (e) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  }, [onFermer]);
  return (
    <div className="q-voile" onClick={onFermer}>
      <div className={`q-grande u-grande ${large ? "is-large" : ""}`} role="dialog" aria-modal="true" aria-label={libelle} style={{ "--teinte": "var(--kraft)" }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

/** La grille : dense, montants alignés ; Entrée ou ↓ descend (une ligne s'ajoute en bas), ↑ remonte ; « ? » demande une précision. */
function Grille({ t, act, editable, choisie, onChoisir, dense }) {
  const m = MODELES[t.key];
  const lignes = lignesCalculees(m, t.lignes);
  const trous = new Set(manques(t).map((x) => `${x.i}:${x.col}`));
  const total = m.total ? lignes.reduce((s, r) => s + num(r[m.total]), 0) : null;
  const ref = useRef(null);
  const [focus, setFocus] = useState(null);
  const aller = (i, col) => requestAnimationFrame(() => ref.current?.querySelector(`[data-i="${i}"][data-c="${col}"]`)?.focus());
  const clavier = (e, i, col) => {
    if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      if (i === t.lignes.length - 1) act.ajouter(t.key);
      aller(i + 1, col);
    } else if (e.key === "ArrowUp" && i > 0) { e.preventDefault(); aller(i - 1, col); }
  };
  return (
    <div className={`u-cadre ${dense ? "is-dense" : ""}`} ref={ref}>
      <table className="u-table">
        <caption className="sr-only">{m.label}</caption>
        <thead>
          <tr>
            <th scope="col" className="u-n">#</th>
            {m.cols.map((c) => <th key={c.key} scope="col" className={c.type === "number" ? "is-nombre" : ""}>{c.label}</th>)}
            <th scope="col" className="u-act"><span className="sr-only">Pièce et actions</span></th>
          </tr>
        </thead>
        <tbody>
          {lignes.length === 0 && <tr><td colSpan={m.cols.length + 2} className="u-vide">Aucune ligne.</td></tr>}
          {lignes.map((r, i) => {
            const debutGroupe = m.groupe && r.bordereau && r.bordereau !== lignes[i - 1]?.bordereau;
            return (
              <tr key={r.id} className={`${choisie === r.id ? "is-choisie" : ""} ${debutGroupe && i > 0 ? "is-groupe" : ""}`} onClick={() => onChoisir?.(r.id)}>
                <td className="u-n">{i + 1}</td>
                {m.cols.map((c) => {
                  const v = r[c.key];
                  const q = v === "?";
                  const trou = trous.has(`${i}:${c.key}`);
                  const affiche = c.type === "number" ? montant(v) : c.type === "date" && !editable ? dateCourte(v) : v;
                  return (
                    <td key={c.key} className={`${c.type === "number" ? "is-nombre" : ""} ${trou ? "is-trou" : ""} ${c.calcule ? "is-calcule" : ""}`}>
                      {editable && !c.calcule ? (
                        <input
                          data-i={i} data-c={c.key} aria-label={`${c.label}, ligne ${i + 1}`}
                          type={c.type === "date" ? "date" : "text"} inputMode={c.type === "number" ? "decimal" : undefined}
                          value={q ? "?" : c.type === "number" && focus !== `${r.id}:${c.key}` ? montant(v) : v ?? ""} placeholder={trou ? "?" : ""}
                          onFocus={() => (setFocus(`${r.id}:${c.key}`), onChoisir?.(r.id))}
                          onBlur={() => setFocus(null)}
                          onChange={(e) => act.cellule(t.key, r.id, c.key, e.target.value)}
                          onKeyDown={(e) => clavier(e, i, c.key)}
                        />
                      ) : q ? <span className="u-q" title="Précision demandée au client">?</span> : affiche}
                    </td>
                  );
                })}
                <td className="u-act">
                  <button type="button" className={`u-mini ${r.piece ? "is-piece" : ""}`} aria-label={r.piece ? "Pièce jointe : la voir" : "Joindre la pièce de cette ligne"} title={r.piece ? "Pièce jointe" : "Joindre une pièce"} onClick={(e) => (e.stopPropagation(), act.piece(t.key, r.id))}><Paperclip aria-hidden="true" /></button>
                  {editable && <button type="button" className="u-mini" aria-label={`Supprimer la ligne ${i + 1}`} onClick={(e) => (e.stopPropagation(), act.retirer(t.key, r.id))}><Trash2 aria-hidden="true" /></button>}
                </td>
              </tr>
            );
          })}
        </tbody>
        {lignes.length > 0 && (
          <tfoot>
            <tr>
              <td className="u-n" />
              {m.cols.map((c, j) => <td key={c.key} className={c.type === "number" ? "is-nombre" : ""}>{j === 0 ? pl(lignes.length, "ligne") : c.key === m.total ? nf.format(total) : ""}</td>)}
              <td />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** Ce qui précède la grille selon le tableau : avancement des bordereaux, plage de la souche, motif du renvoi. */
function AvantGrille({ t, act }) {
  const [du, setDu] = useState("4410051");
  const [au, setAu] = useState("4410075");
  const m = MODELES[t.key];
  return (
    <>
      {t.etat === "a_corriger" && t.motif && <p className="u-motif"><b>Renvoyé au client :</b> {t.motif}</p>}
      {m.groupe && (
        <ul className="u-bordereaux" aria-label="Avancement des bordereaux">
          {bordereaux(t).map((b) => {
            const ok = Math.abs(b.attendu - b.saisi) < 0.001;
            return (
              <li key={b.num} className={ok ? "is-ok" : ""}>
                <b>{b.num}</b>
                <span className="u-jauge"><i style={{ width: `${Math.min(100, (b.saisi / (b.attendu || 1)) * 100)}%` }} /></span>
                <small>{ok ? `${nf.format(b.saisi)} réparti, ${pl(b.n, "chèque")}` : `${nf.format(b.saisi)} sur ${nf.format(b.attendu)} ; reste ${nf.format(b.attendu - b.saisi)}`}</small>
              </li>
            );
          })}
        </ul>
      )}
      {m.souche && t.lignes.length === 0 && (
        <form className="u-souche" onSubmit={(e) => (e.preventDefault(), act.souche(+du, +au))}>
          <span>Numéros de la souche : une ligne sera créée par chèque.</span>
          <label>Du n° <input value={du} onChange={(e) => setDu(e.target.value)} inputMode="numeric" /></label>
          <label>au n° <input value={au} onChange={(e) => setAu(e.target.value)} inputMode="numeric" /></label>
          <button type="submit" className="q-b is-petit is-plein" disabled={+au < +du}>Créer {Math.max(0, +au - +du + 1)} lignes</button>
        </form>
      )}
    </>
  );
}

/** Le verdict sur un tableau : demander, valider, renvoyer avec un motif. */
function Verdict({ t, act, compact }) {
  const [renvoi, setRenvoi] = useState(false);
  const [motif, setMotif] = useState("");
  const n = manques(t).length;
  useEffect(() => (setRenvoi(false), setMotif("")), [t.key]);
  if (t.etat === "transmis")
    return renvoi ? (
      <form className="u-renvoi" onSubmit={(e) => (e.preventDefault(), motif.trim() && act.renvoyer(t.key, motif.trim()))}>
        <label htmlFor={`m-${t.key}`}>Ce que le client doit corriger</label>
        <textarea id={`m-${t.key}`} rows={2} value={motif} autoFocus onChange={(e) => setMotif(e.target.value)} />
        <span className="u-verdict"><button type="button" className="q-b is-petit" onClick={() => setRenvoi(false)}>Annuler</button><span className="u-reste" /><button type="submit" className="q-b is-petit is-rouge" disabled={!motif.trim()}><Undo2 aria-hidden="true" />Renvoyer au client</button></span>
      </form>
    ) : (
      <div className="u-verdict">
        {!compact && <span className="q-doux">{n ? `${pl(n, "case")} à compléter par le client.` : "Tableau complet."}</span>}
        <span className="u-reste" />
        <button type="button" className="q-b is-petit" onClick={() => (setRenvoi(true), setMotif(n ? `Complétez les ${pl(n, "case vide", "cases vides")} du tableau.` : ""))}><Undo2 aria-hidden="true" />Renvoyer…</button>
        <button type="button" className="q-b is-petit is-vert" onClick={() => act.valider(t.key)}><Check aria-hidden="true" />Valider ce tableau</button>
      </div>
    );
  if (t.etat === "pas_demande")
    return (
      <div className="u-verdict">
        {!compact && <span className="q-doux">{t.lignes.length ? `Préparé par le cabinet${n ? ` ; ${pl(n, "précision")} à demander` : ""}.` : "Vide : le client le remplira."}</span>}
        <span className="u-reste" />
        <button type="button" className="q-b is-petit is-plein" onClick={() => act.demander([t.key])}><Send aria-hidden="true" />Demander au client</button>
      </div>
    );
  return <div className="u-verdict"><span className="q-doux">{t.etat === "valide" ? "Validé : le client ne peut plus le modifier." : t.etat === "a_corriger" ? "Le client corrige." : "Le client le remplit."}</span></div>;
}

function Outils({ t, act, onImporter, onHistoire }) {
  return (
    <span className="u-outils">
      <button type="button" className="q-b is-petit" onClick={onImporter}><Upload aria-hidden="true" />Importer le grand-livre</button>
      <Menu libelle="Exporter" texte="Exporter" icone={Download} items={[{ lib: "Classeur Excel", icone: FileText, onClick: () => act.exporter(t.key, "Excel") }, { lib: "PDF pour le dossier", icone: FileText, onClick: () => act.exporter(t.key, "PDF") }]} />
      {onHistoire && <button type="button" className="q-b is-petit" onClick={onHistoire}><History aria-hidden="true" />Historique</button>}
    </span>
  );
}

/** Import du grand-livre : chaque ligne est proposée dans un tableau ; celles déjà saisies sont écartées. */
function ImportGrandLivre({ tableaux, onFermer, onRanger }) {
  const [choix, setChoix] = useState(() => Object.fromEntries(GRAND_LIVRE.map((g) => [g.id, g.deja ? null : g.vers])));
  const nb = Object.values(choix).filter(Boolean).length;
  const ranger = () => {
    const par = {};
    for (const g of GRAND_LIVRE) if (choix[g.id]) (par[choix[g.id]] ??= []).push(g);
    onRanger(par);
    onFermer();
  };
  return (
    <Voile libelle="Importer le grand-livre" onFermer={onFermer} large>
      <header className="u-grande__tete">
        <div><h2>Le grand-livre de novembre</h2><p>{pl(GRAND_LIVRE.length, "ligne lue", "lignes lues")} dans le PDF. Choisissez le tableau de chacune ; rien n'est rangé avant votre accord.</p></div>
        <button type="button" className="q-fermer" aria-label="Fermer" onClick={onFermer}><X aria-hidden="true" /></button>
      </header>
      <ul className="u-gl">
        {GRAND_LIVRE.map((g) => (
          <li key={g.id} className={g.deja ? "is-deja" : !choix[g.id] ? "is-libre" : ""}>
            <span className="u-gl__ligne"><small>{dateCourte(g.date)}</small><b>{g.libelle}</b><span className="is-nombre">{montant(g.montant)}</span></span>
            {g.deja ? <span className="q-doux">Déjà dans les virements reçus</span> : (
              <span className="u-chips" role="radiogroup" aria-label={`Tableau pour ${g.libelle}`}>
                {tableaux.filter((t) => t.key !== "souche_cheques").map((t) => (
                  <button key={t.key} type="button" role="radio" aria-checked={choix[g.id] === t.key} onClick={() => setChoix((c) => ({ ...c, [g.id]: c[g.id] === t.key ? null : t.key }))}>{MODELES[t.key].label}</button>
                ))}
                {!choix[g.id] && <span className="u-alamain">À classer à la main</span>}
              </span>
            )}
          </li>
        ))}
      </ul>
      <footer className="u-pied"><span className="u-reste" /><button type="button" className="q-b" onClick={onFermer}>Annuler</button><button type="button" className="q-b is-plein" disabled={!nb} onClick={ranger}>Ranger {pl(nb, "ligne")}</button></footer>
    </Voile>
  );
}

function Historique({ histoire, onFermer }) {
  return (
    <Voile libelle="Historique" onFermer={onFermer}>
      <header className="u-grande__tete"><div><h2>Ce qui est arrivé à la collecte</h2></div><button type="button" className="q-fermer" aria-label="Fermer" onClick={onFermer}><X aria-hidden="true" /></button></header>
      <ol className="u-histoire">{[...histoire].reverse().map(([d, qui, quoi], i) => <li key={i}><b>{d}</b> {qui} : {quoi}</li>)}</ol>
    </Voile>
  );
}

/** Le récap : ce qui part au client (tableaux à demander, précisions, pièces), la consigne, les pièces. */
function Recap({ e, onAller }) {
  const { tableaux, pieces, consigne, act } = e;
  const aDemander = tableaux.filter((t) => t.etat === "pas_demande");
  const [coches, setCoches] = useState(() => aDemander.map((t) => t.key));
  const [texte, setTexte] = useState("");
  const [cat, setCat] = useState("Client");
  const [cons, setCons] = useState(consigne);
  useEffect(() => setCoches((c) => c.filter((k) => aDemander.some((t) => t.key === k))), [tableaux]); // eslint-disable-line
  return (
    <div className="u-recap">
      <section>
        <h3>À envoyer au client</h3>
        {aDemander.length === 0 ? <p className="q-doux">Tout est déjà demandé.</p> : (
          <ul className="u-coches">
            {aDemander.map((t) => {
              const n = manques(t).length;
              return (
                <li key={t.key}>
                  <label><input type="checkbox" checked={coches.includes(t.key)} onChange={(ev) => setCoches((c) => (ev.target.checked ? [...c, t.key] : c.filter((k) => k !== t.key)))} />
                    <span><b>{MODELES[t.key].label}</b><small>{t.lignes.length ? `${pl(t.lignes.length, "ligne préparée", "lignes préparées")}${n ? `, ${pl(n, "précision")}` : ""}` : "À remplir entièrement"}</small></span></label>
                  {onAller && <button type="button" className="q-lien" onClick={() => onAller(t.key)}>Voir</button>}
                </li>
              );
            })}
          </ul>
        )}
        {aDemander.length > 0 && <button type="button" className="q-b is-plein" disabled={!coches.length} onClick={() => act.demander(coches)}><Send aria-hidden="true" />Envoyer {pl(coches.length, "tableau")} au client</button>}
      </section>
      <section>
        <h3>Consigne au client</h3>
        <textarea rows={2} value={cons} onChange={(ev) => setCons(ev.target.value)} aria-label="Consigne au client" />
        {cons !== consigne && <button type="button" className="q-b is-petit" onClick={() => act.consigne(cons.trim())}>Enregistrer la consigne</button>}
      </section>
      <section>
        <h3>Pièces demandées</h3>
        <ul className="u-pieces">
          {pieces.map((p) => <li key={p.id} className={p.fournie ? "is-fournie" : ""}><span className="u-coche" aria-hidden="true" /><span><b>{p.texte}</b><small>Pièce {p.cat.toLowerCase()}{p.fournie ? ", fournie" : ""}</small></span>{!p.fournie && <button type="button" className="u-mini" aria-label={`Retirer ${p.texte}`} onClick={() => act.retirerPiece(p.id)}><Trash2 aria-hidden="true" /></button>}</li>)}
        </ul>
        <form className="u-demande" onSubmit={(ev) => (ev.preventDefault(), texte.trim() && (act.demanderPiece(texte.trim(), cat), setTexte("")))}>
          <input value={texte} onChange={(ev) => setTexte(ev.target.value)} placeholder="Demander une pièce : facture, contrat, relevé…" aria-label="Pièce à demander" />
          <span className="u-bascule" role="radiogroup" aria-label="Pièce client ou fournisseur">{["Client", "Fournisseur"].map((v) => <button key={v} type="button" role="radio" aria-checked={cat === v} onClick={() => setCat(v)}>{v}</button>)}</span>
          <button type="submit" className="q-b is-petit is-plein" disabled={!texte.trim()}>Demander</button>
        </form>
      </section>
    </div>
  );
}

function Entete({ e, onHistoire }) {
  const examiner = e.tableaux.filter((t) => t.etat === "transmis").length;
  const client = e.tableaux.filter((t) => ["chez_client", "a_corriger"].includes(t.etat)).length;
  return (
    <header className="u-tete">
      <div>
        <span className="u-code">SHX</span>
        <h1>Sahara Export, novembre 2026</h1>
        <p>{pl(examiner, "tableau")} à examiner, {client} chez le client ; à rendre avant le 15 déc. Relancé {e.relance}. Suivie par Youssef Karray, interlocuteur Nabil Gharbi.</p>
      </div>
      <span className="u-tete__actions">
        <button type="button" className="q-b is-clair is-petit" onClick={e.act.relancer}><Bell aria-hidden="true" />Relancer</button>
        <Menu libelle="Autres actions" items={[
          { lib: "Voir comme le client", icone: Eye },
          { lib: "Historique", icone: History, onClick: onHistoire },
          { lib: "Archiver la collecte", icone: Archive },
        ]} />
      </span>
    </header>
  );
}

/* ---------------------------------------------------------------- 1. Le classeur */
function Classeur() {
  const e = useEditeur();
  const [page, setPage] = useState("virements_recus");
  const [imp, setImp] = useState(false);
  const [hist, setHist] = useState(false);
  const t = e.tableaux.find((x) => x.key === page);
  return (
    <div className="q-page">
      <Coin />
      <Entete e={e} onHistoire={() => setHist(true)} />
      <div className="u-classeur">
        <nav className="u-intercalaires" aria-label="Pages du classeur">
          <button type="button" aria-current={page === "garde" ? "page" : undefined} className="is-garde" onClick={() => setPage("garde")}>
            <b>Page de garde</b><small>Récap, consigne, pièces</small>
          </button>
          {e.tableaux.map((x) => {
            const n = manques(x).length;
            return (
              <button key={x.key} type="button" aria-current={page === x.key ? "page" : undefined} style={{ "--onglet": ETAT[x.etat].teinte }} onClick={() => setPage(x.key)}>
                <b>{MODELES[x.key].label}</b>
                <small>{ETAT[x.etat].lib}{x.lignes.length ? `, ${pl(x.lignes.length, "ligne")}` : ""}{n ? `, ${n} ?` : ""}</small>
              </button>
            );
          })}
        </nav>
        <section className="u-page" key={page} aria-label={t ? MODELES[t.key].label : "Page de garde"}>
          {t ? (
            <>
              <header className="u-page__tete">
                <div><h2>{MODELES[t.key].label}</h2><Ton etat={t.etat} /></div>
                <Outils t={t} act={e.act} onImporter={() => setImp(true)} />
              </header>
              <AvantGrille t={t} act={e.act} />
              <Grille t={t} act={e.act} editable={t.etat !== "valide"} />
              {t.etat !== "valide" && <button type="button" className="q-lien u-ajout" onClick={() => e.act.ajouter(t.key)}><Plus aria-hidden="true" />Ajouter une ligne</button>}
              <footer className="u-page__pied"><Verdict t={t} act={e.act} /></footer>
            </>
          ) : (
            <>
              <header className="u-page__tete"><div><h2>Page de garde</h2></div></header>
              <Recap e={e} onAller={setPage} />
            </>
          )}
        </section>
      </div>
      {imp && <ImportGrandLivre tableaux={e.tableaux} onFermer={() => setImp(false)} onRanger={e.act.importer} />}
      {hist && <Historique histoire={e.histoire} onFermer={() => setHist(false)} />}
      <Annonce a={e.annonce} onFin={() => e.setAnnonce(null)} />
    </div>
  );
}

/* ---------------------------------------------------------------- 2. La table de travail */
function TableDeTravail() {
  const e = useEditeur();
  const [cle, setCle] = useState("virements_recus");
  const [fiches, setFiches] = useState([]);
  const [hist, setHist] = useState(false);
  const t = e.tableaux.find((x) => x.key === cle);
  const aDemander = e.tableaux.filter((x) => x.etat === "pas_demande");
  const ranger = (g, key) => {
    e.act.importer({ [key]: [g] });
    setFiches((l) => l.filter((x) => x.id !== g.id));
  };
  return (
    <div className="q-page">
      <Coin />
      <Entete e={e} onHistoire={() => setHist(true)} />
      <ul className="u-fiches" aria-label="Tableaux de la collecte">
        {e.tableaux.map((x, k) => {
          const n = manques(x).length;
          return (
            <li key={x.key} style={{ "--k": k, "--onglet": ETAT[x.etat].teinte }}>
              <button type="button" className="u-fiche" aria-pressed={cle === x.key} onClick={() => setCle(x.key)}>
                <b>{MODELES[x.key].label}</b>
                <Ton etat={x.etat} />
                <small>{x.lignes.length ? pl(x.lignes.length, "ligne") : "Vide"}{n ? `, ${n} ?` : ""}</small>
              </button>
            </li>
          );
        })}
      </ul>
      {fiches.length > 0 && (
        <section className="u-tri" aria-label="Lignes du grand-livre à ranger">
          <h3>À ranger <small>{pl(fiches.length, "ligne")} du grand-livre ; posez chacune dans son tableau.</small></h3>
          <ul>
            {fiches.map((g, k) => (
              <li key={g.id} style={{ "--k": k }} className={g.deja ? "is-deja" : ""}>
                <small>{dateCourte(g.date)}</small><b>{g.libelle}</b><span className="is-nombre">{montant(g.montant)}</span>
                {g.deja ? <span className="q-doux">Déjà saisie. <button type="button" className="q-lien" onClick={() => setFiches((l) => l.filter((x) => x.id !== g.id))}>Écarter</button></span> : (
                  <span className="u-chips">
                    {g.vers && <button type="button" className="is-propose" onClick={() => ranger(g, g.vers)}><Check aria-hidden="true" />{MODELES[g.vers].label}</button>}
                    <Menu libelle="Autre tableau" texte={g.vers ? "Ailleurs" : "Choisir le tableau"} icone={Layers} items={e.tableaux.filter((x) => x.key !== "souche_cheques" && x.key !== g.vers).map((x) => ({ lib: MODELES[x.key].label, icone: FileText, onClick: () => ranger(g, x.key) }))} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="u-travail">
        <section className="u-feuille" key={cle} style={{ "--onglet": ETAT[t.etat].teinte }} aria-label={MODELES[t.key].label}>
          <header className="u-page__tete">
            <div><h2>{MODELES[t.key].label}</h2><Ton etat={t.etat} /></div>
            <Outils t={t} act={e.act} onImporter={() => setFiches(GRAND_LIVRE)} onHistoire={() => setHist(true)} />
          </header>
          <AvantGrille t={t} act={e.act} />
          <Grille t={t} act={e.act} editable={t.etat !== "valide"} />
          {t.etat !== "valide" && <button type="button" className="q-lien u-ajout" onClick={() => e.act.ajouter(t.key)}><Plus aria-hidden="true" />Ajouter une ligne</button>}
          <footer className="u-page__pied"><Verdict t={t} act={e.act} /></footer>
        </section>
        <aside className="u-bordereau" aria-label="Bordereau d'envoi au client">
          <h3>Le bordereau d'envoi</h3>
          <p className="q-doux">Ce qui partira chez Nabil Gharbi au prochain envoi.</p>
          <ul>
            {aDemander.map((x) => <li key={x.key}><button type="button" className="q-lien" onClick={() => setCle(x.key)}>{MODELES[x.key].label}</button><small>{x.lignes.length ? `${pl(manques(x).length, "précision")}` : "à remplir"}</small></li>)}
            {e.pieces.filter((p) => !p.fournie).map((p) => <li key={p.id}><span>{p.texte}</span><small>pièce</small></li>)}
          </ul>
          {aDemander.length === 0 && <p className="q-doux">Rien de nouveau à envoyer.</p>}
          <button type="button" className="q-b is-plein" disabled={!aDemander.length} onClick={() => e.act.demander(aDemander.map((x) => x.key))}><Send aria-hidden="true" />Envoyer au client</button>
          <details className="u-plus"><summary>Consigne et pièces</summary><Recap e={e} /></details>
        </aside>
      </div>
      {hist && <Historique histoire={e.histoire} onFermer={() => setHist(false)} />}
      <Annonce a={e.annonce} onFin={() => e.setAnnonce(null)} />
    </div>
  );
}

/* ---------------------------------------------------------------- 3. Le tableur */
function Tableur() {
  const e = useEditeur();
  const [cle, setCle] = useState("virements_recus");
  const [ligne, setLigne] = useState(null);
  const [imp, setImp] = useState(false);
  const [hist, setHist] = useState(false);
  const t = cle === "recap" ? null : e.tableaux.find((x) => x.key === cle);
  const m = t && MODELES[t.key];
  const r = t?.lignes.find((x) => x.id === ligne) ?? t?.lignes[0];
  useEffect(() => setLigne(null), [cle]);
  return (
    <div className="u-tableur">
      <header className="u-barre">
        <a className="q-retour" href="./t-collectes.html?d=1"><ArrowLeft aria-hidden="true" /><span className="sr-only">Les collectes</span></a>
        <span className="u-barre__titre"><b>Sahara Export</b> novembre 2026</span>
        {t && <Ton etat={t.etat} />}
        <span className="u-reste" />
        {t && <Outils t={t} act={e.act} onImporter={() => setImp(true)} onHistoire={() => setHist(true)} />}
        <button type="button" className="q-b is-petit is-clair" onClick={e.act.relancer}><Bell aria-hidden="true" />Relancer</button>
      </header>
      {t ? (
        <>
          <section className="u-ligne" aria-label="Ligne choisie">
            {r ? (
              <>
                <span className="u-ligne__n">Ligne {t.lignes.indexOf(r) + 1}</span>
                {m.cols.filter((c) => !c.calcule).map((c) => (
                  <label key={c.key} className={r[c.key] === "?" || r[c.key] === "" ? "is-trou" : ""}>
                    {c.label}
                    <input value={r[c.key] ?? ""} readOnly={t.etat === "valide"} type={c.type === "date" ? "date" : "text"} onChange={(ev) => e.act.cellule(t.key, r.id, c.key, ev.target.value)} />
                  </label>
                ))}
                <button type="button" className={`q-b is-petit ${r.piece ? "" : "is-plein"}`} onClick={() => e.act.piece(t.key, r.id)}><Paperclip aria-hidden="true" />{r.piece ? "Pièce jointe" : "Joindre la pièce"}</button>
              </>
            ) : <span className="q-doux">Aucune ligne : commencez dans la grille.</span>}
          </section>
          <div className="u-tableur__corps">
            <AvantGrille t={t} act={e.act} />
            <Grille t={t} act={e.act} editable={t.etat !== "valide"} choisie={r?.id} onChoisir={setLigne} dense />
            {t.etat !== "valide" && <button type="button" className="q-lien-sombre u-ajout" onClick={() => setLigne(e.act.ajouter(t.key))}><Plus aria-hidden="true" />Ajouter une ligne</button>}
          </div>
        </>
      ) : (
        <div className="u-tableur__corps is-recap"><Recap e={e} onAller={setCle} /></div>
      )}
      <footer className="u-onglets">
        <nav aria-label="Tableaux">
          <button type="button" aria-current={cle === "recap" ? "page" : undefined} onClick={() => setCle("recap")}>Récap</button>
          {e.tableaux.map((x) => (
            <button key={x.key} type="button" aria-current={cle === x.key ? "page" : undefined} style={{ "--onglet": ETAT[x.etat].teinte }} onClick={() => setCle(x.key)}>
              <i aria-hidden="true" />{MODELES[x.key].label}{manques(x).length ? <small>{manques(x).length} ?</small> : null}
            </button>
          ))}
        </nav>
        {t && <div className="u-onglets__verdict"><Verdict t={t} act={e.act} compact /></div>}
      </footer>
      {imp && <ImportGrandLivre tableaux={e.tableaux} onFermer={() => setImp(false)} onRanger={e.act.importer} />}
      {hist && <Historique histoire={e.histoire} onFermer={() => setHist(false)} />}
      <Annonce a={e.annonce} onFin={() => e.setAnnonce(null)} />
    </div>
  );
}

/* ---------------------------------------------------------------- Styles */
const css = `
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
.q-racine { --tapis:#1E252E; --tapis-2:#262E38; --tapis-3:#2A333E; --profond:#12171D; --trait:#2E3742; --texte:#DCE1E8; --clair:#F2F4F7; --doux:#9AA3AE; --vif:#7C93F7; --vif-texte:#12171D;
  --carte:#FFFFFF; --pale:#F6F7F9; --encre:#1E252E; --gris:#6B7480; --filet:#E8EBEF; --ligne:#D5DAE0; --kraft:#D8B878; --kraft-2:#BF9853;
  --rouge:#C2412B; --rouge-pale:#FBEAE6; --bleu:#3D57D8; --bleu-pale:#E9EDFE; --vert:#2F7A55; --vert-pale:#E5F2EA; --ambre:#8A5A12; --ambre-pale:#F7EDD8;
  --titre:"Big Shoulders Display","Arial Narrow",sans-serif; --corps:"Familjen Grotesk","Segoe UI",sans-serif; --courbe:cubic-bezier(.2,0,0,1); --ombre:0 20px 32px -24px rgb(0 0 0 / .9);
  min-height:100vh; background:radial-gradient(130% 90% at 50% 0%, var(--tapis-2) 0%, var(--tapis) 55%, var(--profond) 100%) fixed; color:var(--texte); font:15px/1.5 var(--corps); }
.q-racine *, .q-racine *::before, .q-racine *::after { box-sizing:border-box; }
.q-racine :where(button, input, select, a, textarea) { font:inherit; color:inherit; }
.q-racine button { cursor:pointer; }
.q-racine svg { width:18px; height:18px; flex:none; }
.q-racine :focus-visible { outline:2px solid var(--vif); outline-offset:2px; }
.q-page { max-width:1440px; margin:0 auto; padding:24px clamp(16px, 4vw, 56px) 110px; }
.q-coin { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.q-retour { display:inline-flex; align-items:center; gap:6px; height:36px; padding:0 12px 0 8px; border-radius:10px; color:var(--doux); font-weight:600; text-decoration:none; }
.q-retour:hover { background:var(--tapis-2); color:var(--texte); }
.q-coin__outils { display:flex; align-items:center; gap:8px; margin-left:auto; padding:8px; border-radius:14px; background:var(--profond); box-shadow:inset 0 -2px 0 var(--trait); }
.q-pastille { display:inline-flex; align-items:center; gap:7px; height:34px; padding:0 12px; border:1px solid var(--trait); border-radius:9px; background:var(--tapis); color:var(--texte); font-size:13.5px; font-weight:600; }
.q-pastille.is-claire { background:#F4F5F7; border-color:#F4F5F7; color:var(--encre); }
.q-pastille b { padding:0 6px; border-radius:99px; background:var(--vif); color:var(--vif-texte); font-size:12px; }
.q-pastille svg { width:15px; height:15px; }
.q-point { width:9px; height:9px; border-radius:50%; background:var(--encre); }
.q-avatar { display:grid; width:36px; height:36px; place-items:center; border:2px solid var(--kraft); border-radius:6px; color:var(--kraft); font:800 16px var(--titre); transform:rotate(-3deg); }
.q-tete { display:flex; flex-wrap:wrap; align-items:flex-end; gap:18px 32px; margin-top:24px; }
.q-tete > div { min-width:0; flex:1 1 420px; }
.q-tete h1 { margin:0; color:var(--clair); font:800 clamp(42px, 4.8vw, 64px)/.92 var(--titre); }
.q-tete p { margin:10px 0 0; max-width:68ch; color:var(--doux); font-size:15.5px; }
.q-trouver { display:flex; align-items:center; gap:10px; width:min(360px, 100%); height:44px; padding:0 4px; border-bottom:2px solid var(--trait); color:var(--doux); }
.q-trouver input { min-width:0; flex:1; border:0; background:none; color:var(--clair); font-size:17px; outline:none; }
.q-trouver input::placeholder { color:var(--doux); }
.q-trouver:focus-within { border-color:var(--vif); }
.q-b { display:inline-flex; align-items:center; justify-content:center; gap:8px; height:40px; padding:0 16px; border:1px solid var(--ligne); border-radius:10px; background:#fff; color:var(--encre); font-weight:600; white-space:nowrap; text-decoration:none; }
.q-b:hover { border-color:var(--encre); }
.q-b.is-plein { border-color:var(--encre); background:var(--encre); color:#fff; }
.q-b.is-plein:hover { background:#2C3542; }
.q-b.is-clair { border-color:var(--clair); background:var(--clair); }
.q-b.is-petit { height:32px; padding:0 12px; border-radius:8px; font-size:13.5px; }
.q-b.is-petit svg { width:15px; height:15px; }
.q-lien { display:inline-flex; align-items:center; gap:6px; padding:0; border:0; background:none; color:var(--bleu); font-weight:600; font-size:14px; }
.q-lien svg { width:15px; height:15px; }
.q-lien:hover { text-decoration:underline; text-underline-offset:3px; }
.q-lien-sombre { display:inline-flex; align-items:center; gap:6px; padding:0; border:0; background:none; color:var(--clair); font-weight:600; text-decoration:underline; text-underline-offset:3px; }
.q-lien-sombre svg { width:15px; height:15px; }
.q-doux { margin:0; color:var(--gris); font-size:14px; }
.is-rouge { color:var(--rouge) !important; }
.q-ini { display:inline-grid; width:32px; height:32px; flex:none; place-items:center; border-radius:50%; background:#EEF0F3; color:#3A4551; font-size:12px; font-weight:700; }
.q-ini.is-petit { width:28px; height:28px; font-size:11px; }
.q-ini.is-carre { width:44px; height:44px; border-radius:12px; background:var(--clair); color:var(--encre); font:800 19px var(--titre); }
.q-ini.is-carre.is-vide { border:2px dashed var(--doux); background:none; color:var(--doux); }
.q-ton { display:inline-block; padding:1px 9px; border-radius:6px; font-size:12.5px; font-weight:600; }
.q-ton.is-rouge { background:var(--rouge-pale); color:var(--rouge); } .q-ton.is-ambre { background:var(--ambre-pale); color:var(--ambre); }
.q-ton.is-bleu { background:var(--bleu-pale); color:var(--bleu); } .q-ton.is-gris { background:#EEF0F3; color:#4C5561; }
.q-acces { font-size:12.5px; font-weight:600; } .q-acces.is-actif { color:var(--vert); } .q-acces.is-lien { color:var(--ambre); } .q-acces.is-inactif { color:var(--gris); }
.q-ed { display:inline; padding:1px 4px; margin:-1px -4px; border:0; border-radius:6px; background:none; color:inherit; font:inherit; text-align:left; overflow-wrap:anywhere; }
button.q-ed:hover { background:var(--bleu-pale); box-shadow:inset 0 -2px 0 var(--bleu); }
.q-ed.is-vide { color:var(--gris); font-style:italic; }
.q-ed__champ { min-width:12ch; padding:2px 6px; margin:-3px -7px; border:1px solid var(--bleu); border-radius:6px; background:#fff; color:var(--encre); font:inherit; outline:none; box-shadow:0 0 0 3px rgb(61 87 216 / .16); }
.q-menu { position:relative; display:inline-flex; }
.q-menu__bouton { display:grid; width:36px; height:36px; place-items:center; border:0; border-radius:9px; background:none; color:var(--gris); }
.q-menu__bouton:hover { background:var(--pale); color:var(--encre); }
.q-menu__liste { position:absolute; top:calc(100% + 6px); right:0; z-index:90; min-width:220px; margin:0; padding:6px; border:1px solid var(--filet); border-radius:12px; background:#fff; color:var(--encre); list-style:none; box-shadow:0 22px 40px -18px rgb(0 0 0 / .6); }
.q-menu__liste li { display:flex; align-items:center; gap:10px; min-height:36px; padding:6px 10px; border-radius:8px; font-size:14px; cursor:pointer; }
.q-menu__liste li:hover, .q-menu__liste li:focus { background:var(--pale); outline:none; }
.q-menu__liste li svg { width:16px; height:16px; color:var(--gris); }
.q-menu__liste li.is-rouge, .q-menu__liste li.is-rouge svg { color:var(--rouge); }
.q-annonce { position:fixed; right:18px; bottom:64px; z-index:95; display:flex; align-items:center; gap:10px; padding:12px 18px; border-radius:12px; background:#fff; color:var(--encre); font-weight:600; box-shadow:0 16px 36px rgb(0 0 0 / .4); }
.q-annonce svg { color:var(--vert); }
@keyframes q-pose { from { opacity:0; transform:translateY(14px) rotate(-1.2deg); } }
.q-voile { position:fixed; inset:0; z-index:80; display:grid; place-items:center; padding:20px; background:rgb(10 13 17 / .62); animation:q-fondu .2s ease both; }
@keyframes q-fondu { from { opacity:0; } }
.q-grande { position:relative; display:flex; width:min(760px, 100%); max-height:calc(100vh - 40px); flex-direction:column; overflow:auto; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:0 40px 80px -30px rgb(0 0 0); outline:none;
  animation:q-souleve .34s var(--courbe) both; }
@keyframes q-souleve { from { opacity:0; transform:scale(.86) rotate(-2deg); } }
.q-grande::before { content:""; position:absolute; inset:0 auto 0 0; width:10px; background:var(--teinte); }
.u-tete { display:flex; flex-wrap:wrap; align-items:flex-end; gap:14px 28px; margin-top:22px; }
.u-tete > div { min-width:0; flex:1 1 480px; }
.u-code { color:var(--doux); font:800 20px var(--titre); letter-spacing:.08em; }
.u-tete h1 { margin:0; color:var(--clair); font:800 clamp(36px, 4.4vw, 58px)/.95 var(--titre); }
.u-tete p { margin:8px 0 0; max-width:80ch; color:var(--doux); }
.u-tete__actions { display:flex; align-items:center; gap:8px; }
.u-tete__actions .q-menu__bouton { color:var(--doux); }
.u-tete__actions .q-menu__bouton:hover { background:var(--tapis-2); color:var(--clair); }
.q-ton.is-vert { background:var(--vert-pale); color:var(--vert); }
.u-reste { flex:1; }
.q-b.is-vert { border-color:var(--vert); background:var(--vert); color:#fff; }
.q-b.is-rouge { border-color:var(--rouge); background:var(--rouge); color:#fff; }
.q-b:disabled { cursor:default; opacity:.45; }
.q-fermer { display:grid; width:36px; height:36px; flex:none; place-items:center; border:0; border-radius:9px; background:var(--pale); color:var(--encre); }
.q-annonce .q-lien { margin-left:6px; }

/* Grille commune */
.u-cadre { max-width:100%; overflow:auto; border:1px solid var(--filet); border-radius:10px; background:#fff; }
.u-table { width:100%; border-collapse:collapse; color:var(--encre); font-size:13.5px; }
.u-table th { position:sticky; top:0; z-index:1; padding:7px 8px; border-bottom:1px solid var(--filet); background:var(--pale); color:var(--gris); font-size:12px; font-weight:600; text-align:left; white-space:nowrap; }
.u-table td { height:34px; padding:0 8px; border-bottom:1px solid var(--filet); white-space:nowrap; }
.u-table .is-nombre { font-variant-numeric:tabular-nums; text-align:right; }
.u-table td:has(input) { padding:2px 3px; }
.u-table input { width:100%; min-width:96px; height:29px; padding:0 6px; border:1px solid transparent; border-radius:6px; background:none; color:var(--encre); font-variant-numeric:tabular-nums; text-align:inherit; }
.u-table input:hover { border-color:var(--filet); }
.u-table input:focus { border-color:var(--bleu); background:#fff; outline:none; box-shadow:0 0 0 3px rgb(61 87 216 / .16); }
.u-table td.is-trou { background:var(--ambre-pale); box-shadow:inset 0 0 0 1.5px var(--kraft); }
.u-table td.is-trou input::placeholder { color:var(--ambre); font-weight:800; }
.u-table td.is-calcule { color:var(--gris); }
.u-table tr.is-groupe td { border-top:2px solid var(--ligne); }
.u-table tr.is-choisie td { background:var(--bleu-pale); }
.u-table tfoot td { position:sticky; bottom:0; border-bottom:0; background:var(--pale); font-weight:700; }
.u-n { width:34px; color:var(--gris); font-size:12px; text-align:right !important; }
.u-act { width:66px; text-align:right; }
.u-q { display:inline-grid; width:18px; height:18px; place-items:center; border-radius:50%; background:var(--kraft); color:var(--encre); font-size:12px; font-weight:800; }
.u-vide { padding:20px !important; color:var(--gris); text-align:center !important; }
.u-mini { display:inline-grid; width:28px; height:28px; place-items:center; border:0; border-radius:7px; background:none; color:#A3ABB5; }
.u-mini:hover { background:var(--pale); color:var(--encre); }
.u-mini.is-piece { color:var(--bleu); }
.u-mini svg { width:15px; height:15px; }
.u-ajout { justify-self:start; margin-top:2px; }
.u-motif { margin:0; padding:10px 14px; border-left:4px solid var(--rouge); border-radius:4px 10px 10px 4px; background:var(--rouge-pale); color:var(--encre); font-size:14px; }
.u-bordereaux { display:flex; flex-wrap:wrap; gap:10px; margin:0; padding:0; list-style:none; }
.u-bordereaux li { display:grid; grid-template-columns:auto 120px; gap:2px 10px; align-items:center; padding:8px 12px; border:1px solid var(--filet); border-radius:10px; background:var(--pale); color:var(--encre); }
.u-bordereaux small { grid-column:1 / -1; color:var(--gris); font-size:12.5px; }
.u-bordereaux li.is-ok small { color:var(--vert); }
.u-jauge { height:6px; overflow:hidden; border-radius:99px; background:var(--filet); }
.u-jauge i { display:block; height:100%; background:var(--kraft-2); }
.is-ok .u-jauge i { background:var(--vert); }
.u-souche { display:flex; flex-wrap:wrap; align-items:center; gap:10px 14px; padding:12px 14px; border:1px dashed var(--ligne); border-radius:10px; color:var(--encre); font-size:14px; }
.u-souche > span { flex:1 1 100%; color:var(--gris); }
.u-souche label { display:flex; align-items:center; gap:6px; font-weight:600; }
.u-souche input { width:110px; height:34px; padding:0 8px; border:1px solid var(--ligne); border-radius:8px; font-variant-numeric:tabular-nums; }
.u-verdict { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.u-renvoi { display:grid; gap:8px; color:var(--encre); }
.u-renvoi label { font-weight:700; }
.u-renvoi textarea, .u-recap textarea { padding:9px 12px; border:1px solid var(--ligne); border-radius:10px; color:var(--encre); resize:vertical; }
.u-outils { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }

/* Récap */
.u-recap { display:grid; gap:22px; color:var(--encre); }
.u-recap section { display:grid; gap:10px; justify-items:start; }
.u-recap section > * { max-width:100%; }
.u-recap textarea { width:min(640px, 100%); }
.u-recap h3 { margin:0; font:800 22px var(--titre); }
.u-coches, .u-pieces { display:grid; width:min(640px, 100%); margin:0; padding:0; list-style:none; }
.u-coches li, .u-pieces li { display:flex; align-items:center; gap:10px; padding:8px 0; border-bottom:1px solid var(--filet); }
.u-coches label { display:flex; flex:1; align-items:center; gap:10px; cursor:pointer; }
.u-coches input { width:18px; height:18px; accent-color:var(--encre); }
.u-coches label > span, .u-pieces li > span:nth-child(2) { display:grid; min-width:0; flex:1; }
.u-coches small, .u-pieces small { color:var(--gris); font-size:13px; }
.u-coche { width:20px; height:20px; flex:none; border:1.5px solid var(--ligne); border-radius:6px; }
.is-fournie .u-coche { border-color:var(--vert); background:var(--vert); box-shadow:inset 0 0 0 3px #fff; }
.is-fournie b { color:var(--gris); text-decoration:line-through; }
.u-demande { display:flex; flex-wrap:wrap; gap:8px; width:min(640px, 100%); }
.u-demande input { min-width:min(240px, 100%); height:36px; flex:1; padding:0 12px; border:1px solid var(--ligne); border-radius:10px; color:var(--encre); }
.u-bascule { display:inline-flex; padding:3px; border-radius:10px; background:var(--pale); }
.u-bascule button { height:30px; padding:0 12px; border:0; border-radius:8px; background:none; color:var(--gris); font-size:13.5px; font-weight:600; }
.u-bascule button[aria-checked="true"] { background:#fff; color:var(--encre); box-shadow:0 1px 4px rgb(0 0 0 / .12); }

/* Fenêtres */
.u-grande { padding:0 0 4px 10px; }
.q-grande.u-grande.is-large { width:min(980px, 100%); }
.u-grande__tete { display:flex; align-items:flex-start; gap:12px; padding:22px 20px 8px 24px; }
.u-grande__tete > div { flex:1; min-width:0; }
.u-grande__tete h2 { margin:0; font:800 32px/1 var(--titre); }
.u-grande__tete p { margin:6px 0 0; color:var(--gris); }
.u-gl { display:grid; margin:0; padding:6px 20px 6px 24px; list-style:none; }
.u-gl li { display:grid; gap:6px; padding:10px 0; border-bottom:1px solid var(--filet); }
.u-gl__ligne { display:grid; grid-template-columns:48px minmax(0, 1fr) auto; gap:10px; align-items:baseline; }
.u-gl__ligne small { color:var(--gris); }
.u-gl li.is-deja { opacity:.55; }
.u-chips { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
.u-chips > button { display:inline-flex; align-items:center; gap:6px; min-height:30px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; background:#fff; color:var(--encre); font-size:13px; }
.u-chips > button[aria-checked="true"], .u-chips > button.is-propose { border-color:var(--encre); background:var(--encre); color:#fff; }
.u-chips > button svg { width:14px; height:14px; }
.u-alamain { color:var(--ambre); font-size:13px; font-weight:600; }
.u-pied { position:sticky; bottom:0; display:flex; gap:8px; padding:14px 20px 16px 24px; border-top:1px solid var(--filet); background:#fff; }
.u-histoire { display:grid; gap:8px; margin:0; padding:8px 24px 22px 40px; color:var(--encre); }
.u-histoire b { margin-right:6px; }

/* 1. Le classeur */
.u-classeur { display:grid; grid-template-columns:230px minmax(0, 1fr); margin-top:26px; }
.u-intercalaires { display:flex; flex-direction:column; gap:4px; padding-top:18px; }
.u-intercalaires button { position:relative; display:grid; gap:1px; padding:10px 14px 10px 16px; margin-right:-6px; border:0; border-radius:12px 0 0 12px; background:var(--tapis-3); color:var(--texte); text-align:left; transition:transform .18s var(--courbe), background .18s; }
.u-intercalaires button::before { content:""; position:absolute; inset:8px auto 8px 0; width:5px; border-radius:0 4px 4px 0; background:var(--onglet, var(--clair)); }
.u-intercalaires button:hover { transform:translateX(-4px); }
.u-intercalaires button[aria-current="page"] { z-index:2; background:#fff; color:var(--encre); transform:translateX(0); }
.u-intercalaires b { font-size:14px; }
.u-intercalaires small { color:var(--doux); font-size:12.5px; }
.u-intercalaires button[aria-current="page"] small { color:var(--gris); }
.u-intercalaires .is-garde { margin-bottom:10px; background:var(--kraft); color:var(--encre); }
.u-intercalaires .is-garde small { color:#5E4B26; }
.u-page { position:relative; z-index:1; display:grid; align-content:start; gap:12px; min-height:560px; padding:22px 24px; border-radius:4px 16px 16px 16px; background:#fff; color:var(--encre); box-shadow:var(--ombre); animation:u-tourne .28s var(--courbe) both; }
@keyframes u-tourne { from { opacity:0; transform:translateX(10px); } }
.u-page__tete { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; }
.u-page__tete > div { display:flex; flex-wrap:wrap; align-items:baseline; gap:10px; }
.u-page__tete h2 { margin:0; font:800 30px/1 var(--titre); }
.u-page__pied { position:sticky; bottom:0; margin:4px -24px -22px; padding:12px 24px; border-top:1px solid var(--filet); border-radius:0 0 16px 16px; background:#fff; }

/* 2. La table de travail */
.u-fiches { display:grid; grid-template-columns:repeat(auto-fill, minmax(170px, 1fr)); gap:12px; margin:24px 0 0; padding:0; list-style:none; }
.u-fiche { position:relative; display:grid; width:100%; height:100%; gap:6px; justify-items:start; padding:16px 14px 12px; overflow:hidden; border:0; border-radius:12px; background:#fff; color:var(--encre); text-align:left; box-shadow:var(--ombre); transition:transform .2s var(--courbe); animation:q-pose .35s var(--courbe) both; animation-delay:calc(var(--k) * 30ms); }
.u-fiche::before { content:""; position:absolute; inset:0 0 auto 0; height:5px; background:var(--onglet); }
.u-fiche:hover { transform:translateY(-3px); }
.u-fiche[aria-pressed="true"] { outline:3px solid var(--vif); outline-offset:2px; transform:translateY(-3px); }
.u-fiche b { font:800 19px/1.05 var(--titre); }
.u-fiche small { color:var(--gris); font-size:12.5px; }
.u-travail { display:grid; grid-template-columns:minmax(0, 1fr) 300px; gap:20px; align-items:start; margin-top:20px; }
.u-feuille { position:relative; display:grid; gap:12px; padding:22px 24px; overflow:hidden; border-radius:16px; background:#fff; color:var(--encre); box-shadow:var(--ombre); animation:q-pose .3s var(--courbe) both; }
.u-feuille::before { content:""; position:absolute; inset:0 0 auto 0; height:6px; background:var(--onglet); }
.u-feuille .u-page__pied { margin:4px -24px -22px; border-radius:0; }
.u-bordereau { position:sticky; top:16px; display:grid; gap:10px; padding:20px 18px; border-radius:6px 16px 16px 6px; background:#FBF6EA; color:var(--encre); box-shadow:var(--ombre); transform:rotate(.6deg); }
.u-bordereau h3 { margin:0; font:800 24px var(--titre); }
.u-bordereau ul { display:grid; margin:0; padding:0; list-style:none; }
.u-bordereau li { display:flex; justify-content:space-between; gap:8px; padding:7px 0; border-bottom:1px dashed #D9CBAA; font-size:14px; }
.u-bordereau li small { color:var(--gris); }
.u-plus summary { color:var(--bleu); font-weight:600; cursor:pointer; }
.u-plus .u-recap { margin-top:10px; gap:14px; }
.u-plus .u-recap section:first-child { display:none; }
.u-plus .u-recap h3 { font-size:18px; }
.u-tri { margin-top:20px; }
.u-tri h3 { margin:0 0 10px; color:var(--clair); font:800 24px var(--titre); }
.u-tri h3 small { margin-left:8px; color:var(--doux); font:500 14px var(--corps); }
.u-tri ul { display:grid; grid-template-columns:repeat(auto-fill, minmax(250px, 1fr)); gap:12px; margin:0; padding:0; list-style:none; }
.u-tri li { display:grid; grid-template-columns:auto 1fr; gap:4px 10px; align-content:start; padding:12px 14px; border-radius:4px; background:#FFFDF6; color:var(--encre); box-shadow:var(--ombre); transform:rotate(calc((var(--k) - 2) * .7deg)); animation:q-pose .35s var(--courbe) both; animation-delay:calc(var(--k) * 40ms); }
.u-tri li small { color:var(--gris); }
.u-tri li .is-nombre { grid-column:1 / -1; font:800 22px var(--titre); }
.u-tri li .u-chips, .u-tri li .q-doux { grid-column:1 / -1; }
.u-tri li.is-deja { opacity:.6; }

/* 3. Le tableur */
.u-tableur { display:grid; grid-template-columns:minmax(0, 1fr); grid-template-rows:auto auto minmax(0, 1fr) auto; height:100vh; }
.u-barre { display:flex; flex-wrap:wrap; align-items:center; gap:10px; padding:10px 16px; border-bottom:1px solid var(--trait); background:var(--profond); }
.u-barre__titre { color:var(--doux); }
.u-barre__titre b { margin-right:6px; color:var(--clair); font:800 22px var(--titre); }
.u-ligne { display:flex; flex-wrap:wrap; align-items:flex-end; gap:10px; padding:12px 16px; background:var(--tapis-2); }
.u-ligne__n { align-self:center; color:var(--kraft); font:800 20px var(--titre); }
.u-ligne label { display:grid; gap:3px; color:var(--doux); font-size:12px; font-weight:600; }
.u-ligne input { width:150px; height:36px; padding:0 10px; border:1px solid var(--trait); border-radius:8px; background:var(--tapis); color:var(--clair); font-size:14.5px; }
.u-ligne label.is-trou input { border-color:var(--kraft); }
.u-ligne input:focus { border-color:var(--vif); outline:none; }
.u-tableur__corps { display:grid; align-content:start; gap:10px; min-height:0; padding:14px 16px; overflow:auto; }
.u-tableur__corps.is-recap { padding:22px; }
.u-tableur__corps.is-recap .u-recap { padding:22px 24px; border-radius:14px; background:#fff; }
.u-tableur .u-cadre { border-color:transparent; border-radius:6px; }
.u-onglets { display:flex; flex-wrap:wrap; align-items:center; gap:8px 16px; padding:0 16px 10px; background:var(--profond); }
.u-onglets nav { display:flex; min-width:0; flex:1 1 520px; gap:2px; overflow-x:auto; }
.u-onglets nav button { display:inline-flex; flex:none; align-items:center; gap:7px; height:38px; padding:0 14px; border:0; border-radius:0 0 10px 10px; background:var(--tapis-3); color:var(--texte); font-size:13.5px; font-weight:600; white-space:nowrap; }
.u-onglets nav button i { width:9px; height:9px; border-radius:50%; background:var(--onglet); }
.u-onglets nav button small { padding:0 6px; border-radius:99px; background:var(--kraft); color:var(--encre); font-size:11.5px; }
.u-onglets nav button[aria-current="page"] { background:#fff; color:var(--encre); }
.u-onglets__verdict { padding-top:8px; }
.u-onglets__verdict .q-doux { color:var(--doux); }
.u-onglets__verdict .u-renvoi { color:var(--texte); }

@media (max-width: 900px) {
  .u-classeur { grid-template-columns:minmax(0, 1fr); }
  .u-intercalaires { flex-direction:row; padding-top:0; overflow-x:auto; }
  .u-intercalaires button { flex:none; margin:0 0 -6px; border-radius:12px 12px 0 0; }
  .u-intercalaires button:hover { transform:translateY(-3px); }
  .u-intercalaires .is-garde { margin:0 0 -6px; }
  .u-page { border-radius:4px 4px 16px 16px; }
  .u-travail { grid-template-columns:minmax(0, 1fr); }
  .u-bordereau { position:static; transform:none; }
}
@media (max-width: 600px) {
  .q-coin__outils .q-pastille:not(.is-claire) { display:none; }
  .u-page, .u-feuille { padding:18px 14px; }
  .u-page__pied, .u-feuille .u-page__pied { margin:4px -14px -18px; padding:12px 14px; }
  .u-ligne input { width:100%; }
  .u-ligne label { flex:1 1 140px; }
  .u-tableur { height:auto; min-height:100vh; }
}
@media (prefers-reduced-motion: reduce) { .q-racine *, .q-racine *::before { animation:none !important; transition:none !important; } }
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [{ id: "1", lib: "1 · Le classeur" }, { id: "2", lib: "2 · La table de travail" }, { id: "3", lib: "3 · Le tableur" }];
function App() {
  const [dir, setDir] = useState(() => new URLSearchParams(location.search).get("d") ?? "1");
  useEffect(() => history.replaceState(null, "", `?d=${dir}`), [dir]);
  const [demo, setDemo] = useState(true);
  const b = (actif) => ({ height: 30, padding: "0 11px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer", font: "13px system-ui" });
  return (
    <div className="q-racine">
      <style>{css}</style>
      {dir === "1" ? <Classeur key="1" /> : dir === "2" ? <TableDeTravail key="2" /> : <Tableur key="3" />}
      <nav aria-label="Démonstration" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: dir === "3" ? 64 : 12, maxWidth: "calc(100vw - 24px)", zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .45)" }}>
        <button onClick={() => setDemo((v) => !v)} aria-expanded={demo} style={b(false)}>{demo ? "×" : "Démo"}</button>
        {demo && DIRECTIONS.map((x) => <button key={x.id} onClick={() => (setDir(x.id), scrollTo(0, 0))} aria-current={dir === x.id ? "page" : undefined} style={b(dir === x.id)}>{x.lib}</button>)}
      </nav>
    </div>
  );
}
createRoot(document.getElementById("app")).render(<App />);
