# Qualification du Studio sous Electron 46 bêta

Révision du 27 décembre 2026. Le Studio utilise Electron 46.0.0-beta.7, Node 26.15.1 et Chromium 160.0.8195.45.
Les contrôles antérieurs à cette date ont été faits avec la bêta 4 (Node 26.15.0, Chromium 160.0.8195.20).
La qualification est indépendante de la publication. Les versions 0.1.0 et 0.1.1 des essais emploient un dépôt
local et une clé jetable. Les utilisateurs ne reçoivent aucun de ces paquets.

## Résultats historiques de la migration

Les résultats et les révisions ci-dessous décrivent les essais initiaux. Le [parcours actuel](#ce-que-couvre-le-paquet-installé)
utilise Electron 46 bêta pour les deux versions de ClipClap.

Sous macOS arm64 et Windows x64, la mise à jour depuis le profil témoin Electron 45 a conservé les
deux films et le brouillon. Après interruption de la première génération, les quatre essais ont relevé
deux lectures du cache pour cette tentative, six demandes d’images et trois de vidéos en tout,
sans doublon. Le MP4 de six secondes s’est ouvert dans le Studio. La restauration dans un profil vide
a retrouvé les trois scénarios et les douze médias, dont les trois clips de deux secondes.

Le Studio produit un film à la fois. Il est possible de travailler sur un autre film pendant ce temps.
Après un arrêt forcé, le créateur choisit de récupérer les demandes incertaines. Les commandes en attente
ne sont pas rejouées automatiquement. Au premier montage après migration, [choisir de nouveau le dossier de sortie](../../SETUP.md).

Sur Mac arm64, le contrôle du dernier code applicatif (`8056973`) a réussi avec 484 tests unitaires,
23 tests Electron, 48 parcours, deux montages de secours et quatre contrôles complémentaires
(rendu, lecture, vidéo de dix minutes et protocole). Les contrôles Electron incluaient le témoin 45,
un démarrage de Codex sans génération et les deux tests avec téléchargement puis réutilisation de Whisper
hors ligne. La [comparaison des voix](07-medias.md) et les [essais du protocole](09-qualification.md)
expliquent les choix de moteur et de chargement des fichiers.

## Vérifier les révisions

La colonne « Paquets » donne le commit testé sur la branche et ouvre son rapport macOS arm64 et Windows x64.
La dernière colonne donne le commit de fusion et la CI sur `main`. Lors de ces essais, les paquets Intel ont été construits
sans être exécutés sur un Mac Intel. La [PR #6](https://github.com/navidemad/studio-tiktok/pull/6) de parallélisation est antérieure aux fusions de cette série.

| Phase | PR | Contrôle principal | Paquets | CI après fusion |
| --- | --- | --- | --- | --- |
| Base | [#3](https://github.com/navidemad/studio-tiktok/pull/3) | Fermeture des hôtes et des agents, refus et attente | [5510f2c](https://github.com/navidemad/studio-tiktok/actions/runs/49695425280) | [54422d8](https://github.com/navidemad/studio-tiktok/actions/runs/49695784315) |
| Base | [#4](https://github.com/navidemad/studio-tiktok/pull/4) | Fusibles et contrôle des versions | [8709a00](https://github.com/navidemad/studio-tiktok/actions/runs/49695567167) | [88d312f](https://github.com/navidemad/studio-tiktok/actions/runs/49695817944) |
| Plan | [#5](https://github.com/navidemad/studio-tiktok/pull/5) | Décisions et objectif | Documentation | [7e03f83](https://github.com/navidemad/studio-tiktok/actions/runs/49695827007) |
| 00 | [#7](https://github.com/navidemad/studio-tiktok/pull/7) | Electron 46.0.0-beta.4 et profil 45 | [0b09c38](https://github.com/navidemad/studio-tiktok/actions/runs/49696381046) | [63043d2](https://github.com/navidemad/studio-tiktok/actions/runs/49698012719) |
| 01 | [#8](https://github.com/navidemad/studio-tiktok/pull/8) | Portage des parcours dans Electron | [119e427](https://github.com/navidemad/studio-tiktok/actions/runs/49697383669) | [ea8aaf9](https://github.com/navidemad/studio-tiktok/actions/runs/49698925575) |
| 01 | [#9](https://github.com/navidemad/studio-tiktok/pull/9) | Vite et suppression de WXT | [8742c59](https://github.com/navidemad/studio-tiktok/actions/runs/49698243752) | [860149e](https://github.com/navidemad/studio-tiktok/actions/runs/49700351382) |
| 02 | [#10](https://github.com/navidemad/studio-tiktok/pull/10) | Contrat Studio et réglages | [9b2a9d8](https://github.com/navidemad/studio-tiktok/actions/runs/49698989724) | [fad5f3a](https://github.com/navidemad/studio-tiktok/actions/runs/49701171689) |
| 02 | [#11](https://github.com/navidemad/studio-tiktok/pull/11) | Dossiers autorisés, export par blocs | [84e1e73](https://github.com/navidemad/studio-tiktok/actions/runs/49700164026) | [59b7e7d](https://github.com/navidemad/studio-tiktok/actions/runs/49703320899) |
| 02 | [#12](https://github.com/navidemad/studio-tiktok/pull/12) | Liaison et retrait du pont Chrome | [2a4149c](https://github.com/navidemad/studio-tiktok/actions/runs/49701312298) | [8c27113](https://github.com/navidemad/studio-tiktok/actions/runs/49703534314) |
| 03 | [#13](https://github.com/navidemad/studio-tiktok/pull/13) | Processus utilitaire et tentatives durables | [b54daf8](https://github.com/navidemad/studio-tiktok/actions/runs/49702079083) | [3c396c7](https://github.com/navidemad/studio-tiktok/actions/runs/49703760648) |
| 04 | [#14](https://github.com/navidemad/studio-tiktok/pull/14) | Originaux et préparation de la migration | [9da4f5e](https://github.com/navidemad/studio-tiktok/actions/runs/49702694981) | [c6bc897](https://github.com/navidemad/studio-tiktok/actions/runs/49704218519) |
| 04 | [#15](https://github.com/navidemad/studio-tiktok/pull/15) | SQLite et lecture partielle des médias | [d71bedd](https://github.com/navidemad/studio-tiktok/actions/runs/49703576180) | [ed9143b](https://github.com/navidemad/studio-tiktok/actions/runs/49705381646) |
| 04 | [#16](https://github.com/navidemad/studio-tiktok/pull/16) | Copie locale et réouverture | [708365e](https://github.com/navidemad/studio-tiktok/actions/runs/49705891414) | [2f25fff](https://github.com/navidemad/studio-tiktok/actions/runs/49707341807) |
| 04 | [#17](https://github.com/navidemad/studio-tiktok/pull/17) | Enregistrement des demandes avant envoi | [cfdfdc2](https://github.com/navidemad/studio-tiktok/actions/runs/49706125120) | [c98ba43](https://github.com/navidemad/studio-tiktok/actions/runs/49707577610) |
| 05 | [#18](https://github.com/navidemad/studio-tiktok/pull/18) | FFmpeg et ffprobe dans le lot vérifié | [083f34f](https://github.com/navidemad/studio-tiktok/actions/runs/49706479035) | [4c03214](https://github.com/navidemad/studio-tiktok/actions/runs/49708456676) |
| 05 | [#19](https://github.com/navidemad/studio-tiktok/pull/19) | Rendu et vérification audio et vidéo | [aa87f4d](https://github.com/navidemad/studio-tiktok/actions/runs/49707064683) | [c0592f0](https://github.com/navidemad/studio-tiktok/actions/runs/49709388067) |
| 05 | [#20](https://github.com/navidemad/studio-tiktok/pull/20) | Création, lecture et annulation du MP4 | [d8eb476](https://github.com/navidemad/studio-tiktok/actions/runs/49707908314) | [aa98379](https://github.com/navidemad/studio-tiktok/actions/runs/49710080980) |
| 06 | [#21](https://github.com/navidemad/studio-tiktok/pull/21) | Veille, fermeture et réouverture | [4538f72](https://github.com/navidemad/studio-tiktok/actions/runs/49709329810) | [8516843](https://github.com/navidemad/studio-tiktok/actions/runs/49711277525) |
| 06 | [#22](https://github.com/navidemad/studio-tiktok/pull/22) | Atelier de production isolé | [6dd611c](https://github.com/navidemad/studio-tiktok/actions/runs/49709485563) | [750cb67](https://github.com/navidemad/studio-tiktok/actions/runs/49711506091) |
| 06 | [#23](https://github.com/navidemad/studio-tiktok/pull/23) | Pause, reprise et changement de film | [d1034f5](https://github.com/navidemad/studio-tiktok/actions/runs/49710653442) | [d96887c](https://github.com/navidemad/studio-tiktok/actions/runs/49712091036) |
| 07 | [#24](https://github.com/navidemad/studio-tiktok/pull/24) | Whisper indépendant de la fenêtre | [2a2d443](https://github.com/navidemad/studio-tiktok/actions/runs/49711519024) | [322f907](https://github.com/navidemad/studio-tiktok/actions/runs/49713034599) |
| 07 | [#25](https://github.com/navidemad/studio-tiktok/pull/25) | Retour au brouillon et mise à jour du texte | [903bcbf](https://github.com/navidemad/studio-tiktok/actions/runs/49712218279) | [0e8c62a](https://github.com/navidemad/studio-tiktok/actions/runs/49714189658) |
| 07 | [#26](https://github.com/navidemad/studio-tiktok/pull/26) | Mesures de transcription et de raccord | [7435473](https://github.com/navidemad/studio-tiktok/actions/runs/49712526885) | [516c171](https://github.com/navidemad/studio-tiktok/actions/runs/49714233349) |
| 08 | [#27](https://github.com/navidemad/studio-tiktok/pull/27) | Menu système, progression et dépannage | [3f8877c](https://github.com/navidemad/studio-tiktok/actions/runs/49713261904) | [835e190](https://github.com/navidemad/studio-tiktok/actions/runs/49715043927) |
| 08 | [#28](https://github.com/navidemad/studio-tiktok/pull/28) | Associations, ouverture à froid et à chaud | [7c756e8](https://github.com/navidemad/studio-tiktok/actions/runs/49714469186) | [659486a](https://github.com/navidemad/studio-tiktok/actions/runs/49716309786) |
| 09 | [#29](https://github.com/navidemad/studio-tiktok/pull/29) | Paquet 45, mise à jour, expérience sur le Kit | [94d4b46](https://github.com/navidemad/studio-tiktok/actions/runs/49715049272) | [1888f5d](https://github.com/navidemad/studio-tiktok/actions/runs/49716560711) |
| 09 | [#30](https://github.com/navidemad/studio-tiktok/pull/30) | Film installé jusqu’à la restauration | [9dd5c31](https://github.com/navidemad/studio-tiktok/actions/runs/49715878649) | [e321532](https://github.com/navidemad/studio-tiktok/actions/runs/49717914438) |
| 09 | [#31](https://github.com/navidemad/studio-tiktok/pull/31) | Guide, suivi des outils et copie manuelle | [8056973](https://github.com/navidemad/studio-tiktok/actions/runs/49716515425) | [98882d8](https://github.com/navidemad/studio-tiktok/actions/runs/49718113340) |

## Empreintes des mises à jour d’essai

Les quatre installations ont achevé le parcours ci-dessous. Chaque lien mène au journal de la plateforme.
Les empreintes SHA-256 portent sur le ZIP arm64 ou l’installateur NSIS x64 de l’essai 0.1.1 qui contient
le pilote de panne. Les paquets ordinaires du Studio 0.9.2 puis 0.9.3 sont construits séparément.

| Révision | Cible | SHA-256 du paquet installé après contrôle |
| --- | --- | --- |
| [`9dd5c31`](https://github.com/navidemad/studio-tiktok/actions/runs/49715878649/job/153147357278) | darwin-arm64 | `3431fca4ba1894cb1865bc32d6ad8ad717d2f2e3c867241d96fbcfc2bda6ff00` |
| [`9dd5c31`](https://github.com/navidemad/studio-tiktok/actions/runs/49715878649/job/153147357649) | win32-x64 | `0ae2fb2bab976d2a3c54ff639945bb6dfd9d78993c21e520d6c95cae032422e8` |
| [`8056973`](https://github.com/navidemad/studio-tiktok/actions/runs/49716515425/job/153149458744) | darwin-arm64 | `34b3f66c3432276aa4693cbd0cb982a4caa3643d43565f6c23f3f1f5d104dbf3` |
| [`8056973`](https://github.com/navidemad/studio-tiktok/actions/runs/49716515425/job/153149459096) | win32-x64 | `b0dc09a3c0f3e7bde1c5f49e36a9dc315ede10f3ebc456e9edd5026e86e39b24` |

## Rejouer sur une branche

Depuis un worktree de la branche à vérifier, après les [contrôles communs](README.md#contrôles-communs),
vérifier le commit local sur Apple Silicon. Pour Windows, essai lent à lancer seulement si l’utilisateur
demande ces mesures, utiliser la même révision poussée.
Les deux essais ci-dessous incluent les mesures facultatives et ne publient rien.

```sh
bun run ci:mac --mesures
branche=$(git branch --show-current)
case "$branche" in
  codex/*) gh workflow run desktop.yml --ref "$branche" -f mesures=true ;;
esac
```

La commande Mac et le [workflow Windows](../../.github/workflows/desktop.yml) vérifient la fermeture et la persistance,
préparent les outils et créent les deux paquets d’essai, puis construisent les paquets ordinaires. L’option `mesures` ajoute
les [comparaisons de transcription et d’images](07-medias.md). Le parcours du film utilise Whisper dans le paquet
même sans cette option. Le téléchargement initial du modèle nécessite une connexion.

Pour rejouer la partie installée sur Mac ou sur un Windows de test, utiliser un compte sans installation quotidienne
de Studio local. NSIS installe l’application dans les programmes de l’utilisateur. Le dossier des projets est jetable.
Les commandes ci-dessous utilisent Bash et se lancent à la racine après installation des dépendances.

```sh
bun run build
export STUDIO_OUTILS_REELS="$(mktemp -d)/outils"
bun desktop/outils/assembler.ts assembler "$(node -p 'process.platform + "-" + process.arch')" "$STUDIO_OUTILS_REELS"
(cd desktop && bun essai/mise-a-jour.ts)
```

## Ce que couvre le paquet installé

1. Construire les versions d’essai 0.1.0 et 0.1.1 avec le même Electron épinglé dans `desktop/package.json`.
   Installer la première sur un profil jetable. Vérifier la version du moteur à chaque lancement contrôlé.
2. [Servir un fichier modifié](../../desktop/essai/mise-a-jour.ts) à taille constante, attendre le refus de l’empreinte,
   quitter et contrôler que la version est inchangée. Servir la copie intacte, attendre sa vérification, quitter,
   contrôler le remplacement et cinq fusibles, vérifier la signature ad hoc sur Mac.
3. [Relancer ClipClap](../../desktop/essai/archives.mjs), contrôler les associations et restaurer le film « La clé oubliée ».
   Le premier fichier arrive par les arguments de lancement. Ouvrir le suivant par le système dans la même instance,
   via `open` sur Mac et la commande enregistrée sur Windows avec un profil isolé. Le refus laisse la base intacte.
4. [Importer une vidéo de synthèse](../../desktop/essai/film.mjs), la transcrire et valider l’adaptation.
   Passer sur un autre film après l’envoi de la première planche. Détruire la fenêtre, tuer le processus utilitaire,
   rouvrir le film, retrouver la réponse en cache. Les lectures du cache ne comptent pas comme des générations.
   Vérifier six envois d’images et trois de vidéos, un par tentative, aucune vidéo avant confirmation.
5. Créer et ouvrir un MP4 vertical de 1 080 × 1 920, durée 6 s.
   [Restaurer dans un autre profil](../../desktop/essai/restaurer.mjs), comparer les deux scénarios et les empreintes
   des dix médias et vérifier les durées des trois clips.
   Le rendu final est un export externe. La sauvegarde contient ce qui permet de le reconstruire.

## Limites avant diffusion

- Le [pilote de panne](../../test/electron/pilote-paquet.mjs) et le [faux hôte](../../desktop/essai/simulation/hote.mjs)
  sont réservés au paquet de test. FFmpeg, ffprobe et Whisper travaillent réellement. Le contrôle distinct de liaison
  accepte une demande de connexion de Codex ou une vérification réussie. Aucun test de qualité des fournisseurs, de quota réel ou de publication TikTok.
- L’essai des notifications vérifie le menu et la réouverture en cas de refus. L’affichage par le système, le consentement
  au premier démarrage, les effets de la veille matérielle et l’ouverture par double-clic physique restent à observer.
- Les mesures historiques des outils (504 à 541 Mo par archive) incluaient les exécutables Jellyfin des essais.
  La qualification avant diffusion en 0.9.3 utilise la [recette de montage](../../desktop/outils/video/NOTICE.txt)
  et les [sources de lecture](../../desktop/outils/sources-electron.sh) décrites ci-dessous.
- Le retour arrière préserve l’ancienne base avant bascule. Après bascule, conserver SQLite et les originaux.
  Sauvegarder et vérifier une restauration dans un autre profil avant tout changement de moteur. Ne jamais remettre
  l’ancien IndexedDB en service pour contourner une erreur de lecture. Les originaux renommés devenus orphelins
  sont conservés. Une suppression de projet ne garantit donc pas la récupération immédiate de l’espace disque.

## Redistribution de FFmpeg pour la 0.9.3

- **Montage** — Les archives de test Jellyfin ne suffisaient pas à reconstruire toutes les dépendances.
  La version Windows activait aussi FDK-AAC. La CI construit FFmpeg et ffprobe 8.1.4 avec libx264,
  l’encodeur AAC interne et libass, sans réseau ni option `nonfree`. Le moteur lance les deux exécutables
  séparément. Conserver les huit archives d’origine, les configurations par cible, les licences et le script
  de construction avec les exécutables et dans la même release. Voir la [licence de FFmpeg](https://ffmpeg.org/legal.html)
  et les sections 1 et 6 de la [GPL 3](https://www.gnu.org/licenses/gpl-3.0.html).
- **Lecture** — La bibliothèque dynamique d’Electron est distincte. Préserver son remplacement par une version
  compatible, les avis et les [sources correspondantes](../../desktop/outils/FFmpeg.txt) avec le correctif Electron.
  Les trois configurations Chromium doivent annoncer LGPL 2.1 ou ultérieure. Voir les sections 4 et 6 de la
  [LGPL 2.1](https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html).
- [L’exemple electron-ffmpeg](https://github.com/mnm89/electron-ffmpeg/blob/c48d8808d0a0cf9c838c00ab745fd10b6dd4589e/app/services/ffmpeg.service.ts)
  utilise aussi un programme externe. Son installateur ne fournit pas ffprobe et [fluent-ffmpeg est abandonné](https://github.com/fluent-ffmpeg/node-fluent-ffmpeg).
  Conserver l’appel direct et les tests de rendu avec les programmes distribués.
- Préserver l’accès gratuit aux sources aussi longtemps que les binaires restent disponibles.
  Ces contrôles ne tranchent pas les questions de brevets selon le pays et l’usage.
