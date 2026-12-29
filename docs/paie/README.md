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
4. **Calcul et bulletin A4**, clôture du mois.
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
| Bulletin A4 portrait (un par page), ordre de virement, journal et livre de paie (PDF, Excel) | `lib/paie/pdf.ts` | Fait |
| Déclaration mensuelle, CNSS trimestrielle (état PDF + fichier DS), suivi des dépôts | `/paie/:societe/declarations`, `lib/paie/declarations.ts` | Fait |
| Déclaration annuelle : récapitulatif et certificats de retenue (PDF) | idem | Fait ; **le fichier XML TEJ n'est pas produit** (format officiel de la DGI à intégrer) |
| Compte de société : le responsable ajoute les salariés, le cabinet fait le reste | « Ma paie » : la liste des salariés du mois et « + Salarié » pour le responsable (son seul droit d'écriture, décision du 18/12/2026 ; le serveur refuse le reste) ; bulletins et documents des mois clôturés **et mis à disposition**, en lecture, pour le responsable et le délégué. Seul l'administrateur rouvre un mois clôturé | Fait (décisions du 15/12 et du 18/12/2026) |
| Congés (solde, acquisition) et prêts (échéancier) | — | Seuls les congés pris et les avances du mois sont saisis |
| Majorations d'heures supplémentaires | — | Montant saisi ; calcul automatique en attente (points-a-valider.md) |

Non repris de paytn : le multilingue, le portail salarié, la pointeuse, l'accès multi-cabinets, ses rôles, ses tarifs et ses données de démonstration.

## Contraintes

- Chaque point ci-dessus demande de nouvelles tables : le schéma passe par `main` (test) puis la production, jamais par la branche `application`.
- Un seul moteur : `lib/paie`, déjà utilisé par la Simulation de paie (voir [../simulation-paie.md](../simulation-paie.md)).
- Les dossiers clients de DSPaye ne sont pas repris : seuls les textes de loi et les règles de calcul comptent.
- Les PDF de `references/` sont hors de l'image Docker (le contexte de construction est `app comptabole/`).

## Primes et indemnités (16/12/2026)

- **Catalogue du cabinet** (Paramètres › Paie, administrateur) : 14 indemnités individuelles et 9 indemnités de groupe, reprises des listes de DSPaye. Pour chaque prime, le cabinet règle le calcul (mensuel, ou par jour travaillé) et la soumission à la CNSS et à l'IRPP. Réglages de départ à confirmer : frais de déplacement et tickets restaurant hors CNSS et IRPP, panier soumis à la CNSS mais pas à l'IRPP. Table `paie_primes`. Toutes les primes sont mensuelles par défaut (décision du 16/12/2026, migration ponctuelle `primes_mensuelles`) ; le calcul par jour reste disponible au choix du cabinet. Toutes les primes mensuelles (catalogue, transport et prime fixe de la fiche) sont obligatoirement au prorata de la présence : montant × jours payés / jours du régime (`auProrata`). Un mois complet compte 26 jours au régime de 48 heures et 22 jours à 40 heures (`joursDuRegime`) ; l'en-tête du bulletin affiche ces jours sans déduire les absences. La prime du mois, les heures supplémentaires et le panier, saisis chaque mois, ne sont pas proratisés.
- **Primes de la société** (`/paie/:societeId/primes`, le cabinet seul depuis le 18/12/2026) : la société choisit ses primes (`paie_societe_primes`), crée ses groupes de salariés (`paie_groupes`) et fixe le montant de chaque prime de groupe par groupe (`paie_groupe_montants`).
- **Fiche du salarié** : son groupe (`paie_salaries.groupe_id`) lui apporte les montants du groupe ; ses indemnités individuelles (`paie_salarie_primes`) s'y ajoutent.
- **Bulletin** (`lib/paie/bulletin.ts`) : une ligne par prime. Soumise à la CNSS, elle entre dans le brut (non imposable : retirée de l'imposable, comme le panier) ; hors CNSS, elle ne compte ni dans le brut ni dans les charges et s'ajoute au net. Les mois clôturés gardent leurs bulletins figés.

## Complément de salaire et net convenu (16/12/2026)

- Fiche du salarié : champ facultatif « Net mensuel convenu » (`paie_salaries.net_convenu`, millimes). Vide : le net découle de la base, comme avant.
- Rempli : le bulletin est calculé normalement (base, transport, primes, heures supplémentaires), puis une ligne « Complément de salaire »
  (soumise à la CNSS et à l'IRPP) est cherchée par dichotomie pour que le net atteigne le net convenu du mois (`calculerBulletin`, `app comptabole/src/lib/paie/bulletin.ts`).
- Absences : le net convenu suit les jours travaillés (net convenu × jours / 26, entier pour un mois complet).
- Absences : les jours payés sont les jours travaillés saisis, plafonnés à 26 moins les absences (`joursPayes`) ; saisir des absences dans les variables retire aussi ces jours de la colonne « Jours travaillés ».
- L'avance est retirée après le net convenu : net à payer = net convenu du mois − avance.
- Si le net sans complément dépasse déjà le net convenu, le complément est à 0 et l'étape Contrôle signale le salarié (point « complement », à confirmer).
- Les points du contrôle (SMIG, écarts, complément, n° CNSS ou CIN manquants) sont des remarques : ils ne bloquent pas la clôture (décision du 18/12/2026). Les écrans de la paie n'affichent plus de cartes d'explication du calcul (« Comment l'impôt est calculé », « Règles appliquées », « Dans cette étape »).
- Le net convenu est figé avec la fiche à la clôture du mois.

## Modèle de bulletin (17/12/2026)

- Maquette validée « 5 · Modèle de bulletin » : colonnes N°, Libellé, Nombre, Taux, Valeur, Déduction ; jours de présence (jours payés × salaire de base / jours du régime), complément de salaire juste sous le salaire, primes, puis Total, Brut (CNSS), CNSS, Brut (IRPP), Imposable, IRPP, CSS, Net ; net à payer dans un encart ; cases de signature employeur et employé.
- Une prime mensuelle au prorata porte le nombre de jours payés et le montant mensuel ÷ jours du régime en taux.
- Le modèle (`src/lib/paie/modeleBulletin.ts`) est partagé par la feuille à l'écran (`FeuilleBulletin`, tableau sur ordinateur, liste sur mobile) et le PDF A4 portrait (`lib/paie/pdf.ts`) ; le calcul du bulletin n'en dépend pas.

## Entrée et sortie en cours de mois, clôture (29/12/2026)

- Jours proposés à un salarié entré ou sorti dans le mois (`joursPresence`, `lib/paie/mois.ts`) : ses jours ouvrables de présence (lundi au samedi à 48 h, au vendredi à 40 h) ramenés au mois complet du régime (26 ou 22). La valeur se corrige dans les variables ; le Contrôle signale des jours payés au-delà de la présence. Diviseur à valider (points-a-valider.md, point 11).
- La clôture attend les variables de tous les salariés du mois, sur la page du mois comme à l'étape Clôture. Les remarques du contrôle ne la bloquent toujours pas.
