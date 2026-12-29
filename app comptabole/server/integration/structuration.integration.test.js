import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { api, connecterAdmin, creerBaseJetable, demarrerServeur } from "./helpers.js";

/** Structuration (arborescence de dossiers/fichiers) par rôle : cloisonnement, déplacements incohérents, fichiers hostiles, identifiants mal formés. */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 120_000, hookTimeout: 90_000 });
const PNG = "data:image/png;base64,iVBORw0KGgo=";

describe.skipIf(!actif)("intégration PostgreSQL : Structuration par rôle", () => {
  let base, serveur, admin, sA, sB, comptable, stagiaire, collabB, clientA, clientB;
  const jetonDe = (lien) => new URL(lien).searchParams.get("token");
  const MDP = "Mdp-Structure-Test-77!";
  async function compte(nom, corps) {
    const n = Math.random().toString(36).slice(2, 8);
    const identifiant = `${nom.toLowerCase()}.${n}`;
    const cree = await admin("POST", "/api/employes", { nom, prenom: "Test", identifiant, email: `${identifiant}@example.test`, statut: "actif", ...corps });
    expect(cree.status, cree.texte).toBe(201);
    await api(serveur.base)("POST", "/api/auth/activate", { token: jetonDe(cree.json.lienAcces), motDePasse: MDP });
    const c = await api(serveur.base)("POST", "/api/auth/login", { identifiant, motDePasse: MDP });
    return api(serveur.base, c.json.token);
  }
  const dossier = (societeId, libelle, parentId = null) => admin("POST", "/api/noeuds", { libelle, type: "dossier", societeId, parentId });
  const fichier = (societeId, parentId, extra = {}) => ({ libelle: "doc.png", type: "fichier", societeId, parentId, format: "image/png", taille: "1 Ko", dataUrl: PNG, ...extra });

  beforeAll(async () => {
    base = await creerBaseJetable();
    serveur = await demarrerServeur(base.url);
    admin = await connecterAdmin(serveur.base);
    sA = (await admin("POST", "/api/societes", { raisonSociale: "Société A", code: "SA" })).json.id;
    sB = (await admin("POST", "/api/societes", { raisonSociale: "Société B", code: "SB" })).json.id;
    comptable = await compte("Comptable", { role: "collaborateur", type: "Comptable", societesAssignees: [sA] });
    stagiaire = await compte("Stagiaire", { role: "collaborateur", type: "Stagiaire", societesAssignees: [sA] });
    collabB = await compte("CollabB", { role: "collaborateur", type: "Comptable", societesAssignees: [sB] });
    clientA = await compte("ClientA", { role: "societe_employe", societeId: sA, delegue: false });
    clientB = await compte("ClientB", { role: "societe_employe", societeId: sB, delegue: false });
  });
  afterAll(async () => {
    await serveur?.arreter();
    await base?.supprimer?.();
  });

  it("cloisonnement : liste et contenu limités à la société ; dossier réservé au cabinet invisible au client", async () => {
    const dA = (await dossier(sA, "Dossier A")).json.id;
    const dB = (await dossier(sB, "Dossier B")).json.id;
    const priv = (await dossier(sA, "Interne cabinet", dA)).json.id;
    await admin("PATCH", `/api/noeuds/${priv}`, { libelle: "Interne cabinet" });
    const f = (await admin("POST", "/api/noeuds", fichier(sA, dA))).json.id;
    const ids = async (qui) => (await qui("GET", "/api/noeuds")).json.map((n) => n.id);
    expect(await ids(comptable)).toContain(dA);
    expect(await ids(comptable)).not.toContain(dB);
    expect(await ids(clientA)).toContain(dA);
    expect(await ids(clientA)).not.toContain(dB);
    expect((await clientB("GET", `/api/noeuds/${f}/contenu`)).status).toBe(403);
    expect((await collabB("GET", `/api/noeuds/${f}/contenu`)).status).toBe(403);
    expect((await clientA("GET", `/api/noeuds/${f}/contenu`)).status).toBe(200);
    expect((await api(serveur.base)("GET", "/api/noeuds")).status).toBe(401);
  });

  it("rangement dans un mois passé : la date choisie est gardée ; jamais dans le futur ; date invalide refusée", async () => {
    const d = (await dossier(sA, "Achat")).json.id;
    const passe = await admin("POST", "/api/noeuds", fichier(sA, d, { creeLe: "2026-01-31" }));
    expect(passe.status).toBe(201);
    expect(passe.json.creeLe.slice(0, 10)).toBe("2026-01-31");
    const aujourdhui = new Date().toISOString().slice(0, 10);
    const futur = await admin("POST", "/api/noeuds", fichier(sA, d, { creeLe: "2999-12-31" }));
    expect(futur.json.creeLe.slice(0, 10) <= aujourdhui).toBe(true);
    expect((await admin("POST", "/api/noeuds", fichier(sA, d, { creeLe: "2026-02-31" }))).status).toBe(400);
    // Le client de la société range aussi dans un mois passé.
    const client = await clientA("POST", "/api/noeuds", fichier(sA, d, { creeLe: "2026-03-31" }));
    expect(client.status).toBe(201);
    expect(client.json.creeLe.slice(0, 10)).toBe("2026-03-31");
  });

  it("droits d'écriture : stagiaire et clients ne créent pas de dossier, ne modifient ni ne suppriment", async () => {
    const d = (await dossier(sA, "Droits")).json.id;
    for (const [nom, qui] of [["stagiaire", stagiaire], ["client", clientA]]) {
      expect((await qui("POST", "/api/noeuds", { libelle: "X", type: "dossier", societeId: sA })).status, nom).toBe(403);
      expect((await qui("PATCH", `/api/noeuds/${d}`, { libelle: "Y" })).status, nom).toBe(403);
      expect((await qui("POST", `/api/noeuds/${d}/duplicate`)).status, nom).toBe(403);
      expect((await qui("POST", "/api/noeuds/bulk-delete", { ids: [d] })).status, nom).toBe(403);
    }
    expect((await collabB("PATCH", `/api/noeuds/${d}`, { libelle: "Y" })).status).toBe(403);
    expect((await collabB("POST", "/api/noeuds/bulk-delete", { ids: [d] })).status).toBe(403);
    expect((await comptable("PATCH", `/api/noeuds/${d}`, { libelle: "Renommé" })).status).toBe(200);
  });

  it("déplacement incohérent refusé : dans lui-même, dans son descendant, ou vers une société hors périmètre", async () => {
    const parent = (await dossier(sA, "Parent")).json.id;
    const enfant = (await dossier(sA, "Enfant", parent)).json.id;
    const soi = await comptable("PATCH", `/api/noeuds/${parent}`, { parentId: parent });
    expect([400, 403, 409], `dans lui-même → ${soi.status}`).toContain(soi.status);
    const cycle = await comptable("PATCH", `/api/noeuds/${parent}`, { parentId: enfant });
    expect([400, 403, 409], `dans son descendant → ${cycle.status}`).toContain(cycle.status);
    const dehors = await comptable("PATCH", `/api/noeuds/${enfant}`, { societeId: sB, parentId: null });
    expect([403, 404], `vers une autre société → ${dehors.status}`).toContain(dehors.status);
    const liste = (await admin("GET", "/api/noeuds")).json;
    const e = liste.find((n) => n.id === enfant);
    expect(e.societeId).toBe(sA);
    expect(liste.some((n) => n.id === parent)).toBe(true);
  });

  it("fichiers : un compte société ne dépose pas de contenu exécutable ou illisible ; nom nettoyé", async () => {
    const d = (await dossier(sA, "Dépôts")).json.id;
    const html = await clientA("POST", "/api/noeuds", fichier(sA, d, { libelle: "page.html", format: "text/html", dataUrl: "data:text/html;base64,PGgxPng8L2gxPg==" }));
    expect(html.status, html.texte).toBe(400);
    const exe = await clientA("POST", "/api/noeuds", fichier(sA, d, { libelle: "x.exe", dataUrl: "data:application/x-msdownload;base64,TVo=" }));
    expect(exe.status).toBe(400);
    const faux = await clientA("POST", "/api/noeuds", fichier(sA, d, { dataUrl: "pas-une-data-url" }));
    expect(faux.status).toBe(400);
    const chemin = await clientA("POST", "/api/noeuds", fichier(sA, d, { libelle: "..\\..\\secret.png" }));
    expect(chemin.status, chemin.texte).toBe(201);
    expect(chemin.json.libelle).toBe("secret.png");
    const ok = await clientA("POST", "/api/noeuds", fichier(sA, d));
    expect(ok.status, ok.texte).toBe(201);
    const racine = await clientA("POST", "/api/noeuds", fichier(sA, null));
    expect(racine.status).toBe(403);
  });

  it("identifiants mal formés : jamais de blocage ni de 500", async () => {
    for (const [m, c, b] of [["GET", "/api/noeuds/abc/contenu"], ["PATCH", "/api/noeuds/abc", { libelle: "x" }], ["POST", "/api/noeuds/abc/duplicate"], ["POST", "/api/noeuds/bulk-delete", { ids: ["abc"] }], ["POST", "/api/noeuds", { libelle: "x", type: "dossier", societeId: "abc" }], ["POST", "/api/noeuds", { libelle: "x", type: "dossier", societeId: sA, parentId: "abc" }]]) {
      const r = await admin(m, c, b);
      expect(r.status, `${m} ${c} → ${r.status}`).toBeLessThan(500);
    }
  });

  it("suppression d'un dossier : ses descendants disparaissent, rien d'autre", async () => {
    const p = (await dossier(sA, "A supprimer")).json.id;
    const e = (await dossier(sA, "Sous-dossier", p)).json.id;
    const autre = (await dossier(sA, "A garder")).json.id;
    expect((await comptable("POST", "/api/noeuds/bulk-delete", { ids: [p] })).status).toBe(403);
    expect((await admin("POST", "/api/noeuds/bulk-delete", { ids: [p] })).json.deleted).toBe(1);
    const ids = (await admin("GET", "/api/noeuds")).json.map((n) => n.id);
    expect(ids).not.toContain(p);
    expect(ids).not.toContain(e);
    expect(ids).toContain(autre);
  });

  it("copie d'un dossier : sous-arborescence recopiée avec le même périmètre ; copie interdite hors périmètre", async () => {
    const p = (await dossier(sA, "Modèle")).json.id;
    await dossier(sA, "Enfant modèle", p);
    const r = await comptable("POST", `/api/noeuds/${p}/duplicate`);
    expect(r.status, r.texte).toBe(201);
    expect(r.json.length).toBe(2);
    expect(r.json.every((n) => n.societeId === sA)).toBe(true);
    expect((await collabB("POST", `/api/noeuds/${p}/duplicate`)).status).toBe(403);
  });
});
