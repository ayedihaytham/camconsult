# Apurement TVA : « les autorisations »

Choisi le 2026-12-14 (prototype `prototypes/zk-apurement.html`, direction 1), posé sur la table de l'accueil. Remplace l'ancienne interface
(onglets, feuilles latérales, tableaux du grand livre). Le domaine, l'API et les garde-fous serveur sont décrits dans `docs/apurement/`.

## Pages

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/apurement` | `src/pages/apurement/autorisations/ApurementSocietes.tsx` | Les sociétés du trimestre, lues en une requête (`GET /apurement/synthese`). |
| `/apurement/:societeId` | `ApurementAutorisations.tsx` | Les autorisations de la société pour le trimestre. |
| `/apurement/:societeId/factures/:factureId` | idem | Ouvre la facture sur place (son trimestre est lu sur la facture si l'adresse ne le donne pas). |
| `/apurement/:societeId/bcs/:bcId` | idem | Ouvre la fiche du BC dans le Dossier. |
| `/apurement/:societeId/imports` | idem | Ouvre l'import des achats. |
| `/apurement/:societeId/declarations/:declarationId` | idem | Montre cette version dans la bande Déclaration. |

La période est dans l'adresse (`?annee=&trimestre=`, le trimestre en cours par défaut, heure de Tunis). `?stockId=` (lien « Voir dans l'apurement TVA »
de Stock) ouvre la facture déjà liée à cet achat, sinon la saisie préremplie avec l'achat ; la facture enregistrée lui est liée (résolution « Stock », désactivable). Les anciens
`?vue=registre&registre=autorisations|bcs|fournisseurs` ouvrent le registre correspondant du Dossier. AppLayout ne pose pas la barre du casier
sur `/apurement` (`MODULES_TABLE`) : la page porte son coin. Le compte de société n'a pas accès au module (navigation et serveur inchangés).

## L'entrée

Une ligne par société visible (`canSeeSociete`) : factures et BC du trimestre, factures sans BC, TVA suspendue, état de la déclaration.
Trois groupes (`groupesSocietes`) : **À reprendre** (factures sans BC, déclaration pas encore validée, ou dépôt rejeté ; les plus de factures
sans BC d'abord), **Déclaration validée**, **Sans facture ce trimestre**. En-tête : année (flèches) et trimestre, recherche sans accents.

## La table d'une société

- **En-tête** (`EnteteModule`) : totaux-filtres « à corriger », « à faire revoir », « prêtes », et la TVA suspendue du trimestre. Outils : année et
  trimestre, recherche (n° de facture, fournisseur, BC, autorisation ; sans accents), « Tout afficher ». Actions : menu **Dossier**, **Importer
  des achats**, **Ajouter une facture**.
- **La bande Déclaration** (`DeclarationBande.tsx`) dit où en est le trimestre (« Pas encore préparée », « Brouillon », « À valider par le
  responsable », « Validée, à déposer », « Déposée, réponse attendue », « Dépôt accepté / rejeté »), le circuit en cinq étapes, les totaux, et un
  seul geste suivant : préparer, soumettre, valider et figer (responsable ; motif si écart ; règle d'arrondi documentée avant, avec sa preuve),
  enregistrer le dépôt (date, référence, preuve parmi les justificatifs de la déclaration), enregistrer la réponse (acceptée ou rejetée, motif,
  preuve ; un rejet ouvre une nouvelle version en brouillon). Le menu ⋯ donne les exports Excel/PDF (« brouillon non validé » avant validation),
  les justificatifs, fichiers conservés et l'empreinte, les versions du trimestre, la rectificative (responsable).
- **À affecter** d'abord (bande ambre) : les factures sans BC.
- **Une chemise par autorisation** (tri naturel des n°) : bande kraft, validité, statut, et la **jauge du plafond HT** consommé (rouge à 90 %,
  `SEUIL_HAUT`), avec la part du plafond TVA. Le plafond consommé vient de `GET /apurement/plafonds` (toutes périodes, une requête). Une
  autorisation apparaît si elle a des factures ce trimestre, ou si elle est en cours et que rien n'est filtré. Un BC dont l'autorisation est
  introuvable reste visible sous « Autorisation inconnue ».
- **Les BC en intercalaires** (onglet sombre : n°, fournisseur, date), les factures dessous par date, puis « Facture suivante sur BC-x ». Les BC
  sans facture ce trimestre tiennent en une ligne ; chaque n° ouvre une saisie sur ce BC.
- **Une ligne par facture** : date, n° et fournisseur, HT, TVA, état (`etatFacture` : un blocage → « À corriger », un avertissement pas revu →
  « À faire revoir », sinon « Prête ») et le nombre de points ; un filet rouge ou ambre à gauche. L'état vient des contrôles du serveur
  (`GET /apurement/controles`), jamais recalculé.

## La fiche d'une facture (sur place)

`FicheFacture.tsx` s'ouvre sous sa ligne : les faits (fournisseur et MF, BC et autorisation, date et trimestre déclaré, HT et taux, TVA calculée ou
corrigée), puis **ce qui reste à régler**, un contrôle par ligne avec le geste qui le lève :

| Contrôle | Geste |
| --- | --- |
| `BC_MANQUANT` | « Rattacher à BC-x » (BC du fournisseur, les plus récents d'abord), ou créer le BC sur place (n°, date, autorisation existante ou nouvelle). |
| `DATE_INCOMPLETE` | Le jour, borné au mois connu. |
| `IDENTITE_NON_VERIFIEE` | Le matricule vérifié du fournisseur (prérempli avec celui lu). |
| `DATE_BC_MANQUANTE` | La date du BC. |
| `HORS_PERIODE` (blocage) | Déplacer au trimestre de sa date, ou la garder ici avec un motif. |
| `PIECE_*` | Joindre le fichier (ou une pièce existante) sur la facture, le BC ou l'autorisation. |
| `ECART_STOCK` | Comparer avec Stock (volet Source Stock). |
| `TVA_MANUELLE` | Revoir la TVA corrigée (saisie). |
| `PLAFOND_*`, `VALIDITE_AUTORISATION`, `AUTORISATION_ANNULEE` | Ouvrir l'autorisation ou le BC dans le Dossier. |

Un avertissement se lève par une **revue motivée** du responsable (`POST /controles/:id/ack`) ; le préparateur lit qu'elle est attendue ; une revue
faite affiche son auteur et son motif. Suivent les **justificatifs** (télécharger, joindre, pièce existante, « une pièce manque » suivie en interne
ou demandée au client par une collecte, sans montant), « Modifier la facture » (la saisie remplace la ligne) et le menu ⋯ : Source Stock (lier,
comparer, synchroniser avec une résolution explicite, délier avec motif), Historique (champ par champ, avant → après), ouvrir le BC.

Chaque correction renvoie la fiche entière avec la version lue (`corpsFacture`, `corpsBc`, `corpsFournisseur`, `corpsAutorisation` dans
`donnees.ts`) : le serveur refuse si elle a changé entre-temps. Le dossier est relu après chaque geste.

## La saisie (sur place)

`SaisieFacture.tsx`, en tête de la table (« Ajouter une facture ») ou au bout d'un BC. Le **BC décide** : un n° connu donne son fournisseur ; un
n° inconnu crée le BC (date, autorisation existante ou nouvelle) ; vide, la facture va dans « À affecter ». Fournisseur connu ou nouveau (MF lu),
n°, date (« Jour connu », « Mois seulement », « Inconnue »), HT, taux (19 % par défaut), TVA « Calculée » (aperçu, demi supérieur par facture
comme le serveur) ou « Corrigée » (montant et motif), motif si la date sort du trimestre, objet. Une nouvelle facture passe par
`POST /apurement/achats` (une transaction, `requestId` idempotent) puis s'ouvre ; si elle tombe dans un autre trimestre, la page y va.

## Le Dossier (sur place, sous l'en-tête)

`Dossier.tsx` : Autorisations, Bons de commande, Fournisseurs (registres : recherche, ajout, fiche modifiable sur place avec justificatifs,
rapprochement du BC par trimestre et déclarations, historique), Profil déclarant (vérification par le responsable), Rappel du trimestre
(responsable), Guide (à quoi sert le module, trois étapes, glossaire, guide et modèle Excel à télécharger).

## L'import

`ImportAchats.tsx` (carte) : fichier et taux, aperçu sans écriture, revue du fichier (écarts de pied, identité du déclarant à confirmer), choix des
lignes (valides sans doublon d'un geste), pour chaque ligne : facture distincte ou mise à jour d'une facture existante, justification quand il le
faut (`rowReviewRequired`), BC existant, valeurs du fichier ; points à régler avant l'import (`importReviewIssues`), rapport téléchargeable.

## Code

- `src/lib/apurementAutorisations.ts` : états, ordre des gestes, table (chemises, intercalaires), recherche, plafonds, compteurs, BC proposés,
  bornes d'un mois, état de la déclaration, groupes de sociétés. Tests : `apurementAutorisations.test.ts`. Import : `apurementImport.ts` (+ test).
- `src/pages/apurement/autorisations/donnees.ts` : `useDossierApurement` (références, factures du trimestre, contrôles, plafonds : quelques
  requêtes en parallèle, toutes les pages, jamais une par BC ; relu au retour sur l'onglet), téléchargements protégés, corps de correction.
- `Justificatifs.tsx`, `FicheFacture.tsx`, `SaisieFacture.tsx`, `DeclarationBande.tsx`, `Dossier.tsx`, `ImportAchats.tsx`,
  `autorisations.css` (préfixe `ap-`). Rendu testé dans `autorisations.test.tsx`, avec axe.
- Serveur : `GET /apurement/synthese` donne aussi `sansBc`, la dernière déclaration du trimestre et son dernier dépôt ; `GET /apurement/plafonds`
  (nouveau). Gardes inchangées (`requireAuth`, `requireCabinet`, portée société, responsable pour valider, revoir, déposer).
- Supprimés avec l'ancienne interface : `ApurementPage`, `EntitySheet`, `DeclarationPanel`, `DocumentsPanel`, `ExistingDocumentPicker`,
  `ImportPanel`, `ProfilePanel`, `RemindersPanel`, `StockLinkPanel`, `RecordHistory`, `ApurementSelect`, `apurement.css` et leurs tests.

## Présentation du 31/12/2026 (maquette validée)

Cette section remplace la présentation en chemises décrite plus haut ; les règles, les contrôles et les gestes du serveur ne changent pas.

- Liste d'une société : carte d'en-tête (société, Dossier, Importer des achats, Ajouter une facture), puis une carte avec la période, la
  recherche, la ligne de la déclaration et une ligne par facture (« à affecter » d'abord).
- Une facture s'ouvre en carte par-dessus la liste : un point à régler à la fois, les faits, puis Modifier, Stock, Historique,
  Justificatifs et le BC.
- Saisie, modification et dossier ont leur écran ; l'écran ouvert est dans l'adresse (`facture`, `saisie`, `dossier`, `ouvert`) et la flèche
  du haut y revient.
- Retirés de la liste : les compteurs filtrants, la colonne hors taxes, les chemises d'autorisation avec la jauge du plafond (visible dans
  Dossier → Autorisations) et le raccourci « Facture suivante sur BC ».
