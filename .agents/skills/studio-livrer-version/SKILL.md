---
name: studio-livrer-version
description: Vérifier une PR du Studio et préparer une release sur demande. Ne jamais modifier les versions du Studio dans les PR ordinaires.
---

# Livrer une version

## 1. Choisir une seule suite complète avant envoi

Pendant les retouches, lance les tests ciblés indiqués dans `AGENTS.md` et les skills du sujet.
Pour une simple lecture, une capture ou une revue sans changement, ne lance pas toute la suite par défaut.
Pour l’interface, utilise aussi `studio-verifier-interface`.

Avant de pousser, vérifie l’état final une seule fois dans le worktree. Si le contrôle adapté a déjà réussi
sur cet état, réutilise son résultat. En cas d’échec, consulte `test-results/`, corrige et rejoue.

| Changement | Commande |
|---|---|
| Bureau, liaison, outils ou distribution sur Mac Apple Silicon | Après commit propre, directement `bun run ci:mac` (inclut `bun run ci`, voir § 4) |
| Export, découpage, production, durées ou scripts de montage | `bun run ci --montage` |
| Autres changements | `bun run ci` |

Si le changement exige aussi le montage, complète `ci:mac` avec `bun run test:montage` après les deux builds
du worktree. Même complément si `ci` a déjà réussi sur le même état. Les scripts de secours utilisent FFmpeg
et ffprobe système. Indique si l’incrustation a été testée. Sur Linux, `gh workflow run montage.yml --ref <branche>`
permet de vérifier les scripts avec le filtre `subtitles`. Indique le résultat local dans la PR.

## 2. Version réservée à la release

Une PR ordinaire garde la version de `desktop/package.json` et ne touche pas à `CHANGELOG.md`.
Cette règle couvre aussi Electron, les outils, les nouveautés, les correctifs et chaque branche d’une pile.
Ne remets pas de champ `version` dans le `package.json` privé à la racine.
Pour une ancienne branche qui incrémentait les versions, retire ces seuls changements en conservant
les autres modifications des manifestes.

Seule la PR dédiée `codex/release-studio` vers `main` change le numéro (patch ou minor)
et ajoute ses notes en français à `CHANGELOG.md`. La commande de préparation synchronise aussi
la version du workspace `desktop` dans `bun.lock`. La CI refuse tout autre changement du verrou.
La préparation, la fusion et la publication sont des décisions distinctes, sur demande explicite.

### Préparer une release sur demande

- Depuis le dépôt officiel, avec Bun, Git et `gh` connecté, lance `bun run release status`
  puis `bun run release preview`. Ces deux commandes ne publient et ne poussent rien.
- Vérifie les changements depuis le tag `coquille-v…` du canal signé. Le prochain numéro part de
  la version du bureau sur `origin/main`, qui peut être plus avancée que le canal lors de la transition.
- `bun run release patch` pour des corrections ou `bun run release minor` pour des nouveautés.
  Le script utilise une copie Git temporaire, pousse la branche réservée et crée une PR brouillon
  ou actualise la même PR. Une release fusionnée en attente bloque la suivante.
- Dans la PR, réécris les titres techniques en français simple pour le créateur. Retire les détails internes.
  Conserve le titre, le commentaire de base et les notes des versions précédentes.
  Si `main` avance avant la fusion, relance la même commande. Les retouches sont conservées et les
  nouveaux changements ajoutés. Regroupe les rubriques répétées et vérifie le dernier diff avant fusion.

## 3. Commit et PR

