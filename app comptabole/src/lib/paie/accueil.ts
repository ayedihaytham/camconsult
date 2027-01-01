import { echeanceMensuelle } from "./declarations";
import type { SyntheseSociete } from "./donnees";
import { libelleMois, majuscule } from "./mois";

export interface EtatCarte {
  ton: "gris" | "ambre" | "corail" | "vert";
  pastille: string;
  detail: string;
  bouton: string;
  /** Vue de la société ouverte par la carte ; vide pour la page du mois. */
  vue: string;
}

const jjmm = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** Ce que la carte d'une société dit du mois, à partir de la seule synthèse (le détail du contrôle reste sur sa page). */
export function etatCarte(s: SyntheseSociete | undefined, mois: string): EtatCarte {
  if (!s?.salaries) return { ton: "gris", pastille: "Aucun salarié", detail: "Paie pas encore commencée", bouton: "Ajouter un salarié", vue: "" };
  const nom = majuscule(libelleMois(mois, false));
  if (s.cloture) {
    return {
      ton: "vert",
      pastille: `${nom} clôturé`,
      detail: s.declaree ? "Déclaration du mois déposée" : `Déclaration avant le ${jjmm(echeanceMensuelle(mois, s.echeance))}`,
      bouton: "Ouvrir",
      vue: "",
    };
  }
  const avant = s.dernierCloture ? ` · ${libelleMois(s.dernierCloture)} clôturé` : "";
  if (!s.actifs) return { ton: "gris", pastille: "Aucun salarié ce mois", detail: `Personne à payer en ${libelleMois(mois)}${avant}`, bouton: "Ouvrir", vue: "" };
  if (s.saisis < s.actifs) {
    return { ton: "ambre", pastille: "Variables à saisir", detail: `${s.saisis} sur ${s.actifs} saisis${avant}`, bouton: "Continuer", vue: "variables" };
  }
  return { ton: "corail", pastille: "À contrôler", detail: `${s.saisis} sur ${s.actifs} saisis${avant}`, bouton: "Contrôler", vue: "controle" };
}
