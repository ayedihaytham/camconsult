import { coursDuMois, coursParUnite } from "@/lib/coursChange";
import { arrondi3 } from "../../shared/arrondi.js";
import { montantTndCote, type ChangeCote } from "@/lib/stockRecap";
import type { CoursChange, DeviseChange, StockLigne } from "@/types";

/**
 * Cours de change d'un mouvement de stock, côté achat et côté vente.
 *
 * Deux cours par facture : en dinars (TND pour 1 unité de la devise) et par rapport au dollar (USD pour 1 unité de la devise).
 * Ordre de choix (règle du cabinet, 23/12/2026 : chaque monnaie de calcul a SON tableau, jamais de calcul croisé entre les deux) :
 *   en dinars : 1. le cours de la facture (saisi ou lu) ; 2. sinon le taux de la douane ; 3. sinon le cours du mois du tableau
 *               « Cours de change » en dinars ; sinon aucun cours : les montants en dinars ne s'affichent pas ;
 *   en dollars : 1 pour une facture en dollars ; sinon le cours du mois du tableau en dollars ; sinon aucun cours.
 */

export type Cote = "achat" | "vente";

/** Cours qui suivent encore un repli (et qu'un changement de date, de devise ou de taux douanier peut donc mettre à jour) :
 * dès que l'utilisateur en saisit un à la main, il n'est plus remplacé. */
export interface CoursAuto {
  achat: boolean;
  vente: boolean;
  achatUsd: boolean;
  venteUsd: boolean;
}

export const coursAutoInitial = (): CoursAuto => ({ achat: true, vente: true, achatUsd: true, venteUsd: true });

const codeDevise = (devise: string) => devise.trim().toUpperCase();
const arrondi6 = (n: number) => Math.round(n * 1e6) / 1e6;

interface Tables {
  cours: CoursChange[];
  devises: DeviseChange[];
  /** Cours par rapport au dollar saisis dans « Cours de change » (USD pour 1 unité de la devise). */
  coursUsd?: CoursChange[];
}

/** Le dinar ne peut pas être une devise du tableau (c'est la monnaie de référence) : sa ligne du tableau en dollars se reconnaît à son
 * code TND ou à son libellé « Dinar(s) tunisien(s) », quel que soit le code saisi. */
const estDinar = (d: DeviseChange) => d.code === "TND" || /dinars?\s+tunisiens?/i.test(d.libelle ?? "");

/** Cours en dinars calculé depuis le tableau en dollars du mois, ou null. */
function coursTndParLeDollar(code: string, date: string | null | undefined, t: Tables): number | null {
  const tableUsd = t.coursUsd ?? [];
  let enUsd: number | null = null;
  if (code === "USD") enUsd = 1;
  else {
    const c = coursDuMois(tableUsd, code, date);
    if (c) enUsd = coursParUnite(c, t.devises);
  }
  if (!(enUsd && enUsd > 0)) return null;
  const dollarEnDinars = code === "USD" ? undefined : coursDuMois(t.cours, "USD", date);
  if (dollarEnDinars) {
    const v = enUsd * coursParUnite(dollarEnDinars, t.devises);
    return v > 0 ? arrondi6(v) : null;
  }
  for (const d of t.devises.filter(estDinar)) {
    const dinar = coursDuMois(tableUsd, d.code, date);
    const dinarEnUsd = dinar ? coursParUnite(dinar, t.devises) : 0;
    if (dinarEnUsd > 0) return arrondi6(enUsd / dinarEnUsd);
  }
  return null;
}

/** Cours en dinars de repli : taux de la douane s'il est renseigné, sinon cours du mois du tableau en dinars ; null pour le dinar
 * ou sans cours (jamais calculé depuis le tableau en dollars). */
export function coursTndDeRepli(devise: string, date: string | null | undefined, douaneTaux: number, t: Tables): { valeur: number; source: "douane" | "moyen" } | null {
  const code = codeDevise(devise);
  if (!code || code === "TND") return null;
  if (douaneTaux > 0) return { valeur: douaneTaux, source: "douane" };
  const trouve = coursDuMois(t.cours, code, date);
  return trouve ? { valeur: coursParUnite(trouve, t.devises), source: "moyen" } : null;
}

