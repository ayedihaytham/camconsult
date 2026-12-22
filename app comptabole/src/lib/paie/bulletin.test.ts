import { describe, expect, it } from "vitest";
import { appliquerCorrections, baremeApplicable, BAREMES } from "./baremes";
import { calculerBulletin, controleSmig, netConvenuDepasse, joursPayes, situationFamiliale, totaliser, VARIABLES_VIDES, variationNet, type FicheSalarie } from "./bulletin";
import { calculerSimulation } from "./calcul";
import {
  cotisationsCnss,
  declarationMensuelle,
  ecriturePaie,
  echeanceCnss,
  echeanceMensuelle,
  erreursDs,
  fichierDs,
  moisDuTrimestre,
  nomFichierDs,
} from "./declarations";

const b2026 = baremeApplicable("2026-12")!;
const TAUX = { tauxAtBp: 50, tauxTfpBp: 200, tauxFoprolosBp: 100 };
const sami: FicheSalarie = { base: 1_450_000, transport: 77_847, primeFixe: 0, enfants: 2, chefFamille: true, regime: 48 };

describe("documents réels (montants repris, identités retirées)", () => {
  it("bulletin de novembre 2026 : gardien, marié sans enfant, avance de 300 DT", () => {
    const gardien: FicheSalarie = { base: 855_603, transport: 10_949, primeFixe: 96_677, enfants: 0, chefFamille: true, regime: 48 };
    const b = calculerBulletin(gardien, { ...VARIABLES_VIDES, avance: 300_000 }, baremeApplicable("2026-11")!, TAUX);
    // Bulletin papier : brut 963,229 ; CNSS 9,68 % 93,241 ; imposable 869,988 ; IRPP 51,198 ; CSS 3,790 ; net 815,000 ; net à payer 515,000.
    expect(b).toMatchObject({ brut: 963_229, imposableMois: 869_988, irpp: 51_198, css: 3_790, net: 815_000, netAPayer: 515_000 });
    expect(b.cnss + b.fonds).toBe(93_241);
  });

  it("état récapitulatif CNSS, 1er trimestre 2026 : 10 831,695 déclarés, 2 951,637 à payer", () => {
    const t = { ...totaliser([]), brut: 10_831_695 };
    const c = cotisationsCnss(t, { securiteSocialeBp: 968 + 1707, accidentTravailBp: 50 });
    expect(c).toMatchObject({ securiteSociale: 2_897_478, accidentTravail: 54_158, total: 2_951_637 });
  });

  it("le bulletin retient la même CNSS que la Simulation de paie", () => {
    for (const base of [554_736, 855_603, 1_450_000, 2_300_000, 4_123_457]) {
      const b = calculerBulletin({ ...sami, base }, VARIABLES_VIDES, b2026, TAUX);
      const sim = calculerSimulation({ base, transport: sami.transport, primes: 0, panier: 0, retenues: 0, enfants: 2, chefFamille: true }, b2026);
      expect(b.cnss + b.fonds).toBe(sim.cnss);
      expect(b.net).toBe(sim.net);
    }
  });
});

