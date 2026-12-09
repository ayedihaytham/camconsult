import { describe, expect, it } from "vitest";
import { Building2, ClipboardList, LayoutDashboard, Landmark } from "lucide-react";
import type { NavGroup } from "../sidebar/navigation";
import { society } from "@/lib/dashboard/dashboardFixtures.test-support";
import { moduleDuChemin, piocher } from "./pioche";

const groupes: NavGroup[] = [
  { label: "Aujourd'hui", items: [{ label: "Tableau de bord", to: "/", icon: LayoutDashboard }] },
  {
    label: "Clients",
    items: [
      { label: "Sociétés", to: "/societes", icon: Building2 },
      { label: "Collectes de pièces", to: "/collectes", icon: ClipboardList },
    ],
  },
  { label: "Banque & devises", items: [{ label: "Suivi bancaire", to: "/banque", icon: Landmark }] },
];

describe("module ouvert", () => {
  it("trouve le domaine et le module de l'adresse, même sur une page de détail", () => {
    expect(moduleDuChemin(groupes, "/collectes/42")).toMatchObject({ groupe: "Clients", libelle: "Collectes de pièces" });
    expect(moduleDuChemin(groupes, "/banque")).toMatchObject({ groupe: "Banque & devises", libelle: "Suivi bancaire" });
  });

  it("rattache /tableau-de-bord à l'entrée « Tableau de bord » du menu", () => {
    expect(moduleDuChemin(groupes, "/tableau-de-bord")).toMatchObject({ groupe: "Aujourd'hui", libelle: "Tableau de bord" });
  });

  it("retombe sur le libellé de l'adresse hors menu", () => {
    expect(moduleDuChemin(groupes, "/dossiers/abc")).toMatchObject({ groupe: null, libelle: "Dossiers clients" });
  });
});

describe("pioche", () => {
  const societes = [{ ...society("s1"), raisonSociale: "Banque Atlas" }, { ...society("s2"), raisonSociale: "Medina Textile" }];

  it("pioche les modules puis les dossiers, sans accents et ceux qui commencent par la saisie d'abord", () => {
    expect(piocher(groupes, societes, "banq").map((c) => [c.type, c.libelle])).toEqual([
      ["module", "Suivi bancaire"],
      ["dossier", "Banque Atlas"],
    ]);
    expect(piocher(groupes, societes, "societes").map((c) => c.to)).toEqual(["/societes"]);
    expect(piocher(groupes, societes, "medina")[0]).toMatchObject({ type: "dossier", to: "/dossiers/s2" });
  });

  it("mène le tableau de bord à /tableau-de-bord et ne pioche rien sans saisie", () => {
    expect(piocher(groupes, societes, "tableau")[0].to).toBe("/tableau-de-bord");
    expect(piocher(groupes, societes, "  ")).toEqual([]);
  });
});