/** D'où vient le cours en dinars enregistré sur une facture (la source n'est pas conservée) : on le compare au taux de la douane, puis
 * aux cours du tableau « Cours de change » du mois ; autrement il a été lu sur la facture (ou saisi). La carte du lot n'affiche que
 * le cours de la facture. */
export function origineCours(devise: string, _date: string | null | undefined, cours: number, douaneTaux: number, t: Tables): "douane" | "tableau" | "facture" | null {
  const code = codeDevise(devise);
  if (!code || code === "TND" || !(cours > 0)) return null;
  const egal = (v: number | null | undefined) => !!v && Math.abs(v - cours) < 5e-6;
  if (egal(douaneTaux)) return "douane";
  // Un cours venu d'un tableau, quel que soit le mois, n'est pas celui de la facture.
  if (coursTndDesTableaux(code, t).some(egal)) return "tableau";
  return "facture";
}

/** Cours par rapport au dollar de repli (USD pour 1 unité de la devise) : 1 pour le dollar, sinon le cours du mois du tableau en
 * dollars ; null sans cours (jamais calculé depuis le tableau en dinars). */
export function coursUsdDeRepli(devise: string, date: string | null | undefined, t: Tables): number | null {
  const code = codeDevise(devise);
  if (!code) return null;
  // Facture en dinars : la ligne du dinar (« Dinars tunisiens ») du tableau en dollars, lue telle quelle.
  if (code === "TND") {
    for (const d of t.devises.filter(estDinar)) {
      const c = coursDuMois(t.coursUsd ?? [], d.code, date);
      if (c) return coursParUnite(c, t.devises);
    }
    return null;
  }
  if (code === "USD") return 1;
  const saisi = coursDuMois(t.coursUsd ?? [], code, date);
  return saisi ? coursParUnite(saisi, t.devises) : null;
}

/** Dates (le 15 du mois) des mois présents dans une liste de cours. */
const moisDe = (liste: CoursChange[]) => [...new Set(liste.map((c) => `${c.annee}-${String(c.mois).padStart(2, "0")}-15`))];

/** Cours en dinars qu'un tableau a pu donner à une devise, tous mois confondus : tableau en dinars, et ancien calcul croisé depuis
 * le tableau en dollars. Sert à reconnaître un cours venu d'un tableau (et non de la facture). */
function coursTndDesTableaux(code: string, t: Tables): number[] {
  const directs = t.cours.filter((c) => c.devise === code).map((c) => coursParUnite(c, t.devises));
  const croises = moisDe(t.coursUsd ?? []).map((d) => coursTndParLeDollar(code, d, t)).filter((v): v is number => v !== null);
  return [...directs, ...croises];
}

/**
 * Cours enregistrés qui ne suivent plus la règle (23/12/2026) : venus d'un tableau, mais d'un autre mois que celui de la facture (date
 * changée après coup) ou d'un calcul croisé entre les deux tableaux. Ils sont recalculés (ou effacés). Un cours égal au taux de la
 * douane ou au bon cours du mois de la facture est gardé, comme un cours qui ne vient d'aucun tableau (lu sur la facture ou saisi).
 */
export function coursPerimes(devise: string, date: string | null | undefined, coursTnd: number, coursUsd: number, douaneTaux: number, t: Tables): { tnd: boolean; usd: boolean } {
  const code = codeDevise(devise);
  if (!code || code === "TND") return { tnd: false, usd: false };
  const egal = (a: number, b: number | null | undefined) => !!b && Math.abs(a - b) < 5e-6;
  const bonTnd = coursDuMois(t.cours, code, date);
  const tnd =
    coursTnd > 0 &&
    !egal(coursTnd, douaneTaux) &&
    !(bonTnd && egal(coursTnd, coursParUnite(bonTnd, t.devises))) &&
    coursTndDesTableaux(code, t).some((v) => egal(coursTnd, v));
  let usd = false;
  if (code !== "USD" && coursUsd > 0) {
    const bonUsd = coursDuMois(t.coursUsd ?? [], code, date);
    const duTableau = (t.coursUsd ?? []).filter((c) => c.devise === code).map((c) => coursParUnite(c, t.devises));
    const dollarsEnDinars = t.cours.filter((c) => c.devise === "USD").map((c) => coursParUnite(c, t.devises)).filter((v) => v > 0);
    const croises = coursTnd > 0 ? dollarsEnDinars.map((v) => arrondi6(coursTnd / v)) : [];
    usd = !(bonUsd && egal(coursUsd, coursParUnite(bonUsd, t.devises))) && [...duTableau, ...croises].some((v) => egal(coursUsd, v));
  }
  return { tnd, usd };
}

