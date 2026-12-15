// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from "vitest";
import { Building2, ClipboardList, LayoutDashboard, ListChecks, MessageSquare } from "lucide-react";
import type { NavGroup } from "@/components/layout/sidebar/navigation";
import {
  CHEMIN_TABLEAU_DE_BORD,
  chercherCartes,
  lireMesCartes,
  mesCartesVisibles,
  phraseAccueil,
  pilesAccueil,
  prioritesDuJour,
  totalPile,
} from "./piles";

const groupes: NavGroup[] = [
  {
    label: "Aujourd'hui",
    items: [
      { label: "Tableau de bord", description: "Priorités du jour", to: "/", icon: LayoutDashboard },
      { label: "Mes tâches", description: "À faire, en cours", to: "/taches", icon: ListChecks, badgeKey: "taches" },
      { label: "Messagerie", description: "Échanges", to: "/messagerie", icon: MessageSquare, badgeKey: "unread" },
    ],
  },
  {
    label: "Clients",
    items: [
      { label: "Sociétés", description: "Fiches, contacts et accès", to: "/societes", icon: Building2 },
      { label: "Collectes de pièces", description: "Pièces demandées", to: "/collectes", icon: ClipboardList, badgeKey: "collectes" },
    ],
  },
  { label: "Vide", items: [] },
];
const compteurs = { taches: 16, unread: 11, collectes: 4 };

describe("pilesAccueil", () => {
  it("fait une pile par domaine non vide et renvoie le tableau de bord hors de l'accueil", () => {
    const piles = pilesAccueil(groupes);
    expect(piles.map((p) => p.groupe)).toEqual(["Aujourd'hui", "Clients"]);
    expect(piles[0].cartes[0].to).toBe(CHEMIN_TABLEAU_DE_BORD);
    expect(totalPile(piles[0], compteurs)).toBe(27);
  });
});

describe("chercherCartes", () => {
  it("ignore les accents et cherche dans le nom, la description et le domaine", () => {
    const piles = pilesAccueil(groupes);
    expect(chercherCartes(piles, "echanges").map((c) => c.to)).toEqual(["/messagerie"]);
    expect(chercherCartes(piles, "CLIENTS").map((c) => c.to)).toEqual(["/societes", "/collectes"]);
    expect(chercherCartes(piles, "   ")).toEqual([]);
  });
});

describe("priorités du jour", () => {
  it("suit l'ordre tâches, messages, collectes et ne garde que les modules visibles", () => {
    const piles = pilesAccueil(groupes);
    expect(prioritesDuJour(piles, compteurs).map((p) => [p.carte.to, p.valeur])).toEqual([["/taches", 16], ["/messagerie", 11], ["/collectes", 4]]);
    const sansMessagerie = pilesAccueil([{ ...groupes[0], items: groupes[0].items.filter((i) => i.badgeKey !== "unread") }]);
    expect(prioritesDuJour(sansMessagerie, compteurs).map((p) => p.libelle)).toEqual(["tâches ouvertes"]);
    expect(phraseAccueil(prioritesDuJour(sansMessagerie, compteurs))).toMatch(/une carte\./);
    expect(prioritesDuJour(piles, compteurs).find((p) => p.carte.to === "/collectes")?.libelle).toBe("collectes à examiner");
    expect(prioritesDuJour(piles, compteurs, true).find((p) => p.carte.to === "/collectes")?.libelle).toBe("collectes à compléter");
    expect(phraseAccueil([])).toMatch(/Tous vos modules sont posés/);
  });
});

describe("mes cartes", () => {
  beforeEach(() => localStorage.clear());
  it("part des modules à compteur, puis relit le choix enregistré en écartant les modules devenus invisibles", () => {
    const piles = pilesAccueil(groupes);
    expect(lireMesCartes("cle", piles)).toEqual(["/taches", "/messagerie", "/collectes"]);
    localStorage.setItem("cle", JSON.stringify(["/societes", "/stock"]));
    expect(mesCartesVisibles(lireMesCartes("cle", piles), piles).map((c) => c.to)).toEqual(["/societes"]);
    localStorage.setItem("cle", "{illisible");
    expect(lireMesCartes("cle", piles)).toHaveLength(3);
  });
});
