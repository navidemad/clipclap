# Comparer les WebViews natives et Electron

Essai autonome sur Mac arm64 ou Windows x64 avec Python 3.12+, Node, Bun épinglé par le dépôt et WebView2 sous Windows. Depuis la racine, dans un environnement Python jetable :

```sh
bun install --frozen-lockfile
bun run build
bun run --cwd=desktop build
bun install --cwd scripts/electrobun --frozen-lockfile --ignore-scripts
bun run --cwd=scripts/electrobun electrobun build --env=stable
python -m pip install -r scripts/electrobun/requirements.txt
python scripts/electrobun/mesurer.py
```

Ajouter `--ouvrir` pour explorer le Studio de démonstration dans Electrobun, ou `--test` pour un contrôle vidéo par moteur sans médianes.
Le bootstrap Electrobun 2.0.8 récupère Hutch et son propre runtime Bun. Utiliser un seul poste cible par worktree.
Le lanceur peut créer des fichiers sous l’identifiant distinct `fr.clipclap.lab`. Aucun paquet n’est publié.

Les deux fenêtres chargent le même Studio Svelte et le pont simulé de l’aperçu sur un serveur temporaire lié à 127.0.0.1. Aucun compte ni projet de production. L’essai exclut la base, ACP, Qwen et les mises à jour. Le protocole de production `studio://` reste à porter.

Après un échauffement, six paires alternent l’ordre. Chaque ligne JSON décrit un processus neuf. Les lignes RESULT donnent les médianes et les tailles en octets.

- `startupMs` mesure du lancement à la notification du bouton Nouveau projet dans le DOM. Les caches système restent chauds.
- `frameMs` va du chargement du MP4 à la capture à 0,5 s.
- `sixMs` inclut les six captures JPEG en 360 × 640 avec allers-retours sur une mire animée. `seekMs` est la médiane des cinq déplacements suivants. Le repère doit avoir la bonne couleur à chaque position. `audioMs` inclut la récupération locale du fichier et le décodage AAC. Vérifier la durée, le niveau et la progression réelle de plus d’une seconde. WKWebView peut nécessiter un appel natif après refus de la lecture automatique masquée. Le clip synthétique vertical de 7 s à 30 i/s ne mesure pas la fluidité sur une vidéo complexe.
- `settingsMs` et `helpMs` chronomètrent le premier clic programmatique vers Réglages puis Dépannage pendant la lecture jusqu’au calcul de la mise en page. Les fenêtres sont masquées sur Mac et affichées sans activation dans le bureau virtuel Windows. Le runner installe le runtime WebView2 de Microsoft s’il manque. Le temps de peinture à l’écran et les délais du périphérique d’entrée restent inconnus.
- `readyRSS` et `playingRSS` additionnent les mémoires résidentes de l’arbre de processus environ toutes les 150 ms. Sur Mac, inclure les nouveaux processus WebKit XPC du même responsable. La médiane de chaque phase inclut des pages partagées potentiellement comptées plusieurs fois. Fermer les autres essais avant de lancer les mesures.
- `bytes` et `zip` comparent les fichiers des moteurs hors liens et leur ZIP Deflate niveau 6. Le Studio servi en commun, les outils séparés et la WebView système préinstallée sont exclus. Ces chiffres ne prédisent pas le poids du programme d’installation de ClipClap.
