# Messagerie : la boîte de réception

Demandée par l'utilisateur le 2026-12-18 (« une messagerie simple, plus facile »), à la place des cartes de clients qui se dépliaient
(« les correspondants », 2026-12-11), jugées trop longues à utiliser : trois gestes pour lire un message. Maquettes validées : canvas
« Messagerie : proposition de design ».

`/messagerie` : `src/pages/messagerie/CourrierPage.tsx`, sur la table de l'accueil.

## Principe

1. **Une liste de conversations**, la plus récente en haut : une rangée par personne (ou par groupe), avec son repère de catégorie
   (code et raison sociale du client, « Équipe du cabinet », « Groupe · n membres »), le dernier message sur deux lignes au plus, l'heure et les non-lus.
   Les personnes sans aucun échange se rangent à part, en bas, derrière « Afficher ».
2. **Un clic ouvre la conversation à droite** (fil, pièces jointes, classement dans le dossier du client, menu « … » : fichiers échangés, groupe).
   Pour un client, le seul lien vers son dossier est « Ouvrir la structuration » (décision du 2026-12-18 : ni société, ni tâches, ni collecte).
   Sur grand écran (≥ 900 px), la plus récente s'ouvre d'elle-même, sans passer à « lu » : il faut un clic, une saisie ou une réponse ; sur téléphone, la conversation prend tout l'écran, avec un bouton de retour.
3. **Recherche et filtres** : une personne, un client ou un mot d'un message ; Tout, Non lus, Clients, Cabinet, Groupes (Tout et Non lus côté société).
4. **« Nouveau message »** (administrateur) : les clients par société (une société sans compte client renvoie vers Sociétés), l'équipe du cabinet, les groupes
   (et « Créer un groupe »). « Écrire » ouvre la conversation.

Pas de réponses prêtes (retirées le 2026-12-18 à la demande de l'utilisateur) ; le bouton d'envoi porte une flèche droite, non inclinée.

Un compte qui n'est pas administrateur voit la conversation avec le cabinet et ses groupes.

Les données ne changent pas : conversations, non-lus, présence et lecture viennent de `useConversations` (`src/store/data.ts`).
Il y a toujours une conversation par compte (`conv-{id}`), donc chaque personne est joignable sans créer de conversation.
Un lien `?conversation=…&brouillon=…` (tableau de bord) ouvre la conversation demandée, avec le message préparé.

## Code

- `src/lib/messagerie/correspondants.ts` : `rangerClients`, `rangerEquipe`, `rangerGroupes` (tests à côté).
- `src/lib/messagerie/courrier.ts` : règles du fil (`estDeMoi`, `jourDuFil`).
- `CourrierPage.tsx` : la liste, `NouveauMessage`, `Lettre` (le fil), `Agrafe`, `FormGroupe`.
- `courrier.css` : préfixe `sc-`.
- Visite guidée : `messagerie` (version 4).
