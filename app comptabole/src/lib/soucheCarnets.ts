import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import { joursDepuis, SEUIL_ATTENTE_JOURS, totauxParDevise, type TotauxDevise } from "@/lib/soucheCheques/model";
import type { SyntheseSouche } from "@/store/soucheCheques";
import type { CollecteLigne, SoucheCheque, SoucheChequeDevise } from "@/types";

/*
 * Souche de chèques, « les carnets » (docs/souche-carnets.md) : un carnet par banque, chaque chèque est un talon dans l'ordre des n°,
 * avec son tampon. Règles pures, sans React ; les totaux par devise viennent de src/lib/soucheCheques/model.ts.
 */

export const SANS_BANQUE = "Sans banque";

/** Un chèque émis et toujours pas débité au-delà du seuil (30 jours). */
export function enAttente(c: Pick<SoucheCheque, "debite" | "dateEmission">): boolean {
  return !c.debite && (joursDepuis(c.dateEmission) ?? 0) > SEUIL_ATTENTE_JOURS;
}

export type TonTampon = "vert" | "ambre" | "rouge";

/** Un talon vierge : créé par « Ajouter des n° de chèque », pas encore rempli (ni bénéficiaire ni montant). Il n'est pas « à débiter ». */
export function vierge(c: Pick<SoucheCheque, "debite" | "beneficiaire" | "montant">): boolean {
  return !c.debite && !c.beneficiaire.trim() && !c.montant;
}

/** Le tampon d'un talon : « Débité le 03/11 », « À débiter » ou « À débiter, 39 j » au-delà du seuil. */
export function tampon(c: Pick<SoucheCheque, "debite" | "dateEmission" | "dateDebit">): { ton: TonTampon; texte: string } {
  if (c.debite) {
    const m = c.dateDebit ? /^\d{4}-(\d{2})-(\d{2})/.exec(c.dateDebit) : null;
    return { ton: "vert", texte: m ? `Débité le ${m[2]}/${m[1]}` : "Débité" };
  }
  if (enAttente(c)) return { ton: "rouge", texte: `À débiter, ${joursDepuis(c.dateEmission)} j` };
  return { ton: "ambre", texte: "À débiter" };
}

const comparerNumeros = (a: string, b: string) => a.localeCompare(b, "fr", { numeric: true });

export interface Carnet {
  banque: string;
  cheques: SoucheCheque[];
  premier: string;
  dernier: string;
  /** Ce qui reste à débiter, par devise (jamais de somme entre devises). */
  restes: TotauxDevise[];
}

/** Un carnet par banque (ordre alphabétique, « Sans banque » à la fin), les chèques dans l'ordre des n°. */
export function carnets(list: SoucheCheque[]): Carnet[] {
  const parBanque = new Map<string, SoucheCheque[]>();
  for (const c of list) {
    const b = c.banque.trim() || SANS_BANQUE;
    parBanque.set(b, [...(parBanque.get(b) ?? []), c]);
  }
  return [...parBanque.entries()]
    .sort(([a], [b]) => (a === SANS_BANQUE ? 1 : b === SANS_BANQUE ? -1 : a.localeCompare(b, "fr")))
    .map(([banque, cheques]) => {
      const tries = [...cheques].sort((x, y) => comparerNumeros(x.numCheque, y.numCheque));
      const nums = tries.map((c) => c.numCheque).filter(Boolean);
      return {
        banque,
        cheques: tries,
        premier: nums[0] ?? "",
        dernier: nums[nums.length - 1] ?? "",
        restes: totauxParDevise(tries.filter((c) => !c.debite)).filter((t) => t.restant > 0.0005),
      };
    });
}

