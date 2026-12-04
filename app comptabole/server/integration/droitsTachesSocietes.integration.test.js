import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { api, connecterAdmin, creerBaseJetable, demarrerServeur } from "./helpers.js";

/**
 * Deux règles de droits :
 *  - créer ou dupliquer une société est réservé à l'administrateur (un collaborateur, même comptable, et le responsable
 *    des collaborateurs ne le peuvent pas ; modifier une fiche reste permis par le droit « modifier les sociétés ») ;
 *  - une tâche créée par une société ne se supprime que par l'administrateur : le responsable de la société ne le peut pas.
 * Contre un vrai PostgreSQL jetable (TEST_DATABASE_URL) ; ignoré sans cette variable.
 */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

describe.skipIf(!actif)("intégration PostgreSQL : droits de création de société et de suppression de tâche", () => {
  let base, serveur, admin, societeId, collab, rc, responsable;
  const jetonDe = (lien) => new URL(lien).searchParams.get("token");
  const MDP = "Mdp-Droits-Test-77!";

  async function compte(nom, corps) {
    const n = Math.random().toString(36).slice(2, 8);
    const identifiant = `${nom.toLowerCase()}.${n}`;
    const cree = await admin("POST", "/api/employes", { nom, prenom: "Test", identifiant, email: `${identifiant}@example.test`, statut: "actif", ...corps });
    expect(cree.status, cree.texte).toBe(201);
    await api(serveur.base)("POST", "/api/auth/activate", { token: jetonDe(cree.json.lienAcces), motDePasse: MDP });
    const connexion = await api(serveur.base)("POST", "/api/auth/login", { identifiant, motDePasse: MDP });
    expect(connexion.status, connexion.texte).toBe(200);
    return api(serveur.base, connexion.json.token);
  }

  beforeAll(async () => {
    base = await creerBaseJetable();
    serveur = await demarrerServeur(base.url);
    admin = await connecterAdmin(serveur.base);
    societeId = (await admin("POST", "/api/societes", { raisonSociale: "Société Droits", code: "DRT" })).json.id;
    collab = await compte("Collab", { role: "collaborateur", type: "Comptable", societesAssignees: [societeId] });
    rc = await compte("Rc", { role: "responsable_collaborateurs", type: "Comptable" });
    responsable = await compte("Resp", { role: "societe_employe", societeId, delegue: false });
  });
  afterAll(async () => {
    await serveur?.arreter();
    await base?.supprimer?.();
  });

  describe("création de société", () => {
    const nouvelle = (code) => ({ raisonSociale: `Société ${code}`, code });

    it("l'administrateur crée et duplique", async () => {
      expect((await admin("POST", "/api/societes", nouvelle("ADM1"))).status).toBe(201);
      expect([200, 201]).toContain((await admin("POST", `/api/societes/${societeId}/duplicate`, { code: "ADM2" })).status);
    });

    it("un collaborateur comptable et le responsable des collaborateurs ne peuvent ni créer ni dupliquer", async () => {
      for (const [nom, qui] of [["collaborateur", collab], ["responsable des collaborateurs", rc]]) {
        const cree = await qui("POST", "/api/societes", nouvelle(`X${nom.length}`));
        expect(cree.status, `${nom} : création`).toBe(403);
        expect(cree.json.error).toMatch(/administrateur/i);
        expect((await qui("POST", `/api/societes/${societeId}/duplicate`, { code: `Y${nom.length}` })).status, `${nom} : duplication`).toBe(403);
      }
    });

    it("le responsable d'une société cliente ne peut pas non plus créer", async () => {
      expect((await responsable("POST", "/api/societes", nouvelle("CLI1"))).status).toBe(403);
    });

    it("rien n'a été créé par les refus", async () => {
      const liste = (await admin("GET", "/api/societes")).json;
      const codes = (Array.isArray(liste) ? liste : liste.societes).map((s) => s.code);
      expect(codes).not.toContain("CLI1");
      expect(codes.filter((c) => /^X\d+$|^Y\d+$/.test(c))).toEqual([]);
    });

    it("modifier une fiche reste permis au comptable (droit « modifier les sociétés »)", async () => {
      const r = await collab("PATCH", `/api/societes/${societeId}`, { raisonSociale: "Société Droits", code: "DRT", telephone: "+216 70 000 000" });
      expect(r.status, r.texte).toBe(200);
    });
  });

  describe("suppression d'une tâche créée par une société", () => {
    const tacheSociete = async (statut = "a_faire") => {
      const r = await responsable("POST", "/api/taches", { titre: `Tâche société ${Math.random()}`, societeId, statut });
      expect(r.status, r.texte).toBe(201);
      return r.json.id;
    };

    it("le responsable de la société ne peut pas la supprimer, ni le responsable des collaborateurs", async () => {
      const id = await tacheSociete();
      const refus = await responsable("DELETE", `/api/taches/${id}`);
      expect(refus.status).toBe(403);
      expect(refus.json.error).toMatch(/administrateur/i);
      expect((await rc("DELETE", `/api/taches/${id}`)).status).toBe(403);
      expect((await collab("DELETE", `/api/taches/${id}`)).status).toBe(403);
      const encore = (await admin("GET", "/api/taches")).json;
      expect((Array.isArray(encore) ? encore : encore.taches).some((t) => t.id === id)).toBe(true);
    });

    it("l'administrateur la supprime, quel que soit son statut", async () => {
      const active = await tacheSociete("a_faire");
      expect((await admin("DELETE", `/api/taches/${active}`)).status).toBe(200);
      const enCours = await tacheSociete("en_cours");
      expect((await admin("DELETE", `/api/taches/${enCours}`)).status).toBe(200);
    });

    it("une tâche du cabinet reste supprimable par l'administrateur et le responsable des collaborateurs", async () => {
      const a = await admin("POST", "/api/taches", { titre: "Tâche cabinet A", societeId, statut: "a_faire" });
      const b = await admin("POST", "/api/taches", { titre: "Tâche cabinet B", societeId, statut: "a_faire" });
      expect(a.status, a.texte).toBe(201);
      expect((await admin("DELETE", `/api/taches/${a.json.id}`)).status).toBe(200);
      expect((await rc("DELETE", `/api/taches/${b.json.id}`)).status).toBe(200);
    });
  });
});
