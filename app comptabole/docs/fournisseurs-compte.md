# Fournisseurs : « le compte »

Choisi le 2026-12-13 (prototype `prototypes/ze-fournisseurs.html`, direction 1 ; les factures se cochent dans le formulaire de règlement), posé sur la table de l'accueil.

## Pages

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/fournisseurs` | `src/pages/fournisseurs/compte/FournisseursSocietes.tsx` | Une chemise par société avec ses plus gros soldes dus ; « À traiter » avant « À jour ». Une société active ouvre directement ses fournisseurs. |
| `/fournisseurs/:societeId` | `src/pages/fournisseurs/compte/ComptesFournisseurs.tsx` | Les comptes fournisseurs de la société. |
| `/dossiers/:societeId/fournisseurs` | `ComptesFournisseurs integre` | La même page dans le dossier du client. |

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
