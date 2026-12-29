import { completerCours, coursPerimes, montantCote, type CoursAuto } from "@/lib/coursStock";
import { coteRenseigne, type CoteMouvement } from "@/lib/stockLot";
import { changeDe, fmtQuantiteUnite, totauxCote, uniteCommune } from "@/lib/stockRecap";
import type { StockMouvementInput } from "@/store/stock";
import type { CoursChange, DeviseChange, StockChamps, StockDocType, StockLigne, StockMouvement } from "@/types";

/*
 * Stock, « les fiches de lot » (docs/stock-fiches.md) : ce qui manque à un lot, son bilan, et la saisie d'un lot
 * (champs lus sur une pièce, cours de repli, taux de la douane). Aucune requête ici.
 */

export const NOM_COTE: Record<CoteMouvement, string> = { achat: "Achat", douane: "Douane", vente: "Vente" };
export const PIECE_COTE: Record<CoteMouvement, string> = { achat: "Facture d'achat", vente: "Facture de vente", douane: "Déclaration douanière" };

const arrondi3 = (n: number) => Math.round((n || 0) * 1000) / 1000;
const montantTnd = (montantDevise: number, cours: number) => arrondi3((montantDevise || 0) * (cours || 0));

/** Montant en devise = quantité × P.U. (un montant saisi sans P.U. est gardé) ; en dinars = montant en devise × cours, quand il est connu. */
export function recalculerLigne(l: StockLigne, cours: number): StockLigne {
  const montantDevise = l.prixUnitaire ? arrondi3(l.quantite * l.prixUnitaire) : l.montantDevise;
  return { ...l, montantDevise, montantTnd: cours ? arrondi3(montantDevise * cours) : l.montantTnd };
}

/** Recalcule le montant en dinars de toutes les lignes avec le cours donné. */
export const avecMontantsTnd = (lignes: StockLigne[], cours: number): StockLigne[] => lignes.map((l) => ({ ...l, montantTnd: montantTnd(l.montantDevise, cours) }));

/** Le taux de la douane s'applique aux cours de l'achat et de la vente (et donc aux montants en dinars), sauf si l'un d'eux a été saisi
 * à la main avec une autre valeur : un cours vide, « automatique » ou qui suivait déjà l'ancien taux est mis à jour. */
export function avecTauxDouane<T extends StockMouvementInput>(prev: T, taux: number, auto?: CoursAuto): T {
  if (!taux) return { ...prev, douaneTauxChange: taux };
  const suit = (cours: number, automatique: boolean | undefined) => !cours || cours === prev.douaneTauxChange || Boolean(automatique);
  const achatCours = suit(prev.achatCours, auto?.achat) ? taux : prev.achatCours;
  const venteCours = suit(prev.venteCours, auto?.vente) ? taux : prev.venteCours;
  return {
    ...prev,
    douaneTauxChange: taux,
    achatCours,
    achatLignes: avecMontantsTnd(prev.achatLignes, achatCours),
    venteCours,
    venteLignes: avecMontantsTnd(prev.venteLignes, venteCours),
  };
}

export interface TablesCours {
  cours: CoursChange[];
  devises: DeviseChange[];
  coursUsd?: CoursChange[];
}

/** Les deux côtés complétés : cours en dinars puis en dollar (facture, sinon douane, sinon cours moyen du mois). */
export function avecCoursDeRepli<T extends StockMouvementInput>(m: T, auto: CoursAuto, t: TablesCours): T {
  return completerCours(completerCours(m, "achat", auto, t), "vente", auto, t);
}

