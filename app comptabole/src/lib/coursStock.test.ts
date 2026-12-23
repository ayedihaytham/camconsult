import { describe, expect, it } from "vitest";
import { completerCours, coursAutoInitial, coursPerimes, coursTndDeRepli, coursUsdDeRepli, montantCote, origineCours } from "./coursStock";
import type { CoursChange, DeviseChange, StockLigne } from "@/types";

const devises: DeviseChange[] = [
  { code: "USD", libelle: "Dollar", unite: 1, ordre: 1 },
  { code: "EUR", libelle: "Euro", unite: 1, ordre: 2 },
  { code: "JPY", libelle: "Yen", unite: 1000, ordre: 3 },
];
const cours: CoursChange[] = [
  { devise: "USD", annee: 2026, mois: 3, cours: 3 },
  { devise: "EUR", annee: 2026, mois: 3, cours: 3.3 },
  { devise: "JPY", annee: 2026, mois: 3, cours: 20 },
];
const tables = { cours, devises };
const ligne = (montantDevise: number, montantTnd = 0): StockLigne => ({ designation: "P", quantite: 1, prixUnitaire: montantDevise, montantDevise, montantTnd });

const mouvement = (patch: Record<string, unknown> = {}) => ({
  achatDate: "2026-03-15" as string | null,
  achatDevise: "EUR",
  achatCours: 0,
  achatCoursUsd: 0,
  achatLignes: [ligne(1000)],
  venteDate: "2026-03-20" as string | null,
  venteDevise: "EUR",
  venteCours: 0,
  venteCoursUsd: 0,
  venteLignes: [ligne(1200)],
  douaneTauxChange: 0,
  ...patch,
});

describe("cours de repli", () => {
  it("dinars : le taux de la douane passe avant le cours moyen du mois", () => {
    expect(coursTndDeRepli("EUR", "2026-03-15", 3.25, tables)).toEqual({ valeur: 3.25, source: "douane" });
    expect(coursTndDeRepli("EUR", "2026-03-15", 0, tables)).toEqual({ valeur: 3.3, source: "moyen" });
  });

  it("dinars : rien pour le dinar, une devise sans cours ou une date sans mois enregistré", () => {
    expect(coursTndDeRepli("TND", "2026-03-15", 0, tables)).toBeNull();
    expect(coursTndDeRepli("GBP", "2026-03-15", 0, tables)).toBeNull();
    expect(coursTndDeRepli("EUR", "2026-04-15", 0, tables)).toBeNull();
  });

  it("dinars : une devise cotée par 1000 est ramenée à l'unité", () => {
    expect(coursTndDeRepli("JPY", "2026-03-15", 0, tables)?.valeur).toBe(0.02);
  });

  it("dollar : jamais de cours croisé depuis le tableau en dinars (règle du 23/12/2026)", () => {
    expect(coursUsdDeRepli("EUR", "2026-03-15", tables)).toBeNull();
  });

  it("dollar : 1 pour le dollar, rien pour le dinar, rien sans cours du dollar ni cours en dinars", () => {
    expect(coursUsdDeRepli("USD", "2026-03-15", tables)).toBe(1);
    expect(coursUsdDeRepli("TND", "2026-03-15", tables)).toBeNull();
    expect(coursUsdDeRepli("EUR", "2026-04-15", tables)).toBeNull();
  });
});

