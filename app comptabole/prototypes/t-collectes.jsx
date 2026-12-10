// Maquette (non livrée) : les Collectes de pièces refaites de zéro, trois directions de STRUCTURE, dans le langage de l'accueil
// (tapis encre, cartes blanches, Big Shoulders Display et Familjen Grotesk), comme les cartes de visite, les badges et le courrier.
// Rien de l'ancien module : ni registre en tableau, ni pipeline, ni volet société, ni bande « Exercice », ni éditeur à onglets,
// ni bandeau de métriques, ni menu « Outils ». Ni l'acier, le kraft ou les tampons du casier refusé.
// On garde seulement les informations et les gestes réels :
//   une collecte = un client et une période ; ses tableaux ont chacun un circuit (chez le client → transmis, à examiner → validé, ou
//   renvoyé avec un motif) ; le cabinet peut demander une précision sur une case ; des pièces sont demandées au client (client ou
//   fournisseur) ; échéance facultative, relances, consigne ; le client remplit, répond aux précisions, dépose les pièces, transmet.
//   1. Les enveloppes : une carte par collecte, rangée selon qui doit agir (à examiner, chez le client, validées) ; elle s'ouvre en grand.
//   2. La file : on examine un tableau à la fois, en grand, et le suivant arrive tout seul ; les relances attendent à côté.
//   3. Le planning : chaque collecte est une barre de sa demande à son échéance, client par client ; le retard se voit au-delà.
// Le bouton « Client » en bas montre l'écran du client (Atlas Conseil), commun aux trois directions.
// Données de démonstration ; aucune requête.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowLeft, ArrowRight, Bell, Check, ChevronDown, CircleHelp, FileText, Inbox, MoreHorizontal, Paperclip, Pencil, Plus, Search,
  Send, Undo2, Upload, X, Eye, Archive, History,
} from "lucide-react";

/* ---------------------------------------------------------------- Données */
const JOUR = 86_400_000;
const AUJ = new Date(2026, 11, 10);
const AUJ_ISO = "2026-12-10";
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const d = (iso) => new Date(`${iso}T00:00:00`);
const dateCourte = (iso) => `${d(iso).getDate()} ${MOIS[d(iso).getMonth()]}`;
const depuis = (iso) => Math.round((AUJ - d(iso)) / JOUR);
const ilYa = (iso) => {
  const n = depuis(iso);
  return n <= 0 ? "aujourd'hui" : n === 1 ? "hier" : `il y a ${n} jours`;
};
const pluriel = (n, mot, pl = mot.endsWith("eau") ? `${mot}x` : `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const enPhrase = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} et ${l[l.length - 1]}`);
const montant = (n) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(n);
/** Termine une phrase par un point, sans doubler celui d'une date abrégée (« 5 déc. »). */
const point = (t) => (t.endsWith(".") ? t : `${t}.`);
const norm = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const SOC = { ATL: "Atlas Conseil SARL", CDG: "Carthage Digital", MDT: "Medina Textile", SHX: "Sahara Export", DJE: "Djerba Évasion", LUM: "Société Lumen", NOR: "Imprimerie Nour", BRG: "Les Berges Immobilier" };
const CONTACT = { ATL: "Karim Haddad", CDG: "Hatem Mejri", MDT: "Salma Saidi", SHX: "Nabil Gharbi", DJE: "Rania Ferchichi", LUM: "Amine Lahmar", NOR: "Hela Nouri", BRG: "Fethi Ben Said" };
const SUIVI = { ATL: ["IB", "Ines Ben Ali"], CDG: ["YK", "Youssef Karray"], MDT: ["IB", "Ines Ben Ali"], SHX: ["YK", "Youssef Karray"], DJE: ["LM", "Leila Mansour"], LUM: ["LM", "Leila Mansour"], NOR: ["IB", "Ines Ben Ali"], BRG: ["YK", "Youssef Karray"] };

const COLS = {
  virements: [["date", "Date"], ["tiers", "Émetteur"], ["ref", "Référence"], ["montant", "Montant"], ["compte", "Compte"]],
  emis: [["date", "Date"], ["tiers", "Bénéficiaire"], ["ref", "Motif"], ["montant", "Montant"], ["compte", "Compte"]],
  ca: [["date", "Date"], ["tiers", "Facture"], ["ref", "Client"], ["montant", "Montant HT"], ["compte", "TVA"]],
  cheques: [["date", "Date"], ["tiers", "N° chèque"], ["ref", "Bénéficiaire"], ["montant", "Montant"], ["compte", "Banque"]],
  caisse: [["date", "Date"], ["tiers", "Libellé"], ["ref", "Pièce"], ["montant", "Montant"], ["compte", "Sens"]],
};
const L = (date, tiers, ref, m, compte) => ({ date, tiers, ref, montant: m, compte });
const MODELES = {
  virements_recus: { label: "Virements reçus", cols: COLS.virements, lignes: [L("02/11", "Société Lumen", "FAC 2026-188", 12450, "BIAT 0412"), L("06/11", "Hôtel Les Pins", "Acompte séminaire", 3800, "BIAT 0412"), L("11/11", "Carthage Digital", "FAC 2026-191", 7215.5, "BIAT 0412"), L("17/11", "?", "VIR 554871", 1960, "STB 2201"), L("23/11", "Société Lumen", "FAC 2026-196", 4120, "BIAT 0412"), L("29/11", "Medina Textile", "FAC 2026-199", 2385.75, "STB 2201")] },
  virements_emis: { label: "Virements émis", cols: COLS.emis, lignes: [L("05/11", "Tunisie Télécom", "Abonnement nov.", 389.4, "BIAT 0412"), L("10/11", "CNSS", "Cotisations T3", 6420, "BIAT 0412"), L("15/11", "Loyer Les Berges", "Loyer nov.", 2800, "STB 2201"), L("28/11", "Recette des finances", "Acompte IS", 3150, "BIAT 0412")] },
  chiffre_affaires: { label: "Chiffre d'affaires", cols: COLS.ca, lignes: [L("02/11", "2026-188", "Société Lumen", 10462.18, "19 %"), L("11/11", "2026-191", "Carthage Digital", 6063.45, "19 %"), L("23/11", "2026-196", "Société Lumen", 3462.18, "?")] },
  souche_cheques: { label: "Souche de chèques", cols: COLS.cheques, lignes: [L("03/11", "4471201", "Imprimerie Nour", 640, "BIAT"), L("12/11", "4471202", "Garage El Amen", 1180.25, "BIAT"), L("19/11", "4471203", "?", 455, "BIAT"), L("26/11", "4471204", "Fournitures Hela", 312.8, "BIAT")] },
  etat_caisse: { label: "État de caisse", cols: COLS.caisse, lignes: [L("04/11", "Timbres fiscaux", "Reçu 12", 60, "Sortie")] },
  detail_achats: { label: "Détail des achats", cols: COLS.ca, lignes: [L("08/11", "F-7781", "Fournitures Hela", 1420, "19 %"), L("21/11", "F-0193", "Imprimerie Nour", 2260, "19 %")] },
  releve_banque: { label: "Relevé bancaire", cols: COLS.virements, lignes: [L("01/11", "Solde reporté", "", 18420.6, "BIAT 0412"), L("30/11", "Solde final", "", 22118.35, "BIAT 0412")] },
  effets: { label: "Effets à recevoir", cols: COLS.cheques, lignes: [L("15/11", "Traite 118", "Medina Textile", 5200, "STB")] },
};
const TABLEAUX = Object.keys(MODELES);
const T = (key, statut, extra = {}) => ({ key, ...MODELES[key], lignes: statut === "brouillon" && !extra.lignes ? MODELES[key].lignes.slice(0, 1) : MODELES[key].lignes, statut, precisions: [], ...extra });

const COLLECTES0 = [
  { id: "atl-11", soc: "ATL", periode: "Novembre 2026", creeLe: "2026-11-02", echeance: "2026-12-05", relanceLe: "2026-12-08", consigne: "Merci de joindre les relevés des deux banques.",
    tableaux: [T("virements_recus", "transmis", { transmisLe: "2026-12-06" }), T("virements_emis", "valide", { transmisLe: "2026-11-30" }),
      T("chiffre_affaires", "a_corriger", { transmisLe: "2026-11-30", renvoyeLe: "2026-12-02", motif: "Il manque les factures 2026-214 à 2026-219, et la TVA de la 2026-196." }),
      T("souche_cheques", "transmis", { transmisLe: "2026-12-07" }), T("etat_caisse", "brouillon")],
    pieces: [{ id: "p1", texte: "Contrat de location des Berges (avenant 2026)", cat: "fournisseur", statut: "en_attente", le: "2026-12-02" }, { id: "p2", texte: "Relevé Attijari de novembre", cat: "client", statut: "fournie", le: "2026-11-20" }],
    docs: [{ nom: "Relevé BIAT novembre.pdf", taille: "412 Ko", le: "2026-12-06" }, { nom: "Talon chéquier 4471201-250.jpg", taille: "1,2 Mo", le: "2026-12-07" }] },
  { id: "cdg-11", soc: "CDG", periode: "Novembre 2026", creeLe: "2026-11-03", echeance: "2026-12-15", relanceLe: null,
    tableaux: [T("virements_recus", "transmis", { transmisLe: "2026-12-09" }), T("chiffre_affaires", "transmis", { transmisLe: "2026-12-09", lignes: MODELES.chiffre_affaires.lignes.map((l) => ({ ...l, compte: l.compte === "?" ? "19 %" : l.compte })) })],
    pieces: [], docs: [{ nom: "Factures de ventes novembre.zip", taille: "3,1 Mo", le: "2026-12-09" }] },
  { id: "nor-11", soc: "NOR", periode: "Novembre 2026", creeLe: "2026-11-02", echeance: "2026-12-12", relanceLe: null,
    tableaux: [T("virements_emis", "valide", { transmisLe: "2026-12-01" }), T("detail_achats", "transmis", { transmisLe: "2026-12-08" })], pieces: [], docs: [] },
  { id: "mdt-11", soc: "MDT", periode: "Novembre 2026", creeLe: "2026-11-01", echeance: "2026-12-05", relanceLe: "2026-12-01",
    tableaux: [T("virements_recus", "brouillon"), T("virements_emis", "brouillon"), T("chiffre_affaires", "brouillon")],
    pieces: [{ id: "p3", texte: "Facture Fournitures Hela F-7781", cat: "fournisseur", statut: "en_attente", le: "2026-11-20" }], docs: [] },
  { id: "shx-10", soc: "SHX", periode: "Octobre 2026", creeLe: "2026-10-03", echeance: "2026-11-15", relanceLe: "2026-11-28",
    tableaux: [T("virements_recus", "valide", { transmisLe: "2026-11-10" }), T("effets", "a_corriger", { transmisLe: "2026-11-12", renvoyeLe: "2026-11-14", motif: "La traite 118 n'a pas d'échéance : précisez la date." }), T("etat_caisse", "brouillon")],
    pieces: [], docs: [] },
  { id: "dje-11", soc: "DJE", periode: "Novembre 2026", creeLe: "2026-11-05", echeance: "2026-12-20", relanceLe: null,
    tableaux: [T("virements_recus", "brouillon"), T("releve_banque", "brouillon")], pieces: [{ id: "p4", texte: "Contrat de prestation Hôtel Les Pins", cat: "client", statut: "en_attente", le: "2026-11-05" }], docs: [] },
  { id: "lum-11", soc: "LUM", periode: "Novembre 2026", creeLe: "2026-11-02", echeance: "2026-12-05", relanceLe: null, valideLe: "2026-12-04",
    tableaux: [T("virements_recus", "valide"), T("chiffre_affaires", "valide", { lignes: MODELES.chiffre_affaires.lignes.map((l) => ({ ...l, compte: "19 %" })) })], pieces: [], docs: [] },
  { id: "brg-10", soc: "BRG", periode: "Octobre 2026", creeLe: "2026-10-02", echeance: "2026-11-10", relanceLe: null, valideLe: "2026-11-09",
    tableaux: [T("releve_banque", "valide"), T("virements_emis", "valide")], pieces: [], docs: [] },
  { id: "atl-10", soc: "ATL", periode: "Octobre 2026", creeLe: "2026-10-02", echeance: "2026-11-05", relanceLe: null, valideLe: "2026-11-06",
    tableaux: [T("virements_recus", "valide"), T("virements_emis", "valide"), T("chiffre_affaires", "valide", { lignes: MODELES.chiffre_affaires.lignes.map((l) => ({ ...l, compte: "19 %" })) })], pieces: [], docs: [] },
];

