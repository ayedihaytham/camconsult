import { describe, expect, it } from "vitest";
import { Building2, Calculator } from "lucide-react";
import type { AppNotification, Conversation, PermissionKey } from "@/types";
import {
  cheminAutoriseClient,
  getActiveExpandableGroupId,
  hasPendingNotification,
  isChildRouteActive,
  isRouteActive,
  toggleExpandableGroup,
  unreadMessageCount,
  visibleNavigation,
  type NavGroup,
} from "./navigation";

const allowAll = () => true;
const denyMessaging = (permission: PermissionKey) =>
  permission !== "messagerie";

function destinations(groups: NavGroup[]) {
  return groups.flatMap((group) =>
    group.items.flatMap((item) => [
      ...(item.to ? [item.to] : []),
      ...(item.children?.map((child) => child.to) ?? []),
    ]),
  );
}

describe("sidebar navigation policy", () => {
  it("keeps every destination for an administrator", () => {
    const routes = destinations(
      visibleNavigation({
        isAdmin: true,
        lectureSeule: false,
        can: allowAll,
      }),
    );

    expect(routes).toEqual([
      "/",
      "/taches",
      "/messagerie",
      "/societes",
      "/collectes",
      "/structuration",
      "/paie",
      "/honoraires",
      "/facturation",
      "/apurement",
      "/fournisseurs",
      "/stock",
      "/journal",
      "/etats-financiers",
      "/grille-affectat",
      "/banque",
      "/souche-cheques",
      "/bordereaux",
      "/cours-change",
      "/suivi-devise",
      "/etat-swift",
      "/employes",
      "/conversions",
      "/simulation-paie",
      "/parametres",
    ]);
  });

  it("gives the collaborateurs destination (and nothing else admin-only) to a responsable des collaborateurs", () => {
    const routes = destinations(
      visibleNavigation({
        isAdmin: false,
        lectureSeule: false,
        can: allowAll,
        canManageCollaborateurs: true,
      }),
    );

    expect(routes).toEqual([
      "/",
      "/taches",
      "/messagerie",
      "/societes",
      "/collectes",
      "/structuration",
      "/paie",
      "/apurement",
      "/fournisseurs",
      "/stock",
      "/banque",
      "/cours-change",
      "/suivi-devise",
      "/etat-swift",
      "/employes",
      "/conversions",
      "/simulation-paie",
    ]);
  });

  it("removes admin destinations and denied messaging for a collaborator", () => {
    const routes = destinations(
      visibleNavigation({
        isAdmin: false,
        lectureSeule: false,
        can: denyMessaging,
      }),
    );

    expect(routes).toEqual([
      "/",
      "/taches",
      "/societes",
      "/collectes",
      "/structuration",
      "/paie",
      "/apurement",
      "/fournisseurs",
      "/stock",
      "/banque",
      "/cours-change",
      "/suivi-devise",
      "/etat-swift",
      "/conversions",
      "/simulation-paie",
    ]);
  });

  it("keeps only permitted client-company destinations in read-only mode", () => {
    const routes = destinations(
      visibleNavigation({
        isAdmin: false,
        lectureSeule: true,
        can: allowAll,
      }),
    );

    expect(routes).toEqual([
      "/",
      "/taches",
      "/messagerie",
      "/collectes",
      "/structuration",
      "/paie",
      "/ma-souche",
      "/etat-swift",
    ]);
  });
});

describe("État client pour le responsable de société", () => {
  it("le responsable de société, comme son délégué, voit État client (lecture seule)", () => {
    const base = { isAdmin: false, lectureSeule: true, can: allowAll };
    expect(
      destinations(visibleNavigation({ ...base, isResponsableSociete: true })),
    ).toEqual([
      "/",
      "/taches",
      "/messagerie",
      "/collectes",
      "/structuration",
      "/paie",
      "/honoraires",
      "/fournisseurs",
      "/banque",
      "/ma-souche",
      "/etat-swift",
    ]);
    // Le délégué a les mêmes accès : côté client il est lui aussi « responsable » (voir usePermissions).
  });
});

