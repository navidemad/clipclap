---
name: studio-livrer-version
description: Choisir la suite de contrôles avant de pousser, rédiger et suivre une PR de ClipClap, résoudre un conflit de base, préparer ou publier une release sur demande, vérifier la page de téléchargement. À utiliser avant tout push, dès qu’une PR, une version, le changelog ou une publication est en jeu.
---

# Livrer une version

## 1. Choisir une seule suite complète avant envoi

Pendant les retouches, lance les tests ciblés indiqués dans `AGENTS.md` et les skills du sujet.
Pour une simple lecture, une capture ou une revue sans changement, ne lance pas toute la suite par défaut.
Pour l’interface, utilise aussi `studio-verifier-interface`.

Avant de pousser, vérifie l’état final une seule fois dans le worktree. Si le contrôle adapté a déjà réussi
sur cet état, réutilise son résultat.

Lance la commande seule, en arrière-plan : `bun run ci`, sans `>`, `| tail` ni `; echo`. Elle écrit son journal dans `.output/ci`,
affiche les étapes puis un bilan (tests en échec, comptes, qualification restante) et rend le code de la suite.
Son code de sortie fait foi. En cas d’échec, cible le test nommé, consulte `test-results/`, corrige et rejoue.

| Changement | Commande |
|---|---|
| Paquet, mise à jour, liaison, outils ou distribution (signalé par `bun run ci`), sur Mac Apple Silicon | Après commit propre, directement `bun run ci:mac` (inclut `bun run ci`, voir § 4) |
| Export, découpage, production, durées ou scripts de montage | `bun run ci --montage` |
| Autres changements | `bun run ci` |

Si le changement exige aussi le montage, lance `bun run ci:mac --montage`. Si une suite a déjà réussi sur le même état,
complète-la avec `bun run test:montage` après les deux builds du worktree. Les scripts de secours utilisent FFmpeg
et ffprobe système. Indique si l’incrustation a été testée. `gh workflow run montage.yml --ref <branche>`
vérifie `montage.sh` sous Ubuntu et `montage.bat` sous Windows, avec un FFmpeg complet. Il part seul sur la PR de release :
ne fusionne pas celle-ci si l’un des deux échoue. Pour une PR ordinaire, attends l’accord de l’utilisateur. Indique le résultat local dans la PR.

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
- Quand les notes sont prêtes et avant la fusion, lance la qualification Windows (§ 4, point 3). C’est le seul
  essai Windows depuis la release précédente : un échec se corrige sur `main` avant de reprendre la préparation.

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
   du Studio avec le même Electron et les vrais outils. Seuls le ZIP et le DMG du dernier commit restent, dans `.output/ci-mac/<commit>`.
   Prévois Python 3, les outils de développement Apple, `pkg-config` et une connexion. Meson et Ninja
   sont installés dans un environnement temporaire. `STUDIO_VIDEO` peut fournir le dossier `darwin-arm64`
   sous sa racine et court-circuite les deux caches. Aucune clé et aucun lancement Actions pour cet essai.
   Les worktrees partagent `~/Library/Caches/studio-ci`. Pour refaire une qualification à froid,
   déplace ce dossier avant de lancer la commande. Le lot complet évite aussi de restaurer FFmpeg.
   Après un changement des agents, seul FFmpeg reste réutilisable.
3. Windows se qualifie uniquement sur la PR de release, avant sa fusion :
   `gh workflow run desktop.yml --ref codex/release-studio`. Il vérifie Windows sans publier. Note le commit et
   le résultat dans la PR. Pour une PR ordinaire, ne le lance pas, même si elle touche Windows ou des outils
   communs, sauf demande explicite de l’utilisateur : écris « Windows » sous « Pas vérifié ».
   Si l’installation change, mets à jour `SETUP.md`.
   Sur la branche de release, tous les contrôles passent en série avec l’installateur compressé, comme à la
   publication. Ailleurs, le mode rapide les répartit sur deux postes, `electron` (types et tests de la coquille)
   et `paquets` (rendu, mise à jour, licences, installateur sans compression conservé un jour et liaison).
   `-f complet=true` y rejoue le parcours en série, comme les mesures et les révisions explicites.
   Le job Ubuntu réutilise le lot Windows ou, à défaut, la compilation FFmpeg de la recette.
   La publication ne lit aucun de ces caches d’essai.
   Pour mesurer le gain, comparer les durées totales et les étapes de restauration sur deux essais du même commit.
4. Fusion seulement sur demande : « fusionne quand la suite est verte » vaut pour les PR nommées, une fois leur suite réussie
   sur leur dernier commit. Une ou plusieurs PR : `bun run fusionner <n>…` (`--plan` montre l’ordre sans rien faire).
   La commande recible chaque PR de la pile sur `main` avant la fusion précédente, refuse un commit poussé après la lecture
   et s’arrête au premier conflit ou contrôle en échec. Elle dit enfin si `main` contient exactement le commit vérifié :
   sinon, regarde les fichiers cités avant d’annoncer que tout est testé.

### Après la fusion

1. **Dossier principal.** Depuis une session ouverte dessus, `bun run maj` avance `main` et installe les dépendances
   si le verrou a changé. Une session isolée dans son worktree ne peut pas y toucher : donne la commande à l’utilisateur.
   `bun run app` lui signale aussi son retard. L’utilisateur teste depuis ce dossier, donc fais-le ou dis-le à chaque fusion.
2. **Worktrees.** `bun run ranger` liste ceux dont tout est sur `main`, et dit pourquoi il garde les autres. Montre la liste
   et attends un accord avant `bun run ranger --retirer`, à lancer depuis le dossier principal : le retrait efface aussi `.output`,
   et une session liée à ce dossier ne pourra plus y reprendre. Il ne force jamais.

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

- Vérifie la PR fusionnée, sa qualification Windows et la réussite du workflow CI sur son commit de fusion.
- Lance `bun run release publish` avec Git, Bun et `gh` connecté au dépôt officiel ou déclenche
  `publier.yml` sur main avec le SHA complet de cette fusion. Suis le run dans Actions.
- Ubuntu récupère le lot Windows signé ou le reconstruit sans cache d’essai, avec les sources.
  Windows teste et construit l’EXE compressé. Le dernier job contrôle les empreintes,
  signe les index et publie les outils, l’application puis le canal. Aucune clé privée en local.
- Après une interruption, vérifie le run et `bun run release status`. Pour reprendre après échec,
  relance la publication demandée pour la même fusion. Ne déplace aucun tag.
- Après publication, vérifie l’EXE x64, les deux archives de sources dans leurs releases respectives,
  le changelog et le canal signé avec `bun run release status` et `gh release view`.

`releases/latest` doit désigner la coquille la plus récente : le README y envoie pour l'installation.
Les releases de canal (`canal-*`) ne sont jamais « Latest ».

## 6. Vérifier la page publique

Après publication de la coquille ou modification de la page, ouvre
[la page de téléchargement](https://navidemad.github.io/clipclap/) et attends la réponse GitHub.
Compare la version affichée et le lien direct Windows (EXE x64) aux fichiers de
`gh release view --json tagName,assets`. Vérifie les destinations sans lancer les installateurs.

Si seul le lien de secours apparaît ou si un fichier manque, distingue une erreur de l’API,
un fichier absent et un décalage entre `site/` et la branche publiée. Consulte les
[règles de distribution](../../rules/distribution.md) et cible `bun run test test/telechargement.test.js`.
Signale séparément l’état de la page et du canal signé. La mise en ligne de la page nécessite
une demande explicite.
