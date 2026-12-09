// Maquettes (non livrées) : quatre styles de barre haute sur le Tableau de bord, et l'accueil en piles sans barre.
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AlertTriangle, ArrowRight, Bell, ChevronDown, CircleHelp, LayoutGrid, Search, Building2, X, Home } from "lucide-react";
import { JETONS, GROUPES, parGroupe, salutation } from "./modules.jsx";

const MOIS = ["JAN", "FÉV", "MAR", "AVR", "MAI", "JUN", "JUL", "AOÛ", "SEP", "OCT", "NOV", "DÉC"];
const ETAT_MOIS = ["r", "r", "r", "r", "r", "r", "r", "r", "v", "", "", ""];
const A_TRAITER = [
  ["Djerba Évasion", "Collecte Juillet 2026 en retard", "Échéance dépassée de 34 jours"],
  ["Carthage Digital", "Collecte Mars 2026 en retard", "Échéance dépassée de 30 jours"],
  ["Carthage Digital", "Collecte Avril 2026 en retard", "Échéance dépassée de 28 jours"],
  ["Cabinet Dr Ben Salem", "Collecte Juin 2026 en retard", "Échéance dépassée de 21 jours"],
  ["Olive & Co", "Collecte Octobre 2026 à corriger", "Renvoyée au client le 28/11/2026"],
  ["Medina Textile", "Collecte Novembre 2026 à valider", "Transmise le 02/12/2026"],
  ["Atlas Conseil SARL", "Collecte Novembre 2026 à valider", "Transmise le 03/12/2026"],
];
const TACHES = [
  ["Atlas Conseil SARL", "Contrôler la déclaration TVA", "À faire · modifiée le 12/11/2026"],
  ["Medina Textile", "Préparer le rapprochement bancaire", "En cours · modifiée le 12/11/2026"],
  ["Olive & Co", "Réviser les comptes fournisseurs", "À faire · modifiée le 11/11/2026"],
  ["Association El Wafa", "Mettre à jour le dossier permanent", "À faire · modifiée le 10/11/2026"],
  ["Djerba Évasion", "Relancer les relevés bancaires", "À faire · modifiée le 09/11/2026"],
  ["Carthage Digital", "Préparer la clôture 2026", "En cours · modifiée le 08/11/2026"],
  ["Cabinet Dr Ben Salem", "Saisir les honoraires de novembre", "À faire · modifiée le 07/11/2026"],
];
const DOSSIERS = ["Atlas Conseil", "Medina Textile"];

const VARIANTES = [
  { id: "regle", nom: "A · Règle", resume: "Une seule ligne fine : le fil d'Ariane, les mois de l'exercice et le cartouche tiennent sur la même règle." },
  { id: "classeur", nom: "B · Classeur", resume: "Une tranche d'encre ; les dossiers ouverts sont des intercalaires, l'onglet actif se fond dans la feuille." },
  { id: "ilot", nom: "C · Îlot", resume: "Une pastille flottante centrée qui s'efface quand on descend et revient dès qu'on remonte." },
  { id: "titre", nom: "D · Titre-barre", resume: "Pas de barre : le Sommaire pend du bord, le cartouche se pose sur le titre ; une barre fine apparaît au défilement." },
  { id: "accueil", nom: "Accueil sans barre", resume: "La première page après la connexion : la table occupe tout l'écran, seul un coin discret porte le compte." },
];

