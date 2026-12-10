import { describe, expect, it } from "vitest";
import type { Collecte, Employe, Societe } from "@/types";
import { collecteDuMois, enPhrase, manquesSociete, rangerCartes, villeDe } from "./cartesVisite";

const societe = (p: Partial<Societe>): Societe => ({
  id: "s1",
  raisonSociale: "Atlas Conseil",
  rne: "1458963K",
  tva: "1458963/K/A/M/000",
  theme: "PME",
  code: "ATL",
  statut: "actif",
  telephone: "71 000 000",
  email: "contact@atlas.tn",
  adresse: "12 rue du Lac, 1053 Tunis",
  adresseRue: "12 rue du Lac",
  ville: "Tunis",
  codePostal: "1053",
  creeLe: "2024-01-01T00:00:00.000Z",
  ...p,
});
const employe = (p: Partial<Employe>): Employe => ({
  id: "e1",
  nom: "Ben Ali",
  prenom: "Ines",
  identifiant: "i.benali",
  type: "Comptable",
  role: "collaborateur",
  email: "ines@cabinet.tn",
  statut: "actif",
  societesAssignees: ["s1"],
  permissions: { consulterDossiers: true, deposerFichiers: true, modifierSocietes: false, supprimer: false, messagerie: true },
  creeLe: "2024-01-01T00:00:00.000Z",
  ...p,
});

describe("cartes de visite", () => {
  it("dit ce qui manque, en phrase", () => {
    expect(manquesSociete(societe({ email: "", tva: "" }), 0, 1)).toEqual(["un compte client", "l'e-mail", "le matricule fiscal"]);
    expect(manquesSociete(societe({ theme: "Association", tva: "" }), 1, 1)).toEqual([]);
    expect(enPhrase(["a", "b", "c"])).toBe("a, b et c");
    expect(enPhrase(["a"])).toBe("a");
  });

  it("retrouve la ville d'une ancienne adresse sans le pays", () => {
    expect(villeDe(societe({ ville: "", adresse: "Route de Gabès, Sfax, Tunisie" }))).toBe("Sfax");
    expect(villeDe(societe({ ville: "", adresse: "Tunisie" }))).toBe("");
  });

  it("range les fiches : à compléter devant, complètes, et la pile en sommeil", () => {
    const client = employe({ id: "c1", role: "societe_employe", societeId: "s1", societesAssignees: [] });
    const r = rangerCartes({
      societes: [societe({}), societe({ id: "s2", code: "CDG", raisonSociale: "Carthage" }), societe({ id: "s3", statut: "inactif" })],
      employes: [employe({}), client],
      collectes: [],
      mois: "Décembre 2026",
      aujourdhui: new Date("2026-12-09"),
      recherche: "",
    });
    expect(r.completes.map((c) => c.societe.id)).toEqual(["s1"]);
    expect(r.aCompleter.map((c) => c.societe.id)).toEqual(["s2"]);
    expect(r.aCompleter[0].manques).toContain("un collaborateur pour la suivre");
    expect(r.sommeil.map((c) => c.societe.id)).toEqual(["s3"]);
  });

  it("écrit l'état de la collecte du mois, retard compris", () => {
    const c = { statut: "brouillon", echeance: "2026-12-05", periode: "Décembre 2026", societeId: "s1" } as Collecte;
    expect(collecteDuMois(c, "Décembre 2026", new Date("2026-12-09T10:00:00"))).toEqual({ libelle: "Décembre en retard de 4 jours", ton: "retard" });
    expect(collecteDuMois({ ...c, statut: "transmis", echeance: "2026-12-20" }, "Décembre 2026", new Date("2026-12-09"))?.ton).toBe("valider");
  });
});
