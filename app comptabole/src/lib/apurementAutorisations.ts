/**
 * Apurement TVA, « les autorisations » (docs/apurement-autorisations.md) : règles pures de la page.
 * Une chemise par autorisation, ses bons de commande (BC) en intercalaires, les factures du trimestre dessous ; « À affecter » d'abord.
 * L'état d'une facture vient des contrôles du serveur (server/apurement/controls.js), jamais recalculé ici.
 * Montants en millimes (chaînes) : additions en BigInt.
 */
import type {
  ApurementControl,
  ApurementPlafonds,
  ApurementRecord,
  ApurementSummary,
  DeclarationStatut,
  DepotStatut,
  Quarter,
} from "@/types/apurement";
import { parCodeClient } from "@/lib/societes/ordre";

export const TRIMESTRES: Quarter[] = ["T1", "T2", "T3", "T4"];
export const MOIS_TRIMESTRE: Record<Quarter, string> = {
  T1: "janvier à mars",
  T2: "avril à juin",
  T3: "juillet à septembre",
  T4: "octobre à décembre",
};

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Trimestre d'une date AAAA-MM-JJ (le trimestre en cours par défaut). */
export function trimestreDe(jour: string): { annee: number; trimestre: Quarter } {
  return { annee: Number(jour.slice(0, 4)), trimestre: `T${Math.ceil(Number(jour.slice(5, 7)) / 3)}` as Quarter };
}

