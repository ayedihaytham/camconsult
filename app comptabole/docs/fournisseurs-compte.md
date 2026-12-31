# Fournisseurs : « le compte »

Choisi le 2026-12-13 (prototype `prototypes/ze-fournisseurs.html`, direction 1 ; les factures se cochent dans le formulaire de règlement), posé sur la table de l'accueil.

## Pages

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/fournisseurs` | `src/pages/fournisseurs/compte/FournisseursSocietes.tsx` | Une chemise par société avec ses plus gros soldes dus ; « À traiter » avant « À jour ». Une société active ouvre directement ses fournisseurs. |
| `/fournisseurs/:societeId` | `src/pages/fournisseurs/compte/ComptesFournisseurs.tsx` | Les comptes fournisseurs de la société. |

## La page d'une société

- **Une ligne par fournisseur** : nom, factures, facturé, réglé et solde dû par devise (les devises ne s'additionnent pas), marques « n en banque », « À vérifier », « Soldé ».
  Un fournisseur seul s'ouvre de lui-même.
- Cliquer un fournisseur ouvre **sur place** son grand-livre :
  - en tête, ce qui cloche (n° de facture en double, règlement daté avant sa facture) ;
  - les paiements du relevé sans règlement, chacun avec « Créer le règlement » ;
  - le formulaire de règlement, composé dans le compte (factures cochées, retenue à la source, cours du mois proposé, écart avec le paiement en banque) ;
  - factures et règlements dans l'ordre des dates avec le solde dû qui court ; le n° d'une facture ouvre son détail et son suivi (proforma, titre, chargement) dans la ligne ;
  - les proformas avec leur jauge (quantité facturée sur quantité annoncée).
- **En-tête** : factures à régler et paiements en banque à rapprocher sont des filtres ; les soldes dus par devise suivent.
- **Actions** : Excel (fournisseur ouvert), Regrouper (deux écritures d'un même fournisseur, sans toucher au stock, et défaire), Importer un état.
- Les paiements qu'aucun fournisseur ne nomme attendent en tête de page, avec « Choisir le fournisseur ».
- Un règlement créé automatiquement depuis la banque (voir `banque-releve.md`) porte « Relié automatiquement » au lieu de « En banque ».
  Le supprimer empêche la banque de le recréer.
- **Venir de la banque** : `state.prefill` ouvre le fournisseur cité dans le libellé (`fournisseurCite`) avec le règlement prérempli, puis l'état de navigation est effacé.

## Données

- `/fournisseurs?societeId=…` (store) et **une seule** lecture `/banque?societeId=…` (droit de lecture), relue quand les règlements changent, pour les paiements à rapprocher.
  Le relevé n'est pas mis dans le store Banque.
- Un paiement n'est rangé chez un fournisseur que si son libellé le cite : `MouvementBancaire.fournisseurCle` ne vient que d'un règlement déjà lié.

## Code

- `src/lib/fournisseursCompte.ts` : grand-livre, règlement avant facture, paiements à rapprocher, recherche. Tests : `fournisseursCompte.test.ts`.
- Règles reprises sans changement : `fournisseurs.ts`, `facturesDoublons.ts`, `fournisseursExport.ts`, `fournisseursSocietes.ts`.
- `src/pages/fournisseurs/compte/` : `Livre.tsx` (grand-livre, suivi, proformas), `Reglement.tsx`, `ImportEtat.tsx`, `fournisseurs.css` (préfixe `fo-`, avec les pièces `bq-` de la banque).
- Store inchangé : `src/store/fournisseurs.ts`.
- Rendu testé dans `compte.test.tsx`, avec axe.

## Section 11 : plus léger

Depuis le 19/12/2026 (maquettes, section 11) :
- en-tête court (`EnteteModule leger`) : titre réduit suivi du code, sans phrase, totaux en puces ;
- un plateau « À traiter » en haut (`components/layout/tapis/Plateau.tsx`) : une ligne, une phrase, une action ;
- une seule action par ligne (l'étape suivante) ; les autres gestes n'apparaissent que sur la ligne ouverte, en barre fine dessous.
- Les paiements en banque sans règlement sont dans le plateau (« Choisir la facture » ouvre le compte du fournisseur avec le règlement prérempli ; « Choisir le fournisseur » quand aucun n'est cité). Dans le grand-livre, une facture ouverte porte « Régler » ; un règlement s'ouvre par son chevron sur Modifier et Supprimer.

## Présentation du 31/12/2026

Cette section remplace ce qui précède quand les deux diffèrent.

- Liste des sociétés : une ligne par société (initiales, nom, code et fournisseurs, paiements à rapprocher, montants dus, Ouvrir).
- Gestes visibles, sans menu : « Importer un état », « Exporter ce fournisseur », « Regrouper des fournisseurs » en tête ; « Régler » sur une facture ; « Modifier » et « Supprimer » sur un règlement.
- Le règlement (nouveau ou modifié) se saisit dans une fenêtre.
- Le pied « Solde dû à … » et le regroupement depuis le grand-livre sont retirés.
- « À traiter » est une carte compacte à bordure ambre ; le rouge est réservé à la suppression.
- Une société hors du périmètre ne s'ouvre pas : retour à la liste (le serveur la refuse aussi).
