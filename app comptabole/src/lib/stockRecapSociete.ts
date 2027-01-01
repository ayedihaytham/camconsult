import type { PdfCell, PdfSheet } from "@/lib/pdfTables";
import { totauxCote, uniteCommune } from "@/lib/stockRecap";
import type { StockMouvement } from "@/types";

/**
 * Récapitulatif des mouvements d'une société, tel que le cabinet le tient dans son tableur : une ligne par mouvement, les ventes à gauche
 * (date, facture, nature, client, quantité, montant en devise, devise, montant en dinars), l'écart au milieu, les achats à droite (même chose avec le fournisseur et le cours).
 * Les colonnes de la déclaration douanière (type, déclaration, taux de change) n'y sont plus : elles restent dans le détail de chaque mouvement.
 */

export interface CoteRecap {
  /** Produits de la facture (désignations des lignes, comme sur la fiche du lot) ; à défaut, la marchandise du lot. */
  nature?: string;
  date: string | null;
  numFacture: string;
  tiers: string;
  quantite: number;
  enDevise: number;
  devise: string;
  /** Montant dans la monnaie du récapitulatif (En TND : dinars ; En USD : dollars) ; le nom garde l'historique. */
  mtTnd: number;
  /** Cours utilisé (En TND : dinars pour 1 unité de devise ; En USD : dollars pour 1 unité) ; 0 = non renseigné. */
  cours: number;
  present: boolean;
  /** Quantité par unité (« M », « PCS »…), dans l'ordre de la facture. */
  unites?: [string, number][];
}

/** Déclaration douanière du mouvement (colonnes facultatives du récapitulatif). */
export interface DouaneRecap {
  numDeclaration: string;
  date: string | null;
  type: string;
  tauxChange: number;
  valeurTnd: number;
}

export interface LigneRecapSociete {
  rang: number;
  id: string;
  nature: string;
  vente: CoteRecap;
  achat: CoteRecap;
  /** Écart de quantité (achat − vente) du mouvement, ramené à l'unité du tableau. */
  ecart: number;
  douane: DouaneRecap;
}

export interface TotauxRecapSociete {
  vente: { quantite: number; enDevise: number | null; mtTnd: number };
  achat: { quantite: number; enDevise: number | null; mtTnd: number };
  ecart: number;
  douaneValeurTnd: number;
  /** Présent quand les lignes n'ont pas toutes la même unité : des mètres et des pièces ne s'additionnent pas. */
  parUnite?: { unite: string; vente: number; achat: number; ecart: number }[];
}

