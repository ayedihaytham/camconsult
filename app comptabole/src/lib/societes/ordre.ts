/**
 * L'ordre des sociétés partout dans l'application (21/12/2026) : le code client croissant (CLI-0001, CLI-0002… ; « CLI-2 » avant
 * « CLI-10 »), puis la raison sociale. Une société sans code passe après celles qui en ont un.
 */
export function parCodeClient(a: { code?: string | null; raisonSociale: string }, b: { code?: string | null; raisonSociale: string }) {
  const ca = a.code?.trim() ?? "";
  const cb = b.code?.trim() ?? "";
  if (ca && cb) {
    const c = ca.localeCompare(cb, "fr", { numeric: true, sensitivity: "base" });
    if (c !== 0) return c;
  } else if (ca || cb) return ca ? -1 : 1;
  return a.raisonSociale.localeCompare(b.raisonSociale, "fr", { numeric: true, sensitivity: "base" });
}
