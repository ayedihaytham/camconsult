import {
  BarChart3,
  BookText,
  Boxes,
  CircleDollarSign,
  ClipboardList,
  Coins,
  Landmark,
  LayoutGrid,
  Percent,
  Send,
  Truck,
  type LucideIcon,
} from "lucide-react";

/**
 * Sections de l'espace d'un dossier client (`/dossiers/:societeId/...`) : chaque module « par société » de l'application devient une
 * section du même espace, au lieu d'un module qui redemande la société à chaque fois.
 *
 * `module` : route historique du module. Une section n'est visible que si ce module l'est dans la navigation de l'utilisateur
 * (mêmes règles de rôle, de permission et de module ouvert : voir `visibleNavigation`). Le serveur reste seul juge des droits.
 */
export interface SectionDossier {
  cle: string;
  libelle: string;
  /** Chemin relatif à `/dossiers/:societeId` ("" = vue d'ensemble). */
  chemin: string;
  icone: LucideIcon;
  /** Module dont dépend la visibilité ; absent = toujours visible. */
  module?: string;
}

export const SECTIONS_DOSSIER: SectionDossier[] = [
  { cle: "vue", libelle: "Vue d'ensemble", chemin: "", icone: LayoutGrid },
  { cle: "collectes", libelle: "Collectes", chemin: "collectes", icone: ClipboardList, module: "/collectes" },
  { cle: "banque", libelle: "Banque", chemin: "banque", icone: Landmark, module: "/banque" },
  { cle: "etats-financiers", libelle: "États financiers", chemin: "etats-financiers", icone: BarChart3, module: "/etats-financiers" },
  { cle: "stock", libelle: "Stock", chemin: "stock", icone: Boxes, module: "/stock" },
  { cle: "apurement", libelle: "Apurement TVA", chemin: "apurement", icone: Percent, module: "/apurement" },
  { cle: "fournisseurs", libelle: "Fournisseurs", chemin: "fournisseurs", icone: Truck, module: "/fournisseurs" },
  { cle: "suivi-devise", libelle: "Devises", chemin: "suivi-devise", icone: Coins, module: "/suivi-devise" },
  { cle: "etat-swift", libelle: "SWIFT", chemin: "etat-swift", icone: Send, module: "/etat-swift" },
  { cle: "souche-cheques", libelle: "Chèques", chemin: "souche-cheques", icone: BookText, module: "/souche-cheques" },
  { cle: "honoraires", libelle: "Honoraires", chemin: "honoraires", icone: CircleDollarSign, module: "/honoraires" },
];

/** Sections visibles, dans l'ordre, d'après les destinations de la navigation de l'utilisateur. */
export function sectionsVisibles(destinations: ReadonlySet<string>): SectionDossier[] {
  return SECTIONS_DOSSIER.filter((s) => !s.module || destinations.has(s.module));
}

/** Adresse d'une section pour un dossier. */
export function cheminSection(societeId: string, section: Pick<SectionDossier, "chemin">): string {
  return section.chemin ? `/dossiers/${societeId}/${section.chemin}` : `/dossiers/${societeId}`;
}

/** Section qui correspond à l'adresse courante (la plus longue qui convient), vue d'ensemble par défaut. */
export function sectionCourante(pathname: string, societeId: string, sections: SectionDossier[]): SectionDossier | null {
  const base = `/dossiers/${societeId}`;
  if (!pathname.startsWith(base)) return null;
  const reste = pathname.slice(base.length).replace(/^\//, "");
  if (!reste) return sections.find((s) => s.chemin === "") ?? null;
  const premier = reste.split("/")[0];
  return sections.find((s) => s.chemin === premier) ?? null;
}
