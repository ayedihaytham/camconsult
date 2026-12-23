import { describe, expect, it } from "vitest";
import { coursAutoInitial } from "@/lib/coursStock";
import type { StockMouvementInput } from "@/store/stock";
import type { StockLigne, StockMouvement } from "@/types";
import { appliquerChamps, avecCoursDeRepli, coursCompletes, avecTauxDouane, bilanLot, commeLot, manquesLot, margeTotale, nomDuLot, piles, recalculerLigne } from "./fiches";

const ligne = (montantDevise: number, patch: Partial<StockLigne> = {}): StockLigne => ({ designation: "CIMENT", quantite: 1, prixUnitaire: montantDevise, montantDevise, montantTnd: 0, ...patch });

const lot = (patch: Partial<StockMouvement> = {}): StockMouvement =>
  commeLot({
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
  } as unknown as StockMouvementInput);

describe("taux de change de la douane", () => {
  const base = (patch: Partial<StockMouvementInput>) =>
    ({ douaneTauxChange: 0, achatCours: 0, venteCours: 0, achatLignes: [ligne(1000)], venteLignes: [ligne(2000)], ...patch }) as StockMouvementInput;

  it("s'applique aux cours de l'achat et de la vente quand ils sont vides, et recalcule les dinars", () => {
    const r = avecTauxDouane(base({}), 3.2842);
    expect(r.douaneTauxChange).toBe(3.2842);
    expect(r.achatCours).toBe(3.2842);
    expect(r.venteCours).toBe(3.2842);
    expect(r.achatLignes[0].montantTnd).toBe(3284.2);
    expect(r.venteLignes[0].montantTnd).toBe(6568.4);
  });

  it("suit une correction du taux quand les cours suivaient déjà l'ancien taux", () => {
    const r = avecTauxDouane(base({ douaneTauxChange: 3.2, achatCours: 3.2, venteCours: 3.2 }), 3.3);
    expect(r.achatCours).toBe(3.3);
    expect(r.venteCours).toBe(3.3);
  });

  it("remplace un cours resté automatique, jamais un cours saisi sur la facture", () => {
    const r = avecTauxDouane(base({ achatCours: 3.5, venteCours: 3.6 }), 3.3, { achat: true, vente: false, achatUsd: true, venteUsd: true });
    expect(r.achatCours).toBe(3.3);
    expect(r.venteCours).toBe(3.6);
  });

  it("ne touche pas aux cours quand le taux est effacé", () => {
    const r = avecTauxDouane(base({ douaneTauxChange: 3.2, achatCours: 3.2, venteCours: 3.2 }), 0);
    expect(r.douaneTauxChange).toBe(0);
    expect(r.achatCours).toBe(3.2);
  });
});

describe("cours moyen du mois, en repli", () => {
  const tables = {
    devises: [{ code: "EUR", libelle: "Euro", unite: 1, ordre: 1 }],
    cours: [{ devise: "EUR", annee: 2023, mois: 1, cours: 3.3167 }],
  };
  const saisie = (patch: Partial<StockMouvementInput>) => ({ ...lot(), achatCours: 0, achatCoursUsd: 0, ...patch }) as StockMouvementInput;

  it("s'applique à une facture en devise sans cours, pour le mois de sa date", () => {
    const r = avecCoursDeRepli(saisie({ achatDevise: "EUR", achatDate: "2023-01-04" }), coursAutoInitial(), tables as never);
    expect(r.achatCours).toBeCloseTo(3.3167, 4);
  });

  it("n'écrase pas un cours saisi à la main", () => {
    const auto = { ...coursAutoInitial(), achat: false };
    const r = avecCoursDeRepli(saisie({ achatDevise: "EUR", achatDate: "2023-01-04", achatCours: 3.268 }), auto, tables as never);
    expect(r.achatCours).toBe(3.268);
  });

  it("ne change rien sans cours pour ce mois", () => {
    const r = avecCoursDeRepli(saisie({ achatDevise: "EUR", achatDate: "2023-06-01" }), coursAutoInitial(), tables as never);
    expect(r.achatCours).toBe(0);
  });
});

describe("une ligne de produit", () => {
  it("montant = quantité × P.U., dinars = montant × cours", () => {
    expect(recalculerLigne(ligne(0, { quantite: 4, prixUnitaire: 2.5 }), 3)).toMatchObject({ montantDevise: 10, montantTnd: 30 });
  });
  it("garde un montant saisi sans P.U.", () => {
    expect(recalculerLigne(ligne(120, { prixUnitaire: 0 }), 0)).toMatchObject({ montantDevise: 120 });
  });
});

