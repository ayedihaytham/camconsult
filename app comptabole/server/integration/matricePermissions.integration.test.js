import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { api, connecterAdmin, creerBaseJetable, demarrerServeur } from "./helpers.js";
import { releverRoutes } from "./routesProtegees.integration.test.js";

/**
 * Matrice permanente rôles × routes : les modules réservés à l'admin (Journal, Bordereaux, Facturation, TTN, Souche, Administrateurs)
 * et les opérations réservées à l'admin (sauvegarde, restauration, réinitialisation, sessions, 2FA, honoraires, grille AFFECTAT, conversations,
 * création de société) refusent un collaborateur et un compte société (403, jamais 2xx ni 500) ; le cabinet seul accède à l'apurement.
 * Les routes sont relevées dans le code source : une route ajoutée à un module admin sans garde fait échouer ce test.
 */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 180_000, hookTimeout: 90_000 });

const MODULES_ADMIN = ["/api/administrateurs", "/api/bordereaux", "/api/employes", "/api/facturation", "/api/journal"];
// Souche de chèques (20/12/2026) : l'admin, et le compte société (« Ma souche ») pour sa propre société seulement.
const SOUCHE = "/api/souche-cheques";
// États financiers et AFFECTAT : admin et responsable des collaborateurs (20/12/2026), jamais un collaborateur ni un compte société.
const MODULES_FINANCE = ["/api/balances", "/api/grille-affectat", "/api/immobilisations", "/api/notes"];
const OPERATIONS_ADMIN = [
  "GET /api/data/backup", "POST /api/data/restore", "POST /api/data/reset", "POST /api/employes/bulk-delete",
  "GET /api/employes/:ID/sessions", "POST /api/employes/:ID/sessions/revoquer-toutes",
  "POST /api/auth/2fa/preparer", "POST /api/auth/2fa/activer", "POST /api/auth/2fa/desactiver", "POST /api/auth/2fa/codes-secours", "GET /api/auth/2fa/statut",
  "PATCH /api/auth/credentials", "PATCH /api/auth/profile",
  "POST /api/honoraires", "POST /api/honoraires/import", "PATCH /api/honoraires/:ID", "DELETE /api/honoraires/:ID",
  "POST /api/conversations", "PATCH /api/conversations/:ID", "DELETE /api/conversations/:ID",
  "POST /api/societes", "POST /api/societes/:ID/duplicate",
];
const ID = "00000000-0000-0000-0000-000000000000";
const normaliser = (s) => s.replace(/:ID/g, ID);

describe("matrice des routes réservées à l'admin", () => {
  it("le relevé contient bien les routes de chaque module réservé (garde-fou)", () => {
    const routes = releverRoutes();
    for (const p of [...MODULES_ADMIN, ...MODULES_FINANCE, SOUCHE]) expect(routes.filter((r) => r.chemin.startsWith(p)).length, p).toBeGreaterThan(0);
    for (const op of OPERATIONS_ADMIN) {
      const [m, c] = normaliser(op).split(" ");
      expect(routes.some((r) => r.methode === m && r.chemin === c), op).toBe(true);
    }
  });
});

