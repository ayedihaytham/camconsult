import type { Bareme } from "@/lib/paie/baremes";
import type { DossierPaie } from "@/lib/paie/donnees";
import type { Controle, MoisCalcule } from "@/lib/paie/mois";
import type { Societe } from "@/types";

/** Ce que la page d'une société transmet à ses vues (mois, variables, bulletin, déclarations). */
export interface ContextePaie {
  societe: Societe;
  mois: string;
  dossier: DossierPaie;
  calcul: MoisCalcule;
  controle: Controle;
  baremes: Bareme[];
  /** En-tête des documents PDF. */
  entete: { raisonSociale: string; adresse: string; tva: string; cnss?: string };
  recharger: () => Promise<void>;
  /** Compte du cabinet (le responsable de la société n'a que la saisie des variables, sans le parcours du cabinet). */
  cabinet: boolean;
  /** Change de mois en restant sur la même vue. */
  allerMois: (mois: string) => void;
  /** Adresse d'une vue de la société, mois compris (« variables », « bulletins/<id> », « declarations »). */
  lien: (vue?: string, mois?: string) => string;
}
