# AGENTS.md — ClipClap

Consignes pour tout agent de code (Claude Code, Codex…) qui travaille dans ce dépôt.
`CLAUDE.md` est un lien symbolique vers ce fichier, et `.claude/skills` pointe sur `.agents/skills` :
il n'y a qu'une seule source. Les choix visuels sont dans [DESIGN.md](DESIGN.md).

L’introduction du README présente le studio aux utilisateurs et `SETUP.md` les guide dans son installation. Écris le reste de la documentation du dépôt pour l’agent qui le maintient.

## Règles à lire selon la tâche

Avant d’intervenir, lis les fichiers concernés. Les chemins cités dans les règles partent de la racine du dépôt.

| Sujet | Règles |
|---|---|
| Liaison locale, comptes, modèles, TikTok, envoi ou récupération de médias, essai IA réel | [ACP](.agents/rules/acp.md) |
| Tests Electron et Playwright, simulation hors ligne, captures, fenêtres et fermeture | [Chromium](.agents/rules/chromium.md) |
| Stockage, réglages, migration de profil, sauvegarde et restauration | [Migration](.agents/rules/migration.md) |
| Versions, CI, Electron épinglé, assemblage des outils, installateurs, mise à jour et page publique | [Distribution](.agents/rules/distribution.md) |

## Projet

Application de bureau « ClipClap » (Electron, Mac et Windows) : elle aide un créateur, non développeur,
à refaire une vidéo TikTok virale avec des personnages IA (fruits, parfums, objets humanoïdes…).
Vite construit le Studio, le Kit, l’atelier de production et la transcription dans `.output/studio`. Electron les sert depuis
`desktop/` sous `studio://app`. L'ancienne extension reste figée dans le dépôt privé d'origine : on ne la maintient plus ici.

1. **Source** : lien TikTok ou MP4, 6 images clés, transcription (sous-titres TikTok ou Qwen3-ASR en local).
2. **Adaptation** : Claude (défaut sur Mac) ou ChatGPT via Codex (défaut ailleurs), selon Réglages → Création, en ACP
   pour l’adaptation, les modifications et la rédaction du *package*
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
  entrypoints/transcription.ts    décodage isolé et passages audio pour Qwen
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
  public/               servi tel quel : metaprompt.txt, prompt-miniature.txt, icônes, lib/ (transformers.js)
test/                   Vitest ; fixtures/ = packages d'exemple ; parcours/ = scénarios dans Electron (Playwright)
scripts/preview/        aperçu de la page hors Electron (faux pont Studio)
scripts/acp/            liaison locale compilée avec Bun AOT (ACP, TikTok, relevé Radar et préparation de Qwen)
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
bun run release publish  # sur demande, lancer la publication Windows dans GitHub Actions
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
- **Pas de HTML venu de l'extérieur** : description TikTok, réponses des IA, contenu des pages pilotées sont du texte.
  `{@html}` n'est permis qu'avec `renderMd()` (`src/lib/text.ts`), qui échappe tout avant de mettre en forme.
  La page du studio a accès au pont Electron : une injection y est grave.
- **Un seul exemplaire de chaque texte envoyé aux IA** : `src/public/metaprompt.txt` et `src/public/prompt-miniature.txt`,
  lus à l'exécution. Ne les recopie jamais dans le code (`test/sources.test.js` le vérifie).
  `Metaprompt_V8_BIS.txt` à la racine est la version manuelle (menu 1/2/3), distincte de celle du Studio.
- **Contrat du package** entre le metaprompt (section « TITRES DU PACKAGE ») et `src/lib/parse.ts` :
  on ne change l'un sans l'autre, ni sans fixture et test (skill `studio-contrat-package`).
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

Les essais Electron restent en arrière-plan, sans terminal réel. Voir les [règles Chromium](.agents/rules/chromium.md).

### Essais réservés à la publication (vérifié le 17 décembre 2026)

