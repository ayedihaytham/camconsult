import { describe, expect, it } from "vitest";
import { mouvementVide } from "@/lib/stockLot";
import { bilanLot, commeLot, manquesLot, versSaisie } from "@/lib/stock/fiches";
import { ecartsParLot, grouperLots } from "./groupes";

const ligne = (quantite: number, prix: number, cours: number) => ({ designation: "Tissu", quantite, prixUnitaire: prix, montantDevise: quantite * prix, montantTnd: quantite * prix * cours, unite: "" });
const vente = { ...commeLot({ ...mouvementVide("s"), natureMarchandise: "Tissu", venteNumFacture: "V1", client: "Client (démo)", venteDevise: "TND", venteCours: 1, venteLignes: [ligne(120, 10, 1)] }), id: "lot" };
const premier = { ...vente, achatNumFacture: "A1", fournisseur: "Un (démo)", achatDevise: "TND", achatCours: 1, achatLignes: [ligne(80, 5, 1)], ecart: -40 };
const second = { ...commeLot({ ...mouvementVide("s"), lotId: "lot", achatNumFacture: "A2", fournisseur: "Deux (démo)", achatDevise: "USD", achatCours: 3, achatLignes: [ligne(30, 2, 3)] }), id: "plus", ecart: 30 };

describe("un lot à plusieurs factures d'achat", () => {
  const [lot, ...autres] = grouperLots([premier, second]);

  it("n'affiche qu'un lot, aux quantités et montants additionnés, chaque achat à son cours", () => {
    expect(autres).toHaveLength(0);
    expect(lot.fournisseur).toBe("2 fournisseurs");
    const b = bilanLot(lot);
    expect(b.achat).toEqual({ quantite: 110, montantTnd: 580 });
    expect(b.ecart).toBe(-10);
    expect(b.marge).toBe(620);
  });

  it("demande l'achat qui manque et la pièce de la facture ajoutée", () => {
    const manques = manquesLot(lot);
    expect(manques.map((x) => x.cle)).toContain("couverture");
    expect(manques.find((x) => x.cle === "piece-plus")?.mouvementId).toBe("plus");
  });

  it("enregistre le lot d'origine, jamais la réunion affichée", () => {
    expect(lot.brut).toBe(premier);
    expect(versSaisie(lot)).not.toHaveProperty("achats");
    expect(versSaisie(lot)).not.toHaveProperty("brut");
  });

  it("porte l'écart du lot sur sa première ligne du récapitulatif", () => {
    expect(ecartsParLot([premier, second]).map((m) => m.ecart)).toEqual([-10, 0]);
  });

  it("laisse seul un achat dont le lot n'existe plus", () => {
    expect(grouperLots([second])).toEqual([second]);
  });
});
