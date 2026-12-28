---
paths:
  - ".github/**"
  - "scripts/{ci,installer,release}/**"
  - "desktop/package.json"
  - "desktop/{construire,publier}.ts"
  - "desktop/{essai,outils}/**"
  - "desktop/src/{cles,index-signe,installer,mise-a-jour,outils-recette,suivi-maj}.ts"
  - "site/**"
  - "CHANGELOG.md"
---

# Distribution de ClipClap

## Qualification et publication

- Quand la branche touche l’app installée, exécute `bun run ci:mac` sur le commit propre dans le worktree Apple Silicon.
  `needsMac` (`scripts/ci/versions.mjs`) en tient la liste : paquet, ressources, outils, liaison compilée, mise à jour,
  verrou et code qui change de chemin une fois empaqueté. `bun run ci` le signale au départ et à la fin.
  `ci:mac` inclut `bun run ci` et garde le ZIP et le DMG dans `.output/ci-mac/<commit>`, à la place
  de ceux du commit précédent (330 Mo par commit). Elle ne pousse rien
  et ne déclenche aucun workflow. Tout nouveau fichier du bureau qui lit `app.isPackaged` ou `resourcesPath` entre dans
  la liste, `test/ci-locale.test.js` le vérifie.
- `ci` et `ci:mac` passent par `scripts/ci/tour.mjs`, qui tient le port local 21730 pendant toute la suite. Les suites
  passent dans leur ordre d’arrivée. Le système libère le port même après un arrêt brutal : aucun verrou à effacer.
  `STUDIO_TOUR` évite que la suite imbriquée dans `ci:mac` s’attende elle-même. Appeler `scripts/ci/local.mjs` directement
  saute la file, comme une branche qui n’a pas encore récupéré ce script.
- Sur un Mac débranché, la suite attend le secteur avant de prendre sa place dans la file (`scripts/ci/batterie.mjs`), et
  `bun run test` passe par `taskpolicy -c utility` (`scripts/ci/vitest.mjs`). Mesuré le 28 décembre 2026 sur M5 Pro, sur secteur,
  pour tout Vitest : 163 à 206 J de processeur en 8 à 13 s en temps normal, 103 à 129 J en 20 à 30 s en `utility`. Réduire à
  4 processus ne change pas l’énergie (188 à 199 J en 18 s). `background` descend à 70 J, mais deux tests ont dépassé 5 s quand il utilisait tous les cœurs.
  `utility` ne change presque rien pour un test Electron (8 J contre 7 J) : seule l’attente du secteur l’épargne.
- Vérifié le 24 décembre 2026, arrêter le seul `ci:mac` laissait tourner ses tests et abandonnait sa copie de travail (jusqu’à 3 Go).
  `tour.mjs` arrête tout l’arbre de processus avant de rendre la place. S’il est tué net, la suite suivante attend la fin
  de la commande restée seule. Un dossier temporaire volumineux se crée avec `dossierJetable` (`scripts/ci/jetable.mjs`) :
  la suite suivante retire ceux dont le processus n’existe plus.
- Quand `ci:mac` échoue, les captures et les traces de sa copie sont gardées dans `test-results/ci-mac-<commit>`.
- La qualification Windows (`desktop.yml`) est lente : elle est réservée à la PR de release, avant sa fusion,
  avec `gh workflow run desktop.yml --ref codex/release-studio`. Ne la lance pas pour une PR ordinaire, même si
  elle touche Windows, son installateur ou des outils communs, sauf demande explicite de l’utilisateur.
  Signale alors « Windows » sous « Pas vérifié ». Ce workflow ne publie rien et ne part jamais seul.
