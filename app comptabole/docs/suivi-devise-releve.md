# Suivi client devise : « le relevé »

Choisi le 2026-12-14 (prototype `prototypes/zl-suivi-devise.html`, direction 1). Le module est posé sur la table de l'accueil et remplace
l'ancienne interface : registre à volet, éditeur à onglets, feuilles latérales et fenêtres d'import ou de reprise.

Une fiche suit les ventes export d'un client sur un exercice, dans une seule devise. Ouverte, elle se lit comme le **relevé de compte du
client**.

## Pages

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/suivi-devise` | `src/pages/suiviDevise/releve/DeviseSocietes.tsx` | Les sociétés, lues en une requête (`GET /suivi-devise/synthese`). |
| `/suivi-devise/:societeId` | `ReleveDevise.tsx` | Les fiches clients de la société. |
| `/suivi-devise/:societeId/:suiviId` | idem | La même liste, avec cette fiche ouverte sur place. |

Accès et gardes :
- Les routes restent sous `RequireEquipe`.
- AppLayout ne pose pas la barre du casier : `/suivi-devise` est dans `MODULES_TABLE`, et la page porte son coin (`CoinEtats`).
- Si une société est déjà active, l'entrée mène directement à ses fiches.

Arrivée depuis la Banque : l'état de navigation `encaissementId` ouvre la saisie d'un règlement relié à cet encaissement. L'état est ensuite
effacé de l'historique.

## L'entrée

Une chemise par société visible (`canSeeSociete`). Elle montre :
- le nombre de fiches et de fiches soldées ;
- le **restant dû par devise** (jamais additionné entre devises) ;
- ce qu'il reste à faire (`aFaireDevise`) : ventes du stock à reprendre dans une fiche existante, ventes d'un client sans fiche.

Les chemises sont rangées en groupes (`etatSocieteDevise`) :
- **À suivre** : un client doit encore, ou une vente du stock attend ;
- **À jour** : toutes les fiches sont soldées ;
- **Sans fiche** : visible seulement avec « Toutes ».

Les totaux donnent le restant dû du cabinet par devise (les trois premières) et les ventes à reprendre.

## Les fiches d'une société

En-tête (`EnteteModule`) :
- **Totaux-filtres** : restant dû par devise (filtre « solde dû »), fiches soldées, ventes du stock à reprendre (alerte).
- **Outils** : l'exercice (puces « Tous » et chaque exercice, s'il y en a plusieurs), et la recherche (client, devise, exercice, ou n° de
  facture de la fiche ouverte).
- **Action** : « Nouvelle fiche ». La saisie s'ouvre **en tête de la liste**. Le client se choisit parmi ceux du stock ou se tape. Les
  devises EUR, USD, GBP et TND sont proposées en puces. On y saisit aussi le report d'ouverture et la note.

Une ligne par fiche :
- le client ;
- la devise et l'exercice dans un cartouche ;
- le nombre de factures et la date du dernier règlement, avec « N à reprendre » s'il y a lieu ;
- la jauge de la part réglée ;
- le solde : dû en rouge, en faveur du client en bleu, ou « Soldée ».

Le nom du client ouvre la fiche **sous sa ligne** et met l'adresse à `/:suiviId`.

Sous la liste figurent :
- le restant dû devise par devise, quand il y a plusieurs devises ;
- les clients du stock qui n'ont pas encore de fiche. « Créer la fiche depuis le stock » crée la fiche, y reprend toutes ses ventes, puis
  l'ouvre. « Rattacher à la fiche de… » (fiches de la même devise) sert quand le nom du stock est mal écrit : le nom est gardé comme alias
  (`suivi_devise_alias`), ses ventes rejoignent la fiche, maintenant et ensuite ;
- « Facture de vente à saisir » : les ventes du stock qui ont un client mais pas de n° de facture de vente (`GET /stock-sans-facture`).
  Elles ne comptent pas comme créance. « Ouvrir le lot » ouvre le lot dans le Stock (`state.ouvrirLot`).

### Ce qui se fait tout seul

`server/suiviDevise/rattachement.js` tourne à la lecture des fiches et après chaque saisie de lot dans le Stock :
- une vente du stock avec un n° de facture rejoint la fiche existante du client (même devise, même exercice), s'il n'y en a qu'une ;
- sans fiche pour l'exercice, mais avec une seule fiche de l'exercice précédent, la fiche de l'année est créée avec le report d'ouverture
  égal au solde précédent ;
- une facture reprise puis retirée de la fiche (`devise_auto_ecartee`) n'est plus reprise d'elle-même.

Un encaissement bancaire qui cite le client et égale le reste d'une seule facture est relié automatiquement
(`server/rapprochement/automatique.js`). La fiche le dit (« Relié automatiquement ») ; supprimer ce règlement empêche de le refaire.

Les points de cohérence avec la banque (`GET /banque/coherence`, module « devise ») tiennent dans une bande repliable. Chaque point mène à
l'écran où le corriger.

## La fiche ouverte

`Fiche.tsx`, de haut en bas :

1. **Les gestes** : Facture, « Règlement, avoir, charge », Lettre de crédit, « Reprendre du stock N ». Le menu ⋯ donne :
   - importer des factures (Excel) ;
   - exporter le relevé en Excel ou en PDF ;
   - modifier la fiche ;
   - la supprimer (avec confirmation).

   En lecture seule, il ne reste que l'export.
2. **Les panneaux**, ouverts sous les gestes :
   - la reprise du stock : une vente par ligne ou toutes ; un n° déjà présent dans la fiche est signalé ;
   - l'import : dépôt du fichier, aperçu des 40 premières factures, puis import (les factures sont ajoutées, jamais remplacées) ;
   - la fiche elle-même.

   Une **nouvelle saisie** s'ouvre en tête du relevé. Une modification remplace le détail de sa ligne.
3. **Le calcul** : ventes par virement − report − écarts des lettres de crédit − charges − avoirs − règlements = solde. La note sous le
   calcul donne les ventes par lettre de crédit (payées par la banque) et la marge sur les achats du stock.
4. **Le relevé** : colonnes Date, Pièce, Libellé, Doit, Avoir, Solde courant, puis un pied au solde de la fiche.
   - Une **facture par virement** passe au doit.
   - **Lot de lettres de crédit** : une ligne à l'avoir pour l'écart du lot, datée de sa dernière facture. Ses factures LC ne sont pas des
     lignes.
   - Le **report**, les **charges**, les **avoirs** et les **règlements** passent à l'avoir. Un montant négatif change de colonne.
   - Tri : le report d'abord, puis par date (une pièce sans date en dernier), puis facture, lot, mouvement, puis l'ordre de saisie.
   - Le dernier solde courant est celui de la fiche (`releve` le vérifie en test).
   - Repères : « stock » (reprise), « reste X » (`resteSignale`), « X à répartir » (règlement pas entièrement réparti), banque reliée,
     n° en double.

La pièce ouvre le détail **sous la ligne** :
- **Facture** : les faits, l'achat du stock, l'avoir informatif, les règlements reçus et ce qu'il reste à encaisser. On peut la modifier ou
  la supprimer.
- **Mouvement** : l'encaissement relié (ou « saisi à la main »), les factures payées, et « Répartir X » quand une part n'est pas répartie. Le
  formulaire `Repartir` propose d'abord les factures citées par le libellé, puis les plus anciennes. On peut le modifier ou le supprimer.
- **Lot** : la formule de l'écart, et une ligne par facture avec son écart en clair (`ecartFacture`) et son menu. On y ajoute aussi une
  « Facture du lot ». On peut modifier ou supprimer le lot.
- **Report** : la note et « Modifier le report ».

Avec un encaissement choisi, la saisie d'un règlement :
- reprend sa date, son montant et son libellé ;
- refuse un montant au-delà de ce qu'il reste à affecter ;
- propose la répartition sur les factures ouvertes. Un total réparti au-delà du montant est refusé.

## Code

- `src/lib/suiviDeviseReleve.ts` :
  - lignes du relevé et calcul ;
  - non réparti, `resteSignale`, factures à régler, proposition et ajout de répartition ;
  - écart d'une facture de lot ;
  - exercices ;
  - état et tâches d'une société.

  Tests : `suiviDeviseReleve.test.ts`.
- `src/lib/suiviDevise/importFactures.ts` : lecture du classeur d'import (en-tête cherché dans les dix premières lignes, Montant obligatoire,
  Qté × PU si le montant manque). Test : `importFactures.test.ts`.
- `src/lib/suiviDeviseListe.ts` (filtres, part réglée, dû par devise) et `src/lib/suiviDeviseBanque.ts` (encaissements candidats,
  répartition automatique) sont repris tels quels.
- Pages : `DeviseSocietes.tsx`, `ReleveDevise.tsx`, `Fiche.tsx`, `Saisies.tsx`, `Panneaux.tsx` et `devise.css` (préfixe `sd-`). Le rendu est
  testé avec axe dans `devise.test.tsx`, qui vérifie aussi l'absence de fenêtre modale, de liste déroulante et de case à cocher.
- Store `useSuiviDevise` :
  - `fetchSynthese` ;
  - chaque réponse d'une fiche met à jour sa ligne de la liste (`avecCourant`), sans relire la liste.
- Serveur :
  - `loadFulls` charge lots, factures, mouvements et répartitions de plusieurs fiches en quatre requêtes. `GET /suivi-devise` n'en fait
    donc plus une par fiche.
  - `GET /suivi-devise/synthese` est nouveau : 403 pour le compte de société, portée `societeIds` hors admin et responsable.
  - Les autres gardes sont inchangées.
- Supprimés avec l'ancienne interface :
  - `SuiviDeviseSocietesPage`, `SuiviDeviseListPage`, `SuiviDeviseEditorPage` ;
  - `SuiviDeviseVolet`, `SuiviDeviseFactureFormSheet`, `SuiviDeviseLotFormSheet`, `SuiviDeviseMouvementFormSheet` ;
  - `SuiviDeviseImportDialog`, `SuiviDeviseStockDialog` ;
  - leurs tests, et `ficheChoisie`.

## Section 11 : plus léger

Depuis le 19/12/2026 (maquettes, section 11) :
- en-tête court (`EnteteModule leger`) : titre réduit suivi du code, sans phrase, totaux en puces ;
- un plateau « À traiter » en haut (`components/layout/tapis/Plateau.tsx`) : une ligne, une phrase, une action ;
- une seule action par ligne (l'étape suivante) ; les autres gestes n'apparaissent que sur la ligne ouverte, en barre fine dessous.
- Le plateau réunit les clients du stock sans fiche (« Oui, rattacher » quand un nom de fiche ressemble, « Autre client… », « Nouvelle fiche ») et les ventes sans n° de facture : le n° se saisit sur place (il s'écrit dans le lot du Stock, la vente rejoint seule la fiche). Les gestes secondaires de la fiche sont dans « Plus ».

## Présentation du 31/12/2026 (maquette validée)

Elle remplace la présentation décrite plus haut (en-tête à compteurs, fiche dépliée dans la liste, menu « Plus ») ; les calculs et les
actions ne changent pas.

- Sociétés et fiches : une carte de titre, puis une carte de lignes avec « Ouvrir ».
- La fiche a son écran : solde en cases (un signe par terme, termes nuls absents), relevé, puis tous les gestes en boutons visibles.
- Une ligne s'ouvre en carte par-dessus le relevé (`?ligne=`).
- Saisies, import et reprise du stock ont leur écran (`?saisie=`, `piece`, `lot`, `enc`) : la flèche du haut revient en arrière.
- Les filtres « À encaisser », « Soldées » et « À reprendre du stock » sont des boutons de la barre, affichés quand ils servent.
