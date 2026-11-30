import { existsSync } from "node:fs";
import { extname, normalize, join, sep } from "node:path";

/** Types des fichiers du build qui ont une version précompressée (.br, .gz) à côté d'eux (voir scripts/build-front.mjs). */
const TYPES = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

/** Encodage à servir pour un en-tête Accept-Encoding : Brotli d'abord, puis gzip, sinon aucun. */
export function encodagesAcceptes(accept = "") {
  // « br;q=0 » refuse explicitement un encodage.
  const acceptes = new Set(
    String(accept)
      .toLowerCase()
      .split(",")
      .map((partie) => {
        const [nom, ...params] = partie.split(";").map((x) => x.trim());
        const q = params.find((p) => p.startsWith("q="));
        return q && Number(q.slice(2)) === 0 ? null : nom;
      })
      .filter(Boolean),
  );
  return [acceptes.has("br") && ["br", ".br"], acceptes.has("gzip") && ["gzip", ".gz"]].filter(Boolean);
}

/**
 * Sert la version précompressée d'un fichier statique du build quand le navigateur l'accepte.
 * Seuls les fichiers du build sont concernés (jamais l'API : le flux temps réel /api/events doit rester non compressé).
 * Les fichiers hachés gardent leur cache long ; sans version compressée, la suite (express.static) sert le fichier tel quel.
 */
export function staticCompresse(dist) {
  const racine = normalize(dist + sep);
  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (req.path.startsWith("/api/")) return next();
    const type = TYPES[extname(req.path)];
    if (!type) return next();
    let fichier;
    try {
      fichier = normalize(join(dist, decodeURIComponent(req.path)));
    } catch {
      return next();
    }
    if (!fichier.startsWith(racine)) return next();
    for (const [encodage, suffixe] of encodagesAcceptes(req.headers["accept-encoding"])) {
      if (!existsSync(fichier + suffixe)) continue;
      res.setHeader("Content-Encoding", encodage);
      res.setHeader("Content-Type", type);
      res.setHeader("Vary", "Accept-Encoding");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      return res.sendFile(fichier + suffixe);
    }
    next();
  };
}
