import { describe, expect, it } from "vitest";
import type { Collecte, Societe, Tache } from "@/types";
import { construirePortefeuille } from "./portefeuille";
import { construireCaseClient } from "./caseClient";

const NOW = new Date("2026-12-07T10:00:00");
const soc = (id: string, raisonSociale: string) => ({ id, raisonSociale, code: id.toUpperCase() }) as Societe;
const col = (p: Partial<Collecte> & Pick<Collecte, "id" | "societeId" | "statut">): Collecte =>
  ({ periode: "Novembre 2026", echeance: null, creeLe: "2026-11-01T00:00:00Z", majLe: "2026-11-02T00:00:00Z", transmisLe: null, tableauxDemandes: 4, tableauxTransmis: 1, tableauxValides: 1, ...p }) as Collecte;
const tache = (p: Partial<Tache> & Pick<Tache, "id" | "societeId" | "statut">): Tache => ({ titre: "Relancer", majLe: "2026-12-01T00:00:00Z", assigneId: "e1", ...p }) as Tache;

const societes = [soc("a", "Atlas"), soc("b", "Belle Vue"), soc("c", "Carthage")];
const collectes = [
  col({ id: "1", societeId: "b", statut: "brouillon", echeance: "2026-11-27" }), // 10 jours de retard
  col({ id: "2", societeId: "b", statut: "transmis", transmisLe: "2026-12-04T09:00:00Z" }),
  col({ id: "3", societeId: "b", statut: "brouillon", echeance: "2026-12-20", tableauxDemandes: 0 }),
  col({ id: "4", societeId: "b", statut: "valide" }),
  col({ id: "5", societeId: "c", statut: "a_corriger" }),
];
const taches = [tache({ id: "t1", societeId: "b", statut: "en_cours" }), tache({ id: "t2", societeId: "b", statut: "termine" }), tache({ id: "t3", societeId: "a", statut: "a_faire", assigneId: "autre" })];
const dossiers = construirePortefeuille(societes, collectes, taches, NOW);

describe("la case du client", () => {
  it("range les plis du dossier par urgence, avec l'avancement de leurs tableaux", () => {
    const vue = construireCaseClient({ dossiers, collectes, taches, societeId: "b", now: NOW });
    expect(vue.plis.map((p) => [p.id, p.etat, p.jours, p.avancement])).toEqual([
      ["1", "retard", 10, 50],
      ["2", "valider", 3, 50],
      ["3", "client", 13, null],
    ]);
    expect(vue.parapheur.map((p) => p.id)).toEqual(["1", "2"]);
    expect(vue.courante?.pireRetard).toBe(10);
  });

  it("garde les tâches ouvertes du dossier, quel que soit le collaborateur", () => {
    expect(construireCaseClient({ dossiers, collectes, taches, societeId: "b", now: NOW }).fiches.map((f) => f.id)).toEqual(["t1"]);
    expect(construireCaseClient({ dossiers, collectes, taches, societeId: "a", now: NOW }).fiches.map((f) => f.id)).toEqual(["t3"]);
  });

  it("le casier suit l'ordre du tableau de bord et donne les cases voisines", () => {
    const vue = construireCaseClient({ dossiers, collectes, taches, societeId: "c", now: NOW });
    expect(vue.casier.map((c) => c.societeId)).toEqual(["b", "c", "a"]);
    expect([vue.precedente?.societeId, vue.suivante?.societeId]).toEqual(["b", "a"]);
  });

  it("un dossier hors du portefeuille n'a pas de case", () => {
    const vue = construireCaseClient({ dossiers, collectes, taches, societeId: "inconnu", now: NOW });
    expect([vue.courante, vue.precedente, vue.suivante, vue.plis, vue.fiches]).toEqual([null, null, null, [], []]);
  });
});
