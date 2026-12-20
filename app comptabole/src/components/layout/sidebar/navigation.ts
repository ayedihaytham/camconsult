import {
  ArrowLeftRight,
  BarChart3,
  BookText,
  Boxes,
  Building2,
  Calculator,
  CircleDollarSign,
  ClipboardList,
  Coins,
  FileText,
  FolderTree,
  Landmark,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Percent,
  ScrollText,
  SlidersHorizontal,
  Truck,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cheminActif } from "@/store/config";
import type {
  AppNotification,
  Conversation,
  PermissionKey,
} from "@/types";

export interface NavChild {
  label: string;
  to: string;
  adminOnly?: boolean;
  /** Aussi visible pour le responsable des collaborateurs, pas seulement
   * l'admin (voir usePermissions().canManageCollaborateurs). */
  equipeManagerOk?: boolean;
}

export interface NavItem {
  label: string;
  /** Une ligne de contexte sous le titre du module dans le Sommaire. */
  description?: string;
  to?: string;
  icon: LucideIcon;
  children?: NavChild[];
  badgeKey?: "unread" | "taches" | "collectes";
  adminOnly?: boolean;
  /** Visible aussi pour le responsable de société (pas son délégué), en plus
   * de l'admin — la page reste en lecture seule pour lui. */
  responsableSocieteOk?: boolean;
  /** Visible aussi pour le responsable des collaborateurs (voir usePermissions().canManageCollaborateurs). */
  equipeManagerOk?: boolean;
  perm?: PermissionKey;
  hideForSocieteEmploye?: boolean;
  /** Masqué pour un délégué de société seulement : l'équipe du cabinet et le responsable de société le voient. */
  hideForDelegue?: boolean;
  /** Seulement pour le compte de société cliente (responsable ou délégué). */
  societeOnly?: boolean;
  /** Masqué pour le responsable des collaborateurs (pas pour l'admin ni les collaborateurs). */
  hideForResponsableCollaborateurs?: boolean;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Aujourd'hui",
    items: [
      { label: "Tableau de bord", description: "Priorités du jour, retards et activité", to: "/", icon: LayoutDashboard },
      { label: "Mes tâches", description: "À faire, en cours, terminées", to: "/taches", icon: ListChecks, badgeKey: "taches" },
      {
        label: "Messagerie",
        description: "Échanges avec l'équipe et les clients",
        to: "/messagerie",
        icon: MessageSquare,
        badgeKey: "unread",
        perm: "messagerie",
      },
    ],
  },
  {
    label: "Clients",
    items: [
      { label: "Sociétés", description: "Fiches, contacts et accès", to: "/societes", icon: Building2, hideForSocieteEmploye: true, hideForResponsableCollaborateurs: true },
      { label: "Collectes de pièces", description: "Pièces demandées, transmises, validées", to: "/collectes", icon: ClipboardList, badgeKey: "collectes" },
      { label: "Structuration", description: "Classement des dossiers et fichiers", to: "/structuration", icon: FolderTree },
      { label: "Paie", description: "Salariés, variables, bulletins et déclarations", to: "/paie", icon: Wallet },
      {
        label: "Honoraires",
        description: "Honoraires convenus par société",
        to: "/honoraires",
        icon: CircleDollarSign,
        adminOnly: true,
        responsableSocieteOk: true,
      },
      {
        label: "Facturation",
        description: "Factures et règlements du cabinet",
        to: "/facturation",
        icon: FileText,
        adminOnly: true,
      },
    ],
  },
  {
    label: "Comptabilité",
    items: [
      { label: "Apurement TVA", description: "Bons de commande, factures, déclarations", to: "/apurement", icon: Percent, hideForSocieteEmploye: true },
      { label: "Fournisseurs", description: "Suivi des fournisseurs par société", to: "/fournisseurs", icon: Truck, hideForDelegue: true },
      { label: "Stock", description: "Mouvements et inventaire par société", to: "/stock", icon: Boxes, hideForSocieteEmploye: true },
      { label: "Journal", description: "Historique des actions dans l'application", to: "/journal", icon: ScrollText, adminOnly: true },
      { label: "États financiers", description: "Balances, AFFECTAT et classeurs", to: "/etats-financiers", icon: BarChart3, adminOnly: true, equipeManagerOk: true },
      { label: "Paramétrage AFFECTAT", description: "Grille d'affectation des comptes", to: "/grille-affectat", icon: Calculator, adminOnly: true, equipeManagerOk: true },
    ],
  },
  {
    label: "Banque & devises",
    items: [
      { label: "Suivi bancaire", description: "Relevés, rapprochements et écarts", to: "/banque", icon: Landmark, hideForDelegue: true },
      { label: "Souche de chèques", description: "Chèques émis par société", to: "/souche-cheques", icon: BookText, adminOnly: true },
      { label: "Ma souche", description: "Vos chèques émis", to: "/ma-souche", icon: BookText, societeOnly: true },
      { label: "Bordereaux", description: "Bordereaux de remise", to: "/bordereaux", icon: ListChecks, adminOnly: true },
      { label: "Cours de change", description: "Cours du jour et historique", to: "/cours-change", icon: ArrowLeftRight, hideForSocieteEmploye: true },
      { label: "Suivi client devise", description: "Opérations en devises par client", to: "/suivi-devise", icon: Coins, hideForSocieteEmploye: true },
      { label: "État SWIFT", description: "Transferts SWIFT par société", to: "/etat-swift", icon: CircleDollarSign },
    ],
  },
  {
    label: "Cabinet",
    items: [
      { label: "Équipe", description: "Collaborateurs, rôles et affectations", to: "/employes", icon: Users, adminOnly: true },
      { label: "Conversions", description: "Conversion de relevés et fichiers", to: "/conversions", icon: ArrowLeftRight, hideForSocieteEmploye: true },
      { label: "Paramètres", description: "Cabinet, sécurité et préférences", to: "/parametres", icon: SlidersHorizontal, adminOnly: true, equipeManagerOk: true },
    ],
  },
];