describe("complétion des cours d'une facture", () => {
  it("sans cours ni douane : cours du mois du tableau en dinars, montants en dinars recalculés ; pas de cours dollar sans tableau en dollars", () => {
    const auto = coursAutoInitial();
    const r = completerCours(mouvement(), "achat", auto, tables);
    expect(r.achatCours).toBe(3.3);
    expect(r.achatCoursUsd).toBe(0);
    expect(r.achatLignes[0].montantTnd).toBe(3300);
    expect(r.venteCours).toBe(0); // l'autre côté n'est pas touché
  });

  it("avec un taux de douane : il passe avant le cours moyen du mois", () => {
    const r = completerCours(mouvement({ douaneTauxChange: 3.24 }), "vente", coursAutoInitial(), tables);
    expect(r.venteCours).toBe(3.24);
    expect(r.venteCoursUsd).toBe(0);
  });

  it("un cours saisi sur la facture n'est jamais remplacé, ni par la douane ni par le cours du mois ; le dollar ne s'en déduit pas", () => {
    const auto = { ...coursAutoInitial(), achat: false };
    const r = completerCours(mouvement({ achatCours: 3.6, douaneTauxChange: 3.24 }), "achat", auto, tables);
    expect(r.achatCours).toBe(3.6);
    expect(r.achatCoursUsd).toBe(0);
  });

  it("un cours automatique sans cours de repli s'efface (pas de dinars affichés), un cours saisi reste", () => {
    const r = completerCours(mouvement({ achatCours: 3.41, achatDate: "2026-07-01" }), "achat", coursAutoInitial(), tables);
    expect(r.achatCours).toBe(0);
    expect(r.achatLignes[0].montantTnd).toBe(0);
    const garde = completerCours(mouvement({ achatCours: 3.41, achatDate: "2026-07-01" }), "achat", { ...coursAutoInitial(), achat: false }, tables);
    expect(garde.achatCours).toBe(3.41);
  });

  it("un cours du dollar saisi à la main est gardé", () => {
    const auto = { ...coursAutoInitial(), achat: false, achatUsd: false };
    const r = completerCours(mouvement({ achatCours: 3.6, achatCoursUsd: 1.5 }), "achat", auto, tables);
    expect(r.achatCoursUsd).toBe(1.5);
  });

  it("un cours automatique est mis à jour quand la date change de mois, tant que personne ne l'a saisi", () => {
    const auto = coursAutoInitial();
    const mars = completerCours(mouvement(), "achat", auto, tables);
    const autre = [...cours, { devise: "EUR", annee: 2026, mois: 4, cours: 3.5 }, { devise: "USD", annee: 2026, mois: 4, cours: 3.1 }];
    const avril = completerCours({ ...mars, achatDate: "2026-04-02" }, "achat", auto, { cours: autre, devises, coursUsd: [{ devise: "EUR", annee: 2026, mois: 4, cours: 1.13 }] });
    expect(avril.achatCours).toBe(3.5);
    expect(avril.achatCoursUsd).toBe(1.13);
  });

  it("dinar : aucun cours", () => {
    const r = completerCours(mouvement({ achatDevise: "TND" }), "achat", coursAutoInitial(), tables);
    expect(r.achatCours).toBe(0);
    expect(r.achatCoursUsd).toBe(0);
  });
});

describe("montants dans la monnaie choisie", () => {
  it("dinars : somme des montants en dinars ; dollars : montant en devise × cours du dollar", () => {
    const lignes = [ligne(1000, 3300), ligne(500, 1650)];
    expect(montantCote(lignes, 1.1, "TND")).toBe(4950);
    expect(montantCote(lignes, 1.1, "USD")).toBe(1650);
    expect(montantCote(lignes, undefined, "USD")).toBe(0);
  });

  it("une facture en dollars vaut des dollars : son cours par rapport au dollar est 1, même non saisi", () => {
    const lignes = [ligne(1000, 3100), ligne(500, 1550)];
    expect(montantCote(lignes, undefined, "USD", { cours: 3.1, devise: "USD" })).toBe(1500);
    expect(montantCote(lignes, 0, "USD", { cours: 3.1, devise: "usd" })).toBe(1500);
    expect(montantCote(lignes, undefined, "USD", { cours: 3.3, devise: "EUR" })).toBe(0);
  });
});

describe("cours en dollars saisis dans « Cours de change »", () => {
  const coursUsd: CoursChange[] = [{ devise: "EUR", annee: 2026, mois: 3, cours: 1.0842 }];

  it("le cours en dollars vient du tableau en dollars du mois, et de lui seul", () => {
    expect(coursUsdDeRepli("EUR", "2026-03-15", { ...tables, coursUsd })).toBe(1.0842);
    expect(coursUsdDeRepli("EUR", "2026-04-15", { ...tables, coursUsd })).toBeNull();
    expect(coursUsdDeRepli("EUR", "2026-03-15", { cours, devises, coursUsd: [] })).toBeNull();
  });

  it("complète la facture avec le cours en dollars saisi, sans dépendre du cours en dinars", () => {
    const r = completerCours(mouvement(), "achat", coursAutoInitial(), { ...tables, coursUsd });
    expect(r.achatCoursUsd).toBe(1.0842);
    expect(r.achatCours).toBe(3.3);
  });

  it("une devise cotée par 1000 est ramenée à l'unité, comme en dinars", () => {
    const jpy: CoursChange[] = [{ devise: "JPY", annee: 2026, mois: 3, cours: 6.5 }];
    expect(coursUsdDeRepli("JPY", "2026-03-15", { ...tables, coursUsd: jpy })).toBe(0.0065);
  });
});

