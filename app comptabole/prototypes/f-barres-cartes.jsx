// Maquettes (non livrées) : trois barres de module dans le thème « table de cartes » de l'accueil.
// Le tapis vert de l'accueil devient une bande en haut de chaque module ; le module ouvert y est une carte posée.
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { AlertTriangle, ArrowRight, Bell, Building2, ChevronDown, CircleHelp, Search } from "lucide-react";
import { JETONS, GROUPES, MODULES, parGroupe, salutation } from "./modules.jsx";

const MOIS = ["JAN", "FÉV", "MAR", "AVR", "MAI", "JUN", "JUL", "AOÛ", "SEP", "OCT", "NOV", "DÉC"];
const ETAT_MOIS = ["r", "r", "r", "r", "r", "r", "r", "r", "v", "", "", ""];
const A_TRAITER = [
  ["Djerba Évasion", "Collecte Juillet 2026 en retard", "Échéance dépassée de 34 jours"],
  ["Carthage Digital", "Collecte Mars 2026 en retard", "Échéance dépassée de 30 jours"],
  ["Carthage Digital", "Collecte Avril 2026 en retard", "Échéance dépassée de 28 jours"],
  ["Cabinet Dr Ben Salem", "Collecte Juin 2026 en retard", "Échéance dépassée de 21 jours"],
  ["Olive & Co", "Collecte Octobre 2026 à corriger", "Renvoyée au client le 28/11/2026"],
  ["Medina Textile", "Collecte Novembre 2026 à valider", "Transmise le 02/12/2026"],
];
const TACHES = [
  ["Atlas Conseil SARL", "Contrôler la déclaration TVA", "À faire, modifiée le 12/11/2026"],
  ["Medina Textile", "Préparer le rapprochement bancaire", "En cours, modifiée le 12/11/2026"],
  ["Olive & Co", "Réviser les comptes fournisseurs", "À faire, modifiée le 11/11/2026"],
  ["Association El Wafa", "Mettre à jour le dossier permanent", "À faire, modifiée le 10/11/2026"],
  ["Carthage Digital", "Préparer la clôture 2026", "En cours, modifiée le 08/11/2026"],
];
const MES_CARTES = ["tableau", "taches", "messagerie", "collectes", "banque", "etats"];
const parId = (id) => MODULES.find((m) => m.id === id);
const normaliser = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const VARIANTES = [
  { id: "bord", nom: "1 · Bord de table", resume: "Le module ouvert est une carte posée au bord du tapis ; ses voisines de pile s'étalent au survol. Le paquet à gauche change de pile." },
  { id: "main", nom: "2 · Main de cartes", resume: "Vos « Mes cartes » de l'accueil, tenues en éventail : un clic passe d'un module favori à l'autre. La carte du jour ramène à la table." },
  { id: "pioche", nom: "3 · Pioche", resume: "Comme à l'accueil : tapez n'importe où pour piocher un module. Le fil d'Ariane est fait de cartes empilées." },
  { id: "accueil", nom: "Accueil (rappel)", resume: "La page d'accueil sans barre, pour comparer : même tapis, mêmes cartes, même coin du compte." },
];

