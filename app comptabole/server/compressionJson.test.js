import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import { compressionJson, SEUIL_COMPRESSION } from "./compressionJson.js";

describe("compressionJson", () => {
  let serveur;
  let base;
  const gros = { lignes: Array.from({ length: 400 }, (_, i) => ({ id: i, libelle: `Dossier ${i}` })) };

  beforeAll(async () => {
    const app = express();
    app.use("/api", compressionJson());
    app.get("/api/gros", (_req, res) => res.json(gros));
    app.get("/api/petit", (_req, res) => res.json({ ok: true }));
    app.get("/api/refus", (_req, res) => res.status(404).json({ ...gros, error: "introuvable" }));
    app.get("/api/auth/me", (_req, res) => res.json(gros));
    await new Promise((ok) => { serveur = app.listen(0, ok); });
    base = `http://127.0.0.1:${serveur.address().port}/api`;
  });
  afterAll(() => serveur?.close());

  it("compresse en Brotli, sinon en gzip, une grande réponse JSON (contenu et statut intacts)", async () => {
    expect(JSON.stringify(gros).length).toBeGreaterThan(SEUIL_COMPRESSION);
    const br = await fetch(`${base}/gros`, { headers: { "accept-encoding": "gzip, br" } });
    expect(br.headers.get("content-encoding")).toBe("br");
    expect(br.headers.get("content-type")).toContain("application/json");
    expect(br.headers.get("vary")).toContain("Accept-Encoding");
    expect(await br.json()).toEqual(gros);
    const gz = await fetch(`${base}/gros`, { headers: { "accept-encoding": "gzip" } });
    expect(gz.headers.get("content-encoding")).toBe("gzip");
    expect(await gz.json()).toEqual(gros);
    const refus = await fetch(`${base}/refus`, { headers: { "accept-encoding": "br" } });
    expect(refus.status).toBe(404);
    expect((await refus.json()).error).toBe("introuvable");
  });

  it("laisse en clair les petites réponses, les clients sans compression et l'authentification", async () => {
    const petit = await fetch(`${base}/petit`, { headers: { "accept-encoding": "br" } });
    expect(petit.headers.get("content-encoding")).toBeNull();
    const sans = await fetch(`${base}/gros`, { headers: { "accept-encoding": "identity" } });
    expect(sans.headers.get("content-encoding")).toBeNull();
    expect(await sans.json()).toEqual(gros);
    const auth = await fetch(`${base}/auth/me`, { headers: { "accept-encoding": "br" } });
    expect(auth.headers.get("content-encoding")).toBeNull();
  });
});