const css = `${JETONS}
  :root { --feutre: #123A31; --feutre-2: #0B2620; --feutre-fg: #E3EBDD; --feutre-doux: #9AB0A4; --papier-2: #F6F8F3; --ombre: 0 10px 28px -16px rgb(11 38 32 / .55); }
  body { background: var(--papier-2); }
  button { font: inherit; color: inherit; cursor: pointer; }
  :focus-visible { outline: 3px solid var(--lime); outline-offset: 2px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .ecran { height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  .defile { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; }

  /* ---- Choix de la variante (hors maquette) ---- */
  .choix { position: fixed; left: 50%; bottom: 14px; z-index: 90; transform: translateX(-50%); display: flex; gap: 2px; max-width: calc(100vw - 16px); overflow-x: auto; padding: 4px; border-radius: 12px; background: #fff; box-shadow: 0 0 0 1px var(--regle), var(--ombre); scrollbar-width: none; }
  .choix button { flex: none; padding: 8px 12px; border: 0; border-radius: 9px; background: none; font-size: 13px; font-weight: 600; white-space: nowrap; }
  .choix button[aria-pressed="true"] { background: var(--encre); color: var(--lime); }
  .note { position: fixed; left: 50%; bottom: 66px; z-index: 90; transform: translateX(-50%); width: min(560px, calc(100vw - 24px)); padding: 9px 14px; border-radius: 10px; background: var(--encre); color: var(--feutre-fg); font-size: 13px; line-height: 1.45; text-align: center; box-shadow: var(--ombre); }

  /* ---- Contenu commun du Tableau de bord ---- */
  .tdb { padding: 22px clamp(14px, 2.4vw, 28px) 140px; }
  .tdb__jour { margin: 0; color: var(--doux); font-size: 12.5px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; }
  .tdb__tete { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
  .tdb h1 { margin: 6px 0 4px; font: 500 clamp(28px, 3vw, 36px)/1.1 var(--serif); }
  .tdb__sous { margin: 0; color: var(--doux); font-size: 15px; }
  .bouton { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px; border: 1px solid var(--regle); border-radius: 8px; background: #fff; font-size: 14px; font-weight: 600; text-decoration: none; }
  .bloc { margin-bottom: 18px; border: 1px solid var(--regle); border-radius: 10px; background: #fff; }
  .bloc__t { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding: 18px 22px 0; }
  .bloc h2 { margin: 0; font: 500 23px var(--serif); }
  .bloc__t span { color: var(--doux); font-size: 14px; }
  .barre { display: grid; grid-template-columns: 9fr 4fr 5fr; gap: 4px; margin: 16px 22px; }
  .barre i { height: 16px; border-radius: 3px; } .barre i:nth-child(1) { background: var(--retard); } .barre i:nth-child(2) { background: #2D5DA8; } .barre i:nth-child(3) { background: #2E7D4F; }
  .legende { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; padding: 0 22px 20px; }
  .legende div { display: flex; gap: 12px; align-items: baseline; } .legende b { font: 400 34px/1 var(--serif); } .legende small { display: block; color: var(--doux); font-size: 13px; } .legende strong { font-size: 14.5px; }
  .colonnes { display: grid; grid-template-columns: 1.4fr 1fr; gap: 18px; }
  .liste { margin: 0; padding: 0; list-style: none; } .liste li { display: flex; gap: 12px; padding: 14px 22px; border-top: 1px solid var(--regle); }
  .liste li svg { flex: none; width: 18px; color: var(--retard); }
  .liste em { display: block; color: var(--doux); font: 600 11.5px var(--sans); letter-spacing: .1em; text-transform: uppercase; font-style: normal; }
  .liste b { display: block; margin: 3px 0 2px; font-size: 15.5px; font-weight: 500; } .liste small { color: var(--doux); font-size: 13.5px; }
  .bloc__t2 { display: flex; justify-content: space-between; align-items: center; padding: 18px 22px 14px; } .bloc__t2 p { margin: 4px 0 0; color: var(--doux); font-size: 13.5px; }

  /* Règle des mois (utilisée par plusieurs variantes) */
  .mois { display: flex; align-items: center; gap: 2px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  .mois button { position: relative; flex: none; padding: 6px 8px 9px; border: 0; border-radius: 6px; background: none; font-size: 12px; font-weight: 700; letter-spacing: .04em; }
  .mois button::after { content: ""; position: absolute; left: 50%; bottom: 3px; width: 4px; height: 4px; margin-left: -2px; border-radius: 50%; }
  .mois button.r::after { background: var(--retard); } .mois button.v::after { background: #2E7D4F; }
  .mois button[aria-current] { background: var(--encre); color: var(--lime); }
  .ex { flex: none; color: var(--doux); font-size: 11.5px; font-weight: 700; letter-spacing: .16em; }

  .ctrl { display: inline-grid; place-items: center; width: 36px; height: 36px; border: 0; border-radius: 8px; background: none; }
  .ctrl:hover { background: rgb(18 58 49 / .07); }
  .ctrl svg { width: 18px; height: 18px; }
  .avatar { display: inline-grid; place-items: center; width: 34px; height: 34px; border: 0; border-radius: 50%; background: var(--lime); color: var(--encre); font-size: 12.5px; font-weight: 700; }
  .point { position: relative; } .point::after { content: ""; position: absolute; top: 8px; right: 8px; width: 7px; height: 7px; border-radius: 50%; background: var(--retard); box-shadow: 0 0 0 2px var(--fond-point, #fff); }

  /* ================= A · Règle ================= */
  .regle { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; gap: 14px; height: 52px; padding: 0 clamp(10px, 2vw, 24px); border-bottom: 1px solid var(--regle); background: rgb(246 248 243 / .92); backdrop-filter: blur(8px); }
  .regle__som { display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 10px 0 8px; border: 0; border-radius: 8px; background: none; font-size: 14px; font-weight: 600; }
  .regle__som svg { width: 18px; color: var(--encre); } .regle__som:hover { background: rgb(18 58 49 / .07); }
  .regle__fil { display: flex; align-items: center; gap: 8px; color: var(--doux); font-size: 14px; white-space: nowrap; }
  .regle__fil b { color: var(--encre); font-weight: 600; }
  .regle__sep { width: 1px; height: 22px; background: var(--regle); flex: none; }
  .regle .mois { flex: 1; justify-content: center; }
  .regle__droite { display: flex; align-items: center; gap: 2px; margin-left: auto; }
  .regle__soc { display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 10px; border: 0; border-radius: 8px; background: none; font-size: 13.5px; font-weight: 600; white-space: nowrap; }
  .regle__soc:hover { background: rgb(18 58 49 / .07); } .regle__soc svg { width: 16px; }

  /* ================= B · Classeur ================= */
  .classeur { flex: none; display: flex; align-items: flex-end; gap: 14px; height: 58px; padding: 0 clamp(10px, 2vw, 20px); background: var(--feutre); color: var(--feutre-fg); }
  .classeur__som { align-self: center; display: inline-flex; align-items: center; gap: 9px; height: 38px; padding: 0 14px 0 10px; border: 0; border-radius: 9px; background: var(--feutre-2); color: var(--feutre-fg); font-size: 14px; font-weight: 600; }
  .classeur__som svg { width: 18px; color: var(--lime); }
  .intercalaires { display: flex; align-items: flex-end; gap: 2px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  .intercalaire { position: relative; display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px; border: 0; border-radius: 10px 10px 0 0; background: rgb(255 255 255 / .06); color: var(--feutre-doux); font-size: 13.5px; font-weight: 600; white-space: nowrap; }
  .intercalaire:hover { background: rgb(255 255 255 / .12); color: var(--feutre-fg); }
  .intercalaire svg { width: 15px; }
  .intercalaire[aria-current] { background: var(--papier-2); color: var(--encre); }
  .intercalaire[aria-current]::before, .intercalaire[aria-current]::after { content: ""; position: absolute; bottom: 0; width: 10px; height: 10px; background: radial-gradient(circle at var(--c) , transparent 10px, var(--papier-2) 10.5px); }
  .intercalaire[aria-current]::before { left: -10px; --c: 0 0; } .intercalaire[aria-current]::after { right: -10px; --c: 100% 0; }
  .intercalaire .x { display: inline-grid; place-items: center; width: 18px; height: 18px; margin-right: -6px; border-radius: 4px; opacity: .6; } .intercalaire .x svg { width: 13px; }
  .classeur__droite { align-self: center; display: flex; align-items: center; gap: 2px; margin-left: auto; --fond-point: var(--feutre); }
  .classeur .ctrl:hover { background: rgb(255 255 255 / .1); }
  .classeur__soc { display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px; border: 1px solid rgb(255 255 255 / .14); border-radius: 8px; background: none; color: var(--feutre-fg); font-size: 13.5px; font-weight: 600; white-space: nowrap; }
  .classeur__soc svg { width: 16px; }
  .feuille-ex { display: flex; align-items: center; gap: 14px; padding: 12px clamp(14px, 2.4vw, 28px) 0; }

  /* ================= C · Îlot ================= */
  .ilot { position: fixed; top: 12px; left: 50%; z-index: 30; display: flex; align-items: center; gap: 4px; padding: 5px; border-radius: 14px; background: var(--feutre); color: var(--feutre-fg); box-shadow: var(--ombre); transform: translate(-50%, 0); transition: transform 260ms cubic-bezier(.2,0,0,1), opacity 200ms; --fond-point: var(--feutre); }
  .ilot.cache { transform: translate(-50%, calc(-100% - 16px)); opacity: 0; }
  .ilot__som { display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 12px 0 10px; border: 0; border-radius: 10px; background: var(--feutre-2); color: var(--feutre-fg); font-size: 14px; font-weight: 600; } .ilot__som svg { width: 18px; color: var(--lime); }
  .ilot__titre { padding: 0 10px; font: 500 16px var(--serif); white-space: nowrap; }
  .ilot__cherche { display: inline-flex; align-items: center; gap: 8px; width: 230px; height: 38px; padding: 0 10px; border: 0; border-radius: 10px; background: rgb(255 255 255 / .08); color: var(--feutre-doux); font-size: 13.5px; text-align: left; }
  .ilot__cherche svg { width: 16px; } .ilot__cherche kbd { margin-left: auto; padding: 1px 6px; border: 1px solid rgb(255 255 255 / .2); border-radius: 5px; font: 11px var(--mono); }
  .ilot .ctrl:hover { background: rgb(255 255 255 / .1); }
  .ilot-pad { height: 72px; }
  .ilot-ex { display: flex; align-items: center; justify-content: center; gap: 14px; padding: 0 16px; }

  /* ================= D · Titre-barre ================= */
  .pend { position: absolute; top: 0; left: clamp(14px, 2.4vw, 28px); z-index: 25; display: inline-flex; align-items: center; gap: 8px; height: 44px; padding: 6px 14px 0 12px; border: 0; border-radius: 0 0 12px 12px; background: var(--feutre); color: var(--feutre-fg); font-size: 14px; font-weight: 600; box-shadow: var(--ombre); transition: height 160ms; }
  .pend:hover { height: 50px; } .pend svg { width: 18px; color: var(--lime); }
  .coin { position: absolute; top: 12px; right: clamp(14px, 2.4vw, 28px); z-index: 25; display: flex; align-items: center; gap: 2px; padding: 3px; border-radius: 12px; background: #fff; box-shadow: 0 0 0 1px var(--regle); }
  .coin .regle__soc { height: 34px; }
  .titre-fixe { position: sticky; top: 0; z-index: 24; display: flex; align-items: center; gap: 14px; height: 48px; padding: 0 clamp(14px, 2.4vw, 28px); border-bottom: 1px solid var(--regle); background: rgb(246 248 243 / .94); backdrop-filter: blur(8px); transform: translateY(-100%); opacity: 0; transition: transform 220ms cubic-bezier(.2,0,0,1), opacity 160ms; margin-bottom: -48px; pointer-events: none; }
  .titre-fixe.vu { transform: none; opacity: 1; pointer-events: auto; }
  .titre-fixe b { font: 500 17px var(--serif); }
  .titre-fixe .mois { margin-left: auto; }
  .d-tete { padding-top: 70px; }

  /* ================= Accueil sans barre ================= */
  .table { min-height: 100vh; padding: 26px clamp(16px, 3vw, 40px) 140px; background: radial-gradient(120% 80% at 20% 0%, #1D4A3E 0%, var(--feutre) 45%, var(--feutre-2) 100%); color: var(--feutre-fg); }
  .table__haut { display: flex; align-items: flex-start; gap: 18px; }
  .jour { flex: none; display: grid; place-items: center; width: 74px; height: 96px; border-radius: 10px; background: #fff; color: var(--encre); box-shadow: var(--ombre); transform: rotate(-4deg); }
  .jour small { font-size: 11px; font-weight: 700; letter-spacing: .14em; } .jour b { font: 500 40px/1 var(--serif); }
  .table h1 { margin: 8px 0 6px; font: 500 clamp(30px, 3.6vw, 46px)/1.05 var(--serif); }
  .table p { margin: 0; color: var(--feutre-doux); font-size: 15px; }
  .coin-compte { margin-left: auto; display: flex; align-items: center; gap: 2px; padding: 4px; border-radius: 999px; background: rgb(255 255 255 / .06); --fond-point: var(--feutre); }
  .coin-compte .ctrl { color: var(--feutre-fg); border-radius: 50%; } .coin-compte .ctrl:hover { background: rgb(255 255 255 / .12); }
  .coin-compte__soc { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border: 0; border-radius: 999px; background: none; color: var(--feutre-fg); font-size: 13px; font-weight: 600; white-space: nowrap; }
  .coin-compte__soc:hover { background: rgb(255 255 255 / .12); } .coin-compte__soc svg { width: 15px; }
  .prios { display: flex; gap: 12px; margin: 26px 0 22px; padding: 0; list-style: none; }
  .prios li { width: 170px; padding: 14px 16px; border-radius: 10px; background: #fff; color: var(--encre); box-shadow: var(--ombre); }
  .prios li:nth-child(1) { transform: rotate(-3deg); } .prios li:nth-child(3) { transform: rotate(3deg); }
  .prios b { display: block; font: 500 34px/1 var(--serif); } .prios span { font-size: 13.5px; color: var(--doux); }
  .pioche { display: flex; align-items: center; gap: 10px; max-width: 560px; height: 48px; padding: 0 16px; border-bottom: 1px solid rgb(255 255 255 / .25); color: var(--feutre-doux); font-size: 16px; }
  .pioche svg { width: 18px; }
  .piles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 18px; margin-top: 34px; }
  .pile { position: relative; height: 200px; } .pile i { position: absolute; inset: 0; border-radius: 12px; background: var(--feutre-2); box-shadow: 0 0 0 1px rgb(255 255 255 / .08); }
  .pile i:nth-child(1) { transform: rotate(-5deg) translate(-6px, 4px); } .pile i:nth-child(2) { transform: rotate(3deg) translate(5px, 2px); }
  .pile div { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: flex-end; padding: 16px; border-radius: 12px; background: linear-gradient(160deg, #24584A, #163F35); box-shadow: 0 0 0 1px rgb(255 255 255 / .1), var(--ombre); }
  .pile b { font: 500 21px var(--serif); } .pile small { color: var(--feutre-doux); font-size: 13px; } .pile kbd { position: absolute; top: 12px; left: 14px; font: 12px var(--mono); color: var(--feutre-doux); }
  .table .table__aide { margin-top: 26px; color: var(--feutre-doux); font-size: 13px; } .table__aide kbd { padding: 0 6px; border: 1px solid rgb(255 255 255 / .25); border-radius: 4px; font: 11px var(--mono); }

  @media (max-width: 1023px) {
    .regle__fil span, .regle .mois, .regle__sep { display: none; } .regle__soc span { display: none; }
    .ilot__cherche { width: 40px; padding: 0; justify-content: center; } .ilot__cherche span, .ilot__cherche kbd, .ilot__titre { display: none; }
    .colonnes { grid-template-columns: 1fr; } .legende { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .piles { grid-template-columns: repeat(5, 150px); overflow-x: auto; padding-bottom: 8px; }
    .classeur__soc span { display: none; }
  }
  @media (max-width: 640px) {
    .regle__som span, .classeur__som span { display: none; } .regle__droite .ctrl:nth-of-type(1) { display: none; }
    .intercalaire { max-width: 140px; } .intercalaire span { overflow: hidden; text-overflow: ellipsis; }
    .coin .regle__soc { display: none; } .pend span { display: none; }
    .coin-compte__soc span { display: none; } .table__haut { flex-wrap: wrap; } .table__haut > div:nth-child(2) { order: 1; flex-basis: 100%; } .jour { width: 58px; height: 76px; } .jour b { font-size: 30px; }
    .prios { overflow-x: auto; padding: 6px 4px; } .prios li { flex: none; width: 150px; }
    .feuille-ex, .ilot-ex { justify-content: flex-start; overflow: hidden; } .ex { display: none; }
  }
`;

