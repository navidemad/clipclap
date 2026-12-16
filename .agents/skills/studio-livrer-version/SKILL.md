---
name: studio-livrer-version
description: Livrer un changement du Studio local jusqu'à la Release de l'app — gates, numéros de version, commit, PR en français, CI, fusion et vérification de la Release GitHub. À utiliser quand un travail est prêt à partir, ou pour savoir quel numéro de version donner.
---

# Livrer une version

## 1. Gates

```bash
bun run lint && bun run check && bun run test && bun run build
```

Toutes doivent passer ; `check` compte les avertissements comme des erreurs. Un changement d'interface passe aussi
par la skill `studio-verifier-interface`.

## 2. Version

Deux numéros :
- `desktop/package.json` : la version que reçoivent les apps. Tout changement livré dans l'app (`src/`, scripts de
  `scripts/acp`, `desktop/src`, `desktop/ressources`, configuration de la coquille) monte ce numéro ; la CI le vérifie.
  Rien ne part au push : après la fusion, et seulement si on te le demande, lance
  `gh workflow run desktop.yml --ref main`. Il publie `coquille-v<version>` et l'index signé `canal-coquille`,
  et refuse une version que l'index annonce déjà.
- `package.json` : le contenu du studio (`src/`, `scripts/acp/`). La CI exige qu'il monte quand ces fichiers changent.
  Le contenu part avec la coquille : sans nouvelle version de `desktop/package.json`, il n'atteint personne.

| Changement | Version |
|---|---|
| Correctif, retouche d'interface, texte | patch (0.7.3 → 0.7.4) |
| Nouvelle fonction, nouvel écran, nouvelle permission Chrome | mineure (0.7.3 → 0.8.0) |
| Documentation, skills, tests seuls | inchangée |

Une PR par version : deux PR qui montent au même numéro, la seconde ne publie rien.

## 3. Commit et PR

- Branche depuis `origin/main` dans un worktree ; jamais de commit direct sur `main`.
- Commit en français : titre court, puis une ligne par changement visible et la raison.
- Description de PR (`gh pr create --body-file`) :
  - ce qui change, du point de vue de l'utilisateur ;
  - toute nouvelle `permission` ou `host_permission` (Chrome la redemande à la mise à jour) ;
  - **Vérifié** : les gates, les tests ajoutés (et qu'ils échouent sans le changement), les écrans regardés ;
  - **Pas vérifié** : ce qui demande l'app installée (notifications, dossier, mise à jour réelle, vraie production).
- Plusieurs sujets indépendants : plusieurs PR, chacune avec sa version.

## 4. CI, fusion, Release

1. `gh pr checks <n> --watch` une fois (en arrière-plan si possible), pas de boucle de `sleep`.
2. Fusion seulement si on te l'a demandé.
3. Après une publication : `gh release view coquille-v<version>` doit contenir les zip et dmg Mac
   (arm64, x64) et l'`.exe` Windows, et `canal-coquille/coquille.json` doit annoncer cette version.
4. Si l'installation change, mets à jour `SETUP.md`.

`releases/latest` doit désigner la coquille la plus récente : le README y envoie pour l'installation.
Les releases de canal (`canal-*`) ne sont jamais « Latest ».
