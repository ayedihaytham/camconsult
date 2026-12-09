import { describe, expect, it } from "vitest";
import { collection } from "./dashboardFixtures.test-support";
import { construireTableauClient } from "./tableauClient";

const NOW = new Date(2026, 11, 9, 10);

describe("accueil du compte de société", () => {
  it("met devant la collecte renvoyée pour correction, puis le retard, et totalise les pièces demandées", () => {
    const vue = construireTableauClient({
      now: NOW,
      nonLus: 2,
      collectes: [
        { ...collection("c-futur", "2026-12-20"), piecesDemandees: 0, creeLe: "2026-12-01T08:00:00Z" },
        { ...collection("c-retard", "2026-12-01"), piecesDemandees: 3, creeLe: "2026-11-01T08:00:00Z" },
        { ...collection("c-corriger", "2026-12-15", "a_corriger"), creeLe: "2026-10-01T08:00:00Z" },
        { ...collection("c-transmis", "2026-12-30", "transmis"), creeLe: "2026-09-01T08:00:00Z" },
        { ...collection("c-archive", "2026-01-30", "archive"), creeLe: "2026-01-01T08:00:00Z" },
      ],
    });
    expect(vue.principale?.id).toBe("c-corriger");
    expect(vue.principale?.detail).toBe("Le cabinet vous l'a renvoyée pour correction.");
    expect(vue.autres.map((c) => [c.id, c.ton, c.jours])).toEqual([
      ["c-retard", "retard", 8],
      ["c-futur", "completer", 11],
    ]);
    expect(vue.pieces).toEqual({ total: 3, chemin: "/collectes/c-retard" });
    expect(vue.enExamen).toBe(1);
    expect(vue.phrase).toBe("3 collectes attendent votre réponse.");
    expect(vue.historique.map((c) => c.id)).toEqual(["c-futur", "c-retard", "c-corriger", "c-transmis"]);
  });

  it("dit que rien n'attend le client quand tout est chez le cabinet", () => {
    const vue = construireTableauClient({ now: NOW, nonLus: 0, collectes: [collection("c1", "2026-12-30", "transmis"), collection("c2", "2026-11-30", "valide")] });
    expect(vue.principale).toBeNull();
    expect(vue.phrase).toBe("Rien ne vous attend : le cabinet examine ce que vous avez transmis.");
    expect(vue.historique.map((c) => c.ton)).toEqual(["transmise", "validee"]);
  });

  it("date chaque collecte de l'historique par ce qui compte pour le client", () => {
    const vue = construireTableauClient({
      now: NOW,
      nonLus: 0,
      collectes: [
        { ...collection("c1", "2026-12-30", "transmis"), transmisLe: "2026-12-04T09:00:00Z" },
        { ...collection("c2", "2026-11-30", "valide"), valideLe: "2026-12-02T09:00:00Z" },
        collection("c3", "2026-12-14"),
      ],
    });
    expect(vue.historique.map((c) => c.quand)).toEqual(["Transmise le 4 déc.", "Validée le 2 déc.", "Échéance dans 5 jours"]);
  });
});