/* ---------------------------------------------------------------- Règles */
const STATUT = {
  brouillon: { lib: "Chez le client", ton: "gris" },
  transmis: { lib: "À examiner", ton: "bleu" },
  a_corriger: { lib: "Renvoyé", ton: "rouge" },
  valide: { lib: "Validé", ton: "vert" },
};
const TEINTE = { examiner: "#7C93F7", client: "#D8B878", retard: "#C2412B", validee: "#2F7A55" };
const MOTIFS = ["Il manque des lignes : complétez le tableau.", "Des montants ne correspondent pas au relevé.", "Joignez les pièces justificatives."];

function etat(c) {
  const n = (s) => c.tableaux.filter((t) => t.statut === s).length;
  const examiner = n("transmis");
  const renvoyes = n("a_corriger");
  const aRemplir = n("brouillon");
  const valides = n("valide");
  const pieces = c.pieces.filter((p) => p.statut === "en_attente").length;
  const reste = aRemplir + renvoyes + pieces;
  const retard = c.echeance && reste > 0 ? Math.max(0, depuis(c.echeance)) : 0;
  const phase = examiner ? "examiner" : reste ? "client" : "validee";
  const ton = phase === "client" && retard ? "retard" : phase;
  const cote = [aRemplir && `${pluriel(aRemplir, "tableau")} à remplir`, renvoyes && `${pluriel(renvoyes, "tableau renvoyé", "tableaux renvoyés")}`, pieces && `${pluriel(pieces, "pièce demandée", "pièces demandées")}`].filter(Boolean);
  const phrase =
    phase === "examiner"
      ? `${pluriel(examiner, "tableau transmis", "tableaux transmis")} à examiner${cote.length ? ` ; chez le client : ${enPhrase(cote)}` : ""}.`
      : phase === "client"
        ? `${retard ? `En retard de ${pluriel(retard, "jour")}. ` : ""}Chez le client : ${enPhrase(cote)}.`
        : point(`Tout est validé${c.valideLe ? ` le ${dateCourte(c.valideLe)}` : ""}`);
  return { examiner, renvoyes, aRemplir, valides, pieces, reste, retard, phase, ton, phrase };
}
const echeanceTexte = (c) => {
  if (!c.echeance) return "Sans échéance";
  const n = depuis(c.echeance);
  return n > 0 ? `Échéance passée le ${dateCourte(c.echeance)}` : n === 0 ? "Échéance aujourd'hui" : `Échéance le ${dateCourte(c.echeance)}, dans ${pluriel(-n, "jour")}`;
};
const totalDe = (t) => t.lignes.reduce((s, l) => s + (typeof l.montant === "number" ? l.montant : 0), 0);
const nbQuestions = (t) => t.lignes.reduce((s, l) => s + Object.values(l).filter((v) => v === "?").length, 0) + t.precisions.length;

function useCollectes() {
  const [list, setList] = useState(COLLECTES0);
  const [annonce, setAnnonce] = useState(null);
  const maj = (cid, f) => setList((l) => l.map((c) => (c.id === cid ? f(c) : c)));
  const majT = (cid, key, f) => maj(cid, (c) => ({ ...c, tableaux: c.tableaux.map((t) => (t.key === key ? f(t) : t)) }));
  const memo = (texte) => {
    const avant = list;
    setAnnonce({ texte, annuler: () => (setList(avant), setAnnonce(null)), k: Math.random() });
  };
  const label = (cid, key) => list.find((c) => c.id === cid)?.tableaux.find((t) => t.key === key)?.label ?? "";
  return {
    list,
    annonce,
    finAnnonce: () => setAnnonce(null),
    valider(cid, key) {
      memo(`${label(cid, key)} validé`);
      majT(cid, key, (t) => ({ ...t, statut: "valide", precisions: [] }));
    },
    renvoyer(cid, key, motif) {
      memo(`${label(cid, key)} renvoyé au client avec votre motif`);
      majT(cid, key, (t) => ({ ...t, statut: "a_corriger", motif, renvoyeLe: AUJ_ISO }));
    },
    basculer(cid, key, i, col) {
      const k = `${i}:${col}`;
      majT(cid, key, (t) => ({ ...t, precisions: t.precisions.includes(k) ? t.precisions.filter((x) => x !== k) : [...t.precisions, k] }));
    },
    relancer(cid) {
      const c = list.find((x) => x.id === cid);
      setAnnonce({ texte: `Relance envoyée à ${CONTACT[c.soc]} (${SOC[c.soc]})`, k: Math.random() });
      maj(cid, (x) => ({ ...x, relanceLe: AUJ_ISO }));
    },
    demander(cid, texte, cat) {
      maj(cid, (c) => ({ ...c, pieces: [...c.pieces, { id: `p${Math.random()}`, texte, cat, statut: "en_attente", le: AUJ_ISO }] }));
      setAnnonce({ texte: "Pièce demandée : le client la voit sur sa collecte", k: Math.random() });
    },
    creer(data) {
      const id = `${data.soc.toLowerCase()}-${Math.random().toString(36).slice(2, 6)}`;
      setList((l) => [{ id, soc: data.soc, periode: data.periode, creeLe: AUJ_ISO, echeance: data.echeance || null, relanceLe: null, consigne: data.consigne, tableaux: data.tableaux.map((k) => T(k, "brouillon", { lignes: [] })), pieces: [], docs: [] }, ...l]);
      setAnnonce({ texte: `Collecte envoyée à ${CONTACT[data.soc]}`, k: Math.random() });
      return id;
    },
    cellule(cid, key, i, col, v) {
      majT(cid, key, (t) => ({ ...t, lignes: t.lignes.map((l, j) => (j === i ? { ...l, [col]: col === "montant" ? (v === "" ? "" : Number(String(v).replace(/\s/g, "").replace(",", ".")) || v) : v } : l)), precisions: t.precisions.filter((x) => x !== `${i}:${col}`) }));
    },
    ajouterLigne(cid, key) {
      majT(cid, key, (t) => ({ ...t, lignes: [...t.lignes, L("", "", "", "", "")] }));
    },
    transmettre(cid, key) {
      memo(`${label(cid, key)} transmis au cabinet`);
      majT(cid, key, (t) => ({ ...t, statut: "transmis", transmisLe: AUJ_ISO, motif: undefined }));
    },
    deposer(cid, pid) {
      maj(cid, (c) => ({ ...c, pieces: c.pieces.map((p) => (p.id === pid ? { ...p, statut: "fournie" } : p)), docs: [...c.docs, { nom: `${c.pieces.find((p) => p.id === pid)?.texte}.pdf`, taille: "640 Ko", le: AUJ_ISO }] }));
      setAnnonce({ texte: "Document déposé : le cabinet est prévenu", k: Math.random() });
    },
  };
}

/* ---------------------------------------------------------------- Pièces communes */
function Coin({ client }) {
  return (
    <div className="q-coin">
      <a className="q-retour" href="./b-eventail.html"><ArrowLeft aria-hidden="true" />Accueil</a>
      <span className="q-coin__outils">
        <button type="button" className="q-pastille is-claire"><span className="q-point" aria-hidden="true" />{client ? "Atlas Conseil SARL" : "Toutes les sociétés"}</button>
        <button type="button" className="q-pastille"><CircleHelp aria-hidden="true" />Aide</button>
        <button type="button" className="q-pastille"><Inbox aria-hidden="true" />Courrier <b>3</b></button>
        <span className="q-avatar" title={client ? "Karim Haddad" : "Mohamed Ayedi"}>{client ? "KH" : "MA"}</span>
      </span>
    </div>
  );
}

function Menu({ libelle, items }) {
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
      <button type="button" className="q-menu__bouton" aria-label={libelle} aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}><MoreHorizontal aria-hidden="true" /></button>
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
      {a.annuler && <button type="button" className="t-annuler" onClick={a.annuler}><Undo2 aria-hidden="true" />Annuler</button>}
    </div>
  );
}