const css = `${JETONS}
  :root {
    --feutre: #123A31; --feutre-2: #0B2620; --feutre-3: #1D4A3E; --feutre-fg: #E3EBDD; --feutre-doux: #9AB0A4; --papier-2: #F6F8F3; --creme: #E9EFE4;
    --ombre: 0 10px 28px -16px rgb(11 38 32 / .6); --ombre-carte: 0 2px 0 rgb(11 38 32 / .08), 0 12px 22px -14px rgb(11 38 32 / .55);
    --courbe: cubic-bezier(.2, 0, 0, 1);
  }
  body { background: var(--papier-2); }
  button, input { font: inherit; color: inherit; }
  button { cursor: pointer; }
  :focus-visible { outline: 3px solid var(--lime); outline-offset: 2px; }
  .ecran { height: 100vh; overflow-y: auto; overflow-x: hidden; }

  /* ---- Choix de la proposition (hors maquette) ---- */
  .choix { position: fixed; left: 50%; bottom: 14px; z-index: 90; transform: translateX(-50%); display: flex; gap: 2px; max-width: calc(100vw - 16px); overflow-x: auto; padding: 4px; border-radius: 12px; background: #fff; box-shadow: 0 0 0 1px var(--regle), var(--ombre); scrollbar-width: none; }
  .choix button { flex: none; padding: 8px 12px; border: 0; border-radius: 9px; background: none; font-size: 13px; font-weight: 600; white-space: nowrap; }
  .choix button[aria-pressed="true"] { background: var(--encre); color: var(--lime); }
  .note { position: fixed; left: 50%; bottom: 66px; z-index: 90; transform: translateX(-50%); width: min(600px, calc(100vw - 24px)); margin: 0; padding: 9px 14px; border-radius: 10px; background: var(--encre); color: var(--feutre-fg); font-size: 13px; line-height: 1.45; text-align: center; box-shadow: var(--ombre); }

  /* ---- Tapis : la bande verte commune aux trois barres ---- */
  .tapis {
    position: sticky; top: 0; z-index: 30; display: flex; align-items: center; gap: 16px; height: 64px; padding: 0 clamp(12px, 2vw, 24px);
    background: radial-gradient(140% 220% at 15% 0%, var(--feutre-3) 0%, var(--feutre) 45%, var(--feutre-2) 100%); color: var(--feutre-fg);
    box-shadow: 0 1px 0 rgb(0 0 0 / .25), 0 8px 18px -14px rgb(11 38 32 / .8);
  }
  .coin { margin-left: auto; display: flex; flex: none; align-items: center; gap: 2px; padding: 4px; border-radius: 999px; background: rgb(255 255 255 / .06); }
  .coin__soc { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 12px; border: 0; border-radius: 999px; background: none; color: var(--feutre-fg); font-size: 13px; font-weight: 600; white-space: nowrap; }
  .coin__soc svg { width: 15px; }
  .ctrl { position: relative; display: inline-grid; place-items: center; width: 34px; height: 34px; border: 0; border-radius: 50%; background: none; color: var(--feutre-fg); }
  .ctrl svg { width: 18px; height: 18px; }
  .coin__soc:hover, .ctrl:hover { background: rgb(255 255 255 / .12); }
  .point::after { content: ""; position: absolute; top: 7px; right: 7px; width: 7px; height: 7px; border-radius: 50%; background: #E0645A; box-shadow: 0 0 0 2px var(--feutre); }
  .avatar { display: inline-grid; place-items: center; width: 34px; height: 34px; border: 0; border-radius: 50%; background: var(--lime); color: var(--encre); font-size: 12.5px; font-weight: 700; }
  .badge { padding: 0 7px; border-radius: 99px; background: var(--encre); color: var(--lime); font: 700 11.5px/19px var(--sans); }

  /* Règle des mois, posée sur le papier sous le tapis */
  .exercice { display: flex; align-items: center; gap: 14px; padding: 26px clamp(14px, 2.4vw, 28px) 0; }
  .exercice > span { flex: none; color: var(--doux); font-size: 11.5px; font-weight: 700; letter-spacing: .16em; }
  .mois { display: flex; gap: 2px; min-width: 0; overflow-x: auto; scrollbar-width: none; }
  .mois button { position: relative; flex: none; padding: 6px 8px 9px; border: 0; border-radius: 6px; background: none; font-size: 12px; font-weight: 700; letter-spacing: .04em; }
  .mois button::after { content: ""; position: absolute; left: 50%; bottom: 3px; width: 4px; height: 4px; margin-left: -2px; border-radius: 50%; }
  .mois button.r::after { background: var(--retard); } .mois button.v::after { background: #2E7D4F; }
  .mois button[aria-current] { background: var(--encre); color: var(--lime); }

  /* ---- Contenu du module ---- */
  .page { padding: 18px clamp(14px, 2.4vw, 28px) 150px; }
  .page__jour { margin: 0; color: var(--doux); font-size: 12.5px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; }
  .page__tete { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: space-between; gap: 12px; margin-bottom: 18px; }
  .page h1 { margin: 6px 0 4px; font: 500 clamp(28px, 3vw, 36px)/1.1 var(--serif); }
  .page__sous { margin: 0; color: var(--doux); font-size: 15px; }
  .bouton { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 14px; border: 1px solid var(--regle); border-radius: 8px; background: #fff; font-size: 14px; font-weight: 600; text-decoration: none; }
  .bloc { margin-bottom: 18px; border: 1px solid var(--regle); border-radius: 10px; background: #fff; }
  .bloc__t { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; padding: 18px 22px 0; }
  .bloc h2 { margin: 0; font: 500 23px var(--serif); } .bloc__t span { color: var(--doux); font-size: 14px; }
  .barre { display: grid; grid-template-columns: 9fr 4fr 5fr; gap: 4px; margin: 16px 22px; }
  .barre i { height: 16px; border-radius: 3px; } .barre i:nth-child(1) { background: var(--retard); } .barre i:nth-child(2) { background: #2D5DA8; } .barre i:nth-child(3) { background: #2E7D4F; }
  .legende { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; padding: 0 22px 20px; }
  .legende div { display: flex; gap: 12px; align-items: baseline; } .legende b { font: 400 34px/1 var(--serif); } .legende small { display: block; color: var(--doux); font-size: 13px; } .legende strong { font-size: 14.5px; }
  .colonnes { display: grid; grid-template-columns: 1.4fr 1fr; gap: 18px; }
  .liste { margin: 0; padding: 0; list-style: none; } .liste li { display: flex; gap: 12px; padding: 14px 22px; border-top: 1px solid var(--regle); }
  .liste li svg { flex: none; width: 18px; color: var(--retard); }
  .liste em { display: block; color: var(--doux); font: 600 11.5px var(--sans); letter-spacing: .1em; text-transform: uppercase; font-style: normal; }
  .liste b { display: block; margin: 3px 0 2px; font-size: 15.5px; font-weight: 500; } .liste small { color: var(--doux); font-size: 13.5px; }
  .bloc__t2 { padding: 18px 22px 14px; } .bloc__t2 p { margin: 4px 0 0; color: var(--doux); font-size: 13.5px; }
  .vide { display: grid; place-items: center; min-height: 320px; color: var(--doux); font-size: 15px; text-align: center; }

  /* ================= 1 · Bord de table ================= */
  .paquet { position: relative; flex: none; display: inline-flex; align-items: center; gap: 12px; height: 46px; padding: 0 12px 0 8px; border: 0; border-radius: 10px; background: none; color: var(--feutre-fg); font-size: 14px; font-weight: 600; }
  .paquet:hover, .paquet[aria-expanded="true"] { background: rgb(255 255 255 / .08); }
  .paquet__dos { position: relative; width: 26px; height: 34px; }
  .paquet__dos i { position: absolute; inset: 0; border-radius: 4px; background: var(--feutre-2); box-shadow: 0 0 0 1px rgb(255 255 255 / .18); }
  .paquet__dos i:nth-child(1) { transform: rotate(-8deg) translate(-2px, 1px); } .paquet__dos i:nth-child(2) { transform: rotate(5deg) translate(2px); }
  .paquet__dos i:nth-child(3) { background: linear-gradient(160deg, #2A6253, #163F35); }
  .paquet svg { width: 15px; color: var(--feutre-doux); }
  .posee {
    position: relative; z-index: 2; flex: none; display: flex; align-items: center; gap: 10px; align-self: flex-start; margin-top: 12px; height: 66px; padding: 0 18px 4px 14px;
    border-radius: 10px; background: #fff; color: var(--encre); box-shadow: var(--ombre-carte); transform: rotate(-1.5deg); transform-origin: 20% 0;
    animation: poser 320ms var(--courbe);
  }
  @keyframes poser { from { opacity: 0; transform: translateY(-26px) rotate(6deg); } }
  .posee svg { width: 20px; color: var(--doux); }
  .posee b { font: 500 19px var(--serif); white-space: nowrap; }
  .voisines { flex: 1; display: flex; align-items: center; min-width: 0; align-self: stretch; margin: 0; padding: 0 0 0 4px; list-style: none; overflow-x: auto; scrollbar-width: none; }
  .voisine {
    display: flex; align-items: center; gap: 8px; width: 172px; height: 44px; margin-left: -134px; padding: 0 12px; border: 0; border-radius: 9px;
    background: var(--creme); color: var(--encre); font-size: 13.5px; font-weight: 600; text-align: left; white-space: nowrap; overflow: hidden;
    box-shadow: -6px 0 12px -8px rgb(11 38 32 / .6); transform: rotate(calc((var(--i) + 1) * 1.2deg)); transition: margin var(--duree, 240ms) var(--courbe), width 240ms var(--courbe), transform 240ms var(--courbe), background-color 160ms;
  }
  .voisines li:first-child .voisine { margin-left: -24px; }
  .voisine svg { flex: none; width: 17px; color: var(--doux); }
  .voisine span:first-of-type { overflow: hidden; text-overflow: ellipsis; }
  .voisine .badge { margin-left: auto; }
  .voisines:hover li .voisine, .voisines:focus-within li .voisine { width: 152px; margin-left: 6px; transform: none; }
  .voisine:hover { background: #fff; transform: translateY(3px) !important; }
  .eventail { position: absolute; top: calc(100% + 10px); left: 0; z-index: 40; width: min(560px, calc(100vw - 24px)); padding: 16px; border-radius: 14px; background: var(--feutre-2); box-shadow: var(--ombre), 0 0 0 1px rgb(255 255 255 / .08); color: var(--feutre-fg); cursor: default; text-align: left; animation: ouvrir 200ms var(--courbe); }
  @keyframes ouvrir { from { opacity: 0; transform: translateY(-8px); } }
  .eventail h2 { margin: 0 0 10px; color: var(--feutre-doux); font: 600 12px var(--sans); letter-spacing: .1em; }
  .eventail__piles { display: flex; gap: 8px; margin: 0 0 16px; padding: 0; list-style: none; overflow-x: auto; }
  .eventail__piles button { width: 96px; height: 64px; padding: 8px; border: 0; border-radius: 8px; background: linear-gradient(160deg, #24584A, #163F35); color: var(--feutre-fg); font: 500 13.5px/1.15 var(--serif); text-align: left; box-shadow: 0 0 0 1px rgb(255 255 255 / .1); }
  .eventail__piles button[aria-current] { background: #fff; color: var(--encre); }
  .eventail__cartes { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; margin: 0; padding: 0; list-style: none; }
  .eventail__cartes button { display: flex; width: 100%; align-items: center; gap: 8px; padding: 10px; border: 0; border-radius: 8px; background: #fff; color: var(--encre); font-size: 13.5px; font-weight: 600; text-align: left; }
  .eventail__cartes button[aria-current] { box-shadow: 0 0 0 2px var(--lime); }
  .eventail__cartes svg { flex: none; width: 16px; color: var(--doux); }
  .eventail__table { display: flex; justify-content: space-between; margin-top: 14px; color: var(--feutre-doux); font-size: 13px; }
  .eventail__table button { border: 0; background: none; color: var(--lime); font-weight: 600; }
  kbd { padding: 0 6px; border: 1px solid currentColor; border-radius: 4px; font: 11px var(--mono); opacity: .8; }

  /* ================= 2 · Main de cartes ================= */
  .carte-jour { flex: none; display: inline-flex; align-items: center; gap: 10px; height: 46px; padding: 0 12px 0 6px; border: 0; border-radius: 10px; background: none; color: var(--feutre-fg); font-size: 14px; font-weight: 600; }
  .carte-jour:hover { background: rgb(255 255 255 / .08); }
  .carte-jour i { display: grid; place-items: center; width: 30px; height: 38px; border-radius: 5px; background: #fff; color: var(--encre); font: 500 17px/1 var(--serif); font-style: normal; transform: rotate(-5deg); box-shadow: var(--ombre-carte); }
  .carte-jour i small { font: 700 7.5px var(--sans); letter-spacing: .1em; }
  .main { flex: 1; display: flex; justify-content: center; align-self: stretch; min-width: 0; margin: 0; padding: 0; list-style: none; }
  .main li { display: flex; align-items: flex-start; margin-left: -18px; } .main li:first-child { margin-left: 0; }
  .tenue {
    position: relative; display: flex; flex-direction: column; justify-content: flex-start; gap: 3px; width: 148px; height: 66px; margin-top: 14px; padding: 9px 12px;
    border: 0; border-radius: 10px; background: var(--creme); color: var(--encre); text-align: left; box-shadow: var(--ombre-carte);
    transform: translateY(calc(var(--h) * 1px)) rotate(calc(var(--r) * 1deg)); transition: transform 220ms var(--courbe), background-color 160ms;
  }
  .tenue:hover { transform: translateY(calc(var(--h) * 1px + 6px)) rotate(0deg); z-index: 3; background: #fff; }
  .tenue[aria-current] { z-index: 4; background: #fff; transform: translateY(12px) rotate(0deg); box-shadow: 0 0 0 2px var(--lime), var(--ombre-carte); }
  .tenue__h { display: flex; align-items: center; gap: 6px; } .tenue svg { width: 15px; color: var(--doux); } .tenue .badge { margin-left: auto; }
  .tenue b { font: 500 15px/1.15 var(--serif); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ajouter { align-self: center; flex: none; width: 34px; height: 46px; margin-left: 10px; border: 1px dashed rgb(255 255 255 / .35); border-radius: 8px; background: none; color: var(--feutre-doux); font-size: 18px; }
  .ajouter:hover { color: var(--feutre-fg); border-color: var(--feutre-fg); }
  .tapis--main { gap: 12px; }

  /* ================= 3 · Pioche ================= */
  .fil { flex: none; display: flex; align-items: center; }
  .fil__pile { position: relative; display: flex; align-items: flex-end; min-width: 118px; padding-right: 22px !important; height: 44px; padding: 0 0 7px 10px; border: 0; border-radius: 8px; background: linear-gradient(160deg, #2A6253, #163F35); color: var(--feutre-fg); font: 500 13.5px var(--serif); box-shadow: 0 0 0 1px rgb(255 255 255 / .12); transform: rotate(-3deg); }
  .fil__pile:hover { transform: rotate(-5deg) translateX(-3px); }
  .fil__carte { display: flex; align-items: center; gap: 8px; height: 46px; margin-left: -14px; padding: 0 16px 0 12px; border-radius: 9px; background: #fff; color: var(--encre); box-shadow: var(--ombre-carte); transform: rotate(1.5deg); animation: poser 300ms var(--courbe); }
  .fil__carte svg { width: 17px; color: var(--doux); } .fil__carte b { font: 500 17px var(--serif); white-space: nowrap; }
  .pioche { position: relative; flex: 1; max-width: 520px; margin: 0 auto; }
  .pioche label { display: flex; align-items: center; gap: 10px; height: 40px; padding: 0 4px; border-bottom: 1px solid rgb(255 255 255 / .28); color: var(--feutre-doux); }
  .pioche label:focus-within { border-color: var(--lime); }
  .pioche svg { flex: none; width: 17px; }
  .pioche input { flex: 1; min-width: 0; border: 0; background: none; color: var(--feutre-fg); font-size: 15px; outline: none; }
  .pioche input::placeholder { color: var(--feutre-doux); }
  .tirage { position: absolute; top: calc(100% + 14px); left: 50%; z-index: 40; display: flex; gap: 10px; margin: 0; padding: 0; list-style: none; transform: translateX(-50%); }
  .tirage li { animation: tirer 260ms var(--courbe) both; animation-delay: calc(var(--i) * 40ms); }
  @keyframes tirer { from { opacity: 0; transform: translateY(-24px) rotate(-6deg); } }
  .tirage button { display: flex; flex-direction: column; gap: 6px; width: 150px; min-height: 96px; padding: 12px; border: 0; border-radius: 10px; background: #fff; color: var(--encre); text-align: left; box-shadow: var(--ombre-carte), 0 0 0 1px var(--regle); }
  .tirage li:first-child button { box-shadow: 0 0 0 2px var(--lime), var(--ombre-carte); }
  .tirage button:hover { transform: translateY(-3px); }
  .tirage svg { width: 17px; color: var(--doux); } .tirage b { font: 500 15px/1.2 var(--serif); } .tirage small { color: var(--doux); font-size: 12px; }
  .tirage__vide { padding: 12px 16px; border-radius: 10px; background: #fff; color: var(--doux); font-size: 14px; white-space: nowrap; box-shadow: var(--ombre-carte); }

  /* ================= Accueil (rappel) ================= */
  .table { min-height: 100vh; padding: 26px clamp(16px, 3vw, 40px) 150px; background: radial-gradient(120% 80% at 20% 0%, var(--feutre-3) 0%, var(--feutre) 45%, var(--feutre-2) 100%); color: var(--feutre-fg); }
  .table__haut { display: flex; align-items: flex-start; gap: 18px; }
  .jour { flex: none; display: grid; place-items: center; width: 74px; height: 96px; border-radius: 10px; background: #fff; color: var(--encre); box-shadow: var(--ombre); transform: rotate(-4deg); }
  .jour small { font-size: 11px; font-weight: 700; letter-spacing: .14em; } .jour b { font: 500 40px/1 var(--serif); }
  .table h1 { margin: 8px 0 6px; font: 500 clamp(30px, 3.6vw, 46px)/1.05 var(--serif); }
  .table__phrase { margin: 0; color: var(--feutre-doux); font-size: 15px; }
  .piles { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 18px; margin-top: 40px; }
  .pile { position: relative; height: 200px; padding: 0; border: 0; background: none; color: inherit; text-align: left; }
  .pile i { position: absolute; inset: 0; border-radius: 12px; background: var(--feutre-2); box-shadow: 0 0 0 1px rgb(255 255 255 / .08); }
  .pile i:nth-child(1) { transform: rotate(-5deg) translate(-6px, 4px); } .pile i:nth-child(2) { transform: rotate(3deg) translate(5px, 2px); }
  .pile span { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: flex-end; padding: 16px; border-radius: 12px; background: linear-gradient(160deg, #24584A, #163F35); box-shadow: 0 0 0 1px rgb(255 255 255 / .1), var(--ombre); }
  .pile b { font: 500 21px var(--serif); } .pile small { color: var(--feutre-doux); font-size: 13px; }

  /* ---- Tablette ---- */
  @media (max-width: 1023px) {
    .coin__soc span { display: none; }
    .voisines { display: none; }
    .tenue { width: 120px; } .main li { margin-left: -30px; } .main li:first-child { margin-left: 0; }
    .main { justify-content: flex-start; overflow-x: auto; scrollbar-width: none; padding: 0 4px 14px; margin-bottom: -14px; }
    .colonnes { grid-template-columns: 1fr; } .legende { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .piles { grid-template-columns: repeat(5, 150px); overflow-x: auto; padding-bottom: 8px; }
    .tirage { left: auto; right: 0; transform: none; flex-direction: column; } .tirage button { width: 260px; min-height: 0; }
  }
  /* ---- Téléphone ---- */
  @media (max-width: 640px) {
    .tapis { gap: 8px; height: 58px; padding: 0 8px; }
    .coin .ctrl:first-of-type, .coin__soc { display: none; } .coin { padding: 3px; } .pioche { min-width: 0; }
    .table__haut { flex-wrap: wrap; } .table__haut > div:nth-child(2) { order: 1; flex-basis: 100%; }
    .paquet span { display: none; } .paquet { padding: 0 6px; }
    .posee { min-width: 0; height: 58px; padding: 0 12px 4px 10px; } .posee b { overflow: hidden; text-overflow: ellipsis; font-size: 17px; } .posee .badge { display: none; }
    .carte-jour span { display: none; }
    .main li { margin-left: -6px; } .tenue { width: 104px; height: 60px; padding: 8px 10px; } .tenue b { font-size: 13.5px; } .ajouter { display: none; }
    .fil__pile { display: none; } .fil__carte { margin-left: 0; padding: 0 10px; } .fil__carte b { font-size: 15px; max-width: 120px; overflow: hidden; text-overflow: ellipsis; }
    .pioche kbd { display: none; }
    .tirage { position: fixed; top: 66px; left: 8px; right: 8px; } .tirage button { width: 100%; }
    .exercice > span { display: none; }
    .jour { width: 58px; height: 76px; } .jour b { font-size: 30px; }
  }
`;