- Les autres PR restent sur `bun run ci`, y compris quand elles changent un libellé, une étape ou l’accès aux projets.
- Les PR ordinaires ne changent aucune version du Studio, y compris dans une pile. Le seul numéro public
  vit dans `desktop/package.json`. Le `package.json` racine, privé, reste sans version.
  Seule la PR `codex/release-studio` vers `main` modifie le numéro et `CHANGELOG.md` ensemble.
  Vérifié en décembre 2026 avec Bun 1.4.5, `--frozen-lockfile` accepte une version du workspace périmée.
  La préparation de release régénère donc `bun.lock` hors ligne. La CI n’y accepte que la nouvelle version du bureau.
  Elle refuse aussi une base périmée. Voir la skill `studio-livrer-version`.
- Garde `scripts/acp` hors des workspaces avec son propre verrou.
- Vérifié en décembre 2026 sous Windows, le processus Bun de qualification a résolu Electron dans son cache
  global sans `dist/LICENSE`. Résoudre le paquet depuis `desktop/` dans un nouveau processus Node après installation.
- La fusion ne publie rien. `bun run release publish` retrouve le commit de fusion de la dernière
  PR de release sur le premier parent de `origin/main`. Il vérifie la PR, sa CI, son changelog et le canal signé.
  Construire dans la copie isolée de ce commit. Ne jamais substituer la tête de main.
  `publier.yml` reçoit le commit complet. Windows transmet les empreintes des fichiers testés. Il réserve la clé à la signature
  après les tests Windows et publie le canal en dernier. Le lancement reste explicite.
- Vérifié le 16 décembre 2026, définir `STUDIO_OUTILS_REELS` pour inclure le film complet dans l’essai de mise à jour.
  Les deux paquets utilisent la version d’Electron épinglée dans `desktop/package.json`.
  Le [parcours installé](../../docs/architecture/qualification-46.md) restaure un film avant de lancer la production d’un autre.
  Vérifié en décembre 2026 sous Windows, le dialogue d’import peut se fermer avant l’écriture de `__activity`.
  Attendre l’entrée du film dans le journal avant de comparer les instantanés lors du refus du fichier suivant.
- Sans compte Apple : electron-builder 26.18.1 avec `identity: '-'` et `hardenedRuntime: false` produit une signature
  ad hoc qui passe `codesign --verify --deep --strict`. Sur une PR, electron-builder saute cette signature sauf avec
  `CSC_FOR_PULL_REQUEST=true` : l'app modifiée échoue alors à codesign (« code has no resources but signature indicates
  they must be present »). Sous Windows, Bun ne crée pas `node_modules/.bin/*.cmd` : appeler `bun run electron-builder`. Un zip téléchargé par Node n'a pas d'attribut de quarantaine :
  la nouvelle app se lance sans nouvel accord de Gatekeeper.
- L'index est signé en ed25519 (clés publiques dans `desktop/src/cles.ts`, privées seulement dans les secrets
  `STUDIO_UPDATE_KEY` et `STUDIO_UPDATE_KEY_SECOURS`) et donne taille et SHA-256 de chaque paquet. La coquille refuse
  un index non signé, une version égale ou plus ancienne, un fichier dont la taille ou l'empreinte diffère.
- La version prête s'installe à la fermeture (SIGTERM sous Mac, WM_CLOSE sous Windows déclenchent `will-quit`).
  Pour modifier `desktop/src/mise-a-jour.ts`, `installer.ts` ou `index-signe.ts`, relancer l'essai de bout en bout :
  `bun run build`, puis dans `desktop/` : `bun essai/mise-a-jour.ts`. Seuls les deux installateurs jetables
  de cet essai sont sans compression. Conserver la compression des paquets de distribution.

## Essais du film et de l’app installée (vérifié le 24 décembre 2026)

- Sur Mac arm64, `bun run ci` lance `bun run test:film` à côté des parcours. `test/parcours/film.mjs` pilote l’app
  de développement avec `desktop/essai/film.mjs` et `restaurer.mjs`, les mêmes que pour le paquet installé : un libellé renommé
  échoue donc dès la suite ordinaire. Il construit sa coquille dans `desktop/out-essai`, car `desktop/out` sert aux autres
  parcours au même moment. Les essais `rendu.mjs` et `test/electron/film.mjs` l’accompagnent.
