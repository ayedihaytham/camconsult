import { describe, expect, it } from "vitest";
import { employee, society, task } from "@/lib/dashboard/dashboardFixtures.test-support";
import { chercherFiches, construireFiches, jourCourt, libelleActivite, libellePrevue, rangerFiches } from "./boiteAFiches";

const fiches = (taches = [task("a")], presence = new Map<string, boolean>()) =>
  construireFiches({ taches, societes: [society()], employes: [{ ...employee(), prenom: "Amira", nom: "Ben Salah" }], presence });

describe("boîte à fiches", () => {
  it("écrit les dates courtes sans dépendre du fuseau", () => {
    expect(jourCourt("2026-12-05")).toBe("5 déc.");
    expect(jourCourt("2026-01-31T23:30:00Z")).toBe("31 janv.");
  });

  it("libelle les dates prévues sans jamais parler de retard", () => {
    expect(libellePrevue(null, "2026-12-10")).toBeNull();
    expect(libellePrevue("2026-12-10", "2026-12-10")).toBe("Prévue le 10 déc.");
    expect(libellePrevue("2026-12-05", "2026-12-17")).toBe("Prévue du 5 au 17 déc.");
    expect(libellePrevue("2026-11-28", "2026-12-03")).toBe("Prévue du 28 nov. au 3 déc.");
  });

  it("donne le dernier fait daté de la tâche", () => {
    const t = task("a");
    expect(libelleActivite({ ...t, statut: "termine", termineLe: "2026-09-29T10:00:00Z" })).toBe("Terminée le 29 sept.");
    expect(libelleActivite(t)).toBe("Modifiée le 28 sept.");
    expect(libelleActivite({ ...t, majLe: t.creeLe })).toBe("Créée le 1 sept.");
  });

  it("construit la fiche : société, personne, présence, origine", () => {
    const [f] = fiches([{ ...task("a"), module: "collectes", origine: "societe" }], new Map([["emp-1", true]]));
    expect(f.societe).toBe("Société soc-1");
    expect(f.personne).toEqual({ nom: "Amira Ben Salah", enLigne: true });
    expect(f.deLaSociete).toBe(true);
    expect(f.module).not.toBeNull();
    const [sans, retire] = fiches([task("b", "a_faire", null), { ...task("c"), assigneId: "parti", societeId: "inconnue" }]);
    expect(sans.personne).toBeNull();
    expect(retire.personne).toEqual({ nom: "Collaborateur retiré", enLigne: null });
    expect(retire.societe).toBe("Société supprimée");
  });

  it("cherche sans accents dans le titre, la société et la personne", () => {
    const liste = fiches([{ ...task("a"), titre: "Contrôle TVA" }, { ...task("b"), titre: "Rapprochement" }]);
    expect(chercherFiches(liste, "controle").map((f) => f.tache.id)).toEqual(["a"]);
    expect(chercherFiches(liste, "ben salah")).toHaveLength(2);
    expect(chercherFiches(liste, "  ")).toHaveLength(2);
  });

  it("range par intercalaire : début prévu d'abord, puis le plus récent ; terminées par date de fin", () => {
    const rayons = rangerFiches(
      fiches([
        { ...task("recent"), majLe: "2026-09-29T08:00:00Z" },
        { ...task("ancien"), majLe: "2026-09-20T08:00:00Z" },
        { ...task("planifie"), debutPrevu: "2026-10-02", finPrevue: "2026-10-04" },
        { ...task("tot"), debutPrevu: "2026-09-01", finPrevue: "2026-09-04" },
        { ...task("fin1", "termine"), termineLe: "2026-09-10T08:00:00Z" },
        { ...task("fin2", "termine"), termineLe: "2026-09-25T08:00:00Z" },
        task("todo", "a_faire"),
      ]),
    );
    expect(rayons.en_cours.map((f) => f.tache.id)).toEqual(["tot", "planifie", "recent", "ancien"]);
    expect(rayons.termine.map((f) => f.tache.id)).toEqual(["fin2", "fin1"]);
    expect(rayons.a_faire.map((f) => f.tache.id)).toEqual(["todo"]);
  });
});

describe("tris d'app comptabole dans la boîte", () => {
  it("trie chaque intercalaire par échéance (sans date à la fin), par titre ou par mise à jour", async () => {
    const { trierRayons } = await import("./boiteAFiches");
    const f = (titre: string, finPrevue: string | null, majLe: string) => ({ tache: { titre, finPrevue, majLe } }) as unknown as import("./boiteAFiches").Fiche;
    const rayons = { a_faire: [f("Bilan", null, "2026-12-03"), f("Avance", "2026-12-20", "2026-12-01"), f("Clôture", "2026-12-10", "2026-12-05")], en_cours: [], termine: [] };
    expect(trierRayons(rayons, "echeance").a_faire.map((x) => x.tache.titre)).toEqual(["Clôture", "Avance", "Bilan"]);
    expect(trierRayons(rayons, "titre").a_faire.map((x) => x.tache.titre)).toEqual(["Avance", "Bilan", "Clôture"]);
    expect(trierRayons(rayons, "maj").a_faire.map((x) => x.tache.titre)).toEqual(["Clôture", "Bilan", "Avance"]);
    expect(trierRayons(rayons, "boite")).toBe(rayons);
  });
});
