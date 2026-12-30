import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { connecterAdmin, creerBaseJetable, demarrerServeur } from "./helpers.js";

/** Archiver puis désarchiver une collecte rend à chaque tableau l'état qu'il avait. PostgreSQL jetable requis. */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 120_000, hookTimeout: 90_000 });

describe.skipIf(!actif)("intégration PostgreSQL : désarchivage d'une collecte", () => {
  let base, serveur, admin, societe;

  beforeAll(async () => {
    base = await creerBaseJetable();
    serveur = await demarrerServeur(base.url);
    admin = await connecterAdmin(serveur.base);
    societe = (await admin("POST", "/api/societes", { raisonSociale: "Société A", code: "DA" })).json.id;
  });
  afterAll(async () => {
    await serveur?.arreter();
    await base?.supprimer();
  });

  const etats = (c) => Object.fromEntries(c.sections.map((s) => [s.onglet, [s.statut, s.recapStatut]]));

  it("des tableaux jamais envoyés ou demandés ne deviennent pas « Validé »", async () => {
    const id = (await admin("POST", "/api/collectes", { societeId: societe, periode: "Mars 2026", onglets: ["detail_achats", "etat_caisse"] })).json.id;
    await admin("POST", `/api/collectes/${id}/sections/etat_caisse/recap/send`, { nbCases: 1 });
    const avant = (await admin("GET", `/api/collectes/${id}`)).json;
    expect((await admin("PATCH", `/api/collectes/${id}`, { statut: "archive" })).json.statut).toBe("archive");
    const apres = (await admin("PATCH", `/api/collectes/${id}`, { statut: "valide" })).json;
    expect(etats(apres)).toEqual(etats(avant));
    expect(apres.statut).toBe(avant.statut);
  });
});
