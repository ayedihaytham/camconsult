import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { api, connecterAdmin, creerBaseJetable, demarrerServeur } from "./helpers.js";

/** Stock et Messagerie par rôle : cloisonnement, usurpation d'auteur, valeurs invalides, envois simultanés. PostgreSQL jetable requis. */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 120_000, hookTimeout: 90_000 });

describe.skipIf(!actif)("intégration PostgreSQL : Stock et Messagerie par rôle", () => {
  let base, serveur, admin, sA, sB, collabA, rc, clientA, clientB, collabLibre, ids;
  const jetonDe = (lien) => new URL(lien).searchParams.get("token");
  const MDP = "Mdp-StockMsg-Test-77!";
  ids = {};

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
  const mouvement = (societeId, extra = {}) => ({ societeId, natureMarchandise: "Marchandise test", fournisseur: "Fourn", achatDate: "2026-09-01", achatNumFacture: "F1", achatLignes: [{ designation: "A", quantite: 2, prixUnitaire: 10, montantDevise: 20, montantTnd: 70, unite: "kg" }], ...extra });

  beforeAll(async () => {
    base = await creerBaseJetable();
    serveur = await demarrerServeur(base.url);
    admin = await connecterAdmin(serveur.base);
    sA = (await admin("POST", "/api/societes", { raisonSociale: "Société A", code: "SA" })).json.id;
    sB = (await admin("POST", "/api/societes", { raisonSociale: "Société B", code: "SB" })).json.id;
    collabA = await compte("collabA", "CollabA", { role: "collaborateur", type: "Comptable", societesAssignees: [sA] });
    collabLibre = await compte("collabLibre", "CollabLibre", { role: "collaborateur", type: "Comptable", societesAssignees: [sB] });
    rc = await compte("rc", "Rc", { role: "responsable_collaborateurs", type: "Comptable" });
    clientA = await compte("clientA", "ClientA", { role: "societe_employe", societeId: sA, delegue: false });
    clientB = await compte("clientB", "ClientB", { role: "societe_employe", societeId: sB, delegue: false });
  });
  afterAll(async () => {
    await serveur?.arreter();
    await base?.supprimer?.();
  });

  describe("Stock", () => {
    let mvA;
    it("admin, responsable des collaborateurs, collaborateur affecté et compte de la société créent ; jamais un compte ou un collaborateur d'une autre société", async () => {
      const r = await admin("POST", "/api/stock/mouvements", mouvement(sA));
      expect(r.status, r.texte).toBe(201);
      mvA = r.json.id;
      expect((await rc("POST", "/api/stock/mouvements", mouvement(sA))).status).toBe(201);
      expect((await collabA("POST", "/api/stock/mouvements", mouvement(sA))).status).toBe(201);
      expect((await collabLibre("POST", "/api/stock/mouvements", mouvement(sA))).status).toBe(403);
      expect((await clientA("POST", "/api/stock/mouvements", mouvement(sA))).status).toBe(201);
      expect((await clientB("POST", "/api/stock/mouvements", mouvement(sA))).status).toBe(403);
      expect((await api(serveur.base)("POST", "/api/stock/mouvements", mouvement(sA))).status).toBe(401);
    });

    it("lecture, modification, suppression et circuit cloisonnés", async () => {
      for (const [nom, qui] of [["compte d'une autre société", clientB], ["collaborateur d'une autre société", collabLibre]]) {
        expect((await qui("GET", `/api/stock/mouvements?societeId=${sA}`)).status, `${nom} : liste`).toBe(403);
        expect((await qui("PATCH", `/api/stock/mouvements/${mvA}`, { note: "x" })).status, `${nom} : patch`).toBe(403);
        expect((await qui("DELETE", `/api/stock/mouvements/${mvA}`)).status, `${nom} : delete`).toBe(403);
        expect((await qui("GET", `/api/stock/mouvements/${mvA}/circuit`)).status, `${nom} : circuit`).toBe(403);
      }
      expect((await collabA("GET", `/api/stock/mouvements?societeId=${sA}`)).status).toBe(200);
      expect((await clientA("GET", `/api/stock/mouvements?societeId=${sA}`)).status).toBe(200);
      expect((await clientA("GET", `/api/stock/mouvements/${mvA}/circuit`)).status).toBe(200);
    });

    it("compteurs et synthèse ne révèlent que les sociétés accessibles", async () => {
      await admin("POST", "/api/stock/mouvements", mouvement(sB));
      const c = await collabA("GET", "/api/stock/compteurs");
      expect(Object.keys(c.json)).toEqual([sA]);
      expect(Object.keys((await clientA("GET", "/api/stock/compteurs")).json)).toEqual([sA]);
      expect(Object.keys((await clientB("GET", "/api/stock/compteurs")).json)).toEqual([sB]);
    });

    it("valeurs invalides refusées (400), jamais 500 : nombre non fini, date illisible, société mal formée", async () => {
      const mauvais = [
        mouvement(sA, { achatLignes: [{ designation: "A", quantite: "abc" }] }),
        mouvement(sA, { achatLignes: [{ designation: "A", quantite: "1e999" }] }),
        mouvement(sA, { achatDate: "pas-une-date" }),
        mouvement(sA, { venteDate: "31/31/2026x" }),
        mouvement(sA, { societeId: "abc" }),
        mouvement(sA, { achatCours: "1e400" }),
      ];
      for (const m of mauvais) expect((await admin("POST", "/api/stock/mouvements", m)).status, JSON.stringify(m).slice(0, 90)).toBe(400);
    });

    it("créations simultanées (double clic) : numéros d'ordre tous distincts", async () => {
      const rs = await Promise.all(Array.from({ length: 6 }, (_, i) => admin("POST", "/api/stock/mouvements", mouvement(sA, { achatNumFacture: `PAR${i}` }))));
      expect(rs.map((r) => r.status)).toEqual([201, 201, 201, 201, 201, 201]);
      const ordres = (await admin("GET", `/api/stock/mouvements?societeId=${sA}`)).json.map((m) => m.ordre);
      expect(new Set(ordres).size).toBe(ordres.length);
    });
  });

  describe("Messagerie", () => {
    const msg = (conversationId, auteurId, extra = {}) => ({ conversationId, auteurId, contenu: "Bonjour", ...extra });

    it("un client écrit dans sa conversation ; pas dans celle d'un autre client ni d'un autre", async () => {
      expect((await clientA("POST", "/api/messages", msg(`conv-${ids.clientA}`, ids.clientA))).status).toBe(201);
      expect((await clientA("POST", "/api/messages", msg(`conv-${ids.clientB}`, ids.clientA))).status).toBe(403);
      expect((await clientA("POST", "/api/messages", msg(`conv-${ids.collabA}`, ids.clientA))).status).toBe(403);
    });

    it("lecture cloisonnée : le client B ne voit pas les messages du client A", async () => {
      await clientA("POST", "/api/messages", msg(`conv-${ids.clientA}`, ids.clientA, { contenu: "SECRET-A" }));
      const lu = await clientB("GET", "/api/messages");
      expect(lu.status).toBe(200);
      expect(JSON.stringify(lu.json)).not.toContain("SECRET-A");
      const luCollabLibre = await collabLibre("GET", "/api/messages");
      expect(JSON.stringify(luCollabLibre.json)).not.toContain("SECRET-A");
      const luCollabA = await collabA("GET", "/api/messages");
      expect(JSON.stringify(luCollabA.json)).toContain("SECRET-A");
    });

    it("pièce jointe et réactions : mêmes droits que la conversation", async () => {
      const pj = { libelle: "doc.pdf", dataUrl: "data:application/pdf;base64,JVBERi0x", mime: "application/pdf", tailleOctets: 10 };
      const m = await clientA("POST", "/api/messages", msg(`conv-${ids.clientA}`, ids.clientA, { pieceJointe: pj }));
      expect(m.status).toBe(201);
      expect((await clientA("GET", `/api/messages/${m.json.id}/piece-jointe`)).status).toBe(200);
      expect((await clientB("GET", `/api/messages/${m.json.id}/piece-jointe`)).status).toBe(403);
      expect((await clientB("POST", `/api/messages/${m.json.id}/reaction`, { emoji: "👍" })).status).toBe(403);
      expect((await clientA("POST", `/api/messages/${m.json.id}/reaction`, { emoji: "💀" })).status).toBe(400);
    });

    it("l'auteur est celui de la session : ni usurpation d'un autre, ni faux message du cabinet ; statut et heure imposés par le serveur", async () => {
      await clientA("POST", "/api/messages", msg(`conv-${ids.clientA}`, ids.clientB, { contenu: "FAUX-AUTEUR" }));
      await clientA("POST", "/api/messages", msg(`conv-${ids.clientA}`, "me", { contenu: "FAUX-CABINET", statut: "lu" }));
      await clientA("POST", "/api/messages", msg(`conv-${ids.clientA}`, ids.clientA, { contenu: "ANTIDATE", envoyeLe: "2001-01-01T00:00:00Z" }));
      const lu = (await admin("GET", "/api/messages")).json;
      const de = (c) => lu.find((x) => x.contenu === c);
      expect(de("FAUX-AUTEUR").auteurId).toBe(ids.clientA);
      expect(de("FAUX-CABINET").auteurId).toBe(ids.clientA);
      expect(de("FAUX-CABINET").statut).toBe("envoye");
      expect(new Date(de("ANTIDATE").envoyeLe).getFullYear()).toBeGreaterThan(2020);
      const reponse = await admin("POST", "/api/messages", msg(`conv-${ids.clientA}`, ids.clientA, { contenu: "DU-CABINET" }));
      expect(reponse.json.auteurId).toBe("me");
    });

    it("entrées invalides : date illisible et message démesuré refusés (400), pièce jointe hostile refusée", async () => {
      expect((await clientA("POST", "/api/messages", msg(`conv-${ids.clientA}`, ids.clientA, { envoyeLe: "pas-une-date" }))).status).toBe(400);
      expect((await clientA("POST", "/api/messages", msg(`conv-${ids.clientA}`, ids.clientA, { contenu: "x".repeat(2_000_000) }))).status).toBe(400);
      for (const pj of [
        { libelle: "a.pdf", dataUrl: "data:text/html;base64,PHNjcmlwdD4=" },
        { libelle: "page.html", dataUrl: "data:application/pdf;base64,JVBERi0x" },
        { libelle: "a.pdf", dataUrl: "javascript:alert(1)" },
      ])
        expect((await clientA("POST", "/api/messages", msg(`conv-${ids.clientA}`, ids.clientA, { pieceJointe: pj }))).status, pj.libelle).toBe(400);
    });

    it("lecture marquée par la session : un client ne peut pas marquer « lu » ses propres messages en se faisant passer pour un autre", async () => {
      await clientA("POST", "/api/messages", msg(`conv-${ids.clientA}`, ids.clientA, { contenu: "A-NE-PAS-MARQUER" }));
      await clientA("POST", "/api/messages/mark-read", { conversationId: `conv-${ids.clientA}`, viewerAuthorId: "quelquun-d-autre" });
      const m = (await admin("GET", "/api/messages")).json.find((x) => x.contenu === "A-NE-PAS-MARQUER");
      expect(m.statut).toBe("envoye");
    });

    it("un même envoi rejoué (même identifiant d'envoi) ne crée qu'un message et ne notifie pas deux fois", async () => {
      const corps = msg(`conv-${ids.clientA}`, ids.clientA, { contenu: "REJOUE", clientId: "envoi-rejoue-0001" });
      const un = await clientA("POST", "/api/messages", corps);
      const deux = await clientA("POST", "/api/messages", corps);
      expect(un.status).toBe(201);
      expect(deux.status).toBe(200);
      expect(deux.json.id).toBe(un.json.id);
      const lu = (await admin("GET", "/api/messages")).json.filter((x) => x.contenu === "REJOUE");
      expect(lu).toHaveLength(1);
      // un identifiant d'envoi différent est un nouveau message
      const autre = await clientA("POST", "/api/messages", { ...corps, clientId: "envoi-rejoue-0002" });
      expect(autre.status).toBe(201);
    });

    it("envois simultanés : tous enregistrés (pas d'erreur)", async () => {
      const rs = await Promise.all(Array.from({ length: 5 }, () => clientA("POST", "/api/messages", msg(`conv-${ids.clientA}`, ids.clientA, { contenu: "DOUBLE" }))));
      expect(rs.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
    });

    it("groupe : seuls les membres lisent et écrivent", async () => {
      const g = await admin("POST", "/api/conversations", { type: "groupe", titre: "Groupe test", membreIds: [ids.collabA, ids.clientA] });
      expect(g.status).toBe(201);
      {
        const gid = g.json.id;
        expect((await collabA("POST", "/api/messages", msg(gid, ids.collabA, { contenu: "GROUPE-OK" }))).status).toBe(201);
        expect((await clientB("POST", "/api/messages", msg(gid, ids.clientB))).status).toBe(403);
        expect(JSON.stringify((await clientB("GET", "/api/messages")).json)).not.toContain("GROUPE-OK");
        expect((await clientA("POST", "/api/conversations", { type: "groupe", titre: "x", membreIds: [] })).status).toBe(403);
      }
    });
  });
});
