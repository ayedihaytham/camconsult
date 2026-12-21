import { validerMatriculeFiscal } from "../../shared/mf.js";
import { estEnRetard } from "@/lib/facturation";
import type { Facture, FactureCabinet, FactureEinvoice, Societe } from "@/types";

/*
 * Facturation, « le carnet à souches » (docs/facturation-carnet.md) : règles pures de l'écran. Une souche par facture, rangée par mois
 * d'émission dans l'ordre des n° ; le prochain geste de la facture électronique ; les filtres de l'en-tête.
 */

export type EtapeEi = "prete" | "signee" | "deposee" | "validee";
export const ETAPES_EI: { cle: EtapeEi; libelle: string }[] = [
  { cle: "prete", libelle: "Préparée" },
  { cle: "signee", libelle: "Signée" },
  { cle: "deposee", libelle: "Déposée" },
  { cle: "validee", libelle: "Validée" },
];
const RANG: Record<FactureEinvoice["statut"], number> = { prete: 0, signee: 1, deposee: 2, validee: 3, rejetee: 2 };

/** Rang atteint dans la chaîne (−1 : pas préparée) ; une facture rejetée s'arrête au dépôt. */
export const rangEi = (f: Pick<Facture, "einvoice">) => (f.einvoice ? RANG[f.einvoice.statut] : -1);

export type GesteEi = "preparer" | "signer" | "deposer" | "actualiser" | "rouvrir";
export const LIBELLE_GESTE: Record<GesteEi, string> = {
  preparer: "Préparer",
  signer: "Signer",
  deposer: "Déposer chez TTN",
  actualiser: "Actualiser",
  rouvrir: "Rouvrir pour corriger",
};

/** Le prochain geste de la chaîne électronique ; null quand elle est validée ou que la facture est annulée. */
export function gesteEi(f: Pick<Facture, "statut" | "einvoice">): GesteEi | null {
  if (f.statut === "annulee") return null;
  const s = f.einvoice?.statut;
  if (!s) return "preparer";
  if (s === "prete") return "signer";
  if (s === "signee") return "deposer";
  if (s === "deposee") return "actualiser";
  if (s === "rejetee") return "rouvrir";
  return null;
}

/** Modifiable tant qu'elle est émise (ni payée ni annulée) et que son message n'est ni signé ni déposé. */
export const modifiable = (f: Pick<Facture, "statut" | "einvoice">) => f.statut === "emise" && (!f.einvoice || f.einvoice.statut === "prete");

export type FiltreCarnet = "signer" | "deposer" | "rejetees" | "retard";

