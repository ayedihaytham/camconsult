# Messagerie : « les correspondants »

Demandé par l'utilisateur le 2026-12-11, à la place du « courrier » (cartes de conversations rangées en « À répondre » et « Vous avez répondu »),
jugé difficile à reconnaître comme une messagerie.

`/messagerie` : `src/pages/messagerie/CourrierPage.tsx`, sur la table de l'accueil.

## Principe

1. **Un client, une carte.** Côté cabinet, la page montre une carte par société, comme les cartes de la page Sociétés : code, raison sociale, le responsable
   et le nombre de délégués, le dernier message et son heure, les non-lus. Les clients avec des non-lus passent devant, puis le plus récent échange.
   Une société en sommeil n'apparaît que si elle a déjà échangé.
2. **La carte se déplie sur place**, sous sa rangée (`grid-auto-flow: dense`, les cartes suivantes remontent) : le responsable d'abord, puis les délégués,
   avec leur présence, le dernier message et un repère « Écrire ». Échap ou la croix la referme. Une société sans compte client le dit et renvoie vers Sociétés.
3. **Une personne choisie ouvre la conversation** en grand (fil, pièces jointes, classement dans le dossier du client), comme avant.

« Le cabinet » range de la même façon **l'équipe** (collaborateurs, responsables des collaborateurs) et **les groupes** (création réservée à l'administrateur).
Un compte qui n'est pas administrateur voit la carte du cabinet, qui ouvre directement sa conversation, et ses groupes.

Les données ne changent pas : conversations, non-lus, présence et lecture viennent de `useConversations` (`src/store/data.ts`).
Il y a toujours une conversation par compte (`conv-{id}`), donc chaque personne est joignable sans « Nouvelle conversation ».

## Vos clients ou le cabinet

Choisi le 2026-12-11 (prototype `prototypes/zb-messagerie-selecteur.html`, proposition 1 « les intercalaires ») : deux onglets de classeur dépassent
du rangement, « Vos clients » et « Le cabinet » ; celui qu'on choisit se fond dans le rangement. Chaque onglet porte ses non-lus, pour voir sans changer
de côté où sont les nouveaux messages. Le côté est dans l'adresse (`?cote=cabinet`), flèches gauche/droite au clavier (`role="tablist"`).
Une recherche sans résultat d'un côté dit combien il y en a de l'autre et y mène.

## Code

- `src/lib/messagerie/correspondants.ts` : `rangerClients`, `rangerEquipe`, `rangerGroupes` (tests à côté).
- `src/lib/messagerie/courrier.ts` : règles du fil (`estDeMoi`, `jourDuFil`).
- `CourrierPage.tsx` : les cartes, `Depli` (la carte dépliée), `Lettre` (le fil), `Agrafe`, `FormGroupe`.
- `courrier.css` : préfixe `sc-`.
- Visite guidée : `messagerie` (version 3).
