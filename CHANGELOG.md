## 0.13.0

<!-- base 2d352f05af9f00cf854651a5a86e0ab4c9af2d020ffdf4dbda1809394f73b59d canal 0.12.0 -->

### Trois moteurs pour animer tes scènes

- Grok reste le moteur par défaut. Tu peux aussi choisir **Happy Wan**, payé en dollars sur ton compte Higgsfield, ou **Seedance**, payé avec les crédits de ton compte Dreamina.
- Le prix s’affiche avant chaque envoi et rien ne part sans ton accord. Après une coupure, ClipClap retrouve une vidéo déjà payée sans la repayer. Le coût de chaque film reste visible dans tes projets.
- Avec Happy Wan, lance jusqu’à quatre vidéos à la fois.
- **Seedance est tout nouveau** et n’a pas encore été essayé avec un vrai compte Dreamina. Commence par une seule scène en 480p et vérifie d’abord que ton abonnement Dreamina donne accès à Seedance 2.5.

### Écris avec Claude ou ChatGPT

- Choisis l’IA qui écrit l’histoire et les scènes. ChatGPT dessine toujours les images.
- Crée ton film écran par écran : le point de départ, les personnages, le style, la durée, le ton, puis la fin. Un brouillon rouvert revient là où tu l’avais laissé.
- L’IA relit l’histoire dès qu’elle est écrite et propose des retouches. Tu gardes celles qui te plaisent, ou tu corriges toi-même.

### Des images vérifiées avant de payer les vidéos

- Les planches et les images sont relues dès qu’elles sont prêtes. Chacune reçoit un avis, « À garder » ou « À refaire », avec la correction déjà écrite.
- Corrige une planche ou une scène avec tes mots.
- La miniature devient une vraie affiche. Au premier épisode, choisis parmi trois, avec le conseil de l’IA. Les épisodes suivants gardent le même style.

### Tes films et tes séries

- La page **Projets** montre l’image, l’avancement et le coût de chaque film, avec une ligne par série.
- Une suite garde le visage de tous les personnages de la série et peut en accueillir un nouveau.
- ClipClap garde une copie de tes projets par jour d’utilisation, cinq au plus. Il propose de repartir de la dernière si leur fichier s’abîme.

### Un montage plus simple

- L’IA contrôle le film à l’arrivée au montage et signale seulement ce qui mérite ton attention.
- Les sous-titres s’affichent mot par mot, calés sur les voix. Le film sort en 1080 × 1920.
- Pour publier, envoie le film, la miniature et la description vers ton téléphone avec un QR code. Les deux appareils doivent être sur le même Wi-Fi.

### Radar et Mon TikTok

- Le Radar garde 30 jours de mémoire, s’ouvre sur les séries à reprendre et lit treize langues.
- **Mon TikTok** suit tes abonnés, tes vues et chaque vidéo publique. L’épisode suivant peut tenir compte de ces résultats. ClipClap lit ton compte et n’y publie rien.

### Si quelque chose bloque

- Les comptes à relier, leur quota restant et le geste à faire sont réunis dans **Comptes**.
- Dans **Debug**, clique sur **Copier le rapport** et envoie-le au développeur. Tes clés, tes adresses et tes noms de compte y sont masqués.

### Améliorations