describe("bulletin d'un salarié", () => {
  it("reprend les chiffres de la maquette (Sami, décembre 2026)", () => {
    const b = calculerBulletin(sami, { ...VARIABLES_VIDES, prime: 120_000 }, b2026, TAUX);
    expect(b).toMatchObject({
      // Une seule ligne CNSS au taux total de 9,68 % (fonds d'assurance perte d'emploi compris), comme les bulletins réels.
      brut: 1_647_847, cnss: 159_512, fonds: 0, imposableMois: 1_488_335, revenuImposable: 15_574_018, impotAnnuel: 2_143_505,
      irpp: 178_625, css: 6_489, net: 1_303_221, netAPayer: 1_303_221, cnssPatronale: 281_287, fondsPatronal: 0, accidentTravail: 8_239,
    });
    expect(b.lignes.map((l) => l.cle)).toEqual(["base", "transport", "prime", "brut", "cnss", "imposable", "irpp", "css"]);
    expect(b.lignes.find((l) => l.cle === "cnss")?.tauxBp).toBe(968);
  });

  it("fonds perte d'emploi saisi par l'administrateur : ligne à part, prise dans la CNSS (total et net inchangés)", () => {
    const [b26] = appliquerCorrections(BAREMES, [{ cle: "fondsPerteEmploiBp", valeur: 50, dateEffet: "2026-01-01", source: "LF 2025, art. 17" }]).filter((x) => x.annee === 2026);
    const avec = calculerBulletin(sami, { ...VARIABLES_VIDES, prime: 120_000 }, b26, TAUX);
    const sans = calculerBulletin(sami, { ...VARIABLES_VIDES, prime: 120_000 }, b2026, TAUX);
    expect(avec).toMatchObject({ cnss: 151_273, fonds: 8_239, cnssPatronale: 273_048, fondsPatronal: 8_239, net: sans.net });
    expect(avec.cnss + avec.fonds).toBe(sans.cnss);
    expect(avec.lignes.filter((l) => l.cle === "cnss" || l.cle === "fonds").map((l) => l.tauxBp)).toEqual([918, 50]);
  });

  it("panier soumis à la CNSS mais pas à l'impôt ; avance retirée du net seulement", () => {
    const karim: FicheSalarie = { base: 700_000, transport: 77_847, primeFixe: 0, enfants: 3, chefFamille: true, regime: 48 };
    const b = calculerBulletin(karim, { ...VARIABLES_VIDES, hsHeures: 8, hsMontant: 62_000, panier: 45_000 }, b2026, TAUX);
    expect(b).toMatchObject({ brut: 884_847, cnss: 85_653, fonds: 0, imposableMois: 754_194, irpp: 31_816, css: 3_144, netAPayer: 764_234 });
    const ines = calculerBulletin({ ...karim, base: 980_000, enfants: 0, chefFamille: false }, { ...VARIABLES_VIDES, prime: 60_000, avance: 100_000 }, b2026, TAUX);
    expect(ines).toMatchObject({ net: 923_761, netAPayer: 823_761 });
  });

  it("salaire de base au prorata des jours travaillés (26 = mois complet)", () => {
    expect(calculerBulletin(sami, { ...VARIABLES_VIDES, jours: 13 }, b2026, TAUX).salaireBase).toBe(725_000);
    expect(calculerBulletin(sami, { ...VARIABLES_VIDES, jours: 30 }, b2026, TAUX).salaireBase).toBe(1_450_000);
  });

  it("avant 2025, pas de ligne de fonds perte d'emploi", () => {
    const b = calculerBulletin(sami, VARIABLES_VIDES, baremeApplicable("2024-06")!, TAUX);
    expect(b.fonds).toBe(0);
    expect(b.lignes.some((l) => l.cle === "fonds")).toBe(false);
  });

  it("contrôle SMIG et variation du net", () => {
    expect(controleSmig({ ...sami, base: 554_736 }, b2026)).toBe(true);
    expect(controleSmig({ ...sami, base: 554_735 }, b2026)).toBe(false);
    // Régime de 40 heures : SMIG 2026 de 470,251 DT.
    expect(controleSmig({ ...sami, base: 470_251, regime: 40 }, b2026)).toBe(true);
    expect(controleSmig({ ...sami, base: 100_000, regime: 40 }, b2026)).toBe(false);
    // Net convenu : base à 0, le complément de salaire (1 159,471 DT pour 22 jours sur 26) ramené au mois complet dépasse le SMIG.
    expect(controleSmig({ ...sami, base: 0 }, b2026, { complement: 1_159_471, joursPayes: 22 })).toBe(true);
    expect(controleSmig({ ...sami, base: 0 }, b2026, { complement: 400_000, joursPayes: 22 })).toBe(false);
    expect(variationNet(764_234, 714_000)).toBe(7);
    expect(variationNet(1, null)).toBeNull();
  });
});

describe("corrections de l'administrateur", () => {
  it("une correction s'applique à partir de sa date d'effet, jusqu'à la fin de son année", () => {
    const corriges = appliquerCorrections(BAREMES, [{ cle: "cssBp", valeur: 75, dateEffet: "2027-07-01", source: "test" }]);
    expect(baremeApplicable("2027-06", corriges)?.cssBp).toBe(100);
    expect(baremeApplicable("2027-07", corriges)?.cssBp).toBe(75);
    expect(baremeApplicable("2026-12", corriges)?.cssBp).toBe(50);
    expect(BAREMES.find((b) => b.annee === 2027)?.cssBp).toBe(100);
  });
  it("corrige les tranches et la dernière correction l'emporte", () => {
    const corriges = appliquerCorrections(BAREMES, [
      { cle: "fondsPerteEmploiBp", valeur: 0, dateEffet: "2025-01-01", source: "a", creeLe: "2026-12-01" },
      { cle: "fondsPerteEmploiBp", valeur: 50, dateEffet: "2025-01-01", source: "b", creeLe: "2026-12-02" },
      { cle: "tranches", valeur: [{ jusqua: null, tauxBp: 1000 }], dateEffet: "2026-01-01", source: "c" },
    ]);
    expect(baremeApplicable("2025-03", corriges)?.fondsPerteEmploiBp).toBe(50);
    expect(baremeApplicable("2026-03", corriges)?.tranches).toEqual([{ jusqua: null, tauxBp: 1000 }]);
  });
});

