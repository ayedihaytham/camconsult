# États financiers : « la clôture, du compte au poste »

Choisie le 2026-12-11 (prototype `prototypes/x-etats.jsx`, direction 4) et intégrée sur la table à cartes. Aucun composant de
l'ancien écran (`LedgerSheet`, `FinancialTable`, `PageHeaderBar`, dialogues shadcn) n'est réutilisé.

## Écrans et routes

| Route | Écran | Fichier |
| --- | --- | --- |
| `/etats-financiers` | Les dossiers en chemises, par statut, avec recherche | `src/pages/etatsFinanciers/cloture/SocietesEtats.tsx` |
| `/etats-financiers/:societeId[/:balanceId]` | La clôture d'un exercice (le plus récent si aucun n'est choisi) | `cloture/CloturePage.tsx` |
| `/etats-financiers/:societeId/imprimer[/:section]?balance=` | La liasse à imprimer | `cloture/LiassePage.tsx` |
| `/grille-affectat` (admin) | Grille AFFECTAT | `cloture/GrillePage.tsx` |

Accès : administrateur et responsable des collaborateurs (`RequireEquipeManager`) ; un collaborateur reçoit 403. La grille AFFECTAT (page et modifications) est réservée à l'administrateur (31/12/2026) ; le responsable n'en lit que les codes, nécessaires au calcul des états.

## La clôture d'un exercice

En-tête : exercices (puces), puis un bouton par action, sans menu (Classeur en Excel, Classeur en PDF, Imprimer la liasse, Supprimer l'exercice). Trois chiffres clés
comparés à N-1. Puis cinq étapes, la première non faite ouverte ; chaque étape s'ouvre **sur place** (l'en-tête cliqué ne bouge
pas à l'écran) :

1. **Importer la balance** : dépôt Excel/CSV, ajout ou modification d'une ligne (le code AFFECTAT se saisit, sans propositions), recherche d'un compte, pages de 10 lignes (8 sur téléphone), suppression annulable depuis le toast.
2. **Affecter les comptes** : les comptes sans poste avec un menu de codes (le code suggéré d'abord), puis l'état choisi ;
   cliquer une ligne de poste montre ses comptes.
3. **Compléter les annexes** : intercalaires Registre, Variation, Notes, TDRF, Flux ; TDRF et Flux restent « à faire » tant
   que leurs paramètres ou leur financement ne sont pas enregistrés.
4. **Contrôler** : équilibre, comptes affectés, actif = passif, résultat, impôt, trésorerie ; chaque écart dit sa cause et
   mène à l'étape qui le corrige.
5. **Imprimer la liasse** : jamais « fait », il n'existe pas d'état « clos » côté serveur. Sur la page de la liasse, seules les parties facultatives (Synthèse AFFECTAT, Contrôles) se choisissent ; les obligatoires sont toujours incluses.

Quand les quatre premières sont faites, l'exercice est « prêt » : un bandeau l'annonce et **les états** (États, Analyses,
Annexes) passent devant les étapes ; la feuille choisie s'ouvre juste sous sa rangée.

## Règles et données

- Modèle pur : `src/lib/etatsFinanciers/cloture.ts` (formats, poste d'une ligne, contrôles, annexes, étapes), testé dans
  `cloture.test.ts`. Les calculs restent dans les bibliothèques existantes (`postes`, `flux`, `tdrf`, `immobilisations`,
  `immobilisationsRegistre`, `controle`).
- Chargement : `cloture/useCloture.ts`, une requête par domaine (aucune par ligne ni par exercice).
- Saisies sur place : les montants s'enregistrent en sortant du champ (`ChampMontant`), Échap annule.
- Comportements repris de l'ancien écran : sans financement saisi, les emprunts déduits de la balance s'enregistrent une fois ;
  sans paramètres TDRF, le chiffre d'affaires lu dans la balance s'enregistre une fois (taux 15 % / 10 % si export, sinon
  20 %) ; une masse hors registre reçoit une fois les mouvements déduits de la balance. Rien de cela en lecture seule.
- Les taux du TDRF sont saisis en % et enregistrés en fraction.
- Cartes de saisie (`cloture/saisies.tsx`) : ligne, import de balance, exercice, bien, cession, import de biens ;
  confirmations par `Confirmer` (`cloture/pieces.tsx`).
- Exports : `cloture/exports.ts` sur `src/lib/etatsFinanciers/exportClasseur.ts`.

## Styles

`cloture/cloture.css`, préfixes `ef-`, `efq-`, `efu-`, `ef2-` à `ef6-`. Les jetons sont ceux de la table (`--tt-*`, `--cs-*`)
et les couleurs d'état sémantiques (`--destructive`, `--success`, `--info`, `--warning`) : les quatre palettes restent lisibles.
Sur téléphone, la balance, les flux, la variation des immobilisations et le TDRF s'affichent en cartes (`ef8-*`), sans défilement horizontal.

## Registre des immobilisations (2026-12-20)

Repris à l'identique d'app comptobole (`ImmobilisationsRegistrePage`) : par bien, valeurs brutes (ouverture, acquisitions, cessions,
clôture), amortissements (ouverture, dotations, cessions, clôture) et VNC ; une ligne par catégorie, un sous-total par catégorie et un
total général. Les gestes d'un bien (modifier, céder ou annuler la cession, supprimer) sont dans un menu « ⋯ ».