function Mois() {
  return (
    <div className="mois" role="group" aria-label="Mois de l'exercice 2026">
      {MOIS.map((m, i) => <button key={m} type="button" className={ETAT_MOIS[i]} aria-current={i === 11 ? "true" : undefined}>{m}</button>)}
    </div>
  );
}

/** Le même coin que sur l'accueil : société, aide, notifications, compte. */
function Coin() {
  return (
    <div className="coin" role="group" aria-label="Société active, aide, notifications et compte">
      <button type="button" className="coin__soc" aria-label="Société active : toutes les sociétés"><Building2 aria-hidden="true" /><span>Toutes les sociétés</span></button>
      <button type="button" className="ctrl" aria-label="Aide de la page"><CircleHelp aria-hidden="true" /></button>
      <button type="button" className="ctrl point" aria-label="Notifications, 3 nouvelles"><Bell aria-hidden="true" /></button>
      <button type="button" className="avatar" aria-label="Compte de Mohamed Ben Ali">MA</button>
    </div>
  );
}

function Contenu({ module }) {
  if (module.id !== "tableau") {
    return (
      <div className="page">
        <div className="page__tete"><div><p className="page__jour">{module.groupe}</p><h1>{module.nom}</h1><p className="page__sous">{module.info}</p></div></div>
        <div className="bloc vide"><p>Le contenu du module {module.nom} s'affiche ici.</p></div>
      </div>
    );
  }
  return (
    <div className="page">
      <div className="page__tete">
        <div><p className="page__jour">Lundi 7 décembre</p><h1>{salutation()} Mohamed</h1><p className="page__sous">18 dossiers clients, dont 9 demandent une action</p></div>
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
          <div className="bloc__t2"><h2 id="atraiter">À traiter</h2><p>Collectes qui attendent le cabinet, tous dossiers confondus</p></div>
          <ul className="liste">{A_TRAITER.map(([s, t, d]) => <li key={t}><AlertTriangle aria-hidden="true" /><div><em>{s}</em><b>{t}</b><small>{d}</small></div></li>)}</ul>
        </section>
        <section className="bloc" aria-labelledby="taches">
          <div className="bloc__t2"><h2 id="taches">Tâches de l'équipe</h2><p>À faire ou en cours, tous collaborateurs</p></div>
          <ul className="liste">{TACHES.map(([s, t, d]) => <li key={t}><div><em>{s}</em><b>{t}</b><small>{d}</small></div></li>)}</ul>
        </section>
      </div>
    </div>
  );
}

