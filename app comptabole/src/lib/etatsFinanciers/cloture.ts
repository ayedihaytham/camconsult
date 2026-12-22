import type { PostesExercice } from "@/store/balances";
import type { BalanceLigne, FinancementMouvement, GrilleAffectatCode, TdrfLigne, TdrfParametres } from "@/types";
import { ecartNonNul, type ControleExercice } from "./controle";
import { computeRows, resultatNet, ROWS_BILAN_ACTIF, ROWS_BILAN_PASSIF, ROWS_ETAT_RESULTAT, type Row } from "./postes";

/*
 * « La clôture, du compte au poste » (docs/etats-financiers-cloture.md) : ce que l'écran d'un exercice montre, dérivé des données
 * existantes (balance, grille AFFECTAT, postes calculés par le serveur, saisies des annexes). Aucune donnée inventée : un exercice n'a pas
 * d'état « clos » côté serveur, il est « prêt » quand ses quatre premières étapes sont faites.
 */

const nf = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/** Montant au millime ; un zéro s'écrit « – » pour laisser lire les vrais montants. */
export const montant = (n: number | null | undefined) => (n == null || Math.abs(n) < 0.0005 ? "–" : nf.format(n));

/** Variation N / N-1 en pourcentage arrondi (« +12 % »), vide sans base. */
export function variation(n: number, m: number | null | undefined): string {
  if (m == null || Math.abs(m) < 0.0005) return "";
  const v = Math.round(((n - m) / Math.abs(m)) * 100);
  return `${v >= 0 ? "+" : ""}${v} %`;
}

