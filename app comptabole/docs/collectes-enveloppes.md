# Collectes de pièces : « les enveloppes »

Page `/collectes`, choisie le 2026-12-10 (prototype `prototypes/t-collectes.jsx`, direction 1). Elle est posée sur la table de
l'accueil (`tt`, sans barre du casier) comme Sociétés, Équipe et Messagerie.

## Fichiers

- Modèle pur : `src/lib/collecte/enveloppes.ts` (+ `enveloppes.test.ts`) — phase, teinte, retard, feuillets et phrase de chaque
  enveloppe ; rangement en trois rangées ; état d'un tableau vu du cabinet (`etatTableau`).
- Page : `src/pages/collectes/enveloppes/`
  - `EnveloppesPage.tsx` : la table du cabinet (ou `PiecesClient` pour un compte `societe_employe`).
  - `EnveloppeOuverte.tsx` : morceaux partagés avec l'éditeur complet (`Documents`, `PiecesDemandees`, `Historique`, `resume`) ; la carte « enveloppe en grand » n'est plus ouverte depuis la table (décision du 2026-12-18 : un clic mène directement à l'éditeur complet `/collectes/:id`).
  - `Feuille.tsx` : un tableau — lecture dense et verdict (cabinet) ou saisie simple (client).
  - `NouvelleEnveloppe.tsx` : création en un seul écran (client, période, échéance ; tableaux courants puis les autres, ou repris de la
    dernière collecte ; devise, message, envoi par lignes et grand-livre sous « Plus d'options ») ; « Créer et préparer les tableaux »
    ou « Créer et envoyer au client ».
  - `PiecesClient.tsx` : accueil du client : avancement et échéance, « À faire », « Déjà envoyé », mois précédents, logo, documents.
  - `enveloppes.css` : classes `ev-*`.

## Règles

- **Liste** (refonte du 2026-12-30) : quatre compteurs qui filtrent (à examiner, en retard, chez le client, à préparer) et « Validées » ;
  une ligne par collecte (client, période, suivi, avancement, échéance, un bouton). Une recherche ou un filtre montre tous les groupes.
  Sous 1024 px, les lignes deviennent des cartes.
- **Teinte du liseré** = qui doit agir : bleu (examiner), kraft (client), rouge (retard), vert (validée), gris (archivée).
- **Enveloppe ouverte** (plus ouverte depuis la table depuis le 2026-12-18) (`is-large`, 1180 px) : circuit en 4 étapes (`circuitCollecte`), « Suivant à examiner » après un verdict,
  consigne / pièces / documents côte à côte sous les tableaux.
- **Tableaux sans défilement horizontal** : `table-layout: fixed`, largeurs de `src/lib/collecte/largeurs.ts` (dates et montants
  fixes, texte qui passe à la ligne) ; sur mobile chaque ligne devient une carte libellée (`data-l`). Même règle dans le classeur.
- **Phrase** : tirée des comptes par tableau de la liste (`tableauxTransmis`, `tableauxValides`, `tableauxDemandes`,
  `tableauxACorriger`, `piecesDemandees`) ; jamais du seul statut global (« Renvoyée » seulement si un tableau l'est vraiment).
- **Aucune requête par collecte** sur la table : seule l'enveloppe ouverte charge la collecte (`fetchOne`).
- **Actions** : relance (`relanceNow`, gestionnaire du cabinet), demander un tableau (`sendRecapSection`), retirer la demande
  (`closeRecapSection`), valider / renvoyer avec motif (`validerSection` / `renvoyerSection`), pièces (`demanderPiece`,
  `supprimerDemandePiece`, `fournirPiece`), consigne (`update`), archiver / désarchiver (`setStatut`), supprimer (admin et responsable).
  Le serveur reste juge de chaque droit.
- **Saisie client** : lignes locales → `saveLignes` → `transmettreSection` (confirmation si des cases restent vides). Colonnes
  calculées en lecture seule.
- **Liens** : `?collecte=<id>` ouvre l'éditeur complet de la collecte, `?nouvelle=<société>` la création, `?societe=<id>` filtre la table.

## Encore dans l'ancien éditeur (`/collectes/:id`)

Tableaux à répartition (bordereaux), souche de chèques, plages de numéros, envoi ligne à ligne, import du grand-livre,
exports, récapitulatif détaillé. L'enveloppe y renvoie par « Ouvrir l'éditeur complet ».

## Démo

`npm run db:seed:demo -- --sans-retard` : sociétés « (démo) » et collectes dans tous les états, sans collecte ouverte en retard.
