# Conversions : « l'établi »

Choisi le 2026-12-11 (prototype `prototypes/z-conversions.html`, direction 1), posé sur la table de l'accueil.

`/conversions` : `src/pages/conversions/etabli/EtabliPage.tsx`. AppLayout ne pose pas la barre du casier (`PAGES_TABLE`).

## Principe

- **Un seul dépôt.** Le sens se déduit du fichier : un PDF devient un classeur Excel, un classeur (.xlsx, .xls) devient un PDF.
  On peut déposer les deux à la fois ; un autre format est laissé de côté avec un message. 20 fichiers au plus par dépôt.
- **Une fiche par fichier.** Sa tête dit le nom, la taille, ce qu'il devient et l'état de la lecture.
  La première fiche lue s'ouvre **sur place** : les téléchargements à côté du nom (sous le nom sur téléphone), le contrôle, les réglages repliés, puis l'aperçu. Une fiche en erreur s'ouvre sur la cause et la marche à suivre.
- **Tout est local** : aucun fichier n'est envoyé au serveur.

## Réglages

Les réglages tiennent sur une ligne qui les résume ; « Modifier les réglages » les ouvre (maquette du 29/12/2026).
Chaque réglage est une question et ses réponses (`Reglage`, boutons `aria-pressed`), la réponse choisie expliquée dessous. Il n'y a pas d'interrupteur.
Les réglages valent pour tous les fichiers du même sens.

- PDF vers Excel : ce qui passe (les tableaux, tout le document), les pages (une feuille chacune, toutes dans une feuille), les montants (des nombres, tels qu'imprimés), la présentation (celle du cabinet, aucune), le compte des écritures.
- Classeur vers PDF : ce qui passe (les tableaux, les feuilles entières), les tableaux gardés (cases à cocher), la présentation si on le veut en Excel.

## Le PDF d'un relevé

La logique de l'ancien écran est gardée telle quelle :

- lecture par reconnaissance de caractères d'un PDF sans texte ;
- relecture des colonnes de montants quand les totaux du relevé ne tombent pas juste ;
- contrôle du relevé (feuille « Contrôle ») ;
- « Non vérifiable » quand rien n'est imprimé à comparer ;
- fichier d'écritures du compte de banque.

« Colonnes mal rangées ? » ouvre l'assistant des colonnes **dans la fiche** (`Colonnes.tsx`), avec un menu par colonne. Le choix est retenu pour le prochain relevé de même forme.

## Téléchargements

- Dans la fiche : le format naturel en bouton principal (l'Excel pour un PDF, le PDF pour un classeur). Le menu « Autres formats » donne le PDF du cabinet, le texte brut et les écritures, ou l'Excel et le texte.
- En tête, dès deux fichiers prêts : « Tout télécharger », chacun dans son format, ou tout en texte brut.

## Code

- `useConversions.ts` : fichiers, lecture, réglages, téléchargements (aucune requête).
- `Fiches.tsx` : fiche, corps PDF, corps classeur, aperçu PDF.
- `pieces.tsx` : `Reglage`, `ChoixFeuille`, `ApercuFeuille`, `ChoixVue`.
- `etabli.css` : préfixe `cv-`.
- Tests : `etabli.test.tsx`, avec axe.
- `src/pages/conversions/useIdentiteCabinet.ts` reste partagé : le stock et la structuration l'utilisent.
