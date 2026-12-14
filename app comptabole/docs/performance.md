# Performance au chargement

Mesurée le 2026-12-12 sur le build de production (port de l'API, `dist/`), avec Lighthouse en mode mobile
(processeur ralenti 4×, réseau 4G simulé). Le serveur de développement Vite (port du front) n'est pas
représentatif : il sert des centaines de modules non compressés.

## Ce qui coûtait cher

- **L'amorce (`/api/data/bootstrap`) pesait 1,6 Mo en clair**, presque tout dans la liste des dossiers et
  fichiers de la Structuration (plusieurs milliers d'éléments). Sur mobile, l'affichage attendait environ 8 s.
- **Le rattrapage relisait toute l'arborescence** toutes les 30 s et à chaque retour sur l'onglet, puis
  remplaçait le tableau du store, ce qui recalculait toutes les vues qui en dépendent.
- `useConversations` filtrait tous les messages une fois par employé, à chaque rendu, dans plusieurs
  composants à la fois.

## Règles

1. **Réponses JSON compressées.** `server/compressionJson.js` (monté sur `/api`) compresse en Brotli ou gzip
   toute réponse `res.json` de plus de 2 Ko, de manière asynchrone. Les routes `/api/auth` restent en clair.
   Le flux en direct (`/api/events`) n'est pas concerné.
2. **Pas de relecture lourde périodique.** `startLiveEvents` passe une raison à `onResync` : `"veille"`
   (toutes les 30 s) ou `"retour"` (retour sur l'onglet après au moins `ABSENCE_RATTRAPAGE_MS`). Une liste
   volumineuse qui a son propre signal en direct (`onNoeuds`) ne se relit qu'au `"retour"`. Les sondages de
   secours (messages 20 s, notifications 20 s, veille 30 s) ne partent que si `fluxEnDirectVivant()` est faux :
   plus aucun signal ni battement (25 s) depuis `FLUX_SILENCE_MAX_MS`. Tant que le flux vit, un onglet ouvert
   ne relit rien. Seule la présence, que le serveur ne pousse pas, est relue toutes les 30 s, une seule fois.
3. **Ne pas remplacer une liste identique.** `refreshNoeuds` garde le même tableau si la relecture n'a rien
   changé (`memesNoeuds`), pour ne pas relancer les calculs de toutes les vues.
4. **Formateurs `Intl` créés au premier usage**, avec `formateurParesseux` (`src/lib/utils.ts`), jamais au
   chargement d'un fichier partagé. Le premier formateur créé initialise les données de langue du
   navigateur (environ 0,5 s sur mobile). Le créer dès le chargement fait payer ce coût à chaque page, même
   sans date à afficher. Le recréer à chaque appel coûte cher sur les longues listes. Pour les montants à
   trois décimales, utiliser `formatMontant` (`src/lib/utils.ts`), jamais
   `n.toLocaleString("fr-FR", { minimumFractionDigits: 3, … })`, qui recrée un formateur à chaque appel :
   5 000 montants prennent 350 ms au lieu de 6 ms.
5. **Calculer une fois par liste, pas par élément.** Index par parent (`enfantsParParent`), regroupements
   par conversation : une passe sur les données, mise en cache par tableau (`WeakMap`) ou par `useMemo`.
6. Un composant fermé (palette Ctrl+K) ne prépare pas ses résultats.
7. **Rien ne saute à l'arrivée des données (CLS).** Un en-tête de module garde ses totaux en place pendant le
   chargement : passer `chargement` à `EnteteModule` avec les totaux habituels (valeur d'attente « – »), jamais
   `totaux={[]}` le temps de charger, sinon la phrase se rétrécit et tout le contenu descend. Sur mobile, les cartes
   du tableau de bord ont une hauteur minimale pour ne pas repousser le tableau.
8. **Polices : préchargées et doublées d'une police de secours aux mêmes dimensions.** `index.html` précharge
   Big Shoulders 800 et Familjen 400/600 (même fichier que la feuille de style, donc pas de double
   téléchargement). `casier.css` déclare « Big Shoulders Repli » et « Familjen Repli » (Arial ajusté par
   `size-adjust` et `ascent-override`, mesures prises dans Chromium) : Arial gras est 52 % plus large que Big
   Shoulders, et chaque titre se remettait en page à l'arrivée de la police.

## Mesurer

Le rapport Lighthouse lancé sur le serveur de développement (port du front) annonce du JavaScript non minifié,
« inutilisé » et 5 Mo transférés : ce sont les modules de Vite en mode développement (`/@vite/client`,
`react-dom.development.js`), absents du build. Seuls le CLS et l'ordre de chargement y sont parlants.

Lighthouse doit tourner sur une session ouverte par l'utilisateur lui-même. Ouvrir un Chromium avec
`--remote-debugging-port`, laisser l'utilisateur se connecter, puis lancer Lighthouse avec
`--port=… --disable-storage-reset --disable-full-page-screenshot`. Ne jamais le piloter depuis un processus
qui bloque sa boucle d'événements, car les onglets ouverts par Lighthouse restent alors figés. Une seule
trace Chrome peut tourner à la fois. Les écarts d'une passe à l'autre sont importants : comparer des
médianes de plusieurs passes, et alterner les versions comparées (A, B, B, A). Un navigateur qui a déjà
enchaîné des dizaines de mesures fausse les suivantes : les pages mesurées en dernier paraissaient deux fois
plus lentes. Repartir d'un profil neuf pour chaque série.

Essai écarté (2026-12-13) : précharger la coque et le module pendant l'arrivée des données. En A/B alterné
(même navigateur, 8 pages, 4 passes chacune), aucun gain mesurable, et un affichage un peu plus tardif sur
l'accueil. Retiré.