- Fenêtre du prix qui se rouvrait vide, et essais de release sous Linux et Windows (#444)

## 0.12.0

<!-- base 7fc5dfdc8d295e406a706b0ae38aa8a82e52b4909bf570b344e3d7f171a5012e canal 0.11.1 -->

### Des consignes vidéo plus précises pour Grok

- Codex décrit chaque scène dans un prompt autonome, avec les mouvements, le cadrage, le rythme et le son.
- Par défaut, ClipClap envoie ce texte tel quel à Grok Build, sans consigne générique supplémentaire. Si Grok propose une reformulation, ClipClap bloque la génération. Tes modèles personnalisés restent disponibles.
- Prévisualise le storyboard avant de lancer les vidéos. Retrouve le temps d’attente et le nombre de relances dans l’activité du film. Indique tes tarifs pour estimer le coût des générations.

### Une mise en scène cohérente d’un épisode à l’autre

- Choisis une ambiance visuelle et une direction de caméra pour tout le film. Tu peux réunir des personnages de plusieurs univers et reprendre leurs références visuelles dans l’épisode suivant.
- Règle l’accent et le débit de chaque personnage. Les répliques tiennent compte des gestes et des pauses. Ajuste aussi l’ambiance sonore, les bruitages et les silences de chaque scène.
- Indique la durée que tu veux et vérifie le découpage du scénario. Pour les scènes de sport, adapte les mouvements à la discipline choisie.

### Du Radar TikTok au scénario

- Retrouve tes vidéos suivies, consulte leurs courbes et repère les créneaux de publication depuis le Radar.
- Demande à ChatGPT pourquoi une vidéo fonctionne. Le Radar garde l’analyse pendant 30 jours. Reprends les idées et les suggestions musicales pour créer ta propre adaptation.

## 0.11.1

<!-- base ec30f8ba971fbfd3e9e792c10d2aa792bc3453ee7a2600d01faff3df330f91c3 canal 0.10.0 -->

### Crée ton film en dix étapes

- Le bandeau range les étapes en trois phases, Préparer, Produire et Finir, et compte les planches, images et vidéos prêtes. Tes projets s’ouvrent depuis le menu « Projets », à côté du nom du film.
- Chaque étape commence par une consigne et son action principale, toujours en haut de l’écran.
- Choisis tes personnages dans une bibliothèque plus large. Ta demande et tes réglages restent visibles à droite.
- Les réglages sont réunis au même endroit et le rythme de chaque film est conservé.

### Pars d’une vidéo ou d’une idée

- Pas de vidéo ? Décris ton idée en une phrase et ChatGPT en tire une histoire originale.
- Traduis les dialogues en français dès la source et exporte-les en TXT, SRT ou VTT, sans demander d’adaptation.
- La transcription se fait sur ton ordinateur avec Qwen3-ASR, sur Mac comme sur Windows. Pour une vidéo TikTok, ClipClap prend le MP4 avec le son.
- Avant l’écriture du scénario, relis le résumé de l’adaptation et ses répliques scène par scène. Demande trois accroches et trois fins, puis choisis-les séparément.

### Réalisation et production

- La mise en scène suit mieux le dialogue, l’émotion et l’action, et les objets restent les mêmes d’une scène à l’autre.
- Teste les scènes difficiles avant de lancer tout le lot, puis valide les images directement dans la galerie.
- Corrige une prise avec ChatGPT. Les médias reçus s’affichent dès leur arrivée.

### Dialogues, musique et montage

- Cale chaque phrase sur les pauses de la voix et ajuste les repères à l’écoute avant de valider les dialogues.
- Compose une musique instrumentale pour tout le film, calée sur ses durées et son moment fort. ChatGPT te suggère aussi trois musiques à ajouter dans TikTok.
- Le montage se résume en un écran. Le MP4 final est séparé des fichiers de secours, regroupés pour un montage à la main.

### Miniatures en série

- Crée des miniatures en série depuis une image ou un film. Compare trois calques proposés par ChatGPT avant de garder le style de la série, et enregistre ses titres.

### Radar TikTok

- Depuis le bandeau, consulte les vidéos qui gagnent le plus de vues sur les chaînes suivies, par langue. Il te faut ton fichier privé `.radar`.

### Corrections

- La bibliothèque de personnages ne passe plus sous les réglages quand tu fais défiler l’écran.

## 0.11.0

<!-- base f4291f77b6f5bfde696f4457e7fa853fbc84f6255332d1728297fa06af30beb6 canal 0.10.0 -->

### Crée ton film en dix étapes

- Le bandeau range les étapes en trois phases, Préparer, Produire et Finir, et compte les planches, images et vidéos prêtes. Tes projets s’ouvrent depuis le menu « Projets », à côté du nom du film.
- Chaque étape commence par une consigne et son action principale, toujours en haut de l’écran.
- Choisis tes personnages dans une bibliothèque plus large. Ta demande et tes réglages restent visibles à droite.
- Les réglages sont réunis au même endroit et le rythme de chaque film est conservé.

### Pars d’une vidéo ou d’une idée

- Pas de vidéo ? Décris ton idée en une phrase et ChatGPT en tire une histoire originale.
- Traduis les dialogues en français dès la source et exporte-les en TXT, SRT ou VTT, sans demander d’adaptation.
- La transcription se fait sur ton ordinateur avec Qwen3-ASR, sur Mac comme sur Windows. Pour une vidéo TikTok, ClipClap prend le MP4 avec le son.
- Avant l’écriture du scénario, relis le résumé de l’adaptation et ses répliques scène par scène. Demande trois accroches et trois fins, puis choisis-les séparément.

### Réalisation et production

- La mise en scène suit mieux le dialogue, l’émotion et l’action, et les objets restent les mêmes d’une scène à l’autre.
- Teste les scènes difficiles avant de lancer tout le lot, puis valide les images directement dans la galerie.
- Corrige une prise avec ChatGPT. Les médias reçus s’affichent dès leur arrivée.

### Dialogues, musique et montage

- Cale chaque phrase sur les pauses de la voix et ajuste les repères à l’écoute avant de valider les dialogues.
- Compose une musique instrumentale pour tout le film, calée sur ses durées et son moment fort. ChatGPT te suggère aussi trois musiques à ajouter dans TikTok.
- Le montage se résume en un écran. Le MP4 final est séparé des fichiers de secours, regroupés pour un montage à la main.

### Miniatures en série

- Crée des miniatures en série depuis une image ou un film. Compare trois calques proposés par ChatGPT avant de garder le style de la série, et enregistre ses titres.

### Radar TikTok

- Depuis le bandeau, consulte les vidéos qui gagnent le plus de vues sur les chaînes suivies, par langue. Il te faut ton fichier privé `.radar`.

### Corrections

- La bibliothèque de personnages ne passe plus sous les réglages quand tu fais défiler l’écran.

## 0.10.0

<!-- base 11253a9ae4a13df5b927e6bdfa3a578538bd345c97749a988f8e91501edac87f canal 0.9.3 -->

### Studio local devient ClipClap

- Retrouve tes projets dans la barre latérale, classés selon ce qui reste à faire. Tu peux aussi les chercher par titre.
- ClipClap est disponible sur Mac Apple Silicon et Windows x64. Cette version ne prend plus en charge les Mac Intel.
- ChatGPT prend en charge toute l’écriture. Tu peux vérifier tes comptes depuis le projet avant de lancer une génération.

### Prépare ton film avant de générer les images

- Lis le storyboard scène par scène avec les répliques et les durées prévues. Les images puis les vidéos prennent le relais dès qu’elles arrivent.
- Vérifie le titre et le badge de ta miniature sur le téléphone et dans la grille du profil, puis ajuste-les sans lancer de génération.
- Corrige les répliques avant de demander une vidéo. Sur les films longs, filtre les scènes qui demandent ton attention.

### Musique et montage

- Retrouve les sons crédités sur tes vidéos TikTok importées. Tu peux demander trois suggestions à ChatGPT et garder un titre à ajouter dans TikTok à la publication.
- Le montage a son propre écran. Prévisualise les sous-titres avec une réplique du film et ajoute un MP3 ou un WAV pour intégrer la musique au fichier final.

### Reprends ton travail

- Récupère une génération en attente depuis la scène concernée. ClipClap précise ce qui sera relancé et demande confirmation à partir de trois générations.
- Consulte les fichiers disponibles et sauvegarde ton projet même sans média. ClipClap ne confirme plus la copie d’un dossier vide.
- À l’import, consulte un exemple de scénario et retrouve les planches réutilisables de tes autres films.
