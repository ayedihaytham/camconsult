import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { api, connecterAdmin, creerBaseJetable, demarrerServeur } from "./helpers.js";

/** Données du Dashboard (GET /api/data/bootstrap) par rôle : périmètre exact et absence de fuite de secrets. PostgreSQL jetable requis. */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 120_000, hookTimeout: 90_000 });

describe.skipIf(!actif)("intégration PostgreSQL : bootstrap (Dashboard) par rôle", () => {
  let base, serveur, admin, sA, sB, collabA, rc, clientA, clientB, ids, t;
  const jetonDe = (lien) => new URL(lien).searchParams.get("token");
  const MDP = "Mdp-Bootstrap-Test-77!";
  ids = {};
  t = {};

  async function compte(cle, nom, corps) {
    const n = Math.random().toString(36).slice(2, 8);
    const identifiant = `${nom.toLowerCase()}.${n}`;
    const cree = await admin("POST", "/api/employes", { nom, prenom: "Test", identifiant, email: `${identifiant}@example.test`, statut: "actif", ...corps });
    expect(cree.status, cree.texte).toBe(201);
    ids[cle] = cree.json.id;
    await api(serveur.base)("POST", "/api/auth/activate", { token: jetonDe(cree.json.lienAcces), motDePasse: MDP });
    const c = await api(serveur.base)("POST", "/api/auth/login", { identifiant, motDePasse: MDP });
    return api(serveur.base, c.json.token);
  }
  const tache = (titre, societeId, assigneId) => admin("POST", "/api/taches", { titre, societeId, assigneId });
  const idsDe = (l) => (l ?? []).map((x) => x.id).sort();

  beforeAll(async () => {
    base = await creerBaseJetable();
    serveur = await demarrerServeur(base.url);
    admin = await connecterAdmin(serveur.base);
    sA = (await admin("POST", "/api/societes", { raisonSociale: "Société A", code: "SA" })).json.id;
    sB = (await admin("POST", "/api/societes", { raisonSociale: "Société B", code: "SB" })).json.id;
    collabA = await compte("collabA", "CollabA", { role: "collaborateur", type: "Comptable", societesAssignees: [sA] });
    rc = await compte("rc", "Rc", { role: "responsable_collaborateurs", type: "Comptable" });
    clientA = await compte("clientA", "ClientA", { role: "societe_employe", societeId: sA, delegue: false });
    clientB = await compte("clientB", "ClientB", { role: "societe_employe", societeId: sB, delegue: false });
    for (const [cle, s, a] of [["tA", sA, ids.collabA], ["tB", sB, ids.rc], ["tA2", sA, ids.rc]]) {
      const r = await tache(cle, s, a);
      expect(r.status, r.texte).toBe(201);
      t[cle] = r.json.id;
    }
  });
  afterAll(async () => {
    await serveur?.arreter();
    await base?.supprimer?.();
  });

  it("sans session : 401", async () => {
    expect((await api(serveur.base)("GET", "/api/data/bootstrap")).status).toBe(401);
  });

  it("admin : toutes les sociétés et toutes les tâches", async () => {
    const r = await admin("GET", "/api/data/bootstrap");
    expect(r.status).toBe(200);
    expect(idsDe(r.json.societes)).toEqual([sA, sB].sort());
    expect(idsDe(r.json.taches)).toEqual([t.tA, t.tB, t.tA2].sort());
  });

  it("collaborateur affecté à A : société A seulement ; ses tâches seulement", async () => {
    const r = await collabA("GET", "/api/data/bootstrap");
    expect(r.status).toBe(200);
    expect(idsDe(r.json.societes)).toEqual([sA]);
    expect(idsDe(r.json.taches)).toEqual([t.tA]);
  });

  it("responsable des collaborateurs : voit les tâches qui lui sont confiées", async () => {
    const r = await rc("GET", "/api/data/bootstrap");
    expect(r.status).toBe(200);
    for (const id of [t.tB, t.tA2]) expect(idsDe(r.json.taches)).toContain(id);
  });

  it("client A : sa société seule ; aucune tâche du cabinet ; client B symétrique", async () => {
    const a = await clientA("GET", "/api/data/bootstrap");
    expect(idsDe(a.json.societes)).toEqual([sA]);
    expect(idsDe(a.json.taches)).toEqual([]);
    const b = await clientB("GET", "/api/data/bootstrap");
    expect(idsDe(b.json.societes)).toEqual([sB]);
    expect(idsDe(b.json.taches)).toEqual([]);
  });

  it("aucun secret (hachage, jeton, mot de passe) dans la réponse, quel que soit le rôle", async () => {
    for (const qui of [admin, collabA, rc, clientA, clientB]) {
      const texte = (await qui("GET", "/api/data/bootstrap")).texte;
      const m = texte.match(/.{40}("mdp_hash"|"motDePasse"|"password"|"passwordHash"|"hash"|"tokenHash"|"token_hash"|"lienAcces").{40}/i);
      expect(m?.[0], "fuite de secret").toBeUndefined();
    }
  });

  it("un client ne voit pas les comptes du cabinet ni ceux d'une autre société", async () => {
    const r = await clientA("GET", "/api/data/bootstrap");
    const visibles = (r.json.employes ?? []).map((e) => e.id);
    expect(visibles).not.toContain(ids.clientB);
    expect(visibles).not.toContain(ids.collabA);
  });
});
