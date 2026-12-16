# AGENTS.md — ClipClap

Consignes pour tout agent de code (Claude Code, Codex…) qui travaille dans ce dépôt.
`CLAUDE.md` est un lien symbolique vers ce fichier, et `.claude/skills` pointe sur `.agents/skills` :
il n'y a qu'une seule source. Les choix visuels sont dans [DESIGN.md](DESIGN.md).

L’introduction du README présente le studio aux utilisateurs et `SETUP.md` les guide dans son installation. Écris le reste de la documentation du dépôt pour l’agent qui le maintient.

## Projet

Application de bureau « ClipClap » (Electron, Mac et Windows) : elle aide un créateur, non développeur,
à refaire une vidéo TikTok virale avec des personnages IA (fruits, parfums, objets humanoïdes…).
Vite construit le Studio, le Kit, l’atelier de production et la transcription dans `.output/studio`. Electron les sert depuis
`desktop/` sous `studio://app`. L'ancienne extension reste figée dans le dépôt privé d'origine : on ne la maintient plus ici.

1. **Source** : lien TikTok ou MP4, 6 images clés, transcription (sous-titres TikTok ou Whisper en local).
2. **Adaptation** : échange via ACP avec Claude Code ou Codex. Les réglages choisissent séparément l’IA pour l’adaptation et celle qui rédige le *package*
   (texte structuré : personnages, scènes, prompts, répliques, miniature).
3. **Production** : Codex via ACP (planches, images, miniature) et Grok Build via ACP (vidéos).
4. **Montage** : création du MP4 avec FFmpeg intégré, sous-titres SRT et scripts de secours (`montage.sh` sous Mac, `montage.bat` sous Windows).

Contraintes qui ne bougent pas : pas de serveur ni de compte (tout en local), un seul utilisateur,
**ordinateur uniquement** (1 180 px de large au minimum), **thème sombre uniquement**, Mac et Windows.

Stack : Vite 8, Svelte 5 en runes, TypeScript strict, Tailwind v4, Biome, Vitest + happy-dom, Bun.

```
src/
  entrypoints/studio/   page du studio (studio.html à la racine, main.ts)
  entrypoints/kit/      page du Kit (kit.html à la racine, main.ts)
  entrypoints/atelier.svelte.ts   production sans la fenêtre du Studio
  entrypoints/transcription.ts    transcription isolée avec Whisper
  components/           écrans Svelte (App, Sidebar, CreateView, ProduceView, SettingsView, HelpView…)
  components/produce/   blocs de l'écran Produire (avancement, à régler, inspecteur de scène, livrables…)
  components/create/    blocs de l'écran Créer (source, transcription, choix d'adaptation, proposition)
  components/ui/        primitives : Button, FileButton, Switch, StatusBadge, Notice (seules à porter couleur et rayon d'un contrôle)
  components/ui.ts      classes des éléments natifs (field, card, label, hint, segment)
  components/Kit.svelte page Kit UI (entrypoints/kit) : tous les composants, à tenir à jour
  lib/                  logique sans interface : parse.ts (package), production.svelte.ts, draft.svelte.ts,
                        acp.ts (liaison locale), tiktok.ts, montage.ts,
                        platform.ts, text.ts, refs.ts, states.ts, db.ts (accès aux projets du moteur)
  styles/theme.css      jetons du thème (@theme Tailwind)
  public/               servi tel quel : metaprompt.txt, prompt-imagine.txt, icônes, lib/ (transformers.js)
test/                   Vitest ; fixtures/ = packages d'exemple ; parcours/ = scénarios dans Electron (Playwright)
scripts/preview/        aperçu de la page hors Electron (faux pont Studio)
scripts/acp/            liaison locale en Node (ACP, lecture TikTok), lancée par la coquille à chaque port ouvert
desktop/                application Electron qui sert le build Vite sous studio://app, pont restreint
src/lib/platform/contrat.ts  contrat typé de la page avec le preload
```

