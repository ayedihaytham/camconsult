# Paramètres : « le carnet »

Choisi le 2026-12-11 (prototype `prototypes/za-parametres.html`, direction 2), posé sur la table de l'accueil.

`/parametres` (administrateurs seulement) : `src/pages/parametres/carnet/CarnetPage.tsx`. AppLayout ne pose pas la barre du casier (`PAGES_TABLE`).

## Principe

- **Un index, une page.** À gauche, l'index des sujets ; à droite, la page du sujet ouvert. Le sujet est dans l'adresse (`?sujet=`), le retour du navigateur le suit.
- L'index sépare **« Votre compte »** (profil, connexion, double authentification) et **« Le cabinet »** (administrateurs, données). La **zone sensible** est rangée à part, en bas.
- Chaque entrée porte un résumé lu sur le serveur une seule fois pour la page : état de la double authentification (« À faire » quand elle est inactive), nombre d'administrateurs actifs, volume des données.
- **Tout se fait sur place.** Les formulaires, confirmations et étapes s'ouvrent dans la page ou sous la ligne concernée, jamais dans une fenêtre par-dessus.
- **Le carnet se verrouille** quand une information ne sera montrée qu'une fois (codes de secours, mot de passe provisoire) : les autres entrées de l'index sont désactivées jusqu'à la case « conservé » / « transmis ».

## Sujets

- **Profil** : nom et fonction affichés.
- **Connexion** : nouvel identifiant, nouveau mot de passe (montrer, générer, force), confirmation, mot de passe actuel exigé.
- **Double authentification** : activer (mot de passe, QR code et clé, code à 6 chiffres, codes de secours), régénérer les codes, désactiver (mot de passe et code). Le QR reste noir sur blanc quelle que soit la palette.
- **Administrateurs** : la liste avec ses repères (Principal, Vous, Désactivé, double authentification). Un menu « Gérer » par collègue : réinitialiser le mot de passe, désactiver ou réactiver, appareils connectés. Chaque geste se confirme par votre mot de passe, sous la ligne. La création montre le mot de passe provisoire une seule fois.
- **Données** : volumes, sauvegarde téléchargée, restauration confirmée sur place. Fermée quand le serveur n'autorise pas les modifications.
- **Zone sensible** : tout réinitialiser, en tapant « RÉINITIALISER ».

Les autorisations restent celles du serveur (`requireAdmin`, mot de passe actuel sur les gestes sensibles) ; l'écran ne fait que les refléter.

## Code

- `CarnetPage.tsx` : index, sujet, verrou, lectures de la page.
- `compte.tsx` : `Profil`, `Connexion`, `DoubleAuth`, `ChampMotDePasse`.
- `cabinet.tsx` : `Administrateurs`, `Donnees`, `Sensible`.
- `carnet.css` : préfixe `pm-`, sur les jetons de la table (`.ef`).
- `carnet.test.tsx` : parcours d'activation, création d'un administrateur, gestes sous la ligne, zone sensible, accessibilité (axe).
- Visite guidée : `parametres` (version 3) dans `src/components/tour/tourRegistry.ts`.
