# Collectes : « le classeur » (éditeur `/collectes/:id`)

Choisi le 2026-12-10 parmi les trois directions de `prototypes/u-editeur.html`. Remplace `CollecteEditorPage` sur `/collectes/:id` ;
l'ancienne adresse `/dossiers/:societeId/collectes/:id` (module Dossiers clients, retiré) redirige vers le classeur (query conservée).

## Fichiers

- `src/pages/collectes/classeur/ClasseurPage.tsx` : en-tête (société, période, échéance, suivi, boutons nommés), bandeau de la prochaine
  action, liste des tableaux groupés par état, page de tableau (outils, motif de renvoi, grille, verdict en pied) et page de garde.
- `GrilleClasseur.tsx` : la saisie (cases « ? », pièces par ligne, bordereaux, plage de numéros, reprise de la souche, envoi par lignes).
  `GrilleRef.enregistrer()` est appelé avant de changer de page, d'importer ou de rendre un verdict.
- `ImportGrandLivre.tsx` : lecture du PDF Sage 100 dans le navigateur, tri par tableau (`TABLEAU_PAR_NATURE`), doublons écartés.
- `classeur.css` (`cl-*`), en plus de `enveloppes.css` (`ev-*`) et des cartes (`ct-*`, `tt-*`) ; `../collectes-v2.css` (`cv-*`) porte la présentation actuelle.

## Règles

- Page ouverte : `?tab=` (`garde` pour la page de garde) ; sinon le premier tableau transmis (cabinet) ou à corriger puis à remplir (client). Le client n'a pas de page de garde :
  `garde` le renvoie à `/collectes?collecte=<id>`.
- Modifiable : collecte et tableau non archivés, ni `souche_cheques` ni module ; le client seulement si le tableau est ouvert et pas `cabinetSeul`.
- Client (`societe_employe`) : seuls `tableauxVisiblesClient`, libellés « À remplir / À corriger / Chez le cabinet / Validé », bouton Transmettre
  (confirmation si des cases restent vides) ; la page ne montre que « Mes pièces » (retour) et le tableau.
- Cabinet : verdict Valider / Renvoyer (motif) / Demander au client / Retirer la demande ; page de garde = envoi groupé des tableaux non demandés,
  consigne, échéance, envoi par lignes, tableaux ajoutés ou retirés (si vides et pas demandés), notes, pièces, documents, historique.
- Supprimer la collecte : admin et responsable (le collaborateur simple ne le voit pas).
- Export Excel / PDF / impression par tableau (cabinet). `etat_swift` renvoie vers `/etat-swift/:societeId`.

## Pas repris de l'ancien éditeur

Import d'un PDF quelconque en lignes et « Voir comme le client ». L'ancienne grille (`CollecteGrid`, `SectionCircuit`, `ImportDocumentDialog`),
qui ne servait plus qu'à « Ma souche », a été supprimée le 2026-12-14 avec la Souche refaite (`docs/souche-carnets.md`).

## Affichage (30/12/2026)

- Tableaux à gauche, groupés : À examiner, Chez le client, À envoyer, Validés, Tenus par le cabinet ; en dessous « Envoi et pièces
  demandées », « Délai, message et historique », « Ajouter un tableau ».
- Tableau large (plus de 7 colonnes) entre 1024 et 1699 px : la liste passe au-dessus pour ne tronquer aucune case.
- Téléphone : la liste, puis le tableau choisi (« Tous les tableaux » pour revenir).
- En tête des PDF d'une collecte : le logo de la société (table `societe_logos`, ajouté par le cabinet ou la société), sinon rien.
  Jamais le logo du cabinet.
