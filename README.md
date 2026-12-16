# Studio local

Studio local transforme une vidéo TikTok en court film d’animation 3D. Garde l’histoire d’origine ou choisis parmi trois nouveaux concepts. Claude ou ChatGPT t’aide à écrire les scènes, Codex crée les images et Grok Imagine anime le film. Le Studio garde tes films sur ton ordinateur. Tu utilises tes abonnements pour les étapes confiées aux services IA.

## Installer

Télécharge la dernière version dans les [Releases](https://github.com/navidemad/studio-tiktok/releases/latest) :

- **Mac** (Apple Silicon ou Intel) : ouvre le `.dmg` et glisse **Studio local** dans **Applications**. La première fois, ouvre **Réglages Système › Confidentialité et sécurité**, puis clique sur **Ouvrir quand même**. L’app n’est pas signée par Apple.
- **Windows** (x64) : lance le `.exe`. Si Windows affiche « Windows a protégé votre ordinateur », clique sur **Informations complémentaires**, puis sur **Exécuter quand même**.

L’app se met à jour seule. Elle vérifie la signature de l’index et l’empreinte du fichier avant de l’installer.

[Guide complet](SETUP.md) · [Passer de l’extension à l’app](SETUP.md#passer-de-lextension-à-lapplication) · [Dépannage](SETUP.md#dépannage)

Le Studio utilise [FFmpeg](https://ffmpeg.org) pour la lecture (LGPL 2.1 ou ultérieure) et le montage (GPL 3 ou ultérieure). [Consulter les licences et télécharger les sources](SETUP.md#ffmpeg-et-ses-licences).

## Pour l’agent qui maintient le projet

Electron 46 bêta supervise la production, la transcription et le montage. Le processus utilitaire gère les projets SQLite, les médias et les tentatives de génération. L’interface Svelte 5 accède aux fonctions de l’application par `window.studio`. Voir les [décisions d’architecture et les contrôles](docs/architecture/README.md).

Après `bun install` et `bun install --cwd desktop`, ouvre l’app avec `bun run app`. Pour travailler sur une page, `bun run dev` sert `/studio.html` et `/kit.html` avec des services simulés. Le paquet embarque uniquement les pages de `bun run build` sous `studio://app`.
Avant toute publication, vérifie la version dans `desktop/package.json` et les contrôles de la branche. Lance ensuite le [workflow de l’app](.github/workflows/desktop.yml) à la main sur `main` (Actions › Application de bureau › Run workflow, ou `gh workflow run desktop.yml --ref main`). Il construit et teste l’app sur Mac et Windows, puis la publie dans les Releases de ce dépôt, avec l’index signé que lisent les apps installées. Un push ne publie rien, et les PR ne lancent que la CI rapide (`ci.yml`). Pour essayer une branche sur Mac et Windows sans rien publier : `gh workflow run desktop.yml --ref <branche>`.

Si `main` a avancé depuis la qualification, transmettre au workflow le SHA complet de la révision intégrée et sa version avec `-f revision="$sha" -f version_attendue="$version"`. Le contrôle refuse une autre version et une révision hors de la branche. Les paquets et les tags proviennent du même commit. Le canal interdit toujours de revenir à une version antérieure ou déjà publiée.

Commence par [AGENTS.md](AGENTS.md) pour l’architecture, les commandes et les contrôles avant livraison. Les choix d’interface sont dans [DESIGN.md](DESIGN.md) et les procédures du projet dans [.agents/skills/](.agents/skills/).

Le [métaprompt d’origine](Metaprompt_V8_BIS.txt) sert de référence historique. L’app utilise les fichiers de [src/public/](src/public/) pour le métaprompt et les consignes de Grok Imagine.
