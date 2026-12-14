# Souche de chèques : « les carnets »

Choisi le 2026-12-14 (prototype `prototypes/zj-souche.html`, direction 1 et sa vue client « 1 · client »), posé sur la table de l'accueil.

## Pages

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/souche-cheques` | `src/pages/soucheCheques/carnets/SoucheSocietes.tsx` | Une ligne par société : chèques dans la souche, reste à débiter par devise, chèques en attente. « À débiter » avant « À jour » ; « Sans chèque » quand « Toutes » est choisi. Lu en une requête (`GET /souche-cheques/synthese`). |
| `/souche-cheques/:societeId` | `SoucheCarnets.tsx` | Les carnets de la société. |
| `/dossiers/:societeId/souche-cheques` | `SoucheCarnets integre` | La même page dans le dossier du client. |
| `/ma-souche` | `MaSouche.tsx` | La souche remplie par le responsable ou délégué de la société. |

Le registre du cabinet reste réservé aux administrateurs (`RequireAdmin`, `requireAdmin` sur `/api/souche-cheques`). AppLayout ne pose pas la barre du casier
sur `/souche-cheques` : la page porte son coin. Le compte de société garde sa barre (`CoinTable` ne s'affiche pas pour lui).

## Les carnets (cabinet)

- **Un carnet par banque**, ordre alphabétique, « Sans banque » à la fin. La couverture (bande kraft) donne la banque, « n° X à Y, N chèques »
  et ce qui reste à débiter par devise (jamais de somme entre devises).
- **Un talon par chèque**, dans l'ordre numérique des n° : n°, date d'émission, bénéficiaire et motif, montant et devise, **tampon**, menu ⋯.
- **Le tampon** dit l'état en toutes lettres : « Débité le 03/11 » (vert), « À débiter » (ambre), « À débiter, 45 j » (rouge, au-delà de
  30 jours, `SEUIL_ATTENTE_JOURS`). Un clic débite aujourd'hui ou remet à débiter ; le toast propose « Annuler ».
- **Modifier** ouvre la saisie à la place du talon ; **« Chèque suivant sur BIAT »** l'ouvre au bout du carnet ; « Nouveau chèque » l'ouvre au bout
  du carnet de la banque filtrée, sinon en tête de la souche. Le même n° sur la même banque est refusé avant l'envoi (le serveur répond 409 aussi).
- **En-tête** : chèques à débiter (filtre), reste par devise, émis il y a plus de 30 jours (filtre, en alerte). Outils : recherche sans accents,
  une banque. Actions : Importer, Exporter (Excel avec le gabarit, PDF, Imprimer : ce qui est affiché, filtres compris), Nouveau chèque.
- **Importer** : carte avec le fichier (`lireTamponClasseur`), l'aperçu, les n° déjà présents barrés « ignorés », puis `POST /souche-cheques/import`.
- Supprimer passe par `Confirmer`. En lecture seule, le tampon est un simple libellé et les gestes disparaissent.

## Ma souche (client)

- Les périodes de la souche (une par collecte) en choix ; la première ouverte est choisie. « Ouvrir la souche de Décembre 2026 » appelle
  `POST /collectes/souche` quand le mois n'existe pas encore.
- **Le circuit** : statut, aide, motif du renvoi, « Transférer au cabinet ». Une souche incomplète (date, bénéficiaire ou montant manquant)
  demande confirmation et part avec `incomplet: true`.
- **Le carnet** : un talon par n°. Le premier talon à remplir s'ouvre ; « Chèque suivant » enregistre tout le carnet (`PUT /collectes/:id/lignes/souche_cheques`)
  et ouvre le talon à remplir d'après. Les lignes déjà envoyées au cabinet (`envoyeeLe`) sont figées et repartent telles quelles.
- **Ajouter des n° de chèque** : du n° au n° (`plageNumeros`, 500 au plus), une banque ; les n° déjà présents sur cette banque sont sautés.
- Transférée, validée ou archivée : lecture seule. Pas de suppression côté client (le serveur la refuse).

## Code

- `src/lib/soucheCarnets.ts` : carnets, tampon, filtres, compteurs, doublon, synthèse par société, talons du client. Tests : `soucheCarnets.test.ts`.
- Règles reprises : `src/lib/soucheCheques/model.ts` (totaux par devise, jours), `importRows.ts`, `exportStyled.ts`, `pdf.ts` (chargés à la demande),
  `src/lib/collecte/souche.ts` (`plageNumeros`).
- `src/pages/soucheCheques/carnets/` : `SaisieCheque.tsx`, `ImportCheques.tsx`, `carnets.css` (préfixe `sc-`). Rendu testé dans `carnets.test.tsx`, avec axe.
- Store : `src/store/soucheCheques.ts` (`fetchSynthese` ajouté). Serveur : `GET /souche-cheques/synthese` dans `server/routes/soucheCheques.js`.
- Supprimés avec l'ancienne interface : `SoucheChequesListPage`, `SoucheChequesSocietePage`, `SoucheClientPage`, `SoucheChequeImportDialog`,
  `souche-cheques.css`, et la grille de collecte qui ne servait plus qu'à elle (`CollecteGrid`, `SectionCircuit`, `ImportDocumentDialog`, `ApercuCellule`).
