# Honoraires : « le compte courant »

Choisi le 2026-12-14 (prototype `prototypes/zg-honoraires.html`, direction 1), posé sur la table de l'accueil.

## Pages

| Adresse | Qui | Rôle |
| --- | --- | --- |
| `/honoraires` | administrateur | Les clients qui ont des lignes, la plus grosse dette d'abord ; les autres réduits à leur nom. |
| `/honoraires/:societeId` | administrateur | La même liste, le compte du client ouvert sur place. |
| `/honoraires/:societeId` | responsable de la société | « Votre état », en lecture ; un responsable est renvoyé vers sa société. |

Composant unique : `src/pages/honoraires/compte/HonorairesCompte.tsx`.

## La liste des clients

- Chaque ligne : code, nom, déclaré, honoraires, reçu, solde dû (ou « En avance »), dernier règlement.
- « À suivre » ne liste que les clients qui ont des lignes. « Sans aucune ligne » montre neuf noms puis « Afficher les autres » (sur téléphone, une seule ligne « Afficher ») ; un nom ouvre le même compte.
- **En-tête** : « clients doivent au cabinet » et « sans règlement depuis 60 jours » sont des filtres ; « TND à recevoir » additionne les soldes dus (une avance ne réduit pas la dette d'un autre).
- Le client ouvert suit l'adresse (`replace`), et reste visible même hors du filtre.

## Le compte d'un client (`Compte.tsx`)

- Les lignes dans l'ordre avec le solde qui court ; « Doit depuis » marque la plus ancienne ligne que les règlements ne couvrent pas.
- Gestes : nouvelle déclaration (`LigneSaisie.tsx`, sur place), règlement reçu, envoyer l'état au responsable (message avec le PDF joint), enregistrer en PDF, importer des lignes (Excel).
- Une ligne se modifie dans le tableau ; sa pièce jointe se télécharge à la demande (jamais avec la liste).

## Code

- `src/lib/honoraires/compte.ts` : filtres, compteurs, ligne ouverte, totaux, responsable destinataire. Tests : `compte.test.ts`.
- `src/pages/honoraires/compte/honoraires.css` : préfixe `hb-`.
- Store inchangé : `src/store/honoraires.ts` (avec ses données fictives désactivées). Routes serveur inchangées.
- Rendu testé dans `compte.test.tsx`, avec axe.