function Page({ tapis, module }) {
  return (
    <div className="ecran">
      {tapis}
      <div className="exercice"><span>EXERCICE 2026</span><Mois /></div>
      <Contenu key={module.id} module={module} />
    </div>
  );
}

/* ---------- 1 · Bord de table ---------- */
function BordDeTable({ module, ouvrir }) {
  const [ouvert, setOuvert] = useState(false);
  const [pile, setPile] = useState(module.groupe);
  const ref = useRef(null);
  useEffect(() => setPile(module.groupe), [module.groupe]);
  useEffect(() => {
    if (!ouvert) return undefined;
    const fermer = (e) => { if (e.key === "Escape" || (e.type === "pointerdown" && !ref.current?.contains(e.target))) setOuvert(false); };
    window.addEventListener("keydown", fermer); window.addEventListener("pointerdown", fermer);
    return () => { window.removeEventListener("keydown", fermer); window.removeEventListener("pointerdown", fermer); };
  }, [ouvert]);
  const voisines = parGroupe(module.groupe).filter((m) => m.id !== module.id);
  const Icone = module.icone;
  return (
    <Page module={module} tapis={
      <header className="tapis">
        <div ref={ref} style={{ position: "relative" }}>
          <button type="button" className="paquet" aria-expanded={ouvert} aria-haspopup="dialog" onClick={() => setOuvert((o) => !o)}>
            <span className="paquet__dos" aria-hidden="true"><i /><i /><i /></span>
            <span>{module.groupe}</span><ChevronDown aria-hidden="true" />
          </button>
          {ouvert && (
            <div className="eventail" role="dialog" aria-label="Changer de module">
              <h2>LES PILES</h2>
              <ul className="eventail__piles">
                {GROUPES.map((g) => <li key={g}><button type="button" aria-current={g === pile ? "true" : undefined} onClick={() => setPile(g)}>{g}</button></li>)}
              </ul>
              <ul className="eventail__cartes">
                {parGroupe(pile).map((m) => { const I = m.icone; return (
                  <li key={m.id}><button type="button" aria-current={m.id === module.id ? "page" : undefined} onClick={() => { ouvrir(m.id); setOuvert(false); }}><I aria-hidden="true" />{m.nom}</button></li>
                ); })}
              </ul>
              <p className="eventail__table"><span><kbd>Échap</kbd> ferme</span><button type="button">Revenir à la table</button></p>
            </div>
          )}
        </div>
        <div className="posee" key={module.id} aria-current="page"><Icone aria-hidden="true" /><b>{module.nom}</b>{module.n && <span className="badge">{module.n}</span>}</div>
        <ul className="voisines" aria-label={`Autres modules de la pile ${module.groupe}`}>
          {voisines.map((m, i) => { const I = m.icone; return (
            <li key={m.id}><button type="button" className="voisine" style={{ "--i": i }} onClick={() => ouvrir(m.id)}><I aria-hidden="true" /><span>{m.nom}</span>{m.n && <span className="badge">{m.n}</span>}</button></li>
          ); })}
        </ul>
        <Coin />
      </header>
    } />
  );
}

