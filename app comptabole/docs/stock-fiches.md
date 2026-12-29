# Stock : « les fiches de lot »

Choisi le 2026-12-11 (prototype `prototypes/y-stock.html`, direction 2), posé sur la table de l'accueil.

## Pages

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/stock` | `src/pages/stock/fiches/SocietesStock.tsx` | Une boîte par société ; « À regarder » (cours manquant, lot non soldé) et « En ordre » : une seule à la fois, choisie par onglet ; sans ruban de compteurs. Une société active ouvre directement son stock. |
| `/stock/:societeId` | `src/pages/stock/fiches/LotsPage.tsx` | Les fiches de lot de la société. |

AppLayout ne pose pas la barre du casier sur `/stock` et `/stock/…` (`estStock`).

## La page d'une société

- **Un lot ouvert occupe seul l'écran** (29/12/2026) : « Retour à la liste des lots », vente et achat en colonnes alignées (libellés à gauche), douane sur une ligne (détail à la demande), résultat du lot, suppressions en pied. L'onglet « L'argent » est masqué (`ONGLET_ARGENT` dans `FicheLot.tsx`).
- **Maquette du 29/12/2026** : en haut, à côté du nom, les gestes de création (Depuis des pièces, Nouveau lot) ; dessous, une seule barre avec la vue (« Liste des lots » / « Tableau récapitulatif ») à gauche et les boutons Récapitulatif en Excel / en PDF à droite, filtres nommés, liste en colonnes titrées (cartes à libellés sous 1100 px). Remplace l'en-tête capsule, le menu « Exporter » (et donc « Lots en Excel ») et le tampon « Écart » des lignes.
- **En tête, ce qui est dû** : reste à payer aux fournisseurs par devise, marge des lots vendus, cours de change à saisir.
  Le reste à payer vient d'une seule lecture `/fournisseurs?societeId=…`, qui donne aussi le statut de règlement de chaque achat et l'avertissement avant suppression.
  Le « reste à encaisser » n'est **pas** en tête : aucune route ne le donne en une fois, et le calculer par lot ferait une requête par lot.
  Il se lit dans « L'argent » d'une fiche ouverte, qui lit `/stock/mouvements/:id/circuit` pour ce seul lot.
- **Deux piles** : « À compléter » devant, « Complets » ensuite (`piles`).
  Un lot acheté et pas encore vendu n'est pas incomplet.
- **La fiche** : trois cases achat, douane, vente ; un tampon pour l'écart de quantité ; au pied, le premier manque ou la marge.
  Cliquer un manque ouvre la fiche **sur place**, sur l'éditeur du bon côté.
- **Fiche ouverte** : « Le lot » (trois côtés, note, bilan), « Les pièces » (document, classer dans Structuration), « L'argent » (circuit).
  « Tout modifier » ouvre l'éditeur complet dans la fiche. Pendant la saisie, la fiche ne montre que le formulaire (vente, puis achat, puis douane) ; sur téléphone, chaque produit devient une petite fiche.
  Le menu de la fiche permet de retirer un côté ou de supprimer le lot, avec l'avertissement sur les règlements.
- **Fournisseur et client** se choisissent parmi les noms déjà connus dans le stock de la société (liste proposée à la frappe), pour qu'une vente rejoigne toujours la bonne fiche du suivi client devise.
- **Après chaque saisie**, les ventes facturées rejoignent d'elles-mêmes la fiche du client dans le suivi client devise (`rattacherVentesStock`). Une vente sans n° de facture de vente reste un manque du lot.
- **Venir du suivi client devise** : `state.ouvrirLot` ouvre le lot demandé, puis l'état de navigation est effacé.
- **Nouveau lot** s'ouvre au-dessus des piles. **Depuis des pièces** (`ImportPieces`) lit jusqu'à 40 fichiers, regroupe les pages en lots et ne crée que les groupes cochés.
- **Exporter** : lots en Excel, récapitulatif en Excel du cabinet ou en PDF (`fiches/exports.ts`).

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

## Section 11 : plus léger

Depuis le 19/12/2026 (maquettes, section 11) :
- en-tête court (`EnteteModule leger`) : titre réduit suivi du code, sans phrase, totaux en puces ;
- un plateau « À traiter » en haut (`components/layout/tapis/Plateau.tsx`) : une ligne, une phrase, une action ;
- une seule action par ligne (l'étape suivante) ; les autres gestes n'apparaissent que sur la ligne ouverte, en barre fine dessous.
- Un lot fermé est une ligne (date et n°, marchandise, achat, vente, ce qui manque) dans une seule feuille ; ouvert, il reprend sa carte. Quand le premier manque est le n° de facture de vente, « Saisir » l'enregistre sur la ligne.

## Plusieurs factures d'achat pour une vente

- Un lot garde une vente et une déclaration en douane, et peut avoir plusieurs factures d'achat. Une facture d'achat sert à un seul lot.
- En base, le premier achat reste sur le lot ; chaque achat de plus est un mouvement « achat seul » rattaché par `stock_mouvements.lot_id` (colonne ajoutée). Suivi fournisseur, règlements, banque et Apurement le lisent comme un achat ordinaire.
- `src/lib/stock/groupes.ts` réunit un lot et ses achats pour l'affichage. L'objet réuni ne s'enregistre jamais : on modifie `brut`.
- Supprimer le lot ne supprime pas ses achats rattachés : chacun redevient un lot à part.
- La production, qui partage la base, ignore `lot_id` : un achat rattaché y apparaît comme un lot d'achat à part.

## Contrôle du total à la lecture (29/12/2026)

Le moteur Claude rend aussi le total des marchandises imprimé sur la facture (`totalLignes`, avant transport et taxes). La somme des lignes lues lui est comparée (tolérance 0,05 ou 0,01 %) ; un écart ajoute une alerte à la lecture, sans rien corriger. Pas de second appel. Sans total imprimé, pas de contrôle. Le moteur RUSPINA n'est pas concerné.
