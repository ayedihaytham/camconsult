# Facturation

Choisi le 2026-12-14 (prototype `prototypes/zf-facturation.html`, direction 1), posé sur la table de l'accueil.

## Page

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/facturation` | `src/pages/facturation/carnet/CarnetFactures.tsx` | Le carnet des factures du cabinet, filtré par la société active s'il y en a une. |

## La liste (présentation des bordereaux, 2027-01-02)

- **En-tête** : titre et « TND à encaisser », recherche, « Identité et cachet », Excel, impression, « Nouvelle facture ».
- **Onglets** : toutes, à encaisser, en retard, payées, annulées, avec leur montant et leur nombre.
- **Filtres** : « à préparer ou signer », « à déposer », « rejetées » (ces deux derniers cachés tant que le dépôt n'est pas ouvert et qu'ils sont vides) et le mois.
  Avec le filtre « à signer » ou « à déposer », une barre propose de traiter tout le lot, une facture après l'autre.
- **Lignes** par mois d'émission : date, n°, client et prestations, net à payer, état ; « Marquer payée » (annulable depuis la notification), PDF, Ouvrir.
- **Facture ouverte** sur place (`Facture.tsx`) : la facture « papier », la facture électronique, le PDF dans la page, l'historique et ses gestes. Les boutons de la ligne se masquent pour ne pas les doubler.
- **Saisie** (`Saisie.tsx`) : écran à part pour une nouvelle facture ou une copie (`?saisie=nouveau` ou `?saisie=<id>`) ; la modification reste dans la facture ouverte.
- **Mise en route** (`MiseEnRoute.tsx`) : affichée seulement quand les réglages électroniques le sont ; sinon « Identité et cachet » ouvre le réglage seul.
  Les mots de passe (certificat, TTN, déverrouillage) ne sont jamais gardés dans la page après l'envoi.

## Code

- `src/lib/facturationCarnet.ts` : prochain geste, filtres, compteurs, factures par mois, manques du client, adresse du cabinet, chronologie. Tests : `facturationCarnet.test.ts`.
- Règles reprises : `src/lib/facturation.ts` (totaux, retard, impression), `src/pages/facturation/miseEnRoute.ts`.
- `src/pages/facturation/carnet/carnet.css` : préfixe `fa-`, avec les pièces `ef`/`bq` de la clôture et du relevé.
- Store inchangé : `src/store/facturation.ts`. Routes serveur inchangées.
- Rendu testé dans `carnet.test.tsx`, avec axe.
