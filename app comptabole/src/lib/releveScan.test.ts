import { describe, expect, it } from "vitest";
import { controleReleve, debitsSansSigne } from "@/lib/controleReleve";
import { casesDeMontants, lignesVersItems, retenirCorrections, zonesARelire, type MotOcr } from "@/lib/ocrPdf";
import { extraireMouvements, type PdfTextItem } from "@/lib/pdfToTables";

// Relevé scanné à colonnes Date · Libellé · Valeur · Débit · Crédit · Solde, date à mi-hauteur d'un libellé sur deux lignes.
const t = (str: string, x: number, y: number, w = str.length * 5): PdfTextItem => ({ str, x, y, w, h: 8 });
const titres = [t("DATE", 30, 700, 20), t("LIBELLE", 110, 700, 30), t("VALEUR", 195, 700, 30), t("DEBIT", 260, 700, 25), t("CREDIT", 310, 700, 30), t("SOLDE", 365, 700, 30)];

describe("relevé scanné", () => {
  const page = [
    t("Solde au 01/11/2026 CREDITEUR", 100, 730), t("1 000,00", 360, 730),
    ...titres,
    // « VIREMENT » détaché par un double espace : plus près du titre « Date » que du titre « Libellé »
    t("VIREMENT", 66, 686, 34), t("VRT SOCIETE", 120, 686),
    t("04/11/26", 28, 680, 28), t("04/11/26", 195, 680, 28), t("- 100,00", 255, 680), t("900,00", 368, 680),
    t("RECYCLING", 66, 674),
    t("05/11/26", 28, 640, 28), t("VIREMENT RECU", 66, 640), t("05/11/26", 195, 640, 28), t("50,00", 315, 640), t("950,00", 368, 640),
    t("06/11/26", 28, 600, 28), t("FRAIS", 66, 600), t("06/11/26", 195, 600, 28), t("10,00", 265, 600), t("940,00", 368, 600),
    t("Total de Mouvements", 150, 560), t("110,00", 258, 560), t("50,00", 312, 560),
    t("Solde au 30/11/2026 CREDITEUR", 100, 540), t("940,00", 360, 540),
  ];

  it("garde le libellé entier, rend les débits positifs et contrôle « Total de Mouvements »", () => {
    const mouvements = debitsSansSigne(extraireMouvements([page])!, 1000);
    expect(mouvements[1]).toEqual(["04/11/26", "VIREMENT VRT SOCIETE RECYCLING", "100,00", "", "900,00"]);
    const controle = controleReleve([page], mouvements)!;
    expect(controle.ok).toBe(true);
    expect(controle.lignes.map((l) => l.libelle)).toEqual(["Total débit", "Total crédit", "Lignes dont le solde ne suit pas (sur 3)"]);
  });

  it("n'efface pas le signe d'une annulation (un débit négatif qui augmente le solde)", () => {
    const m = [["Date", "Libellé", "Débit", "Crédit", "Solde"], ["1", "a", "10,00", "", "90,00"], ["2", "annulation", "-10,00", "", "100,00"]];
    expect(debitsSansSigne(m)[2][2]).toBe("-10,00");
  });

  it("demande la relecture des dates et des libellés quand une date d'opération est illisible", () => {
    const m = (text: string, x: number, y: number): MotOcr => ({ text, confidence: 90, bbox: { x0: x, x1: x + text.length * 15, y0: y, y1: y + 24 } });
    const entete = [m("DATE", 150, 800), m("LIBELLE", 500, 800), m("VALEUR", 860, 800)];
    const lisibles = [m("04/11/26", 150, 1000), m("04/11/26", 860, 1000), m("05/11/26", 150, 1100), m("05/11/26", 860, 1100), m("06/11/26", 150, 1200), m("06/11/26", 860, 1200)];
    expect(zonesARelire([...entete, ...lisibles])).toBeNull();
    const zones = zonesARelire([...entete, ...lisibles, m("09/14/26", 150, 1300), m("09/11/26", 860, 1300)])!;
    expect(zones.dates).toHaveLength(4);
    expect(zones.libelles.x0).toBeGreaterThan(150 + 8 * 15);
    expect(zones.libelles.x1).toBeLessThan(860);
  });

  it("répare un montant dont le chiffre de tête est perdu, sans toucher aux montants justes", () => {
    const abimee = [...page.filter((i) => i.str !== "- 100,00"), t("00,00", 262, 680)];
    const cases = casesDeMontants([abimee]);
    expect(cases).toHaveLength(6); // trois opérations, deux colonnes ; ni les totaux ni les soldes
    const relue = (y: number, texte: string) => ({ ...cases.find((c) => c.y === y && c.x0 < 280)!, texte });
    const [corrigee] = retenirCorrections([abimee], [relue(600, "70,00"), relue(680, "100,00")]);
    const mouvements = debitsSansSigne(extraireMouvements([corrigee])!, 1000);
    expect(mouvements.slice(1).map((l) => l[2])).toEqual(["100,00", "", "10,00"]);
    expect(controleReleve([corrigee], mouvements)!.ok).toBe(true);
  });

  it("garde le chiffre de tête collé au signe moins, même lu avec peu de confiance", () => {
    const m = (text: string, x0: number, confidence: number): MotOcr => ({ text, confidence, bbox: { x0, x1: x0 + text.length * 12, y0: 0, y1: 24 } });
    expect(lignesVersItems([[m("-4", 100, 5), m("817,67", 132, 95)]], 1, 100).map((i) => i.str)).toEqual(["-4", "817,67"]);
  });
});
