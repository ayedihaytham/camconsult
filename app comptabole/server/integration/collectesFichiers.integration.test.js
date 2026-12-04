import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { api, connecterAdmin, creerBaseJetable, demarrerServeur } from "./helpers.js";

/** Pièces jointes de collecte, par rôle : dépôt, suppression, cloisonnement et entrées invalides ou hostiles. PostgreSQL jetable requis. */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 120_000, hookTimeout: 90_000 });

describe.skipIf(!actif)("intégration PostgreSQL : pièces jointes des collectes", () => {
  let tokenA, base, serveur, admin, sA, sB, clientA, clientB, collecteA;
  const jetonDe = (lien) => new URL(lien).searchParams.get("token");
  const PDF = "data:application/pdf;base64,JVBERi0xLjQKJSVFT0YK";
  const fichier = (extra = {}) => ({ onglet: "", nom: "releve.pdf", format: "pdf", taille: "1 Ko", dataUrl: PDF, ...extra });

  async function compteSociete(societeId, nom) {
    const n = Math.random().toString(36).slice(2, 8);
    const cree = await admin("POST", "/api/employes", { nom, prenom: "Societe", identifiant: `f.${n}`, email: `f.${n}@example.test`, type: "Comptable", role: "societe_employe", societeId });
    await api(serveur.base)("POST", "/api/auth/activate", { token: jetonDe(cree.json.lienAcces), motDePasse: "Mdp-Societe-Fichiers-77" });
    const c = await api(serveur.base)("POST", "/api/auth/login", { identifiant: `f.${n}`, motDePasse: "Mdp-Societe-Fichiers-77" });
    tokenA ??= c.json.token;
    return api(serveur.base, c.json.token);
  }

  beforeAll(async () => {
    base = await creerBaseJetable();
    serveur = await demarrerServeur(base.url);
    admin = await connecterAdmin(serveur.base);
    sA = (await admin("POST", "/api/societes", { raisonSociale: "Société A", code: "FA" })).json.id;
    sB = (await admin("POST", "/api/societes", { raisonSociale: "Société B", code: "FB" })).json.id;
    clientA = await compteSociete(sA, "Alpha");
    clientB = await compteSociete(sB, "Beta");
    collecteA = (await admin("POST", "/api/collectes", { societeId: sA, periode: "Fichiers 1", onglets: ["virements_recus"] })).json.id;
  });
  afterAll(async () => {
    await serveur?.arreter();
    await base?.supprimer();
  });

  it("dépôt autorisé : admin et société propriétaire ; refusé : autre société et sans jeton", async () => {
    expect((await admin("POST", `/api/collectes/${collecteA}/fichiers`, fichier())).status).toBe(201);
    expect((await clientA("POST", `/api/collectes/${collecteA}/fichiers`, fichier({ nom: "client.pdf" }))).status).toBe(201);
    expect((await clientB("POST", `/api/collectes/${collecteA}/fichiers`, fichier())).status).toBe(403);
    expect((await api(serveur.base)("POST", `/api/collectes/${collecteA}/fichiers`, fichier())).status).toBe(401);
  });

  it("l'autre société ne peut ni lire ni supprimer une pièce", async () => {
    expect((await clientB("GET", `/api/collectes/${collecteA}`)).status).toBeGreaterThanOrEqual(403);
    const id = (await admin("GET", `/api/collectes/${collecteA}`)).json.fichiers[0].id;
    expect((await clientB("DELETE", `/api/collectes/${collecteA}/fichiers/${id}`)).status).toBe(403);
    expect((await clientA("DELETE", `/api/collectes/${collecteA}/fichiers/${id}`)).status).toBe(200);
  });

  it("entrées invalides refusées (400) : nom vide, dataUrl trop courte ou sans base64, champs absents, mauvais types", async () => {
    const mauvais = [fichier({ nom: "" }), fichier({ nom: "/" }), fichier({ dataUrl: "x" }), fichier({ dataUrl: "javascript:alert(1)" }), fichier({ dataUrl: "https://exemple.test/a.pdf" }), { onglet: "" }, fichier({ nom: 42 }), fichier({ dataUrl: null }), fichier({ onglet: ["a"] })];
    for (const m of mauvais) expect((await clientA("POST", `/api/collectes/${collecteA}/fichiers`, m)).status, JSON.stringify(m).slice(0, 80)).toBe(400);
  });

  it("identifiant de collecte inexistant ou mal formé : réponse immédiate (jamais de requête en attente)", async () => {
    for (const id of ["00000000-0000-0000-0000-000000000000", "abc"]) {
      const r = await fetch(`${serveur.base}/api/collectes/${id}/fichiers`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tokenA}` }, body: JSON.stringify(fichier()), signal: AbortSignal.timeout(8000) });
      expect([400, 404, 500], id).toContain(r.status);
    }
  });

  it("contenus hostiles refusés : page HTML, SVG, exécutable, extension dangereuse ; le nom est réduit à son nom de base", async () => {
    const refuses = [
      fichier({ nom: "x.pdf", dataUrl: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==" }),
      fichier({ nom: "x.pdf", dataUrl: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=" }),
      fichier({ nom: "virus.exe", dataUrl: "data:application/octet-stream;base64,TVqQAAMAAAAEAAAA" }),
      fichier({ nom: "page.html", dataUrl: PDF }),
      fichier({ nom: "a.svg", dataUrl: PDF }),
    ];
    for (const f of refuses) expect((await clientA("POST", `/api/collectes/${collecteA}/fichiers`, f)).status, f.nom).toBe(400);
    const r = await clientA("POST", `/api/collectes/${collecteA}/fichiers`, fichier({ nom: "../../etc/passwd\u0000.pdf" }));
    expect(r.status).toBe(201);
    expect(r.json.fichiers.map((f) => f.nom)).toContain("passwd.pdf");
  });

  it("gros fichiers : 12 Mo accepté ; au-delà de la limite du serveur, refus propre 413 (pas 500)", async () => {
    const gros = (mo) => fichier({ nom: `gros${mo}.pdf`, dataUrl: `data:application/pdf;base64,${"A".repeat(mo * 1024 * 1024)}` });
    expect((await clientA("POST", `/api/collectes/${collecteA}/fichiers`, gros(12))).status).toBe(201);
    expect((await clientA("POST", `/api/collectes/${collecteA}/fichiers`, gros(30))).status).toBe(413);
  });
});