/** Espace du compte de société cliente : son accueil, la Collecte de pièces, la Structuration, la Messagerie, le Stock de sa société et ses modules en lecture. */
export function cheminAutoriseClient(pathname: string): boolean {
  return (
    pathname === "/" ||
    ["/tableau-de-bord", "/collectes", "/structuration", "/messagerie", "/stock", "/etat-swift", "/ma-souche", "/fournisseurs", "/banque", "/honoraires", "/paie"].some((base) => pathname === base || pathname.startsWith(`${base}/`))
  );
}

export function visibleNavigation({
  isAdmin,
  lectureSeule,
  can,
  canManageCollaborateurs = false,
  isResponsableSociete = false,
  espaceCollecteSeul = false,
}: {
  isAdmin: boolean;
  lectureSeule: boolean;
  can: (permission: PermissionKey) => boolean;
  canManageCollaborateurs?: boolean;
  isResponsableSociete?: boolean;
  /** Compte de société cliente : Dashboard, Collecte de pièces, Structuration et Messagerie. */
  espaceCollecteSeul?: boolean;
}): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    // Pour un compte de société (responsable ou délégué), ces modules sont ses échanges avec le cabinet, pas « ses clients ».
    label: espaceCollecteSeul && group.label === "Clients" ? "Cabinet" : group.label,
    items: group.items
      .filter((item) => {
        // Module fermé dans cet environnement (production) : absent du menu.
        if (item.to && !cheminActif(item.to)) return false;
        // Le tableau de bord du compte société est masqué pour le moment (20/12/2026) : son accueil reste la table des modules.
        if (espaceCollecteSeul && item.to === "/") return false;
        if (espaceCollecteSeul) return Boolean(item.to) && cheminAutoriseClient(item.to!) && (!item.adminOnly || Boolean(item.responsableSocieteOk)) && (!item.perm || can(item.perm));
        if (
          item.adminOnly &&
          !isAdmin &&
          !(item.responsableSocieteOk && isResponsableSociete) &&
          !(item.equipeManagerOk && canManageCollaborateurs)
        )
          return false;
        if (item.hideForResponsableCollaborateurs && !isAdmin && canManageCollaborateurs) return false;
        if (item.societeOnly && !lectureSeule) return false;
        if (item.hideForSocieteEmploye && lectureSeule) return false;
        if (item.hideForDelegue && lectureSeule && !isResponsableSociete) return false;
        if (item.perm && !can(item.perm)) return false;
        return true;
      })
      .map((item) =>
        item.children
          ? {
              ...item,
              children: item.children.filter(
                (child) =>
                  cheminActif(child.to) &&
                  (!child.adminOnly ||
                  isAdmin ||
                  (child.equipeManagerOk && canManageCollaborateurs)),
              ),
            }
          : item,
      ),
  })).filter((group) => group.items.length > 0);
}

/** React Router NavLink matching for the leaf destinations in this menu. */
export function isRouteActive(pathname: string, to: string): boolean {
  if (to === "/") return pathname === "/";
  return pathname === to || pathname.startsWith(`${to}/`);
}

/** Preserve the existing parent-group matching behavior. */
export function isChildRouteActive(
  pathname: string,
  children?: NavChild[],
): boolean {
  return children?.some((child) => pathname.startsWith(child.to)) ?? false;
}

/** Returns the single expandable navigation item that owns the current route. */
export function getActiveExpandableGroupId(
  pathname: string,
  groups: NavGroup[],
): string | null {
  for (const group of groups) {
    for (const item of group.items) {
      if (item.children && isChildRouteActive(pathname, item.children)) {
        return item.label;
      }
    }
  }

  return null;
}

/** Toggle one expanded navigation item while enforcing accordion behavior. */
export function toggleExpandableGroup(
  currentGroupId: string | null,
  groupId: string,
): string | null {
  return currentGroupId === groupId ? null : groupId;
}

export function hasPendingNotification(
  notifications: AppNotification[],
  to: string,
): boolean {
  return to === "/"
    ? notifications.some((notification) => notification.lien === "/")
    : notifications.some(
        (notification) =>
          notification.lien === to ||
          notification.lien.startsWith(`${to}/`),
      );
}

export function unreadMessageCount(
  conversations: Conversation[],
  isAdmin: boolean,
  employeId: string | null,
): number {
  return conversations
    .filter(
      (conversation) =>
        isAdmin ||
        conversation.type === "groupe" ||
        conversation.employeId === employeId,
    )
    .reduce((total, conversation) => total + conversation.nonLus, 0);
}
