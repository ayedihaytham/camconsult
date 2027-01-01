import { stockMouvementDto, quantiteComparable } from "./mappers.js";

import { arrondi3 as r3 } from "../shared/arrondi.js";
const estDevise = (code) => Boolean(code) && String(code).trim().toUpperCase() !== "TND";

/** Valeur du stock restant d'un mouvement : le montant TND de l'achat, au prorata de la quantité encore en stock
 * (écart entre quantité achetée et vendue). Zéro quand tout est vendu ou qu'aucune quantité n'est renseignée. */
export function valeurRestante(dto) {
  const achatQuantite = dto.achatLignes.reduce((s, l) => s + quantiteComparable(l, dto.ecartUnite), 0);
  const achatTnd = dto.achatLignes.reduce((s, l) => s + (l.montantTnd || 0), 0);
  if (achatQuantite <= 0 || dto.ecart <= 0) return 0;
  return achatTnd * (Math.min(dto.ecart, achatQuantite) / achatQuantite);
}

/** Un côté facturé en devise a-t-il un cours à saisir ? Le cours en dinars manque, ou le cours par rapport au dollar (sauf pour une facture en
 * dollars, dont le cours est 1 par définition). Un côté compte une fois, quel que soit le nombre de cours qui lui manquent. */
export function coteACoursASaisir(devise, lignes, coursTnd, coursUsd) {
  if (!estDevise(devise) || lignes.length === 0) return false;
  const dollar = String(devise).trim().toUpperCase() === "USD";
  return !coursTnd || (!dollar && !coursUsd);
}

/** Cours à saisir : nombre de côtés (achat, vente) facturés en devise dont un cours de change n'est pas renseigné. */
export function coursASaisir(dto) {
  return Number(coteACoursASaisir(dto.achatDevise, dto.achatLignes, dto.achatCours, dto.achatCoursUsd)) + Number(coteACoursASaisir(dto.venteDevise, dto.venteLignes, dto.venteCours, dto.venteCoursUsd));
}

/** Synthèse par société pour l'accueil du stock : mouvements, dernier mouvement, valeur du stock, alertes (écarts), cours à saisir,
 * et quantité restante (somme des écarts achat − vente) avec son unité (« mixte » quand les lots n'ont pas la même unité).
 * `mouvements` : lignes de stock_mouvements ; `lignes` : lignes de stock_lignes de ces mouvements. */
export function syntheseStock(mouvements, lignes, peutVoir = () => true) {
  const parMouvement = new Map();
  for (const l of lignes) parMouvement.set(l.mouvement_id, [...(parMouvement.get(l.mouvement_id) ?? []), l]);
  const synthese = {};
  const unites = {};
  // Les factures d'achat rattachées à un lot comptent avec lui : un seul mouvement, des quantités additionnées.
  const lots = new Set(mouvements.map((m) => m.id));
  const rattaches = new Map();
  for (const m of mouvements) if (m.lot_id && lots.has(m.lot_id)) rattaches.set(m.lot_id, [...(rattaches.get(m.lot_id) ?? []), m]);
  for (const m of mouvements) {
    if (!peutVoir(m.societe_id) || (m.lot_id && lots.has(m.lot_id))) continue;
    const achats = rattaches.get(m.id) ?? [];
    const dto = stockMouvementDto(m, [m, ...achats].flatMap((x) => parMouvement.get(x.id) ?? []));
    const s = (synthese[m.societe_id] ??= { mouvements: 0, dernierLe: null, valeur: 0, alertes: 0, coursManquants: 0, enDevise: 0, reste: 0, resteUnite: null });
    s.mouvements += 1;
    if (dto.majLe && (!s.dernierLe || dto.majLe > s.dernierLe)) s.dernierLe = dto.majLe;
    s.valeur = r3(s.valeur + valeurRestante(dto));
    s.alertes += Number(dto.ecart !== 0);
    s.reste = r3(s.reste + (dto.ecart || 0));
    const unite = dto.ecartUnite || "";
    s.resteUnite = s.resteUnite === null || s.resteUnite === unite ? unite : "mixte";
    const parUnite = (unites[m.societe_id] ??= new Map());
    for (const [liste, signe] of [[dto.achatLignes, 1], [dto.venteLignes, -1]]) {
      for (const l of liste) {
        const u = String(l.unite ?? "").trim() || "u.";
        parUnite.set(u, r3((parUnite.get(u) ?? 0) + signe * (l.quantite || 0)));
      }
    }
    s.coursManquants += coursASaisir(achats.length ? stockMouvementDto(m, parMouvement.get(m.id) ?? []) : dto);
    for (const a of achats) s.coursManquants += coursASaisir(stockMouvementDto(a, parMouvement.get(a.id) ?? []));
    s.enDevise += Number((estDevise(dto.achatDevise) && dto.achatLignes.length > 0) || (estDevise(dto.venteDevise) && dto.venteLignes.length > 0));
  }
  // Des mètres et des pièces ne s'additionnent pas : le reste est alors donné unité par unité (des kilos avec des tonnes se convertissent).
  for (const [societeId, s] of Object.entries(synthese)) {
    const q = unites[societeId];
    if (q.has("T") && q.has("KG")) {
      q.set("T", r3(q.get("T") + q.get("KG") / 1000));
      q.delete("KG");
    }
    if (q.size > 1) {
      s.resteUnite = "mixte";
      s.resteParUnite = Object.fromEntries(q);
    }
  }
  return synthese;
}
