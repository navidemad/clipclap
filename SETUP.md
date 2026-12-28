# Bien démarrer avec ClipClap

## Installer l’application

**[Télécharge ClipClap et suis les trois étapes d’installation](https://navidemad.github.io/clipclap/#installation)** pour Windows 64 bits (x64).

- Si la page ne s’ouvre pas, [télécharge la dernière version sur GitHub](https://github.com/navidemad/clipclap/releases/latest). Choisis le fichier qui finit par `-windows-x64.exe` sur Windows.
- Tu peux aussi [installer avec PowerShell](#installer-avec-powershell).
- Si tu viens de l’extension, [récupère tes films avant de modifier les réglages](#passer-de-lextension-à-lapplication).
- Si tu utilises déjà ClipClap, [retrouve tes films après la mise à jour](#retrouver-tes-films-après-la-mise-à-jour).

### Installer avec PowerShell

Une seule commande télécharge la dernière version, vérifie son empreinte et l’installe. Relance la même commande pour mettre à jour à la main.

Sur Windows (64 bits), dans **PowerShell** :

```powershell
irm https://raw.githubusercontent.com/navidemad/clipclap/main/scripts/installer/windows.ps1 | iex
```

Sur Windows, l’installation se fait pour ton seul compte, sans droits administrateur. Tes projets et réglages restent en place.

<a id="relier-le-studio-aux-abonnements"></a>

## Relier ClipClap aux abonnements

Au premier lancement, ClipClap télécharge ses outils et te montre les comptes à relier avant ton premier film. Il vérifie tout seul ceux que tu as déjà connectés. Tu retrouves les mêmes commandes dans **Comptes**, dans la colonne de gauche. Un triangle rouge y signale un compte à relier.

1. Clique sur **Connecter ChatGPT**.
2. Connecte-toi avec ton compte ChatGPT dans le terminal qui s’ouvre. Tu n’as pas besoin de clé API. Ferme le terminal une fois la connexion terminée, puis reviens dans ClipClap. Il vérifie ton compte tout seul.
3. Recommence avec **Connecter Grok** pour les vidéos.
4. Sur Mac, l’histoire s’écrit avec Claude par défaut. Clique sur **Connecter Claude**, ou choisis **ChatGPT** dans la carte **Écrire**. Sous Windows, ChatGPT écrit par défaut. Dans la carte **Animer**, tu peux remplacer Grok par Happy Wan ou Seedance.
5. Chaque compte connecté doit afficher **Prêt**. ClipClap s’en souvient aux prochains lancements. Si la vérification échoue, clique sur **Réessayer**.

Un nouveau projet demande ces trois comptes. Un film déjà commencé s’ouvre toujours, même si un compte se déconnecte. Pour reprendre un film enregistré, double-clique sur son fichier `.studio`.

Ouvre **Projets** en haut de la fenêtre pour retrouver un film. Le bandeau suit dix étapes. Prépare la **Source**, les **Personnages** et l’**Adaptation**, puis relis le **Scénario**. Vérifie les **Planches** et les **Images** avant la **Validation**. Une fois les **Vidéos** prêtes, règle le **Montage**, puis clique sur **Passer à l’export** pour ouvrir **Export**. Clique sur une étape déjà atteinte pour la revoir. Une fois le scénario créé, les quatre premières étapes permettent de relire les informations du film. Revenir sur une étape ne relance aucune génération.

Tes projets restent sur cet ordinateur. Chaque service IA garde ta connexion et reçoit les éléments que tu lui envoies.

## Suivre ton compte TikTok

**Mon TikTok**, dans la colonne de gauche, montre tes abonnés, tes vues sur 30 jours et les chiffres de tes vidéos publiques. C’est facultatif. ClipClap lit ton compte et n’y publie rien.

TikTok demande une clé, que tu crées toi-même. La page **Mon TikTok** donne les étapes et l’adresse à copier. Colle ensuite la **Client key** et le **Client secret**, clique sur **Connecter mon compte TikTok** et accepte l’accès dans ton navigateur.

- La clé reste chiffrée sur ton ordinateur. Elle ne rejoint pas tes sauvegardes. Ne la partage pas.
- TikTok ne donne que le total de chaque vidéo. Tant que ClipClap n’a pas 30 jours de relevés, il affiche « Au moins ». Ouvre-le régulièrement.
- Si la page de TikTok montre une erreur, vérifie l’adresse de redirection et la présence de ton compte dans « Target users ». TikTok peut mettre jusqu’à une heure à l’ajouter.
- Pour tout effacer, ouvre le menu **⋯** de la page, puis choisis **Déconnecter mon compte**.

## Dépannage

Dans **Debug**, en bas de la colonne de gauche, vérifie la version de ClipClap et les erreurs récentes. Vérifie aussi l’espace libre dans les réglages de ton ordinateur.

| Ce que tu vois | Que faire |
| --- | --- |
| Windows ne reconnaît pas ClipClap | Ouvre le [guide d’installation](https://navidemad.github.io/clipclap/#installation) et déplie l’aide sous les étapes de ton système. |
| « ClipClap installe ses outils IA » ne disparaît pas | Vérifie Internet et l’espace disque (prévois au moins 2 Go pour les nouveaux outils, en plus de tes films), puis ferme et rouvre ClipClap : il reprend le téléchargement. |
| Aucune mise à jour n’arrive | Vérifie Internet, puis ferme et rouvre ClipClap. Le journal technique est dans `%LOCALAPPDATA%\ClipClap\journal.log` (Windows). |

## Passer de l’extension à l’application

Tes films de l’extension restent dans le navigateur : l’application démarre vide. Pour les reprendre :

1. Dans l’extension, termine les générations en cours. Ouvre **Réglages → Sauvegarde complète** et clique sur **Sauvegarder tout le studio**. Note les nombres de films, de brouillons et de médias.
2. Dans l’application, **avant de créer un projet ou de changer un réglage**, ouvre **Réglages → Sauvegarde → Vérifier ou restaurer une sauvegarde** et choisis le fichier `.studio-local`.
3. Compare les trois nombres, puis clique sur **Tout restaurer**. Laisse l’app ouverte jusqu’à la réouverture de ClipClap.
4. Ouvre un film et un brouillon pour vérifier images, vidéos et réglages. Si tu avais choisi un dossier de films, choisis-le à nouveau dans **Réglages → Dossier des films**.

Garde l’extension et ta sauvegarde tant que tout n’est pas vérifié. Le fichier `.studio-local` contient tes données privées et n’est pas chiffré.

## Retrouver tes films après la mise à jour

Si tu utilises déjà l’application, sauvegarde tes projets avant de changer de version. À la première ouverture, laisse ClipClap copier tes médias et tes projets sur le même ordinateur. Prévois assez de place pour une deuxième copie des originaux. Si ClipClap signale un manque de place, libère de l’espace et rouvre-le. Garde tes données d’origine.

Dans **Réglages → Dossier des films**, vérifie le dossier des films. Si tu avais choisi un dossier, sélectionne-le de nouveau ou clique sur **Revenir à Téléchargements**. ClipClap attend ton choix avant de pouvoir y créer le MP4.

Pour ouvrir une sauvegarde, double-clique sur le fichier ou choisis **Ouvrir avec → ClipClap**. Vérifie l’aperçu avant de confirmer.

- Un fichier `.studio` crée une copie du film. Pour le choisir depuis l’app, ouvre **Réglages**, puis **Sauvegarde**, et clique sur **Importer un film ou un scénario IA**.
- Un fichier `.clipclap` (ou `.studio-local`, son ancien nom) restaure tous les projets et les réglages dans un studio vide. Tu peux aussi l’ouvrir dans **Réglages → Sauvegarde**. Conserve les MP4 de montage exportés à part.

## Mises à jour

L’application vérifie les nouvelles versions au lancement, puis toutes les 30 minutes. Quand une version est prête, une notification l’annonce. Clique sur la notification pour redémarrer après les opérations en cours. Tu peux aussi attendre la fin de tes travaux et choisir **Quitter ClipClap** pour installer la mise à jour.

ClipClap vérifie la signature de la liste des mises à jour, la taille et l’empreinte du fichier avant de l’installer. Il refuse les versions plus anciennes.

## Utiliser ClipClap après installation

<details>
<summary>Choisir l’IA qui écrit et son niveau de réflexion</summary>

### Choisir l’IA qui écrit

Dans **Réglages → Écriture**, choisis **Claude** ou **ChatGPT** pour adapter la vidéo, retravailler la proposition et rédiger le scénario. ChatGPT crée toujours les images et garde les traductions, les corrections de prises, la musique et le Radar.

Choisis ensuite un niveau dans **Réglages → Niveau d’écriture**.

**Équilibré** réduit la réflexion pour les modifications. **Économique** vise une réflexion faible partout et **Approfondi** vise une réflexion élevée. ClipClap ajuste ces niveaux selon les options disponibles. Il utilise le dernier Opus avec Claude et le modèle par défaut de Codex avec ChatGPT. Ces réglages ne changent ni le prix de ton abonnement ni la création des images.

Sous **Choisir moi-même les modèles**, choisis un modèle puis un niveau de réflexion par étape. ClipClap interroge le compte de l’IA choisie sans envoyer ton film. Après un changement de forfait, clique sur **Actualiser les modèles**. Si un choix manque, sélectionne une autre option ou repasse en automatique. ClipClap vérifie à nouveau les choix avant chaque envoi.

L’IA choisie reçoit les échanges précédents et les images cochées. Si tu modifies les réglages pendant la rédaction du scénario, les changements s’appliqueront à ta prochaine demande.

</details>

<details>
<summary>Travailler sur un autre film, mettre en pause ou quitter</summary>

### Continuer pendant la production

Tu peux ouvrir un autre film pendant que ClipClap crée les images ou les vidéos du premier. ClipClap traite un film à la fois. Si tu fermes la fenêtre pendant une production, tu peux la retrouver depuis l’icône de ClipClap près de l’horloge sur Windows, même si les notifications sont désactivées.

Pour faire une pause, clique sur **Arrêter…**, puis choisis **Arrêter après cette tâche**. Pour fermer l’application, choisis **Quitter ClipClap**. Si tu interromps une demande déjà envoyée, elle peut compter dans ton quota. À la réouverture, essaie de récupérer la copie locale avant de relancer une génération.

</details>

<details>
<summary>Animer les scènes avec Grok, Happy Wan ou Seedance, ou importer tes vidéos</summary>

### Choisir le moteur vidéo

Par défaut, les vidéos du film passent par **Grok Imagine**. Le mode zéro rétention de Grok Build bloque les vidéos. Dans **Comptes**, ouvre **Confidentialité de Grok** et suis les étapes. Si tu désactives ce mode, Grok pourra conserver les données envoyées et s’en servir pour s’entraîner. ClipClap ne modifie jamais ce réglage. Tu peux conserver ce mode et importer des MP4 à la main.

Valide les images, puis teste la voix sur une scène ou clique sur **Générer les vidéos**. Grok anime chaque image avec les voix françaises et garde les scènes sans dialogue muettes. Surveille ton quota inclus. ClipClap ne commande aucun crédit supplémentaire.

ClipClap joint toujours les planches et l’image de raccord. La première image jointe reste celle à animer. Pour un décor déjà vu, ClipClap joint une image extraite vers la fin du clip indiqué, ou son image de départ si le clip manque. Sans indication de décor, il utilise le plan précédent si un personnage revient. Un nouveau décor explicite coupe ce raccord. ClipClap rappelle les voix du scénario. Vérifie les visages, les accessoires et les voix avant le montage.

ClipClap transmet chaque scène à Grok Build sans ouvrir d’onglet. Si la vidéo tarde, recherche la copie locale depuis la carte avant de la redemander. Une ancienne demande envoyée dans le navigateur ne peut plus être récupérée automatiquement. Dépose le MP4 sur la scène ou clique sur **Oublier l’ancienne demande** pour débloquer la file. Cette action ne lance aucune génération.

### Utiliser Happy Wan

Ce modèle est **payant**, à la seconde de vidéo, sur ton propre compte Higgsfield. Son prix s’ajoute à tes abonnements.

Prix annoncé le 23/12/2026 : 0,10 $ par seconde en 720p, 0,05 $ en 480p. Tout compte Higgsfield avec du crédit y a accès.

1. Crée une clé API dans la [console Higgsfield](https://console.higgsfield.ai) et ajoute du crédit à ton compte.
2. Dans **Comptes**, colle la clé complète, sous la forme `identifiant:secret`. ClipClap la vérifie sans lancer de vidéo et la chiffre sur ton ordinateur.
3. Dans **Réglages → Vidéos**, choisis **Happy Wan** comme moteur des prochaines vidéos. Prends **480p** pour tes essais et **720p** pour les vidéos à publier. Choisis-le avant d’adapter ta vidéo : le scénario aura moins de scènes, plus longues. Un scénario déjà commencé ne change pas.
4. Dans ton film, valide les images, puis clique sur **Préparer les vidéos**. Claude ou ChatGPT écrit un prompt par scène, puis ClipClap affiche le prix en dollars et attend ton accord.
5. Pour relire une consigne avant de payer, annule et ouvre **Consigne vidéo** dans la fiche de la scène. Tu peux ensuite lancer cette scène seule ou tout le lot.

Les images de la scène, les planches des personnages et la consigne vidéo sont envoyés à Higgsfield. Par défaut, Higgsfield peut s’en servir pour entraîner ses modèles : active **Exclude data from training** dans les **Settings** de sa console pour refuser.

Le prix affiché avant l’envoi est un maximum : il ne déduit pas les promotions d’Higgsfield. Dans **Activité**, le coût du film est noté « au plus » jusqu’à ce que ClipClap relève le montant réellement débité. Si tu fais aussi des vidéos avec ce compte en dehors de ClipClap, ce relevé peut rester impossible.

Une vidéo refusée ou en échec n’est pas facturée. Si la vidéo tarde ou si l’app se ferme, clique sur **Récupérer la vidéo** : ClipClap la retrouve sans la repayer. Higgsfield la garde 7 jours. ClipClap ne change jamais de moteur sans que tu changes ce réglage.

### Utiliser Seedance

Ce modèle passe par **Dreamina**, le service de ByteDance. Il se paie avec les **crédits** de ton compte Dreamina, en plus de tes autres abonnements.

Prix annoncé par Dreamina le 19/12/2026, hors promotion : 37 crédits par seconde en 720p, 17 crédits en 480p. Dreamina réserve cet accès à certains abonnements et ne dit pas dans quels pays il est ouvert. **Avant de t’abonner pour ClipClap, vérifie que ton offre donne accès à Seedance 2.5 et à l’outil Dreamina CLI.**

Seedance est nouveau dans ClipClap et n’a pas encore été essayé avec un vrai compte. Commence par une seule scène en 480p.

1. Dans **Comptes**, choisis **Seedance** dans la carte **Animer**, puis clique sur **Connecter Dreamina**. La première fois, ClipClap télécharge l’outil officiel de Dreamina (36 Mo).
2. Connecte-toi sur la page qui s’ouvre dans ton navigateur et accepte la demande. ClipClap vérifie ton compte tout seul et affiche tes crédits.
3. Dans **Réglages → Vidéos**, choisis **480p** pour tes essais ou **720p** pour les vidéos à publier. Comme avec Happy Wan, choisis ton moteur avant d’adapter ta vidéo : le scénario aura moins de scènes, plus longues.
4. Dans ton film, valide les images, puis clique sur **Préparer les vidéos**. ClipClap affiche le prix en crédits et attend ton accord. Les vidéos partent une par une.

Les images de la scène, les planches des personnages et la consigne vidéo sont envoyées à Dreamina, dans un projet « ClipClap » de ton compte. Lis les conditions de Dreamina pour savoir ce qu’il en garde.

Le prix affiché est un maximum : Dreamina refuse de le dépasser. Il ne dit pas s’il rend les crédits d’une vidéo en échec, alors ClipClap garde cette dépense dans le coût du film. Si la vidéo tarde ou si l’app se ferme, clique sur **Récupérer la vidéo** : ClipClap la retrouve sans la repayer.

Si quelque chose bloque, ouvre **Debug**, clique sur **Copier le rapport** et envoie-le au développeur. Il contient les derniers échanges techniques avec Dreamina, sans tes consignes ni ton compte.

</details>

## Pour assembler le film sur ton ordinateur

1. Quand toutes les vidéos sont prêtes, vérifie les alertes et les sous-titres. Le MP4 garde le son des scènes : la musique se choisit après l’export et s’ajoute dans TikTok.
2. Clique sur **Créer le MP4**. ClipClap utilise les outils qu’il a téléchargés et vérifie le résultat avant de remplacer le film précédent.
3. Clique sur **Regarder le film** pour le contrôler, puis sur **Montrer le fichier** pour retrouver le MP4. Tu peux lancer **Recréer le MP4** après une correction.

### FFmpeg et ses licences

ClipClap utilise [FFmpeg](https://ffmpeg.org), © les développeurs de FFmpeg, sans garantie. Tu n’as rien à installer pour monter ton film dans ClipClap. Tu peux consulter, modifier et redistribuer ces composants dans les conditions de leurs licences.

- **Lecture** — Electron charge FFmpeg sous GNU LGPL 2.1 ou ultérieure. Dans les [versions de ClipClap](https://github.com/navidemad/clipclap/releases), ouvre celle que tu as installée et prends le fichier `sources-ffmpeg-electron-*.tar.gz`. Les avis et licences sont aussi dans `resources/contenu/licences` sous Windows.
- **Montage** — ClipClap lance FFmpeg et ffprobe séparément sous GNU GPL 3 ou ultérieure. Suis le lien de ClipClap vers le lot d’outils correspondant à ta version. Télécharge `sources-ffmpeg-montage-8.1.4.tar.gz` pour obtenir le code, les bibliothèques et la procédure de compilation sans les outils IA. Chaque archive des outils contient également `video/sources` et `video/licences`.

<details>
<summary>Préparer un montage séparé avec FFmpeg et les sous-titres</summary>

### Utiliser un script de montage

ClipClap crée le film lui-même. Pour le remonter ailleurs, ouvre **Publication sur TikTok**, puis clique sur **Copier les images et vidéos** : le dossier du film reçoit aussi les sous-titres, `montage.sh` pour Mac et `montage.bat` pour Windows. Les scripts ont besoin de FFmpeg et de ffprobe sur l’ordinateur qui les exécute.

- **Mac** — ouvre le Terminal, tape `bash` suivi d’un espace, glisse `montage.sh` dans la fenêtre, puis appuie sur Entrée.
- **Windows** — dans le terminal, lance `winget install Gyan.FFmpeg`. Dans le dossier du film, double-clique ensuite sur `montage.bat`.

Copie à nouveau les fichiers après chaque changement de vidéo. Le studio réécrit les clips du film et les scripts dans le dossier indiqué. Garde les fichiers ensemble, sans les renommer. Le montage adapte les clips au format vertical 1 080 × 1 920 à 30 images par seconde. Il coupe aussi les blancs avant et après les voix, dans les scènes de dialogue. Pour garder les vidéos entières, décoche **Couper les blancs au début et à la fin des scènes** : à l’étape Montage, clique sur **Modifier** à côté de **Sous-titres et coupe**. Prévois de la place pour les copies temporaires.

Pour incruster les sous-titres dans l’image, il faut une version de FFmpeg avec libass. Si le script produit `film-sous-titres-separes.mp4`, tu peux aussi importer `sous-titres.srt` dans ton logiciel de montage.

</details>

## Sauvegarder un film ou le transférer

Ouvre ton film et clique sur **Sauvegarder le projet**, en haut, à côté de **Accéder au dossier**. Copie le fichier `.studio` du dossier du film sur ton autre ordinateur. Il contient le scénario et les images et vidéos prêtes. Les conversations, les demandes en attente et les réglages restent sur l’ordinateur d’origine.

Ouvre **Réglages**, puis **Sauvegarde**. Dans **Importer un film ou un scénario IA**, choisis le fichier `.studio`, vérifie l’aperçu et clique sur **Restaurer une copie**. Le film d’origine reste intact. Vérifie les images avant de générer les vidéos manquantes.

## Transcrire la vidéo source

Tu peux choisir un fichier de sous-titres SRT ou VTT et retrouver chaque passage dans la vidéo. Ces repères concernent uniquement la source. Pour transcrire sans sous-titres, choisis la langue puis **Transcrire la vidéo**. Au premier usage, ClipClap télécharge automatiquement Qwen3-ASR 1.7B depuis Hugging Face et son moteur depuis GitHub (environ 2,55 Go au total). Prévois 3 Go libres. Ensuite, tu peux transcrire hors ligne. Le son reste sur ton ordinateur. Les repères marquent le début des passages, pas chaque mot. Tu peux arrêter la transcription sans perdre ton texte précédent.

ClipClap utilise Vulkan sur Windows x64. Sous Windows, mets à jour le pilote de ta carte graphique si la transcription échoue.

<details>
<summary>Comparer une variante et choisir la meilleure image</summary>

## Comparer deux images avant de faire les vidéos

Dans la scène, ouvre le menu **⋯** de l’image, clique sur **Comparer une variante** et choisis une image de ton ordinateur. Si plusieurs planches sont disponibles, sélectionne la référence à gauche. **Garder l’image actuelle** ferme la comparaison sans changer le film. **Utiliser la variante** remplace l’image. Il faudra revalider les images et refaire les plans qui en dépendent.

Pour départager deux outils déjà inclus dans tes abonnements, garde les mêmes références et le même texte avec **Copier le prompt**. Essaie trois plans du même personnage, un portrait, un plan avec deux personnages et un changement de décor. Pour chaque plan et chaque outil, compte les essais jusqu’à la première image utilisable. Accorde un point pour le visage, un pour la tenue et un pour le décor. Note aussi si le cadrage vertical coupe un élément important. À qualité égale, privilégie celui qui demande le moins de reprises.

</details>
