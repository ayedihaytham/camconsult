// Construction du front, toujours en mode production.
// Le fichier .env (lu aussi par l'API et les scripts de seed) peut contenir NODE_ENV=development : Vite l'appliquerait au build et
// embarquerait la version de développement de React (plus lourde et nettement plus lente). NODE_ENV est donc fixé ici, avant Vite,
// qui ne le remplace plus par celui du .env. Les variables VITE_* du .env restent lues normalement.
process.env.NODE_ENV = "production";

import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join, extname } from "node:path";
import { brotliCompressSync, gzipSync, constants } from "node:zlib";

const { build } = await import("vite");
await build();

// Versions précompressées (Brotli et gzip) des fichiers texte du build : le serveur Node les envoie telles quelles
// (server/staticCompresse.js), sans compresser à chaque requête. Derrière Caddy, la réponse déjà compressée est transmise.
const COMPRESSIBLES = new Set([".js", ".mjs", ".css", ".svg", ".json"]);
async function* fichiers(dossier) {
  for (const entree of await readdir(dossier, { withFileTypes: true })) {
    const chemin = join(dossier, entree.name);
    if (entree.isDirectory()) yield* fichiers(chemin);
    else yield chemin;
  }
}
let n = 0;
let avant = 0;
let apres = 0;
for await (const chemin of fichiers("dist")) {
  if (!COMPRESSIBLES.has(extname(chemin))) continue;
  const taille = (await stat(chemin)).size;
  if (taille < 1024) continue;
  const contenu = await readFile(chemin);
  const br = brotliCompressSync(contenu, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: taille } });
  await writeFile(`${chemin}.br`, br);
  await writeFile(`${chemin}.gz`, gzipSync(contenu, { level: 9 }));
  n += 1;
  avant += taille;
  apres += br.length;
}
console.log(`[build] ${n} fichiers précompressés (Brotli) : ${(avant / 1024 / 1024).toFixed(1)} Mo → ${(apres / 1024 / 1024).toFixed(1)} Mo.`);
