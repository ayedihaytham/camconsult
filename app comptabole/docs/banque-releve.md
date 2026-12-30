# Banque : « le relevé »

Choisi le 2026-12-13 (prototype `prototypes/zd-banque.html`, direction 1, avec la bande des douze mois sur chaque intercalaire), posé sur la table de l'accueil.

## Pages

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/banque` | `src/pages/banque/releve/BanqueSocietes.tsx` | Une chemise par société : comptes, soldes, bande des douze mois ; « À traiter » avant « À jour », « Sans compte » quand « Toutes » est choisi. Une société active ouvre directement sa banque. |
| `/banque/:societeId` | `src/pages/banque/releve/ReleveBanque.tsx` | Le relevé de la société. |

AppLayout ne pose pas la barre du casier sur `/banque` et `/fournisseurs` (`MODULES_TABLE`, avec la souche de chèques et les modules du cabinet).

## La page d'une société

- **Un intercalaire par compte** (onglets, flèches gauche/droite) : banque, devise, solde calculé, bande des douze mois (tombe juste, en écart, solde réel à saisir).
  Le bouton « + Compte » est à côté de la liste d'onglets, pas dedans.
- **Le compte est une feuille**, chaque mois une ligne de rapprochement, du plus récent au plus ancien, avec son tampon.
  Cliquer un mois l'ouvre **sur place** : solde réel (saisi dans la ligne), lignes du mois avec le solde qui court, pistes de l'écart, opérations en cours.
- **En-tête** : paiements à rapprocher et lignes à revoir sont des filtres ; mois en écart et soldes à saisir ouvrent le mois concerné ; les points de cohérence mènent à leur encart.
- **Outils** : recherche, frais bancaires (synthèse des frais du compte), sens des montants (comme la banque ou comme la société).
- **Actions** : Excel, saisie rapide (grille), importer un relevé (PDF, OCR ou Excel, avec contrôle des soldes).
- **Rapprochement automatique** (`server/rapprochement/automatique.js`, à la lecture, à la saisie et à l'import) : un paiement fournisseur ou
  un encaissement client est relié tout seul quand le libellé cite un seul fournisseur ou client, qu'une seule facture ouverte de même devise,
  datée avant l'opération, a un reste égal au montant (à 0,01 près). Les cas douteux restent « À rapprocher ». La ligne porte
  « Relié automatiquement · Défaire » ; défaire (`POST /banque/mouvements/:id/defaire-auto`) supprime le règlement créé et marque la ligne
  `rapprochement_auto_refuse` pour qu'elle ne soit plus reliée d'elle-même.
- **Rapprocher un paiement fournisseur** ouvre Fournisseurs avec le règlement prérempli (`state.prefill`).
- La cohérence avec Fournisseurs et le suivi client devise (`/banque/coherence`) n'est lue que pour le cabinet (pas en lecture seule).

## Code

- `src/lib/banqueReleve.ts` : états des mois, lignes à rapprocher, lignes d'un mois avec leur solde, bande de l'année, compteurs. Tests : `banqueReleve.test.ts`.
- Règles reprises sans changement : `banqueMois`, `banqueEcart`, `banqueFrais`, `banqueChange`, `banqueExport`, `banqueSocietes`.
- `src/pages/banque/releve/` : `Mois.tsx` (ligne du mois et son contenu), `cartes.tsx` (compte, ligne, saisie rapide, changes, conversion), `ImportReleve.tsx`, `releve.css` (préfixe `bq-`).
- Store inchangé : `src/store/banque.ts`.
- `src/pages/banque/CoherenceBanque.tsx` et `CoherenceModule.tsx` restent : le suivi client devise les utilise.
- Rendu testé dans `src/pages/fournisseurs/compte/compte.test.tsx`, avec axe.

## Section 11 : plus léger

Depuis le 19/12/2026 (maquettes, section 11) :
- en-tête court (`EnteteModule leger`) : titre réduit suivi du code, sans phrase, totaux en puces ;
- un plateau « À traiter » en haut (`components/layout/tapis/Plateau.tsx`) : une ligne, une phrase, une action ;
- une seule action par ligne (l'étape suivante) ; les autres gestes n'apparaissent que sur la ligne ouverte, en barre fine dessous.
- Le mois ouvert sépare « À traiter » (paiement sans règlement, encaissement sans fiche, ligne à revoir) et « Les autres lignes » ; chaque ligne garde son solde. L'étape est un bouton (« Choisir la facture », « Relier au client ») ; le chevron de la ligne ouvre ses gestes.

Depuis le 19/12/2026 (maquettes, sections 14 et 15) :
- Import d'un relevé, une fois le fichier lu : la zone de dépôt se replie en une ligne (fichier lu, « Remplacer le fichier », on peut toujours y déposer) ; le contrôle d'un PDF tient en une ligne quand tout est juste (le détail n'apparaît qu'en cas d'écart) ; quatre chiffres : lignes lues, débit, crédit, solde final comparé au relevé (PDF seulement) ; la liste des lignes est plus haute, le type en pastille ; sur mobile, une ligne par opération (montant signé). Bouton d'import en bleu. Mêmes contrôles, mêmes cases, même import.
- Barre du compte : recherche, « Comme la banque / Comme la société », « Plus » (frais bancaires, export Excel, saisie rapide) et « Importer un relevé ». Le filtre des frais, actif, reste visible dans la barre ; en lecture seule (sans « Plus »), il y reste toujours.
- Un mois : débit, crédit, solde calculé et un seul état en pastille (« Juste », « Écart … », « Solde réel à saisir »). Le départ et le solde réel sont dans le mois ouvert : une bande « Solde réel au relevé » avec « Enregistrer » (Entrée et la sortie du champ enregistrent toujours) et une phrase qui rappelle le départ et le solde calculé.
- Les lignes : date, libellé avec son type et sa pièce dessous, débit, crédit, une action en bleu pâle, « ⋯ » qui ouvre les autres gestes sous la ligne. Le solde courant par ligne n'est plus affiché à l'écran (il reste dans l'export Excel). « À traiter » montre ses 5 premières lignes puis « Voir les N autres à traiter ».

## Gestes visibles (31/12/2026)

Cette section remplace ce qui précède sur la bande des douze mois, les menus « Plus » et « ⋯ », « Défaire » et le plateau du compte.

- En-tête : « Importer un relevé », « Saisie rapide », « Exporter en Excel » et « Frais bancaires » sont des boutons, réunis dans un cadre. Les compteurs à zéro ne sont pas affichés.
- Comptes : un bandeau avec les onglets, « Ajouter un compte », le départ, « Modifier le compte » et « Supprimer le compte ». La bande des douze mois ne reste que sur `/banque`. L'écart du compte n'apparaît que s'il n'est pas nul.
- Mois : Débit, Crédit et Solde calculé sont encadrés. Chaque ligne montre « Modifier », « À revoir » et « Supprimer » ; « Délier » annule un rapprochement automatique.
- Couleurs : bleu pour le geste principal, rouge pour supprimer et pour un écart.
- « Importer N lignes » n'apparaît qu'une fois le fichier lu. La saisie rapide tient sans défilement horizontal ; sur téléphone, chaque ligne occupe deux rangées.
