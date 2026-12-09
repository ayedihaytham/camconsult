import { describe, expect, it } from "vitest";
import type { Collecte } from "@/types";
import { anneesCollectes, calendrierAnnee, celluleCollecte, moisDeLaPeriode } from "./calendrier";

const NOW = new Date("2026-12-08T10:00:00");
const collecte = (o: Partial<Collecte> & Pick<Collecte, "id" | "statut" | "periode">): Collecte =>
  ({ societeId: "s1", onglets: [], devise: "TND", echeance: null, derniereRelanceLe: null, relanceCadenceJours: 3, creeLe: "2026-01-02T00:00:00Z", majLe: "2026-01-02T00:00:00Z", transmisLe: null, valideLe: null, tableauxDemandes: 5, tableauxTransmis: 0, tableauxValides: 0, ...o }) as Collecte;

describe("calendrier des collectes d'un dossier", () => {
  it("lit le mois des seules périodes mensuelles", () => {
    expect(moisDeLaPeriode("Octobre 2026")).toBe(9);
    expect(moisDeLaPeriode("février 2026")).toBe(1);
    expect(moisDeLaPeriode("2026-03")).toBe(2);
    expect(moisDeLaPeriode("T3 2026")).toBeNull();
    expect(moisDeLaPeriode("Exercice 2025")).toBeNull();
  });

  it("pose chaque collecte dans son mois, les autres périodes à part, et marque le mois du jour", () => {
    const liste = [
      collecte({ id: "a", statut: "valide", periode: "Janvier 2026" }),
      collecte({ id: "b", statut: "transmis", periode: "Novembre 2026" }),
      collecte({ id: "c", statut: "brouillon", periode: "T3 2026" }),
      collecte({ id: "d", statut: "valide", periode: "Décembre 2025", creeLe: "2026-01-03T00:00:00Z" }),
      collecte({ id: "e", statut: "brouillon", periode: "Mars 2026", societeId: "s2" }),
    ];
    const cal = calendrierAnnee({ collectes: liste, societeId: "s1", annee: 2026, now: NOW, peutRelancer: true });
    expect(cal.mois[0].collectes.map((x) => x.collecte.id)).toEqual(["a"]);
    expect(cal.mois[10].collectes[0].geste).toBe("examiner");
    expect(cal.mois[2].collectes).toEqual([]);
    expect(cal.autres.map((x) => x.collecte.id)).toEqual(["c"]);
    expect(cal.mois[11].maintenant).toBe(true);
    expect(cal.mois[10].futur).toBe(false);
    expect([cal.total, cal.validees, cal.ouvertes]).toEqual([3, 1, 2]);
    expect(anneesCollectes("s1", liste)).toEqual([2026, 2025]);
  });

  it("dit le retard, l'avancement et la relance ; seul un gestionnaire relance", () => {
    const enRetard = collecte({ id: "r", statut: "a_corriger", periode: "Octobre 2026", echeance: "2026-11-15", tableauxTransmis: 3, tableauxValides: 1, derniereRelanceLe: "2026-12-04T09:00:00Z" });
    const c = celluleCollecte(enRetard, NOW, true);
    expect(c).toMatchObject({ etape: "À corriger", enRetard: true, echeance: "23 jours de retard", tableaux: "4/5 tableaux", avancement: 80, relance: "Relancée il y a 4 jours", geste: "relancer" });
    expect(celluleCollecte(enRetard, NOW, false).geste).toBe("ouvrir");
    const aVenir = celluleCollecte(collecte({ id: "v", statut: "brouillon", periode: "Novembre 2026", echeance: "2026-12-15" }), NOW, true);
    expect(aVenir).toMatchObject({ enRetard: false, echeance: "Échéance le 15 déc., dans 7 jours", relance: "Jamais relancée", geste: "ouvrir" });
    const validee = celluleCollecte(collecte({ id: "w", statut: "valide", periode: "Septembre 2026", echeance: "2026-10-15" }), NOW, true);
    expect(validee).toMatchObject({ enRetard: false, echeance: "Échéance le 15 oct.", tableaux: "5/5 tableaux", avancement: 100, relance: null });
  });
});
