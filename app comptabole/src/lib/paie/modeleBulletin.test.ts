import { describe, expect, it } from "vitest";
import { baremeApplicable } from "./baremes";
import { calculerBulletin, VARIABLES_VIDES, type FicheSalarie, type VariablesMois } from "./bulletin";
import type { DonneesBulletin } from "./donnees";
import { modeleBulletin } from "./modeleBulletin";

const T = { tauxAtBp: 50, tauxTfpBp: 200, tauxFoprolosBp: 100 };
const P = (code: string, libelle: string, montant: number) => ({ code, libelle, calcul: "mensuel" as const, cnss: true, irpp: true, montant });
const fiche: FicheSalarie = {
  base: 1_800_000,
  transport: 0,
  primeFixe: 0,
  enfants: 1,
  chefFamille: true,
  regime: 48,
  netConvenu: 1_500_000,
  primes: [P("G_TRANSPORT", "Indemnité de transport", 59_200), P("G_PRESENCE", "Prime de présence", 2_080), P("G_ASSIDUITE", "Prime d'assiduité", 19_000)],
};
const donnees = (v: VariablesMois): DonneesBulletin => ({
  nom: "Nadia Jaziri",
  fonction: "Responsable commerciale",
  cin: "01234567",
  cnssMatricule: "12345678",
  cnssCle: "01",
  dateEntree: "2024-03-01",
  banque: "",
  rib: "",
  fiche,
  variables: v,
  bareme: 2026,
  bulletin: calculerBulletin(fiche, v, baremeApplicable("2026-11")!, T),
});

describe("modèle du bulletin (maquette validée)", () => {
  it("le complément de salaire est fondu dans les jours de présence, sans ligne à part", () => {
    const m = modeleBulletin(donnees(VARIABLES_VIDES));
    const espaces = (t: string) => t.replace(/\s/g, " ");
    expect(m.lignes.map((l) => [l.n, l.libelle, l.nombre, l.taux, espaces(l.valeur), l.deduction])).toEqual([
      [1, "Jours de présence", "26,00", "71,400", "1 856,408", ""],
      [2, "Indemnité de transport", "", "", "59,200", ""],
      [3, "Prime de présence", "", "", "2,080", ""],
      [4, "Prime d'assiduité", "", "", "19,000", ""],
      [5, "Total", "", "", "1 936,688", ""],
      [6, "Brut (CNSS)", "", "", "1 936,688", ""],
      [7, "CNSS", "", "9,68 %", "", "187,471"],
      [8, "Brut (IRPP)", "", "", "1 936,688", ""],
      [9, "Imposable", "", "", "1 749,217", ""],
      [10, "Impôt sur le revenu (IRPP)", "", "", "", "241,471"],
      [11, "Contribution sociale de solidarité", "", "0,50 %", "", "7,746"],
      [12, "Net", "", "", "1 500,000", ""],
    ]);
    expect(espaces(m.netAPayer)).toBe("1 500,000");
    expect(m.identite.find((c) => c.cle === "Régime")?.valeur).toBe("48 h · 26 jours");
  });

  it("absence : seule la ligne des jours de présence porte un nombre ; les primes gardent leur valeur au prorata ; l'avance est une déduction après le net", () => {
    const m = modeleBulletin(donnees({ ...VARIABLES_VIDES, absences: 2, avance: 100_000 }));
    expect(m.lignes[0]).toMatchObject({ libelle: "Jours de présence", nombre: "24,00" });
    expect(m.lignes.some((l) => l.libelle === "Complément de salaire")).toBe(false);
    expect(m.lignes.find((l) => l.libelle === "Indemnité de transport")).toMatchObject({ nombre: "", taux: "", valeur: "54,646" });
    expect(m.lignes.at(-1)).toMatchObject({ libelle: "Avance ou prêt", deduction: "100,000" });
  });
});
