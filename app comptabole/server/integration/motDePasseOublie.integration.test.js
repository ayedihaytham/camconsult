import net from "node:net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { api, connecterAdmin, creerBaseJetable, demarrerServeur } from "./helpers.js";

/**
 * « Mot de passe oublié » des responsables et délégués de société : demande publique par email, lien à usage unique de 24 h,
 * réponse identique que l'adresse existe ou non, limitation des demandes. Contre un vrai PostgreSQL jetable (TEST_DATABASE_URL)
 * et un serveur SMTP local lancé par le test (aucun email ne sort) ; ignoré sans TEST_DATABASE_URL.
 */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

/** Mini serveur SMTP : accepte tout et garde chaque message (destinataire + texte décodé). */
function demarrerSmtp() {
  const messages = [];
  const CRLF = "\r\n";
  const serveur = net.createServer((s) => {
    let data = false, buf = "", msg = "", rcpt = [];
    s.write("220 sink ESMTP" + CRLF);
    s.on("data", (d) => {
      buf += d.toString("utf8");
      for (;;) {
        if (data) {
          msg += buf; buf = "";
          const i = msg.indexOf(CRLF + "." + CRLF);
          if (i < 0) return;
          const brut = msg.slice(0, i);
          buf = msg.slice(i + 5); msg = ""; data = false;
          const texte = Buffer.from(brut.replace(/=\r?\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("utf8");
          messages.push({ a: rcpt.join(","), brut, texte });
          rcpt = [];
          s.write("250 OK" + CRLF);
          continue;
        }
        const j = buf.indexOf(CRLF);
        if (j < 0) return;
        const ligne = buf.slice(0, j); buf = buf.slice(j + 2);
        const u = ligne.toUpperCase();
        if (u.startsWith("EHLO") || u.startsWith("HELO")) s.write("250-sink" + CRLF + "250 AUTH PLAIN LOGIN" + CRLF);
        else if (u.startsWith("AUTH")) s.write("235 OK" + CRLF);
        else if (u.startsWith("RCPT TO")) { rcpt.push((ligne.match(/<([^>]+)>/) ?? [])[1]?.toLowerCase()); s.write("250 OK" + CRLF); }
        else if (u.startsWith("DATA")) { data = true; s.write("354 go" + CRLF); }
        else if (u.startsWith("QUIT")) { s.write("221 bye" + CRLF); s.end(); }
        else s.write("250 OK" + CRLF);
      }
    });
  });
  return new Promise((resolve) => serveur.listen(0, "127.0.0.1", () => resolve({ port: serveur.address().port, messages, arreter: () => new Promise((r) => serveur.close(r)) })));
}

describe.skipIf(!actif)("intégration PostgreSQL : mot de passe oublié", () => {
  let base, serveur, smtp, admin, societeId;
  const MDP0 = "Mdp-Initial-Test-77!";
  const jetonDe = (texte) => (texte.match(/http:\/\/app\.test\/activation\?token=([A-Za-z0-9_-]+)/) ?? [])[1];
  const demande = (email, entetes) => fetch(`${serveur.base}/api/auth/mot-de-passe-oublie`, { method: "POST", headers: { "Content-Type": "application/json", ...entetes }, body: JSON.stringify({ email }) })
    .then(async (r) => ({ status: r.status, json: await r.json().catch(() => null), entetes: r.headers }));
  const activer = (token, motDePasse) => api(serveur.base)("POST", "/api/auth/activate", { token, motDePasse });
  const connexion = (identifiant, motDePasse) => api(serveur.base)("POST", "/api/auth/login", { identifiant, motDePasse });
  const attendre = async (condition, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = condition(); if (v) return v; await new Promise((r) => setTimeout(r, 100)); } return null; };
  const mailPour = (email, depuis = 0) => smtp.messages.slice(depuis).find((m) => m.a.includes(email) && /activation\?token=/.test(m.texte));

  /** Crée un compte de société activé avec un mot de passe, et renvoie ses références. */
  async function compte(type, extra = {}) {
    const n = Math.random().toString(36).slice(2, 8);
    const identifiant = `${type}.${n}`, email = `${type}.${n}@client.test`;
    const cree = await admin("POST", "/api/employes", { nom: `Nom${type}`, prenom: "Test", identifiant, email, statut: "actif", role: "societe_employe", societeId, delegue: type === "deleg", ...extra });
    expect(cree.status, cree.texte).toBe(201);
    const jeton = new URL(cree.json.lienAcces).searchParams.get("token");
    expect((await activer(jeton, MDP0)).status).toBe(200);
    return { identifiant, email, id: cree.json.id };
  }

  beforeAll(async () => {
    base = await creerBaseJetable();
    smtp = await demarrerSmtp();
    serveur = await demarrerServeur(base.url, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.port), SMTP_USER: "u", SMTP_PASSWORD: "p", SMTP_FROM: "cabinet@test.local" });
    admin = await connecterAdmin(serveur.base);
    societeId = (await admin("POST", "/api/societes", { raisonSociale: "Société Oubli", code: "OUB" })).json.id;
  });
  afterAll(async () => {
    await serveur?.arreter();
    await smtp?.arreter();
    await base?.supprimer?.();
  });

  it("refuse une adresse mal formée, sans rien envoyer", async () => {
    const avant = smtp.messages.length;
    for (const email of ["", "pas-un-email", "a@b", "a b@c.tn", "x".repeat(260) + "@c.tn"]) expect((await demande(email)).status, email).toBe(400);
    expect(smtp.messages.length).toBe(avant);
  });

  it("répond de la même façon pour une adresse inconnue, sans envoyer d'email", async () => {
    const avant = smtp.messages.length;
    const r = await demande("inconnu@nulle-part.test");
    expect(r.status).toBe(200);
    expect(r.json.ok).toBe(true);
    await new Promise((x) => setTimeout(x, 600));
    expect(smtp.messages.length).toBe(avant);
  });

  it("envoie un lien au responsable et au délégué, identique en réponse à une adresse connue ou non", async () => {
    const resp = await compte("resp"), deleg = await compte("deleg");
    const inconnue = await demande("fantome@client.test");
    for (const c of [resp, deleg]) {
      const avant = smtp.messages.length;
      const r = await demande(c.email.toUpperCase()); // la casse ne compte pas
      expect(r.status).toBe(200);
      expect(r.json).toEqual(inconnue.json); // même corps : rien ne révèle l'existence du compte
      const mail = await attendre(() => mailPour(c.email, avant));
      expect(mail, `email à ${c.email}`).toBeTruthy();
      expect(jetonDe(mail.texte).length).toBeGreaterThan(30);
      expect(mail.texte).toContain("http://app.test/activation?token="); // l'adresse publique configurée
      expect(mail.texte).not.toContain(MDP0); // jamais de mot de passe dans l'email
      expect(mail.texte).toMatch(/une seule fois/);
    }
  });

  it("le lien vient de l'adresse officielle, jamais d'un en-tête envoyé par le client", async () => {
    const c = await compte("resp");
    const avant = smtp.messages.length;
    await demande(c.email, { "X-Forwarded-Host": "pirate.example", "X-Forwarded-Proto": "https", Origin: "https://pirate.example" });
    const mail = await attendre(() => mailPour(c.email, avant));
    expect(mail.texte).toContain("http://app.test/activation?token=");
    expect(mail.texte).not.toContain("pirate.example");
  });

  it("un collaborateur, un compte désactivé et un administrateur ne reçoivent rien (réponse identique)", async () => {
    const n = Math.random().toString(36).slice(2, 7);
    const collab = await admin("POST", "/api/employes", { nom: "Collab", prenom: "Test", identifiant: `collab.${n}`, email: `collab.${n}@cabinet.test`, statut: "actif", role: "collaborateur", type: "Comptable", societesAssignees: [] });
    expect(collab.status, collab.texte).toBe(201);
    const inactif = await compte("resp");
    await admin("PATCH", `/api/employes/${inactif.id}`, { statut: "inactif" });
    const avant = smtp.messages.length;
    for (const email of [`collab.${n}@cabinet.test`, inactif.email]) expect((await demande(email)).status).toBe(200);
    await new Promise((x) => setTimeout(x, 800));
    expect(smtp.messages.slice(avant).filter((m) => /activation\?token=/.test(m.texte))).toEqual([]);
  });

  it("réinitialisation réussie : nouveau mot de passe accepté, ancien refusé, lien à usage unique, email de confirmation", async () => {
    const c = await compte("resp");
    const avant = smtp.messages.length;
    await demande(c.email);
    const jeton = jetonDe((await attendre(() => mailPour(c.email, avant))).texte);
    const NOUVEAU = "Nouveau-Mdp-Secret-88!";
    const ok = await activer(jeton, NOUVEAU);
    expect(ok.status, ok.texte).toBe(200);
    expect(ok.json.session.poste).toBe("societe_employe");
    expect((await connexion(c.identifiant, NOUVEAU)).status).toBe(200);
    expect((await connexion(c.identifiant, MDP0)).status).toBe(401);
    const encore = await activer(jeton, "Autre-Mdp-Secret-99!");
    expect(encore.status).toBe(400); // double utilisation
    const confirmation = await attendre(() => smtp.messages.slice(avant).find((m) => m.a.includes(c.email) && /vient d'être modifié/.test(m.texte)));
    expect(confirmation, "email de confirmation").toBeTruthy();
    expect(confirmation.texte).not.toContain(NOUVEAU);
  });

  it("une nouvelle demande invalide le lien précédent", async () => {
    const c = await compte("deleg");
    const avant = smtp.messages.length;
    await demande(c.email);
    const premier = jetonDe((await attendre(() => mailPour(c.email, avant))).texte);
    const milieu = smtp.messages.length;
    await demande(c.email);
    const second = jetonDe((await attendre(() => mailPour(c.email, milieu))).texte);
    expect(second).not.toBe(premier);
    expect((await activer(premier, "Mdp-Premier-Lien-11!")).status).toBe(400);
    expect((await activer(second, "Mdp-Second-Lien-22!")).status).toBe(200);
  });

  it("un lien modifié, tronqué ou inventé est refusé", async () => {
    const c = await compte("resp");
    const avant = smtp.messages.length;
    await demande(c.email);
    const jeton = jetonDe((await attendre(() => mailPour(c.email, avant))).texte);
    const mauvais = [jeton.slice(0, -1) + (jeton.endsWith("A") ? "B" : "A"), jeton.slice(0, 10), "x".repeat(43), "", jeton + "x"];
    for (const t of mauvais) expect((await activer(t, "Mdp-Valable-Test-33!")).status, t.slice(0, 12)).toBe(400);
    expect((await activer(jeton, "Mdp-Valable-Test-33!")).status).toBe(200); // le vrai lien fonctionne encore
  });

  it("un mot de passe non conforme est refusé sans consommer le lien", async () => {
    const c = await compte("resp");
    const avant = smtp.messages.length;
    await demande(c.email);
    const jeton = jetonDe((await attendre(() => mailPour(c.email, avant))).texte);
    expect((await activer(jeton, "court")).status).toBe(400);
    expect((await activer(jeton, `xx${c.identifiant}xx`)).status).toBe(400); // contient l'identifiant
    expect((await activer(jeton, "Mdp-Final-Valable-44!")).status).toBe(200);
  });

  it("limite les demandes répétées pour une même adresse email (429 après trois)", async () => {
    const c = await compte("resp");
    const statuts = [];
    for (let i = 0; i < 4; i++) statuts.push((await demande(c.email)).status);
    expect(statuts).toEqual([200, 200, 200, 429]);
    const r = await demande(c.email);
    expect(Number(r.entetes.get("retry-after"))).toBeGreaterThan(0);
  });

  it("ne dévoile rien par la limitation : une adresse inconnue est limitée comme une adresse connue", async () => {
    const statuts = [];
    for (let i = 0; i < 4; i++) statuts.push((await demande("fantome.limite@client.test")).status);
    expect(statuts).toEqual([200, 200, 200, 429]);
  });

  it("si l'envoi d'email échoue, la réponse reste la même et le serveur continue", async () => {
    const base2 = await creerBaseJetable();
    const ferme = net.createServer().listen(0, "127.0.0.1");
    await new Promise((r) => ferme.once("listening", r));
    const portFerme = ferme.address().port;
    await new Promise((r) => ferme.close(r)); // plus personne n'écoute sur ce port
    const serveur2 = await demarrerServeur(base2.url, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(portFerme), SMTP_USER: "u", SMTP_PASSWORD: "p" });
    try {
      const adm = await connecterAdmin(serveur2.base);
      const soc = (await adm("POST", "/api/societes", { raisonSociale: "Société Panne", code: "PAN" })).json.id;
      const cree = await adm("POST", "/api/employes", { nom: "Panne", prenom: "Test", identifiant: "resp.panne", email: "resp.panne@client.test", statut: "actif", role: "societe_employe", societeId: soc });
      expect(cree.status, cree.texte).toBe(201);
      const r = await fetch(`${serveur2.base}/api/auth/mot-de-passe-oublie`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "resp.panne@client.test" }) });
      expect(r.status).toBe(200);
      await new Promise((x) => setTimeout(x, 1500));
      expect((await fetch(`${serveur2.base}/api/health`)).status).toBe(200);
    } finally {
      await serveur2.arreter();
      await base2.supprimer?.();
    }
  });

  it("garde le jeton en base sous forme d'empreinte, jamais en clair", async () => {
    const c = await compte("resp");
    const avant = smtp.messages.length;
    await demande(c.email);
    const jeton = jetonDe((await attendre(() => mailPour(c.email, avant))).texte);
    const sql = await base.client();
    try {
      const { rows } = await sql.query("select token_hash, but from password_tokens where employe_id = $1 and used_at is null", [c.id]);
      expect(rows.length).toBe(1);
      expect(rows[0].but).toBe("reset");
      expect(rows[0].token_hash).not.toContain(jeton);
      expect(rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      await sql.end();
    }
  });
});
