import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { connecterAdmin, creerBaseJetable, demarrerServeur } from "./helpers.js";

/**
 * Le temps passé sur une tâche : « Commencer » enregistre commence_le, « Terminer » le garde avec termine_le, « Rouvrir » reprend
 * depuis le premier « Commencer », « Remettre à faire » efface. Contre un vrai PostgreSQL jetable (TEST_DATABASE_URL).
 */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

describe.skipIf(!actif)("intégration PostgreSQL : temps passé sur une tâche", () => {
  let base, serveur, admin, societeId;

  beforeAll(async () => {
    base = await creerBaseJetable();
    serveur = await demarrerServeur(base.url);
    admin = await connecterAdmin(serveur.base);
    societeId = (await admin("POST", "/api/societes", { raisonSociale: "Société Temps", code: "TPS" })).json.id;
  });
  afterAll(async () => {
    await serveur?.arreter();
    await base?.supprimer?.();
  });

  it("enregistre le début, le garde jusqu'à la fin, le reprend à la réouverture et l'efface à « Remettre à faire »", async () => {
    const cree = await admin("POST", "/api/taches", { titre: "Contrôler la caisse", societeId });
    expect(cree.status, cree.texte).toBe(201);
    const id = cree.json.id;
    expect(cree.json.commenceLe).toBeNull();

    const commencee = (await admin("PATCH", `/api/taches/${id}`, { statut: "en_cours" })).json;
    expect(commencee.commenceLe).toBeTruthy();
    expect(Math.abs(Date.now() - new Date(commencee.commenceLe).getTime())).toBeLessThan(60_000);

    const modifiee = (await admin("PATCH", `/api/taches/${id}`, { titre: "Contrôler la caisse d'octobre" })).json;
    expect(modifiee.commenceLe).toBe(commencee.commenceLe);

    const terminee = (await admin("PATCH", `/api/taches/${id}`, { statut: "termine" })).json;
    expect(terminee.commenceLe).toBe(commencee.commenceLe);
    expect(terminee.termineLe).toBeTruthy();

    const rouverte = (await admin("PATCH", `/api/taches/${id}`, { statut: "en_cours" })).json;
    expect(rouverte.commenceLe).toBe(commencee.commenceLe);
    expect(rouverte.termineLe).toBeNull();

    const remise = (await admin("PATCH", `/api/taches/${id}`, { statut: "a_faire" })).json;
    expect(remise.commenceLe).toBeNull();
  });
});
