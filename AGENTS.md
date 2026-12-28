# AGENTS.md — ClipClap

Consignes pour tout agent de code (Claude Code, Codex…) qui travaille dans ce dépôt.
`CLAUDE.md` est un lien symbolique vers ce fichier. `.claude/skills`, `.claude/rules` et `.claude/agents` pointent sur
`.agents/skills`, `.agents/rules` et `.agents/agents` : modifie toujours la source. Les choix visuels sont dans [DESIGN.md](DESIGN.md).

L’introduction du README présente le studio aux utilisateurs et `SETUP.md` les guide dans son installation. Écris le reste de la documentation du dépôt pour l’agent qui le maintient.

## Règles à lire selon la tâche

Claude Code charge une règle quand il lit un fichier visé par son en-tête `paths`. Codex ne le fait pas, et une tâche
peut commencer sans ouvrir ces fichiers : lis toi-même la règle du sujet avant d’intervenir.
Les chemins cités dans les règles partent de la racine du dépôt.

| Sujet | Règles |
|---|---|
| Nouvelle fonction, nouveau réglage, arbitrage entre deux comportements | [Principes produit](docs/PRODUCT.md) |
| Contenu extérieur, secret, réseau, disque, droits d’un agent IA, dépense | [Sécurité](docs/SECURITY.md) |
| Liaison locale, comptes, modèles, TikTok, envoi ou récupération de médias, essai IA réel | [ACP](.agents/rules/acp.md) |
| Fenêtre, origine `studio://app`, CSP, pont `window.studio`, dossier de sortie | [Bureau](.agents/rules/bureau.md) |
| Tests Electron et Playwright, simulation hors ligne, captures, fenêtres et fermeture | [Chromium](.agents/rules/chromium.md) |
| Export, montage, sous-titres, raccords, contrôle visuel, transcription | [Médias](.agents/rules/medias.md) |
| Stockage, réglages, migration de profil, sauvegarde et restauration | [Migration](.agents/rules/migration.md) |
| Composants et état partagé | [Svelte](.agents/rules/svelte.md) |
| Versions, CI, Electron épinglé, assemblage des outils, installateurs, mise à jour et page publique | [Distribution](.agents/rules/distribution.md) |

Une découverte durable va dans la règle de son sujet, datée. Ce fichier ne garde que ce qui sert à chaque tâche.

## Projet

Application de bureau « ClipClap » (Electron, Mac et Windows) : elle aide un créateur, non développeur,
à refaire une vidéo TikTok virale avec des personnages IA (fruits, parfums, objets humanoïdes…).
Vite construit le Studio, le Kit, l’atelier de production et la transcription dans `.output/studio`. Electron les sert depuis
`desktop/` sous `studio://app`. L'ancienne extension reste figée dans le dépôt privé d'origine : on ne la maintient plus ici.

1. **Source** : lien TikTok ou MP4, 6 images clés, transcription (sous-titres TikTok ou Qwen3-ASR en local).
2. **Adaptation** : Claude (défaut sur Mac) ou ChatGPT via Codex (défaut ailleurs), selon Réglages → Écriture, en ACP
   pour l’adaptation, les modifications et la rédaction du *package*
   (texte structuré : personnages, scènes, prompts, répliques, miniature).
3. **Production** : Codex via ACP (planches, images, miniature) et Grok Build via ACP (vidéos).
4. **Montage** : création du MP4 avec FFmpeg intégré, sous-titres SRT et scripts de secours (`montage.sh` sous Mac, `montage.bat` sous Windows).

Contraintes qui ne bougent pas : pas de serveur ni de compte (tout en local), un seul utilisateur,
**ordinateur uniquement**, **thème sombre uniquement**, Mac et Windows.

**L’app se juge agrandie.** Elle s’ouvre sur toute la surface de l’écran. Pour tester, capturer ou critiquer l’interface,
utilise la largeur et la hauteur que donne `bun run ecran` sur la machine en cours, jamais une taille écrite en dur.
C’est le seul format à contrôler : aucun utilisateur ne travaille dans une petite fenêtre.