/** Les champs lus sur une pièce appliqués à la saisie du lot : ce qui est lu remplace, ce qui manque est gardé. */
export function appliquerChamps<T extends StockMouvementInput>(prev: T, type: StockDocType, champs: StockChamps, auto: CoursAuto, t: TablesCours): T {
  if (type === "douane") {
    const lu = {
      ...prev,
      douaneNumDeclaration: champs.numDeclaration || prev.douaneNumDeclaration,
      douaneDate: champs.date || prev.douaneDate,
      douaneTypeDeclaration: champs.typeDeclaration || prev.douaneTypeDeclaration,
      douaneReference: champs.reference || prev.douaneReference,
      douaneValeurTnd: champs.valeurTnd || prev.douaneValeurTnd,
      douanePtfn: champs.ptfn || prev.douanePtfn,
      douaneExportateur: champs.exportateur || prev.douaneExportateur,
      douaneImportateur: champs.importateur || prev.douaneImportateur,
    };
    return avecCoursDeRepli(avecTauxDouane(lu, champs.tauxChange || prev.douaneTauxChange, auto), auto, t);
  }
  const achat = type === "achat";
  const lignes = champs.lignes && champs.lignes.length > 0 ? champs.lignes : null;
  const cours = achat ? prev.achatCours : prev.venteCours;
  const suite = achat
    ? {
        ...prev,
        achatDate: champs.date || prev.achatDate,
        achatNumFacture: champs.numFacture || prev.achatNumFacture,
        fournisseur: champs.fournisseur || prev.fournisseur,
        achatDevise: champs.devise || prev.achatDevise,
        achatLignes: lignes ? avecMontantsTnd(lignes, cours) : prev.achatLignes,
      }
    : {
        ...prev,
        venteDate: champs.date || prev.venteDate,
        venteNumFacture: champs.numFacture || prev.venteNumFacture,
        client: champs.client || prev.client,
        venteDevise: champs.devise || prev.venteDevise,
        venteLignes: lignes ? avecMontantsTnd(lignes, cours) : prev.venteLignes,
      };
  // La marchandise du lot reprend le premier produit lu, seulement si elle est encore vide.
  return avecCoursDeRepli({ ...suite, natureMarchandise: prev.natureMarchandise || lignes?.[0]?.designation || "" }, auto, t);
}

/** Champs d'un lot que l'on renvoie au serveur (le reste est calculé par lui). */
export function versSaisie(m: StockMouvement): StockMouvementInput {
  const { achats: _achats, brut: _brut, id: _id, ordre: _ordre, ecart: _ecart, ecartUnite: _ecartUnite, ecartParDesignation: _parDesignation, creeLe: _creeLe, majLe: _majLe, ...saisie } = m;
  return saisie;
}

/** Une saisie (brouillon) relue comme un lot, pour les règles qui lisent un mouvement. */
/**
 * Lot déjà enregistré dont un cours manque : sa saisie complétée dans l'ordre de choix (la facture, sinon la douane, sinon le cours
 * moyen du mois du tableau « Cours de change »), comme à l'enregistrement d'une fiche. Seuls les côtés renseignés (achat, vente) sont
 * touchés ; un cours saisi à la main n'est jamais remplacé. null quand rien ne change (cours déjà là, ou aucun cours connu).
 */
export function coursCompletes(m: StockMouvement, t: TablesCours): StockMouvementInput | null {
  const s = versSaisie(m);
  // Un cours vide se complète ; un cours calculé en croisant les deux tableaux (ancienne règle) se recalcule, ou s'efface.
  const croiseA = coursPerimes(s.achatDevise, s.achatDate, s.achatCours, s.achatCoursUsd ?? 0, s.douaneTauxChange, t);
  const croiseV = coursPerimes(s.venteDevise, s.venteDate, s.venteCours, s.venteCoursUsd ?? 0, s.douaneTauxChange, t);
  const auto: CoursAuto = { achat: !s.achatCours || croiseA.tnd, vente: !s.venteCours || croiseV.tnd, achatUsd: !s.achatCoursUsd || croiseA.usd, venteUsd: !s.venteCoursUsd || croiseV.usd };
  const x = avecCoursDeRepli(avecTauxDouane(s, s.douaneTauxChange, auto), auto, t);
  // Un côté absent n'est pas touché ; une facture en dinars ne reçoit que son cours en dollars (ligne du dinar du tableau en dollars).
  const enDinars = (c: "achat" | "vente") => (c === "achat" ? s.achatDevise : s.venteDevise) === "TND";
  const r: StockMouvementInput = {
    ...s,
    ...(!coteRenseigne(m, "achat") ? {} : enDinars("achat") ? { achatCoursUsd: x.achatCoursUsd } : { achatCours: x.achatCours, achatCoursUsd: x.achatCoursUsd, achatLignes: x.achatLignes }),
    ...(!coteRenseigne(m, "vente") ? {} : enDinars("vente") ? { venteCoursUsd: x.venteCoursUsd } : { venteCours: x.venteCours, venteCoursUsd: x.venteCoursUsd, venteLignes: x.venteLignes }),
  };
  const change =
    r.achatCours !== s.achatCours || r.venteCours !== s.venteCours || (r.achatCoursUsd ?? 0) !== (s.achatCoursUsd ?? 0) || (r.venteCoursUsd ?? 0) !== (s.venteCoursUsd ?? 0);
  return change ? r : null;
}

export const commeLot = (m: StockMouvementInput): StockMouvement =>
  ({ id: "", ordre: 0, ecart: 0, ecartUnite: "", ecartParDesignation: [], creeLe: "", majLe: "", ...m }) as StockMouvement;

export interface Manque {
  cle: string;
  cote: CoteMouvement | null;
  libelle: string;
  /** Facture d'achat rattachée concernée : c'est elle qu'on ouvre. */
  mouvementId?: string;
}

