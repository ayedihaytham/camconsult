import { useEffect, useMemo } from "react";
import { create } from "zustand";
import { api } from "@/lib/api";
import { appliquerCorrections, BAREMES, type Bareme, type CorrectionBareme } from "./baremes";
import type { Bulletin, EtatCivil, FicheSalarie, PrimeFiche, TauxSociete, VariablesMois } from "./bulletin";

/** Paramètres employeur d'une société (CNSS, accident du travail, TFP, FOPROLOS, échéance de la déclaration mensuelle). */
export interface ParametresSociete extends TauxSociete {
  cnssMatricule: string;
  cnssCle: string;
  codeExploitation: string;
  echeanceMensuelle: 15 | 28;
}

/** Une société sur l'accueil de la paie : ses salariés et où en est le mois demandé. */
export interface SyntheseSociete {
  salaries: number;
  dernierCloture: string | null;
  actifs: number;
  saisis: number;
  cloture: boolean;
  declaree: boolean;
  echeance: 15 | 28;
}

export const PARAMETRES_DEFAUT: ParametresSociete = { cnssMatricule: "", cnssCle: "", codeExploitation: "0000", tauxAtBp: 50, tauxTfpBp: 200, tauxFoprolosBp: 100, echeanceMensuelle: 28 };

export interface Salarie {
  id: string;
  societeId: string;
  nom: string;
  prenom: string;
  fonction: string;
  cin: string;
  cnssMatricule: string;
  cnssCle: string;
  dateEntree: string | null;
  dateSortie: string | null;
  chefFamille: boolean;
  etatCivil: EtatCivil;
  enfants: number;
  base: number;
  transport: number;
  primeFixe: number;
  /** Net mensuel convenu (millimes) ; null : net calculé depuis la base. */
  netConvenu?: number | null;
  regime: 48 | 40;
  banque: string;
  rib: string;
  /** Groupe de salariés de la société (montants des primes de groupe) ; null sans groupe. */
  groupeId?: string | null;
  /** Indemnités individuelles du salarié : montant par prime du catalogue (millimes). */
  primes?: { primeId: string; montant: number }[];
}

export type SaisieSalarie = Omit<Salarie, "id" | "societeId">;

/** Une prime du catalogue du cabinet : le cabinet règle son calcul et sa soumission à la CNSS et à l'IRPP. */
export interface PrimeCatalogue {
  id: string;
  code: string;
  libelle: string;
  type: "individuelle" | "groupe";
  calcul: "mensuel" | "jour";
  cnss: boolean;
  irpp: boolean;
  ordre: number;
  actif: boolean;
}

/** Groupe de salariés d'une société, avec le montant de chaque prime de groupe. */
export interface GroupePaie {
  id: string;
  nom: string;
  ordre: number;
  montants: Record<string, number>;
}

export interface VariablesSalarie extends VariablesMois {
  salarieId: string;
  mois: string;
}

export interface EtatMois {
  mois: string;
  statut: "ouvert" | "cloture";
  publie: boolean;
  confirmations: string[];
  clotureLe: string | null;
  cloturePar: string | null;
}

/** Ce qui est figé à la clôture : l'identité du salarié ce mois-là, ses variables et son bulletin. */
export interface DonneesBulletin {
  nom: string;
  fonction: string;
  cin: string;
  cnssMatricule: string;
  cnssCle: string;
  dateEntree: string | null;
  banque: string;
  rib: string;
  fiche: FicheSalarie;
  variables: VariablesMois;
  bareme: number;
  bulletin: Bulletin;
}

export interface BulletinFige {
  salarieId: string;
  mois: string;
  donnees: DonneesBulletin;
}

export interface Declaration {
  type: "mensuelle" | "cnss" | "annuelle";
  periode: string;
  deposeeLe: string;
  reference: string;
  par: string;
}

export interface DossierPaie {
  parametres: ParametresSociete | null;
  salaries: Salarie[];
  variables: VariablesSalarie[];
  mois: EtatMois;
  bulletins: BulletinFige[];
  bulletinsPrecedent: BulletinFige[];
  declarations: Declaration[];
  lectureSeule: boolean;
  /** Responsable de la société : il saisit les fiches et les variables des mois ouverts ; le cabinet valide. */
  saisieSociete?: boolean;
  /** Catalogue actif du cabinet, primes choisies par la société et ses groupes. */
  catalogue?: PrimeCatalogue[];
  primesChoisies?: string[];
  groupes?: GroupePaie[];
}

/** Les primes d'un salarié pour son bulletin : celles de son groupe puis ses indemnités individuelles, parmi les primes choisies. */
export function primesDuSalarie(s: Pick<Salarie, "groupeId" | "primes">, d: Pick<DossierPaie, "catalogue" | "primesChoisies" | "groupes">): PrimeFiche[] {
  const catalogue = new Map((d.catalogue ?? []).map((p) => [p.id, p]));
  const choisies = new Set(d.primesChoisies ?? []);
  const groupe = (d.groupes ?? []).find((g) => g.id === s.groupeId);
  const fiche = (id: string, montant: number): PrimeFiche | null => {
    const p = catalogue.get(id);
    if (!p || !choisies.has(id) || !(montant > 0)) return null;
    return { code: p.code, libelle: p.libelle, calcul: p.calcul, cnss: p.cnss, irpp: p.irpp, montant };
  };
  const duGroupe = (d.catalogue ?? []).filter((p) => p.type === "groupe").map((p) => (groupe ? fiche(p.id, groupe.montants[p.id] ?? 0) : null));
  const propres = (d.catalogue ?? []).filter((p) => p.type === "individuelle").map((p) => fiche(p.id, s.primes?.find((x) => x.primeId === p.id)?.montant ?? 0));
  return [...duGroupe, ...propres].filter((p): p is PrimeFiche => p !== null);
}