La logique sans interface vit dans `src/lib/`, les primitives d’interface dans `src/components/ui/`. La page Kit
(`src/components/Kit.svelte`) montre tous les composants et se tient à jour avec eux. Le contrat entre la page et le
bureau est `src/lib/platform/contrat.ts`. Les fichiers de `src/public/` sont servis tels quels.

## Commandes

```bash
bun install          # installe l’interface et le workspace desktop/ avec le verrou racine
bun run dev          # Vite sur 127.0.0.1, /studio.html et /kit.html avec les doubles de l’aperçu
bun run build        # .output/studio : le contenu que la coquille desktop/ sert et embarque
bun run preview      # construit puis sert les pages avec un faux pont Studio, sur le premier port libre à partir de 4173 (adresse affichée)
bun run ecran        # largeur et hauteur de l’app agrandie sur l’écran de cette machine, pour tout navigateur de test
bun run ci           # suite complète locale avant de pousser une PR
bun run ci:mac       # après commit, suite locale et qualification de l’application installée sur Mac arm64 (--montage possible)
bun run ci --montage # ajoute l’export et le rendu avec les scripts de secours
bun run lint         # Biome (lint + format) ; bun run format pour corriger
bun run check        # svelte-check, avertissements comptés comme erreurs
bun run test         # Vitest
bun run test:parcours  # après les deux builds, scénarios complets dans Electron (Playwright)
bun run test:montage # après les deux builds, export réel dans Electron puis montage.sh avec FFmpeg et ffprobe (Mac/Linux)
bun run test:film    # après les deux builds, film complet, rendu et montage avec le vrai FFmpeg et la vraie transcription (Mac arm64)
bun run release status   # état de la release et du canal signé
bun run release preview  # notes proposées sans pousser
bun run release patch    # sur demande, préparer la PR de release (minor pour une nouveauté)
bun run release publish  # sur demande, lancer la publication Windows dans GitHub Actions
bun run fusionner 12 13  # sur demande, fusionner une pile de PR dans l’ordre (--plan pour voir sans agir)
bun run maj          # depuis le dossier principal, prendre main après une fusion
bun run ranger       # worktrees déjà sur main ; --retirer seulement avec l’accord de l’utilisateur
bun run app          # construit le studio et l'ouvre dans la coquille Electron (desktop/)
bun run app:dev      # la même app, pages servies par Vite : une retouche de src/ s’affiche sans relancer ni perdre l’écran ouvert
bun run app:simulee  # l’app sur un vrai film avec un faux Happy Wan et un faux Dreamina : chaque étape payante se clique sans dépense, profil jetable
bun run visite       # la même app, visitée toute seule : chaque écran et ses sous-réglages capturés dans .output/visite/Studio.html
bun run atelier <relever|lire|assembler|essayer> --tour N  # page où l’utilisateur note ses remarques écran par écran (skill studio-atelier)
bun run test:electron  # après build et `bun run --cwd=desktop build` : le studio dans Electron (Playwright)
bun run --cwd=desktop paquet  # après build : paquets de la coquille dans desktop/paquets (zip et dmg sous Mac, NSIS sous Windows)
```

Pendant les retouches, cible les tests utiles (exemples dans « Tests »). Avant de pousser, vérifie la suite
complète une seule fois sur l’état final du worktree. Choisis `bun run ci`, ou directement `bun run ci:mac`
après commit si la qualification Mac s’applique. Cette dernière inclut `bun run ci` dans une copie isolée.
N’enchaîne pas les deux. La suite installe les dépendances avec le verrou racine, lance le lint, les contrôles de types
et Vitest, construit et vérifie le contenu et la coquille,
puis exécute les tests Electron et tous les parcours. En cas d’échec, corrige puis rejoue la suite.
Une seule suite tourne à la fois sur la machine : `ci` et `ci:mac` disent laquelle elles attendent, puis partent seules.
Lance-les en arrière-plan, telles quelles : elles gardent leur journal dans `.output/ci`, affichent un bilan avec les tests en échec
et rendent le bon code de sortie. Une redirection, un `tail` ou un `echo` ajouté derrière a déjà fait passer des échecs pour des réussites.
Ne modifie pas le worktree pendant l’attente et n’arrête pas la suite d’une autre session.
Sur un Mac débranché, `ci` et `ci:mac` attendent le secteur et le disent : préviens l’utilisateur. `STUDIO_BATTERIE=1` devant la commande
la lance quand même, avec son accord. `bun run test` tourne alors en priorité basse, deux à trois fois plus lentement.
Une boucle qui rejoue un test pour trouver une instabilité attend aussi le secteur : vérifie avec `pmset -g batt`.
Pour une PR ordinaire du dépôt, GitHub peut ne vérifier que les versions. Un voyant vert ne remplace pas cet essai local.
Une interface modifiée se vérifie aussi à l'œil (skill `studio-verifier-interface`).
Sur Mac, `bun run ci` joue aussi le film complet avec les libellés que suit l’app installée. Elle dit elle-même,
dès le départ, si la branche touche l’app installée et demande `bun run ci:mac` ([Distribution](.agents/rules/distribution.md)).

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
- **Base d'une app ouverte** : n'ouvre jamais `studio.sqlite` ni `radar.sqlite` d'un vrai profil, même en lecture seule.
  Copie la base et son fichier `-wal` dans ton dossier temporaire, puis lis la copie.