- Branche depuis `origin/main` dans un worktree ; jamais de commit direct sur `main`.
- Commit en français : titre court, puis une ligne par changement visible et la raison.
- Description de PR (`gh pr create --body-file`) :
  - ce qui change, du point de vue de l'utilisateur ;
  - tout nouvel accès au réseau, au disque ou aux fonctions du système ;
  - **Vérifié** : les gates, les tests ajoutés (et qu'ils échouent sans le changement), les écrans regardés ;
  - **Pas vérifié** : ce qui demande l'app installée (notifications, dossier, mise à jour réelle, vraie production).
- Plusieurs sujets indépendants : plusieurs PR, toutes sans changement de version.

## 4. CI et fusion

1. Vérifie `gh pr checks <n>`. Les PR ordinaires du dépôt n’ont généralement que le contrôle de version.
   La suite Linux se rejoue sur les releases, les modifications de la CI et les PR externes. Pour la demander
   explicitement, lance `gh workflow run ci.yml --ref <branche>`. Ne lance pas de code externe non relu sur le Mac.
2. Pour la qualification Mac du § 1, la copie isolée teste le rendu et la mise à jour entre deux versions
   du Studio avec le même Electron et les vrais outils. Le ZIP et le DMG restent dans `.output/ci-mac/<commit>`.
   Prévois Python 3, les outils de développement Apple, `pkg-config` et une connexion. Meson et Ninja
   sont installés dans un environnement temporaire. `STUDIO_VIDEO` peut fournir le dossier `darwin-arm64`
   sous sa racine et court-circuite les deux caches. Aucune clé et aucun lancement Actions pour cet essai.
   Les worktrees partagent `~/Library/Caches/studio-ci`. Pour refaire une qualification à froid,
   déplace ce dossier avant de lancer la commande. Le lot complet évite aussi de restaurer FFmpeg.
   Après un changement des agents, seul FFmpeg reste réutilisable.
3. Si le changement concerne Windows ou des outils et chemins communs, ajoute après envoi
   `gh workflow run desktop.yml --ref <branche>`. Il vérifie Windows sans publier. Note le commit et
   les résultats distincts dans la PR. Si l’installation change, mets à jour `SETUP.md`.
   Le job Ubuntu réutilise le lot Windows ou, à défaut, la compilation FFmpeg de la recette.
   Sur deux postes Windows distincts, vérifier les jobs `electron` (types et tests de la coquille) et
   `paquets` (rendu, mise à jour, licences, installateur sans compression conservé un jour et liaison).
   Pour rejouer en série avec compression, ajouter `-f complet=true`. C’est aussi le parcours des mesures,
   des révisions explicites et de la branche de release. La publication ne lit aucun de ces caches d’essai.
   Sur `main`, les changements des entrées du cache lancent le workflow pour alimenter les branches.
   Pour mesurer le gain, comparer les durées totales et les étapes de restauration sur deux essais du même commit.
4. Fusion seulement sur demande.

### Après un conflit ou un changement de base

- Relis la base et la tête avec `gh pr view <n> --json baseRefName,headRefOid,mergeable`.
  Après résolution, vérifie le diff contre la nouvelle base, notamment la version, le verrou
  et le changelog. Reprends la préparation dédiée si la branche est celle de release.
- Réévalue les contrôles du § 1 sur l’état final et note le commit testé. Après envoi,
  vérifie la nouvelle tête et les contrôles de PR. Pour une qualification manuelle, compare
  `gh run view <id> --json headSha,event,conclusion,url` au commit attendu et vérifie aussi
  l’entrée `revision` si elle a été fournie. Relance les qualifications nécessaires devenues
  obsolètes. Dans une pile, réévalue la PR suivante après chaque changement de base.
- Sépare les résultats locaux, les contrôles GitHub et la qualification Windows. Indique les
  vérifications encore en cours si la fusion est demandée sans attente.

## 5. Publier sur demande explicite

- Sur un Mac Apple Silicon avec Git, Node, Bun 1.4.5, les outils de développement Apple et une version
  récente de `gh` connectée avec accès en écriture au dépôt et aux Actions, lance `bun run release status`.
  Vérifie la PR fusionnée et la réussite du workflow CI sur son commit de fusion. Aucune clé privée en local.
- Lance `bun run release publish` depuis le dépôt officiel. Le script utilise le commit complet de la fusion
  pour les tests, les paquets, les tags et les notes. Ne déplace pas le tag et ne substitue pas la tête de main.
- Quand le lot d’outils signé existe, il est réutilisé. Sinon le Mac compile FFmpeg arm64 pendant que
  `desktop.yml` en mode `video_seule` compile FFmpeg Windows sous Linux. Le Mac assemble les deux lots.
  Pour éviter entièrement ces compilations,
  `STUDIO_VIDEO` peut pointer sur les deux dossiers locaux de la recette contrôlée du même commit
  (`darwin-arm64`, `win32-x64`). Les sources de lecture sont rassemblées sur le Mac.
- Le Mac teste sa mise à jour et construit le ZIP et le DMG pour Apple Silicon. Il prépare les brouillons GitHub.
  Le script suit `publier.yml`, qui teste et construit Windows, vérifie les empreintes, signe dans Actions
  puis publie les outils, l’application et enfin l’index. Ne lance pas ce workflow directement.
- Après une interruption, vérifie le run et `bun run release status`. Pour reprendre une publication demandée
  après échec, relance `publish`. Le dossier `~/Library/Caches/studio-release/<commit>` conserve le lot Mac
  jusqu’à la confirmation du canal. En cas d’écart d’empreinte, arrête et compare les fichiers.
- Après publication, vérifie les trois paquets (ZIP et DMG arm64, EXE Windows x64), les deux archives de sources dans leurs releases respectives,
  le changelog et le canal signé avec `bun run release status` et `gh release view`.

`releases/latest` doit désigner la coquille la plus récente : le README y envoie pour l'installation.
Les releases de canal (`canal-*`) ne sont jamais « Latest ».

## 6. Vérifier la page publique

Après publication de la coquille ou modification de la page, ouvre
[la page de téléchargement](https://navidemad.github.io/clipclap/) et attends la réponse GitHub.
Compare la version affichée et les deux liens directs (DMG arm64, EXE x64) aux fichiers de
`gh release view --json tagName,assets`. Vérifie les destinations sans lancer les installateurs.

Si seul le lien de secours apparaît ou si un fichier manque, distingue une erreur de l’API,
un fichier absent et un décalage entre `site/` et la branche publiée. Consulte les
[règles de distribution](../../rules/distribution.md) et cible `bun run test test/telechargement.test.js`.
Signale séparément l’état de la page et du canal signé. La mise en ligne de la page nécessite
une demande explicite.
