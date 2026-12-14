import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { createServer } from "node:net";
import { tmpdir } from "node:os";

const require = createRequire(import.meta.url);
const pg = require("pg");
const racine = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/**
 * Base PostgreSQL jetable pour les tests d'intégration. TEST_DATABASE_URL pointe vers un serveur PostgreSQL de TEST (jamais la
 * production) ; chaque suite y crée sa propre base, au nom aléatoire, et la supprime à la fin. Aucune autre base n'est touchée.
 */
export async function creerBaseJetable(urlServeur = process.env.TEST_DATABASE_URL) {
  // Garde-fou : ces tests créent et suppriment des bases. Ils refusent tout serveur qui n'est pas la machine locale (ou, en CI,
  // le conteneur de service) : jamais une base distante, donc jamais la production.
  const hote = new URL(urlServeur).hostname;
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(hote))
    throw new Error(`TEST_DATABASE_URL refusé : l'hôte « ${hote} » n'est pas local. Les tests d'intégration ne visent jamais une base distante.`);
  const nom = `it_${randomBytes(6).toString("hex")}`;
  const admin = new pg.Client({ connectionString: urlServeur });
  await admin.connect();
  await admin.query(`create database ${nom}`);
  await admin.end();
  const u = new URL(urlServeur);
  u.pathname = `/${nom}`;
  const url = u.toString();
  return {
    nom,
    url,
    async supprimer() {
      const c = new pg.Client({ connectionString: urlServeur });
      await c.connect();
      await c.query(`drop database if exists ${nom} with (force)`);
      await c.end();
    },
    async client() {
      const c = new pg.Client({ connectionString: url });
      await c.connect();
      return c;
    },
  };
}

const portLibre = () =>
  new Promise((resolve, reject) => {
    const s = createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });

/** Démarre le vrai serveur (server/index.js, mode production) sur la base jetable. Les secrets sont aléatoires et propres au test. */
export async function demarrerServeur(urlBase, extra = {}) {
  // Le port libre est relâché avant que le serveur ne le prenne : une autre suite lancée en parallèle peut le prendre entre-temps.
  // Le serveur qui arrive second s'arrête (EADDRINUSE), mais la santé répondrait quand même… celle du serveur de l'AUTRE suite, qui
  // recevrait alors nos requêtes (constaté en CI : sociétés en trop dans une base, « other side closed » à l'arrêt de l'autre
  // serveur). On n'accepte donc le serveur qu'après SA ligne « écoute sur le port », et on réessaie sur un autre port s'il est pris.
  for (let essai = 1; ; essai++) {
    try {
      return await lancerServeur(urlBase, extra, await portLibre());
    } catch (e) {
      if (!(e instanceof PortPris) || essai >= 5) throw e;
    }
  }
}

class PortPris extends Error {}

async function lancerServeur(urlBase, extra, port) {
  const env = {
    PATH: process.env.PATH,
    SystemRoot: process.env.SystemRoot,
    NODE_ENV: "production",
    // Les tests couvrent tous les modules : on ouvre tout (en production, MODULES_ACTIFS absent n'ouvre que les modules validés).
    ENVIRONNEMENT: "test",
    MODULES_ACTIFS: "*",
    API_PORT: String(port),
    PORT: String(port),
    DATABASE_URL: urlBase,
    JWT_SECRET: randomBytes(32).toString("hex"),
    ADMIN_IDENTIFIANT: "admin.test",
    ADMIN_PASSWORD: "Mdp-Admin-De-Test-1!",
    CORS_ORIGIN: "http://localhost",
    APP_URL: "http://app.test",
    // Aucun fichier .env n'est lu (dotenv ignore un chemin inexistant) : seul l'environnement ci-dessous existe pour le serveur de test.
    DOTENV_CONFIG_PATH: join(tmpdir(), "aucun-fichier-env-pour-les-tests"),
    // Valeurs vides explicites : dotenv ne remplace jamais une variable déjà définie, donc le fichier .env du poste (SMTP, clés
    // d'IA…) n'est pas lu par le serveur de test et aucun email ni appel externe ne peut partir.
    SMTP_HOST: "",
    SMTP_USER: "",
    SMTP_PASSWORD: "",
    ANTHROPIC_API_KEY: "",
    ANTHROPIC_BASE_URL: "",
    RUSPINA_OCR_URL: "",
    ALLOW_DATA_RESET: "",
    CLIENT_IP_HEADER: "",
    ...extra,
  };
  const journal = [];
  const enfant = spawn(process.execPath, ["server/index.js"], { cwd: racine, env });
  enfant.stdout.on("data", (d) => journal.push(String(d)));
  enfant.stderr.on("data", (d) => journal.push(String(d)));
  const base = `http://127.0.0.1:${port}`;
  const debut = Date.now();
  const ecoute = `écoute sur le port ${port}`;
  for (;;) {
    if (enfant.exitCode !== null || enfant.signalCode !== null) {
      const texte = journal.join("");
      if (texte.includes("EADDRINUSE")) throw new PortPris(`port ${port} déjà pris`);
      throw new Error(`Le serveur s'est arrêté au démarrage : ${texte.slice(-600)}`);
    }
    // Tant que notre serveur n'a pas annoncé écouter sur CE port, une réponse sur ce port peut venir d'un autre serveur.
    if (!journal.join("").includes(ecoute)) {
      if (Date.now() - debut > 30_000) {
        enfant.kill();
        throw new Error("Le serveur n'a pas démarré en 30 s");
      }
      await new Promise((r) => setTimeout(r, 100));
      continue;
    }
    try {
      const r = await fetch(`${base}/api/health`);
      if (r.ok) break;
    } catch {
      /* pas encore prêt */
    }
    if (Date.now() - debut > 30_000) throw new Error("Le serveur n'a pas démarré en 30 s");
    await new Promise((r) => setTimeout(r, 250));
  }
  return {
    base,
    env,
    journal: () => journal.join(""),
    arreter: () =>
      new Promise((resolve) => {
        if (enfant.exitCode !== null || enfant.signalCode !== null) return resolve();
        enfant.once("exit", resolve);
        enfant.kill();
      }),
  };
}

export const api = (base, jeton) => async (methode, chemin, corps) => {
  const r = await fetch(`${base}${chemin}`, {
    method: methode,
    headers: { "Content-Type": "application/json", ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });
  const texte = await r.text();
  let json = null;
  try {
    json = JSON.parse(texte);
  } catch {
    /* corps non JSON */
  }
  return { status: r.status, json, texte, entetes: r.headers };
};

export async function connecterAdmin(base) {
  const r = await api(base)("POST", "/api/auth/login", { identifiant: "admin.test", motDePasse: "Mdp-Admin-De-Test-1!" });
  if (r.status !== 200) throw new Error(`Connexion admin impossible : ${r.status}`);
  return api(base, r.json.token);
}
