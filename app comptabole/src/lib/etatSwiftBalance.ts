import { round3 } from "@/lib/amount";
import type { SwiftFacture, SwiftResumeSociete, SwiftStatut, SwiftVirement } from "@/types";

/*
 * État SWIFT, « la balance » (docs/etat-swift-balance.md) : chaque virement est une jauge en devise que ses factures d'achat remplissent.
 * Les règles de calcul suivent server/routes/etatSwift.js (statutSwift) : la comparaison se fait sur l'équivalent en devise indiqué par la
 * société, à 0,001 près ; seules les factures dans la devise du virement comptent.
 */

const nf3 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Dinars au millime. */
export const tnd = (n: number) => nf3.format(n);
/** Devise au centime. */
export const enDevise = (n: number) => nf2.format(n);

/** L'état affiché : un virement pas encore envoyé est un brouillon, quel que soit son statut serveur. */
export type EtatSwift = "brouillon" | SwiftStatut;
export const etatSwift = (v: Pick<SwiftVirement, "envoye" | "statut">): EtatSwift => (v.envoye ? v.statut : "brouillon");
export const LIBELLE_ETAT: Record<EtatSwift, string> = { brouillon: "Brouillon", a_justifier: "À justifier", en_cours: "En cours", justifie: "Justifié", ecart: "Écart" };
export const TON_ETAT: Record<EtatSwift, "gris" | "ambre" | "bleu" | "vert" | "rouge"> = { brouillon: "gris", a_justifier: "ambre", en_cours: "bleu", justifie: "vert", ecart: "rouge" };

/** Le même statut que le serveur, pour une saisie pas encore enregistrée. */
export function statutLocal(equivalent: number | null, justifieDevise: number, nbFactures: number): SwiftStatut {
  if (nbFactures === 0) return "a_justifier";
  if (!(equivalent && equivalent > 0)) return "en_cours";
  const reste = round3(equivalent - justifieDevise);
  if (Math.abs(reste) < 0.0005) return "justifie";
  return reste < 0 ? "ecart" : "en_cours";
}

const memeDevise = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();

export interface Balance {
  equivalent: number | null;
  devise: string;
  /** Factures dans la devise du virement, en devise. */
  justifieDevise: number;
  /** Toutes les factures, converties au taux de chacune (information). */
  justifieTnd: number;
  /** Équivalent moins factures ; null tant que l'équivalent n'est pas indiqué. */
  reste: number | null;
  statut: SwiftStatut;
  nbFactures: number;
  /** Une facture au moins dans une autre devise que le virement : elle n'est pas comptée. */
  autreDevise: boolean;
}

/** Le calcul virement − factures, sur ce qui est enregistré ou sur une saisie en cours. */
export function balance(equivalent: number | null, devise: string, factures: Pick<SwiftFacture, "montantDevise" | "devise" | "montantTnd">[]): Balance {
  const ref = equivalent && equivalent > 0 ? equivalent : null;
  const comptees = factures.filter((f) => memeDevise(f.devise, devise));
  const justifieDevise = round3(comptees.reduce((s, f) => s + (f.montantDevise || 0), 0));
  const justifieTnd = round3(factures.reduce((s, f) => s + (f.montantTnd || 0), 0));
  return {
    equivalent: ref,
    devise: devise.trim().toUpperCase(),
    justifieDevise,
    justifieTnd,
    reste: ref === null ? null : round3(ref - justifieDevise),
    statut: statutLocal(ref, justifieDevise, factures.length),
    nbFactures: factures.length,
    autreDevise: comptees.length < factures.length,
  };
}

export const balanceDe = (v: SwiftVirement) => balance(v.equivalentDevise, v.devise || v.factures[0]?.devise || "EUR", v.factures);

/** Ce que dit la ligne d'un virement, à droite de sa jauge. */
export function texteReste(envoye: boolean, b: Balance): string {
  if (!envoye) return "pas encore envoyé";
  if (b.reste === null) return b.nbFactures ? "équivalent en devise à indiquer" : "en attente des factures";
  if (b.statut === "justifie") return `${b.nbFactures} facture${b.nbFactures > 1 ? "s" : ""}, ${enDevise(b.equivalent ?? 0)} ${b.devise}`;
  if (b.reste < 0) return `${enDevise(-b.reste)} ${b.devise} de trop`;
  return `reste ${enDevise(b.reste)} ${b.devise}`;
}

