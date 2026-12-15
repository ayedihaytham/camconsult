# Paie — ce qui a été repris du dossier « gestion de paye »

Le dossier `gestion de paye/` (hors dépôt) réunissait deux sources :

- **paytn** : la conception d'un logiciel de paie autonome (cahier des charges, moteur de calcul, schéma, interface de démonstration).
- **DSPaye** (Datasoft) : le logiciel de paie WinDev que le cabinet utilisait, dont on garde les textes de référence.

L'application ne reprend **aucun code ni aucun écran** de ces deux logiciels. Elle n'en garde que le savoir utile à sa propre paie, dans ce dossier :

| Fichier | Contenu | Source |
| --- | --- | --- |
| [regles-legales.md](./regles-legales.md) | Valeurs légales datées (CNSS, fonds perte d'emploi, IRPP, CSS, TFP, FOPROLOS, SMIG…), base légale, degré de certitude, état dans `lib/paie` | paytn (paquets de règles 2026.1 et 2027.1) et vérification du 15/12/2026 |
| [points-a-valider.md](./points-a-valider.md) | Questions à trancher par l'expert-comptable avant de calculer de vrais bulletins | Dossier expert-comptable de paytn, ramené au périmètre du cabinet |
| [format-cnss-ds.md](./format-cnss-ds.md) | Format du fichier de déclaration trimestrielle CNSS (lignes de 122 caractères) | Fichiers produits par DSPaye, analysés sans en extraire de donnée |
| [cas-reference.json](./cas-reference.json) | 36 bulletins fictifs calculés au millime (SMIG, cadres, enfants, heures supplémentaires, entrée/sortie en cours de mois…) | Moteur de référence de paytn (étape C) ; aucune personne réelle |
| [references/](./references/) | 38 textes de référence en PDF : conventions collectives sectorielles (22), Code du travail (3), notes communes et exonérations IRPP (8), SMIG, taux d'accident du travail, tickets-restaurant, exonération CNSS (4), modèle de contrat de travail en arabe (1) | Dossier DSPaye ; les états imprimés contenant des données de salariés n'ont pas été repris |

## Périmètre visé pour la paie de l'application

Tout ce dont un cabinet comptable a besoin pour tenir la paie de ses sociétés clientes :

1. **Paramètres de paie** datés et corrigeables par l'administrateur (aujourd'hui figés dans `app comptabole/src/lib/paie/baremes.ts`).
2. **Salariés et contrats** par société cliente.
3. **Variables du mois** (heures supplémentaires, absences, primes, avances).
4. **Calcul et bulletin A5**, clôture du mois.
5. **Journal de paie** et écriture comptable.
6. **Récapitulatif de la déclaration mensuelle** (retenue sur salaires, CSS, TFP, FOPROLOS).
7. **Ordre de virement** des salaires.
8. **Déclaration CNSS trimestrielle** (état + fichier, voir [format-cnss-ds.md](./format-cnss-ds.md)).
9. **Congés** et **prêts**.
10. **Déclaration annuelle de l'employeur** et certificats au format TEJ.

### État dans l'application (module « Paie », `/paie`)

| Fonction | Où | État |
| --- | --- | --- |
| Paramètres légaux corrigeables (admin, datés, sourcés, journalisés) | `/paie/parametres`, table `paie_parametres`, `appliquerCorrections` | Fait ; la Simulation de paie les applique aussi |
| Salariés, paramètres employeur (CNSS, AT, TFP, FOPROLOS, échéance) | fiches dans la paie de la société | Fait |
| Variables du mois, calcul, contrôle (SMIG, CNSS/CIN, variation du net) | `/paie/:societe?mois=`, `lib/paie/bulletin.ts`, `lib/paie/mois.ts` | Fait |
| Parcours du mois en 5 étapes, une page chacune (variables, calcul, contrôle, clôture, déclaration) avec « Retour / Continuer » ; une étape n'est cochée que si celles d'avant le sont | `/paie/:societe/{variables,calcul,controle,cloture,declaration}?mois=`, `pages/paie/Parcours.tsx`, `pages/paie/VuesEtapes.tsx` | Fait (maquettes validées le 15/12/2026) ; la page du mois reste l'accueil |
| Clôture : bulletins figés, jamais recalculés ; réouverture par l'admin | `paie_mois`, `paie_bulletins` | Fait |
| Bulletin A5 (seul ou 2 par A4), ordre de virement, journal et livre de paie (PDF, Excel) | `lib/paie/pdf.ts` | Fait |
| Déclaration mensuelle, CNSS trimestrielle (état PDF + fichier DS), suivi des dépôts | `/paie/:societe/declarations`, `lib/paie/declarations.ts` | Fait |
| Déclaration annuelle : récapitulatif et certificats de retenue (PDF) | idem | Fait ; **le fichier XML TEJ n'est pas produit** (format officiel de la DGI à intégrer) |
| Compte de société : le responsable saisit, le cabinet valide | « Ma paie » : « Préparer la paie » (fiches, variables des mois ouverts) pour le responsable ; bulletins et documents des mois clôturés **et mis à disposition**, en lecture, pour le responsable et le délégué | Fait (décision du 15/12/2026) |
| Congés (solde, acquisition) et prêts (échéancier) | — | Seuls les congés pris et les avances du mois sont saisis |
| Majorations d'heures supplémentaires | — | Montant saisi ; calcul automatique en attente (points-a-valider.md) |

Non repris de paytn : le multilingue, le portail salarié, la pointeuse, l'accès multi-cabinets, ses rôles, ses tarifs et ses données de démonstration.

## Contraintes

- Chaque point ci-dessus demande de nouvelles tables : le schéma passe par `main` (test) puis la production, jamais par la branche `application`.
- Un seul moteur : `lib/paie`, déjà utilisé par la Simulation de paie (voir [../simulation-paie.md](../simulation-paie.md)).
- Les dossiers clients de DSPaye ne sont pas repris : seuls les textes de loi et les règles de calcul comptent.
- Les PDF de `references/` sont hors de l'image Docker (le contexte de construction est `app comptabole/`).
