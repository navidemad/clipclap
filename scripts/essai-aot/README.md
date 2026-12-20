# Essai de liaison ACP sans Node distribué

Depuis la racine sur Mac arm64 ou Windows x64, avec Python 3.11+ et la version de Bun de
`.tool-versions`, lancer `python3 scripts/essai-aot/mesurer.py` (Windows, `python -X utf8 scripts/essai-aot/mesurer.py`).
Ajouter `--sortie <dossier-neuf>` pour conserver uniquement l’exécutable après les contrôles.
La commande installe les paquets du verrou ACP sans scripts dans un dossier temporaire.
Les mesures utilisent un profil vide et un faux CLI Codex local. Aucun compte ni prompt.

Le script adapte une copie de l’hôte et de l’agent. Il lit `installation.json` à côté du binaire,
lance ce même binaire avec `--adaptateur` dans un second processus et réserve stdout aux trames.
Le programme garde le vrai SDK ACP et le vrai paquet codex-acp. Le CLI natif doit être indiqué
par son chemin absolu. La simulation et sa configuration ne sont jamais livrées.
La liaison Electron et les paquets de production restent inchangés.

## Lire les résultats

Chaque essai lance un nouveau processus. Après un échauffement, 15 passages alternent les variantes.
`ACP_MS` donne les durées individuelles en millisecondes du lancement à la réponse, hors fermeture.
`ACP_RESULT` donne les médianes et les tailles en octets. Comparer les variantes sur un même poste.

- `cache` exige la récupération exacte d’un PNG par l’hôte, sans appel au CLI.
- `initialize` exige la version et la capacité image du véritable adaptateur avec un serveur simulé.
- `refusal` traverse hôte et adaptateur. Le CLI simule un login puis un compte absent.
  L’essai exige la lecture du compte et une erreur sans démarrage de génération.
- `raw` et `gzip` comparent le binaire AOT aux scripts, à l’exécutable Node et aux dépendances JS
  installées, en brut et en tar.gz niveau 6. Les fichiers annexes du paquet Node, les CLI natifs,
  les modèles et les outils vidéo sont exclus. Ces tailles ne prédisent pas celle de l’installateur.

Avant une intégration, vérifier les chargements dynamiques signalés par Bun, une session authentifiée,
les quotas, les médias, le streaming, l’annulation de tout l’arbre de processus et la mise à jour
signée du lot. Electron conserve son propre Node. Le banc d’essai ne modifie aucun canal.
