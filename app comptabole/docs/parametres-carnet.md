# Paramètres : « le carnet »

Choisi le 2026-12-11 (prototype `prototypes/za-parametres.html`, direction 2), posé sur la table de l'accueil.

`/parametres` (administrateur et responsable des collaborateurs) : `src/pages/parametres/carnet/CarnetPage.tsx`. AppLayout ne pose pas la barre du casier (`PAGES_TABLE`).

Simplifié le 2026-12-29 : l'index à gauche est remplacé par des onglets nommés et une ligne par réglage.

## Principe

- **Des onglets** : Mon compte, Administrateurs, Sauvegarde, Paie (qui mène à `/paie/parametres`). L'onglet est dans l'adresse (`?sujet=`) ; les anciennes valeurs (`profil`, `connexion`, `double-authentification`, `donnees`, `zone-sensible`) mènent à l'onglet et à la ligne correspondants.
- **Une ligne par réglage** (`Ligne.tsx`) : son nom, sa valeur actuelle, un seul bouton. Le formulaire s'ouvre dessous, un seul à la fois.
- **La page se verrouille** quand une information ne sera montrée qu'une fois (codes de secours, mot de passe provisoire) : les autres onglets et lignes sont désactivés.
- Le responsable des collaborateurs n'a que « Mon compte » (identifiant en lecture seule, mot de passe) et « Paie ».

## Onglets

- **Mon compte** : nom et fonction ; identifiant ; mot de passe (actuel, nouveau, confirmation, générer, force) ; code sur téléphone, c'est-à-dire la double authentification (« À faire » quand elle est inactive ou qu'il reste 3 codes de secours ou moins). L'identifiant et le mot de passe se changent séparément.
- **Administrateurs** : la liste avec ses repères ; réinitialiser le mot de passe, désactiver ou réactiver, appareils connectés, chaque geste confirmé par votre mot de passe.
- **Sauvegarde** : sauvegarder, restaurer (confirmée sur place), et « Tout effacer », replié, qui demande toujours de taper « RÉINITIALISER ». Restaurer et effacer sont fermés quand le serveur n'autorise pas les modifications.

Les autorisations restent celles du serveur (`requireAdmin`, mot de passe actuel sur les gestes sensibles) ; l'écran ne fait que les refléter.

## Code

- `CarnetPage.tsx` : onglets, lignes de « Mon compte », verrou, lectures de la page.
- `Ligne.tsx` : une ligne de réglage.
- `compte.tsx` : `Profil`, `Identifiant`, `MotDePasse`, `DoubleAuth`, `ChampMotDePasse`.
- `cabinet.tsx` : `Administrateurs`, `Sauvegarde`.
- `carnet.css` : préfixe `pm-`, sur les jetons de la table (`.ef`).
- `carnet.test.tsx` : parcours d'activation, création d'un administrateur, gestes sous la ligne, effacement, vue du responsable, accessibilité (axe).
- Visite guidée : `parametres` (version 3) dans `src/components/tour/tourRegistry.ts`.
