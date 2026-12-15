# Fichier de déclaration trimestrielle CNSS (« DS »)

Format reconstitué à partir des fichiers produits par DSPaye (trois fichiers de 2020 à 2023, 6 à 78 lignes). Seule la **structure** a été relevée : positions, longueurs, nature des caractères. Aucune valeur n'a été copiée. La spécification officielle de la CNSS reste à obtenir pour confirmer chaque zone (voir [points-a-valider.md](./points-a-valider.md)).

## Nom du fichier

```text
Ds<matricule employeur : 8><clé : 2><code exploitation : 4>.<trimestre : 1><année : 4>
```

Exemple fictif : `Ds12345678990000.12027` pour le 1er trimestre 2027.

## Lignes

- Une ligne par salarié, **122 caractères exactement**, sans ligne d'en-tête ni de total.
- Lignes séparées par CR LF, **sans** fin de ligne après la dernière ; caractères ASCII seulement (aucun accent).
- Les salariés sont rangés par pages de **12 lignes** : la ligne 13 ouvre la page 002 à la ligne 01.

| Position (1re = 1) | Longueur | Zone | Format | Constat |
| --- | --- | --- | --- | --- |
| 1-8 | 8 | Matricule employeur | chiffres | identique au nom du fichier, même sur toutes les lignes |
| 9-10 | 2 | Clé du matricule employeur | chiffres | identique sur toutes les lignes |
| 11-14 | 4 | Code d'exploitation | chiffres | identique sur toutes les lignes |
| 15 | 1 | Trimestre | 1 à 4 | identique à l'extension |
| 16-19 | 4 | Année | AAAA | identique à l'extension |
| 20-22 | 3 | N° de page | 001, 002… | croissant |
| 23-24 | 2 | N° de ligne dans la page | 01 à 12 | croissant |
| 25-32 | 8 | Matricule CNSS du salarié | chiffres | |
| 33-34 | 2 | Clé du matricule salarié | chiffres | |
| 35-94 | 60 | Nom et prénom | lettres majuscules, complété par des espaces | |
| 95-102 | 8 | N° de CIN | chiffres | |
| 103-112 | 10 | Salaire brut du trimestre | millimes, complété par des zéros à gauche | |
| 113-122 | 10 | Réservé | espaces | toujours vide |

## À l'implémentation

- Refuser la génération si un salarié n'a pas de matricule CNSS ou de CIN, au lieu d'écrire des zéros.
- Couper le nom à 60 caractères, sans accents (vérifier la règle exacte auprès de la CNSS).
- Contrôler que le total des salaires du fichier égale le total de l'état trimestriel imprimé.
- Échéance : dans les 15 jours qui suivent le trimestre (formulaire CNSS I16).
