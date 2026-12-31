import { describe, expect, it } from "vitest";
import type { Bordereau } from "@/types";
import { compteurs, garde, joursDepuis, nomMois, parMois, pointageEnRetard, tiersDe, totalBordereau } from "./bordereauxLiasse";

// Données SYNTHÉTIQUES uniquement.
const ligne = (cheque: string, tiers: string, montant: number, facture = "") => ({ ordre: 0, cheque, tiers, montant, facture, remarque: "" });
const bd = (id: string, p: Partial<Bordereau>): Bordereau => ({
  id, type: "remise_cheque", volet: "client", numero: id.toUpperCase(), dateOperation: "2026-12-01", pointe: false, note: "", creeLe: "", majLe: "", lignes: [], ...p,
});
const jour = "2026-12-14";
const LISTE = [
  bd("rc-2", { dateOperation: "2026-12-12", lignes: [ligne("441", "Atlas Négoce", 1000.5), ligne("442", "Béta Services", 200, "FA-9"), ligne("443", "Atlas Négoce", 50)] }),
  bd("ov-1", { type: "virement", volet: "fournisseur", dateOperation: "2026-11-05", pointe: true, lignes: [ligne("VIR 1", "Ciments", 300)] }),
  bd("rc-1", { dateOperation: "2026-10-30", lignes: [ligne("100", "Cèdre", 80)] }),
  bd("sd", { dateOperation: null, lignes: [ligne("", "Divers", 10)] }),
];

describe("bordereaux, la liasse", () => {
  it("totalise et cite les tiers sans doublon", () => {
    expect(totalBordereau(LISTE[0])).toBe(1250.5);
    expect(tiersDe(LISTE[0])).toEqual(["Atlas Négoce", "Béta Services"]);
  });

  it("signale ce qui n'est pas pointé depuis plus de 30 jours", () => {
    expect(joursDepuis("2026-10-30", jour)).toBe(45);
    expect(joursDepuis(null, jour)).toBeNull();
    expect(pointageEnRetard(LISTE[2], jour)).toBe(true);
    expect(pointageEnRetard(LISTE[0], jour)).toBe(false);
    expect(pointageEnRetard(LISTE[3], jour)).toBe(false);
    expect(compteurs(LISTE, jour)).toEqual({ aPointer: 3, montantAPointer: 1340.5, enRetard: 1 });
  });

  it("filtre par type, volet, pointage et cherche dans les lignes sans accents", () => {
    const f = { type: null, volet: null, aPointer: false, q: "" };
    expect(LISTE.filter((b) => garde(b, { ...f, type: "virement" })).map((b) => b.id)).toEqual(["ov-1"]);
    expect(LISTE.filter((b) => garde(b, { ...f, volet: "client", aPointer: true })).map((b) => b.id)).toEqual(["rc-2", "rc-1", "sd"]);
    expect(LISTE.filter((b) => garde(b, { ...f, q: "cedre" })).map((b) => b.id)).toEqual(["rc-1"]);
    expect(LISTE.filter((b) => garde(b, { ...f, q: "fa-9" })).map((b) => b.id)).toEqual(["rc-2"]);
  });

  it("filtre par mois et par retard de pointage", () => {
    const f = { type: null, volet: null, aPointer: false, q: "" };
    expect(LISTE.filter((b) => garde(b, { ...f, mois: "2026-11" })).map((b) => b.id)).toEqual(["ov-1"]);
    expect(LISTE.filter((b) => garde(b, { ...f, mois: "" })).map((b) => b.id)).toEqual(["sd"]);
    expect(LISTE.filter((b) => garde(b, { ...f, retard: true }, jour)).map((b) => b.id)).toEqual(["rc-1"]);
  });

  it("range par mois, le plus récent d'abord, les bordereaux sans date à la fin", () => {
    const mois = parMois(LISTE);
    expect(mois.map((m) => m.mois)).toEqual(["2026-12", "2026-11", "2026-10", ""]);
    expect(mois[0].total).toBe(1250.5);
    expect(nomMois("2026-12")).toBe("décembre 2026");
    expect(nomMois("")).toBe("Sans date d'opération");
  });
});
