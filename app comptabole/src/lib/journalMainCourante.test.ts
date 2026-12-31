import { describe, expect, it } from "vitest";
import type { JournalEntry } from "@/store/journal";
import { compteurs, garde, initiales, jourDe, nomJour, parJour, sensible, libelleElement, libelleSujet } from "./journalMainCourante";

// Données SYNTHÉTIQUES uniquement. Heures à midi pour rester dans le même jour quel que soit le fuseau.
const e = (id: string, at: string, actor: string, action: string, entity: string, label: string) => ({ id, at, actor, action, entity, label }) as JournalEntry;
const jour = "2026-12-14";
const LISTE = [
  e("1", "2026-12-14T12:30:00", "Mohamed Ayedi", "suppression", "bordereau", "Bordereau RC-115 supprimé"),
  e("2", "2026-12-14T12:10:00", "Sana Trabelsi", "creation", "societe", "Société « Cèdre » ajoutée"),
  e("3", "2026-12-14T11:00:00", "Sana Trabelsi", "connexion", "compte", "Sana Trabelsi (collaborateur)"),
  e("4", "2026-12-14T03:00:00", "Système", "modification", "donnees", "Sauvegarde terminée"),
  e("5", "2026-12-13T12:00:00", "Mohamed Ayedi", "modification", "compte", "Mot de passe d'un collaborateur réinitialisé : Karim"),
  e("6", "2026-12-12T12:00:00", "Karim Jaziri", "modification", "facture", "Facture 2026-049 modifiée"),
];

describe("journal, la main courante", () => {
  it("marque les gestes sensibles, y compris une réinitialisation écrite en modification", () => {
    expect(LISTE.filter(sensible).map((x) => x.id)).toEqual(["1", "5"]);
  });

  it("masque les connexions, filtre le jour et les gestes sensibles, cherche sans accents", () => {
    const f = { q: "", filtre: null, sansConnexions: true };
    expect(LISTE.filter((x) => garde(x, f, jour)).map((x) => x.id)).toEqual(["1", "2", "4", "5", "6"]);
    expect(LISTE.filter((x) => garde(x, { ...f, filtre: "aujourdhui" }, jour)).map((x) => x.id)).toEqual(["1", "2", "4"]);
    expect(LISTE.filter((x) => garde(x, { ...f, filtre: "sensibles" }, jour)).map((x) => x.id)).toEqual(["1", "5"]);
    expect(LISTE.filter((x) => garde(x, { ...f, q: "cedre" }, jour)).map((x) => x.id)).toEqual(["2"]);
    expect(LISTE.filter((x) => garde(x, { ...f, q: "factures" }, jour)).map((x) => x.id)).toEqual(["6"]);
  });

  it("compte les gestes et les personnes du jour, sans les connexions ni le système", () => {
    expect(compteurs(LISTE, jour)).toEqual({ aujourdhui: 3, sensibles: 2, personnes: 2 });
  });

  it("range par jour et nomme les jours", () => {
    expect(parJour(LISTE).map((j) => j.jour)).toEqual(["2026-12-14", "2026-12-13", "2026-12-12"]);
    expect(jourDe("2026-12-14T12:30:00")).toBe("2026-12-14");
    expect(nomJour("2026-12-14", jour)).toBe("Aujourd'hui, lundi 14 décembre");
    expect(nomJour("2026-12-13", jour)).toBe("Hier, dimanche 13 décembre");
    expect(nomJour("2026-12-12", jour)).toBe("Samedi 12 décembre");
    expect(nomJour("2025-12-31", jour)).toBe("Mercredi 31 décembre 2025");
    expect(initiales("Mohamed Ayedi")).toBe("MA");
  });

  it("remplace les codes internes par leur nom", () => {
    expect(libelleElement({ entity: "bordereau", label: "remise_cheque RC-9" })).toBe("Remise de chèques RC-9");
    expect(libelleElement({ entity: "bordereau", label: "virement OV-2" })).toBe("Ordre de virement OV-2");
    expect(libelleElement({ entity: "collecte", label: "Tableau « detail_achats » modifié" })).toBe("Tableau « Détail des achats » modifié");
    expect(libelleElement({ entity: "message", label: "Groupe 1b4e28ba-2fa1-11d2-883f-0016d3cca427" })).toBe("Groupe");
    expect(libelleSujet("suivi_devise")).toBe("Suivi devise");
  });
});