describe("jamais de cours en dinars calculé depuis le tableau en dollars (règle du 23/12/2026)", () => {
  const dev: DeviseChange[] = [
    { code: "USD", libelle: "Dollar", unite: 1, ordre: 1 },
    { code: "EUR", libelle: "Euro", unite: 1, ordre: 2 },
    { code: "TNC", libelle: "Dinars Tunisien", unite: 1, ordre: 3 },
  ];
  const usd: CoursChange[] = [
    { devise: "EUR", annee: 2026, mois: 4, cours: 1.17846 },
    { devise: "TNC", annee: 2026, mois: 4, cours: 0.34529 },
  ];

  it("sans tableau en dinars : aucun cours en dinars ; la douane et le tableau en dinars restent", () => {
    expect(coursTndDeRepli("EUR", "2026-04-30", 0, { cours: [], devises: dev, coursUsd: usd })).toBeNull();
    const t = { cours: [{ devise: "USD", annee: 2026, mois: 4, cours: 3 }], devises: dev, coursUsd: usd };
    expect(coursTndDeRepli("EUR", "2026-04-30", 0, t)).toBeNull();
    expect(coursTndDeRepli("USD", "2026-04-28", 0, t)).toEqual({ valeur: 3, source: "moyen" });
    expect(coursTndDeRepli("EUR", "2026-04-30", 3.4, t)).toEqual({ valeur: 3.4, source: "douane" });
  });

  it("repère les cours enregistrés par l'ancien calcul croisé, pas ceux de la douane, du bon tableau ou de la facture", () => {
    const t = { cours: [], devises: dev, coursUsd: usd };
    expect(coursPerimes("EUR", "2026-04-30", 3.412957, 0, 0, t)).toEqual({ tnd: true, usd: false });
    expect(coursPerimes("EUR", "2026-04-30", 3.412957, 0, 3.412957, t).tnd).toBe(false);
    expect(coursPerimes("EUR", "2026-04-30", 3.5, 0, 0, t).tnd).toBe(false);
    const enDinars = { cours: [{ devise: "USD", annee: 2026, mois: 3, cours: 3 }, { devise: "EUR", annee: 2026, mois: 3, cours: 3.3 }], devises: dev };
    expect(coursPerimes("EUR", "2026-03-15", 3.3, 1.1, 0, enDinars)).toEqual({ tnd: false, usd: true });
    expect(coursPerimes("EUR", "2026-03-15", 3.3, 1.2, 0, enDinars).usd).toBe(false);
  });

  it("repère un cours d'un autre mois que celui de la facture (date changée après coup), en dinars comme en dollars", () => {
    const usdMai: CoursChange[] = [...usd, { devise: "EUR", annee: 2026, mois: 5, cours: 1.16945 }, { devise: "TNC", annee: 2026, mois: 5, cours: 0.34499 }];
    const t = { cours: [], devises: dev, coursUsd: usdMai };
    // Facture du 01/05 avec les cours d'avril : les deux sont périmés.
    expect(coursPerimes("EUR", "2026-05-01", 3.412957, 1.17846, 0, t)).toEqual({ tnd: true, usd: true });
    // Le bon cours en dollars de mai est gardé ; un cours qui ne vient d'aucun tableau aussi.
    expect(coursPerimes("EUR", "2026-05-01", 3.6, 1.16945, 0, t)).toEqual({ tnd: false, usd: false });
    expect(origineCours("EUR", "2026-05-01", 3.412957, 0, t)).toBe("tableau");
  });
});

describe("origine du cours : seul celui de la facture s'affiche sur la carte du lot", () => {
  const dev: DeviseChange[] = [
    { code: "EUR", libelle: "Euro", unite: 1, ordre: 1 },
    { code: "TNC", libelle: "Dinars Tunisien", unite: 1, ordre: 2 },
  ];
  const usd: CoursChange[] = [
    { devise: "EUR", annee: 2026, mois: 1, cours: 1.16459 },
    { devise: "TNC", annee: 2026, mois: 1, cours: 0.34198 },
  ];

  it("douane, tableau en dinars, tableau en dollars, sinon facture ; rien pour le dinar ou sans cours", () => {
    expect(origineCours("EUR", "2026-03-10", 3.4, 3.4, tables)).toBe("douane");
    expect(origineCours("EUR", "2026-03-10", 3.3, 0, tables)).toBe("tableau");
    expect(origineCours("EUR", "2026-01-20", 3.405433, 0, { cours: [], devises: dev, coursUsd: usd })).toBe("tableau");
    expect(origineCours("EUR", "2026-03-10", 3.25, 0, tables)).toBe("facture");
    expect(origineCours("TND", "2026-03-10", 1, 0, tables)).toBeNull();
    expect(origineCours("EUR", "2026-03-10", 0, 0, tables)).toBeNull();
  });
});