## Commandes

```bash
bun install          # installe l’interface et le workspace desktop/ avec le verrou racine
bun run dev          # Vite sur 127.0.0.1, /studio.html et /kit.html avec les doubles de l’aperçu
bun run build        # .output/studio : le contenu que la coquille desktop/ sert et embarque
bun run preview      # construit puis sert les pages avec un faux pont Studio : http://127.0.0.1:4173/studio.html et /kit.html
bun run ci           # suite complète locale avant de pousser une PR
bun run ci:mac       # après commit, suite locale et qualification de l’application installée sur Mac arm64
bun run ci --montage # ajoute l’export et le rendu avec les scripts de secours
bun run lint         # Biome (lint + format) ; bun run format pour corriger
bun run check        # svelte-check, avertissements comptés comme erreurs
bun run test         # Vitest
bun run test:parcours  # après les deux builds, scénarios complets dans Electron (Playwright)
bun run test:montage # après les deux builds, export réel dans Electron puis montage.sh avec FFmpeg et ffprobe (Mac/Linux)
bun run release status   # état de la release et du canal signé
bun run release preview  # notes proposées sans pousser
bun run release patch    # sur demande, préparer la PR de release (minor pour une nouveauté)
bun run release publish  # uniquement sur demande de publication, depuis un Mac Apple Silicon
bun run app          # construit le studio et l'ouvre dans la coquille Electron (desktop/)
bun run test:electron  # après build et `bun run --cwd=desktop build` : le studio dans Electron (Playwright)
bun run --cwd=desktop paquet  # après build : paquets de la coquille dans desktop/paquets (zip et dmg sous Mac, NSIS sous Windows)
```

Pendant les retouches, cible les tests utiles (exemples dans « Tests »). Avant de pousser, vérifie la suite
complète une seule fois sur l’état final du worktree. Choisis `bun run ci`, ou directement `bun run ci:mac`
après commit si la qualification Mac s’applique. Cette dernière inclut `bun run ci` dans une copie isolée.
N’enchaîne pas les deux. La suite installe les dépendances avec le verrou racine, lance le lint, les contrôles de types
et Vitest, construit et vérifie le contenu et la coquille,
puis exécute les tests Electron et tous les parcours. En cas d’échec, corrige puis rejoue la suite.
Pour une PR ordinaire du dépôt, GitHub peut ne vérifier que les versions. Un voyant vert ne remplace pas cet essai local.
Une interface modifiée se vérifie aussi à l'œil (skill `studio-verifier-interface`).

## Svelte 5

- Runes seulement : `$state`, `$derived`, `$props`, `$effect`. Jamais `export let`, `$:`, stores, `on:click`, `<slot>`.
- `$derived` (ou `$derived.by`) pour toute valeur calculée ; `$effect` en dernier recours, sans écrire d'état qu'un
  `$derived` pourrait donner. Un `$effect` qui pose un écouteur ou un minuteur rend sa fonction de nettoyage.
- Événements en attributs (`onclick={…}`), écouteurs globaux par `<svelte:window>` ou un `$effect` avec nettoyage.
- `{#each}` toujours avec une clé stable (`(j.id)`), jamais l'index si la liste bouge.
- Snippets (`{#snippet}` / `{@render}`) plutôt que des composants pour une répétition locale.
- L'état partagé vit dans des classes `*.svelte.ts` de `src/lib/` (`production`, `draft`, `settings`) ; un composant lit,
  appelle des méthodes, ne réimplémente pas la logique.
- Si le MCP Svelte est disponible, passe `svelte-autofixer` sur le code Svelte écrit.

## Règles du projet

- **Texte de l'interface en français**, au tutoiement, en mots simples (l'utilisateur n'est pas développeur).
  Un bouton dit ce qu'il fait ; une erreur dit quoi faire. Voir DESIGN.md, « Texte ».
