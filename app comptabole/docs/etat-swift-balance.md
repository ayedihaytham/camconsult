# État SWIFT : « la balance »

Choisi le 2026-12-14 (prototype `prototypes/zm-etat-swift.html`, direction 2). Le module est posé sur la table de l'accueil et remplace
l'ancienne interface : registre à onglets, bandeau à métriques, tableau à badges, fenêtres « Voir », « Nouveau virement » et confirmations.

Le cabinet pose les virements SWIFT d'une société en dinars. La société les justifie par ses factures d'achat en devise. Chaque virement
est une **jauge en devise** que ses factures remplissent :
- justifié quand la jauge est pleine ;
- en écart quand elle déborde.

## Pages

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/etat-swift` | `src/pages/etatSwift/balance/SwiftSocietes.tsx` | Les sociétés, lues en une requête (`GET /etat-swift/resume`). |
| `/etat-swift/:societeId` | `BalanceSwift.tsx` | Les virements de la société ; un virement s'ouvre à sa place dans la liste. |

Pièces de la page : `Virement.tsx` (ligne, jauge, calcul, factures, saisie d'un virement) et `swift.css`. Règles pures :
`src/lib/etatSwiftBalance.ts`. Doublons : `src/lib/swiftDoublons.ts`, aussi utilisé par les collectes et l'import du grand livre.

Accès et gardes :
- Les routes sont authentifiées et ouvertes aux comptes de société. Le serveur (`server/routes/etatSwift.js`) garde la portée :
  - le cabinet voit les sociétés de son périmètre (`canSeeSociete`) ;
  - une société ne voit que ses virements **envoyés** ;
  - seule l'équipe crée, modifie ou supprime un virement ;
  - la société n'enregistre que les factures et l'équivalent.
- AppLayout ne pose pas la barre du casier (`/etat-swift` est dans `MODULES_TABLE`) ; la page porte son coin (`CoinEtats`).
- Un compte de société, ou une société choisie dans la barre du haut, va droit à `/etat-swift/:societeId`.
- La collecte d'une société renvoie vers `/etat-swift/:societeId` pour son tableau `etat_swift`.

## L'entrée

Une chemise par société visible. Elle montre :
- le nombre de virements et la date du dernier ;
- le montant viré en TND ;
- ce qui attend : « N à justifier » (sans facture ou en écart), « N en cours », ou « tout justifié ».

Les chemises sont rangées par urgence (`etatSocieteSwift`) :
- **À justifier** ;
- **En cours** ;
- **Tout justifié** ;
- **Sans virement** (seulement avec « Toutes »).

Les totaux donnent le montant viré, les virements à justifier et ceux en cours.

## Les virements d'une société

En-tête (`EnteteModule`) :
- Titre : la société. Pour le cabinet, c'est un menu qui change de société.
- **Totaux-filtres** :
  - TND virés ;
  - « attendent un geste » : brouillons, virements sans facture, écarts (côté société : « attendent vos factures ») ;
  - en cours ;
  - justifiés.
- **Outils** : recherche sur le libellé, la banque, et le n° et le fournisseur des factures.
- **Action** (cabinet hors lecture seule) : « Nouveau virement ». La saisie s'ouvre **sous la barre** : date, montant TND, libellé, banque.
  Deux sorties : « Garder en brouillon » ou « Envoyer à la société ».

Bandeaux :
- Doublons (cabinet) : « N virements en double » (même date, montant et libellé). Seuls les doublons non envoyés et sans facture se
  retirent, après une confirmation sur place.
- Vue de la société : la date, le montant, le libellé et la banque viennent du cabinet ; elle indique l'équivalent, puis ses factures.

Une ligne par virement :
- la date et la banque ;
- le libellé (il ouvre le virement), le montant TND et « brouillon » s'il n'est pas envoyé ;
- la jauge ;
- l'état et le reste : « pas encore envoyé », « en attente des factures », « équivalent en devise à indiquer », « reste X EUR »,
  « X EUR de trop », ou « ✓ N factures, X EUR ».

La société arrive avec le premier virement non justifié déjà ouvert.

### Ouvert : le calcul, puis les factures

1. **La grande jauge** : l'équivalent vaut toute la piste ; chaque facture en est un segment, étiqueté de son n° quand il est assez large.
   Les segments sont bleus en cours, verts une fois justifié, rouges en écart. Une borne noire marque l'équivalent quand les factures
   le dépassent.
2. **La balance** : le virement − les factures = le reste.
   - « Le virement » : viré le…, banque, montant TND ; l'équivalent en devise. Le champ de l'équivalent et ses puces de devise
     (EUR, USD, et une autre déjà enregistrée) sont modifiables par la société, et par le cabinet pour corriger.
   - « Les factures » : total en devise, contre-valeur au taux des factures. Les factures dans une autre devise ne comptent pas, et
     la page le dit.
   - « Reste » : le montant, puis l'état.
3. **Les factures** : une ligne modifiable par facture.
   - Colonnes : n°, fournisseur, montant devise, devise, taux, TND, pièce.
   - Le montant TND suit montant × taux. Saisi à la main, il ne suit plus (souligné kraft).
   - La pièce se joint (PDF ou image, 2 Mo au plus) et s'ouvre ensuite (`GET /etat-swift/factures/:id/piece`).
   - « Ajouter une facture » ajoute une ligne. La corbeille retire une facture de la saisie ; rien ne part avant l'enregistrement.
4. **La barre d'enregistrement**, collée en bas, n'apparaît qu'avec des changements.
   - Elle propose « Annuler » et « Envoyer au cabinet » (société) ou « Enregistrer les corrections » (cabinet).
   - Une facture sans n° ou un équivalent illisible bloque l'envoi ; l'erreur s'affiche dans la barre.
   - L'envoi remplace la liste des factures et l'équivalent (`PUT /etat-swift/:id/factures`). Quand c'est la société qui
     enregistre, le serveur prévient le cabinet.
   - Une saisie non enregistrée est gardée en brouillon local (`swift:<id>`). Elle est reprise au retour si le virement n'a pas changé.
5. **Les gestes du cabinet** :
   - « Envoyer à la société » (brouillon) ;
   - « Modifier le virement » : la saisie s'ouvre en tête du virement ouvert ;
   - menu ⋯ « Supprimer le virement », confirmé sur place avec le nombre de factures qui partent.

Les brouillons ne sont jamais visibles de la société. Pour le cabinet, leurs factures restent modifiables.

## Ce qui a disparu

`EtatSwiftListPage`, `EtatSwiftRegistre`, `EtatSwiftSocietePage` (et son mode `integre` inutilisé), `SwiftFacturesEditor`, `SwiftStatut`,
`SwiftVirementDialog` et leurs tests. Ni `Dialog`, ni `Select`, ni `ConfirmDialog`, ni `SignatureLedgerBanner`, ni `AmountInput`.

## Tests

- `src/lib/etatSwiftBalance.test.ts` : statut, calcul, reste, jauge, saisie des factures, filtres, état d'une société.
- `src/pages/etatSwift/balance/balance.test.tsx` :
  - l'entrée ;
  - la ligne et la jauge ;
  - les filtres ;
  - le virement ouvert, avec l'ajout et l'enregistrement d'une facture ;
  - le n° obligatoire ;
  - la création ;
  - la suppression confirmée ;
  - la vue de la société.

## Présentation du 31/12/2026 (maquette validée)

- Listes en cartes (sociétés, puis virements) avec un bouton « Ouvrir » ; les filtres sont des boutons dans la barre de la carte.
- Un virement s'ouvre sur son écran (`?virement=`) : trois cases (virement, factures, reste à justifier), la jauge, puis les factures.
  « Modifier le virement » et « Nouveau virement » ont leur écran (`?saisie=`). La flèche du haut revient à l'écran précédent.
- Tous les gestes sont des boutons visibles ; « Supprimer » en contour rouge. Aucun menu « ⋯ ».
- Le compte de société n'ouvre plus d'office le premier virement : il choisit dans la liste.