describe.skipIf(!actif)("intégration PostgreSQL : matrice rôles × routes admin", () => {
  let base, serveur, admin, collab, rc, client, sA;
  const jetonDe = (lien) => new URL(lien).searchParams.get("token");
  const MDP = "Mdp-Matrice-Test-77!";
  async function compte(nom, corps) {
    const n = Math.random().toString(36).slice(2, 8);
    const identifiant = `${nom.toLowerCase()}.${n}`;
    const cree = await admin("POST", "/api/employes", { nom, prenom: "Test", identifiant, email: `${identifiant}@example.test`, statut: "actif", ...corps });
    expect(cree.status, cree.texte).toBe(201);
    await api(serveur.base)("POST", "/api/auth/activate", { token: jetonDe(cree.json.lienAcces), motDePasse: MDP });
    const c = await api(serveur.base)("POST", "/api/auth/login", { identifiant, motDePasse: MDP });
    return api(serveur.base, c.json.token);
  }
  beforeAll(async () => {
    base = await creerBaseJetable();
    serveur = await demarrerServeur(base.url);
    admin = await connecterAdmin(serveur.base);
    sA = (await admin("POST", "/api/societes", { raisonSociale: "Société A", code: "SA" })).json.id;
    collab = await compte("Collab", { role: "collaborateur", type: "Comptable", societesAssignees: [sA] });
    rc = await compte("Rc", { role: "responsable_collaborateurs", type: "Comptable" });
    client = await compte("Client", { role: "societe_employe", societeId: sA, delegue: false });
  });
  afterAll(async () => {
    await serveur?.arreter();
    await base?.supprimer?.();
  });

  const refus = async (qui, nom, methode, chemin) => {
    const r = await qui(methode, chemin, methode === "GET" || methode === "DELETE" ? undefined : {});
    expect([401, 403], `${nom} : ${methode} ${chemin} → ${r.status} ${r.texte.slice(0, 80)}`).toContain(r.status);
  };

  it("modules admin : collaborateur, responsable des collaborateurs et compte société refusés sur chaque route", async () => {
    const routes = releverRoutes().filter((r) => MODULES_ADMIN.some((p) => r.chemin.startsWith(p)));
    expect(routes.length).toBeGreaterThan(15);
    for (const { methode, chemin } of routes) {
      for (const [nom, qui] of [["collaborateur", collab], ["responsable collaborateurs", rc], ["société", client]]) await refus(qui, nom, methode, chemin);
    }
  });

  it("états financiers et AFFECTAT : collaborateur et compte société refusés, responsable des collaborateurs admis", async () => {
    const routes = releverRoutes().filter((r) => MODULES_FINANCE.some((p) => r.chemin.startsWith(p)));
    expect(routes.length).toBeGreaterThan(5);
    for (const { methode, chemin } of routes) {
      for (const [nom, qui] of [["collaborateur", collab], ["société", client]]) await refus(qui, nom, methode, chemin);
    }
    expect((await rc("GET", "/api/grille-affectat")).status).toBe(200);
    // La grille elle-même reste à l'administrateur (31/12/2026).
    for (const { methode, chemin } of routes.filter((r) => r.chemin.startsWith("/api/grille-affectat") && r.methode.toUpperCase() !== "GET"))
      await refus(rc, "responsable collaborateurs", methode, chemin);
  });

  it("opérations réservées à l'admin : refusées aux trois autres rôles", async () => {
    for (const op of OPERATIONS_ADMIN) {
      const [methode, chemin] = normaliser(op).split(" ");
      for (const [nom, qui] of [["collaborateur", collab], ["responsable collaborateurs", rc], ["société", client]]) await refus(qui, nom, methode, chemin);
    }
  });

  it("souche de chèques : collaborateur et responsable des collaborateurs refusés ; le compte société, sa société seulement", async () => {
    const routes = releverRoutes().filter((r) => r.chemin.startsWith(SOUCHE));
    expect(routes.length).toBeGreaterThan(4);
    for (const { methode, chemin } of routes) {
      for (const [nom, qui] of [["collaborateur", collab], ["responsable collaborateurs", rc]]) await refus(qui, nom, methode, chemin);
    }
    await refus(client, "société", "GET", `${SOUCHE}/synthese`);
    const autre = (await admin("POST", "/api/societes", { raisonSociale: "Société B", code: "SB" })).json.id;
    await refus(client, "société", "GET", `${SOUCHE}?societeId=${autre}`);
    const etrangere = await client("POST", SOUCHE, { societeId: autre, banque: "BIAT", numCheque: "1" });
    expect(etrangere.status, etrangere.texte).toBe(403);
    const plage = await client("POST", `${SOUCHE}/import`, { societeId: sA, lignes: [{ banque: "BIAT", numCheque: "101" }, { banque: "BIAT", numCheque: "102" }] });
    expect(plage.status, plage.texte).toBe(201);
    expect(plage.json.importes).toBe(2);
    const mien = await client("GET", `${SOUCHE}?societeId=${sA}`);
    expect(mien.status).toBe(200);
    expect(mien.json.map((c) => c.numCheque)).toEqual(["101", "102"]);
    const chezB = await admin("POST", SOUCHE, { societeId: autre, banque: "STB", numCheque: "9" });
    const idB = chezB.json[0].id;
    expect((await client("PATCH", `${SOUCHE}/${idB}`, { banque: "STB", numCheque: "9", montant: 1 })).status).toBe(403);
    expect((await client("DELETE", `${SOUCHE}/${idB}`)).status).toBe(403);
    expect((await client("DELETE", `${SOUCHE}/${mien.json[0].id}`)).status).toBe(200);
  });

  it("apurement (module cabinet) : fermé au compte société sur toutes ses routes", async () => {
    const routes = releverRoutes().filter((r) => r.chemin.startsWith("/api/apurement"));
    expect(routes.length).toBeGreaterThan(5);
    for (const { methode, chemin } of routes) await refus(client, "société", methode, chemin);
  });
});
