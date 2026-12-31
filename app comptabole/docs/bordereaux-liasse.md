# Bordereaux : « la liasse »

Choisi le 2026-12-14 (prototype `prototypes/zh-bordereaux.html`, direction 1), posé sur la table de l'accueil. Réservé aux administrateurs (route et API inchangées).

## Page

| Adresse | Composant | Rôle |
| --- | --- | --- |
| `/bordereaux` | `src/pages/bordereaux/liasse/BordereauxLiasse.tsx` | Les bordereaux du cabinet portés à la banque. |

## La liasse

- **Un bordereau par ligne**, rangé sous son mois d'opération (le plus récent d'abord ; ceux sans date à la fin) :
  date, n°, type et premiers tiers, compte (411 ou 401), total, tampon.
- Le **tampon** dit « Pointé », « À pointer » ou « À pointer, n j » (rouge au-delà de 30 jours). Cliqué, il pointe ou dépointe ; le message propose « Annuler ».
- Cliquer le n° ouvre **sur place** la feuille de remise (`Feuille.tsx`) : en-tête, lignes (n° de chèque, d'effet ou référence selon le type, tiers, montant, facture, remarque), total, note.
  Dessous : pointer, modifier (la même feuille devient saisie), supprimer (confirmation avec le nombre de lignes et le montant).
- **Nouveau bordereau** ouvre une feuille vierge en haut de la liasse. Entrée sur le dernier montant ajoute une ligne ; un montant illisible bloque l'enregistrement et dit à quelle ligne.
- **En-tête** : « à pointer » est un filtre ; le montant pas encore vu en banque et les bordereaux en retard de pointage suivent.
  Outils : recherche (n°, tiers, chèque, facture, remarque), type, volet. Excel reprend ce qui est affiché, une feuille par type.

## Code

- `src/lib/bordereauxLiasse.ts` : total, retard de pointage, filtres, compteurs, mois. Tests : `bordereauxLiasse.test.ts`.
- `src/pages/bordereaux/liasse/` : `Feuille.tsx` (lecture et saisie), `exportBordereaux.ts`, `liasse.css` (préfixe `bo-`).
- Store inchangé : `src/store/bordereaux.ts` (avec ses données fictives désactivées).
- Rendu testé dans `liasse.test.tsx`, avec axe.

## Présentation du 31/12/2026

Cette section remplace la présentation décrite plus haut là où elles diffèrent.

- Une carte d'en-tête : titre, montant à pointer, recherche, Excel, « Nouveau bordereau ».
- Les types sont des onglets avec leur total et leur nombre ; dessous, le pointage (à pointer, plus de 30 jours), le volet et le
  **choix du mois**. Le mois choisi limite la liste, les totaux, le montant à pointer et l'export Excel.
- Une ligne par bordereau, avec « Pointer / Dépointer » et « Ouvrir / Fermer » ; le retard est en orange, le rouge reste à la suppression.
- La saisie est un écran à part (`/bordereaux?saisie=nouveau` ou l'identifiant du bordereau) : la flèche du haut ramène à la liste.
- Un n° déjà pris affiche « Ce numéro existe déjà. » sans bloquer.
- Effacer la date d'opération l'enregistre vide.