- FFmpeg, les poids de transcription et l’archive de son moteur viennent de `~/Library/Caches/studio-ci`. Sur un Mac
  neuf, le premier passage compile FFmpeg et télécharge 2,5 Go.
- Seuls `ci:mac` et la publication vérifient le lot d’outils assemblé, l’installation, la mise à jour, les fusibles, les associations de fichiers
  et la liaison livrée. Linux ne joue pas `test:film`.
- `publish` teste le commit de la release fusionnée : une release dont un essai échoue ne se republie pas.
  D’où la qualification Windows sur `codex/release-studio` avant la fusion. Si elle échoue, corrige par une PR
  ordinaire sur `main`, relance la préparation puis la qualification. Si l’échec survient après la fusion :
  corrige sur `main`, puis monte à la main une PR de release patch sur `codex/release-studio` (version du bureau,
  `bun.lock`, `CHANGELOG.md` avec `<!-- base <main> canal <canal> -->`). `release patch` refuse tant que
  la précédente attend. Vérifie avec `bun scripts/ci/check-version.mjs <sha de main> codex/release-studio` après commit.

## Page de téléchargement

- Vérifié le 16 décembre 2026, le dépôt s'appelle `navidemad/clipclap` (ex `studio-tiktok`, dont GitHub redirige
  les liens git et de release, pas la page). La page de téléchargement `navidemad.github.io/clipclap` est servie
  en mode « legacy » depuis la branche `codex/studio-pages`, copie manuelle du contenu de `site/` : fusionner `site/`
  sur main ne la met pas en ligne. `site/telechargement.js` compare `browser_download_url` à l'adresse du dépôt :
  après un renommage, la page publiée n'affiche plus que le lien de secours tant que cette branche n'est pas mise à jour.

## Caches de qualification

- Les caches d’essai de `desktop.yml` sont distincts des lots publiés. Vérifier les entrées
  de `scripts/release/cache-essai.mjs` quand la recette change. `main` ne les prépare plus : après un tel
  changement, la première qualification de la branche de release recompile FFmpeg, les suivantes le réutilisent.
  Une modification du lot IA peut laisser FFmpeg réutilisable.
- En mode rapide, le paquet Windows d’essai peut être sans compression. Pour vérifier le paquet
  compressé, suivre le mode complet de [studio-livrer-version](../skills/studio-livrer-version/SKILL.md).

- `ci:mac` garde aussi l’archive des sources de lecture d’Electron (`sourcesKey`) : le script retéléchargeait tout,
  20 à 60 s par essai. La publication appelle toujours `sources-electron.sh`.
- Vérifié le 28 décembre 2026, Bun clone ses paquets entre worktrees, mais Electron décompresse lui-même son application :
  266 Mo réels par worktree, 16 Go pour 64. Sous Mac, le `postinstall` de la racine (`scripts/ci/electron.mjs`) garde une
  application par version dans `~/Library/Caches/studio-ci/electron-<version>-<arch>` et la clone avec `cp -c`. `du` compte
  toujours les clones en entier : seul `ATTR_CMNEXT_PRIVATESIZE` donne la place réelle. Ne partage pas `node_modules` par
  un lien : les branches épinglent des versions différentes, et Vite et Vitest y écrivent leurs caches.
- Vérifié le 24 décembre 2026, electron-builder lançait 786 `codesign` par paquet Mac, surtout sur les fichiers `.pak`.
  `mac.signIgnore` saute les ressources sauf `liaison/` : 4 s au lieu de 15 par application, signature toujours valide.
  Un nouvel exécutable placé dans `Resources` doit être ajouté à cette exception.
