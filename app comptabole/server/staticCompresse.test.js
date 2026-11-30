import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { encodagesAcceptes, staticCompresse } from "./staticCompresse.js";

describe("encodagesAcceptes", () => {
  it("préfère Brotli, puis gzip, et respecte q=0", () => {
    expect(encodagesAcceptes("gzip, deflate, br").map(([e]) => e)).toEqual(["br", "gzip"]);
    expect(encodagesAcceptes("gzip").map(([e]) => e)).toEqual(["gzip"]);
    expect(encodagesAcceptes("br;q=0, gzip;q=0.8").map(([e]) => e)).toEqual(["gzip"]);
    expect(encodagesAcceptes("")).toEqual([]);
  });
});

describe("staticCompresse", () => {
  let dist;
  let serveur;
  let base;
  const contenu = "console.log('bonjour');".repeat(100);

  beforeAll(async () => {
    dist = mkdtempSync(join(tmpdir(), "dist-"));
    mkdirSync(join(dist, "assets"));
    writeFileSync(join(dist, "assets", "app.js"), contenu);
    writeFileSync(join(dist, "assets", "app.js.br"), brotliCompressSync(contenu));
    writeFileSync(join(dist, "assets", "app.js.gz"), gzipSync(contenu));
    writeFileSync(join(dist, "assets", "seul.js"), contenu);
    const app = express();
    app.use(staticCompresse(dist));
    app.use(express.static(dist));
    app.get("/api/events", (_req, res) => res.type("text/plain").send("flux"));
    await new Promise((ok) => { serveur = app.listen(0, ok); });
    base = `http://127.0.0.1:${serveur.address().port}`;
  });
  afterAll(() => {
    serveur?.close();
    rmSync(dist, { recursive: true, force: true });
  });

  it("envoie la version Brotli avec le bon type, et le contenu d'origine une fois décodé", async () => {
    const r = await fetch(`${base}/assets/app.js`, { headers: { "accept-encoding": "br" } });
    expect(r.headers.get("content-encoding")).toBe("br");
    expect(r.headers.get("content-type")).toContain("text/javascript");
    expect(r.headers.get("vary")).toBe("Accept-Encoding");
    expect(await r.text()).toBe(contenu);
  });

  it("se rabat sur gzip, puis sur le fichier tel quel", async () => {
    const gz = await fetch(`${base}/assets/app.js`, { headers: { "accept-encoding": "gzip" } });
    expect(gz.headers.get("content-encoding")).toBe("gzip");
    expect(await gz.text()).toBe(contenu);
    const brut = await fetch(`${base}/assets/seul.js`, { headers: { "accept-encoding": "br, gzip" } });
    expect(brut.headers.get("content-encoding")).toBeNull();
    expect(await brut.text()).toBe(contenu);
  });

  it("ne touche ni à l'API ni aux chemins hors du build", async () => {
    const api = await fetch(`${base}/api/events`, { headers: { "accept-encoding": "br" } });
    expect(api.headers.get("content-encoding")).toBeNull();
    const hors = await fetch(`${base}/assets/..%2f..%2fapp.js`, { headers: { "accept-encoding": "br" } });
    expect(hors.headers.get("content-encoding")).toBeNull();
  });
});
