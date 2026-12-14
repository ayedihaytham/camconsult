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
- Export Excel, CSV ou impression de ce qui est affiché. Lecture impossible : « Relire le journal ».

## Code

- `src/lib/journalMainCourante.ts` : sensible, filtres, compteurs, jours, noms des jours. Tests : `journalMainCourante.test.ts`.
- `src/pages/journal/journal.css` : préfixe `jo-`.
- Store inchangé : `src/store/journal.ts`.
- Rendu testé dans `journal.test.tsx`, avec axe.