describe("sidebar route state", () => {
  it("matches dashboard exactly and leaf detail routes by path segment", () => {
    expect(isRouteActive("/", "/")).toBe(true);
    expect(isRouteActive("/collectes", "/")).toBe(false);
    expect(isRouteActive("/stock/societe-1", "/stock")).toBe(true);
    expect(isRouteActive("/stockage", "/stock")).toBe(false);
  });

  it("preserves parent child-prefix matching", () => {
    expect(
      isChildRouteActive("/etats-financiers/societe-1", [
        { label: "Balance", to: "/etats-financiers" },
      ]),
    ).toBe(true);
  });

  it("opens only the expandable parent matching the current route", () => {
    const groups: NavGroup[] = [
      {
        label: "Clients & travail",
        items: [
          {
            label: "Sociétés",
            icon: Building2,
            children: [{ label: "Liste des sociétés", to: "/societes" }],
          },
        ],
      },
      {
        label: "Comptabilité",
        items: [
          {
            label: "États financiers",
            icon: Calculator,
            children: [{ label: "Balance", to: "/etats-financiers" }],
          },
        ],
      },
    ];

    expect(getActiveExpandableGroupId("/etats-financiers/societe-1", groups))
      .toBe("États financiers");
    expect(getActiveExpandableGroupId("/taches", groups)).toBeNull();
  });

  it("toggles the open group and closes the previous group when another opens", () => {
    expect(toggleExpandableGroup(null, "Sociétés")).toBe("Sociétés");
    expect(toggleExpandableGroup("Sociétés", "États financiers"))
      .toBe("États financiers");
    expect(toggleExpandableGroup("Sociétés", "Sociétés")).toBeNull();
  });
});

describe("sidebar indicators", () => {
  const notifications: AppNotification[] = [
    {
      id: "notification-1",
      type: "document",
      titre: "Document",
      corps: "",
      lien: "/collectes/collecte-1",
      lu: false,
      creeLe: "2026-09-17T00:00:00.000Z",
    },
  ];

  it("matches pending notifications to their navigation ancestor", () => {
    expect(hasPendingNotification(notifications, "/collectes")).toBe(true);
    expect(hasPendingNotification(notifications, "/")).toBe(false);
  });

  it("counts the same conversations as the former sidebar", () => {
    const conversations: Conversation[] = [
      {
        id: "direct-mine",
        type: "direct",
        employeId: "employee-1",
        societeId: null,
        dernierMessage: "",
        dernierMessageLe: "",
        nonLus: 2,
        enLigne: false,
      },
      {
        id: "direct-other",
        type: "direct",
        employeId: "employee-2",
        societeId: null,
        dernierMessage: "",
        dernierMessageLe: "",
        nonLus: 4,
        enLigne: false,
      },
      {
        id: "group",
        type: "groupe",
        employeId: null,
        societeId: null,
        dernierMessage: "",
        dernierMessageLe: "",
        nonLus: 3,
        enLigne: false,
      },
    ];

    expect(unreadMessageCount(conversations, false, "employee-1")).toBe(5);
    expect(unreadMessageCount(conversations, true, null)).toBe(9);
  });
});

describe("espace du compte de société cliente", () => {
  it("ne garde que le Dashboard, la Collecte, la Structuration, la Messagerie, le Stock, la Souche, l'État SWIFT et, en lecture, Honoraires, Fournisseurs et Banque", () => {
    const routes = destinations(
      visibleNavigation({ isAdmin: false, lectureSeule: true, can: allowAll, isResponsableSociete: true, espaceCollecteSeul: true }),
    );
    expect(routes).toEqual(["/", "/messagerie", "/collectes", "/structuration", "/paie", "/honoraires", "/fournisseurs", "/stock", "/banque", "/ma-souche", "/etat-swift"]);
  });

  it("nomme « Cabinet » le domaine que le cabinet appelle « Clients »", () => {
    const groupes = (societe: boolean) =>
      visibleNavigation({ isAdmin: !societe, lectureSeule: societe, can: allowAll, isResponsableSociete: societe, espaceCollecteSeul: societe }).map((g) => g.label);
    expect(groupes(true)).toContain("Cabinet");
    expect(groupes(true)).not.toContain("Clients");
    expect(groupes(false)).toContain("Clients");
  });

  it("n'y change rien pour le cabinet", () => {
    const routes = destinations(visibleNavigation({ isAdmin: true, lectureSeule: false, can: allowAll, espaceCollecteSeul: false }));
    expect(routes).toContain("/stock");
    expect(routes).toContain("/messagerie");
  });

  it("n'autorise que ces quatre espaces comme adresses", () => {
    for (const ok of ["/", "/collectes", "/collectes/abc-123", "/structuration", "/messagerie", "/etat-swift", "/etat-swift/s1", "/ma-souche", "/fournisseurs/s1", "/banque/s1", "/honoraires", "/stock", "/stock/s1", "/paie", "/paie/s1"]) expect(cheminAutoriseClient(ok)).toBe(true);
    for (const non of ["/taches", "/apurement", "/parametres", "/collectes-autre"]) {
      expect(cheminAutoriseClient(non)).toBe(false);
    }
  });
});