export const pluriel = (n: number, mot: string, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;

/** Lecture d'un montant saisi à la française (« 1 250,5 ») ; null si ce n'est pas un nombre. */
export function lireMontant(v: string): number | null {
  const t = v.replace(/[\s  ]/g, "").replace(",", ".");
  if (!t) return 0;
  const x = Number(t);
  return Number.isFinite(x) ? x : null;
}

/** Le poste d'une ligne de balance, par son code AFFECTAT ; vide si le code manque ou n'a pas de poste. */
export function posteDeLigne(l: Pick<BalanceLigne, "affectat">, codes: Map<string, GrilleAffectatCode>): string {
  return (l.affectat && codes.get(l.affectat)?.poste) || "";
}

export const indexCodes = (codes: GrilleAffectatCode[]) => new Map(codes.map((c) => [c.code, c]));

/** Les lignes d'une ligne d'état : celles dont le code renvoie à l'un de ses postes. */
export function lignesDuPoste(lignes: BalanceLigne[], codes: Map<string, GrilleAffectatCode>, posteKeys: string[]) {
  return lignes.filter((l) => posteKeys.includes(posteDeLigne(l, codes)));
}

export type EtatCle = "actif" | "passif" | "resultat";
export const ROWS_ETAT: Record<EtatCle, Row[]> = { actif: ROWS_BILAN_ACTIF, passif: ROWS_BILAN_PASSIF, resultat: ROWS_ETAT_RESULTAT };
export const TITRE_ETAT: Record<EtatCle, string> = { actif: "Bilan actif", passif: "Bilan passif", resultat: "État de résultat" };

/** Valeurs des lignes d'un état pour un exercice (le passif reçoit le résultat net, comme partout dans le module). */
export function valeursEtat(etat: EtatCle, e: PostesExercice | null | undefined): Record<string, number> | null {
  if (!e) return null;
  return computeRows(ROWS_ETAT[etat], e.postes, etat === "passif" ? { resultat_exercice: resultatNet(e.postes) } : {});
}

export interface ChiffreCle {
  libelle: string;
  n: number;
  m: number | null;
}

/** Les trois chiffres en tête de l'exercice : chiffre d'affaires, résultat net, total du bilan. */
export function chiffresCles(e: PostesExercice | null, avant: PostesExercice | null): ChiffreCle[] {
  const ca = (x: PostesExercice) => valeursEtat("resultat", x)?.total_produits_expl ?? 0;
  const tb = (x: PostesExercice) => valeursEtat("actif", x)?.total_actifs ?? 0;
  if (!e) return [];
  return [
    { libelle: "Chiffre d'affaires", n: ca(e), m: avant ? ca(avant) : null },
    { libelle: "Résultat net", n: resultatNet(e.postes), m: avant ? resultatNet(avant.postes) : null },
    { libelle: "Total du bilan", n: tb(e), m: avant ? tb(avant) : null },
  ];
}

export type CleControle = "equilibre" | "postes" | "bilan" | "resultat" | "impot" | "tresorerie";

export interface Controle {
  cle: CleControle;
  libelle: string;
  ok: boolean;
  ecart: number;
  /** Les deux sources comparées, ou ce qui est vérifié. */
  detail: string;
  /** Pourquoi l'écart, et où le corriger. */
  cause: string;
  /** Où aller pour corriger : l'affectation, une annexe. */
  aller?: "affecter" | "tdrf" | "flux";
}

const sources = (a: string, b: string) => `${a} / ${b}`;

/**
 * Les contrôles de l'exercice : la balance équilibrée, chaque compte affecté, puis les recoupements du module (computeControle),
 * regroupés par sens (les trois recoupements du résultat net n'en font qu'un).
 */
export function controlesExercice(
  lignes: BalanceLigne[],
  sansPoste: number,
  recoupements: ControleExercice | undefined,
  options: { tdrfSaisi?: boolean } = {},
): Controle[] {
  const debit = lignes.reduce((t, l) => t + l.debit, 0);
  const credit = lignes.reduce((t, l) => t + l.credit, 0);
  const ecartBalance = Math.round((debit - credit) * 1000) / 1000;
  const liste: Controle[] = [
    {
      cle: "equilibre",
      libelle: "Balance équilibrée",
      ok: Math.abs(ecartBalance) <= 0.01,
      ecart: ecartBalance,
      detail: "Total des débits / total des crédits",
      cause: "La balance importée ne s'équilibre pas : une ligne manque ou un montant est mal lu. Relisez l'import ou corrigez la ligne.",
    },
    {
      cle: "postes",
      libelle: "Comptes affectés",
      ok: sansPoste === 0,
      ecart: sansPoste,
      detail: sansPoste ? `${pluriel(sansPoste, "compte")} sans poste` : "Chaque compte a son poste",
      cause: "Ces comptes n'entrent dans aucun état tant qu'ils n'ont pas de code AFFECTAT relié à un poste.",
      aller: "affecter",
    },
  ];
  const r = recoupements?.lignes ?? [];
  const pire = (ls: typeof r) => ls.reduce<(typeof r)[number] | undefined>((x, l) => (!x || Math.abs(l.valeur1 - l.valeur2) > Math.abs(x.valeur1 - x.valeur2) ? l : x), undefined);
  const ajouter = (cle: CleControle, libelle: string, ls: typeof r, cause: string, aller?: Controle["aller"]) => {
    const l = pire(ls);
    if (!l) return;
    const ko = ls.filter(ecartNonNul);
    const vise = ko.length ? pire(ko)! : l;
    liste.push({
      cle,
      libelle,
      ok: ko.length === 0,
      ecart: vise.valeur1 - vise.valeur2,
      detail: ls.map((x) => sources(x.sourceLabel1.toLowerCase(), x.sourceLabel2.toLowerCase())).join(" ; "),
      cause,
      aller,
    });
  };
  ajouter(
    "bilan",
    "Actif = passif",
    r.filter((l) => l.libelle === "Total"),
    "L'écart vient le plus souvent des comptes sans poste ou d'un code relié au mauvais poste : une fois corrigés, ils rejoignent l'actif, le passif ou le résultat.",
    "affecter",
  );
  ajouter(
    "resultat",
    "Résultat net identique partout",
    r.filter((l) => l.libelle.startsWith("Résultat net")),
    "Le bilan, l'état de résultat, les SIG et les flux doivent donner le même résultat net. Un écart signale un code relié au mauvais poste.",
    "affecter",
  );
  // Sans TDRF rempli (ni paramètres ni lignes), rien n'est à ajouter : l'impôt comptabilisé est retenu tel quel, sans alerte.
  if (options.tdrfSaisi === false)
    liste.push({
      cle: "impot",
      libelle: "Impôt comptabilisé",
      ok: true,
      ecart: 0,
      detail: "TDRF non rempli : l'impôt comptabilisé est retenu tel quel",
      cause: "",
      aller: "tdrf",
    });
  else
    ajouter(
      "impot",
      "Impôt comptabilisé = impôt calculé",
      r.filter((l) => l.libelle === "Impôt sur les sociétés"),
      "L'impôt comptabilisé diffère de l'impôt calculé par le TDRF : relisez les réintégrations, les déductions et les paramètres, ou corrigez le compte d'impôt (69) dans la balance.",
      "tdrf",
    );
  ajouter(
    "tresorerie",
    "Trésorerie du bilan = trésorerie des flux",
    r.filter((l) => l.libelle === "Trésorerie de fin de période"),
    "Les flux reconstruisent la trésorerie à partir des mouvements saisis : un emprunt, un dividende ou une acquisition manque sans doute.",
    "flux",
  );
  return liste;
}

export interface EtatAnnexe {
  cle: "registre" | "immo" | "notes" | "tdrf" | "flux";
  onglet: string;
  nom: string;
  dit: string;
  aFaire: boolean;
}

/** Ce que disent les intercalaires des annexes, d'après les saisies de l'exercice. */
export function etatAnnexes(x: {
  exercice: string;
  biens: number;
  cessionsExercice: number;
  tdrfLignes: TdrfLigne[];
  tdrfParametres: TdrfParametres | undefined;
  financement: FinancementMouvement | undefined;
}): EtatAnnexe[] {
  const lignesTdrf = x.tdrfLignes.filter((l) => l.exercice === x.exercice).length;
  const tdrfSaisi = Boolean(x.tdrfParametres) || lignesTdrf > 0;
  return [
    {
      cle: "registre",
      onglet: "Registre",
      nom: "Registre des immobilisations",
      dit: x.biens ? `${pluriel(x.biens, "bien")}${x.cessionsExercice ? `, ${x.cessionsExercice} cédé${x.cessionsExercice > 1 ? "s" : ""} en ${x.exercice}` : ""}` : "Aucun bien",
      aFaire: false,
    },
    { cle: "immo", onglet: "Variation", nom: "Variation des immobilisations", dit: x.biens ? "Calculée depuis le registre" : "Mouvements à saisir", aFaire: false },
    { cle: "notes", onglet: "Notes", nom: "Notes aux états financiers", dit: "Principes et notes libres", aFaire: false },
    {
      cle: "tdrf",
      onglet: "TDRF",
      nom: "Tableau de détermination du résultat fiscal",
      dit: tdrfSaisi ? (lignesTdrf ? `${pluriel(lignesTdrf, "ligne libre", "lignes libres")}, paramètres saisis` : "Paramètres saisis") : "Paramètres à saisir",
      aFaire: !tdrfSaisi,
    },
    { cle: "flux", onglet: "Flux", nom: "Flux de trésorerie", dit: x.financement ? "Financement saisi" : "Montants de financement à saisir", aFaire: !x.financement },
  ];
}

export type CleEtape = "balance" | "affecter" | "annexes" | "controle" | "liasse";

export interface Etape {
  cle: CleEtape;
  titre: string;
  dit: string;
  fait: boolean;
}

/** Les cinq étapes de la clôture d'un exercice. La liasse n'est jamais « faite » : rien n'enregistre son impression. */
export function etapesCloture(x: {
  lignes: number;
  majLe: string | null;
  sansPoste: number;
  annexesAFaire: EtatAnnexe[];
  controles: Controle[];
}): Etape[] {
  const vide = x.lignes === 0;
  const ko = x.controles.filter((c) => !c.ok).length;
  const maj = x.majLe ? `, mise à jour le ${new Date(x.majLe).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}` : "";
  return [
    { cle: "balance", titre: "Importer la balance", fait: !vide, dit: vide ? "Aucune balance pour cet exercice" : `${pluriel(x.lignes, "compte")}${maj}` },
    {
      cle: "affecter",
      titre: "Affecter les comptes",
      fait: !vide && x.sansPoste === 0,
      dit: vide ? "Après l'import" : x.sansPoste ? `${pluriel(x.sansPoste, "compte")} sans poste` : "Chaque compte a son poste",
    },
    {
      cle: "annexes",
      titre: "Compléter les annexes",
      fait: !vide && x.annexesAFaire.length === 0,
      dit: vide ? "Après l'import" : x.annexesAFaire.length ? x.annexesAFaire.map((a) => `${a.onglet} : ${a.dit.toLowerCase()}`).join(" ; ") : "Immobilisations, financement et TDRF saisis",
    },
    {
      cle: "controle",
      titre: "Contrôler",
      fait: !vide && ko === 0,
      dit: vide ? "Après l'import" : ko ? `${pluriel(ko, "contrôle")} en écart sur ${x.controles.length}` : `${x.controles.length} contrôles justes`,
    },
    { cle: "liasse", titre: "Imprimer la liasse", fait: false, dit: vide || ko ? "Après les contrôles" : "Prête à imprimer" },
  ];
}

/** Un exercice est prêt quand ses quatre premières étapes sont faites : ses états passent devant. */
export const exercicePret = (etapes: Etape[]) => etapes.slice(0, 4).every((e) => e.fait);