function Mois() {
  return (
    <div className="mois" role="group" aria-label="Mois de l'exercice 2026">
      {MOIS.map((m, i) => (
        <button key={m} type="button" className={ETAT_MOIS[i]} aria-current={i === 11 ? "true" : undefined}>{m}</button>
      ))}
    </div>
  );
}

function Societe({ className }) {
  return (
    <button type="button" className={className} aria-label="Société active : toutes les sociétés">
      <Building2 aria-hidden="true" /><span>Toutes les sociétés</span><ChevronDown aria-hidden="true" />
    </button>
  );
}

function Cartouche() {
  return (
    <>
      <button type="button" className="ctrl" aria-label="Aide de la page"><CircleHelp aria-hidden="true" /></button>
      <button type="button" className="ctrl point" aria-label="Notifications, 3 nouvelles"><Bell aria-hidden="true" /></button>
      <button type="button" className="avatar" aria-label="Compte de Mohamed Ben Ali">MA</button>
    </>
  );
}

function TableauDeBord({ avecMois = false, classeTete = "" }) {
  return (
    <div className="tdb">
      {avecMois && <div className="feuille-ex" style={{ padding: "0 0 16px" }}><span className="ex">EXERCICE 2026</span><Mois /></div>}
      <div className={`tdb__tete ${classeTete}`}>
        <div>
          <p className="tdb__jour">Lundi 7 décembre</p>
          <h1>{salutation()} Mohamed</h1>
          <p className="tdb__sous">18 dossiers clients, dont 9 demandent une action</p>
        </div>
        <a className="bouton" href="#dossiers">Tous les dossiers <ArrowRight size={16} aria-hidden="true" /></a>
      </div>
      <section className="bloc" aria-labelledby="portef">
        <div className="bloc__t"><h2 id="portef">Où en sont vos 18 dossiers</h2><span>4 collectes à valider, 4 à corriger, 4 chez les clients</span></div>
        <div className="barre" aria-hidden="true"><i /><i /><i /></div>
        <div className="legende">
          {[["9", "En retard", "une échéance dépassée"], ["0", "À traiter", "à valider ou à corriger"], ["4", "En cours", "collectes chez le client"], ["5", "À jour", "rien en attente"]].map(([n, t, s]) => (
            <div key={t}><b>{n}</b><span><strong>{t}</strong><small>{s}</small></span></div>
          ))}
        </div>
      </section>
      <div className="colonnes">
        <section className="bloc" aria-labelledby="atraiter">
          <div className="bloc__t2"><div><h2 id="atraiter">À traiter</h2><p>Collectes qui attendent le cabinet, tous dossiers confondus</p></div><span>12</span></div>
          <ul className="liste">{A_TRAITER.map(([s, t, d]) => <li key={t}><AlertTriangle aria-hidden="true" /><div><em>{s}</em><b>{t}</b><small>{d}</small></div></li>)}</ul>
        </section>
        <section className="bloc" aria-labelledby="taches">
          <div className="bloc__t2"><div><h2 id="taches">Tâches de l'équipe</h2><p>À faire ou en cours, tous collaborateurs</p></div></div>
          <ul className="liste">{TACHES.map(([s, t, d]) => <li key={t}><div><em>{s}</em><b>{t}</b><small>{d}</small></div></li>)}</ul>
        </section>
      </div>
    </div>
  );
}

