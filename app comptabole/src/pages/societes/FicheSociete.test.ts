import { describe, expect, it } from "vitest";
import { changementsFiche, erreurFiche } from "./FicheSociete";
import type { Societe } from "@/types";

const societe = { raisonSociale: "Démo SARL", code: "CLI-0001", theme: "PME", telephone: "", email: "", adresse: "", rne: "", tva: "", pays: "TN" } as Societe;
const champs = { raisonSociale: "Démo SARL", code: "CLI-0001", theme: "PME", telephone: "", email: "", adresseRue: "", codePostal: "", ville: "", rne: "", tva: "", pays: "TN" };

describe("fiche société", () => {
  it("n'envoie que les champs changés", () => {
    expect(changementsFiche(societe, champs)).toEqual({});
    expect(changementsFiche(societe, { ...champs, telephone: " 71 000 000 " })).toEqual({ telephone: "71 000 000" });
  });

  it("recompose l'adresse quand une de ses parties change", () => {
    const patch = changementsFiche(societe, { ...champs, ville: "Sousse" });
    expect(patch).toMatchObject({ ville: "Sousse", adresseRue: "", codePostal: "" });
    expect(patch.adresse).toContain("Sousse");
  });

  it("garde les contrôles de saisie", () => {
    expect(erreurFiche(champs)).toBeNull();
    expect(erreurFiche({ ...champs, raisonSociale: "A" })).toMatch(/raison sociale/);
    expect(erreurFiche({ ...champs, code: "" })).toMatch(/code/);
    expect(erreurFiche({ ...champs, email: "x@y" })).toMatch(/e-mail/);
    expect(erreurFiche({ ...champs, pays: "Tunisie" })).toMatch(/2 lettres/);
  });
});
