# Règles légales de la paie tunisienne

Inventaire des valeurs légales relevées par paytn (paquets « TN-NATIONAL 2026.1 » et « 2027.1 ») et vérifiées le 15/12/2026 sur des sources secondaires (guides de paie, commentaires des lois de finances, formulaire CNSS I16, avis DGI). **Aucun texte du JORT n'a été lu directement** : la colonne « Certitude » le rappelle.

Colonne « lib/paie » : état dans `app comptabole/src/lib/paie/baremes.ts`, le moteur de la Simulation de paie.

- ✅ : valeur présente et conforme ;
- ➖ : valeur absente du moteur ;
- ⚠️ : valeur présente mais différente ou incomplète.

## Cotisations sociales (assiette : salaire brut)

| Règle | Valeur | Période | Base légale | Certitude | lib/paie |
| --- | --- | --- | --- | --- | --- |
| CNSS salarié (hors fonds) | 9,18 % | depuis 2025 | Décret 74-499 modifié | moyenne | ✅ inclus dans 9,68 % |
| CNSS employeur (hors fonds et accident du travail) | 16,57 % | depuis 2025 | Décret 74-499 modifié | moyenne | ✅ inclus dans 17,07 % |
| Fonds d'assurance perte d'emploi, salarié | 0,5 % | depuis le 01/01/2025 | Loi 2024-48 (LF 2025), art. 17 | à confirmer (date d'exigibilité) | ✅ compris dans la ligne « CNSS 9,68 % » du bulletin, comme sur les bulletins et l'état récapitulatif de la CNSS (décision du 15/12/2026) ; une ligne à part s'affiche seulement si l'administrateur saisit son taux dans Paramètres › Paie |
| Fonds d'assurance perte d'emploi, employeur | 0,5 % | depuis le 01/01/2025 | Loi 2024-48, art. 17 | à confirmer | ✅ idem (dans 17,07 %) |
| Accident du travail, employeur | taux propre à l'entreprise (0,4 % à 4 % selon l'activité) | — | — | à saisir par société | ➖ |
| CNRPS (secteur public) | 10 % / 12 % | — | Loi 85-12 | à confirmer | ➖ (hors périmètre du cabinet) |

## Impôt sur le revenu (IRPP)

| Règle | Valeur | Période | Base légale | Certitude | lib/paie |
| --- | --- | --- | --- | --- | --- |
| Barème annuel | 0 % ≤ 5 000 ; 15 % ≤ 10 000 ; 25 % ≤ 20 000 ; 30 % ≤ 30 000 ; 33 % ≤ 40 000 ; 36 % ≤ 50 000 ; 38 % ≤ 70 000 ; 40 % au-delà | depuis 2025, inchangé en 2026 et annoncé inchangé en 2027 | Loi 2024-48, art. 36 ; Code IRPP/IS art. 44 | moyenne | ✅ |
| Frais professionnels | 10 %, plafond 2 000 DT | depuis 2017 | Code IRPP/IS art. 26 | moyenne | ✅ |
| Chef de famille | 300 DT | depuis 2019 | Code IRPP/IS art. 40 I | moyenne | ✅ |
| Enfant à charge | 100 DT, 4 enfants au plus | depuis 2019 | Code IRPP/IS art. 40 II | moyenne | ✅ |
| Enfant étudiant sans bourse | 1 000 DT | — | Code IRPP/IS art. 40 | moyenne (sources concordantes) | ➖ |
| Enfant handicapé | 750, 1 000 ou 2 000 DT selon les sources | — | Code IRPP/IS art. 40 | à confirmer | ➖ |
| Parent à charge | 450 DT (loi 2019-78) ou 5 % plafonné à 150 DT (Code 2018) | — | contradiction | à confirmer | ➖ |

## Contribution sociale de solidarité (CSS)

| Règle | Valeur | Période | Base légale | Certitude | lib/paie |
| --- | --- | --- | --- | --- | --- |
| Taux | 1 % | 2022 | Loi 2017-66, art. 53 | moyenne | ✅ |
| Taux | 0,5 % du revenu imposable | 2023 à 2026 | Loi 2025-17 (LF 2026), art. 87 | moyenne | ✅ |
| Taux | 1 % | à partir de 2027 | fin du régime provisoire (LF 2027 à vérifier au JORT) | à confirmer | ✅ barème 2027 |
| Exonération | revenu imposable annuel ≤ 5 000 DT | depuis 2023 | idem | moyenne | ✅ |

## Charges patronales déclarées avec la déclaration mensuelle

| Règle | Valeur | Période | Base légale | Certitude | lib/paie |
| --- | --- | --- | --- | --- | --- |
| TFP, industries manufacturières | 1 % du brut | — | texte non lu | à confirmer | ➖ |
| TFP, autres secteurs | 2 % du brut | — | texte non lu | à confirmer | ➖ |
| FOPROLOS | 1 % du brut | — | texte non lu | à confirmer | ➖ |
| Entreprises totalement exportatrices | TFP et FOPROLOS à zéro | — | régime dédié | à confirmer | ➖ |

## Salaire minimum et heures

| Règle | Valeur | Période | Base légale | Certitude | lib/paie |
| --- | --- | --- | --- | --- | --- |
| SMIG 48 h, horaire | 2,540 DT (528,320 DT/mois) | 2025 | Décret SMIG 2025 | moyenne | ➖ |
| SMIG 48 h, horaire | 2,667 DT (554,736 DT/mois), rétroactif au 01/01 | 2026 | Décret 2026-67 du 30/04/2026 | moyenne | ➖ |
| SMIG 48 h, horaire | 2,800 DT (582,400 DT/mois) | 2027 | Décret 2026-67 | à confirmer | ➖ |
| SMIG 48 h, horaire | 2,940 DT (611,520 DT/mois) | 2028 | Décret 2026-67 | à confirmer | ➖ |
| SMIG 40 h, mensuel | 470,251 DT | 2026 | Décret 2026-67 | moyenne | ➖ |
| Heures mensuelles | 208 h (48 h) ; 173,333 h (40 h) | — | convention de calcul | à confirmer | ➖ |
| Heures supplémentaires | +25 % jour, +50 % nuit, +100 % dimanche ; plafond 20 h « par période » | — | Code du travail (article à identifier) | à confirmer | ➖ |
| Avantage repas exonéré | 3 × SMIG horaire par repas ; avantages exclus plafonnés à 5 % | depuis 2003 | Décret 2003-1098 modifié | à confirmer | ➖ |
| Quotité saisissable | 20 % | — | Code de procédure civile (article à identifier) | à confirmer | ➖ |

## Échéances

| Obligation | Échéance | Source |
| --- | --- | --- |
| Déclaration CNSS trimestrielle et paiement | dans les 15 jours suivant le trimestre (15/01, 15/04, 15/07, 15/10) | formulaire CNSS I16 |
| Déclaration mensuelle (retenue sur salaires, CSS, TFP, FOPROLOS) | le 15, le 20 ou le 28 du mois suivant selon le contribuable | calendrier fiscal |
| Certificats de retenue (TEJ) | fin du mois suivant le paiement ; amende de 30 % de la retenue, 50 DT minimum par certificat | DGI, plateforme TEJ |
| Déclaration annuelle de l'employeur | via TEJ uniquement, au plus tard le 30 avril | avis DGI |

## Règle de tenue

Une valeur légale ne se modifie jamais en place : une correction crée une nouvelle valeur avec sa date d'effet, pour que la paie d'un mois passé se recalcule avec les règles de l'époque. C'est déjà le principe de `baremeApplicable(mois)` dans `lib/paie`.
