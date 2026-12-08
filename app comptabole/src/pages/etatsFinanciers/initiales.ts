/** Deux premières initiales d'une raison sociale, pour la pastille du bandeau. */
export const initiales = (nom?: string) =>
  nom?.trim().split(/\s+/).slice(0, 2).map((mot) => mot[0]?.toUpperCase() ?? "").join("") || "S";
