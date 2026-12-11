import { describe, expect, it } from "vitest";
import type { CaseClient } from "@/lib/dashboard/tableauDeBord";
import type { ResumeDossier } from "@/lib/dossier/portefeuille";
import { entreesRepertoire, grouperRepertoire } from "./repertoire";

const cas = (societeId: string, nom: string, niveau: CaseClient["niveau"], o: Partial<CaseClient> = {}): CaseClient => ({
  societeId, nom, niveau, plis: [], tachesOuvertes: 0, pireRetard: null, chemin: `/dossiers/${societeId}`, ...o,
});
const CASIER = [
  cas("a", "Écume SARL", "retard", { pireRetard: 12, plis: [{ id: "c1", societeId: "a", societe: "Écume SARL", libelle: "Novembre 2026", etat: "retard", jours: 12, raison: "en retard de 12 jours", chemin: "" }] }),
  cas("b", "Atlas", "suivi", { tachesOuvertes: 2 }),
  cas("c", "Delta", "calme"),
];
const DOSSIERS = [{ societe: { id: "a", code: "ECU" } }, { societe: { id: "b", code: "ATL" } }, { societe: { id: "c", code: "DLT" } }] as ResumeDossier[];

describe("répertoire des dossiers", () => {
  it("dit en une ligne la collecte la plus pressante, sinon les tâches", () => {
    const e = entreesRepertoire(CASIER, DOSSIERS);
    expect(e.map((x) => x.phrase)).toEqual(["Novembre 2026 : en retard de 12 jours", "2 tâches ouvertes", "Rien d'attendu"]);
    expect(e[0]).toMatchObject({ code: "ECU", retard: 12, aTraiter: 1, ouvertes: 1 });
  });

  it("range par urgence (états vides omis) ou par initiale sans accent, et cherche sur le nom ou le code", () => {
    const e = entreesRepertoire(CASIER, DOSSIERS);
    expect(grouperRepertoire(e, "urgence", "").map((g) => g.titre)).toEqual(["En retard", "En cours", "À jour"]);
    expect(grouperRepertoire(e, "nom", "").map((g) => [g.titre, g.entrees.map((x) => x.nom)])).toEqual([["A", ["Atlas"]], ["D", ["Delta"]], ["E", ["Écume SARL"]]]);
    expect(grouperRepertoire(e, "urgence", "ecu").flatMap((g) => g.entrees.map((x) => x.nom))).toEqual(["Écume SARL"]);
    expect(grouperRepertoire(e, "nom", "dlt").flatMap((g) => g.entrees.map((x) => x.nom))).toEqual(["Delta"]);
  });
});
