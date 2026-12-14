import { brotliCompress, gzip, constants } from "node:zlib";
import { promisify } from "node:util";
import { encodagesAcceptes } from "./staticCompresse.js";

const brotli = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

/** En dessous de cette taille, compresser coûte plus que ça ne rapporte. */
export const SEUIL_COMPRESSION = 2048;

/**
 * Compresse les réponses JSON de l'API (res.json) : l'amorce et la liste des
 * dossiers pèsent plus d'un mégaoctet en clair. Compression asynchrone (la
 * boucle du serveur n'est pas bloquée), Brotli rapide (qualité 4) ou gzip.
 * Le flux en direct (/api/events, res.write) n'est pas concerné.
 * Les routes d'authentification restent en clair : aucune réponse portant un
 * secret de session n'est compressée (précaution contre les attaques par
 * longueur de réponse compressée).
 */
export function compressionJson() {
  return (req, res, next) => {
    const encodage = encodagesAcceptes(req.headers["accept-encoding"])[0]?.[0] ?? null;
    if (!encodage || req.path.startsWith("/auth")) return next();
    const json = res.json.bind(res);
    res.json = (corps) => {
      const texte = JSON.stringify(corps);
      if (texte === undefined || texte.length < SEUIL_COMPRESSION || res.headersSent || res.getHeader("Content-Encoding")) return json(corps);
      const brut = Buffer.from(texte);
      const travail =
        encodage === "br"
          ? brotli(brut, { params: { [constants.BROTLI_PARAM_QUALITY]: 4, [constants.BROTLI_PARAM_SIZE_HINT]: brut.length } })
          : gzipAsync(brut, { level: 6 });
      travail.then(
        (compresse) => {
          if (res.headersSent) return;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Content-Encoding", encodage);
          res.vary("Accept-Encoding");
          res.send(compresse);
        },
        () => {
          if (!res.headersSent) json(corps);
        },
      );
      return res;
    };
    next();
  };
}
