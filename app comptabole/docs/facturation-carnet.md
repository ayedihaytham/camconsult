# Facturation : « le carnet à souches »

Choisi le 2026-12-14 (prototype `prototypes/zf-facturation.html`, direction 1), posé sur la table de l'accueil.

## Page

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/facturation` | `src/pages/facturation/carnet/CarnetFactures.tsx` | Le carnet des factures du cabinet, filtré par la société active s'il y en a une. |

## Le carnet

- **Une souche par facture**, rangée sous son mois d'émission (le plus récent d'abord, n° décroissants).
  Chaque souche montre le n° dans l'année, le client, la première prestation, le net à payer, la chaîne électronique (préparée, signée, déposée, validée) et un tampon (payée, en retard, annulée).
- Cliquer une souche l'ouvre **sur place** (`Facture.tsx`) :
  - la facture « papier » : lignes avec quantité, prix unitaire HT et total HT, puis les totaux ;
  - la facture électronique : ce qui bloque, avec le lien vers l'endroit où corriger (cabinet, société, facture) ; le certificat à déverrouiller ; les acquittements TTN ;
  - le PDF dans la page, sur demande ; l'historique (chronologie et journal, chargé à l'ouverture du volet) ;
  - en pied : « Marquer payée », le prochain geste de la chaîne et le menu (modifier, dupliquer, imprimer, PDF, XML, régénérer, signature papier, annuler).
- **Saisie** (`Saisie.tsx`) : en haut du carnet pour une nouvelle facture ou une copie, dans la souche pour une modification.
  Le prix saisi est le prix unitaire HT ; Entrée sur le dernier prix ajoute une ligne.
- **En-tête** : à signer, à déposer, rejetées et en retard sont des filtres ; « TND à encaisser » suit.
  Avec le filtre « à signer » ou « à déposer », une barre propose de traiter tout le lot, une facture après l'autre.
- **Mise en route** (`MiseEnRoute.tsx`) : une ligne qui résume les quatre étapes (cabinet, certificat, TTN, essai) ; ouverte, le réglage choisi s'ouvre sous les étapes (`Reglages.tsx`).
  Les mots de passe (certificat, TTN, déverrouillage) ne sont jamais gardés dans la page après l'envoi.

## Code

- `src/lib/facturationCarnet.ts` : prochain geste, filtres, compteurs, souches par mois, manques du client, adresse du cabinet, chronologie. Tests : `facturationCarnet.test.ts`.
- Règles reprises : `src/lib/facturation.ts` (totaux, retard, impression), `src/pages/facturation/miseEnRoute.ts`.
- `src/pages/facturation/carnet/carnet.css` : préfixe `fa-`, avec les pièces `ef`/`bq` de la clôture et du relevé.
- Store inchangé : `src/store/facturation.ts`. Routes serveur inchangées.
- Rendu testé dans `carnet.test.tsx`, avec axe.
