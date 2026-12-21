import { describe, expect, it } from "vitest";
import type { Facture, FactureEinvoice } from "@/types";
import { cherche, chronologieEinvoice, composerAdresse, compteurs, garde, gesteEi, manquesClientEinvoice, modifiable, nomMois, numeroCourt, parMois } from "./facturationCarnet";

// Données SYNTHÉTIQUES uniquement.
const ei = (statut: FactureEinvoice["statut"]): FactureEinvoice => ({ statut, genereLe: "2026-03-02T09:00:00Z", sha256: "x" });
const facture = (p: Partial<Facture>): Facture => ({
  id: "f", societeId: "s1", societeNom: "Atlas Négoce", clientAdresse: "", clientTva: "", clientRne: "", numero: "2026-0001",
  dateEmission: "2026-03-01", echeance: null, tvaTaux: 19, timbre: 1, statut: "emise", payeLe: null, signeeLe: null, note: "",
  totalHt: 100, tva: 19, netAPayer: 120, creeLe: "2026-03-01", einvoice: null, lignes: [], ...p,
});

describe("facturation, le carnet à souches", () => {
  it("donne le prochain geste de la chaîne électronique", () => {
    expect(gesteEi(facture({}))).toBe("preparer");
    expect(gesteEi(facture({ einvoice: ei("prete") }))).toBe("signer");
    expect(gesteEi(facture({ einvoice: ei("signee") }))).toBe("deposer");
    expect(gesteEi(facture({ einvoice: ei("deposee") }))).toBe("actualiser");
    expect(gesteEi(facture({ einvoice: ei("rejetee") }))).toBe("rouvrir");
    expect(gesteEi(facture({ einvoice: ei("validee") }))).toBeNull();
    expect(gesteEi(facture({ statut: "annulee" }))).toBeNull();
  });

  it("ne laisse modifier qu'une facture émise dont le message n'est ni signé ni déposé", () => {
    expect(modifiable(facture({}))).toBe(true);
    expect(modifiable(facture({ einvoice: ei("prete") }))).toBe(true);
    expect(modifiable(facture({ einvoice: ei("signee") }))).toBe(false);
    expect(modifiable(facture({ statut: "payee" }))).toBe(false);
  });

  // Une facture payée doit quand même être signée et déposée chez TTN.
  it("filtre et compte selon l'en-tête", () => {
    const fs = [
      facture({ id: "a" }),
      facture({ id: "b", einvoice: ei("signee") }),
      facture({ id: "c", einvoice: ei("rejetee") }),
      facture({ id: "d", echeance: "2026-03-10", netAPayer: 80 }),
      facture({ id: "e", statut: "payee", netAPayer: 999 }),
    ];
    const jour = "2026-04-01";
    expect(fs.filter((f) => garde(f, "signer", jour)).map((f) => f.id)).toEqual(["a", "d", "e"]);
    expect(fs.filter((f) => garde(f, "deposer", jour)).map((f) => f.id)).toEqual(["b"]);
    expect(fs.filter((f) => garde(f, "rejetees", jour)).map((f) => f.id)).toEqual(["c"]);
    expect(fs.filter((f) => garde(f, "retard", jour)).map((f) => f.id)).toEqual(["d"]);
    expect(compteurs(fs, jour)).toEqual({ signer: 3, deposer: 1, rejetees: 1, retard: 1, aEncaisser: 440 });
  });

  it("cherche sans tenir compte des accents, dans le client et les lignes", () => {
    const f = facture({ lignes: [{ description: "Tenue de comptabilité", quantite: 1, montantHt: 100 } as Facture["lignes"][number]] });
    expect(cherche(f, "negoce")).toBe(true);
    expect(cherche(f, "COMPTABILITE")).toBe(true);
    expect(cherche(f, "paie")).toBe(false);
  });

  it("range les souches par mois, le plus récent d'abord, n° croissants, sans compter les annulées", () => {
    const mois = parMois([
      facture({ numero: "2026-0009", dateEmission: "2026-02-10" }),
      facture({ numero: "2026-0010", dateEmission: "2026-03-01" }),
      facture({ numero: "2026-0012", dateEmission: "2026-03-20", statut: "annulee" }),
    ]);
    expect(mois.map((m) => m.mois)).toEqual(["2026-03", "2026-02"]);
    expect(mois[0].factures.map((f) => f.numero)).toEqual(["2026-0010", "2026-0012"]);
    expect(mois[0].total).toBe(120);
    expect(nomMois("2026-03")).toBe("mars 2026");
    expect(numeroCourt("2026-0045")).toBe("0045");
  });

  it("dit ce qu'il manque au client pour une facture électronique", () => {
    expect(manquesClientEinvoice({ tva: "", adresseRue: "", ville: "", codePostal: "" })).toEqual(["matricule fiscal valide", "adresse (rue, ville, code postal)"]);
    expect(manquesClientEinvoice({ tva: "0736202XAM000", adresseRue: "1 rue A", ville: "Tunis", codePostal: "1000" })).toEqual([]);
  });

  it("compose l'adresse du cabinet, sinon reprend la ligne libre", () => {
    expect(composerAdresse({ rue: "1 rue A", codePostal: "1000", ville: "Tunis", adresse: "ancienne" })).toBe("1 rue A, 1000 Tunis");
    expect(composerAdresse({ rue: "", codePostal: "", ville: "", adresse: "ancienne" })).toBe("ancienne");
  });

  it("arrête la chronologie au rejet", () => {
    const etapes = chronologieEinvoice(ei("rejetee"));
    expect(etapes.map((e) => e.etat)).toEqual(["fait", "fait", "fait", "rejet"]);
    expect(chronologieEinvoice(null).map((e) => e.etat)).toEqual(["suivante", "avenir", "avenir", "avenir"]);
  });
});