/** Suit le défilement du conteneur : sens (pour l'îlot) et seuil passé (pour le titre-barre). */
function useDefilement(ref, seuil = 120) {
  const [etat, setEtat] = useState({ descend: false, passe: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let avant = el.scrollTop;
    const surDefile = () => {
      const y = el.scrollTop;
      setEtat({ descend: y > avant && y > 60, passe: y > seuil });
      avant = y;
    };
    el.addEventListener("scroll", surDefile, { passive: true });
    return () => el.removeEventListener("scroll", surDefile);
  }, [ref, seuil]);
  return etat;
}

function Regle() {
  return (
    <div className="ecran">
      <div className="defile">
        <header className="regle">
          <button type="button" className="regle__som" aria-keyshortcuts="Escape"><LayoutGrid aria-hidden="true" /><span>Sommaire</span></button>
          <nav className="regle__fil" aria-label="Fil d'Ariane"><span>Cabinet</span><span aria-hidden="true">/</span><b>Tableau de bord</b></nav>
          <span className="regle__sep" aria-hidden="true" />
          <Mois />
          <div className="regle__droite"><Societe className="regle__soc" /><Cartouche /></div>
        </header>
        <TableauDeBord />
      </div>
    </div>
  );
}

function Classeur() {
  return (
    <div className="ecran">
      <header className="classeur">
        <button type="button" className="classeur__som"><LayoutGrid aria-hidden="true" /><span>Sommaire</span></button>
        <nav className="intercalaires" aria-label="Dossiers ouverts">
          <button type="button" className="intercalaire" aria-current="page"><Home aria-hidden="true" /><span>Cabinet</span></button>
          {DOSSIERS.map((d) => (
            <button key={d} type="button" className="intercalaire"><span>{d}</span><span className="x" aria-label={`Fermer ${d}`}><X aria-hidden="true" /></span></button>
          ))}
        </nav>
        <div className="classeur__droite"><Societe className="classeur__soc" /><Cartouche /></div>
      </header>
      <div className="defile">
        <div className="feuille-ex"><span className="ex">EXERCICE 2026</span><Mois /></div>
        <TableauDeBord />
      </div>
    </div>
  );
}

