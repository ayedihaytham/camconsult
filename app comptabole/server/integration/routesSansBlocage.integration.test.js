import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { api, creerBaseJetable, demarrerServeur } from "./helpers.js";

/**
 * Aucune route ne laisse une requête en attente : avec des identifiants mal formés (« abc ») dans chaque paramètre, chaque route de l'API répond
 * (peu importe le code) dans le délai. Une route sans protection contre les erreurs asynchrones (`safeRouter`) ferait pendre la requête.
 * PostgreSQL jetable (TEST_DATABASE_URL) ; ignoré sans cette variable.
 */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 300_000, hookTimeout: 90_000 });

const serveurDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const IGNOREES = [/^\/api\/events/, /^\/api\/auth\/logout/];

function routes() {
  const index = readFileSync(join(serveurDir, "index.js"), "utf-8");
  const imports = new Map();
  for (const m of index.matchAll(/import\s*\{\s*(\w+)\s*\}\s*from\s*"\.\/routes\/([\w-]+)\.js"/g)) imports.set(m[1], m[2]);
  const sortie = [];
  for (const m of index.matchAll(/app\.use\(\s*"(\/api\/[\w/-]+)"\s*,\s*(\w+)\s*\)/g)) {
    const fichier = imports.get(m[2]);
    if (!fichier) continue;
    const source = readFileSync(join(serveurDir, "routes", `${fichier}.js`), "utf-8");
    for (const r of source.matchAll(/\b\w*[Rr]outer\.(get|post|put|patch|delete)\(\s*["'`]([^"'`]*)["'`]/g)) {
      const chemin = `${m[1]}${r[2] === "/" ? "" : r[2]}`.replace(/:\w+\??/g, "abc");
      if (!IGNOREES.some((re) => re.test(chemin))) sortie.push({ methode: r[1].toUpperCase(), chemin });
    }
  }
  return sortie;
}

describe.skipIf(!actif)("intégration PostgreSQL : aucune requête laissée en attente", () => {
  let base, serveur, jeton;
  beforeAll(async () => {
    base = await creerBaseJetable();
    serveur = await demarrerServeur(base.url);
    jeton = (await api(serveur.base)("POST", "/api/auth/login", { identifiant: "admin.test", motDePasse: "Mdp-Admin-De-Test-1!" })).json.token;
  });
  afterAll(async () => {
    await serveur?.arreter();
    await base?.supprimer();
  });

  it("chaque route répond (jamais d'attente, jamais de 500) avec des identifiants mal formés", async () => {
    const bloquees = [];
    const pannes = [];
    for (const { methode, chemin } of routes()) {
      const sansCorps = methode === "GET" || methode === "DELETE";
      const r = await fetch(`${serveur.base}${chemin}`, {
        method: methode,
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${jeton}` },
        body: sansCorps ? undefined : "{}",
        signal: AbortSignal.timeout(6000),
      }).then(
        (x) => x.text().then(() => x.status),
        (e) => `BLOQUEE:${e.name}`,
      );
      if (typeof r === "string") bloquees.push(`${methode} ${chemin} -> ${r}`);
      else if (r === 500) pannes.push(`${methode} ${chemin}`);
    }
    expect(bloquees).toEqual([]);
    expect(pannes).toEqual([]);
  });
});
