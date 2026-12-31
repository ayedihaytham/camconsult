# Cours de change : « la grille »

Choisi le 2026-12-14 (prototype `prototypes/zn-cours-change.html`, direction 1). La page est posée sur la table de l'accueil et remplace
l'ancienne interface : bandeau à métriques, liste déroulante d'année, fenêtres « Coller un tableau » et « Ajouter une devise », confirmation
modale.

Les cours sont les moyennes mensuelles du marché interbancaire, par devise et par année. Les factures d'achat et de vente du stock et les
règlements fournisseurs proposent le cours du mois de leur date (`coursDuMois`, `src/lib/coursChange.ts`).

## Page

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/cours-change` | `src/pages/coursChange/grille/GrilleCours.tsx` | L'année en une feuille : devises en lignes, mois en colonnes. |

- Store : `src/store/coursChange.ts` (`fetch`, `saveAnnee`, `addDevise`, `removeDevise`).
- Règles pures : `src/lib/coursChangeGrille.ts`. La lecture d'un tableau collé et la moyenne restent dans `src/lib/coursChange.ts`.
- Styles : `grille.css`.
- AppLayout ne pose pas la barre du casier (`/cours-change` est dans `MODULES_TABLE`) ; la page porte son coin (`CoinEtats`).
- Toute l'équipe consulte. L'admin et le responsable des collaborateurs (`canManageCollaborateurs`) tapent les cases, collent un tableau,
  ajoutent ou retirent une devise. Le serveur garde ses propres contrôles.

## En-tête

- Titre « Cours de change » suivi de l'année.
- Totaux :
  - devises suivies ;
  - cours de l'année saisis sur le total possible ;
  - moyenne EUR de l'année.

  Le total des cours saisis passe en alerte s'il manque un mois terminé : douze pour une année passée, les mois écoulés pour l'année en
  cours (la moyenne du mois en cours n'est pas encore connue).
- Outils :
  - l'année, avec deux flèches (de la plus ancienne année qui a des cours jusqu'à l'année prochaine) ;
  - le tableau, « En dinars » ou « En dollars ». Le tableau en dollars n'a pas de ligne pour le dollar.

  Tant que des cases sont changées, l'année et le tableau sont retenus : on enregistre ou on annule d'abord.
- Actions :
  - « Exporter » : Excel de l'année et du tableau affichés, avec la moyenne ;
  - « Coller un tableau » ;
  - « Ajouter une devise ».

## La grille

- Une feuille blanche, défilante en largeur sur les petits écrans. La colonne des devises reste collée à gauche : code, libellé, et
  « pour 1000 » quand la devise est cotée par lot.
- Douze colonnes de mois. Le mois en cours est souligné kraft et ses cases sont teintées.
- Chaque case est un champ simple :
  - ambre une fois modifiée ;
  - rouge si elle est illisible (un cours est un nombre positif, par exemple 3,3167) ;
  - vidée, elle efface le cours du mois.
- Dernière colonne : la moyenne de l'année et son évolution sur l'année précédente (↗ / ↘, en %).
- Une corbeille par devise la retire, après une confirmation sur place : tous ses cours partent, les factures gardent le leur.
- En lecture, les cours s'affichent en texte ; aucun champ, aucun geste.

La barre d'enregistrement, collée en bas, n'apparaît qu'avec des cases changées :
- elle dit « N cours modifiés », et combien sont à corriger ;
- elle propose « Annuler » et « Enregistrer <année> » ;
- seules les cases changées partent (`PUT /cours-change/:annee`, avec la base TND ou USD).

## Les panneaux

Ils s'ouvrent sous la barre d'outils, à l'endroit du bouton :

- **Coller un tableau** : une zone de texte, puis l'aperçu de ce qui sera écrit, mois par mois (`lireCoursCollés`, `apercuColle`).
  - Les lignes ignorées sont comptées. Les devises inconnues sont nommées : il faut les ajouter d'abord.
  - « Écrire les N cours » enregistre année par année dans le tableau affiché, puis montre la dernière année écrite.
- **Ajouter une devise** : code (3 lettres, pas le dinar, pas une devise déjà suivie), libellé, « Cours pour » (1, ou 1000 pour le yen).

## Ce qui a disparu

`CoursChangePage.tsx`, `cours-change.css` (et son import de `stock-page.css`), `CoursChangePage.test.tsx`. Ni `PageHeaderBar`, ni
`Select`, ni `Dialog`, ni `ConfirmDialog`.

## Tests

- `src/lib/coursChangeGrille.test.ts` : lecture d'une case, changements, évolution, mois attendus, tableau en dollars, code de devise,
  aperçu d'un collage.
- `src/pages/coursChange/grille/grille.test.tsx` :
  - la feuille ;
  - la barre d'enregistrement et ce qui part ;
  - le blocage sur une faute ;
  - le tableau en dollars ;
  - le collage ;
  - l'ajout et le retrait d'une devise ;
  - la lecture seule.

## Présentation du 31/12/2026 (maquette validée)

Remplace l'en-tête, la feuille et les panneaux décrits plus haut ; les règles de saisie et de calcul ne changent pas.

- En-tête : titre, puis « Exporter en Excel », « Coller un tableau », « Ajouter une devise » en boutons visibles.
- Une carte : année, « En dinars / En dollars », cours saisis et moyenne EUR, puis la grille ; « Retirer » est un bouton nommé.
- « Coller un tableau » et « Ajouter une devise » ont leur écran (`?saisie=coller`, `?saisie=devise`).
- « Enregistrer » apparaît au bas de la carte avec les cases changées.
- Sous 1200 px : une carte par devise, les mois sur quatre colonnes, sans défilement horizontal.