describe("déclarations", () => {
  const bulletins = [
    calculerBulletin(sami, { ...VARIABLES_VIDES, prime: 120_000 }, b2026, TAUX),
    calculerBulletin({ ...sami, base: 554_736, enfants: 0, chefFamille: false }, VARIABLES_VIDES, b2026, TAUX),
  ];
  const t = totaliser(bulletins);

  it("mensuelle : retenue, CSS, TFP et FOPROLOS", () => {
    const m = declarationMensuelle(t);
    expect(m.total).toBe(t.irpp + t.css + t.tfp + t.foprolos);
    expect(m.tfp).toBe(bulletins[0].tfp + bulletins[1].tfp);
  });

  it("CNSS : somme des cotisations des bulletins, et écriture de paie équilibrée", () => {
    const c = cotisationsCnss(t);
    expect(c.total).toBe(t.cnss + t.fonds + t.cnssPatronale + t.fondsPatronal + t.accidentTravail);
    const e = ecriturePaie(t);
    expect(e.reduce((s, l) => s + l.debit, 0)).toBe(e.reduce((s, l) => s + l.credit, 0));
  });

  it("échéances", () => {
    expect(echeanceMensuelle("2026-12", 28)).toBe("2027-01-28");
    expect(echeanceMensuelle("2026-03", 15)).toBe("2026-04-15");
    expect(echeanceCnss(2026, 4)).toBe("2027-01-15");
    expect(echeanceCnss(2026, 1)).toBe("2026-04-15");
    expect(moisDuTrimestre(2026, 4)).toEqual(["2026-10", "2026-11", "2026-12"]);
  });

  it("fichier DS : 122 caractères par ligne, pages de 12, CR LF sans fin de ligne finale", () => {
    const employeur = { matricule: "12345678", cle: "99", codeExploitation: "0000" };
    const lignes = Array.from({ length: 13 }, (_, i) => ({ matricule: "87654321", cle: "12", nom: `Salarié Éloïse n°${i}`, cin: "01234567", salaire: 1_647_847 }));
    const f = fichierDs(employeur, 2026, 4, lignes);
    const l = f.split("\r\n");
    expect(f.endsWith("\r\n")).toBe(false);
    expect(l).toHaveLength(13);
    expect(l.every((x) => x.length === 122)).toBe(true);
    expect(l[0].slice(0, 19)).toBe("1234567899000042026");
    expect(l[0].slice(19, 24)).toBe("00101");
    expect(l[12].slice(19, 24)).toBe("00201");
    expect(l[0].slice(34, 50)).toBe("SALARIE ELOISE N");
    expect(l[0].slice(102, 112)).toBe("0001647847");
    expect(/^[\x20-\x7e]+$/.test(l[0])).toBe(true);
    expect(nomFichierDs(employeur, 2026, 4)).toBe("Ds12345678990000.42026");
  });

  it("fichier DS refusé sans identifiants complets", () => {
    expect(erreursDs({ matricule: "123", cle: "", codeExploitation: "0000" }, [{ matricule: "", cle: "", nom: "A", cin: "", salaire: 1 }])).toHaveLength(4);
  });
});

describe("situation familiale", () => {
  it("imprime l'état civil avant le chef de famille et les enfants", () => {
    expect(situationFamiliale({ etatCivil: "marie", chefFamille: true, enfants: 2 })).toBe("marié(e), chef de famille, 2 enfants");
    expect(situationFamiliale({ etatCivil: "veuf", chefFamille: true, enfants: 1 })).toBe("veuf / veuve, chef de famille, 1 enfant");
    expect(situationFamiliale({ etatCivil: "", chefFamille: false, enfants: 0 })).toBe("");
  });
});

