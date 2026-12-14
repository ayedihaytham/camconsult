import { repartitionAuto, facturesCiteesClient, type Affectation } from "@/lib/suiviDeviseBanque";
import { TOLERANCE_SOLDE } from "@/lib/suiviDeviseListe";
import type { SuiviDeviseFacture, SuiviDeviseFull, SuiviDeviseLot, SuiviDeviseLotType, SuiviDeviseMouvement, SuiviDeviseMouvementType } from "@/types";

/**
 * Suivi client devise, « le relevé » (docs/suivi-devise-releve.md) : la fiche d'un client lue comme son relevé de compte. Ce qui augmente
 * sa dette (les ventes par virement) au doit, ce qui la diminue (report, écarts des lettres de crédit, charges, avoirs, règlements) à
 * l'avoir, et le solde ligne à ligne. Rien n'est recalculé ici : les montants, écarts et restes viennent du serveur (server/mappers.js) ;
 * le relevé les range seulement, et son dernier solde est celui de la fiche.
 */

const r2 = (n: number) => Math.round(n * 100) / 100;

export type EtatSolde = "du" | "credit" | "solde";
export const etatSolde = (solde: number): EtatSolde => (solde > TOLERANCE_SOLDE ? "du" : solde < -TOLERANCE_SOLDE ? "credit" : "solde");
export const LIBELLE_SOLDE: Record<EtatSolde, string> = { du: "reste dû par le client", credit: "en faveur du client", solde: "soldée" };

export const TYPE_MOUVEMENT: Record<SuiviDeviseMouvementType, string> = { reglement: "Règlement", charge_transport: "Charge de transport", avoir: "Avoir" };
/** Le libellé court d'un mouvement dans la colonne « pièce ». */
export const PIECE_MOUVEMENT: Record<SuiviDeviseMouvementType, string> = { reglement: "Règlement", charge_transport: "Charge", avoir: "Avoir" };
export const REGIME_LOT: Record<SuiviDeviseLotType, string> = {
  aucun: "sans écart (EX WORK)",
  charges_trans_av: "écart par tonne, en charges de transport",
  avoir: "écart par facture, en avoir",
};

/** Montants d'une devise : deux décimales, trois pour le dinar. */
export function montantDevise(n: number, devise = ""): string {
  const d = devise === "TND" ? 3 : 2;
  return n.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
}

export type SorteLigne = "ouverture" | "facture" | "lot" | "mouvement";
export interface LigneReleve {
  id: string;
  sorte: SorteLigne;
  date: string | null;
  piece: string;
  libelle: string;
  /** Ce qui augmente la dette du client. */
  doit: number;
  /** Ce qui la diminue. */
  avoir: number;
  /** Solde courant après cette ligne. */
  solde: number;
  facture?: SuiviDeviseFacture;
  lot?: SuiviDeviseLot;
  mouvement?: SuiviDeviseMouvement;
}

const RANG: Record<SorteLigne, number> = { ouverture: 0, facture: 1, lot: 2, mouvement: 3 };
/** Un montant qui diminue la dette, à l'avoir ; négatif, il passe au doit. */
const cote = (n: number) => (n >= 0 ? { doit: 0, avoir: n } : { doit: -n, avoir: 0 });

/**
 * Les lignes du relevé : le report d'ouverture d'abord, puis factures par virement, écarts des lots et mouvements par date (une pièce sans
 * date en dernier). Une facture par lettre de crédit n'est pas une ligne : elle vit dans son lot, dont seul l'écart compte.
 */
export function releve(f: SuiviDeviseFull): LigneReleve[] {
  const lignes: Omit<LigneReleve, "solde">[] = [];
  const ordre = new Map<string, number>();
  if (Math.abs(f.soldeOuverture) > 0.0005 || f.note.trim())
    lignes.push({ id: "ouverture", sorte: "ouverture", date: null, piece: "Report", libelle: f.note.trim() || "Report de l'exercice précédent", ...cote(f.soldeOuverture) });
  for (const x of f.factures) {
    if (x.lotId) continue;
    ordre.set(x.id, x.ordre);
    lignes.push({ id: x.id, sorte: "facture", date: x.dateFacture, piece: x.nFacture || "Sans n°", libelle: [x.designationProduit, x.qteTonnes ? `${x.qteTonnes.toLocaleString("fr-FR")} t` : ""].filter(Boolean).join(", ") || "Vente", doit: x.montantTotal, avoir: 0, facture: x });
  }
  for (const l of f.lots) {
    const siennes = f.factures.filter((x) => x.lotId === l.id);
    const dates = siennes.map((x) => x.dateFacture).filter(Boolean) as string[];
    ordre.set(l.id, l.ordre);
    lignes.push({
      id: l.id,
      sorte: "lot",
      date: dates.sort().at(-1) ?? null,
      piece: l.libelle || "Lot sans nom",
      libelle: siennes.length ? `Écart sur ${siennes.length} facture${siennes.length > 1 ? "s" : ""} par lettre de crédit` : "Lot sans facture",
      ...cote(l.ecart),
      lot: l,
    });
  }
  for (const m of f.mouvements) {
    ordre.set(m.id, m.ordre);
    lignes.push({ id: m.id, sorte: "mouvement", date: m.date, piece: PIECE_MOUVEMENT[m.type], libelle: m.libelle || TYPE_MOUVEMENT[m.type], ...cote(m.montant), mouvement: m });
  }
  lignes.sort((a, b) => {
    if (a.sorte === "ouverture" || b.sorte === "ouverture") return RANG[a.sorte] - RANG[b.sorte];
    if (!a.date !== !b.date) return a.date ? -1 : 1;
    return String(a.date ?? "").localeCompare(String(b.date ?? "")) || RANG[a.sorte] - RANG[b.sorte] || (ordre.get(a.id) ?? 0) - (ordre.get(b.id) ?? 0);
  });
  let solde = 0;
  return lignes.map((l) => {
    solde = r2(solde + l.doit - l.avoir);
    return { ...l, solde };
  });
}