function Ilot() {
  const ref = useRef(null);
  const { descend } = useDefilement(ref);
  return (
    <div className="ecran">
      <header className={`ilot${descend ? " cache" : ""}`}>
        <button type="button" className="ilot__som"><LayoutGrid aria-hidden="true" /><span>Sommaire</span></button>
        <span className="ilot__titre">Tableau de bord</span>
        <button type="button" className="ilot__cherche" aria-keyshortcuts="Control+K"><Search aria-hidden="true" /><span>Aller à…</span><kbd>Ctrl K</kbd></button>
        <button type="button" className="ctrl" aria-label="Société active : toutes les sociétés" style={{ color: "inherit" }}><Building2 aria-hidden="true" /></button>
        <Cartouche />
      </header>
      <div className="defile" ref={ref}>
        <div className="ilot-pad" />
        <div className="ilot-ex"><span className="ex">EXERCICE 2026</span><Mois /></div>
        <TableauDeBord />
      </div>
    </div>
  );
}

function TitreBarre() {
  const ref = useRef(null);
  const { passe } = useDefilement(ref, 90);
  return (
    <div className="ecran">
      <div className="defile" ref={ref} style={{ position: "relative" }}>
        <div className={`titre-fixe${passe ? " vu" : ""}`} aria-hidden={!passe}>
          <button type="button" className="ctrl" aria-label="Sommaire" tabIndex={passe ? 0 : -1}><LayoutGrid aria-hidden="true" /></button>
          <b>Tableau de bord</b>
          <Mois />
        </div>
        <button type="button" className="pend"><LayoutGrid aria-hidden="true" /><span>Sommaire</span></button>
        <div className="coin"><Societe className="regle__soc" /><Cartouche /></div>
        <div className="d-tete" />
        <TableauDeBord avecMois />
      </div>
    </div>
  );
}

