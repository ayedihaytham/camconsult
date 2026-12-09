import { describe, expect, it } from "vitest";
import { construirePortefeuille } from "@/lib/dossier/portefeuille";
import { collection, society, task } from "./dashboardFixtures.test-support";
import { construireTableauDeBord, delaiEcheance, phraseTableau, raisonPli } from "./tableauDeBord";

const NOW = new Date("2026-12-07T10:00:00");

const societes = [society("soc-1"), society("soc-2"), society("soc-3"), society("soc-4"), society("soc-5")];
const collectes = [
  { ...collection("retard", "2026-11-20", "brouillon"), societeId: "soc-1" },
  { ...collection("retard-court", "2026-12-01", "brouillon"), societeId: "soc-1" },
  { ...collection("valider", "2026-12-20", "transmis"), societeId: "soc-2", transmisLe: "2026-12-04T09:00:00Z" },
  { ...collection("corriger", "2026-12-09", "a_corriger"), societeId: "soc-2" },
  { ...collection("bientot", "2026-12-08", "brouillon"), societeId: "soc-3" },
  { ...collection("loin", "2027-02-01", "brouillon"), societeId: "soc-3" },
  { ...collection("validee", "2026-12-10", "valide"), societeId: "soc-3" },
  { ...collection("retard-5", "2026-11-30", "brouillon"), societeId: "soc-5" },
  { ...collection("cachee", "2026-12-10", "transmis"), societeId: "soc-9" },
];
const taches = [task("a", "en_cours", "emp-1"), task("b", "a_faire", "emp-2"), task("c", "termine", "emp-1")];

function vue(employeId: string | null = null) {
  const dossiers = construirePortefeuille(societes, collectes, taches, NOW);
  return construireTableauDeBord({ dossiers, collectes, taches, employeId, now: NOW });
}

describe("tableau de bord du cabinet : le casier de tri", () => {
  it("compte les dossiers par état et dit combien attendent le cabinet", () => {
    const v = vue();
    expect(v.compteurs).toEqual({ retard: 2, action: 1, suivi: 1, calme: 1 });
    expect(v.total).toBe(5);
    expect(v.aAgir).toBe(3);
    expect(v.phrase).toBe("3 dossiers attendent le cabinet.");
    expect(v.retards).toBe(3);
  });

  it("donne une case par dossier qui n'est pas à jour, le plus grand retard d'abord, et range les autres dans le tiroir", () => {
    const v = vue();
    expect(v.cases.map((c) => [c.societeId, c.niveau, c.pireRetard])).toEqual([
      ["soc-1", "retard", 17],
      ["soc-5", "retard", 7],
      ["soc-2", "action", null],
      ["soc-3", "suivi", null],
    ]);
    expect(v.aJour.map((c) => c.societeId)).toEqual(["soc-4"]);
    expect(v.cases[0].chemin).toBe("/dossiers/soc-1");
  });

  it("range les plis d'une case par urgence et dit pourquoi chacun est là", () => {
    const v = vue();
    expect(v.cases[0].plis.map((p) => [p.id, p.raison])).toEqual([
      ["retard", "en retard de 17 jours"],
      ["retard-court", "en retard de 6 jours"],
    ]);
    const soc3 = v.cases.find((c) => c.societeId === "soc-3")!;
    expect(soc3.plis.map((p) => [p.id, p.etat, p.raison])).toEqual([
      ["bientot", "client", "échéance demain"],
      ["loin", "client", "échéance dans 56 jours"],
    ]);
    expect(soc3.plis[0].chemin).toBe("/dossiers/soc-3/collectes/bientot");
  });

  it("met au parapheur les collectes à valider puis celles renvoyées au client, sans les sociétés invisibles", () => {
    expect(vue().parapheur.map((p) => [p.id, p.etat, p.raison])).toEqual([
      ["valider", "valider", "transmise il y a 3 jours"],
      ["corriger", "corriger", "renvoyée il y a 70 jours"],
    ]);
  });

  it("ne garde en fiches que les tâches du collaborateur, ou celles de l'équipe pour l'administrateur", () => {
    expect(vue("emp-1").fiches.map((t) => [t.id, t.detail])).toEqual([["a", "En cours, modifiée il y a 70 jours"]]);
    expect(vue(null).fiches).toHaveLength(2);
  });

  it("donne l'avancement de l'exercice", () => {
    expect(vue().cloture).toMatchObject({ annee: 2026, joursRestants: 24 });
  });

  it("met à valider une collecte transmise après son échéance et ne relance que les collectes chez le client", () => {
    const tard = [
      { ...collection("transmise-tard", "2026-11-20", "transmis"), societeId: "soc-1", transmisLe: "2026-12-01T09:00:00Z" },
      { ...collection("brouillon-tard", "2026-11-25", "brouillon"), societeId: "soc-2" },
      { ...collection("corriger-tard", "2026-11-28", "a_corriger"), societeId: "soc-3", derniereRelanceLe: "2026-12-07T08:00:00Z" },
    ];
    const dossiers = construirePortefeuille(societes, tard, [], NOW);
    const v = construireTableauDeBord({ dossiers, collectes: tard, taches: [], employeId: null, now: NOW });
    expect(dossiers.find((d) => d.societe.id === "soc-1")?.niveau).toBe("action");
    expect(v.parapheur.filter((p) => p.etat === "valider").map((p) => p.id)).toEqual(["transmise-tard"]);
    expect(v.aRelancer).toEqual(["brouillon-tard"]);
  });

  it("range les lignes du tableau par état, le plus grand retard d'abord", () => {
    expect(vue().lignes.map((l) => [l.societeId, l.niveau, l.pireRetard])).toEqual([
      ["soc-1", "retard", 17],
      ["soc-5", "retard", 7],
      ["soc-2", "action", null],
      ["soc-3", "suivi", null],
      ["soc-4", "calme", null],
    ]);
  });
});

describe("mots du casier", () => {
  it("écrit les délais en toutes lettres", () => {
    expect([0, 1, 5].map(delaiEcheance)).toEqual(["aujourd'hui", "demain", "dans 5 jours"]);
    expect(raisonPli("retard", 1)).toBe("en retard de 1 jour");
    expect(raisonPli("valider", 1)).toBe("transmise hier");
    expect(raisonPli("client", null)).toBe("chez le client, sans échéance");
    expect(phraseTableau(0)).toBe("Aucun dossier n'attend le cabinet.");
    expect(phraseTableau(1)).toBe("Un dossier attend le cabinet.");
  });
});
