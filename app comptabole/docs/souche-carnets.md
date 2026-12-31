# Souche de chèques : « les carnets »

Choisi le 2026-12-14 (prototype `prototypes/zj-souche.html`, direction 1 et sa vue client « 1 · client »), posé sur la table de l'accueil.

## Pages

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/souche-cheques` | `src/pages/soucheCheques/carnets/SoucheSocietes.tsx` | Une ligne par société : chèques dans la souche, reste à débiter par devise, chèques en attente. « À débiter » avant « À jour » ; « Sans chèque » quand « Toutes » est choisi. Lu en une requête (`GET /souche-cheques/synthese`). |
| `/souche-cheques/:societeId` | `SoucheCarnets.tsx` | Les carnets de la société. |
| `/ma-souche` | `MaSouche.tsx` | Les carnets de la société du compte, tenus par son responsable ou délégué. |

Le registre de toutes les sociétés reste réservé aux administrateurs (`RequireAdmin`) ; l'API admet aussi le compte société pour la sienne (voir Ma souche). AppLayout ne pose pas la barre du casier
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

## Ma souche (responsable ou délégué de société, 2026-12-20)

`MaSouche.tsx` rend la même page que l'admin (`SoucheCarnets`, `societeFixe` = la société du compte) : carnets par banque, tampon
débité d'un geste, modifier, supprimer, importer, exporter. Pas de changement de société ; le coin ramène à l'accueil.

- **Ajouter des n° de chèque** (`AjoutPlage.tsx`, aussi chez l'admin) : du chèque n° au chèque n° (`plageNumeros`, 500 au plus) et la banque.
  Un talon vierge par n°, envoyé par `POST /souche-cheques/import` ; un n° déjà présent sur cette banque est ignoré.
- **Talon vierge** (`vierge` : ni bénéficiaire ni montant, non débité) : bouton « Remplir » à la place du tampon ; compté « à remplir », jamais
  « à débiter » (ni dans les compteurs ni dans la synthèse admin).
- Serveur : `/api/souche-cheques` admet l'admin et le compte société, celui-ci pour sa société seulement (403 sinon, y compris en
  modification et suppression) ; `/synthese` reste admin. Collaborateurs et responsable des collaborateurs refusés.
- `/ma-souche` appartient désormais au module `souche-cheques` (`shared/modules.js`). L'ancienne souche par période des Collectes
  (`/api/collectes/souche`, onglet du cabinet) n'est pas touchée.

## Code

- `src/lib/soucheCarnets.ts` : carnets, tampon, filtres, compteurs, doublon, synthèse par société, talons du client. Tests : `soucheCarnets.test.ts`.
- Règles reprises : `src/lib/soucheCheques/model.ts` (totaux par devise, jours), `importRows.ts`, `exportStyled.ts`, `pdf.ts` (chargés à la demande),
  `src/lib/collecte/souche.ts` (`plageNumeros`).
- `src/pages/soucheCheques/carnets/` : `SaisieCheque.tsx`, `ImportCheques.tsx`, `carnets.css` (préfixe `sc-`). Rendu testé dans `carnets.test.tsx`, avec axe.
- Store : `src/store/soucheCheques.ts` (`fetchSynthese` ajouté). Serveur : `GET /souche-cheques/synthese` dans `server/routes/soucheCheques.js`.
- Supprimés avec l'ancienne interface : `SoucheChequesListPage`, `SoucheChequesSocietePage`, `SoucheClientPage`, `SoucheChequeImportDialog`,
  `souche-cheques.css`, et la grille de collecte qui ne servait plus qu'à elle (`CollecteGrid`, `SectionCircuit`, `ImportDocumentDialog`, `ApercuCellule`).

## Présentation et envoi au cabinet (2026-12-31)

Ce qui suit remplace, pour l'écran des carnets, les descriptions plus haut.

- **Une banque à la fois** : les banques sont des onglets dans la carte (total à débiter par devise, nombre de chèques). La recherche passe
  d'elle-même à la banque qui répond. « Ajouter une souche » (`AjoutPlage.tsx` : banque, premier et dernier n°) est à droite des onglets.
- **Envoyer au cabinet** (compte société) : `POST /souche-cheques/envoyer { societeId, banque }`. Partent les chèques remplis et jamais
  envoyés de la banque affichée, plus tous ceux que le cabinet a renvoyés. Ils sont recopiés dans le tableau `souche_cheques` de la collecte du
  **mois d'envoi** (ouverte au besoin ; archivée : refus), qui passe « transmis » ; un chèque renvoyé retourne dans sa collecte d'origine.
- **Un chèque envoyé est figé** pour la société (409 sur modification et suppression) ; seul « débité » reste possible. L'état
  (`envoye`, `valide`, `a_corriger`) est lu sur le tableau de la collecte. Colonnes : `envoyee_le`, `envoi_collecte_id`, `envoi_ligne_id`.
- **Cabinet** : dans la collecte, `SoucheRecue.tsx` montre les chèques une banque à la fois ; « Saisir ou corriger » rouvre la grille.
  « Renvoyer » et « Valider » sont en haut et portent sur tout le tableau. Une correction faite dans la grille ne revient pas dans « Ma souche ».
- **Menu** : « Souche de chèques » n'est plus proposé à l'administrateur. Les pages `/souche-cheques` restent, et la collecte y mène
  (« Ouvrir la souche de … ») : aucun chèque n'est supprimé.
