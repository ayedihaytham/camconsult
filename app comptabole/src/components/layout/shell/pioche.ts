import type { ComponentType } from "react";
import type { Societe } from "@/types";
import { isRouteActive, type NavGroup } from "../sidebar/navigation";
import { labelDeChemin } from "../breadcrumbs";
import { correspond } from "../CommandPalette";
import { CHEMIN_TABLEAU_DE_BORD } from "@/lib/accueil/piles";
import { lienSociete } from "@/lib/societeContext";
import { parCodeClient } from "@/lib/societes/ordre";

/**
 * Règles de la barre Pioche, sans React : quel module est ouvert (pour le fil d'Ariane en cartes) et quelles cartes une saisie pioche.
 */

type Icone = ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" }>;

export interface ModuleOuvert {
  groupe: string | null;
  libelle: string;
  icone: Icone | null;
}

/** Le module de l'adresse : l'entrée de menu la plus précise qui la contient, avec son domaine ; sinon le libellé de l'adresse. */
export function moduleDuChemin(groupes: NavGroup[], adresse: string): ModuleOuvert {
  // Le menu pointe le tableau de bord sur « / » ; pour le cabinet, il vit à /tableau-de-bord (l'accueil est la table des modules).
  const pathname = adresse === CHEMIN_TABLEAU_DE_BORD ? "/" : adresse;
  let meilleur: (ModuleOuvert & { longueur: number }) | null = null;
  for (const g of groupes) {
    for (const item of g.items) {
      const candidats = [...(item.to ? [{ to: item.to, label: item.label }] : []), ...(item.children ?? []).map((c) => ({ to: c.to, label: c.label }))];
      for (const c of candidats) {
        if (!isRouteActive(pathname, c.to)) continue;
        if (!meilleur || c.to.length > meilleur.longueur) meilleur = { groupe: g.label ?? null, libelle: c.label, icone: item.icon as Icone, longueur: c.to.length };
      }
    }
  }
  if (meilleur) return { groupe: meilleur.groupe, libelle: meilleur.libelle, icone: meilleur.icone };
  return { groupe: null, libelle: labelDeChemin(adresse), icone: null };
}

export interface CartePiochee {
  id: string;
  type: "module" | "dossier";
  libelle: string;
  detail: string;
  to: string;
  icone: Icone | null;
}

const MAX_MODULES = 4;
const MAX_DOSSIERS = 3;

/** Les modules (menu du compte) puis les dossiers clients visibles qui correspondent à la saisie, ceux qui commencent par elle d'abord. */
export function piocher(groupes: NavGroup[], societes: Societe[], saisie: string): CartePiochee[] {
  if (!saisie.trim()) return [];
  const modules: CartePiochee[] = [];
  const vus = new Set<string>();
  for (const g of groupes) {
    for (const item of g.items) {
      const entrees = [...(item.to ? [{ to: item.to, label: item.label, detail: g.label ?? "" }] : []), ...(item.children ?? []).map((c) => ({ to: c.to, label: c.label, detail: item.label }))];
      for (const e of entrees) {
        if (vus.has(e.to)) continue;
        vus.add(e.to);
        const to = e.to === "/" ? CHEMIN_TABLEAU_DE_BORD : e.to;
        modules.push({ id: `m-${to}`, type: "module", libelle: e.label, detail: e.detail, to, icone: item.icon as Icone });
      }
    }
  }
  const dossiers: CartePiochee[] = [...societes]
    .sort((a, b) => parCodeClient(a, b))
    .map((s) => ({ id: `d-${s.id}`, type: "dossier", libelle: s.raisonSociale, detail: "Société", to: lienSociete(s.id), icone: null }));
  const filtre = (cartes: CartePiochee[], max: number) =>
    cartes
      .map((c) => ({ c, rang: correspond(`${c.libelle} ${c.detail}`, saisie) }))
      .filter((x): x is { c: CartePiochee; rang: number } => x.rang !== null)
      .sort((a, b) => a.rang - b.rang)
      .slice(0, max)
      .map((x) => x.c);
  return [...filtre(modules, MAX_MODULES), ...filtre(dossiers, MAX_DOSSIERS)];
}