export type FiltreSouche = "adebiter" | "debites" | "attente" | "aremplir" | null;
export interface FiltresSouche {
  q: string;
  banque: string | null;
  filtre: FiltreSouche;
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Ce chèque reste-t-il affiché avec ces filtres ? */
export function garde(c: SoucheCheque, f: FiltresSouche): boolean {
  if (f.banque && (c.banque.trim() || SANS_BANQUE) !== f.banque) return false;
  if (f.filtre === "adebiter" && (c.debite || vierge(c))) return false;
  if (f.filtre === "aremplir" && !vierge(c)) return false;
  if (f.filtre === "debites" && !c.debite) return false;
  if (f.filtre === "attente" && !enAttente(c)) return false;
  const q = sansAccents(f.q.trim());
  return !q || sansAccents(`${c.banque} ${c.numCheque} ${c.beneficiaire} ${c.motif}`).includes(q);
}

/** Les totaux de l'en-tête : chèques à débiter, reste par devise, chèques en attente. */
export function compteurs(list: SoucheCheque[]) {
  const aDebiter = list.filter((c) => !c.debite && !vierge(c));
  return {
    aDebiter: aDebiter.length,
    debites: list.filter((c) => c.debite).length,
    aRemplir: list.filter(vierge).length,
    restes: totauxParDevise(aDebiter).filter((t) => t.restant > 0.0005),
    attente: list.filter(enAttente).length,
  };
}

/** Banques déjà connues de la souche, pour la saisie (suggestions) et le filtre. */
export const banquesDe = (list: SoucheCheque[]) => [...new Set(list.map((c) => c.banque.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));

/** Le même n° existe-t-il déjà pour cette banque (le serveur refuse le doublon) ? */
export function doublon(list: SoucheCheque[], banque: string, num: string, sauf?: string): boolean {
  const b = banque.trim().toLowerCase();
  const n = num.trim();
  return Boolean(n) && list.some((c) => c.id !== sauf && c.banque.trim().toLowerCase() === b && c.numCheque === n);
}

/* ---------------------------------------------------------------- Entrée du module : une ligne par société */

export interface LigneSocieteSouche {
  nb: number;
  aDebiter: number;
  attente: number;
  restes: { devise: SoucheChequeDevise; reste: number }[];
}

/** La synthèse serveur (une ligne par société et par devise), regroupée par société. */
export function parSociete(synthese: SyntheseSouche[]): Record<string, LigneSocieteSouche> {
  const out: Record<string, LigneSocieteSouche> = {};
  for (const r of synthese) {
    const l = (out[r.societeId] ??= { nb: 0, aDebiter: 0, attente: 0, restes: [] });
    l.nb += r.nb;
    l.aDebiter += r.aDebiter;
    l.attente += r.attente;
    if (r.reste > 0.0005) l.restes.push({ devise: r.devise, reste: r.reste });
  }
  for (const l of Object.values(out)) l.restes.sort((a, b) => ["TND", "EUR", "USD"].indexOf(a.devise) - ["TND", "EUR", "USD"].indexOf(b.devise));
  return out;
}

/* ---------------------------------------------------------------- Côté client : « Ma souche » */

/** Un talon de la souche remplie par le client (une ligne du tableau « souche_cheques » de la collecte). */
export interface Talon {
  /** Id serveur ; absent pour un talon ajouté et pas encore enregistré. */
  id?: string;
  /** Clé locale stable (React), égale à l'id quand il existe. */
  cle: string;
  /** Envoyée au cabinet ligne par ligne : figée, elle repart telle qu'enregistrée. */
  envoyeeLe: string | null;
  num: string;
  banque: string;
  date: string;
  beneficiaire: string;
  motif: string;
  /** Saisi comme du texte (« 1 250,500 »), enregistré comme un nombre. */
  montant: string;
  observations: string;
  /** Données d'origine, pour renvoyer une ligne figée telle quelle. */
  donnees: Record<string, unknown>;
}

const texte = (v: unknown) => (v == null ? "" : String(v));

export function talonDepuis(l: CollecteLigne): Talon {
  const d = l.data;
  const m = d.montant;
  return {
    id: l.id,
    cle: l.id,
    envoyeeLe: l.envoyeeLe ?? null,
    num: texte(d.num_cheque),
    banque: texte(d.banque),
    date: texte(d.date).slice(0, 10),
    beneficiaire: texte(d.beneficiaire),
    motif: texte(d.motif),
    montant: typeof m === "number" ? montantSaisi(m) : texte(m),
    observations: texte(d.observations),
    donnees: d,
  };
}

const nfSaisie = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const montantSaisi = (n: number) => nfSaisie.format(n);

/** Montant lu dans la saisie ; null si vide ou illisible. */
export function montantDe(t: Talon): number | null {
  if (!t.montant.trim()) return null;
  const n = lireMontant(t.montant);
  return n == null || !(n > 0) ? null : n;
}

/** La ligne envoyée au serveur (PUT /collectes/:id/lignes/souche_cheques). */
export function versLigne(t: Talon, ordre: number): { id?: string; data: Record<string, unknown>; ordre: number } {
  if (t.envoyeeLe) return { id: t.id, data: t.donnees, ordre };
  const m = montantDe(t);
  return {
    ...(t.id ? { id: t.id } : {}),
    ordre,
    data: {
      ...t.donnees,
      date: t.date,
      num_cheque: t.num,
      beneficiaire: t.beneficiaire.trim(),
      motif: t.motif.trim(),
      montant: m ?? (t.montant.trim() ? t.montant.trim() : ""),
      banque: t.banque.trim(),
      observations: t.observations.trim(),
    },
  };
}

/** Ce qui manque à un talon pour être complet : date, bénéficiaire, montant. */
export function manques(t: Talon): string[] {
  return [!t.date && "date", !t.beneficiaire.trim() && "bénéficiaire", montantDe(t) == null && "montant"].filter(Boolean) as string[];
}
export const complet = (t: Talon) => manques(t).length === 0;

/** Talons vides pour des n° qui ne sont pas déjà dans la souche (même banque). */
export function talonsPourPlage(existants: Talon[], numeros: string[], banque: string): Talon[] {
  const b = banque.trim();
  const deja = new Set(existants.map((t) => `${t.banque.trim().toLowerCase()}|${t.num}`));
  return numeros
    .filter((n) => !deja.has(`${b.toLowerCase()}|${n}`))
    .map((num, i) => ({ cle: `neuf-${Date.now()}-${i}`, envoyeeLe: null, num, banque: b, date: "", beneficiaire: "", motif: "", montant: "", observations: "", donnees: {} }));
}

/** Total émis de la souche (talons au montant lisible). */
export const totalTalons = (ts: Talon[]) => Math.round(ts.reduce((s, t) => s + (montantDe(t) ?? 0), 0) * 1000) / 1000;

/** Libellé d'une période (« novembre 2026 » → « Novembre 2026 »). */
export const nomPeriode = (p: string) => (p ? p.charAt(0).toUpperCase() + p.slice(1) : "Sans période");
