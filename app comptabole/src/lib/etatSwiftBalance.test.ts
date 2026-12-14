import { describe, expect, it } from "vitest";
import { balance, comptesSwift, chercheSwift, dansFiltre, devisesProposees, etatSocieteSwift, etatSwift, facturesAEnvoyer, ligneVide, lignesDe, majLigne, segmentsJauge, statutLocal, texteReste } from "./etatSwiftBalance";
import type { SwiftVirement } from "@/types";

// Données SYNTHÉTIQUES uniquement.
const v = (p: Partial<SwiftVirement>): SwiftVirement => ({
  id: "v1", societeId: "s1", date: "2026-10-30", montant: 100000, libelle: "Import tissu", banque: "BIAT", envoye: true, justifie: 0, reste: 100000,
  devise: "EUR", equivalentDevise: null, justifieDevise: 0, resteDevise: null, statut: "a_justifier", factures: [], ...p,
});
const f = (numFacture: string, montantDevise: number, devise = "EUR", taux = 3.4) => ({ numFacture, montantDevise, devise, taux, montantTnd: Math.round(montantDevise * taux * 1000) / 1000 });

describe("le calcul virement − factures", () => {
  it("suit la règle du serveur : à justifier sans facture, en cours sans équivalent, justifié à 0,001 près, écart au-delà", () => {
    expect(statutLocal(1000, 0, 0)).toBe("a_justifier");
    expect(statutLocal(null, 500, 1)).toBe("en_cours");
    expect(statutLocal(1000, 999.9996, 2)).toBe("justifie");
    expect(statutLocal(1000, 1200, 2)).toBe("ecart");
    expect(statutLocal(1000, 600, 1)).toBe("en_cours");
  });

  it("ne compte que les factures dans la devise du virement, et donne la contre-valeur de toutes", () => {
    const b = balance(2500, "eur", [f("A", 1300, "EUR", 3.15), f("B", 400, "USD", 3.1)]);
    expect(b.devise).toBe("EUR");
    expect(b.justifieDevise).toBe(1300);
    expect(b.reste).toBe(1200);
    expect(b.justifieTnd).toBe(4095 + 1240);
    expect(b.autreDevise).toBe(true);
    expect(b.statut).toBe("en_cours");
  });

  it("dit le reste comme la ligne l'affiche", () => {
    expect(texteReste(false, balance(null, "EUR", []))).toBe("pas encore envoyé");
    expect(texteReste(true, balance(null, "EUR", []))).toBe("en attente des factures");
    expect(texteReste(true, balance(null, "EUR", [f("A", 10)]))).toBe("équivalent en devise à indiquer");
    expect(texteReste(true, balance(1000, "EUR", [f("A", 400)]))).toMatch(/^reste 600,00\sEUR$/);
    expect(texteReste(true, balance(1000, "EUR", [f("A", 1200)]))).toMatch(/^200,00\sEUR de trop$/);
    expect(texteReste(true, balance(1000, "EUR", [f("A", 600), f("B", 400)]))).toMatch(/^2 factures, 1\s000,00\sEUR$/);
  });

  it("la jauge : l'équivalent vaut la piste, et c'est le total qui la fixe en cas de dépassement", () => {
    expect(segmentsJauge(balance(null, "EUR", []), [])).toBeNull();
    const j = segmentsJauge(balance(1000, "EUR", [f("A", 250)]), [f("A", 250)])!;
    expect(j).toEqual({ piste: 100, segments: [25], borne: null });
    const e = segmentsJauge(balance(1000, "EUR", [f("A", 1250)]), [f("A", 1250)])!;
    expect(e.piste).toBe(80);
    expect(e.borne).toBe(80);
  });
});

describe("la saisie des factures", () => {
  it("le montant en dinars suit montant × taux, sauf saisi à la main", () => {
    let l = ligneVide("EUR");
    l = majLigne(l, { montantDevise: 1300 });
    l = majLigne(l, { taux: 3.15 });
    expect(l.montantTnd).toBe(4095);
    l = majLigne(l, { montantTnd: 4100, tndManuel: true });
    l = majLigne(l, { taux: 3.2 });
    expect(l.montantTnd).toBe(4100);
  });

  it("reconnaît un montant en dinars saisi à la main à la relecture, et n'envoie pas les clés locales", () => {
    const [a, b] = lignesDe([f("A", 100), { ...f("B", 100), montantTnd: 345 }]);
    expect(a.tndManuel).toBe(false);
    expect(b.tndManuel).toBe(true);
    const envoi = facturesAEnvoyer([{ ...a, numFacture: "  A-1 " }]);
    expect(envoi[0]).not.toHaveProperty("cle");
    expect(envoi[0]).not.toHaveProperty("tndManuel");
    expect(envoi[0].numFacture).toBe("A-1");
  });

  it("propose l'euro et le dollar, et garde une autre devise déjà enregistrée", () => {
    expect(devisesProposees("")).toEqual(["EUR", "USD"]);
    expect(devisesProposees("usd")).toEqual(["EUR", "USD"]);
    expect(devisesProposees("GBP")).toEqual(["EUR", "USD", "GBP"]);
  });
});

describe("filtres et entrée", () => {
  const liste = [
    v({ id: "a", envoye: false }),
    v({ id: "b", statut: "a_justifier" }),
    v({ id: "c", statut: "ecart", factures: [{ ...f("YK-1", 10), fournisseur: "YKK Europe" }] }),
    v({ id: "d", statut: "en_cours" }),
    v({ id: "e", statut: "justifie" }),
  ];
  it("« attendent un geste » réunit les brouillons, les virements sans facture et les écarts", () => {
    expect(etatSwift(liste[0])).toBe("brouillon");
    expect(liste.filter((x) => dansFiltre(x, "attente")).map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(comptesSwift(liste)).toEqual({ attente: 3, en_cours: 1, justifie: 1, montant: 500000 });
  });

  it("cherche aussi dans les n° et les fournisseurs des factures, sans accents", () => {
    expect(liste.filter((x) => chercheSwift(x, "ykk")).map((x) => x.id)).toEqual(["c"]);
    expect(chercheSwift(v({ libelle: "Règlement" }), "reglement")).toBe(true);
  });

  it("l'état d'une société : le plus urgent de ses virements l'emporte", () => {
    const r = { societeId: "s1", virements: 3, montant: 1, justifies: 1, enCours: 1, aJustifier: 1, dernierVirement: null };
    expect(etatSocieteSwift(undefined)).toBe("aucun");
    expect(etatSocieteSwift(r)).toBe("a_justifier");
    expect(etatSocieteSwift({ ...r, aJustifier: 0 })).toBe("en_cours");
    expect(etatSocieteSwift({ ...r, aJustifier: 0, enCours: 0 })).toBe("justifie");
  });
});
