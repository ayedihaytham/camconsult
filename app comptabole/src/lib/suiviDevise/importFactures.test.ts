import { describe, expect, it } from "vitest";
import { lireFacturesClasseur } from "./importFactures";
import type { SuiviDeviseLot } from "@/types";

const lots = [{ id: "L1", libelle: "LC 4000 t" } as SuiviDeviseLot];

describe("import Excel des factures d'une fiche", () => {
  it("trouve l'en-tête sous un titre, lit dates, nombres et lot ; écarte les lignes vides et le total", () => {
    const raw = [
      ["Ventes RUSPINA 2026"],
      [],
      ["N° Facture", "Date", "Désignation", "Qté", "P.U", "Montant", "Lot"],
      ["94/2026", "10/02/2026", "Huile", "20", "4000", 80000, ""],
      ["LC-1", new Date(2026, 3, 2), "Huile", 100, "4 100,5", "", "lc 4000 T"],
      ["", "", "", "", "", "", ""],
      ["", "", "TOTAL", "", "", 490050, ""],
    ];
    const f = lireFacturesClasseur(raw, lots);
    expect(f).toHaveLength(2);
    expect(f[0]).toMatchObject({ nFacture: "94/2026", dateFacture: "2026-02-10", designationProduit: "Huile", qteTonnes: 20, pu: 4000, montantTotal: 80000, lotId: null });
    // Montant sans valeur (formule jamais calculée) : Qté × PU ; le lot se retrouve sans casse ni accents.
    expect(f[1]).toMatchObject({ nFacture: "LC-1", dateFacture: "2026-04-02", pu: 4100.5, montantTotal: 410050, lotId: "L1" });
  });

  it("sans colonne Montant dans les dix premières lignes, rien n'est lu", () => {
    expect(lireFacturesClasseur([["N° Facture", "Date"], ["1", "2026-01-01"]], lots)).toEqual([]);
  });
});