/** Les factures d'achat d'un lot : la sienne, et celles rattachées. */
export const achatsDe = (m: StockMouvement): StockMouvement[] => m.achats ?? (coteRenseigne(m, "achat") ? [m] : []);

const enDevise = (devise: string) => Boolean(devise) && devise.trim().toUpperCase() !== "TND";
const pieceDe = (m: StockMouvement, c: CoteMouvement) => (c === "achat" ? m.achatDocDataUrl : c === "vente" ? m.venteDocDataUrl : m.douaneDocDataUrl);

/** Ce qui manque à un lot, dans l'ordre où on le complète. Un lot acheté et pas encore vendu n'est pas incomplet : il attend. */
export function manquesLot(m: StockMouvement, doublons?: { achat: ReadonlySet<string>; vente: ReadonlySet<string> }, base: Monnaie = "TND"): Manque[] {
  const manques: Manque[] = [];
  const vente = coteRenseigne(m, "vente");
  const douane = coteRenseigne(m, "douane");
  if (!m.natureMarchandise.trim()) manques.push({ cle: "nature", cote: null, libelle: "Marchandise à nommer" });
  const achats = achatsDe(m);
  if (achats.length === 0 && vente) manques.push({ cle: "achat", cote: "achat", libelle: "Achat à saisir" });
  // Vendu plus qu'acheté : il reste une facture d'achat à ajouter. Sous 1 %, c'est un écart de pesée, pas une facture oubliée.
  const b = bilanLot(m);
  if (b.ecart !== null && b.vente && -b.ecart > b.vente.quantite * 0.01)
    manques.push({ cle: "couverture", cote: "achat", libelle: `Ajouter l'achat de ${fmtQuantiteUnite(-b.ecart, b.unite || "u.")} sans facture` });
  const controler = (x: StockMouvement, c: "achat" | "vente", quelle: string) => {
    const numero = c === "achat" ? x.achatNumFacture : x.venteNumFacture;
    const devise = c === "achat" ? x.achatDevise : x.venteDevise;
    const cours = c === "achat" ? x.achatCours : x.venteCours;
    const lignes = c === "achat" ? x.achatLignes : x.venteLignes;
    const rattache = Boolean(m.achats && x.lotId);
    const cible = rattache ? { mouvementId: x.id } : {};
    const suffixe = rattache ? `-${x.id}` : "";
    if (!numero.trim()) manques.push({ cle: `numero-${c}${suffixe}`, cote: c, libelle: `N° de la facture ${quelle} manquant`, ...cible });
    else if (doublons?.[c].has(numero.trim())) manques.push({ cle: `doublon-${c}${suffixe}`, cote: c, libelle: `Facture ${c === "achat" ? "d'achat" : "de vente"} ${numero} en double`, ...cible });
    if (lignes.length === 0) manques.push({ cle: `produits-${c}${suffixe}`, cote: c, libelle: `Produits ${x.lotId && m.achats ? `de la facture ${quelle}` : c === "achat" ? "de l'achat" : "de la vente"} à saisir`, ...cible });
    // Le cours qui manque est celui de la monnaie choisie (En TND : cours en dinars ; En USD : cours en dollars).
    const coursUsd = c === "achat" ? x.achatCoursUsd : x.venteCoursUsd;
    if (base === "USD" ? sansCoursUsd(devise, coursUsd) : enDevise(devise) && !cours)
      manques.push({ cle: `cours-${c}${suffixe}`, cote: c, libelle: `Cours ${base === "USD" ? `${devise || "?"} en dollars` : devise} ${x.lotId && m.achats ? `de la facture ${quelle}` : c === "achat" ? "de l'achat" : "de la vente"} manquant`, ...cible });
  };
  for (const a of achats) controler(a, "achat", achats.length > 1 ? `d'achat ${a.achatNumFacture || a.fournisseur}`.trim() : "d'achat");
  if (vente) controler(m, "vente", "de vente");
  if (douane && !m.douaneNumDeclaration.trim()) manques.push({ cle: "numero-douane", cote: "douane", libelle: "N° de déclaration manquant" });
  // Factures d'achat rattachées : leur document manque sur leur propre ligne.
  for (const a of achats) if (m.achats && a.lotId && !a.achatDocDataUrl) manques.push({ cle: `piece-${a.id}`, cote: "achat", libelle: `Joindre la facture ${a.achatNumFacture || a.fournisseur || "d'achat"}`, mouvementId: a.id });
  const sans = (["achat", "vente", "douane"] as const).filter((c) => coteRenseigne(m.brut ?? m, c) && !pieceDe(m.brut ?? m, c));
  if (sans.length) manques.push({ cle: "pieces", cote: sans[0], libelle: `Pièce ${sans.map((c) => NOM_COTE[c].toLowerCase()).join(", ")} à joindre` });
  return manques;
}