/** Une facture répond-elle au filtre de l'en-tête ? */
export function garde(f: Facture, filtre: FiltreCarnet | null, jour?: string): boolean {
  if (!filtre) return true;
  const g = gesteEi(f);
  if (filtre === "signer") return g === "preparer" || g === "signer";
  if (filtre === "deposer") return g === "deposer";
  if (filtre === "rejetees") return g === "rouvrir";
  return estEnRetard(f, jour);
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");

/** Recherche : n°, client, matricule fiscal ou désignation d'une ligne, sans tenir compte des accents. */
export function cherche(f: Facture, q: string): boolean {
  const t = sansAccents(q.trim());
  if (!t) return true;
  return sansAccents(`${f.numero} ${f.societeNom} ${f.clientTva} ${f.lignes.map((l) => l.description).join(" ")}`).includes(t);
}

export interface CompteursCarnet {
  signer: number;
  deposer: number;
  rejetees: number;
  retard: number;
  /** Net à payer des factures émises et pas encore payées. */
  aEncaisser: number;
}

export function compteurs(factures: Facture[], jour?: string): CompteursCarnet {
  const r: CompteursCarnet = { signer: 0, deposer: 0, rejetees: 0, retard: 0, aEncaisser: 0 };
  for (const f of factures) {
    if (garde(f, "signer")) r.signer++;
    if (garde(f, "deposer")) r.deposer++;
    if (garde(f, "rejetees")) r.rejetees++;
    if (estEnRetard(f, jour)) r.retard++;
    if (f.statut === "emise") r.aEncaisser += f.netAPayer;
  }
  r.aEncaisser = Math.round(r.aEncaisser * 1000) / 1000;
  return r;
}

export interface MoisCarnet {
  mois: string;
  factures: Facture[];
  /** Net à payer du mois, factures annulées exclues. */
  total: number;
}

/** Les souches par mois d'émission, le plus récent d'abord, et dans un mois les n° en ordre croissant (21/12/2026). */
export function parMois(factures: Facture[]): MoisCarnet[] {
  const par = new Map<string, Facture[]>();
  for (const f of factures) {
    const m = f.dateEmission.slice(0, 7);
    par.set(m, [...(par.get(m) ?? []), f]);
  }
  return [...par.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([mois, fs]) => ({
      mois,
      factures: fs.sort((a, b) => a.numero.localeCompare(b.numero, "fr", { numeric: true })),
      total: Math.round(fs.filter((f) => f.statut !== "annulee").reduce((t, f) => t + f.netAPayer, 0) * 1000) / 1000,
    }));
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** « décembre 2026 » à partir de « 2026-12 ». */
export const nomMois = (m: string) => `${MOIS[Number(m.slice(5, 7)) - 1] ?? m} ${m.slice(0, 4)}`;

/** La souche montre le n° dans son année : « 0045 » pour « 2026-0045 ». */
export const numeroCourt = (numero: string) => numero.replace(/^\d{4}-/, "");

/** Ce qu'il manque à une société cliente pour que sa facture devienne une facture électronique (matricule fiscal et adresse structurée). */
export function manquesClientEinvoice(s: Pick<Societe, "tva" | "adresseRue" | "ville" | "codePostal">): string[] {
  const manque: string[] = [];
  if (!validerMatriculeFiscal(s.tva ?? "").ok) manque.push("matricule fiscal valide");
  if (!(s.adresseRue ?? "").trim() || !(s.ville ?? "").trim() || !(s.codePostal ?? "").trim()) manque.push("adresse (rue, ville, code postal)");
  return manque;
}

/** Adresse imprimée en une ligne, composée de l'adresse structurée du cabinet (sinon l'ancienne ligne libre). */
export const composerAdresse = (v: Pick<FactureCabinet, "rue" | "ville" | "codePostal" | "adresse">) =>
  [v.rue?.trim(), [v.codePostal?.trim(), v.ville?.trim()].filter(Boolean).join(" ")].filter(Boolean).join(", ") || v.adresse;

const heureTunis = (iso: string) =>
  new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Tunis" }).format(new Date(iso));

export interface EtapeChronologie {
  libelle: string;
  detail: string;
  etat: "fait" | "suivante" | "avenir" | "rejet";
}

/** Chronologie des quatre étapes de la facture électronique, avec leurs dates quand elles sont connues. */
export function chronologieEinvoice(ei: FactureEinvoice | null | undefined): EtapeChronologie[] {
  const statut = ei?.statut ?? null;
  const dates: (string | null | undefined)[] = [ei?.genereLe, ei?.signeLe, ei?.deposeLe, ei?.refTtnDate];
  const atteint = statut === null ? -1 : RANG[statut];
  return ETAPES_EI.map(({ libelle: nom }, i) => {
    if (statut === "rejetee" && i === 3) return { libelle: "Rejetée par TTN", detail: ei?.acquittements?.length ? `${ei.acquittements.length} motif(s) renvoyé(s)` : "Aucun motif détaillé", etat: "rejet" as const };
    if (i <= atteint) {
      const extra = i === 3 && ei?.refTtn ? ` — réf. ${ei.refTtn}` : "";
      return { libelle: `${nom}${i === 2 ? " chez TTN" : i === 3 ? " par TTN" : ""}${extra}`, detail: dates[i] ? heureTunis(dates[i] as string) : "Date non enregistrée", etat: "fait" as const };
    }
    const suivante = i === atteint + 1 && statut !== "rejetee";
    return { libelle: nom, detail: suivante ? "Prochaine étape" : "À venir", etat: suivante ? ("suivante" as const) : ("avenir" as const) };
  });
}
