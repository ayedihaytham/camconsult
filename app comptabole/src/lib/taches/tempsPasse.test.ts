import { describe, expect, it } from "vitest";
import { dureeLisible, tempsPasse } from "./tempsPasse";

const local = (j: number, h: number, m = 0) => new Date(2026, 11, j, h, m).toISOString();

describe("temps passé sur une tâche", () => {
  it("écrit la durée en deux unités au plus", () => {
    expect(dureeLisible(20_000)).toBe("moins d'une minute");
    expect(dureeLisible(35 * 60_000)).toBe("35 min");
    expect(dureeLisible(80 * 60_000)).toBe("1 h 20");
    expect(dureeLisible(3 * 3600_000)).toBe("3 h");
    expect(dureeLisible((24 + 3) * 3600_000)).toBe("1 jour 3 h");
    expect(dureeLisible((52) * 3600_000 + 10 * 60_000)).toBe("2 jours 4 h");
  });

  it("compte depuis le premier « Commencer » tant que la tâche est en cours", () => {
    const t = tempsPasse({ statut: "en_cours", commenceLe: local(17, 9, 12), termineLe: null }, new Date(2026, 11, 19, 13, 30));
    expect(t).toEqual({ enCours: true, duree: "En cours depuis 2 jours 4 h", detail: "Commencée le 17/12 à 09:12" });
    const ajd = tempsPasse({ statut: "en_cours", commenceLe: local(19, 14, 40), termineLe: null }, new Date(2026, 11, 19, 15, 15));
    expect(ajd?.detail).toBe("Commencée aujourd'hui à 14:40");
  });

  it("fige le temps à « Terminer »", () => {
    expect(tempsPasse({ statut: "termine", commenceLe: local(12, 9), termineLe: local(15, 11, 5) })).toEqual({
      enCours: false,
      duree: "Faite en 3 jours 2 h",
      detail: "Du 12/12 09:00 au 15/12 11:05",
    });
    expect(tempsPasse({ statut: "termine", commenceLe: local(18, 10, 15), termineLe: local(18, 11, 35) })?.detail).toBe("Le 18/12, de 10:15 à 11:35");
  });

  it("ne montre rien pour une tâche à faire ou sans heure de début connue", () => {
    expect(tempsPasse({ statut: "a_faire", commenceLe: local(17, 9), termineLe: null })).toBeNull();
    expect(tempsPasse({ statut: "en_cours", commenceLe: null, termineLe: null })).toBeNull();
    expect(tempsPasse({ statut: "termine", termineLe: local(15, 11) })).toBeNull();
  });
});