- Signale dans la PR tout accès supplémentaire au réseau, au disque ou aux fonctions du système,
  et mets à jour [Sécurité](docs/SECURITY.md) s’il change une protection ou une destination.

## Plusieurs agents en parallèle

Dès que l’utilisateur demande un swarm ou des subagents, ou avant de lancer plus d’un agent qui écrit, suis la skill
`studio-repartir-agents`. En bref :

- Un agent qui écrit a son worktree. Dans Claude Code, utilise l’agent `studio-lot`, isolé d’office. Un agent qui ne fait
  que lire peut partager le tien.
- Un fichier appartient à un seul lot. Ce dont plusieurs lots dépendent est commité avant de les lancer.
- Chaque lot part d’un SHA donné dans son brief et rend un commit. Toi seul fusionnes, pousses et lances la suite
  complète, une fois sur l’ensemble.

## Tests

- Vitest dans `test/*.test.{js,ts}`, environnement happy-dom. Les fixtures de package sont dans `test/fixtures/`.
  Un test sans DOM ni module Svelte commence par `// @vitest-environment node`. S’il ne vérifie que des fonctions pures,
  ajoute-le plutôt à la liste `purs` de `vitest.config.ts`, qui partage les processus. Dans le doute, laisse-le isolé.
- N’utilise pas `vitest --sinceLastRun` pour choisir les tests : vérifié le 27 décembre 2026, il ne voit pas les fichiers lus
  à l’exécution (`metaprompt.txt` vidé, 15 échecs manqués).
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

## Ne pas toucher sans raison

- `src/public/lib/` (transformers.js embarqué), `.output/`, `bun.lock` à la main.
- `.github/workflows/publier.yml`, les clés de signature et le canal de mise à jour des utilisateurs.

Dans Claude Code, `.claude/settings.json` refuse l’édition de `bun.lock` et de `src/public/lib/`, et demande l’accord
de l’utilisateur avant toute publication. Ces règles ne lisent que le texte de la commande : ne les contourne pas
avec un script, demande.

## Git et livraison

- Travaille dans un worktree depuis `origin/main`, jamais directement sur `main`.
- Messages de commit et descriptions de PR **en français** : un titre court, puis ce qui change et pourquoi.
- Ne monte jamais la version du Studio dans une PR ordinaire. Ne modifie pas non plus le changelog.
  Pour préparer une release sur demande, suis la skill `studio-livrer-version`.
- La description de PR finit par « Vérifié » (commandes et contrôles faits) et « Pas vérifié » (ce qui demande l'app installée).
- Pour le paquet, la mise à jour, la liaison, les outils ou la distribution (`needsMac` dans `scripts/ci/versions.mjs`),
  lance `bun run ci:mac` sur le commit propre.
  Ne lance pas la qualification Windows pour une PR ordinaire, même si elle touche Windows : elle est lente
  et se fait une fois, sur la PR de release. Écris « Windows » sous « Pas vérifié ».
  Voir [Distribution](.agents/rules/distribution.md) pour les commandes et les contrôles.

Les procédures du projet sont des skills dans `.agents/skills/`. Avant de pousser, suis `studio-livrer-version`.