- **Une seule action principale** (`<Button variant="primary">`) visible par écran ou par carte. Jamais un état porté par la couleur seule.
- **Pas de HTML venu de l'extérieur** : description TikTok, réponses de Claude, contenu des pages pilotées sont du texte.
  `{@html}` n'est permis qu'avec `renderMd()` (`src/lib/text.ts`), qui échappe tout avant de mettre en forme.
  La page du studio a accès au pont Electron : une injection y est grave.
- **Un seul exemplaire de chaque texte envoyé aux IA** : `src/public/metaprompt.txt`, `src/public/prompt-imagine.txt` et `src/public/prompt-miniature.txt`,
  lus à l'exécution. Ne les recopie jamais dans le code (`test/sources.test.js` le vérifie).
  `Metaprompt_V8_BIS.txt` à la racine est la version manuelle (menu 1/2/3), distincte de celle du Studio.
- **Contrat du package** entre le metaprompt (section « TITRES DU PACKAGE ») et `src/lib/parse.ts` :
  on ne change l'un sans l'autre, ni sans fixture et test (skill `studio-contrat-package`).
- **ACP** (vérifié le 14 décembre 2026) : le port natif de `src/lib/acp.ts` lance `scripts/acp/hote.mjs`.
  Conserver le contrôle des abonnements après `session/new` (Codex peut répondre `unknown` avant).
  Pour tester le metaprompt complet, prévoir plus de trois minutes et vérifier les résultats avant toute relance.
  Vérifié le 15 décembre 2026, Claude peut annoncer `default` malgré la demande de Sonnet à l’ouverture.
  Confirmer la sélection via `session/set_config_option` et relire les niveaux de réflexion renvoyés,
  qui dépendent du modèle chez Codex.
  Grok Build 1.0.112 (vérifié le 15 décembre 2026) peut terminer avec `end_turn` après un refus vidéo
  en mode zéro rétention. Contrôler la confidentialité avant envoi et attendre l’outil terminé et le MP4.
  Limiter la permission à `allow-once` pour l’appel vidéo de la scène et ses fichiers temporaires.
  Les clés de stockage historiques `gpt` désignent désormais la voie Codex.
- **Vidéo Grok** (vérifié le 15 décembre 2026) : la génération passe uniquement par ACP.
- **Source TikTok** (vérifié le 16 décembre 2026) : la liaison locale lit la page, les sous-titres et la vidéo
  (`scripts/acp/tiktok.mjs`), sans onglet, script de contenu ni accès aux sites TikTok. Le serveur vidéo exige
  les témoins posés par la page (`tt_chain_token`) et le `referer` TikTok. Ce module n’utilise que Node :
  l’application de bureau l’appelle tel quel.
- **Mac et Windows** : raccourcis par `modKey()`, chemins et exemples par `src/lib/platform.ts`, montage en `.sh` et `.bat`.
- **Données enregistrées** : SQLite dans le processus du moteur, médias sous `originaux/`, réglages via `window.studio.stockage`. Une clé renommée ou retirée continue d'être lue ou est nettoyée (voir `loadSettings`) : les utilisateurs
  mettent à jour sans perdre leurs projets.
- Signale dans la PR tout accès supplémentaire au réseau, au disque ou aux fonctions du système.

## Tests

- Vitest dans `test/*.test.js`, environnement happy-dom. Les fixtures de package sont dans `test/fixtures/`.
- Un test dit **pourquoi** le comportement compte (commentaire ou nom de test), et doit échouer si la règle métier change.
  Un correctif arrive avec un test qui échoue sans lui ; vérifie-le en remettant le bug un instant.
- La logique testable va dans `src/lib/` en fonctions pures (ex. `cleanTitle`, `remaining`, `remedies`, `previewPackage`),
  les composants restent minces.