- `bun run ci` ne lance ni `test/electron/film.mjs` avec les vrais outils ni les pilotes de `desktop/essai/`.
  Seuls `bun run ci:mac` et la publication les exécutent. Une PR qui change un libellé, une étape ou l’accès
  aux projets lance `bun run ci:mac`, sinon la release échoue sur le Mac (0.11.0, corrigée par #166).
- `publish` teste le commit de la release fusionnée : une release dont un essai échoue ne se republie pas.
  Corrige sur `main`, puis monte à la main une PR de release patch sur `codex/release-studio` (version du bureau,
  `bun.lock`, `CHANGELOG.md` avec `<!-- base <main> canal <canal> -->`). `release patch` refuse tant que
  la précédente attend. Vérifie avec `bun scripts/ci/check-version.mjs <sha de main> codex/release-studio` après commit.

### Export (vérifié le 14 décembre 2026)

- Pour un changement d’export, de découpage du package, de production, de durées ou de scripts,
  lance `bun run ci --montage` avec Bash ou cmd.exe sous Windows et FFmpeg système (libx264, libvpx-vp9,
  AAC) et ffprobe dans le PATH. Après une construction déjà vérifiée, `bun run test:montage` suffit.
  Vérifié le 16 décembre 2026, le FFmpeg minimal du Studio ne fournit pas `-hash` aux scripts de secours.
  Le test exporte les fichiers dans un dossier jetable et y exécute le script créé par le Studio.
  Il vérifie les raccords sonores et la sortie selon
  la présence du filtre `subtitles`. Il lance le BAT sous Windows, le SH ailleurs, sans contacter les sites IA.

## Application de bureau (vérifié le 16 décembre 2026)

L’application `desktop/` (Electron 46.0.0-beta.4 épinglé) sert le build Vite sous l'origine fixe `studio://app`, sur la session
par défaut : IndexedDB, réglages et verrou survivent à un changement du dossier servi. Le schéma est déclaré
`standard` et `secure` avant `ready`, sinon `navigator.locks`, le cache de Whisper et les API sécurisées manquent.
- Pour Node, l'origine d'une URL `studio://…` vaut `null` : comparer protocole et hôte (`estStudio`), jamais `.origin`.
- La CSP de la coquille doit garder `blob:` et `data:` dans `connect-src` (fichiers envoyés, médias reçus de la liaison) et
  `'wasm-unsafe-eval'` (Whisper). `test:electron` échoue si l'un manque.
- Hors paquet, `bun run app` utilise le profil « ClipClap (développement) », distinct de l’app installée :
  les deux s’ouvrent en même temps sans partager verrou ni projets. `STUDIO_DONNEES` choisit un autre dossier.
- Le choix du dossier de sortie reste dans `sortie.json` côté bureau. La page conserve un identifiant révocable.
  Un ancien `__outDir` demande une nouvelle sélection. Les archives n’exportent aucune autorisation.
  Vérifié en décembre 2026, une écriture partielle exige de reprendre au nombre d’octets réellement écrits.
- La page ne transmet jamais un chemin absolu ni un programme : la coquille choisit les dossiers et refuse les appels
  qui ne viennent pas du cadre principal de sa fenêtre.
- Déclarer toute commande de `window.studio` dans `src/lib/platform/contrat.ts`, valider ses arguments côté bureau et tester le refus.

## Ne pas toucher sans raison

- `src/public/lib/` (transformers.js embarqué), `.output/`, `bun.lock` à la main.
- `.github/workflows/publier.yml`, les clés de signature et le canal de mise à jour des utilisateurs.

## Git et livraison

- Travaille dans un worktree depuis `origin/main`, jamais directement sur `main`.
- Messages de commit et descriptions de PR **en français** : un titre court, puis ce qui change et pourquoi.
- Ne monte jamais la version du Studio dans une PR ordinaire. Ne modifie pas non plus le changelog.
  Pour préparer une release sur demande, suis la skill `studio-livrer-version`.
- La description de PR finit par « Vérifié » (commandes et contrôles faits) et « Pas vérifié » (ce qui demande l'app installée).
- Pour le bureau, la liaison, les outils ou la distribution, lance `bun run ci:mac` sur le commit propre.
  Si Windows ou les chemins et outils communs sont touchés, ajoute la qualification Windows avant fusion.
  Voir [Distribution](.agents/rules/distribution.md) pour les commandes et les contrôles.

## Skills

Dans `.agents/skills/` (lus par Codex, et par Claude Code via `.claude/skills`) :

| Skill | Quand |
|---|---|
| `studio-ecran` | ajouter ou modifier un écran, un composant, un texte de l'interface |
| `studio-contrat-package` | toucher au metaprompt, au format du package ou à `parse.ts` |
| `studio-verifier-interface` | voir une page construite, faire des captures, vérifier un écran |
| `studio-livrer-version` | gates, numéro de version, PR, CI et Release |
| `studio-diagnostiquer-ia` | isoler une panne ACP, un refus de compte ou une génération interrompue |
| `studio-optimiser-ci` | mesurer et réduire les délais de CI ou de qualification à couverture constante |
| `revue` | critique et audit de la plaquette avec le modèle courant, ou comparaison des revues locales |

### Revue de la plaquette

Utilise la skill `revue` dans la session courante. `bun run plaquette` produit les captures seules.
`bun run revue:historique` reconstruit le tableau local sans lancer d’évaluation.

Vérifié en décembre 2026, l’installateur Claude d’Impeccable 4.13.16 a remplacé le lien `.claude/skills`
par un dossier lors d’un essai isolé. Utilise `bun run impeccable:install` pour installer la skill seule
dans `.agents/skills/impeccable` sans toucher au lien ni activer de hook.

### Services hors ligne (vérifié en décembre 2026)

Le double de `fetch` dans Electron et les règles DNS de Chromium ne couvrent pas les processus Bun.
Pour un parcours hors ligne, `lancerElectron` compile `test/electron/services-hors-ligne.mjs` avec le même
point d’entrée de services. Le processus Qwen écoute la fermeture de son entrée standard. En cas d’échec,
`process.exitCode = 1` seul a laissé Electron attendre plus de 30 s. Garder la sortie explicite.

### Son du montage Windows (vérifié 2026-12-14)

Dans le BAT, `findstr audio "%work%/audio.txt"` cherche `audio.txt` hors du sous-dossier
et remplace les voix par du silence. Lire la sortie de ffprobe avec une redirection et des
antislashs. Vérifier le niveau du PCM décodé dans la CI Windows, la présence de la piste AAC ne suffit pas.

### Transcription locale (vérifié 2026-12-14)

Avec le Transformers.js embarqué et whisper-base q8, WebGPU a produit un texte multilingue incohérent
sans exception sur une phrase française que WASM transcrit correctement. Avant d’activer un autre moteur,
comparer le texte obtenu sur le même audio. Un repli sur erreur ne suffit pas.

Les fichiers servis sous `src/public/lib/` sont Transformers.js 3.8.1 et le moteur WebAssembly
ONNX Runtime Web. Le worker les charge depuis l’application. Whisper Base reste utilisé pour le contrôle des dialogues et l’aperçu web.
La source dans Electron utilise Qwen3-ASR via `desktop/src/moteur/qwen.ts`. Vérifié en décembre 2026 sur un TikTok long, un flux DASH 1080p sans audio peut être lu sans erreur. Si TikTok annonce des pistes audio séparées, préférer le MP4 complet. `bun run ci` compare le contenu construit aux sources.

### Identité des images (vérifié en décembre 2026)

Deux scènes avec le même fichier ont la même URL `/media/…` dans Electron. Pour naviguer dans la galerie,
identifier la vignette par sa clé de sortie (`job.out`). Le parcours de validation utilise quatre images identiques.

### Raccord principal (vérifié le 20 décembre 2026)

Sur un essai réel, Grok Build 1.0.112 a fait tomber un compteur de six secondes à zéro en moins de trois secondes.
Garde le délai dans la réplique. Pour une manipulation, compare les mains de l’image de départ au geste demandé
avant de relancer une vidéo. Le raccord principal décrit le départ pour l’image et les deux états pour la correction vidéo.

### Cadence du montage (vérifié le 20 décembre 2026)

Trois prises Grok de 145 images à 24 i/s donnent chacune 181 images à 30 i/s. Avec l’horloge MP4 de
1 000 Hz, le montage sans incrustation a perdu une fraction de milliseconde aux raccords et échoué au
contrôle de cadence. Garder une horloge multiple de 30 pour les plans préparés et changer la clé de
cache des scripts quand leur recette change. Une mire fixe seule ne reproduisait pas le défaut.

### Contrôle visuel (vérifié le 20 décembre 2026)

Sur les prises Grok, la grille de 16 vues a permis à Codex de repérer une médaille en double.
Pour le décompte de six secondes, le premier essai a manqué le défaut. Avec l’intervalle entre les
vues et la consigne de vérifier le décompte, Codex a signalé le zéro vers 2,8 s. Ces alertes restent
des indications pour la relecture. Ne pas déclencher de génération à partir d’une alerte.
