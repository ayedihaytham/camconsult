/** Substitue les jetons du modèle de principes comptables par les valeurs de la société et de l'exercice (modèle par défaut : schema.sql). */
export function substituteTokens(texte: string, societe: string, exercice: string) {
  return texte
    .split("{{SOCIETE}}").join(societe || "la société")
    .split("{{EXERCICE}}").join(exercice)
    .split("{{DATE_CLOTURE}}").join(exercice ? `31 décembre ${exercice}` : "la clôture");
}
