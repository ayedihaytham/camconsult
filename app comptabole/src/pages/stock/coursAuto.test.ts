import { describe, expect, it } from "vitest";
import type { StockLigne, StockMouvement } from "@/types";
import { coursCompletes } from "./coursAuto";

const ligne = (montantDevise: number, patch: Partial<StockLigne> = {}): StockLigne => ({ designation: "CIMENT", quantite: 1, prixUnitaire: montantDevise, montantDevise, montantTnd: 0, ...patch });

const lot = (patch: Partial<StockMouvement> = {}): StockMouvement =>
  ({
    id: "l1", ordre: 0, ecart: 0, ecartUnite: "", ecartParDesignation: [], creeLe: "", majLe: "",
    societeId: "s1",
    natureMarchandise: "CIMENT",
    achatDate: "2026-01-04",
    achatNumFacture: "FA-1",
    fournisseur: "CIMENTS DU NORD",
    achatDevise: "TND",
    achatCours: 0,
    achatLignes: [ligne(1000, { quantite: 10, unite: "T", montantTnd: 1000 })],
    achatDocDataUrl: "data:a",
    venteDate: "2026-02-01",
    venteNumFacture: "FV-1",
    client: "BATIR",
    venteDevise: "TND",
    venteCours: 0,
    venteLignes: [ligne(1500, { quantite: 10, unite: "T", montantTnd: 1500 })],
    venteDocDataUrl: "data:v",
    douaneNumDeclaration: "",
    douaneDate: null,
    douaneTypeDeclaration: "",
    douaneTauxChange: 0,
    douaneValeurTnd: 0,
    douanePtfn: 0,
    douaneExportateur: "",
    douaneImportateur: "",
    note: "",
    ...patch,
  }) as unknown as StockMouvement;

describe("cours appliqués aux lots déjà enregistrés", () => {
  const tables = {
    devises: [{ code: "EUR", libelle: "Euro", unite: 1 }],
    cours: [{ devise: "EUR", annee: 2026, mois: 1, cours: 3.3 }, { devise: "EUR", annee: 2026, mois: 2, cours: 3.4 }],
  } as never;
  const enEuros = (patch: Partial<StockMouvement> = {}) => lot({ achatDevise: "EUR", venteDevise: "EUR", ...patch });

  it("sans cours ni douane : le cours moyen du mois de chaque facture", () => {
    const r = coursCompletes(enEuros(), tables);
    expect(r?.achatCours).toBe(3.3);
    expect(r?.venteCours).toBe(3.4);
    expect(r?.achatLignes[0].montantTnd).toBe(3300);
  });

  it("le taux de la douane passe avant le cours du mois", () => {
    const r = coursCompletes(enEuros({ douaneTauxChange: 3.25 }), tables);
    expect(r?.achatCours).toBe(3.25);
    expect(r?.venteCours).toBe(3.25);
  });

  it("le cours de la facture n'est jamais remplacé ; rien à faire renvoie null", () => {
    const r = coursCompletes(enEuros({ achatCours: 3.1 }), tables);
    expect(r?.achatCours).toBe(3.1);
    expect(r?.venteCours).toBe(3.4);
    expect(coursCompletes(enEuros({ achatCours: 3.1, venteCours: 3.2 }), tables)).toBeNull();
    expect(coursCompletes(lot(), tables)).toBeNull();
  });

  it("un côté sans pièce (lot pas encore vendu) n'est pas touché", () => {
    const r = coursCompletes(enEuros({ venteDate: null, venteNumFacture: "", client: "", venteLignes: [], venteDocDataUrl: "" } as never), tables);
    expect(r?.achatCours).toBe(3.3);
    expect(r?.venteCours).toBe(0);
  });
});
