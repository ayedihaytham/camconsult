# Journal : « la main courante »

Choisi le 2026-12-14 (prototype `prototypes/zi-journal.html`, direction 1), posé sur la table de l'accueil. Réservé aux administrateurs (route et API inchangées).

## Page

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/journal` | `src/pages/journal/JournalMainCourante.tsx` | Les gestes enregistrés par le serveur (les 500 plus récents). |

## La main courante

- Les jours du plus récent au plus ancien (« Aujourd'hui… », « Hier… »), un geste par ligne : heure, cachet de l'auteur, action, libellé, sujet.
- **Gestes sensibles** (accès, suppressions, réinitialisations, double authentification retirée, compte désactivé) : liseré rouge et bouclier, annoncés aux lecteurs d'écran.
- **En-tête** : « gestes aujourd'hui » et « accès, suppressions et réinitialisations » sont des filtres ; les personnes actives du jour suivent.
- Les connexions et déconnexions sont masquées tant qu'on ne choisit pas « Avec ». Recherche sans accents sur la personne, le libellé, l'action et le sujet.
- Lecture impossible : « Relire le journal ».

## Code

- `src/lib/journalMainCourante.ts` : sensible, filtres, compteurs, jours, noms des jours. Tests : `journalMainCourante.test.ts`.
- `src/pages/journal/journal.css` : préfixe `jo-`.
- Store inchangé : `src/store/journal.ts`.
- Rendu testé dans `journal.test.tsx`, avec axe.

## Présentation du 31/12/2026

Cette section remplace la présentation et la lecture décrites plus haut là où elles diffèrent.

- `GET /api/journal/mois` liste les mois ; `GET /api/journal?mois=AAAA-MM` renvoie tous les gestes du mois (fuseau Africa/Tunis).
  Sans paramètre, les 500 plus récents, pour le tableau de bord. Lecture seule, administrateurs.
- Carte d'en-tête (recherche seule : l'export Excel et l'impression sont retirés à la demande du 31/12/2026), onglets (tous, aujourd'hui, sensibles), connexions, puis mois, personne et module.
- 50 gestes d'abord, « Afficher la suite » ensuite.
- Les codes internes écrits dans les libellés sont traduits à la lecture (le journal ne se réécrit pas).
