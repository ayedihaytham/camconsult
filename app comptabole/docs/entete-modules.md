# En-tête des modules : « la ligne de compte »

Choisie le 2026-12-11 (proposition 1 de `prototypes/zc-entetes.html`, avec le repli de la proposition 2).
Composant : `src/components/layout/tapis/EnteteModule.tsx`, styles `.em*` dans `src/components/layout/tapis/tapis.css`.

## Ce qu'il range

- À gauche : un surtitre éventuel (code de société, rubrique, lien de retour), le titre, une phrase courte qui dit quoi faire.
- À droite : les totaux en ligne de registre (grand chiffre, libellé dessous, filets entre eux). Un total peut être :
  - un filtre (`actif` + `onChoisir`, bouton `aria-pressed`) : statuts des États financiers, sans poste de la Grille ;
  - un onglet (`onglets`, `role="tab"`) : les trois piles de Mes tâches ;
  - un lien vers une rangée (`vers` = id du titre de la rangée) : Sociétés, Collectes, Stock ;
  - une simple information.
  Un total à surveiller porte `alerte` : chiffre en rouge, et son libellé dit pourquoi.
- Dessous, une seule rangée : outils (recherche, filtres) à gauche, actions à droite. Boutons `em-b` (sombres),
  l'action principale `em-b is-plein`. Les exports Excel et CSV passent par `ExportDouble`.

## Le repli

Quand on fait défiler la page, la rangée reste en haut (`position: sticky`) et le titre s'y replie (`titreReplie`
quand le titre est un menu). Pas de repli avec `fixe` (page courte), ni sur téléphone : la rangée y prendrait l'écran.
Les ancres de la table ont un `scroll-margin-top` pour ne pas passer sous la rangée.

## Règles

- Pas de second bouton « Nouveau » dans l'en-tête quand la page a déjà sa carte vierge (Sociétés, Équipe, Collectes).
- Les pages intégrées à un dossier client (`integre`) gardent leur en-tête de carte blanche.
- Le tableau de bord et l'accueil gardent leur en-tête d'accueil (calendrier, salutation).