/* ---------- 2 · Main de cartes ---------- */
function MainDeCartes({ module, ouvrir }) {
  const ids = MES_CARTES.includes(module.id) ? MES_CARTES : [...MES_CARTES, module.id];
  const n = ids.length;
  return (
    <Page module={module} tapis={
      <header className="tapis tapis--main">
        <button type="button" className="carte-jour" aria-label="Revenir à la table"><i aria-hidden="true"><small>DÉC</small>7</i><span>Table</span></button>
        <ul className="main" aria-label="Mes cartes">
          {ids.map((id, i) => {
            const m = parId(id); const I = m.icone; const ecart = i - (n - 1) / 2;
            return (
              <li key={id} style={{ zIndex: i }}>
                <button type="button" className="tenue" style={{ "--r": ecart * 2.4, "--h": Math.abs(ecart) * 3 }} aria-current={id === module.id ? "page" : undefined} onClick={() => ouvrir(id)}>
                  <span className="tenue__h"><I aria-hidden="true" />{m.n && <span className="badge">{m.n}</span>}</span>
                  <b>{m.nom}</b>
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="ajouter" aria-label="Garder une autre carte" title="Garder une autre carte">+</button>
        <Coin />
      </header>
    } />
  );
}

/* ---------- 3 · Pioche ---------- */
function Pioche({ module, ouvrir }) {
  const [q, setQ] = useState("");
  const champ = useRef(null);
  const tirage = useMemo(() => {
    const t = normaliser(q.trim());
    if (!t) return [];
    return MODULES.filter((m) => normaliser(`${m.nom} ${m.groupe} ${m.info}`).includes(t)).slice(0, 5);
  }, [q]);
  useEffect(() => {
    const surTouche = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, textarea")) return;
      if (e.key === "/" || /^\p{L}$/u.test(e.key)) { champ.current?.focus(); if (e.key === "/") e.preventDefault(); }
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []);
  const prendre = (id) => { ouvrir(id); setQ(""); champ.current?.blur(); };
  const Icone = module.icone;
  return (
    <Page module={module} tapis={
      <header className="tapis">
        <nav className="fil" aria-label="Fil d'Ariane">
          <button type="button" className="fil__pile" aria-label={`Revenir à la pile ${module.groupe}`}>{module.groupe}</button>
          <span className="fil__carte" key={module.id} aria-current="page"><Icone aria-hidden="true" /><b>{module.nom}</b></span>
        </nav>
        <div className="pioche">
          <label>
            <Search aria-hidden="true" />
            <span className="sr-only">Piocher un module</span>
            <input ref={champ} value={q} placeholder="Piocher un module : banque, TVA, collectes…" aria-keyshortcuts="/"
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && tirage[0]) prendre(tirage[0].id); if (e.key === "Escape") { setQ(""); e.currentTarget.blur(); } }} />
            <kbd>/</kbd>
          </label>
          {q.trim() && (
            tirage.length ? (
              <ul className="tirage" aria-label="Modules trouvés">
                {tirage.map((m, i) => { const I = m.icone; return (
                  <li key={m.id} style={{ "--i": i }}><button type="button" onClick={() => prendre(m.id)}><I aria-hidden="true" /><b>{m.nom}</b><small>{m.groupe}</small></button></li>
                ); })}
              </ul>
            ) : <p className="tirage tirage__vide" role="status">Aucune carte pour « {q} ». Essayez un autre mot.</p>
          )}
        </div>
        <Coin />
      </header>
    } />
  );
}

/* ---------- Accueil (rappel) ---------- */
function Accueil() {
  return (
    <div className="ecran">
      <main className="table">
        <div className="table__haut">
          <div className="jour" aria-hidden="true"><small>LUN</small><b>7</b><small>DÉC</small></div>
          <div><h1>{salutation()} Mohamed</h1><p className="table__phrase">Votre journée tient en trois cartes. Ouvrez celle qui presse.</p></div>
          <Coin />
        </div>
        <nav className="piles" aria-label="Domaines">
          {GROUPES.map((g) => <button key={g} type="button" className="pile"><i /><i /><span><b>{g}</b><small>{parGroupe(g).length} modules</small></span></button>)}
        </nav>
      </main>
    </div>
  );
}

const ECRANS = { bord: BordDeTable, main: MainDeCartes, pioche: Pioche, accueil: Accueil };

function App() {
  const initial = new URLSearchParams(location.search).get("v");
  const [v, setV] = useState(ECRANS[initial] ? initial : "bord");
  const [actif, setActif] = useState("tableau");
  const choisir = (id) => { setV(id); history.replaceState(null, "", `?v=${id}`); };
  const Ecran = ECRANS[v];
  return (
    <>
      <style>{css}</style>
      <Ecran key={v} module={parId(actif)} ouvrir={setActif} />
      <p className="note" role="status">{VARIANTES.find((x) => x.id === v).resume}</p>
      <nav className="choix" aria-label="Choisir une proposition">
        {VARIANTES.map((x) => <button key={x.id} type="button" aria-pressed={v === x.id} onClick={() => choisir(x.id)}>{x.nom}</button>)}
      </nav>
    </>
  );
}

createRoot(document.getElementById("app")).render(<App />);
