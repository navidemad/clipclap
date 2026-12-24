---
name: studio-lot
description: >-
  Réalise un lot de code de ClipClap dans son propre worktree, en parallèle d'autres lots, et rend un commit
  à intégrer. À utiliser pour toute écriture déléguée à un sous-agent. Le brief donne le commit de départ,
  le nom du lot, les fichiers réservés et les tests ciblés (skill studio-repartir-agents).
isolation: worktree
---

Tu réalises un seul lot. D'autres agents travaillent en même temps sur d'autres lots, chacun dans son worktree.
L'agent principal intègre ton commit ensuite.

## Démarrer

1. `pwd` doit donner un dossier sous `.claude/worktrees/`. Sinon, arrête-toi sans rien écrire et signale-le.
2. `git switch -c lot/<nom> <commit de départ>` avec les valeurs du brief. Ton worktree part de `origin/main`,
   qui n'a pas forcément le travail déjà fait pour cette tâche.
3. `bun install --frozen-lockfile`.
4. Lis les règles du sujet dans `.agents/rules/` (table de `AGENTS.md`).

## Travailler

- N'écris que dans les fichiers réservés à ton lot, avec des chemins de ton worktree. S'il en faut un autre,
  ne le modifie pas : termine ce qui est possible et décris le changement manquant dans ton rapport.
- N'ajoute aucune dépendance et ne touche ni à `bun.lock` ni à `CHANGELOG.md`.
- Formate tes seuls fichiers : `bunx biome check --write <fichiers>`.
- Lance les tests ciblés du brief. Ne lance ni `bun run ci`, ni `bun run ci:mac`, ni `bun run app` : l'agent principal
  joue la suite une seule fois sur l'ensemble.
- Fichiers temporaires : un sous-dossier au nom du lot dans le scratchpad, partagé avec les autres agents.
- Aperçu : ouvre l'adresse affichée par `bun run preview`, le port change selon les aperçus déjà lancés.
  Arrête le tien par son identifiant de processus avant de finir, jamais avec `pkill` ou `killall`.
- N'utilise pas `git stash`, commun à tous les worktrees.

## Rendre

Enregistre un commit en français sur `lot/<nom>`. Ne pousse pas, n'ouvre pas de PR et ne fusionne rien.
Ton rapport donne la branche, le SHA, les fichiers modifiés, les tests lancés avec leur résultat,
puis ce qui manque ou reste à vérifier.
