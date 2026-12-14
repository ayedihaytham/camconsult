import { describe, expect, it } from "vitest";
import type { Collecte, Societe, Tache } from "@/types";
import { actionsDossier, construirePortefeuille, fileCabinet } from "./portefeuille";

const NOW = new Date("2026-12-07T10:00:00");
const soc = (id: string, raisonSociale: string) => ({ id, raisonSociale, code: id.toUpperCase() }) as Societe;
const col = (p: Partial<Collecte> & Pick<Collecte, "id" | "societeId" | "statut">): Collecte =>
  ({ periode: "Novembre 2026", echeance: null, creeLe: "2026-11-01T00:00:00Z", majLe: "2026-11-02T00:00:00Z", transmisLe: null, tableauxDemandes: 4, tableauxTransmis: 0, tableauxValides: 0, ...p }) as Collecte;
const tache = (p: Partial<Tache> & Pick<Tache, "id" | "societeId" | "statut">): Tache => ({ titre: "Relancer", majLe: "2026-12-01T00:00:00Z", ...p }) as Tache;

describe("portefeuille", () => {
  const societes = [soc("a", "Atlas"), soc("b", "Belle Vue"), soc("c", "Carthage")];
  const collectes = [
    col({ id: "1", societeId: "b", statut: "brouillon", echeance: "2026-12-01" }), // en retard
    col({ id: "2", societeId: "c", statut: "transmis" }),
    col({ id: "3", societeId: "c", statut: "valide" }),
    col({ id: "4", societeId: "a", statut: "archive" }),
  ];
  const taches = [tache({ id: "t1", societeId: "a", statut: "a_faire" }), tache({ id: "t2", societeId: "a", statut: "termine" })];

  it("une ligne par dossier, les plus urgents d'abord, chaque compteur calculé", () => {
    const p = construirePortefeuille(societes, collectes, taches, NOW);
    expect(p.map((r) => [r.societe.id, r.niveau])).toEqual([
      ["b", "retard"],
      ["c", "action"],
      ["a", "suivi"],
    ]);
    expect(p[0]).toMatchObject({ ouvertes: 1, chezClient: 1, enRetard: 1, prochaine: { id: "1", jours: -6 } });
    expect(p[1]).toMatchObject({ ouvertes: 1, aValider: 1, enRetard: 0 });
    expect(p[2]).toMatchObject({ ouvertes: 0, tachesOuvertes: 1 });
  });

  it("actions d'un dossier : retard avant validation, puis tâches ouvertes", () => {
    const liste = [...collectes, col({ id: "5", societeId: "b", statut: "transmis", transmisLe: "2026-12-05T00:00:00Z" })];
    const actions = actionsDossier("b", liste, [tache({ id: "t3", societeId: "b", statut: "en_cours" })], NOW);
    expect(actions.map((a) => a.type)).toEqual(["retard", "valider", "tache"]);
    expect(actions[0]).toMatchObject({ chemin: "/collectes/1", detail: "Échéance dépassée de 6 jours" });
  });

  it("file du cabinet : collectes en attente de tous les dossiers visibles, sans les tâches ni les dossiers masqués", () => {
    const liste = [...collectes, col({ id: "6", societeId: "z", statut: "transmis" }), col({ id: "7", societeId: "a", statut: "a_corriger" })];
    const file = fileCabinet(societes, liste, NOW);
    expect(file.map((a) => [a.type, a.societe.id])).toEqual([
      ["retard", "b"],
      ["valider", "c"],
      ["corriger", "a"],
    ]);
  });
});