function Voile({ libelle, teinte, onFermer, large, children }) {
  useEffect(() => {
    const f = (e) => e.key === "Escape" && onFermer();
    document.addEventListener("keydown", f);
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => (document.removeEventListener("keydown", f), (document.body.style.overflow = avant));
  }, [onFermer]);
  return (
    <div className="q-voile" onClick={onFermer}>
      <div className={`q-grande t-grande ${large ? "is-large" : ""}`} role="dialog" aria-modal="true" aria-label={libelle} style={{ "--teinte": teinte }} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

const Ton = ({ statut }) => <span className={`q-ton is-${STATUT[statut].ton}`}>{STATUT[statut].lib}</span>;
const Ini = ({ soc }) => <span className="q-ini is-petit" title={`Suivie par ${SUIVI[soc][1]}`}>{SUIVI[soc][0]}</span>;

/** Les feuillets d'une collecte : un rectangle par tableau, de la couleur de son étape. */
function Feuillets({ c }) {
  return (
    <span className="t-feuillets" role="img" aria-label={c.tableaux.map((t) => `${t.label} : ${STATUT[t.statut].lib}`).join(", ")}>
      {c.tableaux.map((t) => <i key={t.key} className={`is-${t.statut}`} />)}
    </span>
  );
}

/**
 * Une feuille : les lignes d'un tableau, denses, montants alignés. Le cabinet marque une case pour demander une précision et rend son
 * verdict (valider, ou renvoyer avec un motif) ; le client remplit, répond aux « ? » et transmet.
 */
function Feuille({ c, t, act, client, grand, onDecide }) {
  const [renvoi, setRenvoi] = useState(false);
  const [motif, setMotif] = useState("");
  useEffect(() => (setRenvoi(false), setMotif("")), [t.key, c.id]);
  const examen = !client && t.statut === "transmis";
  const saisie = client && (t.statut === "brouillon" || t.statut === "a_corriger");
  const q = nbQuestions(t);
  const preparer = () => (setRenvoi(true), setMotif(t.precisions.length ? `Précisez les ${pluriel(t.precisions.length, "case marquée", "cases marquées")} dans le tableau.` : ""));
  const decider = (f) => (f(), onDecide?.());
  return (
    <div className={`t-feuille ${grand ? "is-grand" : ""}`}>
      {t.statut === "a_corriger" && t.motif && (
        <p className="t-motif"><b>{client ? "Le cabinet demande" : `Renvoyé le ${dateCourte(t.renvoyeLe)}`} :</b> {t.motif}</p>
      )}
      {examen && <p className="t-aide">Cliquez une case pour demander une précision au client ; elle partira avec le renvoi.</p>}
      {saisie && q > 0 && <p className="t-aide is-ambre">{pluriel(q, "case attend", "cases attendent")} votre précision : elles sont marquées d'un « ? ».</p>}
      <div className="t-feuille__cadre">
        <table>
          <caption className="sr-only">{t.label}, {SOC[c.soc]}, {c.periode}</caption>
          <thead>
            <tr>{t.cols.map(([k, lib]) => <th key={k} scope="col" className={k === "montant" ? "is-nombre" : ""}>{lib}</th>)}</tr>
          </thead>
          <tbody>
            {t.lignes.length === 0 && (
              <tr><td colSpan={t.cols.length} className="t-vide">{client ? "Aucune ligne pour l'instant : ajoutez la première." : "Le client n'a encore rien saisi."}</td></tr>
            )}
            {t.lignes.map((l, i) => (
              <tr key={i}>
                {t.cols.map(([k, lib]) => {
                  const v = l[k];
                  const marque = t.precisions.includes(`${i}:${k}`);
                  const inconnu = v === "?";
                  const texte = k === "montant" && typeof v === "number" ? montant(v) : v;
                  const cls = `${k === "montant" ? "is-nombre" : ""} ${marque || inconnu ? "is-question" : ""}`;
                  if (saisie)
                    return (
                      <td key={k} className={cls}>
                        <input aria-label={`${lib}, ligne ${i + 1}`} value={inconnu ? "" : (k === "montant" && typeof v === "number" ? String(v).replace(".", ",") : v)} placeholder={inconnu || marque ? "?" : ""} inputMode={k === "montant" ? "decimal" : undefined} onChange={(e) => act.cellule(c.id, t.key, i, k, e.target.value)} />
                      </td>
                    );
                  if (examen)
                    return (
                      <td key={k} className={cls}>
                        <button type="button" aria-pressed={marque} aria-label={`${lib}, ligne ${i + 1} : ${texte || "vide"}. ${marque ? "Précision demandée, retirer" : "Demander une précision"}`} onClick={() => act.basculer(c.id, t.key, i, k)}>
                          {inconnu ? <span className="t-q">?</span> : texte}{marque && <span className="t-q">?</span>}
                        </button>
                      </td>
                    );
                  return <td key={k} className={cls}>{inconnu ? <span className="t-q">?</span> : texte}</td>;
                })}
              </tr>
            ))}
          </tbody>
          {t.lignes.length > 0 && (
            <tfoot>
              <tr>{t.cols.map(([k], j) => <td key={k} className={k === "montant" ? "is-nombre" : ""}>{j === 0 ? pluriel(t.lignes.length, "ligne") : k === "montant" ? `${montant(totalDe(t))} TND` : ""}</td>)}</tr>
            </tfoot>
          )}
        </table>
      </div>
      {saisie && (
        <div className="t-verdict">
          <button type="button" className="q-b is-petit" onClick={() => act.ajouterLigne(c.id, t.key)}><Plus aria-hidden="true" />Ajouter une ligne</button>
          <span className="t-verdict__reste" />
          <button type="button" className="q-b is-plein" disabled={t.lignes.length === 0} onClick={() => decider(() => act.transmettre(c.id, t.key))}><Send aria-hidden="true" />Transmettre au cabinet</button>
        </div>
      )}
      {examen &&
        (renvoi ? (
          <form className="t-renvoi" onSubmit={(e) => (e.preventDefault(), motif.trim() && decider(() => act.renvoyer(c.id, t.key, motif.trim())))}>
            <label htmlFor={`motif-${c.id}-${t.key}`}>Ce que le client doit corriger</label>
            <span className="t-renvoi__vite">
              {MOTIFS.map((m) => <button type="button" key={m} onClick={() => setMotif(m)} aria-pressed={motif === m}>{m}</button>)}
            </span>
            <textarea id={`motif-${c.id}-${t.key}`} rows={2} value={motif} autoFocus onChange={(e) => setMotif(e.target.value)} placeholder="Écrivez le motif, il s'affiche au client au-dessus du tableau." />
            <span className="t-verdict">
              <button type="button" className="q-b is-petit" onClick={() => setRenvoi(false)}>Annuler</button>
              <span className="t-verdict__reste" />
              <button type="submit" className="q-b is-rouge" disabled={!motif.trim()}><Undo2 aria-hidden="true" />Renvoyer au client</button>
            </span>
          </form>
        ) : (
          <div className="t-verdict">
            <button type="button" className="q-b" onClick={preparer}><Undo2 aria-hidden="true" />Renvoyer{t.precisions.length ? ` (${pluriel(t.precisions.length, "précision")})` : ""}…</button>
            <span className="t-verdict__reste" />
            <button type="button" className="q-b is-vert" onClick={() => decider(() => act.valider(c.id, t.key))}><Check aria-hidden="true" />Valider ce tableau</button>
          </div>
        ))}
    </div>
  );
}

/** Les pièces que le cabinet demande, avec la ligne pour en demander une autre. */
function Pieces({ c, act, client }) {
  const [texte, setTexte] = useState("");
  const [cat, setCat] = useState("client");
  return (
    <section className="t-bloc" aria-labelledby={`pieces-${c.id}`}>
      <h3 id={`pieces-${c.id}`}>Pièces demandées</h3>
      {c.pieces.length === 0 && <p className="q-doux">{client ? "Le cabinet ne vous demande aucune pièce." : "Aucune pièce demandée pour l'instant."}</p>}
      <ul className="t-pieces">
        {c.pieces.map((p) => (
          <li key={p.id} className={p.statut === "fournie" ? "is-fournie" : ""}>
            <span className="t-coche" aria-hidden="true">{p.statut === "fournie" && <Check />}</span>
            <span><b>{p.texte}</b><small>{p.cat === "client" ? "Pièce client" : "Pièce fournisseur"}, demandée le {dateCourte(p.le)}{p.statut === "fournie" ? ", fournie" : ""}</small></span>
            {client && p.statut === "en_attente" && <button type="button" className="q-b is-petit" onClick={() => act.deposer(c.id, p.id)}><Upload aria-hidden="true" />Déposer</button>}
          </li>
        ))}
      </ul>
      {!client && (
        <form className="t-demande" onSubmit={(e) => (e.preventDefault(), texte.trim() && (act.demander(c.id, texte.trim(), cat), setTexte("")))}>
          <label className="sr-only" htmlFor={`dem-${c.id}`}>Pièce à demander</label>
          <input id={`dem-${c.id}`} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Demander une pièce : facture, contrat, relevé…" />
          <span className="t-bascule" role="radiogroup" aria-label="Pièce client ou fournisseur">
            {[["client", "Client"], ["fournisseur", "Fournisseur"]].map(([v, lib]) => <button key={v} type="button" role="radio" aria-checked={cat === v} onClick={() => setCat(v)}>{lib}</button>)}
          </span>
          <button type="submit" className="q-b is-petit is-plein" disabled={!texte.trim()}>Demander</button>
        </form>
      )}
    </section>
  );
}

/** La collecte ouverte en grand : ses tableaux en feuilles qu'on déplie une à une, ses pièces, ses documents. */
function CollecteOuverte({ c, act, onFermer }) {
  const e = etat(c);
  const premier = c.tableaux.find((t) => t.statut === "transmis") ?? null;
  const [ouvert, setOuvert] = useState(premier?.key ?? null);
  const [histoire, setHistoire] = useState(false);
  const suivant = () => setOuvert(c.tableaux.find((t) => t.statut === "transmis" && t.key !== ouvert)?.key ?? null);
  return (
    <Voile libelle={`Collecte ${c.periode} de ${SOC[c.soc]}`} teinte={TEINTE[e.ton]} onFermer={onFermer} large>
      <header className="t-grande__tete">
        <div>
          <span className="t-grande__code">{c.soc}</span>
          <h2>{SOC[c.soc]}, {c.periode.toLowerCase()}</h2>
          <p className={e.ton === "retard" ? "is-rouge" : ""}>{e.phrase}</p>
        </div>
        {e.phase !== "validee" && e.reste > 0 && <button type="button" className="q-b is-petit" onClick={() => act.relancer(c.id)}><Bell aria-hidden="true" />Relancer</button>}
        <Menu libelle="Autres actions" items={[{ lib: "Modifier la collecte", icone: Pencil }, { lib: "Voir comme le client", icone: Eye }, { lib: "Archiver", icone: Archive }]} />
        <button type="button" className="q-fermer" onClick={onFermer} aria-label="Reposer la collecte"><X aria-hidden="true" /></button>
      </header>
      <p className="t-grande__meta">
        <span>{echeanceTexte(c)}</span>
        <span>{c.relanceLe ? `Relancé ${ilYa(c.relanceLe)}` : "Jamais relancé"}</span>
        <span>Suivie par {SUIVI[c.soc][1]}</span>
        <span>Interlocuteur : {CONTACT[c.soc]}</span>
      </p>
      {c.consigne && <p className="t-consigne"><b>Consigne au client :</b> {c.consigne}</p>}
      <div className="t-grande__corps">
        <section className="t-bloc" aria-labelledby={`tab-${c.id}`}>
          <h3 id={`tab-${c.id}`}>Les tableaux <small>{pluriel(e.valides, "validé", "validés")} sur {c.tableaux.length}</small></h3>
          <ol className="t-liasse">
            {c.tableaux.map((t) => {
              const on = ouvert === t.key;
              const q = nbQuestions(t);
              return (
                <li key={t.key} className={`is-${t.statut} ${on ? "is-ouvert" : ""}`}>
                  <button type="button" className="t-liasse__tete" aria-expanded={on} onClick={() => setOuvert(on ? null : t.key)}>
                    <span className="t-liasse__nom"><b>{t.label}</b><small>{t.lignes.length ? `${pluriel(t.lignes.length, "ligne")}, ${montant(totalDe(t))} TND` : "Aucune ligne"}{q ? `, ${pluriel(q, "précision")}` : ""}</small></span>
                    <Ton statut={t.statut} />
                    <ChevronDown aria-hidden="true" className="t-liasse__fleche" />
                  </button>
                  {on && <Feuille c={c} t={t} act={act} onDecide={suivant} />}
                </li>
              );
            })}
          </ol>
        </section>
        <Pieces c={c} act={act} />
        <section className="t-bloc" aria-labelledby={`docs-${c.id}`}>
          <h3 id={`docs-${c.id}`}>Documents reçus</h3>
          {c.docs.length === 0 ? <p className="q-doux">Aucun document déposé.</p> : (
            <ul className="t-docs">{c.docs.map((x) => <li key={x.nom}><Paperclip aria-hidden="true" /><b>{x.nom}</b><small>{x.taille}, le {dateCourte(x.le)}</small></li>)}</ul>
          )}
        </section>
        <button type="button" className="q-lien t-histoire" aria-expanded={histoire} onClick={() => setHistoire((v) => !v)}><History aria-hidden="true" />{histoire ? "Masquer l'historique" : "Voir l'historique"}</button>
        {histoire && (
          <ol className="t-journal">
            <li><b>{dateCourte(c.creeLe)}</b> {SUIVI[c.soc][1]} a demandé {pluriel(c.tableaux.length, "tableau")}.</li>
            {c.tableaux.filter((t) => t.transmisLe).map((t) => <li key={t.key}><b>{dateCourte(t.transmisLe)}</b> {CONTACT[c.soc]} a transmis {t.label}.</li>)}
            {c.relanceLe && <li><b>{dateCourte(c.relanceLe)}</b> Le cabinet a relancé le client.</li>}
          </ol>
        )}
      </div>
    </Voile>
  );
}

/** Créer une collecte : le client, la période, les tableaux (repris de sa dernière collecte), l'échéance et la consigne. */
function NouvelleCollecte({ list, act, onFermer, onCree }) {
  const [soc, setSoc] = useState("");
  const [periode, setPeriode] = useState("Décembre 2026");
  const [tab, setTab] = useState([]);
  const [echeance, setEcheance] = useState("2027-01-05");
  const [consigne, setConsigne] = useState("");
  const [erreur, setErreur] = useState("");
  const [q, setQ] = useState("");
  const derniere = (s) => list.find((c) => c.soc === s);
  const choisir = (s) => (setSoc(s), setTab(derniere(s)?.tableaux.map((t) => t.key) ?? []), setErreur(""));
  const creer = (e) => {
    e.preventDefault();
    if (!soc) return setErreur("Choisissez le client.");
    if (!tab.length) return setErreur("Demandez au moins un tableau.");
    if (list.some((c) => c.soc === soc && c.periode === periode)) return setErreur(`${SOC[soc]} a déjà une collecte pour ${periode.toLowerCase()}.`);
    onCree(act.creer({ soc, periode, tableaux: tab, echeance, consigne }));
  };
  const socs = Object.keys(SOC).filter((s) => !q || norm(`${s} ${SOC[s]}`).includes(norm(q)));
  return (
    <Voile libelle="Nouvelle collecte" teinte={TEINTE.client} onFermer={onFermer}>
      <header className="t-grande__tete">
        <div><h2>Nouvelle collecte</h2><p>Le client la reçoit aussitôt, avec la liste de ce qu'il doit remplir.</p></div>
        <button type="button" className="q-fermer" onClick={onFermer} aria-label="Fermer"><X aria-hidden="true" /></button>
      </header>
      <form className="t-nouvelle" onSubmit={creer}>
        <fieldset>
          <legend>Pour quel client ?</legend>
          <label className="t-chercher"><Search aria-hidden="true" /><span className="sr-only">Chercher un client</span><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un client" /></label>
          <span className="t-choix" role="radiogroup" aria-label="Client">
            {socs.map((s) => <button key={s} type="button" role="radio" aria-checked={soc === s} onClick={() => choisir(s)}><b>{s}</b>{SOC[s]}</button>)}
          </span>
        </fieldset>
        <fieldset>
          <legend>Quelle période ?</legend>
          <span className="t-choix" role="radiogroup" aria-label="Période">
            {["Novembre 2026", "Décembre 2026", "4e trimestre 2026"].map((p) => <button key={p} type="button" role="radio" aria-checked={periode === p} onClick={() => setPeriode(p)}>{p}</button>)}
          </span>
        </fieldset>
        <fieldset>
          <legend>Quels tableaux ? {soc && derniere(soc) && <small>Repris de sa collecte de {derniere(soc).periode.toLowerCase()}</small>}</legend>
          <span className="t-choix">
            {TABLEAUX.map((k) => <button key={k} type="button" aria-pressed={tab.includes(k)} onClick={() => setTab((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]))}>{tab.includes(k) && <Check aria-hidden="true" />}{MODELES[k].label}</button>)}
          </span>
        </fieldset>
        <div className="t-nouvelle__deux">
          <label className="t-champ">À rendre avant le<input type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} /></label>
          <label className="t-champ">Consigne au client (facultative)<input value={consigne} onChange={(e) => setConsigne(e.target.value)} placeholder="Par exemple : joignez les relevés des deux banques." /></label>
        </div>
        {erreur && <p className="t-erreur" role="alert">{erreur}</p>}
        <span className="t-verdict">
          <button type="button" className="q-b is-petit" onClick={onFermer}>Annuler</button>
          <span className="t-verdict__reste" />
          <button type="submit" className="q-b is-plein"><Send aria-hidden="true" />Envoyer au client</button>
        </span>
      </form>
    </Voile>
  );
}

function Tete({ titre, children, recherche, setRecherche, action }) {
  return (
    <header className="q-tete">
      <div><h1>{titre}</h1><p>{children}</p></div>
      {setRecherche && <label className="q-trouver"><Search aria-hidden="true" /><span className="sr-only">Chercher</span><input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un client, une période" /></label>}
      {action}
    </header>
  );
}
const resume = (list) => {
  const e = list.map(etat);
  const ex = e.filter((x) => x.phase === "examiner").length;
  const cl = e.filter((x) => x.phase === "client").length;
  const rt = e.filter((x) => x.ton === "retard").length;
  return `${pluriel(ex, "collecte attend", "collectes attendent")} votre examen ; ${pluriel(cl, "est", "sont")} chez les clients${rt ? `, dont ${rt} en retard` : ""}.`;
};

/* ================================================================ 1. Les enveloppes */
function Enveloppes() {
  const act = useCollectes();
  const [ouverte, setOuverte] = useState(null);
  const [nouvelle, setNouvelle] = useState(false);
  const [q, setQ] = useState("");
  const [pile, setPile] = useState(false);
  const vues = act.list.filter((c) => !q || norm(`${c.soc} ${SOC[c.soc]} ${c.periode}`).includes(norm(q)));
  const rang = (ph) => vues.filter((c) => etat(c).phase === ph);
  const examiner = rang("examiner");
  const client = rang("client").sort((a, b) => etat(b).retard - etat(a).retard);
  const validees = rang("validee");
  const carte = (c, k) => {
    const e = etat(c);
    return (
      <li key={c.id} style={{ "--k": k, "--teinte": TEINTE[e.ton] }}>
        <article className={`t-env is-${e.ton}`}>
          <button type="button" className="t-env__ouvrir" onClick={() => setOuverte(c.id)} aria-label={`Ouvrir la collecte ${c.periode} de ${SOC[c.soc]}`} />
          <header><b>{c.soc}</b><span>{c.periode}</span></header>
          <p className="t-env__nom">{SOC[c.soc]}</p>
          <Feuillets c={c} />
          <p className="t-env__phrase">{e.phrase}</p>
          <footer>
            <span className={e.ton === "retard" ? "is-rouge" : ""}>{e.phase === "validee" ? `${pluriel(c.tableaux.length, "tableau")}` : c.echeance ? `Avant le ${dateCourte(c.echeance)}` : "Sans échéance"}</span>
            {e.phase === "client" && (
              <button type="button" className="t-env__relance" onClick={() => act.relancer(c.id)} disabled={c.relanceLe === AUJ_ISO}>
                <Bell aria-hidden="true" />{c.relanceLe === AUJ_ISO ? "Relancé" : "Relancer"}
              </button>
            )}
            <Ini soc={c.soc} />
          </footer>
        </article>
      </li>
    );
  };
  const ouverteC = act.list.find((c) => c.id === ouverte);
  return (
    <main className="q-page">
      <Coin />
      <Tete titre="Les collectes de pièces" recherche={q} setRecherche={setQ}>{resume(act.list)}</Tete>
      {examiner.length > 0 && (
        <section className="q-rang" aria-labelledby="t-r1">
          <h2 id="t-r1">À examiner <span>Le client a transmis ; c'est à vous.</span></h2>
          <ul className="t-envs">{examiner.map(carte)}</ul>
        </section>
      )}
      <section className="q-rang" aria-labelledby="t-r2">
        <h2 id="t-r2">Chez le client <span>Les plus en retard d'abord.</span></h2>
        <ul className="t-envs">
          {!q && (
            <li>
              <button type="button" className="t-env is-vierge" onClick={() => setNouvelle(true)}>
                <Plus aria-hidden="true" /><b>Nouvelle collecte</b><small>Un client, une période, les tableaux à remplir</small>
              </button>
            </li>
          )}
          {client.map(carte)}
        </ul>
      </section>
      {validees.length > 0 && (
        <section className="q-rang" aria-labelledby="t-r3">
          <h2 id="t-r3">Validées <span>{pluriel(validees.length, "collecte terminée", "collectes terminées")}.</span></h2>
          {pile ? <ul className="t-envs">{validees.map(carte)}</ul> : (
            <button type="button" className="q-pile-sommeil" onClick={() => setPile(true)} aria-expanded="false">
              {[0, 1, 2].map((i) => <span key={i} style={{ "--i": i }} aria-hidden="true" />)}
              <b>{pluriel(validees.length, "enveloppe classée", "enveloppes classées")}</b><small>Étaler la pile</small>
            </button>
          )}
        </section>
      )}
      {ouverteC && <CollecteOuverte key={ouverteC.id} c={ouverteC} act={act} onFermer={() => setOuverte(null)} />}
      {nouvelle && <NouvelleCollecte list={act.list} act={act} onFermer={() => setNouvelle(false)} onCree={(id) => (setNouvelle(false), setOuverte(id))} />}
      <Annonce a={act.annonce} onFin={act.finAnnonce} />
    </main>
  );
}

/* ================================================================ 2. La file */
function File() {
  const act = useCollectes();
  const file = act.list.flatMap((c) => c.tableaux.filter((t) => t.statut === "transmis").map((t) => ({ c, t }))).sort((a, b) => a.t.transmisLe.localeCompare(b.t.transmisLe));
  const [cle, setCle] = useState(file[0] ? `${file[0].c.id}/${file[0].t.key}` : null);
  const [nouvelle, setNouvelle] = useState(false);
  const [ouverte, setOuverte] = useState(null);
  const courant = file.find((x) => `${x.c.id}/${x.t.key}` === cle) ?? file[0] ?? null;
  const suivant = () => {
    const i = file.findIndex((x) => x === courant);
    const n = file[i + 1] ?? file[i - 1];
    setCle(n ? `${n.c.id}/${n.t.key}` : null);
  };
  const relances = act.list.filter((c) => etat(c).phase === "client").sort((a, b) => etat(b).retard - etat(a).retard);
  useEffect(() => {
    const f = (e) => {
      if (/INPUT|TEXTAREA/.test(e.target.tagName) || !courant || ouverte || nouvelle) return;
      if (e.key === "j" || e.key === "ArrowRight") {
        const i = file.findIndex((x) => x === courant);
        const n = file[i + 1];
        if (n) setCle(`${n.c.id}/${n.t.key}`);
      }
    };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  });
  const ouverteC = act.list.find((c) => c.id === ouverte);
  return (
    <main className="q-page">
      <Coin />
      <Tete titre="La file d'examen" action={<button type="button" className="q-b is-clair" onClick={() => setNouvelle(true)}><Plus aria-hidden="true" />Nouvelle collecte</button>}>
        {file.length ? `${pluriel(file.length, "tableau transmis attend", "tableaux transmis attendent")} votre examen, le plus ancien en premier. Décidez, le suivant arrive.` : "Rien à examiner : tous les tableaux transmis sont traités."}
      </Tete>
      <div className="t-file">
        <div className="t-file__main">
          {file.length > 0 && (
            <ol className="t-tickets" aria-label="Tableaux à examiner">
              {file.map((x, i) => {
                const on = x === courant;
                return (
                  <li key={`${x.c.id}/${x.t.key}`}>
                    <button type="button" aria-current={on ? "true" : undefined} onClick={() => setCle(`${x.c.id}/${x.t.key}`)}>
                      <b>{x.c.soc}</b><span>{x.t.label}</span><small>{x.t.transmisLe === AUJ_ISO ? "à l'instant" : `transmis ${ilYa(x.t.transmisLe)}`}</small>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          {courant ? (
            <article className="t-pupitre" key={`${courant.c.id}/${courant.t.key}`} style={{ "--teinte": TEINTE.examiner }}>
              <header>
                <div>
                  <span className="t-pupitre__ou">{SOC[courant.c.soc]}, {courant.c.periode.toLowerCase()}</span>
                  <h2>{courant.t.label}</h2>
                  <small>Transmis par {CONTACT[courant.c.soc]} le {dateCourte(courant.t.transmisLe)} ; {file.indexOf(courant) === 0 ? "1er" : `${file.indexOf(courant) + 1}e`} sur {file.length}</small>
                </div>
                <button type="button" className="q-lien" onClick={() => setOuverte(courant.c.id)}>Toute la collecte<ArrowRight aria-hidden="true" /></button>
              </header>
              <Feuille c={courant.c} t={courant.t} act={act} grand onDecide={suivant} />
              <p className="t-raccourci">Touche <kbd>J</kbd> ou <kbd>→</kbd> : passer au suivant sans décider.</p>
            </article>
          ) : (
            <div className="t-pupitre is-vide">
              <Check aria-hidden="true" />
              <h2>La file est vide</h2>
              <p>Dès qu'un client transmet un tableau, il arrive ici.</p>
            </div>
          )}
        </div>
        <aside className="t-file__cote" aria-labelledby="t-attente">
          <h2 id="t-attente">Ils vous doivent des pièces</h2>
          <ul>
            {relances.map((c) => {
              const e = etat(c);
              return (
                <li key={c.id} style={{ "--teinte": TEINTE[e.ton] }}>
                  <button type="button" className="t-attente__ouvrir" onClick={() => setOuverte(c.id)}>
                    <b>{c.soc}</b><span>{SOC[c.soc]}, {c.periode.toLowerCase()}</span>
                    <small className={e.retard ? "is-rouge" : ""}>{e.retard ? `En retard de ${pluriel(e.retard, "jour")}` : c.echeance ? `Avant le ${dateCourte(c.echeance)}` : "Sans échéance"}</small>
                  </button>
                  <button type="button" className="q-b is-petit" onClick={() => act.relancer(c.id)} disabled={c.relanceLe === AUJ_ISO}>
                    <Bell aria-hidden="true" />{c.relanceLe === AUJ_ISO ? "Relancé" : "Relancer"}
                  </button>
                  <small className="t-attente__vu">{c.relanceLe ? `Dernière relance ${ilYa(c.relanceLe)}` : "Jamais relancé"}</small>
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
      {ouverteC && <CollecteOuverte key={ouverteC.id} c={ouverteC} act={act} onFermer={() => setOuverte(null)} />}
      {nouvelle && <NouvelleCollecte list={act.list} act={act} onFermer={() => setNouvelle(false)} onCree={(id) => (setNouvelle(false), setOuverte(id))} />}
      <Annonce a={act.annonce} onFin={act.finAnnonce} />
    </main>
  );
}

/* ================================================================ 3. Le planning */
const DEBUT = d("2026-10-01");
const DUREE = 92;
const pos = (iso) => Math.min(100, Math.max(0, ((d(iso) - DEBUT) / JOUR / DUREE) * 100));
function Planning() {
  const act = useCollectes();
  const [ouverte, setOuverte] = useState(null);
  const [nouvelle, setNouvelle] = useState(false);
  const [q, setQ] = useState("");
  const socs = [...new Set(act.list.map((c) => c.soc))]
    .filter((s) => !q || norm(`${s} ${SOC[s]}`).includes(norm(q)))
    .map((s) => ({ s, cs: act.list.filter((c) => c.soc === s) }))
    .sort((a, b) => Math.max(...b.cs.map((c) => etat(c).retard)) - Math.max(...a.cs.map((c) => etat(c).retard)) || a.s.localeCompare(b.s));
  const barre = (c, voie) => {
    const e = etat(c);
    const fin = c.echeance ?? AUJ_ISO;
    const parts = ["valide", "transmis", "a_corriger", "brouillon"].map((s) => [s, c.tableaux.filter((t) => t.statut === s).length]).filter(([, n]) => n);
    return (
      <span key={c.id} className="t-barre-groupe">
        <button type="button" className={`t-barre is-${e.ton}`} style={{ top: 12 + voie * 46, left: `${pos(c.creeLe)}%`, width: `${pos(fin) - pos(c.creeLe)}%`, "--teinte": TEINTE[e.ton] }} onClick={() => setOuverte(c.id)}
          aria-label={`${SOC[c.soc]}, ${c.periode} : ${e.phrase} ${echeanceTexte(c)}.`.replace(/\.\./g, ".")}>
          <span className="t-barre__texte"><b>{c.periode.split(" ")[0]}</b> {e.phase === "examiner" ? `${e.examiner} à examiner` : e.phase === "validee" ? "validée" : e.retard ? `${e.reste} en attente` : `${e.reste} chez le client`}</span>
          <span className="t-barre__etapes" aria-hidden="true">{parts.map(([s, n]) => <i key={s} className={`is-${s}`} style={{ flex: n }} />)}</span>
        </button>
        {e.retard > 0 && <span className="t-barre__retard" style={{ top: 12 + voie * 46, left: `${pos(fin)}%`, width: `${pos(AUJ_ISO) - pos(fin)}%` }} aria-hidden="true"><b>+{e.retard} j</b></span>}
      </span>
    );
  };
  const groupes = [
    ["En retard", (e) => e.ton === "retard"],
    ["À examiner", (e) => e.phase === "examiner"],
    ["Chez le client, dans les temps", (e) => e.phase === "client" && !e.retard],
    ["Validées", (e) => e.phase === "validee"],
  ];
  const ouverteC = act.list.find((c) => c.id === ouverte);
  return (
    <main className="q-page">
      <Coin />
      <Tete titre="Le planning des collectes" recherche={q} setRecherche={setQ} action={<button type="button" className="q-b is-clair" onClick={() => setNouvelle(true)}><Plus aria-hidden="true" />Nouvelle collecte</button>}>
        {resume(act.list)} Chaque barre va de la demande à l'échéance ; le rouge, au-delà, c'est le retard.
      </Tete>
      <section className="t-plan" aria-label="Planning par client">
        <div className="t-plan__mois" aria-hidden="true">
          <span />
          <div>
            {[["Octobre", "2026-10-01"], ["Novembre", "2026-11-01"], ["Décembre", "2026-12-01"]].map(([m, iso]) => <b key={m} style={{ left: `${pos(iso)}%` }}>{m}</b>)}
            <i className="t-plan__auj" style={{ left: `${pos(AUJ_ISO)}%` }}><span>Aujourd'hui</span></i>
          </div>
        </div>
        <ul>
          {socs.map(({ s, cs }) => (
            <li key={s}>
              <span className="t-plan__qui"><b>{s}</b><small>{SOC[s]}</small><Ini soc={s} /></span>
              {(() => {
                // Deux collectes du même client qui se chevauchent passent sur deux lignes.
                const fins = [];
                const voies = [...cs].sort((a, b) => a.creeLe.localeCompare(b.creeLe)).map((c) => {
                  const fin = c.echeance && depuis(c.echeance) > 0 && etat(c).reste ? AUJ_ISO : (c.echeance ?? AUJ_ISO);
                  let v = fins.findIndex((f) => f < c.creeLe);
                  if (v < 0) v = fins.length;
                  fins[v] = fin;
                  return [c, v];
                });
                return (
                  <div className="t-plan__piste" style={{ height: 16 + fins.length * 46 }}>
                    {[pos("2026-11-01"), pos("2026-12-01")].map((x) => <i key={x} className="t-plan__filet" style={{ left: `${x}%` }} />)}
                    <i className="t-plan__auj" style={{ left: `${pos(AUJ_ISO)}%` }} />
                    {voies.map(([c, v]) => barre(c, v))}
                  </div>
                );
              })()}
            </li>
          ))}
        </ul>
        <p className="t-legende">
          {Object.entries(STATUT).map(([k, v]) => <span key={k}><i className={`is-${k}`} />{v.lib}</span>)}
        </p>
      </section>
      <div className="t-agenda">
        {groupes.map(([titre, f]) => {
          const cs = act.list.filter((c) => f(etat(c)) && (!q || norm(`${c.soc} ${SOC[c.soc]}`).includes(norm(q))));
          if (!cs.length) return null;
          return (
            <section key={titre} className="q-rang">
              <h2>{titre} <span>{cs.length}</span></h2>
              <ul>
                {cs.map((c) => {
                  const e = etat(c);
                  return (
                    <li key={c.id} style={{ "--teinte": TEINTE[e.ton] }}>
                      <button type="button" onClick={() => setOuverte(c.id)}>
                        <b>{c.soc}</b><span>{SOC[c.soc]}, {c.periode.toLowerCase()}</span>
                        <Feuillets c={c} />
                        <small className={e.retard ? "is-rouge" : ""}>{e.phrase}</small>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      {ouverteC && <CollecteOuverte key={ouverteC.id} c={ouverteC} act={act} onFermer={() => setOuverte(null)} />}
      {nouvelle && <NouvelleCollecte list={act.list} act={act} onFermer={() => setNouvelle(false)} onCree={(id) => (setNouvelle(false), setOuverte(id))} />}
      <Annonce a={act.annonce} onFin={act.finAnnonce} />
    </main>
  );
}

/* ================================================================ Côté client (commun) */
function Client() {
  const act = useCollectes();
  const miennes = act.list.filter((c) => c.soc === "ATL");
  const c = miennes[0];
  const e = etat(c);
  const [ouvert, setOuvert] = useState(null);
  const [anciennes, setAnciennes] = useState(false);
  const aFaire = c.tableaux.filter((t) => t.statut === "brouillon" || t.statut === "a_corriger").sort((a, b) => (a.statut === "a_corriger" ? -1 : 1));
  const chezCabinet = c.tableaux.filter((t) => t.statut === "transmis");
  const valides = c.tableaux.filter((t) => t.statut === "valide");
  const pieces = c.pieces.filter((p) => p.statut === "en_attente");
  const t = c.tableaux.find((x) => x.key === ouvert);
  const fiche = (x, k) => (
    <li key={x.key} style={{ "--k": k, "--teinte": x.statut === "a_corriger" ? TEINTE.retard : x.statut === "valide" ? TEINTE.validee : x.statut === "transmis" ? TEINTE.examiner : TEINTE.client }}>
      <button type="button" className="t-tache" onClick={() => setOuvert(x.key)}>
        <span className="t-tache__haut"><b>{x.label}</b><Ton statut={x.statut} /></span>
        <span className="t-tache__texte">
          {x.statut === "a_corriger" ? x.motif : x.statut === "brouillon" ? (x.lignes.length ? `${pluriel(x.lignes.length, "ligne saisie", "lignes saisies")}, pas encore transmis.` : "Rien de saisi pour l'instant.") : x.statut === "transmis" ? `Transmis le ${dateCourte(x.transmisLe)}, le cabinet l'examine.` : "Validé par le cabinet."}
        </span>
        <span className="t-tache__pied">{x.statut === "brouillon" || x.statut === "a_corriger" ? <>{x.statut === "a_corriger" ? "Corriger" : "Remplir"}<ArrowRight aria-hidden="true" /></> : "Voir"}</span>
      </button>
    </li>
  );
  return (
    <main className="q-page">
      <Coin client />
      <Tete titre="Vos pièces pour le cabinet">
        {aFaire.length + pieces.length
          ? `${point(`${c.periode} : ${enPhrase([aFaire.length && pluriel(aFaire.length, "tableau à remplir", "tableaux à remplir"), pieces.length && pluriel(pieces.length, "pièce à déposer", "pièces à déposer")].filter(Boolean))}${c.echeance ? `, à rendre avant le ${dateCourte(c.echeance)}` : ""}`)}${e.retard ? ` La date est passée de ${pluriel(e.retard, "jour")}.` : ""}`
          : `${c.periode} : tout est chez le cabinet. Vous serez prévenu s'il faut corriger.`}
      </Tete>
      {c.consigne && <p className="t-mot"><b>Le mot du cabinet</b>{c.consigne}<small>{SUIVI[c.soc][1]}</small></p>}
      {(aFaire.length > 0 || pieces.length > 0) && (
        <section className="q-rang">
          <h2>À faire <span>Ce qui est renvoyé d'abord.</span></h2>
          <ul className="t-taches">
            {aFaire.map(fiche)}
            {pieces.map((p, k) => (
              <li key={p.id} style={{ "--k": aFaire.length + k, "--teinte": TEINTE.client }}>
                <div className="t-tache is-piece">
                  <span className="t-tache__haut"><b>{p.texte}</b><span className="q-ton is-ambre">Pièce demandée</span></span>
                  <span className="t-tache__texte">{p.cat === "client" ? "Pièce client" : "Pièce fournisseur"}, {point(`demandée le ${dateCourte(p.le)}`)}</span>
                  <span className="t-tache__pied"><button type="button" className="q-b is-petit is-plein" onClick={() => act.deposer(c.id, p.id)}><Upload aria-hidden="true" />Déposer le document</button></span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      {chezCabinet.length > 0 && <section className="q-rang"><h2>Chez le cabinet <span>Verrouillés pendant l'examen.</span></h2><ul className="t-taches">{chezCabinet.map(fiche)}</ul></section>}
      {valides.length > 0 && <section className="q-rang"><h2>Validés</h2><ul className="t-taches">{valides.map(fiche)}</ul></section>}
      <section className="q-rang">
        <h2>Les mois précédents</h2>
        {anciennes ? (
          <ul className="t-taches">{miennes.slice(1).map((m) => <li key={m.id}><div className="t-tache"><span className="t-tache__haut"><b>{m.periode}</b><span className="q-ton is-vert">Validée</span></span><span className="t-tache__texte">{etat(m).phrase}</span></div></li>)}</ul>
        ) : (
          <button type="button" className="q-pile-sommeil" onClick={() => setAnciennes(true)}>
            {[0, 1, 2].map((i) => <span key={i} style={{ "--i": i }} aria-hidden="true" />)}<b>{pluriel(miennes.length - 1, "mois", "mois")} classé{miennes.length > 2 ? "s" : ""}</b><small>Étaler la pile</small>
          </button>
        )}
      </section>
      {t && (
        <Voile libelle={t.label} teinte={TEINTE[t.statut === "a_corriger" ? "retard" : "client"]} onFermer={() => setOuvert(null)} large>
          <header className="t-grande__tete">
            <div><span className="t-grande__code">{c.periode}</span><h2>{t.label}</h2><p>{t.statut === "brouillon" || t.statut === "a_corriger" ? "Saisissez les lignes ; elles s'enregistrent toutes seules. Transmettez quand le tableau est complet." : STATUT[t.statut].lib}</p></div>
            <button type="button" className="q-fermer" onClick={() => setOuvert(null)} aria-label="Fermer"><X aria-hidden="true" /></button>
          </header>
          <div className="t-grande__corps"><Feuille c={c} t={t} act={act} client grand onDecide={() => setOuvert(null)} /></div>
        </Voile>
      )}
      <Annonce a={act.annonce} onFin={act.finAnnonce} />
    </main>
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
.q-comptes { display:grid; gap:12px; }
.q-comptes ul { display:grid; margin:0; padding:0; list-style:none; }
.q-comptes li { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; padding:10px 0; border-bottom:1px solid var(--filet); }
.q-comptes li:last-child { border-bottom:0; }
.q-comptes__qui { display:grid; min-width:min(180px, 100%); flex:1; }
.q-comptes li > .q-acces { white-space:nowrap; }
.q-comptes__qui small { color:var(--gris); font-size:13px; }
.q-ajout-compte { display:flex; flex-wrap:wrap; gap:8px; }
.q-ajout-compte input { height:34px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; color:var(--encre); }
.q-ajout-compte input:focus { border-color:var(--bleu); outline:none; }
.q-rang { margin-top:36px; }
.q-rang h2 { display:flex; flex-wrap:wrap; align-items:baseline; gap:6px 14px; margin:0 0 14px; color:var(--clair); font:800 28px var(--titre); }
.q-rang h2 span { color:var(--doux); font:500 14.5px var(--corps); }
@keyframes q-pose { from { opacity:0; transform:translateY(14px) rotate(-1.2deg); } }
.q-pile-sommeil { position:relative; display:flex; width:270px; aspect-ratio:1.75; flex-direction:column; justify-content:flex-end; padding:18px; border:0; background:none; color:var(--clair); text-align:left; }
.q-pile-sommeil span { position:absolute; inset:0; border:1px solid var(--trait); border-radius:12px; background:var(--tapis-3); transform:rotate(calc(var(--i) * 3deg - 3deg)) translateY(calc(var(--i) * -5px)); transition:transform .25s var(--courbe); }
.q-pile-sommeil:hover span { transform:rotate(calc(var(--i) * 6deg - 6deg)) translateY(calc(var(--i) * -8px)); }
.q-pile-sommeil b, .q-pile-sommeil small { position:relative; }
.q-pile-sommeil b { font:800 24px var(--titre); } .q-pile-sommeil small { color:var(--doux); }
.q-voile { position:fixed; inset:0; z-index:80; display:grid; place-items:center; padding:20px; background:rgb(10 13 17 / .62); animation:q-fondu .2s ease both; }
@keyframes q-fondu { from { opacity:0; } }
.q-grande { position:relative; display:flex; width:min(760px, 100%); max-height:calc(100vh - 40px); flex-direction:column; overflow:auto; border-radius:18px; background:var(--carte); color:var(--encre); box-shadow:0 40px 80px -30px rgb(0 0 0); outline:none;
  animation:q-souleve .34s var(--courbe) both; }
@keyframes q-souleve { from { opacity:0; transform:scale(.86) rotate(-2deg); } }
.q-grande::before { content:""; position:absolute; inset:0 auto 0 0; width:10px; background:var(--teinte); }
.q-fermer { display:grid; width:36px; height:36px; place-items:center; border:0; border-radius:9px; background:var(--pale); }
.q-b:disabled { cursor:default; opacity:.45; }
.q-b.is-vert { border-color:var(--vert); background:var(--vert); color:#fff; }
.q-b.is-rouge { border-color:var(--rouge); background:var(--rouge); color:#fff; }
.q-ton.is-vert { background:var(--vert-pale); color:var(--vert); }
.q-annonce { gap:12px; }
.t-annuler { display:inline-flex; align-items:center; gap:5px; margin-left:6px; padding:4px 10px; border:1px solid var(--ligne); border-radius:8px; background:#fff; color:var(--encre); font-size:13.5px; font-weight:600; }
.t-annuler svg { width:14px !important; height:14px !important; color:var(--encre) !important; }

/* feuillets */
.t-feuillets { display:flex; gap:4px; }
.t-feuillets i { width:18px; height:22px; border-radius:3px; background:#E3E7EC; box-shadow:inset 0 -3px 0 rgb(0 0 0 / .06); }
.t-feuillets i.is-transmis { background:#7C93F7; } .t-feuillets i.is-a_corriger { background:var(--rouge); } .t-feuillets i.is-valide { background:var(--vert); }

/* 1. enveloppes */
.t-envs { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:18px; margin:0; padding:0; list-style:none; }
.t-env { position:relative; display:flex; height:100%; min-height:210px; flex-direction:column; gap:8px; padding:30px 18px 14px; overflow:hidden; border-radius:12px; background:var(--carte); color:var(--encre); box-shadow:var(--ombre); transition:transform .22s var(--courbe); animation:q-pose .4s var(--courbe) both; animation-delay:calc(var(--k, 0) * 35ms); }
.t-env::before { content:""; position:absolute; inset:0 0 auto 0; height:22px; background:var(--teinte); clip-path:polygon(0 0, 100% 0, 50% 100%); opacity:.95; }
.t-env:hover { transform:translateY(-4px) rotate(-.5deg); }
.t-env__ouvrir { position:absolute; inset:0; z-index:1; border:0; border-radius:12px; background:none; }
.t-env header { display:flex; align-items:baseline; justify-content:space-between; gap:8px; }
.t-env header b { font:800 30px/1 var(--titre); letter-spacing:.06em; }
.t-env header span { color:var(--gris); font-size:13px; font-weight:600; }
.t-env__nom { margin:0; font-weight:700; }
.t-env__phrase { margin:0; color:#3A4551; font-size:14px; line-height:1.4; }
.t-env.is-retard .t-env__phrase { color:var(--rouge); font-weight:600; }
.t-env footer { position:relative; z-index:2; display:flex; align-items:center; gap:10px; margin-top:auto; padding-top:10px; border-top:1px dashed var(--ligne); color:var(--gris); font-size:13px; pointer-events:none; }
.t-env footer > * { pointer-events:auto; }
.t-env footer .q-ini { margin-left:auto; }
.t-env__relance { display:inline-flex; align-items:center; gap:5px; height:28px; padding:0 10px; border:1px solid var(--ligne); border-radius:8px; background:#fff; color:var(--encre); font-size:13px; font-weight:600; }
.t-env__relance svg { width:14px; height:14px; } .t-env__relance:hover { border-color:var(--encre); } .t-env__relance:disabled { opacity:.5; }
.t-env.is-vierge { width:100%; align-items:center; justify-content:center; gap:6px; border:2px dashed var(--trait); background:none; color:var(--texte); box-shadow:none; text-align:center; }
.t-env.is-vierge::before { display:none; } .t-env.is-vierge svg { width:28px; height:28px; color:var(--vif); }
.t-env.is-vierge b { font:800 24px var(--titre); } .t-env.is-vierge small { color:var(--doux); } .t-env.is-vierge:hover { border-color:var(--vif); }

/* collecte ouverte */
.q-grande.t-grande { width:min(820px, 100%); }
.q-grande.t-grande.is-large { width:min(960px, 100%); }
.t-grande__tete { display:flex; flex-wrap:wrap; align-items:flex-start; gap:10px; padding:22px 18px 6px 34px; }
.t-grande__tete > div { min-width:0; flex:1 1 320px; }
.t-grande__code { color:var(--gris); font:800 18px var(--titre); letter-spacing:.08em; }
.t-grande__tete h2 { margin:0; font:800 clamp(28px, 3.4vw, 40px)/1.02 var(--titre); }
.t-grande__tete p { margin:6px 0 0; color:#3A4551; }
.t-grande__meta { display:flex; flex-wrap:wrap; gap:4px 18px; margin:0; padding:4px 34px 12px; color:var(--gris); font-size:13.5px; }
.t-consigne { margin:0 34px 6px; padding:10px 14px; border-radius:10px; background:var(--ambre-pale); color:#5A3C0C; font-size:14px; }
.t-grande__corps { display:grid; gap:22px; padding:12px 34px 26px; }
.t-bloc h3 { display:flex; align-items:baseline; gap:10px; margin:0 0 10px; font:800 22px var(--titre); }
.t-bloc h3 small { color:var(--gris); font:500 13.5px var(--corps); }
.t-liasse { display:grid; gap:8px; margin:0; padding:0; list-style:none; }
.t-liasse > li { border:1px solid var(--filet); border-left:5px solid #CBD2DA; border-radius:10px; background:#fff; }
.t-liasse > li.is-transmis { border-left-color:#7C93F7; } .t-liasse > li.is-a_corriger { border-left-color:var(--rouge); } .t-liasse > li.is-valide { border-left-color:var(--vert); }
.t-liasse > li.is-ouvert { box-shadow:0 14px 30px -20px rgb(0 0 0 / .55); }
.t-liasse__tete { display:flex; width:100%; align-items:center; gap:12px; padding:10px 14px; border:0; background:none; text-align:left; }
.t-liasse__nom { display:grid; min-width:0; flex:1; } .t-liasse__nom small { color:var(--gris); font-size:13px; }
.t-liasse__fleche { color:var(--gris); transition:transform .2s; } [aria-expanded="true"] > .t-liasse__fleche { transform:rotate(180deg); }
.t-liasse .t-feuille { padding:0 14px 14px; animation:q-deroule .22s var(--courbe) both; }
@keyframes q-deroule { from { opacity:0; transform:translateY(-6px); } }

/* feuille */
.t-feuille { display:grid; gap:10px; }
.t-feuille__cadre { max-width:100%; overflow-x:auto; border:1px solid var(--filet); border-radius:8px; }
.t-feuille table { width:100%; border-collapse:collapse; font-size:13.5px; }
.t-feuille th { position:sticky; top:0; padding:7px 10px; border-bottom:1px solid var(--ligne); background:var(--pale); color:var(--gris); font-size:12px; font-weight:600; text-align:left; white-space:nowrap; }
.t-feuille td { height:34px; padding:0 10px; border-bottom:1px solid var(--filet); white-space:nowrap; }
.t-feuille .is-nombre { font-variant-numeric:tabular-nums; text-align:right; }
.t-feuille tfoot td { border-bottom:0; background:var(--pale); color:var(--encre); font-weight:700; }
.t-feuille td button { display:flex; width:calc(100% + 20px); height:34px; align-items:center; justify-content:inherit; gap:6px; margin:0 -10px; padding:0 10px; border:0; background:none; text-align:inherit; font-variant-numeric:tabular-nums; }
.t-feuille td.is-nombre button { justify-content:flex-end; }
.t-feuille td button:hover { background:var(--ambre-pale); }
.t-feuille td.is-question { background:var(--ambre-pale); box-shadow:inset 0 0 0 1.5px #D9A441; }
.t-feuille td input { width:100%; min-width:90px; height:30px; padding:0 6px; border:1px solid transparent; border-radius:6px; background:none; color:var(--encre); font-variant-numeric:tabular-nums; text-align:inherit; }
.t-feuille td input:hover { border-color:var(--ligne); } .t-feuille td input:focus { border-color:var(--bleu); background:#fff; outline:none; box-shadow:0 0 0 3px rgb(61 87 216 / .16); }
.t-feuille td.is-question input::placeholder { color:var(--ambre); font-weight:800; }
.t-q { display:inline-grid; width:18px; height:18px; place-items:center; border-radius:50%; background:#D9A441; color:#fff; font-size:12px; font-weight:800; }
.t-vide { padding:18px 10px !important; color:var(--gris); text-align:center; white-space:normal !important; }
.t-aide { margin:0; color:var(--gris); font-size:13.5px; } .t-aide.is-ambre { color:var(--ambre); font-weight:600; }
.t-motif { margin:0; padding:10px 14px; border-left:4px solid var(--rouge); border-radius:4px 10px 10px 4px; background:var(--rouge-pale); color:#7A2416; font-size:14px; }
.t-verdict { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.t-verdict__reste { flex:1; }
.t-renvoi { display:grid; gap:8px; padding:12px; border:1px solid var(--rouge-pale); border-radius:10px; background:#FFFBFA; animation:q-deroule .2s var(--courbe) both; }
.t-renvoi label { font-weight:700; }
.t-renvoi__vite { display:flex; flex-wrap:wrap; gap:6px; }
.t-renvoi__vite button { padding:5px 10px; border:1px solid var(--ligne); border-radius:99px; background:#fff; font-size:13px; }
.t-renvoi__vite button[aria-pressed="true"] { border-color:var(--encre); background:var(--encre); color:#fff; }
.t-renvoi textarea, .t-demande input, .t-champ input { padding:9px 12px; border:1px solid var(--ligne); border-radius:10px; background:#fff; color:var(--encre); resize:vertical; }
.t-renvoi textarea:focus, .t-demande input:focus, .t-champ input:focus { border-color:var(--bleu); outline:none; box-shadow:0 0 0 3px rgb(61 87 216 / .16); }
.t-feuille.is-grand table { font-size:14.5px; } .t-feuille.is-grand td, .t-feuille.is-grand td button { height:40px; }

/* pièces, documents, journal */
.t-pieces, .t-docs, .t-journal { display:grid; margin:0; padding:0; list-style:none; }
.t-pieces li { display:flex; flex-wrap:wrap; align-items:center; gap:8px 12px; padding:9px 0; border-bottom:1px solid var(--filet); }
.t-pieces li > span:nth-child(2) { display:grid; min-width:0; flex:1; } .t-pieces small { color:var(--gris); font-size:13px; }
.t-pieces li.is-fournie b { color:var(--gris); text-decoration:line-through; }
.t-coche { display:grid; width:22px; height:22px; flex:none; place-items:center; border:1.5px solid var(--ligne); border-radius:6px; }
.is-fournie .t-coche { border-color:var(--vert); background:var(--vert); color:#fff; } .t-coche svg { width:14px; height:14px; }
.t-demande { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
.t-demande input { min-width:min(260px, 100%); flex:1; height:38px; }
.t-bascule { display:inline-flex; padding:3px; border-radius:10px; background:var(--pale); }
.t-bascule button { height:32px; padding:0 12px; border:0; border-radius:8px; background:none; color:var(--gris); font-size:13.5px; font-weight:600; }
.t-bascule button[aria-checked="true"] { background:#fff; color:var(--encre); box-shadow:0 1px 4px rgb(0 0 0 / .12); }
.t-docs li { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; padding:8px 0; border-bottom:1px solid var(--filet); }
.t-docs svg { color:var(--gris); width:16px; height:16px; } .t-docs small { color:var(--gris); }
.t-histoire { justify-self:start; color:var(--gris) !important; }
.t-journal { gap:6px; padding-left:14px; border-left:2px solid var(--filet); font-size:14px; } .t-journal b { margin-right:6px; }

/* nouvelle collecte */
.t-nouvelle { display:grid; gap:18px; padding:10px 34px 26px; }
.t-nouvelle fieldset { min-width:0; margin:0; padding:0; border:0; }
.t-nouvelle legend { display:flex; flex-wrap:wrap; gap:4px 10px; align-items:baseline; margin-bottom:8px; font:800 20px var(--titre); }
.t-nouvelle legend small { color:var(--gris); font:500 13px var(--corps); }
.t-choix { display:flex; flex-wrap:wrap; gap:6px; }
.t-choix button { display:inline-flex; align-items:center; gap:7px; min-height:36px; padding:0 12px; border:1px solid var(--ligne); border-radius:10px; background:#fff; font-size:14px; }
.t-choix button b { font:800 16px var(--titre); letter-spacing:.05em; }
.t-choix button svg { width:15px; height:15px; }
.t-choix button[aria-checked="true"], .t-choix button[aria-pressed="true"] { border-color:var(--encre); background:var(--encre); color:#fff; }
.t-chercher { display:flex; align-items:center; gap:8px; height:38px; margin-bottom:8px; padding:0 12px; border:1px solid var(--ligne); border-radius:10px; color:var(--gris); }
.t-chercher input { min-width:0; flex:1; border:0; background:none; color:var(--encre); outline:none; }
.t-chercher:focus-within { border-color:var(--bleu); }
.t-nouvelle__deux { display:grid; grid-template-columns:220px minmax(0,1fr); gap:14px; }
.t-champ { display:grid; gap:6px; color:var(--gris); font-size:13.5px; font-weight:600; } .t-champ input { height:40px; }
.t-erreur { margin:0; color:var(--rouge); font-weight:600; }

/* 2. la file */
.t-file { display:grid; grid-template-columns:minmax(0,1fr) 320px; gap:28px; margin-top:28px; align-items:start; }
.t-file__main { display:grid; gap:14px; min-width:0; }
.t-tickets { display:flex; gap:8px; margin:0; padding:0 0 4px; overflow-x:auto; list-style:none; }
.t-tickets button { display:grid; min-width:170px; gap:1px; padding:8px 12px; border:1px solid var(--trait); border-radius:12px; background:rgb(255 255 255 / .04); color:var(--clair); text-align:left; }
.t-tickets b { font:800 18px var(--titre); letter-spacing:.05em; } .t-tickets span { font-size:14px; font-weight:600; } .t-tickets small { color:var(--doux); font-size:12px; }
.t-tickets button[aria-current="true"] { border-color:var(--clair); background:var(--clair); color:var(--encre); } .t-tickets button[aria-current="true"] small { color:var(--gris); }
.t-pupitre { position:relative; display:grid; gap:14px; padding:22px 24px 18px 30px; border-radius:18px; background:#fff; color:var(--encre); box-shadow:var(--ombre); animation:q-souleve .3s var(--courbe) both; }
.t-pupitre::before { content:""; position:absolute; inset:0 auto 0 0; width:8px; border-radius:18px 0 0 18px; background:var(--teinte); }
.t-pupitre header { display:flex; flex-wrap:wrap; align-items:flex-start; gap:10px 18px; } .t-pupitre header > div { min-width:0; flex:1; display:grid; }
.t-pupitre__ou { color:var(--gris); font-weight:600; } .t-pupitre h2 { margin:0; font:800 clamp(32px, 3.6vw, 46px)/1 var(--titre); } .t-pupitre header small { color:var(--gris); }
.t-pupitre .t-verdict .q-b { height:44px; padding:0 20px; }
.t-raccourci { margin:0; color:var(--gris); font-size:12.5px; }
kbd { padding:1px 6px; border:1px solid var(--ligne); border-bottom-width:2px; border-radius:5px; background:var(--pale); font:600 12px var(--corps); }
.t-pupitre.is-vide { justify-items:center; padding:60px 24px; text-align:center; } .t-pupitre.is-vide svg { width:40px; height:40px; color:var(--vert); } .t-pupitre.is-vide p { margin:0; color:var(--gris); }
.t-pupitre.is-vide::before { display:none; }
.t-file__cote h2 { margin:0 0 12px; color:var(--clair); font:800 24px var(--titre); }
.t-file__cote ul { display:grid; gap:10px; margin:0; padding:0; list-style:none; }
.t-file__cote li { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:center; gap:4px 10px; padding:12px 12px 10px 16px; border-radius:12px; background:#fff; color:var(--encre); box-shadow:inset 5px 0 0 var(--teinte), var(--ombre); }
.t-attente__ouvrir { display:grid; min-width:0; padding:0; border:0; background:none; text-align:left; }
.t-attente__ouvrir b { font:800 20px var(--titre); letter-spacing:.05em; } .t-attente__ouvrir span { overflow:hidden; font-size:13.5px; text-overflow:ellipsis; white-space:nowrap; } .t-attente__ouvrir small { font-size:13px; font-weight:600; color:var(--gris); }
.t-attente__vu { grid-column:1 / -1; color:var(--gris); font-size:12px; }

/* 3. le planning */
.t-plan { margin-top:30px; padding:16px 18px 12px; border-radius:18px; background:#fff; color:var(--encre); box-shadow:var(--ombre); }
.t-plan__mois, .t-plan li { display:grid; grid-template-columns:220px minmax(0,1fr); gap:14px; }
.t-plan__mois > div { position:relative; height:26px; }
.t-plan__mois b { position:absolute; top:0; padding-left:6px; border-left:1px solid var(--ligne); color:var(--gris); font:800 17px var(--titre); }
.t-plan ul { margin:0; padding:0; list-style:none; }
.t-plan li { align-items:center; min-height:62px; border-top:1px solid var(--filet); }
.t-plan__qui { display:grid; grid-template-columns:auto minmax(0,1fr); align-items:center; gap:0 10px; }
.t-plan__qui b { grid-row:span 2; font:800 22px var(--titre); letter-spacing:.05em; }
.t-plan__qui small { overflow:hidden; color:var(--gris); font-size:13px; text-overflow:ellipsis; white-space:nowrap; }
.t-plan__qui .q-ini { width:22px; height:22px; font-size:10px; }
.t-plan__piste { position:relative; min-height:62px; }
.t-plan__filet { position:absolute; top:0; bottom:0; width:1px; background:var(--filet); }
.t-plan__auj { position:absolute; top:0; bottom:0; width:2px; margin-left:-1px; background:var(--encre); opacity:.8; }
.t-plan__mois .t-plan__auj { bottom:-4px; } .t-plan__mois .t-plan__auj span { position:absolute; top:0; left:6px; padding:0 6px; border-radius:5px; background:var(--encre); color:#fff; font-size:11.5px; font-weight:700; white-space:nowrap; }
.t-barre { position:absolute; display:flex; height:38px; flex-direction:column; justify-content:space-between; overflow:hidden; padding:0; border:1px solid var(--ligne); border-radius:8px; background:#fff; color:var(--encre); text-align:left; box-shadow:0 6px 14px -10px rgb(0 0 0 / .6); transition:transform .15s; }
.t-barre:hover { transform:translateY(-2px); border-color:var(--encre); }
.t-barre::before { content:""; position:absolute; inset:0 auto 0 0; width:4px; background:var(--teinte); }
.t-barre__texte { overflow:hidden; padding:5px 8px 0 12px; font-size:12.5px; text-overflow:ellipsis; white-space:nowrap; } .t-barre__texte b { font-weight:700; }
.t-barre__etapes { display:flex; height:6px; } .t-barre__etapes i { background:#DCE1E7; } .t-barre__etapes i.is-transmis { background:#7C93F7; } .t-barre__etapes i.is-a_corriger { background:var(--rouge); } .t-barre__etapes i.is-valide { background:var(--vert); }
.t-barre__retard { position:absolute; display:flex; height:38px; align-items:center; justify-content:flex-end; padding-right:6px; border-radius:0 8px 8px 0; background:repeating-linear-gradient(-45deg, var(--rouge-pale) 0 6px, #F6D3CB 6px 12px); }
.t-barre__retard b { color:var(--rouge); font-size:12px; white-space:nowrap; }
.t-legende { display:flex; flex-wrap:wrap; gap:6px 16px; margin:10px 0 0; padding-top:10px; border-top:1px solid var(--filet); color:var(--gris); font-size:13px; }
.t-legende span { display:inline-flex; align-items:center; gap:6px; } .t-legende i { width:14px; height:6px; border-radius:2px; background:#DCE1E7; }
.t-legende i.is-transmis { background:#7C93F7; } .t-legende i.is-a_corriger { background:var(--rouge); } .t-legende i.is-valide { background:var(--vert); }
.t-agenda { display:none; }
.t-agenda ul { display:grid; gap:10px; margin:0; padding:0; list-style:none; }
.t-agenda button { display:grid; width:100%; gap:6px; padding:12px 14px 12px 18px; border:0; border-radius:12px; background:#fff; color:var(--encre); text-align:left; box-shadow:inset 5px 0 0 var(--teinte), var(--ombre); }
.t-agenda button b { font:800 22px var(--titre); letter-spacing:.05em; } .t-agenda button small { color:var(--gris); font-size:13.5px; }

/* client */
.t-mot { position:relative; display:grid; gap:4px; max-width:620px; margin:24px 0 0; padding:14px 18px; border-radius:12px; background:var(--clair); color:var(--encre); transform:rotate(-.6deg); box-shadow:var(--ombre); }
.t-mot b { font:800 18px var(--titre); } .t-mot small { color:var(--gris); }
.t-taches { display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:16px; margin:0; padding:0; list-style:none; }
.t-tache { position:relative; display:flex; width:100%; height:100%; min-height:150px; flex-direction:column; gap:8px; padding:16px 18px 14px; overflow:hidden; border:0; border-radius:14px; background:#fff; color:var(--encre); text-align:left; box-shadow:var(--ombre); animation:q-pose .4s var(--courbe) both; animation-delay:calc(var(--k, 0) * 35ms); transition:transform .2s var(--courbe); }
.t-tache::before { content:""; position:absolute; inset:0 0 auto 0; height:6px; background:var(--teinte, #CBD2DA); }
button.t-tache:hover { transform:translateY(-4px); }
.t-tache__haut { display:flex; flex-wrap:wrap; align-items:baseline; justify-content:space-between; gap:6px; } .t-tache__haut b { font:800 22px/1.05 var(--titre); }
.t-tache__texte { color:#3A4551; font-size:14px; }
.t-tache__pied { display:inline-flex; align-items:center; gap:6px; margin-top:auto; color:var(--bleu); font-weight:700; } .t-tache__pied svg { width:16px; height:16px; }

.q-voile { grid-template-columns:minmax(0,1fr); justify-items:center; }
.q-grande { min-width:0; max-width:100%; }
@media (max-width:1023px) {
  .t-file { grid-template-columns:minmax(0,1fr); }
}
@media (max-width:767px) {
  .q-coin { gap:6px; } .q-retour { padding:0 6px 0 2px; }
  .q-coin__outils { gap:5px; padding:6px; min-width:0; }
  .q-pastille { padding:0 9px; }
  .q-pastille:not(.is-claire) { gap:0; font-size:0; } .q-pastille:not(.is-claire) b { margin-left:5px; font-size:12px; }
  .q-pastille.is-claire { max-width:150px; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; display:block; line-height:32px; }
  .q-pastille.is-claire .q-point { display:inline-block; margin-right:6px; vertical-align:middle; }
}
@media (max-width:767px) {
  .t-envs, .t-taches { grid-template-columns:minmax(0,1fr); }
  .t-grande__tete { padding:18px 14px 4px 24px; } .t-grande__meta { padding:4px 24px 10px; } .t-consigne { margin:0 18px 6px 24px; }
  .t-grande__corps, .t-nouvelle { padding:10px 14px 20px 24px; }
  .t-nouvelle__deux { grid-template-columns:minmax(0,1fr); }
  .t-pupitre { padding:18px 14px 14px 20px; }
  .t-plan { display:none; } .t-agenda { display:block; }
  .t-verdict .q-b { flex:1 1 auto; }
  .t-verdict__reste { display:none; }
}
@media (prefers-reduced-motion:reduce) {
  .q-racine *, .q-racine *::before { animation:none !important; transition:none !important; }
}
`;

/* ---------------------------------------------------------------- Démonstration */
const DIRECTIONS = [
  { id: "1", lib: "1 · Les enveloppes" },
  { id: "2", lib: "2 · La file" },
  { id: "3", lib: "3 · Le planning" },
];
function App() {
  const q = new URLSearchParams(location.search);
  const [dir, setDir] = useState(() => q.get("d") ?? "1");
  const [role, setRole] = useState(() => (q.get("r") === "client" ? "client" : "cabinet"));
  useEffect(() => history.replaceState(null, "", `?d=${dir}&r=${role}`), [dir, role]);
  const [demo, setDemo] = useState(true);
  const b = (actif) => ({ height: 30, padding: "0 11px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer", font: "13px system-ui" });
  return (
    <div className="q-racine">
      <style>{css}</style>
      {role === "client" ? <Client /> : dir === "1" ? <Enveloppes key="1" /> : dir === "2" ? <File key="2" /> : <Planning key="3" />}
      <nav aria-label="Démonstration" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 12, maxWidth: "calc(100vw - 24px)", zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .45)" }}>
        <button onClick={() => setDemo((v) => !v)} aria-expanded={demo} title={demo ? "Replier la démonstration" : "Ouvrir la démonstration"} style={b(false)}>{demo ? "×" : "Démo"}</button>
        {demo && DIRECTIONS.map((x) => <button key={x.id} onClick={() => (setDir(x.id), setRole("cabinet"), scrollTo(0, 0))} aria-current={role === "cabinet" && dir === x.id ? "page" : undefined} style={b(role === "cabinet" && dir === x.id)}>{x.lib}</button>)}
        {demo && <button onClick={() => (setRole("client"), scrollTo(0, 0))} aria-current={role === "client" ? "page" : undefined} style={b(role === "client")}>Client</button>}
      </nav>
    </div>
  );
}

createRoot(document.getElementById("app")).render(<App />);
