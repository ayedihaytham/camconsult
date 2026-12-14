import { describe, expect, it } from "vitest";
import type { Employe, HonoraireLigne, HonoraireRecapClient } from "@/types";
import { clientsAffiches, compteursHonoraires, joursDepuis, ligneOuverte, responsablesDe, sansReglementRecent, totauxCompte } from "./compte";

// Données SYNTHÉTIQUES uniquement.
const client = (p: Partial<HonoraireRecapClient>): HonoraireRecapClient => ({
  societeId: "s", raisonSociale: "Atlas Négoce", code: "ATL", statut: "actif", nbLignes: 1, declare: 0, honoraires: 0, total: 0, reglements: 0, solde: 0, dernierReglement: null, ...p,
});
const ligne = (p: Partial<HonoraireLigne>): HonoraireLigne => ({
  id: "l", societeId: "s", ordre: 0, type: "declaration", nature: "TVA", periode: "", libelle: "", cnss: "", numQuittance: "", montantDeclaration: 0, honoraire: 0,
  reglement: 0, dateReglement: null, note: "", pieceNom: "", pieceFormat: "", pieceTaille: "", aPiece: false, total: 0, solde: 0, ...p,
} as HonoraireLigne);
const jour = "2026-04-30";

describe("honoraires, le compte courant", () => {
  it("compte les jours et repère les clients sans règlement récent", () => {
    expect(joursDepuis("2026-04-01", jour)).toBe(29);
    expect(sansReglementRecent({ solde: 100, dernierReglement: null }, jour)).toBe(true);
    expect(sansReglementRecent({ solde: 100, dernierReglement: "2026-04-01" }, jour)).toBe(false);
    expect(sansReglementRecent({ solde: 100, dernierReglement: "2026-01-02" }, jour)).toBe(true);
    expect(sansReglementRecent({ solde: 0, dernierReglement: null }, jour)).toBe(false);
  });

  it("filtre, cherche et totalise sans que les avances réduisent les soldes dus", () => {
    const recap = [
      client({ societeId: "a", solde: 300, dernierReglement: "2026-04-10" }),
      client({ societeId: "b", raisonSociale: "Béta Services", code: "BET", solde: 200 }),
      client({ societeId: "c", raisonSociale: "Cèdre", code: "CED", solde: -50 }),
    ];
    expect(clientsAffiches(recap, "doivent", "", jour).map((c) => c.societeId)).toEqual(["a", "b"]);
    expect(clientsAffiches(recap, "anciens", "", jour).map((c) => c.societeId)).toEqual(["b"]);
    expect(clientsAffiches(recap, null, "beta", jour).map((c) => c.societeId)).toEqual(["b"]);
    expect(compteursHonoraires(recap, jour)).toEqual({ debiteurs: 2, anciens: 1, aRecevoir: 500 });
  });

  it("trouve la ligne depuis laquelle le client doit", () => {
    const lignes = [
      ligne({ id: "1", total: 100, solde: 100 }),
      ligne({ id: "2", total: 0, reglement: 100, dateReglement: "2026-02-01", solde: 0 }),
      ligne({ id: "3", total: 80, solde: 80 }),
      ligne({ id: "4", total: 50, solde: 130 }),
    ];
    expect(ligneOuverte(lignes)?.id).toBe("3");
    expect(ligneOuverte(lignes.slice(0, 2))).toBeNull();
  });

  it("totalise un compte avec son dernier règlement", () => {
    const t = totauxCompte([
      ligne({ montantDeclaration: 500, honoraire: 50, solde: 550 }),
      ligne({ reglement: 300, dateReglement: "2026-03-05", solde: 250 }),
      ligne({ reglement: 100, dateReglement: "2026-02-01", solde: 150 }),
    ]);
    expect(t).toEqual({ declare: 500, honoraires: 50, reglements: 400, solde: 150, dernierReglement: "2026-03-05" });
  });

  it("n'envoie l'état qu'au responsable actif de la société", () => {
    const e = (p: Partial<Employe>) => ({ id: "e", role: "societe_employe", societeId: "s1", delegue: false, statut: "actif", ...p }) as Employe;
    const liste = [e({ id: "r" }), e({ id: "d", delegue: true }), e({ id: "i", statut: "inactif" } as Partial<Employe>), e({ id: "x", societeId: "s2" }), e({ id: "a", role: "collaborateur" })];
    expect(responsablesDe(liste, "s1").map((x) => x.id)).toEqual(["r"]);
  });
});
