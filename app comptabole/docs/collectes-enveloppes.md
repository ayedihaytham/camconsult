# Collectes de pièces : « les enveloppes »

Page `/collectes`, choisie le 2026-12-10 (prototype `prototypes/t-collectes.jsx`, direction 1). Elle est posée sur la table de
l'accueil (`tt`, sans barre du casier) comme Sociétés, Équipe et Messagerie.

## Fichiers

- Modèle pur : `src/lib/collecte/enveloppes.ts` (+ `enveloppes.test.ts`) — phase, teinte, retard, feuillets et phrase de chaque
  enveloppe ; rangement en trois rangées ; état d'un tableau vu du cabinet (`etatTableau`).
- Page : `src/pages/collectes/enveloppes/`
  - `EnveloppesPage.tsx` : la table du cabinet (ou `PiecesClient` pour un compte `societe_employe`).
  - `EnveloppeOuverte.tsx` : l'enveloppe en grand (tableaux en accordéon, pièces, documents, historique).
  - `Feuille.tsx` : un tableau — lecture dense et verdict (cabinet) ou saisie simple (client).
  - `NouvelleEnveloppe.tsx` : création (client, période, tableaux repris de la dernière collecte, échéance, consigne).
  - `PiecesClient.tsx` : « Vos pièces pour le cabinet ».
  - `enveloppes.css` : classes `ev-*`.

## Règles

- **Rangées** : « À examiner » dès qu'un tableau est transmis ; « Chez le client » sinon (les plus en retard d'abord, carte
  « Nouvelle collecte » en tête pour un collaborateur) ; « Validées » (validées et archivées) en pile qu'on étale.
- **Teinte du rabat** = qui doit agir : bleu (examiner), kraft (client), rouge (retard), vert (validée), gris (archivée).
- **Phrase** : tirée des comptes par tableau de la liste (`tableauxTransmis`, `tableauxValides`, `tableauxDemandes`,
  `tableauxACorriger`, `piecesDemandees`) ; jamais du seul statut global (« Renvoyée » seulement si un tableau l'est vraiment).
- **Aucune requête par collecte** sur la table : seule l'enveloppe ouverte charge la collecte (`fetchOne`).
- **Actions** : relance (`relanceNow`, gestionnaire du cabinet), demander un tableau (`sendRecapSection`), retirer la demande
  (`closeRecapSection`), valider / renvoyer avec motif (`validerSection` / `renvoyerSection`), pièces (`demanderPiece`,
  `supprimerDemandePiece`, `fournirPiece`), consigne (`update`), archiver / désarchiver (`setStatut`), supprimer (admin).
  Le serveur reste juge de chaque droit.
- **Saisie client** : lignes locales → `saveLignes` → `transmettreSection` (confirmation si des cases restent vides). Colonnes
  calculées en lecture seule.
- **Liens** : `?collecte=<id>` ouvre l'enveloppe, `?nouvelle=<société>` la création, `?societe=<id>` filtre la table.

## Encore dans l'ancien éditeur (`/collectes/:id`)

Tableaux à répartition (bordereaux), souche de chèques, plages de numéros, envoi ligne à ligne, import du grand-livre,
exports, récapitulatif détaillé. L'enveloppe y renvoie par « Ouvrir l'éditeur complet ».

## Démo

`npm run db:seed:demo -- --sans-retard` : sociétés « (démo) » et collectes dans tous les états, sans collecte ouverte en retard.