- Le ZIP et le DMG Mac ne sont pas publiés : `packageApp` les compresse au niveau 1 (14 s le paquet complet).
  Chaque commande de la qualification affiche sa durée entre crochets.

## Assemblage des outils

- Vérifié le 19 décembre 2026 avec Bun 1.5.0, `bun compile` refuse la compilation croisée.
  Construire la liaison AOT avec la coquille sur le poste cible et tester le binaire du paquet avec `test/electron/verifier-aot.mjs`.
- Les outils (Claude Code, Codex, Grok Build, FFmpeg et ffprobe) sont distribués séparément.
  Ils ne vont pas dans le paquet de l'app. `desktop/outils/assembler.ts` les assemble sur Mac en développement et sous Ubuntu pour Windows
  (`bun install --frozen-lockfile --ignore-scripts --os --cpu`), décompresse Grok et retire `node_modules/.bin`
  (des liens, que le tar de Windows refuse). Ils sont distribués dans la release `outils-<empreinte>`
  avec un index signé, avant la coquille, après les avoir démarrés sous Windows x64.
  Seule la cible `win32-x64` est publiée. `bun run app` prépare les outils `darwin-arm64` localement.
- Depuis la recette 3, l’empreinte (`desktop/src/outils-recette.ts`) couvre `RECETTE`, `CIBLES`, les fichiers
  `package.json` et `bun.lock` de `scripts/acp` ainsi que `construire.sh`, `sources.txt`, `NOTICE.txt` et
  `unicode.txt` de `desktop/outils/video`. Monter `RECETTE` si l’assemblage change sans modifier ces fichiers.
  Vérifié le 16 décembre 2026, garder ces fichiers en LF dans `.gitattributes`. Avec CRLF l’empreinte
  Windows diffère du lot Linux. Un essai avec des outils assemblés sur la machine cible masque cette panne.
  Sous Windows, Meson a besoin de windres et libvpx de CROSS et LD pour utiliser MinGW jusqu’à la liaison.
- Vérifié le 28 décembre 2026, `node --test --test-timeout` s’applique aussi à chaque fichier entier. Sous Windows, les essais Electron durent
  5 à 7 fois plus longtemps que sur un Mac récent : `studio.mjs` et `liaison.mjs` dépassaient 120 s, sans dire quel essai restait.
- Pour chaque changement d’Electron, mettre à jour `desktop/outils/sources-electron.sh` et `FFmpeg.txt` ensemble.
  Vérifié le 16 décembre 2026, les dates de l’archive Gitiles peuvent varier. Contrôler l’arbre Git et le correctif.

## Fusibles Electron (vérifié le 16 décembre 2026)

`build.electronFuses` coupe dans l'app livrée `RunAsNode`, `NODE_OPTIONS` et `--inspect`, et n'accepte que
`app.asar` : le binaire signé ne peut plus servir à lancer un autre programme. La signature ad hoc reste valide
(`codesign --verify --deep --strict`). `@electron/fuses read --app <app>` relit l'état. electronegativity n'est pas
utilisé : aucune version depuis mars 2023. Les tests Electron lancent le binaire de `node_modules`, sans fusibles.

## Versions et historique Git

- Vérifié le 16 décembre 2026 sur la pile de la plaquette, `pull_request.base.sha` peut rester sur l’ancienne
  base après la mise à jour des branches. Dans la CI des PR, comparer la version au premier parent
  du commit de fusion testé (`HEAD^1`). Sur un push, conserver `github.event.before`.
- Vérifié le 16 décembre 2026, ce dépôt Git utilise SHA-256. Garder les 64 caractères des identifiants de commit
  pour la préparation et la vérification des releases. Le dépôt jetable de test doit aussi utiliser ce format.
- Electron est épinglé (`desktop/package.json`). À chaque version de sécurité de sa branche, une PR qui ne monte que
  lui. Rejouer la mise à jour sur Mac et Windows. La version du Studio attend la PR de release.