/** Les segments de la jauge : l'équivalent vaut toute la piste ; si les factures dépassent, c'est leur total qui la fixe. */
export function segmentsJauge(b: Balance, factures: Pick<SwiftFacture, "montantDevise" | "devise">[]) {
  if (b.equivalent === null) return null;
  const base = Math.max(b.equivalent, b.justifieDevise) || 1;
  return {
    piste: (b.equivalent / base) * 100,
    segments: factures.filter((f) => memeDevise(f.devise, b.devise) && f.montantDevise > 0).map((f) => (f.montantDevise / base) * 100),
    borne: b.statut === "ecart" ? (b.equivalent / base) * 100 : null,
  };
}

/* ---------------------------------------------------------------- Les filtres de l'en-tête */
export type FiltreSwift = "attente" | "en_cours" | "justifie";
/** « Attendent un geste » : à envoyer (brouillon), sans facture, ou dépassé. */
const ATTENTE: EtatSwift[] = ["brouillon", "a_justifier", "ecart"];
export const dansFiltre = (v: SwiftVirement, f: FiltreSwift | null) => !f || (f === "attente" ? ATTENTE.includes(etatSwift(v)) : etatSwift(v) === f);

export function comptesSwift(vs: SwiftVirement[]) {
  const c = { attente: 0, en_cours: 0, justifie: 0, montant: 0 };
  for (const v of vs) {
    const e = etatSwift(v);
    if (ATTENTE.includes(e)) c.attente++;
    else if (e === "en_cours") c.en_cours++;
    else if (e === "justifie") c.justifie++;
    c.montant += v.montant;
  }
  c.montant = round3(c.montant);
  return c;
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
/** Recherche sur le libellé, la banque, et les n° et fournisseurs des factures. */
export function chercheSwift(v: SwiftVirement, q: string): boolean {
  const t = sansAccents(q.trim());
  if (!t) return true;
  return sansAccents(`${v.libelle} ${v.banque} ${v.factures.map((f) => `${f.numFacture} ${f.fournisseur ?? ""}`).join(" ")}`).includes(t);
}

/* ---------------------------------------------------------------- La saisie des factures */
export interface LigneFacture extends SwiftFacture {
  cle: string;
  /** Montant en TND saisi à la main (la banque applique son propre taux) : on ne le recalcule plus. */
  tndManuel: boolean;
}

let compteur = 0;
/** L'horodatage évite une collision avec les clés d'un brouillon repris après rechargement. */
export const nouvelleCle = () => `l${++compteur}-${Date.now().toString(36)}`;

export const lignesDe = (factures: SwiftFacture[]): LigneFacture[] =>
  factures.map((f) => ({ ...f, cle: nouvelleCle(), tndManuel: Math.abs(f.montantTnd - round3(f.montantDevise * f.taux)) >= 0.0005 }));

export const ligneVide = (devise: string): LigneFacture => ({ cle: nouvelleCle(), numFacture: "", fournisseur: "", montantDevise: 0, devise, taux: 0, montantTnd: 0, tndManuel: false });

/** Une ligne modifiée : le montant en dinars suit montant × taux, sauf s'il a été saisi à la main. */
export function majLigne(l: LigneFacture, patch: Partial<LigneFacture>): LigneFacture {
  const suivante = { ...l, ...patch };
  if (!suivante.tndManuel && ("montantDevise" in patch || "taux" in patch)) suivante.montantTnd = round3(suivante.montantDevise * suivante.taux);
  return suivante;
}

/** Ce qui part au serveur : sans les clés locales, n° nettoyés. */
export const facturesAEnvoyer = (lignes: LigneFacture[]): SwiftFacture[] =>
  lignes.map(({ cle: _cle, tndManuel: _manuel, ...f }) => ({ ...f, numFacture: f.numFacture.trim(), fournisseur: (f.fournisseur ?? "").trim() }));

/** Devises proposées : l'euro et le dollar ; une autre déjà enregistrée reste choisie. */
export function devisesProposees(courante: string): string[] {
  const c = courante.trim().toUpperCase();
  return c && c !== "EUR" && c !== "USD" ? ["EUR", "USD", c] : ["EUR", "USD"];
}

/* ---------------------------------------------------------------- L'entrée du module */
export type EtatSocieteSwift = "a_justifier" | "en_cours" | "justifie" | "aucun";
/** Le plus urgent des virements d'une société l'emporte : à justifier, puis en cours, puis justifié. */
export function etatSocieteSwift(r: SwiftResumeSociete | undefined): EtatSocieteSwift {
  if (!r || r.virements === 0) return "aucun";
  if (r.aJustifier > 0) return "a_justifier";
  if (r.enCours > 0) return "en_cours";
  return "justifie";
}