function AccueilSansBarre() {
  const prios = [["16", "tâches ouvertes"], ["11", "messages non lus"], ["4", "collectes à examiner"]];
  return (
    <div className="ecran">
      <div className="defile">
        <main className="table">
          <div className="table__haut">
            <div className="jour" aria-hidden="true"><small>LUN</small><b>7</b><small>DÉC</small></div>
            <div>
              <h1>{salutation()} Mohamed</h1>
              <p>Votre journée tient en trois cartes. Ouvrez celle qui presse.</p>
            </div>
            <div className="coin-compte" role="group" aria-label="Société active, aide, notifications et compte">
              <button type="button" className="coin-compte__soc"><Building2 aria-hidden="true" /><span>Toutes les sociétés</span></button>
              <button type="button" className="ctrl" aria-label="Aide de la page"><CircleHelp aria-hidden="true" /></button>
              <button type="button" className="ctrl point" aria-label="Notifications, 3 nouvelles"><Bell aria-hidden="true" /></button>
              <button type="button" className="avatar" aria-label="Compte de Mohamed Ben Ali">MA</button>
            </div>
          </div>
          <ul className="prios" aria-label="Priorités du jour">{prios.map(([n, l]) => <li key={l}><b>{n}</b><span>{l}</span></li>)}</ul>
          <div className="pioche"><Search aria-hidden="true" />Piocher une carte : banque, TVA, collectes…</div>
          <nav className="piles" aria-label="Domaines">
            {GROUPES.map((g, i) => (
              <button key={g} type="button" className="pile" style={{ border: 0, padding: 0, background: "none", color: "inherit", textAlign: "left" }}>
                <i /><i /><div><kbd>{i + 1}</kbd><b>{g}</b><small>{parGroupe(g).length} modules</small></div>
              </button>
            ))}
          </nav>
          <p className="table__aide">Pas de barre en haut : <kbd>Échap</kbd> ouvre le Sommaire, <kbd>Ctrl K</kbd> la recherche, et le coin en haut à droite garde le compte.</p>
        </main>
      </div>
    </div>
  );
}

const ECRANS = { regle: Regle, classeur: Classeur, ilot: Ilot, titre: TitreBarre, accueil: AccueilSansBarre };

function App() {
  const initial = new URLSearchParams(location.search).get("v");
  const [v, setV] = useState(ECRANS[initial] ? initial : "regle");
  const choisir = (id) => { setV(id); history.replaceState(null, "", `?v=${id}`); };
  const Ecran = ECRANS[v];
  const variante = VARIANTES.find((x) => x.id === v);
  return (
    <>
      <style>{css}</style>
      <Ecran key={v} />
      <p className="note" role="status">{variante.resume}</p>
      <nav className="choix" aria-label="Choisir une proposition">
        {VARIANTES.map((x) => <button key={x.id} type="button" aria-pressed={v === x.id} onClick={() => choisir(x.id)}>{x.nom}</button>)}
      </nav>
    </>
  );
}

createRoot(document.getElementById("app")).render(<App />);
