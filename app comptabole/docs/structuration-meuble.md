# Structuration : « le meuble » (`/structuration`)

Choisi le 2026-12-10 parmi les trois directions de `prototypes/v-arborescence.html`. Remplace `StructurationPage` (onglets Documents /
Organigramme, arbre latéral, barre de filtres) sur `/structuration` ; la page s'appelle « Les archives » (« Vos archives » pour le client).

## Fichiers

- `src/pages/structuration/meuble/MeublePage.tsx` : en-tête (phrase, recherche dans toutes les sociétés visibles,
  « Préparer un exercice » pour l'administrateur), choix de la société, un meuble par exercice, les chemises hors exercice.
- `TiroirOuvert.tsx` : le tiroir tiré (douze mois, dépôt, sous-dossiers, pièces, gestes) ; `DepotFichiers.tsx` : glisser, choisir, coller,
  .zip décompressé ; `Outils.tsx` : aperçu, ranger ailleurs, renommer, nouveau dossier ; `actions.ts` : gestes via le store `useData`.
- Règles pures : `src/lib/structuration/meuble.ts` (tiroirs mensuels, trous, plaque, sigle, recherche, chemin), testées.
- Réutilisés : `useGroupeAnnee` / `armoiresDe` / `fichiersDe` (société active, exercices), `structurationMois`, `provisionnerArborescenceSociete`.

## Règles

- Société › exercice (dossier dont le libellé porte une année) › tiroirs › sous-dossiers › fichiers. Les dossiers sans année sous la
  société (dossier permanent) sont des chemises « Hors exercice ».
- Un fichier est rangé au mois de son dépôt (`creeLe`). Un mois hachuré = tiroir mensuel (achat, vente, banque, caisse, CNSS, DMI) sans
  dépôt ce mois-là ; seulement pour l'exercice de l'année en cours et ses mois écoulés.
- Une pièce déposée une autre année que celle de l'exercice se retrouve sous la case « Avant AAAA » (ou « Autre année »).
- Droits : créer un dossier `deposerFichiers` ; déposer `deposerFichiers` ou client ; renommer / ranger / dupliquer `modifierSocietes` ;
  supprimer : administrateur et responsable des collaborateurs seulement (confirmation dans la carte) ; préparer un exercice : administrateur. Le serveur garde ses propres contrôles.
- `?dossier=<id>` ouvre le tiroir sur ce dossier. Glisser des fichiers sur un tiroir fermé l'ouvre et les range.

## Pas repris de l'ancien écran

Sélection multiple (suppression groupée, copier-coller d'éléments), description saisie au dépôt, vue Organigramme, « Ajouter une
arborescence » vide pour une société (remplacé par « Poser le meuble », qui crée l'exercice standard).