describe("ce qui manque à un lot", () => {
  it("rien pour un lot acheté, vendu, numéroté et pourvu de ses pièces", () => {
    expect(manquesLot(lot())).toEqual([]);
  });

  it("un lot acheté et pas encore vendu n'est pas incomplet", () => {
    expect(manquesLot(lot({ venteDate: null, venteNumFacture: "", client: "", venteLignes: [], venteDocDataUrl: "" } as Partial<StockMouvement>))).toEqual([]);
  });

  it("une vente sans achat demande l'achat", () => {
    const m = lot({ achatDate: null, achatNumFacture: "", fournisseur: "", achatLignes: [], achatDocDataUrl: "" } as Partial<StockMouvement>);
    expect(manquesLot(m).map((x) => x.cle)).toEqual(["achat"]);
  });

  it("dans l'ordre : marchandise, numéro, produits, cours en devise, déclaration, pièces", () => {
    const m = lot({ natureMarchandise: "", achatNumFacture: "", venteLignes: [], venteDevise: "EUR", douaneDate: "2026-01-10", venteDocDataUrl: "" } as Partial<StockMouvement>);
    expect(manquesLot(m).map((x) => x.cle)).toEqual(["nature", "numero-achat", "produits-vente", "cours-vente", "numero-douane", "pieces"]);
    expect(manquesLot(m).at(-1)).toMatchObject({ cote: "vente", libelle: "Pièce vente, douane à joindre" });
  });

  it("signale une facture en double", () => {
    expect(manquesLot(lot(), { achat: new Set(["FA-1"]), vente: new Set() }).map((x) => x.cle)).toEqual(["doublon-achat"]);
  });
});

describe("bilan, piles et marge", () => {
  it("écart et marge seulement quand achat et vente existent", () => {
    expect(bilanLot(lot())).toMatchObject({ achat: { quantite: 10, montantTnd: 1000 }, vente: { quantite: 10, montantTnd: 1500 }, marge: 500 });
    expect(bilanLot(lot({ venteDate: null, venteNumFacture: "", client: "", venteLignes: [], venteDocDataUrl: "" } as Partial<StockMouvement>))).toMatchObject({ vente: null, ecart: null, marge: null });
  });

  it("les lots à compléter passent devant, dans l'ordre", () => {
    const a = lot({ id: "a" } as Partial<StockMouvement>);
    const b = lot({ id: "b", natureMarchandise: "" } as Partial<StockMouvement>);
    const c = lot({ id: "c" } as Partial<StockMouvement>);
    const r = piles([a, b, c]);
    expect(r.aCompleter.map((x) => x.id)).toEqual(["b"]);
    expect(r.complets.map((x) => x.id)).toEqual(["a", "c"]);
  });

  it("la marge totale compte les lots chiffrés et signale les autres", () => {
    const sansCours = lot({ venteDevise: "EUR", venteCours: 0, venteLignes: [ligne(1500, { quantite: 10, montantTnd: 0 })] } as Partial<StockMouvement>);
    expect(margeTotale([lot(), lot(), sansCours])).toEqual({ marge: 1000, inconnus: 1 });
  });
});

describe("champs lus sur une pièce", () => {
  it("ce qui est lu remplace, ce qui manque est gardé, et la marchandise vide reprend le premier produit", () => {
    const vide = { ...lot(), natureMarchandise: "", fournisseur: "ANCIEN", achatNumFacture: "" } as StockMouvementInput;
    const r = appliquerChamps(vide, "achat", { numFacture: "FA-9", lignes: [ligne(200, { designation: "SABLE" })] } as never, coursAutoInitial(), { cours: [], devises: [] });
    expect(r).toMatchObject({ achatNumFacture: "FA-9", fournisseur: "ANCIEN", natureMarchandise: "SABLE" });
    expect(r.achatLignes[0].designation).toBe("SABLE");
  });

  it("le taux lu sur la déclaration passe aux cours vides", () => {
    const r = appliquerChamps({ ...lot(), achatDevise: "USD" } as StockMouvementInput, "douane", { numDeclaration: "D-1", tauxChange: 3.1 } as never, coursAutoInitial(), { cours: [], devises: [] });
    expect(r).toMatchObject({ douaneNumDeclaration: "D-1", douaneTauxChange: 3.1, achatCours: 3.1 });
  });
});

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

describe("nomDuLot", () => {
  it("suit les produits corrigés sur la fiche (vente, puis achat), sinon la marchandise du lot", () => {
    const m = lot({ natureMarchandise: "CIMENT PORTLAND Origine: Tunisie Mode de paiement: chèque", venteLignes: [ligne(10, { designation: "CIMENT PORTLAND" })], achatLignes: [] });
    expect(nomDuLot(m)).toBe("CIMENT PORTLAND");
    expect(nomDuLot(lot({ natureMarchandise: "SABLE", venteLignes: [], achatLignes: [] }))).toBe("SABLE");
  });
});
