# Studio local

Studio local transforme une vidéo TikTok en court film d’animation 3D. Garde l’histoire d’origine ou choisis parmi trois nouveaux concepts. Claude ou ChatGPT t’aide à écrire les scènes, Codex crée les images et Grok Imagine anime le film. Tout se passe sur ton ordinateur, sans serveur ni compte à créer.

## Installer

Télécharge la dernière version dans les [Releases](https://github.com/navidemad/studio-tiktok/releases/latest) :

- **Mac** (Apple Silicon ou Intel) : ouvre le `.dmg` et glisse **Studio local** dans **Applications**. La première fois, ouvre **Réglages Système › Confidentialité et sécurité**, puis clique sur **Ouvrir quand même**. L’app n’est pas signée par Apple.
- **Windows** (x64) : lance le `.exe`. Si Windows affiche « Windows a protégé votre ordinateur », clique sur **Informations complémentaires**, puis sur **Exécuter quand même**.

L’app se met à jour seule. Chaque version est signée, et l’app refuse tout fichier qui ne correspond pas à sa signature.

[Guide complet](SETUP.md) · [Passer de l’extension à l’app](SETUP.md#passer-de-lextension-à-lapplication) · [Dépannage](SETUP.md#dépannage)

## Pour l’agent qui maintient le projet

L’app se compose d’une coquille Electron (`desktop/`) et de l’interface du studio, construite avec Vite 8 et Svelte 5 (`src/`).
Après `bun install` et `bun install --cwd desktop`, ouvre l’app avec `bun run app`. Pour travailler sur une page, `bun run dev` sert `/studio.html` et `/kit.html` avec des services simulés. Le paquet embarque uniquement les pages de `bun run build` sous `studio://app`.
Pour livrer une nouvelle coquille, augmente la version de `desktop/package.json` et fusionne. Lance ensuite le [workflow de l’app](.github/workflows/desktop.yml) à la main sur `main` (Actions › Application de bureau › Run workflow, ou `gh workflow run desktop.yml --ref main`). Il construit et teste l’app sur Mac et Windows, puis la publie dans les Releases de ce dépôt, avec l’index signé que lisent les apps installées. Un push ne publie rien, et les PR ne lancent que la CI rapide (`ci.yml`). Pour essayer une branche sur Mac et Windows sans rien publier : `gh workflow run desktop.yml --ref <branche>`.

Commence par [AGENTS.md](AGENTS.md) pour l’architecture, les commandes et les contrôles avant livraison. Les choix d’interface sont dans [DESIGN.md](DESIGN.md) et les procédures du projet dans [.agents/skills/](.agents/skills/).

Le [métaprompt d’origine](Metaprompt_V8_BIS.txt) sert de référence historique. L’app utilise les fichiers de [src/public/](src/public/) pour le métaprompt et les consignes de Grok Imagine.

Le [plan de migration vers Electron 46 bêta](docs/architecture/README.md) regroupe les décisions d’architecture proposées, les critères de validation et l’objectif à confier à Codex.