/** Le calcul du solde, terme à terme, tel que le serveur le fait. */
export function calcul(f: SuiviDeviseFull): { libelle: string; montant: number; moins: boolean }[] {
  return [
    { libelle: "Ventes par virement", montant: f.totalVentes, moins: false },
    { libelle: "Report d'ouverture", montant: f.soldeOuverture, moins: true },
    { libelle: "Écarts des lettres de crédit", montant: f.totalEcartsLots, moins: true },
    { libelle: "Charges de transport", montant: f.totalCharges, moins: true },
    { libelle: "Avoirs", montant: f.totalAvoir, moins: true },
    { libelle: "Règlements", montant: f.totalReglements, moins: true },
  ];
}

/** Ce qu'un règlement n'a pas encore réparti sur des factures. */
export const nonReparti = (m: SuiviDeviseMouvement) => (m.type === "reglement" ? r2(m.montant - m.affectations.reduce((t, a) => t + a.montant, 0)) : 0);

/** Une facture « reste à encaisser » se signale : par virement dès qu'il reste quelque chose ; par lettre de crédit seulement si on a commencé
 * à y répartir un règlement (sinon la banque l'a payée et son reste n'a pas de sens). */
export const resteSignale = (x: SuiviDeviseFacture) => x.reste > TOLERANCE_SOLDE && (!x.lotId || x.regle > 0.0005);

/** Factures qu'un règlement peut encore payer : celles qui ont un reste signalé, et celles qu'il paie déjà (son propre montant leur est rendu). */
export function facturesARegler(f: SuiviDeviseFull, m?: SuiviDeviseMouvement | null) {
  const propre = (id: string) => m?.affectations.find((a) => a.factureId === id)?.montant ?? 0;
  return f.factures
    .map((x) => ({ f: x, reste: r2(x.reste + propre(x.id)) }))
    .filter((x) => (resteSignale(x.f) || propre(x.f.id) > 0) && (x.reste > 0.0005 || propre(x.f.id) > 0));
}

/** Proposition de répartition d'un montant : les factures citées par le libellé d'abord, puis les plus anciennes. */
export function proposerRepartition(f: SuiviDeviseFull, montant: number, libelle: string, m?: SuiviDeviseMouvement | null): Affectation[] {
  const candidates = facturesARegler(f, m);
  const citees = facturesCiteesClient(libelle, candidates.map((x) => x.f));
  return repartitionAuto(montant, candidates.map((x) => ({ id: x.f.id, reste: x.reste, dateFacture: x.f.dateFacture, ordre: x.f.ordre })), citees).affectations;
}

/** Ajoute une répartition à celle d'un règlement (une facture déjà payée par lui voit sa part grossir). */
export function ajouterAffectations(existantes: Affectation[], nouvelles: Affectation[]): Affectation[] {
  const par = new Map(existantes.map((a) => [a.factureId, a.montant]));
  for (const a of nouvelles) if (a.montant > 0.0005) par.set(a.factureId, r2((par.get(a.factureId) ?? 0) + a.montant));
  return [...par.entries()].map(([factureId, montant]) => ({ factureId, montant }));
}

/** Les exercices des fiches, du plus récent au plus ancien. */
export const exercicesDe = (fiches: { exercice: string }[]) => [...new Set(fiches.map((f) => f.exercice).filter(Boolean))].sort((a, b) => b.localeCompare(a));

/** L'écart d'une facture de lot, posé en clair (server/mappers.js, ecartFacture) : par tonne, ou par facture ; rien en EX WORK. */
export function ecartFacture(x: SuiviDeviseFacture, lot: SuiviDeviseLot): { montant: number; formule: string } {
  const m = (n: number) => montantDevise(n);
  if (lot.type === "charges_trans_av") {
    const montant = r2(x.qteTonnes * (x.pu - lot.valeurReference));
    return { montant, formule: `${x.qteTonnes.toLocaleString("fr-FR")} t × (${m(x.pu)} − ${m(lot.valeurReference)})` };
  }
  if (lot.type === "avoir") return { montant: r2(x.montantTotal - lot.valeurReference), formule: `${m(x.montantTotal)} − ${m(lot.valeurReference)}` };
  return { montant: 0, formule: "pas d'écart en EX WORK" };
}

/* ---------------------------------------------------------------- L'entrée du module : les sociétés */
export type EtatSocieteDevise = "traiter" | "jour" | "sans";

/** À traiter : un client doit encore, ou une vente du stock attend sa fiche ; à jour : des fiches, toutes soldées ; sans : rien à suivre. */
export function etatSocieteDevise(s: { fiches: number; dus: unknown[]; aReprendre: number; sansFiche: number } | undefined): EtatSocieteDevise {
  if (!s || (s.fiches === 0 && s.sansFiche === 0)) return "sans";
  return s.dus.length > 0 || s.aReprendre > 0 || s.sansFiche > 0 ? "traiter" : "jour";
}

/** Ce qu'une société a à faire, en clair. */
export function aFaireDevise(s: { aReprendre: number; sansFiche: number } | undefined): string[] {
  if (!s) return [];
  const t: string[] = [];
  if (s.aReprendre > 0) t.push(`${s.aReprendre} vente${s.aReprendre > 1 ? "s" : ""} du stock à reprendre`);
  if (s.sansFiche > 0) t.push(`${s.sansFiche} vente${s.sansFiche > 1 ? "s" : ""} d'un client sans fiche`);
  return t;
}
