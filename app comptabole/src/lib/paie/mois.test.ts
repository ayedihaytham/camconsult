import { describe, expect, it } from "vitest";
import { BAREMES } from "./baremes";
import { VARIABLES_VIDES } from "./bulletin";
import type { DossierPaie, Salarie } from "./donnees";
import { actifDansMois, calculerMois, construireDonnees, controlerMois, decalerMois, joursPresence, libelleMois } from "./mois";

const sami: Salarie = {
  id: "s1",
  societeId: "soc",
  nom: "Ben Salah",
  prenom: "Sami",
  fonction: "Comptable",
  cin: "01234567",
  cnssMatricule: "12345678",
  cnssCle: "01",
  dateEntree: "2021-03-01",
  dateSortie: null,
  chefFamille: true,
  etatCivil: "marie",
  enfants: 2,
  base: 1_450_000,
  transport: 77_847,
  primeFixe: 0,
  regime: 48,
  banque: "",
  rib: "",
};

const dossier = (p: Partial<DossierPaie> = {}): DossierPaie => ({
  parametres: null,
  salaries: [sami],
  variables: [{ ...VARIABLES_VIDES, salarieId: "s1", mois: "2026-12", prime: 120_000 }],
  mois: { mois: "2026-12", statut: "ouvert", publie: false, confirmations: [], clotureLe: null, cloturePar: null },
  bulletins: [],
  bulletinsPrecedent: [],
  declarations: [],
  lectureSeule: false,
  ...p,
});

describe("paie du mois", () => {
  it("décale les mois et les nomme", () => {
    expect(decalerMois("2026-12", 1)).toBe("2027-01");
    expect(decalerMois("2026-01", -1)).toBe("2025-12");
    expect(libelleMois("2026-12")).toBe("décembre 2026");
  });

  it("ne garde que les salariés présents dans le mois", () => {
    expect(actifDansMois({ dateEntree: "2027-01-02", dateSortie: null }, "2026-12")).toBe(false);
    expect(actifDansMois({ dateEntree: null, dateSortie: "2026-11-30" }, "2026-12")).toBe(false);
    expect(actifDansMois({ dateEntree: "2026-12-31", dateSortie: "2026-12-01" }, "2026-12")).toBe(true);
  });

  it("calcule un mois ouvert avec les variables saisies (cas Sami de la maquette)", () => {
    const m = calculerMois(dossier(), "2026-12", BAREMES);
    expect(m.fige).toBe(false);
    expect(m.lignes).toHaveLength(1);
    expect(m.lignes[0].variablesSaisies).toBe(true);
    expect(m.lignes[0].donnees.bulletin.brut).toBe(1_647_847);
    expect(m.lignes[0].donnees.bulletin.netAPayer).toBe(1_303_221);
    expect(m.lignes[0].donnees.nom).toBe("Sami Ben Salah");
  });

  it("rend les bulletins figés d'un mois clôturé sans les recalculer", () => {
    const fige = construireDonnees(sami, VARIABLES_VIDES, BAREMES[0], { parametres: null });
    const m = calculerMois(
      dossier({ mois: { mois: "2026-12", statut: "cloture", publie: true, confirmations: [], clotureLe: null, cloturePar: null }, bulletins: [{ salarieId: "s1", mois: "2026-12", donnees: fige }] }),
      "2026-12",
      BAREMES,
    );
    expect(m.fige).toBe(true);
    expect(m.lignes[0].donnees.bareme).toBe(2022);
  });

  it("signale une variation du net au-delà du seuil, jusqu'à confirmation", () => {
    const prec = construireDonnees(sami, VARIABLES_VIDES, BAREMES[4], { parametres: null });
    const m = calculerMois(dossier(), "2026-12", BAREMES);
    const avant = [{ salarieId: "s1", mois: "2026-11", donnees: prec }];
    const c = controlerMois(m, avant, [], "2026-11");
    expect(c.points).toHaveLength(1);
    expect(c.points[0].type).toBe("variation");
    expect(c.aVoir).toBe(1);
    expect(controlerMois(m, avant, ["s1"], "2026-11").aVoir).toBe(0);
  });

  it("contrôle le SMIG et les identifiants CNSS", () => {
    const m = calculerMois(dossier({ salaries: [{ ...sami, base: 500_000, cin: "" }] }), "2026-12", BAREMES);
    const c = controlerMois(m, [], [], "2026-11");
    expect(c.sousSmig).toBe(1);
    expect(c.identifiantsManquants).toEqual(["Sami Ben Salah"]);
  });

  it("net convenu : complément porté sur la fiche figée, alerte quand le net le dépasse déjà", () => {
    const ok = calculerMois(dossier({ salaries: [{ ...sami, netConvenu: 1_500_000 }] }), "2026-12", BAREMES);
    expect(ok.lignes[0].donnees.fiche.netConvenu).toBe(1_500_000);
    expect(ok.lignes[0].donnees.bulletin.net).toBe(1_500_000);
    expect(controlerMois(ok, [], [], "2026-11").points).toEqual([]);
    const bas = calculerMois(dossier({ salaries: [{ ...sami, netConvenu: 1_000_000 }] }), "2026-12", BAREMES);
    const c = controlerMois(bas, [], [], "2026-11");
    expect(c.points.map((p) => p.type)).toEqual(["complement"]);
    expect(c.aVoir).toBe(1);
  });
});

describe("mois incomplet (entrée ou sortie)", () => {
  const s = (dateEntree: string | null, dateSortie: string | null = null, regime: 40 | 48 = 48) => ({ dateEntree, dateSortie, regime });

  it("propose le mois complet à qui est là du début à la fin", () => {
    expect(joursPresence(s("2021-03-01"), "2027-01")).toBe(26);
    expect(joursPresence(s("2027-02-01"), "2027-02")).toBe(26);
    expect(joursPresence(s(null, "2027-01-31", 40), "2027-01")).toBe(22);
  });

  it("ramène les jours ouvrables de présence au mois complet du régime", () => {
    expect(joursPresence(s("2027-01-15"), "2027-01")).toBe(14);
    expect(joursPresence(s("2027-01-15", null, 40), "2027-01")).toBe(12);
    expect(joursPresence(s(null, "2027-01-09"), "2027-01")).toBe(8);
    // Février n'a que 24 jours ouvrables : en manquer un n'en retire qu'un.
    expect(joursPresence(s("2027-02-02"), "2027-02")).toBe(25);
  });

  const entrant: Salarie = { ...sami, dateEntree: "2027-01-15" };
  const janvier = (variables: DossierPaie["variables"]) =>
    calculerMois(dossier({ salaries: [entrant], variables, mois: { mois: "2027-01", statut: "ouvert", publie: false, confirmations: [], clotureLe: null, cloturePar: null } }), "2027-01", BAREMES);

  it("ne paie pas le mois entier à un entrant sans variables saisies", () => {
    const m = janvier([]);
    expect(m.lignes[0].donnees.variables.jours).toBe(14);
    expect(m.lignes[0].donnees.bulletin.salaireBase).toBeLessThan(entrant.base);
    expect(controlerMois(m, [], [], "2026-12").points.filter((p) => p.type === "presence")).toEqual([]);
  });

  it("signale au contrôle des jours saisis au-delà de la présence", () => {
    const m = janvier([{ ...VARIABLES_VIDES, salarieId: "s1", mois: "2027-01" }]);
    const points = controlerMois(m, [], [], "2026-12").points.filter((p) => p.type === "presence");
    expect(points).toHaveLength(1);
    expect(points[0].texte).toBe("entré le 15/01/2027, 26 jours payés pour 14 jours de présence");
  });
});