- Ce qui ne se teste pas hors de l’app installée (notifications, dossier choisi) se signale dans la PR,
  rubrique « Pas vérifié ».
- Pendant le développement, cible un fichier Vitest (`bun run test test/parse.test.js`) ou un scénario.
  Pour Electron, construis une fois avec `bun run build` et `bun run --cwd=desktop build`, puis reconstruis
  uniquement la partie modifiée. Exemple : `node --test --test-name-pattern='le zoom du contenu' test/electron/studio.mjs`.
  Vérifie le nom et le nombre de tests exécutés. Un filtre sans résultat peut sortir en succès.
- Les essais restent en arrière-plan par défaut. Réserve `STUDIO_VISIBLE=1` au débogage visible demandé.
  Utilise `lancerElectron` de `test/electron/lancement.mjs` pour tout nouveau parcours. Vérifié le 16 décembre 2026
  sur Mac, le zoom au clavier et les captures fonctionnent même avec une fenêtre masquée et non activable.
  Seuls les tests de réouverture utilisent `reouverture: true` pour vérifier la visibilité native sans prendre le focus.
  La CI Linux garde les fenêtres ordinaires sur l’écran virtuel Xvfb.
  Vérifié le 16 décembre 2026, `open -a` active le paquet sur Mac même sans fenêtre visible. Garder `open -g -a`
  dans le test d’association de fichiers.
- Vérifié le 16 décembre 2026 sous Windows, si l’attente de « Nouveau projet » échoue avant le retour de
  `lancer`, le `finally` du test ne s’exécute pas. Electron garde le profil verrouillé (`EBUSY`) et le job peut
  durer 35 minutes. Pour les essais du Studio et de la liaison, utiliser `attendreStudio` dans `test/electron/lancement.mjs`.
- `bun run ci` répartit les parcours Electron en trois processus locaux (`STUDIO_PARTIE=k/3`, un test sur trois chacun) :
  un parcours ne dépend jamais d'un autre ni de leur ordre.
- Tiroir d’activité (vérifié le 16 décembre 2026) : attendre le déplacement à l’écran et la fin du retour.
  Si le tiroir reste ouvert sous Linux, comparer les instantanés de `trace.zip` avant et après `mouseUp`.
  Un geste de 200 px a été interrompu avant le relâchement, avec le style de glissement déjà effacé.
- Vérifié le 16 décembre 2026, Whisper lit quatre JSON en parallèle. Dans le parcours hors ligne sans
  taille annoncée, alimente les quatre entrées du cache. Un refus réseau peut masquer l’erreur JSON attendue.
- Avant de simuler un site IA avec Playwright, lis [les règles Chromium](.agents/rules/chromium.md)
  pour éviter que le premier onglet contacte le site réel.

### Export et sites réels (vérifié le 14 décembre 2026)

- Pour un changement d’export, de découpage du package, de production, de durées ou de scripts,
  lance `bun run ci --montage` avec Bash ou cmd.exe sous Windows et FFmpeg système (libx264, libvpx-vp9,
  AAC) et ffprobe dans le PATH. Après une construction déjà vérifiée, `bun run test:montage` suffit.
  Vérifié le 16 décembre 2026, le FFmpeg minimal du Studio ne fournit pas `-hash` aux scripts de secours.
  Le test exporte les fichiers dans un dossier jetable et y exécute le script créé par le Studio.
  Il vérifie les raccords sonores et la sortie selon
  la présence du filtre `subtitles`. Il lance le BAT sous Windows, le SH ailleurs, sans contacter les sites IA.
- Pour un essai demandé sur les sites IA, utiliser un film et des conversations dédiés. En cas d’échec,
  vérifier le dernier tour et les pièces jointes avant toute relance. Rejouer localement le HTML reçu
  ou récupérer les médias déjà générés quand ils suffisent. Ne versionner que des reproductions réduites
  et anonymisées. Distinguer dans la PR le ZIP essayé, les reprises manuelles et les étapes rejouées sur le correctif.