interface AvecCours {
  achatDate: string | null;
  achatDevise: string;
  achatCours: number;
  achatCoursUsd?: number;
  achatLignes: StockLigne[];
  venteDate: string | null;
  venteDevise: string;
  venteCours: number;
  venteCoursUsd?: number;
  venteLignes: StockLigne[];
  douaneTauxChange: number;
}

const montantTnd = (montantDevise: number, cours: number) => Math.round((montantDevise || 0) * (cours || 0) * 1000) / 1000;

/** Complète le cours d'un côté (dinars puis dollar) selon l'ordre de choix ci-dessus. Un cours saisi à la main (non « automatique »)
 * n'est jamais remplacé ; un cours vide est toujours complété. Met `auto` à jour. */
export function completerCours<T extends AvecCours>(prev: T, cote: Cote, auto: CoursAuto, t: Tables): T {
  const date = cote === "achat" ? prev.achatDate : prev.venteDate;
  const devise = cote === "achat" ? prev.achatDevise : prev.venteDevise;
  const coursActuel = cote === "achat" ? prev.achatCours : prev.venteCours;
  let suite = prev;
  let coursTnd = coursActuel;
  if (!coursActuel || auto[cote]) {
    const repli = coursTndDeRepli(devise, date, prev.douaneTauxChange, t);
    // Sans cours de repli, un cours automatique s'efface (montants en dinars non affichés) : il n'est jamais pris ailleurs.
    const valeur = repli ? repli.valeur : 0;
    if (valeur !== coursActuel && (repli || auto[cote])) {
      coursTnd = valeur;
      auto[cote] = true;
      const lignes = (cote === "achat" ? prev.achatLignes : prev.venteLignes).map((l) => ({ ...l, montantTnd: montantTnd(l.montantDevise, coursTnd) }));
      suite = cote === "achat" ? { ...suite, achatCours: coursTnd, achatLignes: lignes } : { ...suite, venteCours: coursTnd, venteLignes: lignes };
    }
  }
  const cleUsd = cote === "achat" ? "achatCoursUsd" : "venteCoursUsd";
  const autoUsd = cote === "achat" ? "achatUsd" : "venteUsd";
  const usdActuel = (suite[cleUsd] as number | undefined) ?? 0;
  if (!usdActuel || auto[autoUsd]) {
    const usd = coursUsdDeRepli(devise, date, t);
    const valeurUsd = usd ?? 0;
    if (valeurUsd !== usdActuel && (usd !== null || auto[autoUsd])) {
      auto[autoUsd] = true;
      suite = { ...suite, [cleUsd]: valeurUsd };
    }
  }
  return suite;
}

/** Montant d'un côté dans la monnaie choisie : dinars (montants calculés, ou montant en devise × cours quand le montant en dinars n'est pas saisi) ou dollars (montant en devise × cours du dollar). */
export function montantCote(lignes: StockLigne[], coursUsd: number | undefined, base: "TND" | "USD", change?: ChangeCote): number {
  if (base === "TND") return montantTndCote(lignes, change);
  // Une facture en dollars vaut déjà des dollars : son cours par rapport au dollar est 1, saisi ou non.
  const cours = change?.devise?.trim().toUpperCase() === "USD" ? 1 : coursUsd || 0;
  return arrondi3(lignes.reduce((s, l) => s + (l.montantDevise || 0), 0) * cours);
}