describe("primes et indemnités du catalogue", () => {
  const sans = calculerBulletin(sami, VARIABLES_VIDES, b2026, TAUX);
  const prime = (p: Partial<NonNullable<FicheSalarie["primes"]>[number]>) => ({ code: "P", libelle: "Prime", calcul: "mensuel" as const, cnss: true, irpp: true, montant: 0, ...p });

  it("une prime soumise entre dans le brut ; les primes mensuelles suivent la présence, une prime par jour est multipliée par les jours", () => {
    const b = calculerBulletin(
      { ...sami, primes: [prime({ code: "G_TRANSPORT", libelle: "Indemnité de transport", montant: 59_200 }), prime({ code: "G_PRESENCE", libelle: "Prime de présence", calcul: "jour", montant: 2_080 })] },
      { ...VARIABLES_VIDES, jours: 24 },
      b2026,
      TAUX,
    );
    const base24 = Math.round((sami.base * 24) / 26);
    const prorata = (m: number) => Math.round((m * 24) / 26);
    expect(b.brut).toBe(base24 + prorata(sami.transport) + prorata(59_200) + 2_080 * 24);
    expect(b.lignes.find((l) => l.cle === "prime:G_TRANSPORT")).toMatchObject({ gain: 54_646, base: 59_200 });
    expect(b.lignes.find((l) => l.cle === "transport")).toMatchObject({ gain: prorata(sami.transport), base: sami.transport });
    expect(b.lignes.find((l) => l.cle === "prime:G_PRESENCE")).toMatchObject({ gain: 49_920, baseTexte: "24 j × 2,080" });
    expect(b.cnss + b.fonds).toBe(Math.round((b.brut * b2026.cnssSalarieBp) / 10_000));
  });

  it("soumise à la CNSS mais pas à l'IRPP : dans le brut, hors de l'imposable (comme le panier)", () => {
    const b = calculerBulletin({ ...sami, primes: [prime({ code: "G_PANIER", libelle: "Prime de panier", irpp: false, montant: 100_000 })] }, VARIABLES_VIDES, b2026, TAUX);
    expect(b.brut).toBe(sans.brut + 100_000);
    expect(b.imposableMois).toBe(b.brut - 100_000 - b.cnss - b.fonds);
  });

  it("hors CNSS et hors IRPP : ni brut, ni charges, ni impôt ; versée en plus du net", () => {
    const b = calculerBulletin({ ...sami, primes: [prime({ code: "FRAIS_DEPLACEMENT", libelle: "Frais de déplacement", cnss: false, irpp: false, montant: 150_000 })] }, VARIABLES_VIDES, b2026, TAUX);
    expect(b.brut).toBe(sans.brut);
    expect(b.chargesPatronales).toBe(sans.chargesPatronales);
    expect(b.irpp).toBe(sans.irpp);
    expect(b.horsCnss).toBe(150_000);
    expect(b.net).toBe(sans.net + 150_000);
    expect(b.lignes.find((l) => l.cle === "prime:FRAIS_DEPLACEMENT")?.libelle).toBe("Frais de déplacement (hors CNSS et IRPP)");
  });

  it("une prime à zéro n'apparaît pas ; sans prime, le bulletin ne change pas", () => {
    const b = calculerBulletin({ ...sami, primes: [prime({ montant: 0 })] }, VARIABLES_VIDES, b2026, TAUX);
    expect(b.lignes.map((l) => l.cle)).toEqual(sans.lignes.map((l) => l.cle));
    expect(b.net).toBe(sans.net);
  });
});

describe("complément de salaire (net convenu)", () => {
  const b = baremeApplicable("2026-11")!;
  const T = { tauxAtBp: 50, tauxTfpBp: 200, tauxFoprolosBp: 100 };
  const fiche = { base: 1_000_000, transport: 59_200, primeFixe: 0, enfants: 2, chefFamille: true, regime: 48 as const, netConvenu: 1_300_000 };

  it("porte le net au net convenu même avec des absences, l'avance étant retirée après ; le transport suit la présence", () => {
    const r = calculerBulletin(fiche, { ...VARIABLES_VIDES, jours: 24, avance: 200_000 }, b, T);
    expect(r).toMatchObject({ netConvenuMois: 1_300_000, net: 1_300_000, netAPayer: 1_100_000 });
    expect(r.complement).toBeGreaterThan(0);
    expect(r.lignes.find((l) => l.cle === "complement")?.gain).toBe(r.complement);
    // Le plus petit complément : un millime de moins et le net passe sous le net convenu.
    expect(calculerBulletin({ ...fiche, netConvenu: null, base: fiche.base }, { ...VARIABLES_VIDES, jours: 24 }, b, T).net).toBeLessThan(1_300_000);
  });

  it("sans aucun jour payé, pas de complément", () => {
    expect(calculerBulletin(fiche, { ...VARIABLES_VIDES, jours: 0 }, b, T).complement).toBeUndefined();
  });

  it("mois complet : le net est exactement le net convenu", () => {
    expect(calculerBulletin(fiche, VARIABLES_VIDES, b, T).net).toBe(1_300_000);
  });

  it("complément à 0 si le net dépasse déjà le net convenu ; sans net convenu, rien ne change", () => {
    const haut = calculerBulletin({ ...fiche, netConvenu: 500_000 }, VARIABLES_VIDES, b, T);
    expect(haut.complement).toBe(0);
    expect(haut.lignes.some((l) => l.cle === "complement")).toBe(false);
    const sans = calculerBulletin({ ...fiche, netConvenu: null }, VARIABLES_VIDES, b, T);
    expect(sans.complement).toBeUndefined();
    expect(sans.net).toBe(haut.net);
  });
});

