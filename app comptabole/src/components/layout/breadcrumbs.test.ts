import { describe, expect, it } from "vitest";
import { getAppBreadcrumbs, type BreadcrumbData } from "./breadcrumbs";

const data: BreadcrumbData = {
  societes: [{ id: "soc-73d9a8", raisonSociale: "Atlas Conseil SARL" }],
  collectes: [
    {
      id: "collecte-73d9a8",
      societeId: "soc-73d9a8",
      periode: "Septembre 2026",
    },
  ],
  balances: [{ id: "balance-73d9a8", exercice: "2026" }],
  suiviDevise: [
    {
      id: "suivi-73d9a8",
      societeId: "soc-73d9a8",
      client: "GROUP BYOUT EZZ",
      exercice: "2026",
    },
  ],
};

describe("getAppBreadcrumbs", () => {
  it.each([
    ["/", "Tableau de bord"],
    ["/societes", "Sociétés"],
    ["/employes", "Équipe"],
    ["/taches", "Mes tâches"],
    ["/collectes", "Collectes de pièces"],
    ["/stock", "Stock"],
    ["/cours-change", "Cours de change"],
    ["/etats-financiers", "États financiers"],
    ["/grille-affectat", "Paramétrage AFFECTAT"],
    ["/bordereaux", "Bordereaux"],
    ["/honoraires", "Honoraires"],
    ["/souche-cheques", "Souche de chèques"],
    ["/suivi-devise", "Suivi client devise"],
    ["/structuration", "Structuration"],
    ["/messagerie", "Messagerie"],
    ["/conversions", "Conversions"],
    ["/journal", "Journal"],
    ["/parametres", "Paramètres"],
  ])("résout %s vers %s", (pathname, label) => {
    expect(getAppBreadcrumbs(pathname, data)).toEqual([{ label }]);
  });

  it("résout une société dans le stock", () => {
    expect(getAppBreadcrumbs("/stock/soc-73d9a8", data)).toEqual([
      { label: "Stock", to: "/stock" },
      { label: "Atlas Conseil SARL" },
    ]);
  });

  it("résout une société puis une fiche dans le suivi client devise", () => {
    expect(getAppBreadcrumbs("/suivi-devise/soc-73d9a8", data)).toEqual([
      { label: "Suivi client devise", to: "/suivi-devise" },
      { label: "Atlas Conseil SARL" },
    ]);

    expect(getAppBreadcrumbs("/suivi-devise/soc-73d9a8/suivi-73d9a8", data)).toEqual([
      { label: "Suivi client devise", to: "/suivi-devise" },
      { label: "Atlas Conseil SARL", to: "/suivi-devise/soc-73d9a8" },
      { label: "GROUP BYOUT EZZ — 2026" },
    ]);
  });

  it("résout une collecte sans exposer son identifiant", () => {
    expect(getAppBreadcrumbs("/collectes/collecte-73d9a8", data)).toEqual([
      { label: "Collectes de pièces", to: "/collectes" },
      { label: "Atlas Conseil SARL · Septembre 2026" },
    ]);
  });

  it("n'affiche pas de séparateur sans période de collecte", () => {
    expect(
      getAppBreadcrumbs("/collectes/collecte-73d9a8", {
        ...data,
        collectes: [{ ...data.collectes[0], periode: "   " }],
      }),
    ).toEqual([
      { label: "Collectes de pièces", to: "/collectes" },
      { label: "Atlas Conseil SARL" },
    ]);
  });

  it("résout les routes financières profondes", () => {
    expect(
      getAppBreadcrumbs(
        "/etats-financiers/soc-73d9a8/balance-73d9a8",
        data,
      ),
    ).toEqual([
      { label: "États financiers", to: "/etats-financiers" },
      {
        label: "Atlas Conseil SARL",
        to: "/etats-financiers/soc-73d9a8",
      },
      { label: "Balance 2026" },
    ]);

    expect(
      getAppBreadcrumbs("/etats-financiers/soc-73d9a8/imprimer", data),
    ).toEqual([
      { label: "États financiers", to: "/etats-financiers" },
      {
        label: "Atlas Conseil SARL",
        to: "/etats-financiers/soc-73d9a8",
      },
      { label: "Impression" },
    ]);
  });

  it("utilise des libellés sûrs pendant le chargement des données", () => {
    const emptyData: BreadcrumbData = {
      societes: [],
      collectes: [],
      balances: [],
      suiviDevise: [],
    };
    const paths = [
      "/stock/73d9a8-secret",
      "/collectes/73d9a8-secret",
      "/etats-financiers/73d9a8-secret",
      "/etats-financiers/73d9a8-secret/balance-secret",
      "/honoraires/73d9a8-secret",
      "/souche-cheques/73d9a8-secret",
      "/suivi-devise/73d9a8-secret",
      "/suivi-devise/73d9a8-secret/suivi-secret",
    ];

    for (const pathname of paths) {
      const rendered = getAppBreadcrumbs(pathname, emptyData)
        .map((crumb) => crumb.label)
        .join(" > ");
      expect(rendered).not.toContain("73d9a8");
      expect(rendered).not.toContain("secret");
    }
  });
});

describe("fil d'Ariane de la paie", () => {
  const data = { societes: [{ id: "s1", raisonSociale: "Démo" }], collectes: [], balances: [], suiviDevise: [] };
  const libelles = (chemin: string) => getAppBreadcrumbs(chemin, data).map((c) => c.label);
  it("montre la société puis la vue", () => {
    expect(libelles("/paie")).toEqual(["Paie"]);
    expect(libelles("/paie/s1")).toEqual(["Paie", "Démo"]);
    expect(libelles("/paie/s1/variables")).toEqual(["Paie", "Démo", "Variables"]);
    expect(libelles("/paie/s1/bulletins/e1")).toEqual(["Paie", "Démo", "Bulletin"]);
    expect(libelles("/paie/parametres")).toEqual(["Paramètres", "Paie"]);
    expect(getAppBreadcrumbs("/paie/s1/primes", data)[1]).toEqual({ label: "Démo", to: "/paie/s1" });
  });
});
