import type { LucideIcon } from "lucide-react";
import type { NavGroup, NavItem } from "@/components/layout/sidebar/navigation";

/**
 * Accueil « piles de cartes » : une pile par domaine du menu, une carte par module visible. Règles pures, sans React ; les droits
 * sont déjà appliqués par useNavigationGroups (visibleNavigation), cette couche ne fait que mettre en forme.
 */

export type CleCompteur = NonNullable<NavItem["badgeKey"]>;
export type Compteurs = Record<CleCompteur, number>;

export interface CarteModule {
  /** Route du module (identifiant stable de la carte). */
  to: string;
  nom: string;
  description: string;
  groupe: string;
  icone: LucideIcon;
  compteur?: CleCompteur;
}

export interface Pile {
  groupe: string;
  cartes: CarteModule[];
}

/** La page d'accueil ne se propose pas elle-même : la carte « Tableau de bord » ouvre le tableau de bord du cabinet. */
export const CHEMIN_TABLEAU_DE_BORD = "/tableau-de-bord";

export function pilesAccueil(groupes: NavGroup[]): Pile[] {
  return groupes
    .map((g) => ({
      groupe: g.label ?? "Modules",
      cartes: g.items.flatMap((item): CarteModule[] => {
        const to = item.to ?? item.children?.[0]?.to;
        if (!to) return [];
        return [{ to: to === "/" ? CHEMIN_TABLEAU_DE_BORD : to, nom: item.label, description: item.description ?? "", groupe: g.label ?? "Modules", icone: item.icon, compteur: item.badgeKey }];
      }),
    }))
    .filter((p) => p.cartes.length > 0);
}

export const toutesLesCartes = (piles: Pile[]) => piles.flatMap((p) => p.cartes);

export const valeurCompteur = (carte: CarteModule, compteurs: Compteurs) => (carte.compteur ? compteurs[carte.compteur] : 0);

export const totalPile = (pile: Pile, compteurs: Compteurs) => pile.cartes.reduce((t, c) => t + valeurCompteur(c, compteurs), 0);

/** Minuscules sans accents : « Échéance » et « echeance » se valent. */
export const normaliser = (texte: string) => texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Recherche dans toutes les piles : nom du module, description et domaine. */
export function chercherCartes(piles: Pile[], requete: string): CarteModule[] {
  const q = normaliser(requete);
  if (!q) return [];
  return toutesLesCartes(piles).filter((c) => [c.nom, c.description, c.groupe].some((t) => normaliser(t).includes(q)));
}

const LIBELLES_PRIORITE: Record<CleCompteur, string> = {
  taches: "tâches ouvertes",
  unread: "messages non lus",
  collectes: "collectes à examiner",
};
const ORDRE_PRIORITE: CleCompteur[] = ["taches", "unread", "collectes"];

export interface Priorite {
  carte: CarteModule;
  valeur: number;
  libelle: string;
}

/** Les cartes de priorité du jour : les modules à compteur que le compte voit, dans un ordre fixe. */
export function prioritesDuJour(piles: Pile[], compteurs: Compteurs, espaceSociete = false): Priorite[] {
  const cartes = toutesLesCartes(piles);
  return ORDRE_PRIORITE.flatMap((cle) => {
    const carte = cartes.find((c) => c.compteur === cle);
    return carte ? [{ carte, valeur: compteurs[cle], libelle: espaceSociete && cle === "collectes" ? "collectes à compléter" : LIBELLES_PRIORITE[cle] }] : [];
  });
}

export function phraseAccueil(priorites: Priorite[]): string {
  const attente = priorites.filter((p) => p.valeur > 0).map((p) => `${p.valeur} ${p.valeur > 1 ? p.libelle : singulier(p.libelle)}`);
  if (attente.length === 0) return "Rien n'attend. Vos modules sont rangés par domaine ci-dessous.";
  return `${attente.join(", ")}.`;
}

/** « collectes à examiner » → « collecte à examiner » : chaque mot pluriel du groupe de tête perd son « s ». */
const singulier = (libelle: string) => libelle.replace(/^(\S+?)s\b/, "$1").replace(/\b(ouverte|lu|non lu)s\b/g, "$1");

/** « Mes cartes » : les routes gardées, limitées aux modules encore visibles (les droits ont pu changer depuis). */
export function mesCartesVisibles(gardees: string[], piles: Pile[]): CarteModule[] {
  const parRoute = new Map(toutesLesCartes(piles).map((c) => [c.to, c]));
  return gardees.flatMap((to) => {
    const c = parRoute.get(to);
    return c ? [c] : [];
  });
}

/** Sans choix enregistré : les modules à compteur. */
export const mesCartesParDefaut = (piles: Pile[]) => toutesLesCartes(piles).filter((c) => c.compteur).map((c) => c.to);

export function lireMesCartes(cle: string, piles: Pile[]): string[] {
  try {
    const brut = window.localStorage.getItem(cle);
    const valeur: unknown = brut ? JSON.parse(brut) : null;
    if (Array.isArray(valeur) && valeur.every((v) => typeof v === "string")) return valeur;
  } catch {
    // Stockage indisponible ou valeur illisible : on repart des cartes par défaut.
  }
  return mesCartesParDefaut(piles);
}

export function ecrireMesCartes(cle: string, routes: string[]): void {
  try {
    window.localStorage.setItem(cle, JSON.stringify(routes));
  } catch {
    // Navigation privée ou quota : le choix vaut pour la session en cours seulement.
  }
}