export const nomComplet = (s: { nom: string; prenom: string }) => [s.prenom, s.nom].filter(Boolean).join(" ");

export const paieApi = {
  synthese: (mois: string) => api.get<Record<string, SyntheseSociete>>(`/paie/synthese?mois=${mois}`),
  dossier: (societeId: string, mois: string) => api.get<DossierPaie>(`/paie/societes/${societeId}?mois=${mois}`),
  periode: (societeId: string, de: string, a: string) => api.get<{ mois: EtatMois[]; bulletins: BulletinFige[] }>(`/paie/societes/${societeId}/periode?de=${de}&a=${a}`),
  enregistrerParametres: (societeId: string, p: ParametresSociete) => api.put<ParametresSociete>(`/paie/societes/${societeId}/parametres`, p),
  creerSalarie: (societeId: string, s: SaisieSalarie) => api.post<Salarie>(`/paie/societes/${societeId}/salaries`, s),
  modifierSalarie: (id: string, s: Partial<SaisieSalarie>) => api.patch<Salarie>(`/paie/salaries/${id}`, s),
  supprimerSalarie: (id: string) => api.del<void>(`/paie/salaries/${id}`),
  enregistrerVariables: (societeId: string, mois: string, lignes: (VariablesMois & { salarieId: string })[]) =>
    api.put<VariablesSalarie[]>(`/paie/societes/${societeId}/variables/${mois}`, { lignes }),
  confirmer: (societeId: string, mois: string, salarieId: string) => api.post<EtatMois>(`/paie/societes/${societeId}/mois/${mois}/confirmer`, { salarieId }),
  cloturer: (societeId: string, mois: string, bulletins: { salarieId: string; donnees: DonneesBulletin }[]) =>
    api.post<EtatMois>(`/paie/societes/${societeId}/mois/${mois}/cloture`, { bulletins }),
  rouvrir: (societeId: string, mois: string) => api.post<EtatMois>(`/paie/societes/${societeId}/mois/${mois}/reouvrir`),
  publier: (societeId: string, mois: string, publie: boolean) => api.post<EtatMois>(`/paie/societes/${societeId}/mois/${mois}/publier`, { publie }),
  deposer: (societeId: string, d: Omit<Declaration, "par">) => api.put<Declaration>(`/paie/societes/${societeId}/declarations`, d),
  annulerDepot: (societeId: string, type: Declaration["type"], periode: string) => api.del<void>(`/paie/societes/${societeId}/declarations/${type}/${periode}`),
  catalogue: () => api.get<PrimeCatalogue[]>("/paie/primes"),
  creerPrime: (p: Omit<PrimeCatalogue, "id" | "code" | "ordre" | "actif">) => api.post<PrimeCatalogue>("/paie/primes", p),
  modifierPrime: (id: string, p: Partial<Pick<PrimeCatalogue, "libelle" | "calcul" | "cnss" | "irpp" | "actif">>) => api.patch<PrimeCatalogue>(`/paie/primes/${id}`, p),
  choisirPrimes: (societeId: string, primeIds: string[]) => api.put<string[]>(`/paie/societes/${societeId}/primes`, { primeIds }),
  creerGroupe: (societeId: string, nom: string) => api.post<GroupePaie>(`/paie/societes/${societeId}/groupes`, { nom }),
  modifierGroupe: (id: string, g: { nom?: string; montants?: Record<string, number> }) => api.patch<GroupePaie>(`/paie/groupes/${id}`, g),
  supprimerGroupe: (id: string) => api.del<void>(`/paie/groupes/${id}`),
  corrections: () => api.get<CorrectionBareme[]>("/paie/parametres"),
  corriger: (c: CorrectionBareme) => api.post<CorrectionBareme>("/paie/parametres", c),
  revenirOrigine: () => api.del<void>("/paie/parametres"),
};

interface EtatBaremes {
  corrections: CorrectionBareme[];
  charge: boolean;
  charger: (force?: boolean) => Promise<void>;
  remplacer: (corrections: CorrectionBareme[]) => void;
}

/** Corrections du barème saisies par l'administrateur, partagées par la paie et la Simulation de paie. */
export const useCorrectionsPaie = create<EtatBaremes>((set, get) => ({
  corrections: [],
  charge: false,
  charger: async (force = false) => {
    if (get().charge && !force) return;
    try {
      const lues = await paieApi.corrections();
      // Une réponse qui n'est pas une liste (page d'erreur, proxy) ne doit pas casser le calcul : barèmes d'origine.
      set({ corrections: Array.isArray(lues) ? lues.filter((c) => c && typeof c.dateEffet === "string") : [], charge: true });
    } catch {
      // Module fermé ou réseau : les barèmes d'origine s'appliquent.
      set({ charge: true });
    }
  },
  remplacer: (corrections) => set({ corrections, charge: true }),
}));

/** Barèmes en vigueur : ceux de l'application, corrigés par l'administrateur. */
export function useBaremes(): Bareme[] {
  const corrections = useCorrectionsPaie((s) => s.corrections);
  const charger = useCorrectionsPaie((s) => s.charger);
  useEffect(() => {
    void charger();
  }, [charger]);
  return useMemo(() => (corrections.length ? appliquerCorrections(BAREMES, corrections) : BAREMES), [corrections]);
}
