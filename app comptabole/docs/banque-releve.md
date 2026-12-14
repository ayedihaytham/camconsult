# Banque : « le relevé »

Choisi le 2026-12-13 (prototype `prototypes/zd-banque.html`, direction 1, avec la bande des douze mois sur chaque intercalaire), posé sur la table de l'accueil.

## Pages

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/banque` | `src/pages/banque/releve/BanqueSocietes.tsx` | Une chemise par société : comptes, soldes, bande des douze mois ; « À traiter » avant « À jour », « Sans compte » quand « Toutes » est choisi. Une société active ouvre directement sa banque. |
| `/banque/:societeId` | `src/pages/banque/releve/ReleveBanque.tsx` | Le relevé de la société. |
| `/dossiers/:societeId/banque` | `ReleveBanque integre` | La même page dans le dossier du client. |

AppLayout ne pose pas la barre du casier sur `/banque` et `/fournisseurs` (`MODULES_TABLE`, avec la souche de chèques et les modules du cabinet).

## La page d'une société

- **Un intercalaire par compte** (onglets, flèches gauche/droite) : banque, devise, solde calculé, bande des douze mois (tombe juste, en écart, solde réel à saisir).
  Le bouton « + Compte » est à côté de la liste d'onglets, pas dedans.
- **Le compte est une feuille**, chaque mois une ligne de rapprochement, du plus récent au plus ancien, avec son tampon.
  Cliquer un mois l'ouvre **sur place** : solde réel (saisi dans la ligne), lignes du mois avec le solde qui court, pistes de l'écart, opérations en cours.
- **En-tête** : paiements à rapprocher et lignes à revoir sont des filtres ; mois en écart et soldes à saisir ouvrent le mois concerné ; les points de cohérence mènent à leur encart.
- **Outils** : recherche, frais bancaires (synthèse des frais du compte), sens des montants (comme la banque ou comme la société).
- **Actions** : Excel, saisie rapide (grille), importer un relevé (PDF, OCR ou Excel, avec contrôle des soldes).
- **Rapprocher un paiement fournisseur** ouvre Fournisseurs avec le règlement prérempli (`state.prefill`).
- La cohérence avec Fournisseurs et le suivi client devise (`/banque/coherence`) n'est lue que pour le cabinet (pas en lecture seule).

## Code

- `src/lib/banqueReleve.ts` : états des mois, lignes à rapprocher, lignes d'un mois avec leur solde, bande de l'année, compteurs. Tests : `banqueReleve.test.ts`.
- Règles reprises sans changement : `banqueMois`, `banqueEcart`, `banqueFrais`, `banqueChange`, `banqueExport`, `banqueSocietes`.
- `src/pages/banque/releve/` : `Mois.tsx` (ligne du mois et son contenu), `cartes.tsx` (compte, ligne, saisie rapide, changes, conversion), `ImportReleve.tsx`, `releve.css` (préfixe `bq-`).
- Store inchangé : `src/store/banque.ts`.
- `src/pages/banque/CoherenceBanque.tsx` et `CoherenceModule.tsx` restent : le suivi client devise les utilise.
- Rendu testé dans `src/pages/fournisseurs/compte/compte.test.tsx`, avec axe.