## Application de bureau (vérifié le 16 décembre 2026)

L’application `desktop/` (Electron 46.0.0-beta.4 épinglé) sert le build Vite sous l'origine fixe `studio://app`, sur la session
par défaut : IndexedDB, réglages et verrou survivent à un changement du dossier servi. Le schéma est déclaré
`standard` et `secure` avant `ready`, sinon `navigator.locks`, le cache de Whisper et les API sécurisées manquent.
- Pour Node, l'origine d'une URL `studio://…` vaut `null` : comparer protocole et hôte (`estStudio`), jamais `.origin`.
- La CSP de la coquille doit garder `blob:` et `data:` dans `connect-src` (fichiers envoyés, médias reçus de la liaison) et
  `'wasm-unsafe-eval'` (Whisper). `test:electron` échoue si l'un manque.
- Le choix du dossier de sortie reste dans `sortie.json` côté bureau. La page conserve un identifiant révocable.
  Un ancien `__outDir` demande une nouvelle sélection. Les archives n’exportent aucune autorisation.
  Vérifié en décembre 2026, une écriture partielle exige de reprendre au nombre d’octets réellement écrits.
- La page ne transmet jamais un chemin absolu ni un programme : la coquille choisit les dossiers et refuse les appels
  qui ne viennent pas du cadre principal de sa fenêtre.
- Déclarer toute commande de `window.studio` dans `src/lib/platform/contrat.ts`, valider ses arguments côté bureau et tester le refus.
- Le dossier de données s'appelle `ClipClap` (Application Support sous Mac, `%LOCALAPPDATA%` sous Windows).
  Vérifié le 16 décembre 2026, `desktop/src/donnees.ts` renomme au premier lancement l'ancien `Studio local app`
  (nom d'avant ClipClap). Les médias y sont rangés par chemin relatif et la liaison recrée son lien quand les chemins changent.
- Depuis le passage à ClipClap (`productName`, `appId` `fr.clipclap.app`, `ClipClap.app`, fichiers `ClipClap-<version>-…`),
  les versions « Studio local » déjà installées ne se mettent plus à jour seules : `preparerMac` refuse un autre nom de bundle
  ou d'identifiant. Seule la base IndexedDB `studio-local` garde l'ancien nom : c'est celle des anciens profils, que
  `src/lib/db.ts` copie une fois dans SQLite. Les sauvegardes s'écrivent en `.clipclap` au format `clipclap/1` ;
  l'extension `.studio-local` et le format `studio-local/1` se restaurent toujours. Vérifié le 16 décembre 2026,
  `desktop/outils/video/NOTICE.txt` nomme ClipClap : l'empreinte des outils a changé, la prochaine release assemble
  et publie un nouveau lot d'outils.

### Migration des projets (vérifié le 16 décembre 2026)

- Sous Electron, `src/lib/db.ts` copie une seule fois les magasins `pkgs`, `media`, `state` depuis IndexedDB au démarrage.
  Après bascule, `studio.sqlite` fait foi. L’ancienne base reste intacte. L’aperçu web garde son stockage IndexedDB.
  La migration locale préserve les demandes à récupérer. Une restauration portable les retire.
- Dans les essais de migration, comparer les noms, dates et octets des fichiers. Pour vérifier le remplacement
  d’une image, comparer deux propriétés `img.src`. L’attribut relatif `/media/…` diffère de la propriété absolue dès le départ.

### Essai du moteur (vérifié le 16 décembre 2026)

- Dans le point d’entrée ESM de l’essai, utiliser `void app.whenReady().then(...)`. Avec Electron 46 bêta 4
  sous macOS, `await app.whenReady()` au niveau du module a bloqué le démarrage jusqu’au délai de 40 s.

### Distribution et mise à jour de la coquille (vérifié le 16 décembre 2026)

- Vérifié le 16 décembre 2026, le dépôt s'appelle `navidemad/clipclap` (ex `studio-tiktok`, dont GitHub redirige
  les liens git et de release, pas la page). La page de téléchargement `navidemad.github.io/clipclap` est servie
  en mode « legacy » depuis la branche `codex/studio-pages`, copie manuelle du contenu de `site/` : fusionner `site/`
  sur main ne la met pas en ligne. `site/telechargement.js` compare `browser_download_url` à l'adresse du dépôt :
  après un renommage, la page publiée n'affiche plus que le lien de secours tant que cette branche n'est pas mise à jour.
