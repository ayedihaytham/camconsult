# Stock : « les fiches de lot »

Choisi le 2026-12-11 (prototype `prototypes/y-stock.html`, direction 2), posé sur la table de l'accueil.

## Pages

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/stock` | `src/pages/stock/fiches/SocietesStock.tsx` | Une boîte par société ; « À regarder » (cours manquant, lot non soldé) avant « En ordre ». Une société active ouvre directement son stock. |
| `/stock/:societeId` | `src/pages/stock/fiches/LotsPage.tsx` | Les fiches de lot de la société. |
| `/dossiers/:societeId/stock` | `LotsPage integre` | La même page dans le dossier du client, sur la feuille blanche. |

AppLayout ne pose pas la barre du casier sur `/stock` et `/stock/…` (`estStock`).

## La page d'une société

- **En tête, ce qui est dû** : reste à payer aux fournisseurs par devise, marge des lots vendus, cours de change à saisir.
  Le reste à payer vient d'une seule lecture `/fournisseurs?societeId=…`, qui donne aussi le statut de règlement de chaque achat et l'avertissement avant suppression.
  Le « reste à encaisser » n'est **pas** en tête : aucune route ne le donne en une fois, et le calculer par lot ferait une requête par lot.
  Il se lit dans « L'argent » d'une fiche ouverte, qui lit `/stock/mouvements/:id/circuit` pour ce seul lot.
- **Deux piles** : « À compléter » devant, « Complets » ensuite (`piles`).
  Un lot acheté et pas encore vendu n'est pas incomplet.
- **La fiche** : trois cases achat, douane, vente ; un tampon pour l'écart de quantité ; au pied, le premier manque ou la marge.
  Cliquer un manque ouvre la fiche **sur place**, sur l'éditeur du bon côté.
- **Fiche ouverte** : « Le lot » (trois côtés, note, bilan), « Les pièces » (document, classer dans Structuration), « L'argent » (circuit).
  « Tout modifier » ouvre l'éditeur complet dans la fiche.
  Le menu de la fiche permet de retirer un côté ou de supprimer le lot, avec l'avertissement sur les règlements.
- **Nouveau lot** s'ouvre au-dessus des piles. **Depuis des pièces** (`ImportPieces`) lit jusqu'à 40 fichiers, regroupe les pages en lots et ne crée que les groupes cochés.
- **Exporter** : lots en Excel ou CSV, récapitulatif en Excel du cabinet ou en PDF (`fiches/exports.ts`).

## Code

- `src/lib/stock/fiches.ts` : règles pures (manques, bilan, piles, marge, champs lus, taux de la douane, cours de repli). Tests : `fiches.test.ts`.
- `src/lib/stock/societes.ts` : synthèse par société pour l'entrée. Tests : `societes.test.ts`.
- `src/pages/stock/fiches/` : `saisie.tsx` (éditeur, pièce, lecture), `FicheLot.tsx`, `pieces.tsx` (document, circuit), `ImportPieces.tsx`, `fiches.css` (préfixe `sk-`).
- Pièces partagées de la clôture : `CoinEtats`, `MenuEtats`, `CarteSaisie`, `Confirmer` (`src/pages/etatsFinanciers/cloture/pieces.tsx`).
- Store inchangé : `src/store/stock.ts`.
- Rendu testé dans `src/pages/stock/fiches/fiches.test.tsx`, avec axe.

## Reste de l'ancien module

L'ancien éditeur de collecte, `DocPreviewDialog.tsx` et `VisionneuseDocument.tsx` ont été supprimés le 2026-12-11 avec les autres anciennes interfaces ; `stock-page.css` reste (cours de change, souche de chèques).
Ils partiront avec le nettoyage des anciennes interfaces.
