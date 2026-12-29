import { coteRenseigne } from "@/lib/stockLot";
import { quantiteEn, uniteCommune } from "@/lib/stockRecap";
import type { StockMouvement } from "@/types";

/*
 * Plusieurs factures d'achat pour une vente (docs/stock-fiches.md). En base, chaque achat de plus est un mouvement « achat seul »
 * rattaché au lot (`lotId`) ; ici on les réunit pour l'affichage. L'objet réuni ne s'enregistre jamais : on modifie `brut`.
 */

const arrondi3 = (n: number) => Math.round(n * 1000) / 1000;
const distincts = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))];

function reunir(lot: StockMouvement, rattaches: StockMouvement[]): StockMouvement {
  const achats = [...(coteRenseigne(lot, "achat") ? [lot] : []), ...rattaches];
  const achatLignes = achats.flatMap((a) => a.achatLignes);
  const unite = uniteCommune([...achatLignes, ...lot.venteLignes]);
  const somme = (ls: StockMouvement["achatLignes"]) => ls.reduce((s, l) => s + quantiteEn(l, unite), 0);
  const fournisseurs = distincts(achats.map((a) => a.fournisseur));
  return {
    ...lot,
    brut: lot,
    achats,
    achatLignes,
    fournisseur: fournisseurs.length > 1 ? `${fournisseurs.length} fournisseurs` : (fournisseurs[0] ?? ""),
    ecart: arrondi3(somme(achatLignes) - somme(lot.venteLignes)),
    ecartUnite: unite,
  };
}

/** Les lots à afficher : un lot et ses factures d'achat rattachées n'en font qu'un. Un rattachement sans lot reste affiché seul. */
export function grouperLots(mouvements: StockMouvement[]): StockMouvement[] {
  const ids = new Set(mouvements.map((m) => m.id));
  const rattaches = new Map<string, StockMouvement[]>();
  for (const m of mouvements) if (m.lotId && ids.has(m.lotId)) rattaches.set(m.lotId, [...(rattaches.get(m.lotId) ?? []), m]);
  return mouvements.filter((m) => !m.lotId || !ids.has(m.lotId)).map((m) => (rattaches.has(m.id) ? reunir(m, rattaches.get(m.id)!) : m));
}

/** Pour le récapitulatif (une ligne par facture) : l'écart du lot est porté par sa première ligne, zéro sur les achats rattachés. */
export function ecartsParLot(mouvements: StockMouvement[]): StockMouvement[] {
  const groupes = new Map(grouperLots(mouvements).filter((m) => m.achats).map((m) => [m.id, m]));
  if (groupes.size === 0) return mouvements;
  return mouvements.map((m) => {
    const g = groupes.get(m.id);
    if (g) return { ...m, ecart: g.ecart, ecartUnite: g.ecartUnite };
    return m.lotId && groupes.has(m.lotId) ? { ...m, ecart: 0 } : m;
  });
}