- Pour un changement de bureau, de liaison, d’outils ou de distribution, exécute `bun run ci:mac` sur le
  commit propre dans le worktree Apple Silicon. Cette commande inclut `bun run ci` et garde le ZIP et le DMG
  dans `.output/ci-mac/<commit>`. Elle ne pousse rien et ne déclenche aucun workflow.
- Si le changement touche Windows, son installateur ou des outils et chemins communs aux deux systèmes,
  lance aussi `gh workflow run desktop.yml --ref <branche>` avant fusion. Ce workflow manuel qualifie
  Windows sans publier. Aucun runner Mac n’est requis. Les PR ordinaires d’interface restent sur `bun run ci`.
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
  `publier.yml` attend le commit complet et l’empreinte des fichiers testés. Il réserve la clé à la signature
  après les tests Windows et publie le canal en dernier. Ne pas déclencher ce workflow à la main.
- Vérifié le 16 décembre 2026, définir `STUDIO_OUTILS_REELS` pour inclure le film complet dans l’essai de mise à jour.
  Les deux paquets utilisent la version d’Electron épinglée dans `desktop/package.json`.
  Le [parcours installé](docs/architecture/qualification-46.md) restaure un film avant de lancer la production d’un autre.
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

### Liaison et outils IA dans l'app (vérifié le 16 décembre 2026)

- Les outils (Node 26, Claude Code, Codex, Grok Build, FFmpeg et ffprobe) dépassent 1 Go par système.
  Ils ne vont pas dans le paquet de l'app. `desktop/outils/assembler.ts` les assemble sur Mac ou, pour l’essai Windows, sous Ubuntu
  (`bun install --frozen-lockfile --ignore-scripts --os --cpu`), décompresse Grok et retire `node_modules/.bin`
  (des liens, que le tar de Windows refuse). Ils sont distribués dans la release `outils-<empreinte>`
  avec un index signé, avant la coquille, après les avoir démarrés sous macOS arm64 et Windows x64.
  Les seules cibles de l’application et des outils sont `darwin-arm64` et `win32-x64`.
- Depuis la recette 3, l’empreinte (`desktop/src/outils-recette.ts`) couvre `RECETTE`, `CIBLES`, les fichiers
  `package.json` et `bun.lock` de `scripts/acp` ainsi que `construire.sh`, `sources.txt`, `NOTICE.txt` et
  `unicode.txt` de `desktop/outils/video`. Monter `RECETTE` si l’assemblage change sans modifier ces fichiers.
  Vérifié le 16 décembre 2026, garder ces fichiers en LF dans `.gitattributes`. Avec CRLF l’empreinte
  Windows diffère du lot Linux. Un essai avec des outils assemblés sur la machine cible masque cette panne.
  Sous Windows, Meson a besoin de windres et libvpx de CROSS et LD pour utiliser MinGW jusqu’à la liaison.
- Pour chaque changement d’Electron, mettre à jour `desktop/outils/sources-electron.sh` et `FFmpeg.txt` ensemble.
  Vérifié le 16 décembre 2026, les dates de l’archive Gitiles peuvent varier. Contrôler l’arbre Git et le correctif.
  Dans un nouveau worktree, construire le contenu et `desktop/out/main.js` avant les essais de montage Electron.
  Sinon macOS ouvre une alerte bloquante pour chaque lancement.
