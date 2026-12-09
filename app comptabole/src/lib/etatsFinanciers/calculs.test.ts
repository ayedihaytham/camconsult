import { describe, expect, it } from "vitest";
import { computeFlux } from "./flux";
import { computeControle } from "./controle";
import { computeRows, resultatNet, ROWS_BILAN_ACTIF, ROWS_BILAN_PASSIF } from "./postes";

const ex = (exercice: string, postes: Record<string, number>) => ({ exercice, postes }) as never;

describe("flux et contrôle de trésorerie", () => {
  const N1 = ex("2024", { "passif.capital_social": -10000, "actif.liquidites": 10000 });
  // Résultat 9 000 dont 1 000 de dotations (amortissements, poste détaillé), + 4 000 de créances clients.
  const N = ex("2025", {
    "passif.capital_social": -10000, "actif.liquidites": 16000, "actif.clients": 4000,
    "cpc.autres_produits_exploitation": -15000, "cpc.charges_personnel": 5000, "cpc.dotations_amortissements": 1000, "actif.immo_corp_amort": -1000,
  });

  it("réintègre les dotations détaillées : le flux retrouve la variation réelle de trésorerie", () => {
    const f = computeFlux([N, N1], [], [])[0];
    expect(f.dotationsNettes).toBe(1000);
    expect(f.variationTresorerie).toBe(6000);
    expect(f.tresorerieOuverture! + f.variationTresorerie!).toBe(f.tresorerieCloture);
  });

  it("le contrôle signale un écart de trésorerie quand le flux ne boucle pas", () => {
    const ligne = (e: unknown) => computeControle([e as never, N1], [], [], [], [])[0].lignes.at(-1)!;
    expect(ligne(N).valeur1).toBe(ligne(N).valeur2);
    // un mouvement d'immobilisation oublié (achat de 2 000 payé) : la trésorerie du bilan baisse, pas celle du flux
    const oubli = ex("2025", { ...(N as { postes: object }).postes, "actif.liquidites": 14000, "actif.immo_corp_brut": 2000 });
    expect(ligne(oubli).valeur1).not.toBe(ligne(oubli).valeur2);
  });

  it("des ventes de services rattachées à « autres produits d'exploitation » donnent un bilan équilibré", () => {
    const p = (N as { postes: Record<string, number> }).postes;
    const actif = computeRows(ROWS_BILAN_ACTIF, p).total_actifs;
    const passif = computeRows(ROWS_BILAN_PASSIF, p, { resultat_exercice: resultatNet(p) }).total_cp_et_passifs;
    expect(resultatNet(p)).toBe(9000);
    expect(actif).toBe(passif);
  });
});
