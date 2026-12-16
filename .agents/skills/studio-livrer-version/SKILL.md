---
name: studio-livrer-version
description: Vérifier une PR du Studio et préparer une release sur demande. Ne jamais modifier les versions du Studio dans les PR ordinaires.
---

# Livrer une version

## 1. Gates

```bash
bun run lint && bun run check && bun run test && bun run build
```

Toutes doivent passer ; `check` compte les avertissements comme des erreurs. Un changement d'interface passe aussi
par la skill `studio-verifier-interface`.

## 2. Version réservée à la release

Une PR ordinaire garde la version de `desktop/package.json` et ne touche pas à `CHANGELOG.md`.
Cette règle couvre aussi Electron, les outils, les nouveautés, les correctifs et chaque branche d’une pile.
Ne remets pas de champ `version` dans le `package.json` privé à la racine.
Pour une ancienne branche qui incrémentait les versions, retire ces seuls changements en conservant
les autres modifications des manifestes.

Seule la PR dédiée `codex/release-studio` vers `main` change le numéro (patch ou minor)
et ajoute ses notes en français à `CHANGELOG.md`. Elle ne livre aucun autre changement.
La préparation, la fusion et la publication sont des décisions distinctes, sur demande explicite.

## 3. Commit et PR

- Branche depuis `origin/main` dans un worktree ; jamais de commit direct sur `main`.
- Commit en français : titre court, puis une ligne par changement visible et la raison.
- Description de PR (`gh pr create --body-file`) :
  - ce qui change, du point de vue de l'utilisateur ;
  - tout nouvel accès au réseau, au disque ou aux fonctions du système ;
  - **Vérifié** : les gates, les tests ajoutés (et qu'ils échouent sans le changement), les écrans regardés ;
  - **Pas vérifié** : ce qui demande l'app installée (notifications, dossier, mise à jour réelle, vraie production).
- Plusieurs sujets indépendants : plusieurs PR, toutes sans changement de version.

## 4. CI, fusion, Release

1. `gh pr checks <n> --watch` une fois (en arrière-plan si possible), pas de boucle de `sleep`.
2. Fusion seulement si on te l’a demandé. `gh workflow run desktop.yml --ref <branche>` vérifie
   les paquets Mac et Windows sans publier, même sur `main`.
3. Après une publication : `gh release view coquille-v<version>` doit contenir les zip et dmg Mac
   (arm64, x64) et l'`.exe` Windows, et `canal-coquille/coquille.json` doit annoncer cette version.
4. Si l'installation change, mets à jour `SETUP.md`.

`releases/latest` doit désigner la coquille la plus récente : le README y envoie pour l'installation.
Les releases de canal (`canal-*`) ne sont jamais « Latest ».