/** 1234567 millimes → « 1 234,567 » (sans devise ; signe moins typographique). */
export function montant(millimes: string | null | undefined): string {
  if (millimes == null || millimes === "") return "–";
  const n = BigInt(millimes);
  const abs = n < 0n ? -n : n;
  const entier = (abs / 1000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${n < 0n ? "−" : ""}${entier},${String(abs % 1000n).padStart(3, "0")}`;
}

export const somme = (valeurs: (string | null | undefined)[]) => valeurs.reduce((s, v) => s + BigInt(v || "0"), 0n).toString();

/** AAAA-MM-JJ → JJ/MM/AAAA. */
export const jour = (d?: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "");

/** La date d'une facture telle qu'on la connaît. */
export function dateFacture(f: ApurementRecord): string {
  if (f.datePrecision === "day" && f.dateFacture) return jour(f.dateFacture);
  if (f.dateBrute) return `mois ${f.dateBrute}, jour inconnu`;
  return "date inconnue";
}

export type EtatFacture = "corriger" | "revoir" | "prete";
export const ETATS: Record<EtatFacture, { libelle: string; ton: string }> = {
  corriger: { libelle: "À corriger", ton: "is-rouge" },
  revoir: { libelle: "À faire revoir", ton: "is-ambre" },
  prete: { libelle: "Prête", ton: "is-vert" },
};

/** Un blocage → à corriger ; un avertissement pas encore revu → à faire revoir ; sinon prête. */
export function etatFacture(controles: ApurementControl[]): EtatFacture {
  if (controles.some((c) => c.severity === "blocage")) return "corriger";
  if (controles.some((c) => !c.ack)) return "revoir";
  return "prete";
}

/** Ordre de présentation des gestes : ce qui débloque le plus d'abord. */
const ORDRE = [
  "BC_MANQUANT",
  "DATE_INCOMPLETE",
  "IDENTITE_NON_VERIFIEE",
  "DATE_BC_MANQUANTE",
  "HORS_PERIODE",
  "PIECE_MANQUANTE",
  "PIECE_BC_MANQUANTE",
  "PIECE_AUTORISATION_MANQUANTE",
  "ECART_STOCK",
  "PLAFOND_BC",
  "PLAFOND_AUTORISATION_HT",
  "PLAFOND_AUTORISATION_TVA",
  "AUTORISATION_ANNULEE",
];
const rang = (c: ApurementControl) => (c.severity === "blocage" ? 0 : c.ack ? 2 : 1) * 100 + (ORDRE.indexOf(c.code) + 1 || 99);

export function controlesParFacture(controles: ApurementControl[]): Map<string, ApurementControl[]> {
  const m = new Map<string, ApurementControl[]>();
  for (const c of controles) m.set(c.factureId, [...(m.get(c.factureId) ?? []), c]);
  for (const cs of m.values()) cs.sort((a, b) => rang(a) - rang(b));
  return m;
}

export type FactureVue = {
  f: ApurementRecord;
  fournisseur?: ApurementRecord;
  bc?: ApurementRecord;
  controles: ApurementControl[];
  etat: EtatFacture;
};

export type Refs = Record<"autorisations" | "fournisseurs" | "bcs", ApurementRecord[]>;

export function vues(factures: ApurementRecord[], refs: Refs, controles: ApurementControl[]): FactureVue[] {
  const parId = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));
  const fs = parId(refs.fournisseurs);
  const bcs = parId(refs.bcs);
  const cs = controlesParFacture(controles);
  return factures.map((f) => {
    const c = cs.get(f.id) ?? [];
    return { f, fournisseur: f.fournisseurId ? fs.get(f.fournisseurId) : undefined, bc: f.bcId ? bcs.get(f.bcId) : undefined, controles: c, etat: etatFacture(c) };
  });
}

export type FiltreEtat = EtatFacture | null;

/** Recherche (n° de facture, fournisseur, BC, autorisation ; sans accents) et filtre d'état. */
export function garde(v: FactureVue, q: string, filtre: FiltreEtat, autorisations: Map<string, ApurementRecord>): boolean {
  if (filtre && v.etat !== filtre) return false;
  const t = sansAccents(q.trim());
  if (!t) return true;
  const aut = v.bc?.autorisationId ? autorisations.get(v.bc.autorisationId)?.numero : "";
  return sansAccents(`${v.f.numeroFacture ?? ""} ${v.fournisseur?.raisonSociale ?? ""} ${v.bc?.numero ?? ""} ${aut ?? ""}`).includes(t);
}

/** Part du plafond consommée, en % entier (plafond absent ou nul → null). */
export function pourcentage(consomme: string | undefined, plafond: string | null | undefined): number | null {
  if (!plafond || BigInt(plafond) <= 0n) return null;
  return Number((BigInt(consomme || "0") * 100n) / BigInt(plafond));
}
export const SEUIL_HAUT = 90;

export type Intercalaire = { bc: ApurementRecord; fournisseur?: ApurementRecord; factures: FactureVue[] };
export type Chemise = {
  autorisation: ApurementRecord;
  intercalaires: Intercalaire[];
  /** BC de l'autorisation sans facture ce trimestre (repliés en une ligne). */
  bcsSansFacture: ApurementRecord[];
  consommeHt?: string;
  pctHt: number | null;
  pctTva: number | null;
};

const parNumero = (a: { numero?: string }, b: { numero?: string }) => (a.numero ?? "").localeCompare(b.numero ?? "", "fr", { numeric: true });
const parFacture = (a: FactureVue, b: FactureVue) =>
  (a.f.dateFacture ?? a.f.dateBrute ?? "").localeCompare(b.f.dateFacture ?? b.f.dateBrute ?? "") || (a.f.numeroFacture ?? "").localeCompare(b.f.numeroFacture ?? "", "fr", { numeric: true });

/**
 * La table : « À affecter » (factures sans BC), puis une chemise par autorisation. Une autorisation apparaît si elle a des factures
 * ce trimestre, ou si elle est en cours (ni fermée ni annulée) quand rien n'est filtré. Les BC sans facture du trimestre sont comptés.
 * Un BC dont l'autorisation est introuvable reste visible sous « Autorisation inconnue ».
 */
export function table(visibles: FactureVue[], refs: Refs, plafonds: ApurementPlafonds | null, filtrant: boolean): { aAffecter: FactureVue[]; chemises: Chemise[] } {
  const aAffecter = visibles.filter((v) => !v.f.bcId).sort(parFacture);
  const parBc = new Map<string, FactureVue[]>();
  for (const v of visibles) if (v.f.bcId) parBc.set(v.f.bcId, [...(parBc.get(v.f.bcId) ?? []), v]);
  const fs = new Map(refs.fournisseurs.map((x) => [x.id, x]));
  const connues = new Set(refs.autorisations.map((a) => a.id));
  const orphelins = refs.bcs.filter((b) => !b.autorisationId || !connues.has(b.autorisationId));
  const autorisations = [...refs.autorisations].sort(parNumero);
  if (orphelins.length) autorisations.push({ id: "", societeId: "", version: 0, numero: "Autorisation inconnue" });
  const chemises: Chemise[] = [];
  for (const a of autorisations) {
    const bcs = (a.id ? refs.bcs.filter((b) => b.autorisationId === a.id) : orphelins).sort(parNumero);
    const intercalaires = bcs
      .filter((b) => parBc.has(b.id))
      .map((b) => ({ bc: b, fournisseur: b.fournisseurId ? fs.get(b.fournisseurId) : undefined, factures: (parBc.get(b.id) ?? []).sort(parFacture) }));
    const enCours = a.statutInterne !== "fermee" && a.statutInterne !== "annulee";
    if (!intercalaires.length && (filtrant || !enCours || !a.id)) continue;
    const c = a.id ? plafonds?.autorisations[a.id] : undefined;
    chemises.push({
      autorisation: a,
      intercalaires,
      bcsSansFacture: bcs.filter((b) => !parBc.has(b.id)),
      consommeHt: c?.ht,
      pctHt: pourcentage(c?.ht, a.plafondHtMillimes),
      pctTva: pourcentage(c?.tva, a.plafondTvaMillimes),
    });
  }
  return { aAffecter, chemises };
}

export function compteurs(toutes: FactureVue[]) {
  return {
    factures: toutes.length,
    ht: somme(toutes.map((v) => v.f.montantHtMillimes)),
    tva: somme(toutes.map((v) => v.f.tvaSuspendueMillimes)),
    corriger: toutes.filter((v) => v.etat === "corriger").length,
    revoir: toutes.filter((v) => v.etat === "revoir").length,
    pretes: toutes.filter((v) => v.etat === "prete").length,
  };
}

/** BC qu'on propose pour rattacher une facture : ceux de son fournisseur, les plus récents d'abord. */
export function bcsPourFacture(f: ApurementRecord, bcs: ApurementRecord[]): ApurementRecord[] {
  return bcs.filter((b) => b.fournisseurId === f.fournisseurId).sort((a, b) => (b.dateBc ?? "").localeCompare(a.dateBc ?? "") || parNumero(a, b));
}

/** Bornes d'un mois connu (« MM/AAAA ») pour compléter le jour. */
export function bornesMois(dateBrute?: string): { min?: string; max?: string } {
  const m = /^(\d{2})\/(\d{4})$/.exec(dateBrute ?? "");
  if (!m) return {};
  const fin = new Date(Number(m[2]), Number(m[1]), 0).getDate();
  return { min: `${m[2]}-${m[1]}-01`, max: `${m[2]}-${m[1]}-${String(fin).padStart(2, "0")}` };
}

/* ------------------------------------------------------------ Déclaration */
export type EtatDeclaration = { libelle: string; ton: string };

/** Où en est la déclaration du trimestre, en toutes lettres. */
export function etatDeclaration(statut: DeclarationStatut | null | undefined, depot?: DepotStatut | string | null): EtatDeclaration {
  if (depot === "accepte") return { libelle: "Dépôt accepté", ton: "is-vert" };
  if (depot === "rejete") return { libelle: "Dépôt rejeté", ton: "is-rouge" };
  if (depot === "depose") return { libelle: "Déposée, réponse attendue", ton: "is-bleu" };
  if (statut === "valide") return { libelle: "Validée, à déposer", ton: "is-vert" };
  if (statut === "pret_a_valider") return { libelle: "À valider par le responsable", ton: "is-bleu" };
  if (statut === "brouillon") return { libelle: "Brouillon", ton: "is-gris" };
  return { libelle: "Pas encore préparée", ton: "is-gris" };
}

/* ------------------------------------------------------------ Entrée du module */
export type GroupeSocietes = { cle: "agir" | "suivre" | "sans"; titre: string; lignes: ApurementSummary[] };

/**
 * Les sociétés du trimestre : « À reprendre » (factures sans BC ou déclaration pas encore validée), « Déclaration en cours de dépôt
 * ou close », « Sans facture ce trimestre ».
 */
export function groupesSocietes(lignes: ApurementSummary[]): GroupeSocietes[] {
  const agir: ApurementSummary[] = [];
  const suivre: ApurementSummary[] = [];
  const sans: ApurementSummary[] = [];
  for (const l of lignes) {
    if (!l.factures && !l.declaration) sans.push(l);
    else if ((l.sansBc ?? 0) > 0 || l.declaration !== "valide" || l.depot === "rejete") agir.push(l);
    else suivre.push(l);
  }
  agir.sort((a, b) => (b.sansBc ?? 0) - (a.sansBc ?? 0) || parCodeClient(a, b));
  return [
    { cle: "agir", titre: "À reprendre", lignes: agir },
    { cle: "suivre", titre: "Déclaration validée", lignes: suivre },
    { cle: "sans", titre: "Sans facture ce trimestre", lignes: sans },
  ];
}
