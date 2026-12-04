/**
 * Règle de choix d'un mot de passe, commune au serveur (qui fait foi) et aux écrans (qui préviennent avant l'envoi) :
 * 10 caractères au moins, trois types sur quatre (minuscules, majuscules, chiffres, symboles), pas un mot de passe courant,
 * pas l'identifiant. Renvoie le message de refus, ou null si le mot de passe est acceptable.
 */
export const LONGUEUR_MIN_MDP = 10;
export const CONSIGNE_MDP = `${LONGUEUR_MIN_MDP} caractères minimum, avec au moins trois types parmi minuscules, majuscules, chiffres et symboles.`;

const COURANTS = ["motdepasse", "password", "azerty", "azertyuiop", "qwerty", "qwertyuiop", "camconsult", "bienvenue", "administrateur", "admin", "letmein", "welcome", "changeme", "soleil", "tunisie"];

export function regleMotDePasse(motDePasse, identifiant = "") {
  const mdp = String(motDePasse ?? "");
  if (mdp.length > 200) return "Mot de passe trop long.";
  if (mdp.length < LONGUEUR_MIN_MDP) return `Mot de passe : ${CONSIGNE_MDP}`;
  const types = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((re) => re.test(mdp)).length;
  if (types < 3) return `Mot de passe : ${CONSIGNE_MDP}`;
  const lettres = mdp.toLowerCase().replace(/[^a-z]/g, "");
  if (COURANTS.some((c) => lettres === c)) return "Ce mot de passe est trop courant : choisissez-en un autre.";
  if (identifiant && mdp.toLowerCase().includes(String(identifiant).toLowerCase())) return "Le mot de passe ne doit pas contenir l'identifiant.";
  return null;
}
