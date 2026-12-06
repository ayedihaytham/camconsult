# Kit CamConsult : installation (plugins, MCP, skills)

## A. Copier les skills dans le projet

Décompressez le kit à la racine du projet (là où se trouve `package.json`). Vous obtenez :

```
.claude/skills/camconsult-design-direction/SKILL.md
.claude/skills/camconsult-navigation-shell/SKILL.md
.claude/skills/camconsult-data-density/SKILL.md
.claude/skills/camconsult-visual-verify/SKILL.md
```

Claude Code les détecte automatiquement. Vérification : dans Claude Code, demandez « quels skills sont disponibles ? ».
Pour les utiliser sur tous vos projets, copiez plutôt les dossiers dans `~/.claude/skills/`.

## B. Plugins : à taper dans Claude Code (commandes slash)

Les commandes `/plugin` se tapent vous-même dans Claude Code ; Claude ne peut pas les exécuter à votre place.

1. Plugin principal (Anthropic) :
```
/plugin marketplace add anthropics/claude-code
/plugin install frontend-design@claude-code-plugins
```
Si le marketplace officiel est déjà enregistré chez vous, essayez :
```
/plugin install frontend-design@claude-plugins-official
```

2. Plugins complémentaires (à installer en fin de chantier) : tapez `/plugin`, ouvrez l'onglet de découverte et recherchez :
   - `audit-suite` (audits design, UX, accessibilité, performance)
   - `UI Design Review` (revue visuelle desktop et mobile)
   - `Intuitive Software Design` (optionnel, repensée des écrans par tâche)

   Je n'ai pas pu confirmer l'identifiant exact de leur marketplace : l'onglet de découverte l'affiche.

3. Vérification : `/plugin` puis l'onglet des plugins installés ; `frontend-design` doit apparaître comme activé.

## C. Serveurs MCP : prompts à coller dans Claude Code

Ces prompts demandent à Claude d'exécuter les commandes dans le terminal.

**Playwright (indispensable)**
```
Ajoute le serveur MCP Playwright à ce projet avec : claude mcp add playwright npx @playwright/mcp@latest
Puis lance « claude mcp list » et confirme qu'il est connecté. Si Chromium manque, dis-moi la commande d'installation du navigateur et exécute-la.
```

**Context7**
```
Ajoute le serveur MCP Context7 avec : claude mcp add context7 -- npx -y @upstash/context7-mcp
Puis vérifie avec « claude mcp list ». Si la commande échoue, consulte la documentation officielle de Context7 et corrige.
```

**shadcn (uniquement si le projet est en React)**
```
Lis package.json et components.json. Si le projet est en React, initialise le serveur MCP shadcn avec : npx shadcn@latest mcp init
Choisis le client Claude Code. Si le projet n'est pas en React, ne fais rien et explique pourquoi.
```

**Figma (optionnel)** : ajoutez le connecteur Figma depuis les paramètres de connecteurs de Claude, puis redémarrez la session.

Les commandes Context7 et shadcn sont données de mémoire : si l'une échoue, Claude doit consulter la documentation officielle.

## D. Ajouter à `CLAUDE.md` (racine du projet)

```
# Design : règles permanentes
- Avant tout travail d'interface, utiliser les skills : camconsult-design-direction, camconsult-navigation-shell, camconsult-data-density ; et frontend-design s'il est installé.
- Avant de conclure un travail d'interface, appliquer camconsult-visual-verify (captures Playwright desktop 1440 px et mobile 390 px).
- Aucune valeur de style en dur : tout passe par les jetons du thème.
- Ne jamais modifier la logique métier, les appels API ni les permissions pendant la refonte.
- Ne jamais écrire d'identifiants (même de test) dans le dépôt.
- Travailler sur une branche dédiée ; un module par commit.
```

## E. Prompt de lancement (après installation)

```
Lis CLAUDE.md et les skills camconsult-*. Phase 0 uniquement : audit du repo en lecture seule
(framework, routeur, bibliothèque de composants, CSS, thème, liste des routes/modules).
Rends-moi un résumé et propose 3 directions artistiques selon camconsult-design-direction.
Ne modifie aucun fichier avant mon choix.
```

## F. Dépannage rapide

- Skills non vus : le dossier doit s'appeler exactement `.claude/skills/<nom>/SKILL.md` à la racine du projet ouvert dans VS Code ; relancez la session Claude Code.
- MCP non connecté : `claude mcp list`, puis `/mcp` dans Claude Code pour voir l'état et les erreurs.
- Node requis pour les commandes `npx` : vérifiez `node -v`.
