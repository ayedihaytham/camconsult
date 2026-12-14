import { describe, expect, it } from "vitest";
import type { CollecteLigne, SoucheCheque } from "@/types";
import { carnets, complet, compteurs, doublon, garde, manques, parSociete, SANS_BANQUE, talonDepuis, talonsPourPlage, tampon, totalTalons, versLigne } from "./soucheCarnets";

// Données SYNTHÉTIQUES uniquement.
// Date locale (comme l'application compte les jours), pas UTC : sinon le test change de résultat entre minuit et 1 h.
const iso = (joursAvant: number) => {
  const d = new Date();
  d.setDate(d.getDate() - joursAvant);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const cheque = (id: string, banque: string, numCheque: string, montant: number, o: Partial<SoucheCheque> = {}): SoucheCheque => ({
  id, societeId: "s1", ordre: 0, banque, numCheque, dateEmission: iso(3), beneficiaire: "Tiers", motif: "", montant, devise: "TND", debite: false, dateDebit: null, creeLe: "", majLe: "", ...o,
});

describe("les carnets", () => {
  const liste = [
    cheque("a", "BIAT", "4001010", 100),
    cheque("b", "BIAT", "4001009", 50, { debite: true, dateDebit: "2026-11-03" }),
    cheque("c", "", "12", 30),
    cheque("d", "Amen Bank", "77", 20, { devise: "EUR", dateEmission: iso(45) }),
  ];

  it("range un carnet par banque, « Sans banque » à la fin, les n° dans l'ordre numérique", () => {
    const cs = carnets(liste);
    expect(cs.map((c) => c.banque)).toEqual(["Amen Bank", "BIAT", SANS_BANQUE]);
    expect(cs[1].cheques.map((c) => c.numCheque)).toEqual(["4001009", "4001010"]);
    expect([cs[1].premier, cs[1].dernier]).toEqual(["4001009", "4001010"]);
    expect(cs[1].restes.map((r) => [r.devise, r.restant])).toEqual([["TND", 100]]);
  });

  it("tamponne débité, à débiter, ou en attente au-delà de 30 jours", () => {
    expect(tampon(liste[1])).toEqual({ ton: "vert", texte: "Débité le 03/11" });
    expect(tampon(liste[0])).toEqual({ ton: "ambre", texte: "À débiter" });
    expect(tampon(liste[3])).toEqual({ ton: "rouge", texte: "À débiter, 45 j" });
  });

  it("compte ce qui reste à débiter par devise, sans additionner les devises", () => {
    const c = compteurs(liste);
    expect(c.aDebiter).toBe(3);
    expect(c.attente).toBe(1);
    expect(c.debites).toBe(liste.length - 3);
    expect(c.restes.map((r) => [r.devise, r.restant])).toEqual([["TND", 130], ["EUR", 20]]);
  });

  it("filtre par banque, par état et par texte sans accents", () => {
    expect(liste.filter((c) => garde(c, { q: "", banque: SANS_BANQUE, filtre: null })).map((c) => c.id)).toEqual(["c"]);
    expect(liste.filter((c) => garde(c, { q: "", banque: null, filtre: "attente" })).map((c) => c.id)).toEqual(["d"]);
    expect(liste.filter((c) => garde(c, { q: "", banque: null, filtre: "adebiter" })).map((c) => c.id)).toEqual(["a", "c", "d"]);
    expect(liste.filter((c) => garde(c, { q: "", banque: null, filtre: "debites" })).map((c) => c.id)).toEqual(["b"]);
    const accent = [cheque("e", "BIAT", "1", 1, { beneficiaire: "Société Électricité" })];
    expect(accent.filter((c) => garde(c, { q: "electricite", banque: null, filtre: null }))).toHaveLength(1);
  });

  it("refuse le même n° sur la même banque, pas sur une autre", () => {
    expect(doublon(liste, "biat ", "4001010")).toBe(true);
    expect(doublon(liste, "BIAT", "4001010", "a")).toBe(false);
    expect(doublon(liste, "Amen Bank", "4001010")).toBe(false);
  });

  it("regroupe la synthèse serveur par société", () => {
    const l = parSociete([
      { societeId: "s1", devise: "EUR", nb: 2, aDebiter: 1, reste: 40, attente: 0 },
      { societeId: "s1", devise: "TND", nb: 3, aDebiter: 2, reste: 300, attente: 1 },
      { societeId: "s2", devise: "TND", nb: 1, aDebiter: 0, reste: 0, attente: 0 },
    ]);
    expect(l.s1).toEqual({ nb: 5, aDebiter: 3, attente: 1, restes: [{ devise: "TND", reste: 300 }, { devise: "EUR", reste: 40 }] });
    expect(l.s2.restes).toEqual([]);
  });
});

describe("ma souche (talons du client)", () => {
  const ligne = (id: string, data: Record<string, unknown>, envoyeeLe: string | null = null) => ({ id, collecteId: "k", onglet: "souche_cheques", ordre: 0, data, envoyeeLe }) as unknown as CollecteLigne;

  it("lit une ligne, dit ce qui manque et renvoie le montant en nombre", () => {
    const t = talonDepuis(ligne("l1", { num_cheque: "4001", banque: "BIAT", date: "2026-11-02", beneficiaire: "", montant: 1250.5 }));
    expect(t.montant.replace(/\s/g, " ")).toBe("1 250,500");
    expect(manques(t)).toEqual(["bénéficiaire"]);
    const rempli = { ...t, beneficiaire: "STEG" };
    expect(complet(rempli)).toBe(true);
    expect(versLigne(rempli, 3)).toEqual({ id: "l1", ordre: 3, data: expect.objectContaining({ num_cheque: "4001", beneficiaire: "STEG", montant: 1250.5 }) });
  });

  it("renvoie telle quelle une ligne déjà envoyée au cabinet", () => {
    const data = { num_cheque: "9", montant: 5, beneficiaire: "X", date: "2026-11-01" };
    const t = { ...talonDepuis(ligne("l9", data, "2026-11-20")), beneficiaire: "modifié" };
    expect(versLigne(t, 0)).toEqual({ id: "l9", data, ordre: 0 });
  });

  it("crée un talon par n° de la plage, sauf ceux déjà dans la souche pour cette banque", () => {
    const existants = [talonDepuis(ligne("l1", { num_cheque: "11", banque: "BIAT" }))];
    const neufs = talonsPourPlage(existants, ["10", "11", "12"], "BIAT");
    expect(neufs.map((t) => t.num)).toEqual(["10", "12"]);
    expect(neufs.every((t) => !t.id && t.banque === "BIAT")).toBe(true);
    expect(totalTalons([{ ...neufs[0], montant: "10,5" }, { ...neufs[1], montant: "" }])).toBe(10.5);
  });
});
