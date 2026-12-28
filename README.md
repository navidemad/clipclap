# ClipClap

ClipClap transforme une vidéo TikTok en court film d’animation 3D. Garde l’histoire d’origine ou choisis parmi trois nouveaux concepts. Claude ou ChatGPT t’aide à écrire les scènes, Codex crée les images et Grok Imagine anime le film. ClipClap garde tes films sur ton ordinateur. Tu utilises tes abonnements pour les étapes confiées aux services IA.

## Installer

**[Télécharger ClipClap](https://navidemad.github.io/clipclap/)** pour Windows 64 bits (x64).

[Guide d’installation](https://navidemad.github.io/clipclap/#installation) · [Connecter tes comptes](SETUP.md#relier-le-studio-aux-abonnements) · [Reprendre tes films de l’extension](SETUP.md#passer-de-lextension-à-lapplication) · [Dépannage](SETUP.md#dépannage)

ClipClap utilise [FFmpeg](https://ffmpeg.org) pour la lecture (LGPL 2.1 ou ultérieure) et le montage (GPL 3 ou ultérieure). [Consulter les licences et télécharger les sources](SETUP.md#ffmpeg-et-ses-licences).

## Pour l’agent qui maintient le projet

Electron 46 bêta supervise la production, la transcription et le montage. Le processus utilitaire gère les projets SQLite, les médias et les tentatives de génération. L’interface Svelte 5 accède aux fonctions de l’application par `window.studio`. Voir les [décisions d’architecture et les contrôles](docs/architecture/README.md).

Utilise la version de Bun indiquée dans `.tool-versions`, commune au développement et aux workflows GitHub Actions.
Avec mise, lance `mise install bun` puis `mise exec -- bun --version` pour la vérifier.
Pendant les retouches du bureau, `bun run check:desktop` vérifie rapidement les deux projets TypeScript avec Bun.
La suite complète conserve `tsc`, `svelte-check` et Vitest avec le DOM simulé. Lance les tests avec `bun run test`.

À la racine, `bun install` installe l’interface et le workspace `desktop/`. Sur Mac Apple Silicon, `bun run app` prépare les outils en local dans `.output/outils-dev` et ouvre le profil de développement. Au premier lancement sans cache, prévois Python 3, les outils de développement Apple, nasm, pkg-config et une connexion. `STUDIO_OUTILS` permet de fournir un dossier déjà assemblé. `bun run app:dev` ouvre la même app et affiche les retouches de `src/` en direct. Pour travailler sur une page sans la coquille, `bun run dev` sert `/studio.html` et `/kit.html` avec des services simulés. Le paquet embarque uniquement les pages de `bun run build` sous `studio://app`.

Avant de pousser, lance `bun run ci` dans ton worktree. Une seule construction alimente les tests Electron
et trois groupes de parcours en parallèle. En cas d’échec, consulte `test-results/`.
Pour les changements de montage, lance `bun run ci --montage` avec FFmpeg et ffprobe système.
GitHub contrôle toujours la version et le changelog. Il rejoue la suite sur Linux pour les releases,
les changements de CI, les contributions externes et sur demande (`gh workflow run ci.yml --ref <branche>`).

Les PR de développement ne modifient ni la version ni le changelog. Seule la PR de release les met à jour.
Pour tester les paquets sans publier, lance `bun run ci:mac` sur le commit propre d’un Mac Apple Silicon.
La commande inclut la suite locale puis vérifie les outils, le rendu, la mise à jour et les licences.
Le ZIP et le DMG restent dans `.output/ci-mac/<commit>`. Prévois Python 3, les outils de développement Apple,
`pkg-config` et une connexion pour les sources, les dépendances et le modèle de transcription.
Le [workflow Windows](.github/workflows/desktop.yml) est lent : il se lance uniquement sur la PR de release, avant sa fusion,
avec `gh workflow run desktop.yml --ref codex/release-studio`. Il y rejoue toute la suite avec l’installateur compressé, comme la publication.
Les PR de développement ne le lancent pas. Sur une autre branche, à la demande, il répartit les contrôles sur deux postes
et fournit un installateur sans compression pendant un jour. `-f complet=true` y rejoue le parcours complet.
Pour vérifier une révision déjà intégrée à la branche, ajoute `-f revision="$sha" -f version_attendue="$version"`.

Pour préparer une release depuis le terminal, utilise Git et `gh` connecté au dépôt officiel.
`bun run release status` affiche le canal signé et les livraisons en attente. `bun run release preview`
propose les notes depuis la dernière publication. `bun run release patch` ou `bun run release minor`
ouvre ou actualise la même PR brouillon sur `origin/main`. Relis les notes dans `CHANGELOG.md` et
relance la commande si la base a changé. Aucune de ces commandes ne fusionne ni ne publie.

Après fusion de la PR de release et réussite de sa CI sur `main`, lance **`bun run release publish`** ou
déclenche **Publier le Studio** sur `main` dans Actions avec le SHA complet de la fusion.
GitHub Actions prépare les sources et les outils, teste la mise à jour et construit uniquement l’EXE Windows x64.
Le dernier job vérifie les empreintes, signe les index et met à jour le canal en dernier.
La publication continue même si tu fermes ton terminal. Suis le lien du run dans Actions.
En cas d’échec, vérifie `bun run release status` et relance `publish` pour cette même version.
Voir la [procédure de livraison](.agents/skills/studio-livrer-version/SKILL.md) pour les prérequis et la reprise.

Commence par [AGENTS.md](AGENTS.md) pour l’architecture, les commandes et les contrôles avant livraison. Les choix d’interface sont dans [DESIGN.md](DESIGN.md) et les procédures du projet dans [.agents/skills/](.agents/skills/).

Le [métaprompt d’origine](Metaprompt_V8_BIS.txt) sert de référence historique. L’app utilise les fichiers de [src/public/](src/public/) pour le métaprompt et les consignes de Grok Imagine.

### Mettre à jour la page de téléchargement

La [page de téléchargement](site/) interroge `releases/latest` à chaque ouverture et ne propose que l’installateur Windows de cette version.
Une nouvelle release ne demande aucune modification du site. Pour modifier la page elle-même, tester avec
`python3 -m http.server 48121 --bind 127.0.0.1 --directory site`. GitHub Pages sert la racine de la branche
`codex/studio-pages`, qui contient uniquement le dossier `site/` publié avec `git subtree push --prefix=site origin codex/studio-pages`.