describe("absences", () => {
  const b = baremeApplicable("2026-11")!;
  const T = { tauxAtBp: 50, tauxTfpBp: 200, tauxFoprolosBp: 100 };
  const fiche = { base: 2_000_000, transport: 0, primeFixe: 0, enfants: 0, chefFamille: false, regime: 48 as const };

  it("26 jours et 2 jours d'absence : 24 jours payés ; 24 jours saisis avec 2 d'absence ne les retirent pas deux fois", () => {
    expect(joursPayes({ jours: 26, absences: 2 })).toBe(24);
    expect(joursPayes({ jours: 24, absences: 2 })).toBe(24);
    expect(joursPayes({ jours: 20, absences: 0 })).toBe(20);
    const r = calculerBulletin(fiche, { ...VARIABLES_VIDES, absences: 2 }, b, T);
    expect(r.salaireBase).toBe(1_846_154);
    expect(r.lignes[0].baseTexte).toBe("24 j");
  });

  it("le net convenu ne suit pas les absences", () => {
    const r = calculerBulletin({ ...fiche, base: 1_000_000, netConvenu: 1_300_000 }, { ...VARIABLES_VIDES, absences: 2 }, b, T);
    expect(r.netConvenuMois).toBe(1_300_000);
    expect(r.net).toBe(1_300_000);
  });
});

describe("régime de 40 heures : mois de 22 jours", () => {
  const b = baremeApplicable("2026-11")!;
  const T = { tauxAtBp: 50, tauxTfpBp: 200, tauxFoprolosBp: 100 };
  const fiche = { base: 1_100_000, transport: 44_000, primeFixe: 0, enfants: 0, chefFamille: false, regime: 40 as const };

  it("mois complet : base et primes entières, 22 jours", () => {
    const r = calculerBulletin(fiche, VARIABLES_VIDES, b, T);
    expect(r.salaireBase).toBe(1_100_000);
    expect(r.lignes[0].baseTexte).toBe("22 j");
    expect(r.lignes.find((l) => l.cle === "transport")?.gain).toBe(44_000);
  });

  it("2 jours d'absence : prorata sur 20 / 22", () => {
    const r = calculerBulletin(fiche, { ...VARIABLES_VIDES, jours: 22, absences: 2 }, b, T);
    expect(r.salaireBase).toBe(1_000_000);
    expect(r.lignes.find((l) => l.cle === "transport")?.gain).toBe(40_000);
    expect(calculerBulletin({ ...fiche, netConvenu: 1_100_000 }, { ...VARIABLES_VIDES, jours: 22, absences: 2 }, b, T).net).toBe(1_100_000);
  });
});

describe("net convenu déjà dépassé par la fiche", () => {
  const b = baremeApplicable("2026-06")!;
  const T = { tauxAtBp: 50, tauxTfpBp: 200, tauxFoprolosBp: 100 };
  const fiche = { base: 1_313_785, transport: 50_092, primeFixe: 0, enfants: 0, chefFamille: false, regime: 40 as const, netConvenu: 1_000_000 };

  it("signale le net d'un mois complet et propose la base la plus haute qui ne dépasse pas le net convenu", () => {
    const r = netConvenuDepasse(fiche, b, T)!;
    expect(r.netMoisComplet).toBeGreaterThan(1_000_000);
    expect(r.baseProposee).toBeLessThan(fiche.base);
    const net = (base: number) => calculerBulletin({ ...fiche, base, netConvenu: null }, VARIABLES_VIDES, b, T).net;
    expect(net(r.baseProposee)).toBeLessThanOrEqual(1_000_000);
    expect(net(r.baseProposee + 1)).toBeGreaterThan(1_000_000);
  });

  it("rien quand le complément atteint le net convenu, ou sans net convenu", () => {
    expect(netConvenuDepasse({ ...fiche, netConvenu: 1_500_000 }, b, T)).toBeNull();
    expect(netConvenuDepasse({ ...fiche, netConvenu: null }, b, T)).toBeNull();
  });
});