export interface RecapSociete {
  lignes: LigneRecapSociete[];
  totaux: TotauxRecapSociete;
  /** Unité commune des quantités (T si des kilos et des tonnes se mélangent) ; vide si aucune. */
  unite: string;
  /** Monnaie des montants et des cours (bouton En TND / En USD). */
  monnaie?: "TND" | "USD";
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** « M » comme « m » ; sans unité : « u. ». */
const nomUnite = (u: string | undefined) => (u ?? "").trim() || "u.";

function parUnites(lignes: StockMouvement["venteLignes"], unite: string): [string, number][] {
  const q = new Map<string, number>();
  for (const l of lignes) {
    const tonne = unite === "T" && l.unite === "KG";
    const u = nomUnite(tonne ? "T" : l.unite);
    q.set(u, r3((q.get(u) ?? 0) + (tonne ? (l.quantite || 0) / 1000 : l.quantite || 0)));
  }
  return [...q];
}

/** Un montant en devise sans montant en dinars : le cours n'est pas saisi. Le dinar n'est alors pas affiché (ni compté) au lieu de montrer un trompeur 0,000. */
export const sansCoursTnd = (c: Pick<CoteRecap, "present" | "mtTnd" | "enDevise">) => c.present && c.mtTnd === 0 && c.enDevise > 0;

function cote(lignes: StockMouvement["venteLignes"], date: string | null, numFacture: string, tiers: string, devise: string, cours: number, coursUsd: number | undefined, unite: string, monnaie: "TND" | "USD"): CoteRecap {
  // En TND : le montant en dinars d'une ligne sans montant saisi est calculé, montant en devise × cours de la facture, dès que le cours est connu.
  const t = totauxCote(lignes, unite, { cours, devise });
  const present = lignes.length > 0 || Boolean(numFacture);
  const unites = parUnites(lignes, unite);
  const nature = [...new Set(lignes.map((l) => (l.designation ?? "").trim()).filter(Boolean))].join(" ; ");
  if (monnaie === "TND") return { unites, nature, date, numFacture, tiers, quantite: t.quantite, enDevise: t.montantDevise, devise, mtTnd: t.montantTnd, cours, present };
  // En USD : montant en devise × cours en dollars (1 pour le dollar ; tableau en dollars sinon) ; sans cours, rien.
  const usd = devise.trim().toUpperCase() === "USD" ? 1 : coursUsd || 0;
  return { unites, nature, date, numFacture, tiers, quantite: t.quantite, enDevise: t.montantDevise, devise, mtTnd: r3(t.montantDevise * usd), cours: usd, present };
}

/** Récapitulatif des mouvements (déjà triés et filtrés par l'écran). */
export function recapSociete(mouvements: StockMouvement[], monnaie: "TND" | "USD" = "TND"): RecapSociete {
  const unite = uniteCommune(mouvements.flatMap((m) => [...m.achatLignes, ...m.venteLignes]));
  const lignes = mouvements.map((m, i): LigneRecapSociete => ({
    rang: i + 1,
    id: m.id,
    nature: m.natureMarchandise,
    vente: cote(m.venteLignes, m.venteDate, m.venteNumFacture, m.client, m.venteDevise, m.venteCours, m.venteCoursUsd, unite, monnaie),
    achat: cote(m.achatLignes, m.achatDate, m.achatNumFacture, m.fournisseur, m.achatDevise, m.achatCours, m.achatCoursUsd, unite, monnaie),
    ecart: r3(unite === "T" && m.ecartUnite === "KG" ? m.ecart / 1000 : m.ecart),
    douane: { numDeclaration: m.douaneNumDeclaration, date: m.douaneDate, type: m.douaneTypeDeclaration, tauxChange: m.douaneTauxChange, valeurTnd: m.douaneValeurTnd },
  }));
  return { lignes, unite, monnaie, totaux: totauxDe(lignes) };
}

/** Totaux d'un ensemble de lignes (toutes, ou seulement celles qu'un filtre laisse visibles). */
export function totauxDe(lignes: LigneRecapSociete[]): TotauxRecapSociete {
  // Les montants en devise ne s'additionnent que dans une même devise : sinon le total est laissé vide.
  const total = (cotes: CoteRecap[]) => {
    const presentes = cotes.filter((c) => c.present);
    const devises = new Set(presentes.map((c) => c.devise).filter(Boolean));
    return {
      quantite: r3(presentes.reduce((s, c) => s + c.quantite, 0)),
      enDevise: devises.size <= 1 ? r3(presentes.reduce((s, c) => s + c.enDevise, 0)) : null,
      mtTnd: r3(presentes.reduce((s, c) => s + c.mtTnd, 0)),
    };
  };
  const unites = new Map<string, { vente: number; achat: number }>();
  for (const l of lignes) {
    for (const cle of ["vente", "achat"] as const) {
      for (const [u, q] of l[cle].unites ?? []) {
        const t = unites.get(u) ?? { vente: 0, achat: 0 };
        t[cle] = r3(t[cle] + q);
        unites.set(u, t);
      }
    }
  }
  const parUnite = unites.size > 1 ? [...unites].map(([unite, t]) => ({ unite, ...t, ecart: r3(t.achat - t.vente) })) : undefined;
  return { vente: total(lignes.map((l) => l.vente)), achat: total(lignes.map((l) => l.achat)), ecart: r3(lignes.reduce((s, l) => s + l.ecart, 0)), douaneValeurTnd: r3(lignes.reduce((s, l) => s + l.douane.valeurTnd, 0)), ...(parUnite ? { parUnite } : {}) };
}

/** Écart d'une ligne quand les unités diffèrent : par unité (achat − vente), les unités à zéro omises. */
export function ecartsUnites(l: Pick<LigneRecapSociete, "achat" | "vente">): [string, number][] {
  const q = new Map<string, number>();
  for (const [u, n] of l.achat.unites ?? []) q.set(u, r3((q.get(u) ?? 0) + n));
  for (const [u, n] of l.vente.unites ?? []) q.set(u, r3((q.get(u) ?? 0) - n));
  return [...q];
}

/** « 2025-01-02 » → « 02/01/2025 » (le format que l'Excel du cabinet reconnaît comme date). */
export function dateJourMoisAnnee(iso: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

export const COLONNES_RECAP_SOCIETE = {
  vente: { de: 1, a: 8 },
  ecart: 9,
  achat: { de: 10, a: 18 },
  douane: { de: 19, a: 23 },
};

/** Feuille du récapitulatif pour l'Excel et le PDF : en-têtes, une ligne par mouvement, ligne de totaux ; les groupes VENTE, ACHAT (et DOUANE si elle est affichée) sont posés au-dessus des colonnes. */
export function feuilleRecapSociete(recap: RecapSociete, options: { douane?: boolean } = {}): PdfSheet {
  const q = recap.unite ? ` (${recap.unite})` : "";
  const douane = options.douane === true;
  const mt = recap.monnaie ?? "TND";
  const entetes = ["N°", "Date", "N° facture", "Nature", "Client", `Quantité${q}`, "En devise", "Devise", `MT ${mt}`, `Écart${q}`, "Date", "N° facture", "Nature", "Fournisseur", `Quantité${q}`, "En devise", "Devise", "Cours", `MT ${mt}`, ...(douane ? ["N° déclaration", "Date", "Type", "Taux de change", "Valeur (TND)"] : [])];
  const nombre = (n: number): PdfCell => n;
  const t = recap.totaux;
  // Unités différentes : chaque marchandise dit la sienne et le total est donné unité par unité.
  const avecUnite = (texte: string, c: CoteRecap) => (t.parUnite && c.unites?.length ? `${texte} (${c.unites.map(([u]) => u).join(", ")})` : texte);
  const lignes = recap.lignes.map((l): PdfCell[] => [
    l.rang,
    dateJourMoisAnnee(l.vente.date), l.vente.numFacture, l.vente.present ? avecUnite(l.vente.nature || l.nature, l.vente) : "", l.vente.tiers, l.vente.present ? nombre(l.vente.quantite) : "", l.vente.present ? nombre(l.vente.enDevise) : "", l.vente.devise, l.vente.present && !sansCoursTnd(l.vente) ? nombre(l.vente.mtTnd) : "",
    nombre(l.ecart),
    dateJourMoisAnnee(l.achat.date), l.achat.numFacture, l.achat.present ? avecUnite(l.achat.nature || l.nature, l.achat) : "", l.achat.tiers, l.achat.present ? nombre(l.achat.quantite) : "", l.achat.present ? nombre(l.achat.enDevise) : "", l.achat.devise, l.achat.cours ? nombre(l.achat.cours) : "", l.achat.present && !sansCoursTnd(l.achat) ? nombre(l.achat.mtTnd) : "",
    ...(douane ? [l.douane.numDeclaration, dateJourMoisAnnee(l.douane.date), l.douane.type, l.douane.tauxChange ? nombre(l.douane.tauxChange) : "", l.douane.valeurTnd ? nombre(l.douane.valeurTnd) : ""] : []),
  ]);
  const pied: PdfCell[] = ["", "", "", "TOTAL", "", t.parUnite ? "" : nombre(t.vente.quantite), t.vente.enDevise === null ? "" : nombre(t.vente.enDevise), "", nombre(t.vente.mtTnd), t.parUnite ? "" : nombre(t.ecart), "", "", "", "", t.parUnite ? "" : nombre(t.achat.quantite), t.achat.enDevise === null ? "" : nombre(t.achat.enDevise), "", "", nombre(t.achat.mtTnd), ...(douane ? ["", "", "", "", t.douaneValeurTnd ? nombre(t.douaneValeurTnd) : ""] : [])];
  const piedsUnite = (t.parUnite ?? []).map((u): PdfCell[] => {
    const r: PdfCell[] = entetes.map(() => "");
    r[3] = `TOTAL ${u.unite}`;
    r[5] = nombre(u.vente);
    r[9] = nombre(u.ecart);
    r[14] = nombre(u.achat);
    return r;
  });
  return {
    name: "Récapitulatif",
    headerRow: true,
    rows: [entetes, ...lignes, pied, ...piedsUnite],
    totalRows: 1 + piedsUnite.length,
    groupes: [
      { titre: "VENTE", de: COLONNES_RECAP_SOCIETE.vente.de, a: COLONNES_RECAP_SOCIETE.vente.a },
      { titre: "ACHAT", de: COLONNES_RECAP_SOCIETE.achat.de, a: COLONNES_RECAP_SOCIETE.achat.a },
      ...(douane ? [{ titre: "DOUANE", de: COLONNES_RECAP_SOCIETE.douane.de, a: COLONNES_RECAP_SOCIETE.douane.a }] : []),
    ],
  };
}