- L'app télécharge les outils au premier lancement et les extrait avec le tar du système dans
  `userData/outils/<empreinte>`. Chaque port de la page lance `node hote.mjs studio://app/` dans
  `userData/liaison/<version>-<empreinte>` : scripts de cette version, lien (jonction sous Windows) vers les
  `node_modules` des outils, `installation.json`. Les ruptures reprennent les messages de Chrome, que `acp.ts` traduit.
- Vérifié le 16 décembre 2026, préparer les scripts une seule fois par lancement. Recréer ce dossier entre
  deux demandes rapprochées supprime le répertoire de travail de l’hôte précédent, encore utilisé sous Windows.
  Pour servir un profil temporaire Windows, comparer la racine obtenue par `realpathSync.native` aux fichiers
  résolus par `fs.promises.realpath` afin de traiter pareillement les alias courts du dossier temporaire.
- Fermer un port ferme l'entrée de l'hôte, puis arrête son groupe de processus (Mac) ou son arbre (`taskkill /t`).
- « Connecter » écrit `connexion-<agent>.command` (Mac) ou `.cmd` (Windows) et l'ouvre avec `shell.openPath` :
  la page ne choisit que le service. Dans un `.cmd`, `%` se double même entre guillemets.
- Hors paquet : `STUDIO_OUTILS` (dossier assemblé, rien n'est téléchargé) et `STUDIO_LIAISON` (scripts).
  `STUDIO_OUTILS_REELS=<dossier> node --test test/electron/liaison.mjs` lance le vrai hôte avec le vrai Codex.

### Fusibles Electron (vérifié le 16 décembre 2026)

`build.electronFuses` coupe dans l'app livrée `RunAsNode`, `NODE_OPTIONS` et `--inspect`, et n'accepte que
`app.asar` : le binaire signé ne peut plus servir à lancer un autre programme. La signature ad hoc reste valide
(`codesign --verify --deep --strict`). `@electron/fuses read --app <app>` relit l'état. electronegativity n'est pas
utilisé : aucune version depuis mars 2023. Les tests Electron lancent le binaire de `node_modules`, sans fusibles.

### Fermeture de l'app (vérifié le 16 décembre 2026)

- Pendant le travail, fermer la fenêtre la masque si elle peut être rouverte. Quitter explicitement
  demande confirmation (`desktop/src/fermeture.ts`). La page enregistre ensuite son journal et ses réglages, 3 s au plus.
- Le redémarrage proposé par la notification de mise à jour attend que plus rien ne soit en cours.
- À la sortie, `will-quit` arrête les hôtes encore ouverts et force au bout de 3 s ceux qui ignorent SIGTERM :
  sinon un hôte et son agent survivent à l'app. L'installation d'une mise à jour passe après.
- Hors paquet, `STUDIO_FERMETURE=attendre|quitter` répond à la confirmation dans les tests.
  Après « Attendre », simuler « Quitter » et fermer via Playwright. Vérifié le 16 décembre 2026,
  `app.exit()` court-circuite `will-quit` et laisse le faux hôte et son agent détachés en vie.

## Ne pas toucher sans raison

- `src/public/lib/` (transformers.js embarqué), `.output/`, `bun.lock` à la main.
- `.github/workflows/publier.yml`, les clés de signature et le canal de mise à jour des utilisateurs.

## Git et livraison

- Vérifié le 16 décembre 2026 sur la pile de la plaquette, `pull_request.base.sha` peut rester sur l’ancienne
  base après la mise à jour des branches. Dans la CI des PR, comparer la version au premier parent
  du commit de fusion testé (`HEAD^1`). Sur un push, conserver `github.event.before`.

- Travaille dans un worktree depuis `origin/main`, jamais directement sur `main`.
- Vérifié le 16 décembre 2026, ce dépôt Git utilise SHA-256. Garder les 64 caractères des identifiants de commit
  pour la préparation et la vérification des releases. Le dépôt jetable de test doit aussi utiliser ce format.
- Messages de commit et descriptions de PR **en français** : un titre court, puis ce qui change et pourquoi.
- Ne monte jamais la version du Studio dans une PR ordinaire. Ne modifie pas non plus le changelog.
  Pour préparer une release sur demande, suis la skill `studio-livrer-version`.
- La description de PR finit par « Vérifié » (commandes et contrôles faits) et « Pas vérifié » (ce qui demande l'app installée).
- Electron est épinglé (`desktop/package.json`). À chaque version de sécurité de sa branche, une PR qui ne monte que
  lui. Rejouer la mise à jour sur Mac et Windows. La version du Studio attend la PR de release.

## Skills

Dans `.agents/skills/` (lus par Codex, et par Claude Code via `.claude/skills`) :

| Skill | Quand |
|---|---|
| `studio-ecran` | ajouter ou modifier un écran, un composant, un texte de l'interface |
| `studio-contrat-package` | toucher au metaprompt, au format du package ou à `parse.ts` |
| `studio-verifier-interface` | voir une page construite, faire des captures, vérifier un écran |
| `studio-livrer-version` | gates, numéro de version, PR, CI et Release |

### Revue de la plaquette avec Claude Code

`bun run revue` installe Impeccable dans le projet et reconstruit la plaquette. Le lanceur transmet
`scripts/plaquette/prompt.md` à deux sessions Claude Fable indépendantes, une par commande Impeccable
(`critique` puis `audit`, cible `src/components/App.svelte`). Le lanceur exécute lui-même `context` et
`detect` et archive les résultats dans `~/.clipclap/revues/`. `bun run revue:historique` affiche les écarts
sans appeler Claude. Vérifié le 16 décembre 2026, une critique avec deux évaluations déléguées a émis
trois événements `result` dans le même flux Claude. Attends la fin du processus pour retenir la synthèse.

Pour les deux commandes, évalue les écrans du Studio
réunis dans `.output/plaquette/`. Le HTML est la visionneuse. Lis `REVUE.md` et `manifest.json` dans ce dossier,
ouvre les PNG individuels aux deux largeurs et cite les références (ex. `P02-1180`).
Pour l’audit, confronte les fichiers `.aria.yml` aux composants du manifeste, à `DESIGN.md` et aux tests.
Réponds en français, sans modifier l’application ni ses documents. Signale les vues et comportements non vérifiés.

Vérifié en décembre 2026, l’installateur Claude d’Impeccable 4.13.16 a remplacé le lien `.claude/skills`
par un dossier lors d’un essai isolé. Utilise `bun run impeccable:install` pour installer la skill seule
dans `.agents/skills/impeccable` sans toucher au lien ni activer de hook.

### Son du montage Windows (vérifié 2026-12-14)

Dans le BAT, `findstr audio "%work%/audio.txt"` cherche `audio.txt` hors du sous-dossier
et remplace les voix par du silence. Lire la sortie de ffprobe avec une redirection et des
antislashs. Vérifier le niveau du PCM décodé dans la CI Windows, la présence de la piste AAC ne suffit pas.

### Transcription locale (vérifié 2026-12-14)

Avec le Transformers.js embarqué et whisper-base q8, WebGPU a produit un texte multilingue incohérent
sans exception sur une phrase française que WASM transcrit correctement. Avant d’activer un autre moteur,
comparer le texte obtenu sur le même audio. Un repli sur erreur ne suffit pas.

Les fichiers servis sous `src/public/lib/` sont Transformers.js 3.8.1 et le moteur WebAssembly
ONNX Runtime Web. Le worker les charge depuis l’application. Les poids Whisper Base et Small
proviennent de onnx-community sur Hugging Face. `bun run ci` compare le contenu construit aux sources.
