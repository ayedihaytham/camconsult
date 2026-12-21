/**
 * Affichage du certificat de signature et des accès TTN (El Fatoora), masqué côté écran seulement le 2026-12-21, en attendant une
 * solution pour le certificat et la connexion TTN. Le serveur, les données, les calculs et les routes ne changent pas.
 * Repasser à `true` pour tout réafficher : bandeau de mise en route complet, menu « Réglages », liens dans les factures.
 */
export const REGLAGES_EI_VISIBLES = false;

/** Les réglages masqués tant que `REGLAGES_EI_VISIBLES` vaut false. */
export const reglageMasque = (r: string | null | undefined) => !REGLAGES_EI_VISIBLES && (r === "signature" || r === "ttn");
