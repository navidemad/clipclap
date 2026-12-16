# Installer Studio local sur Mac ou Windows

Studio local est une application de bureau pour **Mac** (Apple Silicon ou Intel) et **Windows 64 bits (x64)**.
Elle se met à jour toute seule. Tes projets restent sur cet ordinateur. Les services IA reçoivent les éléments que tu leur envoies.

Le montage intégré et le travail en arrière-plan sont disponibles à partir de la version 0.9.3. Si tu ne les vois pas encore, tu peux toujours [préparer le montage avec un script](#utiliser-un-script-de-montage).

## Installer l’application

Ouvre la [page de téléchargement](https://navidemad.github.io/studio-tiktok/) et choisis le fichier pour ton ordinateur. Si la page est indisponible, retrouve [les installateurs sur GitHub](https://github.com/navidemad/studio-tiktok/releases/latest).

**Mac**

1. Ouvre le fichier `.dmg` de ton Mac : `arm64` pour un Mac Apple Silicon (M1 et suivants), `x64` pour un Mac Intel.
2. Glisse **Studio local** dans **Applications**, puis ouvre-le depuis **Applications**. Ne le lance pas depuis l’image disque : il ne pourrait pas se mettre à jour.
3. La première fois, macOS bloque l’app, car elle n’est pas signée par Apple. Ouvre **Réglages Système › Confidentialité et sécurité**, descends jusqu’au message sur Studio local, clique sur **Ouvrir quand même** et confirme. Tu ne le fais qu’une fois.

**Windows**

1. Lance le fichier `.exe`. Il installe Studio local pour ta session, sans droits d’administrateur.
2. Si Windows affiche « Windows a protégé votre ordinateur », clique sur **Informations complémentaires**, puis sur **Exécuter quand même**.

## Passer de l’extension à l’application

Tes films de l’extension restent dans le navigateur : l’application démarre vide. Pour les reprendre :

1. Dans l’extension, termine les générations en cours. Ouvre **Réglages → Sauvegarde complète** et clique sur **Sauvegarder tout le studio**. Note les nombres de films, de brouillons et de médias.
2. Dans l’application, **avant de créer un projet ou de changer un réglage**, ouvre **Réglages → Vérifier ou restaurer une sauvegarde** et choisis le fichier `.studio-local`.
3. Compare les trois nombres, puis clique sur **Restaurer tout le studio**. Laisse l’app ouverte jusqu’à la réouverture du Studio.
4. Ouvre un film et un brouillon pour vérifier images, vidéos et réglages. Si tu avais choisi un dossier de films, choisis-le à nouveau dans **Réglages**.

Garde l’extension et ta sauvegarde tant que tout n’est pas vérifié. Le fichier `.studio-local` contient tes données privées et n’est pas chiffré.

## Retrouver tes films après la mise à jour

Si tu utilises déjà l’application, sauvegarde tes projets avant de changer de version. À la première ouverture, laisse le Studio copier tes médias et tes projets sur le même ordinateur. Prévois assez de place pour une deuxième copie des originaux. Si le Studio signale un manque de place, libère de l’espace et rouvre-le. Garde tes données d’origine.

Dans **Réglages**, vérifie le dossier des films. Si tu avais choisi un dossier, sélectionne-le de nouveau ou clique sur **Revenir à Téléchargements**. Le Studio attend ton choix avant de pouvoir y créer le MP4.

Pour ouvrir une sauvegarde, double-clique sur le fichier ou choisis **Ouvrir avec → Studio local**. Vérifie l’aperçu avant de confirmer.

- Un fichier `.studio` crée une copie du film. Pour le choisir depuis l’app, clique sur **Importer un package**.
- Un fichier `.studio-local` restaure tous les projets et les réglages dans un studio vide. Tu peux aussi l’ouvrir dans **Réglages**. Conserve les MP4 de montage exportés à part.

## Mises à jour

L’application vérifie les nouvelles versions au lancement, puis toutes les 30 minutes. Quand une version est prête, une notification l’annonce. Clique sur la notification pour redémarrer après les opérations en cours. Tu peux aussi attendre la fin de tes travaux et choisir **Quitter le Studio** pour installer la mise à jour.

Le Studio vérifie la signature de la liste des mises à jour, la taille et l’empreinte du fichier avant de l’installer. Il refuse les versions plus anciennes.

## Relier le Studio aux abonnements

Au premier lancement et quand les outils changent, le Studio télécharge environ 500 à 550 Mo pour l’IA et le montage. Laisse-le ouvert. **Dépannage et journal** affiche l’avancement et l’espace libre.

1. Ouvre **Dépannage**. Dans **Comptes reliés au Studio**, clique sur **Connecter Codex (ChatGPT)**.
2. Un terminal s’ouvre. Suis ses instructions et connecte-toi avec ton compte ChatGPT, sans clé API. Ferme le terminal à la fin.
3. Fais de même avec **Connecter Grok Build** pour les vidéos, et avec **Connecter Claude Code** si tu as choisi Claude dans **Réglages**.
4. Clique sur **Vérifier les comptes** dans la barre latérale. Chaque compte connecté affiche **Prêt**.

Sous Mac, le terminal peut demander l’accord pour ouvrir le fichier `connexion-….command` : accepte-le. Tes connexions sont gardées par Codex, Claude Code et Grok Build eux-mêmes, pas par le Studio.

## Dépannage

| Ce que tu vois | Que faire |
| --- | --- |
| macOS dit que l’app est endommagée ou ne peut pas être ouverte | Ouvre **Réglages Système › Confidentialité et sécurité** et clique sur **Ouvrir quand même**. |
| Une notification demande de glisser l’app dans Applications | L’app tourne depuis l’image disque ou un dossier temporaire. Glisse-la dans **Applications** et ouvre-la depuis là. |
| « Le Studio installe ses outils IA » ne disparaît pas | Vérifie Internet et l’espace disque (prévois au moins 2 Go pour les nouveaux outils, en plus de tes films), puis ferme et rouvre le Studio : il reprend le téléchargement. |
| Aucune mise à jour n’arrive | Vérifie Internet, puis ferme et rouvre le Studio. Le journal technique est dans `~/Library/Application Support/Studio local app/journal.log` (Mac) ou `%LOCALAPPDATA%\Studio local app\journal.log` (Windows). |

## Utiliser le Studio après installation

### Choisir qui écrit

Dans **Réglages → IA pour l’écriture**, choisis qui adapte la vidéo, retravaille la proposition et rédige le package. Par défaut, Claude assure les trois étapes.

**Équilibré** réduit la réflexion pour les modifications. **Économique** vise une réflexion faible partout et **Approfondi** vise une réflexion élevée. Le Studio ajuste ces niveaux selon les options disponibles. Il utilise Sonnet chez Claude quand il est proposé et le modèle par défaut de Codex chez ChatGPT. Ces réglages ne changent ni le prix de ton abonnement ni la création des images.

Avec **Personnalisé**, choisis un modèle puis un niveau de réflexion par étape. Le Studio interroge les comptes choisis sans envoyer ton film. Après un changement de forfait, clique sur **Actualiser les modèles**. Si un choix manque, sélectionne une autre option ou repasse en automatique. Le Studio vérifie à nouveau les choix avant chaque envoi.

Tu peux aussi choisir une IA différente pour chaque étape. À la prochaine demande, l’IA choisie reçoit les échanges précédents et les images cochées. Si tu changes de réglage pendant la rédaction du package, l’IA qui a commencé le termine. En cas d’échec, le Studio ne passe jamais tout seul à l’autre service.

### Continuer pendant la production

Tu peux ouvrir un autre film pendant que le Studio crée les images ou les vidéos du premier. Le Studio traite un film à la fois. Si tu fermes la fenêtre pendant une production, tu peux la retrouver depuis l’icône du Studio dans la barre des menus sur Mac ou près de l’horloge sur Windows, même si les notifications sont désactivées.

Pour faire une pause, choisis **Arrêter après cette tâche**. Pour fermer l’application, choisis **Quitter le Studio**. Si tu interromps une demande déjà envoyée, elle peut compter dans ton quota. À la réouverture, essaie de récupérer la copie locale avant de relancer une génération.

### Choisir le moteur vidéo

Les vidéos du film passent par **Grok Imagine**. Le mode zéro rétention de Grok Build bloque les vidéos. Vérifie `/privacy` dans Grok Build. Si tu désactives ce mode, Grok pourra conserver les données envoyées. Le Studio ne modifie jamais ce réglage. Tu peux conserver ce mode et importer des MP4 à la main.

Valide les images, puis teste la voix sur une scène ou clique sur **Générer les vidéos**. Grok anime chaque image avec les voix françaises et garde les scènes sans dialogue muettes. Surveille ton quota inclus. Le Studio ne commande aucun crédit supplémentaire.

Dans **Réglages**, les planches et l’image de raccord sont activées par défaut pour les nouvelles installations. Le Studio conserve ton choix pour les planches si tu l’avais déjà enregistré. La première image jointe reste celle à animer. Pour un décor déjà vu, le Studio joint une image extraite vers la fin du clip indiqué, ou son image de départ si le clip manque. Sans indication de décor, il utilise le plan précédent si un personnage revient. Un nouveau décor explicite coupe ce raccord. Le Studio rappelle les voix du scénario même si tu désactives les deux options. Vérifie les visages, les accessoires et les voix avant le montage.

Le Studio transmet chaque scène à Grok Build sans ouvrir d’onglet. Si la vidéo tarde, recherche la copie locale depuis la carte avant de la redemander. Une ancienne demande envoyée dans le navigateur ne peut plus être récupérée automatiquement. Dépose le MP4 sur la scène ou clique sur **Oublier l’ancienne demande** pour débloquer la file. Cette action ne lance aucune génération.

## Pour assembler le film sur ton ordinateur

1. Quand toutes les vidéos sont prêtes, vérifie les alertes, la musique et les sous-titres.
2. Clique sur **Créer le MP4**. Le Studio utilise les outils qu’il a téléchargés et vérifie le résultat avant de remplacer le film précédent.
3. Clique sur **Regarder le film** pour le contrôler, puis sur **Montrer le fichier** pour retrouver le MP4. Tu peux lancer **Recréer le MP4** après une correction.

### FFmpeg et ses licences

Le Studio utilise [FFmpeg](https://ffmpeg.org), © les développeurs de FFmpeg, sans garantie. Tu n’as rien à installer pour monter ton film dans le Studio. Tu peux consulter, modifier et redistribuer ces composants dans les conditions de leurs licences.

- **Lecture** — Electron charge FFmpeg sous GNU LGPL 2.1 ou ultérieure. Dans les [versions du Studio](https://github.com/navidemad/studio-tiktok/releases), ouvre celle que tu as installée et prends le fichier `sources-ffmpeg-electron-*.tar.gz`. Les avis et licences sont aussi dans `Contents/Resources/contenu/licences` dans l’application Mac ou dans `resources/contenu/licences` sous Windows.
- **Montage** — Le Studio lance FFmpeg et ffprobe séparément sous GNU GPL 3 ou ultérieure. Le lien dans ta version du Studio mène au [lot des outils de la 0.9.3](https://github.com/navidemad/studio-tiktok/releases/tag/outils-2fe6489efd051bc3). Télécharge `sources-ffmpeg-montage-8.1.4.tar.gz` pour obtenir le code, les bibliothèques et la procédure de compilation sans les outils IA. Chaque archive des outils contient également `video/sources` et `video/licences`.

### Utiliser un script de montage

Pour assembler le film séparément, utilise **Préparer le montage**. Les scripts ont besoin de FFmpeg et de ffprobe sur l’ordinateur qui les exécute.

- **Windows** — dans le terminal, lance `winget install Gyan.FFmpeg`. Dans le dossier du film, double-clique ensuite sur `montage.bat`.
- **Mac** — si tu utilises Homebrew, lance `brew install ffmpeg`. Dans le dossier du film, lance ensuite `bash montage.sh`.

Prépare à nouveau le montage après chaque changement de vidéo. Le studio réécrit les clips du film et les scripts dans le dossier indiqué. Garde les fichiers ensemble, sans les renommer. Le montage adapte les clips au format vertical 720 × 1 280 à 30 images par seconde. Prévois de la place pour les copies temporaires.

Pour incruster les sous-titres dans l’image, il faut une version de FFmpeg avec libass. Si le script produit `film-sous-titres-separes.mp4`, tu peux aussi importer `sous-titres.srt` dans ton logiciel de montage.

Si tu utilises le dossier Téléchargements, le studio peut te montrer le script dans son dossier. Sur Mac, clique sur **Copier la commande de montage**, colle-la dans le Terminal et appuie sur Entrée. Sur Windows, double-clique sur le fichier **montage.bat** sélectionné. Si tu as choisi un autre dossier dans les réglages du studio, suis les étapes manuelles ci-dessus.

## Sauvegarder un film ou le transférer

Dans **Production**, clique sur **Sauvegarder le film** sous **Fichiers du film**. Copie le fichier `.studio` du dossier du film sur ton autre ordinateur. Il contient le scénario et les images et vidéos prêtes. Les conversations, les demandes en attente et les réglages restent sur l’ordinateur d’origine.

Dans **Importer un package**, choisis le fichier `.studio`, vérifie l’aperçu et clique sur **Restaurer une copie**. Le film d’origine reste intact. Vérifie les images avant de générer les vidéos manquantes.

## Transcrire la vidéo source

Tu peux choisir un fichier de sous-titres SRT ou VTT et retrouver chaque passage dans la vidéo. Ces repères concernent uniquement la source. Pour transcrire sans sous-titres, choisis la langue puis **Transcrire la vidéo**. Le studio télécharge le modèle depuis Hugging Face au premier usage. Whisper fonctionne sur ton ordinateur et tu peux l’arrêter sans perdre le texte précédent.

## Comparer deux images avant de faire les vidéos

Dans la scène, clique sur **Comparer une variante** et choisis une image de ton ordinateur. Si plusieurs planches sont disponibles, sélectionne la référence à gauche. **Garder l’image actuelle** ferme la comparaison sans changer le film. **Utiliser la variante** remplace l’image. Il faudra revalider les images et refaire les plans qui en dépendent.

Pour départager deux outils déjà inclus dans tes abonnements, garde les mêmes références et le même texte avec **Copier le prompt**. Essaie trois plans du même personnage, un portrait, un plan avec deux personnages et un changement de décor. Pour chaque plan et chaque outil, compte les essais jusqu’à la première image utilisable. Accorde un point pour le visage, un pour la tenue et un pour le décor. Note aussi si le cadrage vertical coupe un élément important. À qualité égale, privilégie celui qui demande le moins de reprises.
