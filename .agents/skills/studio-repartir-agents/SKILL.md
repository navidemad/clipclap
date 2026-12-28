---
name: studio-repartir-agents
description: >-
  Répartir une tâche ClipClap entre plusieurs sous-agents sans conflit, puis réunir leur travail. À utiliser dès que
  l'utilisateur demande un swarm, des subagents, des agents en parallèle, de répartir ou de paralléliser le travail,
  et avant de lancer plus d'un agent qui écrit dans le dépôt.
---

# Répartir le travail entre agents

Un agent qui écrit a son worktree, sa branche et ses fichiers réservés. L'agent principal découpe, intègre et vérifie.

## 1. Découper

1. Travaille toi-même dans un worktree de la tâche, depuis `origin/main`. C'est la branche d'intégration.
2. Liste les fichiers que chaque lot modifiera, tests compris. Deux lots qui partagent un fichier deviennent un seul lot
   ou passent l'un après l'autre.
3. Fais d'abord toi-même ce dont plusieurs lots dépendent (type, signature, clé enregistrée, dépendance), puis commite.
   Les lots partent de ce commit.
4. Si un lot attend le résultat d'un autre, lance-le après l'intégration du premier.

Ces fichiers attirent presque tous les lots. Donne chacun à un seul lot, ou garde-le pour l'intégration :

| Fichier | Pourquoi il est disputé |
|---|---|
| `test/parcours/commun.mjs` | Gestes partagés. Chaque lot écrit ses parcours dans `test/parcours/ecrans/<écran>.mjs` |
| `src/components/Kit.svelte`, `DESIGN.md` | Sommaire et motifs partagés. Chaque lot modifie sa rubrique dans `src/components/kit/` et sa fiche dans `docs/design/ecrans/` |
| `src/lib/production.svelte.ts`, `src/components/App.svelte` | État et navigation partagés |
| `src/lib/platform/contrat.ts`, `desktop/src/pont.ts`, `scripts/preview/stub.js` | Un même contrat en trois endroits, à donner ensemble |
| `src/public/metaprompt.txt`, `src/lib/parse.ts` | Contrat du package, à donner ensemble |
| `scripts/plaquette/parcours.mjs`, `AGENTS.md`, `.agents/rules/` | Complétés en fin de tâche |
| `package.json`, `bun.lock` | Une dépendance s'ajoute avant de lancer les lots |

Une tâche dont tous les lots touchent les mêmes fichiers ne se répartit pas : dis-le et fais-la seul.
Les agents qui ne font que lire (recherche, revue) n'ont besoin ni de worktree ni de réservation.

## 2. Lancer

Dans Claude Code, lance les lots indépendants dans un même message avec l'agent `studio-lot`, qui crée son worktree.
La liste des agents est lue au démarrage : si `studio-lot` manque, ouvre une nouvelle session ou utilise un autre type.
Avec un autre type d'agent qui écrit, passe `isolation: "worktree"` et recopie les consignes de
[studio-lot](../../agents/studio-lot.md).

Dans Codex ou un outil sans isolation, crée chaque worktree avant de lancer l'agent, puis donne-lui son chemin absolu
et les consignes de `studio-lot` :

```bash
git worktree add -b lot/<nom> <dossier absolu> <commit de départ>
```

Le brief d'un lot contient :

- le nom du lot et le SHA complet du commit de départ (`git rev-parse HEAD`) ;
- le résultat attendu et ce qui n'en fait pas partie ;
- les fichiers réservés et ceux des lots voisins, à ne pas toucher ;
- les tests ciblés à lancer.

Pendant ce temps, ne modifie pas les fichiers réservés aux lots.

## 3. Intégrer

1. Contrôle chaque lot avec `git diff --stat <départ>...lot/<nom>` : seuls ses fichiers réservés doivent apparaître.
2. Fusionne un lot à la fois dans la branche d'intégration avec `git merge --no-ff lot/<nom>`, puis relance ses tests.
   En cas de conflit, relis l'intention des deux lots. Ne choisis pas un côté en bloc.
3. Ajoute ce qui était réservé à l'intégration (Kit, DESIGN.md, parcours).
4. Lance la suite complète une seule fois, sur l'ensemble (skill `studio-livrer-version`). Une PR par sujet indépendant.
5. Une fois un lot fusionné, retire son worktree avec `git worktree remove <dossier>`, puis ses deux branches avec
   `git branch -d lot/<nom> worktree-agent-<id>` : Claude Code crée la seconde et `studio-lot` la quitte au démarrage.
   Si Git refuse, regarde ce qui reste au lieu de forcer. Ne touche qu'aux worktrees de tes lots, d'autres sessions
   en ont dans le même dossier.

## Ce qui reste commun à la machine

| Ressource | Règle |
|---|---|
| `.output/`, `desktop/out/`, `test-results/`, `node_modules` | Propres à chaque worktree. Deux agents dans le même dossier se les écrasent. |
| Aperçu | Premier port libre à partir de 4173. Lire l'adresse affichée. |
| `bun run app`, `bun run app:dev` | Un seul à la fois : le profil de développement et le verrou d'instance sont communs. |
| `bun run ci`, `bun run ci:mac` | Une seule suite à la fois : chacune attend son tour et dit laquelle tourne. La lancer en arrière-plan. |
| Pile de `git stash` | Commune à tous les worktrees. Faire un commit provisoire. |
| Scratchpad | Commun aux sous-agents d'une session. Un sous-dossier par lot. |