export interface BilanLot {
  achat: { quantite: number; montantTnd: number } | null;
  vente: { quantite: number; montantTnd: number } | null;
  unite: string;
  /** Écart de quantité achat − vente (serveur) : seulement quand les deux côtés existent. */
  ecart: number | null;
  /** Vente − achat en dinars : seulement quand les deux montants sont connus. */
  marge: number | null;
}

export function bilanLot(m: StockMouvement): BilanLot {
  const unite = m.ecartUnite || uniteCommune([...m.achatLignes, ...m.venteLignes]);
  // Plusieurs achats : chaque facture est chiffrée avec son propre cours, puis on additionne.
  const parts = achatsDe(m).map((x) => totauxCote(x.achatLignes, m.achats ? unite : undefined, changeDe(x, "achat")));
  const a = parts.length ? { quantite: arrondi3(parts.reduce((s, x) => s + x.quantite, 0)), montantTnd: parts.every((x) => x.montantTnd) || parts.length === 1 ? arrondi3(parts.reduce((s, x) => s + x.montantTnd, 0)) : 0 } : null;
  const v = coteRenseigne(m, "vente") ? totauxCote(m.venteLignes, m.achats ? unite : undefined, changeDe(m, "vente")) : null;
  return {
    achat: a && { quantite: a.quantite, montantTnd: a.montantTnd },
    vente: v && { quantite: v.quantite, montantTnd: v.montantTnd },
    unite,
    ecart: a && v ? m.ecart : null,
    marge: a && v && a.montantTnd && v.montantTnd ? arrondi3(v.montantTnd - a.montantTnd) : null,
  };
}

/** Les deux piles de la page : les lots à compléter passent devant, dans l'ordre des lots. */
export function piles<T extends StockMouvement>(lots: T[], doublons?: { achat: ReadonlySet<string>; vente: ReadonlySet<string> }, base: Monnaie = "TND") {
  const aCompleter: T[] = [];
  const complets: T[] = [];
  for (const l of lots) (manquesLot(l, doublons, base).length ? aCompleter : complets).push(l);
  return { aCompleter, complets };
}

export type Monnaie = "TND" | "USD";

/** Une facture sans cours en dollars : ni en dollars, ni cours lu dans le tableau en dollars. */
export const sansCoursUsd = (devise: string, coursUsd: number | undefined) => devise.trim().toUpperCase() !== "USD" && !coursUsd;

/** Marge en dollars d'un lot : seulement si les deux factures ont un cours en dollars ; sinon null (jamais tiré du tableau en dinars). */
export function margeUsd(m: StockMouvement): number | null {
  const achats = achatsDe(m);
  if (!achats.length || achats.some((a) => !a.achatLignes.length || sansCoursUsd(a.achatDevise, a.achatCoursUsd)) || !m.venteLignes.length || sansCoursUsd(m.venteDevise, m.venteCoursUsd)) return null;
  const achete = achats.reduce((s, a) => s + montantCote(a.achatLignes, a.achatCoursUsd, "USD", changeDe(a, "achat")), 0);
  return arrondi3(montantCote(m.venteLignes, m.venteCoursUsd, "USD", changeDe(m, "vente")) - achete);
}

/** Marge des lots dont l'achat et la vente sont chiffrés dans la monnaie choisie, et nombre de lots dont la marge reste inconnue. */
export function margeTotale(lots: StockMouvement[], base: Monnaie = "TND"): { marge: number; inconnus: number } {
  let marge = 0;
  let inconnus = 0;
  for (const l of lots) {
    const b = bilanLot(l);
    const v = base === "USD" ? margeUsd(l) : b.marge;
    if (v !== null) marge += v;
    else if (b.achat && b.vente) inconnus++;
  }
  return { marge: arrondi3(marge), inconnus };
}

/** Nom affiché d'un lot : les produits de ses factures (vente, puis achat), tels que corrigés sur la fiche ; à défaut, la marchandise du lot. */
export function nomDuLot(m: Pick<StockMouvement, "natureMarchandise" | "venteLignes" | "achatLignes">): string {
  const produits = [...new Set([...m.venteLignes, ...m.achatLignes].map((l) => (l.designation ?? "").trim()).filter(Boolean))];
  // Au-delà de deux produits, le titre les compte : la liste complète est dans le lot ouvert.
  if (produits.length > 2) return `${produits[0]} et ${produits.length - 1} autres produits`;
  return produits.join(" ; ") || m.natureMarchandise.trim();
}
