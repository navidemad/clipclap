---
paths:
  - "src/lib/{audioCues,calage,captions,continuity,correction,coupe,decoupage,delivery,dialogueCheck,gainVoix,mix,montage,phrasesEntendues,planMontage,quality,speech,timing,visual,voice}.ts"
  - "src/lib/{production,quality,visual}.svelte.ts"
  - "src/lib/asr.worker.ts"
  - "src/lib/platform/{montage,transcription}.ts"
  - "src/entrypoints/transcription.ts"
  - "desktop/src/moteur/{montages,qwen,rendu,transcription}.ts"
  - "desktop/outils/video/**"
  - "test/parcours/montage.mjs"
  - "test/electron/{medias,rendu,transcription}.mjs"
---

# Médias, montage et transcription

## Export (vérifié le 14 décembre 2026)

- Pour un changement d’export, de découpage du package, de production, de durées ou de scripts,
  lance `bun run ci --montage` avec Bash ou cmd.exe sous Windows et FFmpeg système (libx264, libvpx-vp9,
  AAC) et ffprobe dans le PATH. Après une construction déjà vérifiée, `bun run test:montage` suffit.
  Vérifié le 16 décembre 2026, le FFmpeg minimal du Studio ne fournit pas `-hash` aux scripts de secours.
  Le test exporte les fichiers dans un dossier jetable et y exécute le script créé par le Studio.
  Il vérifie les raccords sonores et la sortie selon
  la présence du filtre `subtitles`. Il lance le BAT sous Windows, le SH ailleurs, sans contacter les sites IA.

## Trois montages, une seule écriture des commandes (vérifié le 24 décembre 2026)

`planMontage()` rend les arguments de chaque commande FFmpeg du film. `rendu.ts` les lance, `montage.ts` les écrit dans `montage.sh`
et `montage.bat` : corriger une commande à cet endroit seulement. Le déroulé (reprise, contrôles, nettoyage) reste écrit par script.

- Une liste entièrement calculée par l'app est impossible : il faut sonder chaque prise, et les scripts servent quand les outils de l'app manquent.
- `montage.bat` n'a jamais pu finir de la version 0.9.3 à la 0.12.0 : aucun essai ne l'exécutait. Un essai sur Mac ne dit rien de cmd.exe.
  `montage.yml` lance les deux scripts, sous Ubuntu et sous Windows, sur la PR de release ou à la main.
- Vérifié le 28 décembre 2026, `test:montage` ne contrôle l’incrustation qu’avec un FFmpeg doté de libass. Celui de Homebrew n’en a pas :
  deux échecs liés au 1080p ne se sont vus que sur la PR de release. Sur Mac, l’essayer avec `ffmpeg-full` en tête du `PATH`,
  et sans `BASH_ENV` si ce réglage du poste change le `PATH` de `bash`.
- Garder `-nostdin` : un « q » tapé dans la fenêtre arrête FFmpeg avec le code 0. Un film de 80 s est sorti à 36 s, sans erreur.
  `ffprobe` refuse cette option.
- `-format_whitelist` vaut pour une vidéo seule. Sur `lavfi`, un SRT ou une liste de concaténation, FFmpeg refuse l'entrée.
- La reprise (`.studio-cache`) sert à relancer le script : 8 scènes de 10 s, 35 s la première fois, 9 s si seul le texte change,
  15 s pour une scène remplacée. Elle n'enregistre rien avant le contrôle final, donc ne reprend pas un montage interrompu.

## Son du montage Windows (vérifié 2026-12-14)

Dans le BAT, `findstr audio "%work%/audio.txt"` cherche `audio.txt` hors du sous-dossier
et remplace les voix par du silence. Lire la sortie de ffprobe avec une redirection et des
antislashs. Vérifier le niveau du PCM décodé dans la CI Windows, la présence de la piste AAC ne suffit pas.

## Cadence du montage (vérifié le 20 décembre 2026)

Trois prises Grok de 145 images à 24 i/s donnent chacune 181 images à 30 i/s. Avec l’horloge MP4 de
1 000 Hz, le montage sans incrustation a perdu une fraction de milliseconde aux raccords et échoué au
contrôle de cadence. Garder une horloge multiple de 30 pour les plans préparés et changer la clé de
cache des scripts quand leur recette change. Une mire fixe seule ne reproduisait pas le défaut.

## Film en 1080p (vérifié le 28 décembre 2026)

TikTok demande des vidéos « 1080p or higher » pour la récompense additionnelle (Creator Academy, `crp-unlock-additional-reward`), sans dire
comment il le contrôle ni s'il reconnaît une vidéo agrandie. `CADRE` (`planMontage.ts`) donne la taille du film à l'app et aux scripts.

- L'agrandissement n'ajoute aucun détail. Il se fait une seule fois, de la prise au cadre, avant les sous-titres : agrandir le MP4 fini
  ajouterait un encodage et rendrait le texte flou. Les 720 × 1280 de `ass.ts` sont un repère de libass, pas la taille du film.
- Sur trois prises réduites puis agrandies de 1,5, face à l'original : VMAF 87,1 avec Lanczos, 86,1 spline, 85,8 bicubique, pour la même durée.
  `unsharp` et `cas` montent le score, mais creusent des halos sur une vidéo compressée : ne pas les ajouter sans juger de vraies prises.
- 75 s de film sur un M5 Pro : images préparées en 21,5 s au lieu de 9,7, 51 Mo au lieu de 25. Jamais mesuré sous Windows.
- Grok Build n'accepte que 480p et 720p. Magi 2 rend déjà du 1080p, que l'ancien montage réduisait.
- Un film créé avant ce changement reste en 720p : `DernierMP4.svelte` lit la taille dans le fichier.

## Cadre du montage (vérifié le 23 décembre 2026)

Grok rend du 720 × 1264. L’ajustement avec bandes laissait 8 lignes noires en haut et en bas, que l’aperçu ne montrait pas.
Jusqu’à 3 % d’écart avec le 9:16, le filtre remplit le cadre et rogne ; au-delà, la vidéo reste entière entre deux bandes.
FFmpeg décide seul avec `iw/ih` : les scripts n’ont pas à connaître les dimensions. `remplitCadre` donne la même règle à l’aperçu.

## Pas de musique dans le MP4 (vérifié le 23 décembre 2026)

Le son du film vient uniquement des prises : la musique s’ajoute dans TikTok, pour les droits. Les anciens films peuvent garder
`mix.music`, `volume`, `duck` et `fade` et un média `<film>:music` : `checkedMix` ignore les réglages, rien ne lit plus le fichier et
il part avec le film. Une sauvegarde `.studio` ou `.clipclap` qui en contient s’ouvre toujours.

## Niveau des voix (vérifié le 23 décembre 2026)

`loudnorm` en une passe manquait sa cible de 0,6 à 1,8 dB sur les prises courtes et faisait varier le volume de 6,1 dB dans une
prise de 12 s. `gainVoix.ts` calcule un gain constant par prise, `min(24, −16 − LUFS, 10,5 − pic)`, sur la prise entière.

- `alimiter` retient ensuite jusqu’à 12 dB des bruits brefs (vérifié le 27 décembre 2026). Avant, une plaque qui casse ou un marteau
  bloquait le gain. Sur neuf vraies prises Happy Wan, l’écart entre scènes passe de 8,2 à 1,7 dB, avec un pic réel de −1,0 dB au plus.
  Garder `latency=1` : les 5 ms d’avance du filtre décalaient le fondu d’entrée et le raccord claquait (`rendu.mjs`).
  L’aperçu a son propre limiteur (`DynamicsCompressorNode`), qui ajoute environ 1 dB à toutes les scènes.
- Mesurer après `aformat=sample_fmts=s16:channel_layouts=stereo`, comme le son entre dans le film : une piste 5.1 mesurée avant
  la réduction en stéréo s’écarte de plusieurs dB. `true_peaks_ch*` est linéaire, et seule la dernière valeur compte.
- `montage.gains` donne ces gains à la page. Les scripts les reçoivent écrits en dur et ne mesurent rien. Sans outils, le gain vaut 0.
- L’aperçu passe par un `GainNode`. Vérifié dans Electron : une vidéo `studio://app/media/…` n’est pas rendue muette par
  `createMediaElementSource`, et le contexte démarre sans geste supplémentaire.

## Blancs coupés au début et à la fin des scènes (vérifié le 23 décembre 2026)

`coupe.ts` calcule les images gardées d'une prise à 30 i/s : 0,15 s avant la première voix, 0,35 s après la dernière. Les bornes se
recalculent depuis `passagesParles`, seule la case (`mix.couper`, vraie par défaut) est enregistrée. Une prise reste entière sans voix
repérée, sans durée mesurée, pour moins de 0,3 s gagnées ou moins de 2 s gardées. Sur quatre vraies prises : 1,50, 1,33, 0,30 et 0 s.

- Deux repères de temps : `production.timeline` donne le film coupé, `production.prises` la vidéo reçue. `state.timings`, l'éditeur de
  sous-titres, l'écoute et le calage travaillent dans la vidéo reçue. Un sous-titre calé hors de la voix élargit les bornes.
- Les scènes `RÉALISATION : ACTION` et `ÉMOTION` restent entières : le metaprompt place leur réplique au moment de la décision ou après
  la figure. Couper avant la voix supprimerait le geste.
- Le premier ou le dernier plan sans réplique dans la TIMELINE du prompt Higgsfield reste entier (`bordsMuets`, `magi.ts`). Vérifié le
  27 décembre 2026 sur neuf vraies prises Happy Wan : la coupe retirait la réaction finale (1,8 s) et la remise d'une bourse (1,1 s), dans des
  scènes de dialogue. Une vidéo Grok ignore ce prompt et suit la règle générale, un fichier importé le suit.
- L'app, les scripts et l'aperçu reçoivent les bornes qui ont calé le SRT. Les clips exportés restent intacts. Le gain reste mesuré sur
  la prise entière.
- Sans les 10 ms de fondu, un son continu fait au raccord une marche treize fois plus grande que son écart normal entre deux échantillons.
  Vérifié le 27 décembre 2026 : une prise entière en a besoin aussi, et le fondu suit la vraie fin du son (`areverse`). Grok rend 4,00 s de son
  pour 4,04 s d'image. Sur six vraies prises, les bords sont déjà presque muets, de −48 à −70 dBFS : le défaut touche surtout un son continu.

## Transcription locale (vérifié 2026-12-14)

Avec le Transformers.js embarqué et whisper-base q8, WebGPU a produit un texte multilingue incohérent
sans exception sur une phrase française que WASM transcrit correctement. Avant d’activer un autre moteur,
comparer le texte obtenu sur le même audio. Un repli sur erreur ne suffit pas.

Les fichiers servis sous `src/public/lib/` sont Transformers.js 3.8.1 et le moteur WebAssembly
ONNX Runtime Web. Le worker les charge depuis l’application. Whisper Base reste utilisé pour le contrôle des dialogues et l’aperçu web.
La source dans Electron utilise Qwen3-ASR via `desktop/src/moteur/qwen.ts`. Vérifié en décembre 2026 sur un TikTok long, un flux DASH 1080p sans audio peut être lu sans erreur. Si TikTok annonce des pistes audio séparées, préférer le MP4 complet. `bun run ci` compare le contenu construit aux sources.

## Sous-titres sans calage enregistré (vérifié le 23 décembre 2026)

Sur la première prise Happy Wan, le partage au nombre de mots affichait la première réplique 0,6 s trop tôt et
la laissait sous le second personnage. `passagesParles` mesure le son de chaque vidéo reçue, sans modèle, et
`repartirVoix` n’étale les répliques que sur ces passages. C’est une estimation : elle ne vérifie pas les mots,
n’est pas enregistrée et cède la place à `timings` (correction manuelle, ou « Caler les sous-titres » dans « À vérifier »).
Un son continu, comme une musique, ramène au partage de toute la scène.

Une vidéo Higgsfield n'est écoutée que dans les plans parlés de son prompt (`plansParles`, `dansPlans`, vérifié le 27 décembre 2026) :
un trousseau de clés ou un marteau se mesure comme une voix. Sur huit vraies prises Happy Wan, l'avance des sous-titres passe de
3,3 s au pire à 0,1 s. Si un plan prévu parlé est silencieux, tous les sons restent. Une vidéo Grok ou un fichier importé n'a pas ce repère.
À distance voisine, `partagerVoix` change de réplique à la pause la plus longue.

Whisper Base arrondit souvent ses repères à la seconde (vérifié le 29 décembre 2026) : sur la scène 3 de « Casier 13 », il donne 0-3, 3-5, 9-11 et
11-14 s pour des voix à 1,1, 3,7, 9,6 et 11,9 s. Un texte parfaitement reconnu était donc le plus mal calé, et « À vérifier » proposait ces temps à
la place d’une estimation juste. `calerVoix` (`calage.ts`) ne demande à Whisper que l’ordre des phrases et leur segment, le son donne les bornes.
Un calage déjà enregistré ne se corrige pas seul.

- Whisper comprend souvent mal : dix prises sur seize ne rendent pas le texte exact. `rangerPhrases` (`phrasesEntendues.ts`) aligne les sons au lieu
  des mots : « Nous vrons pas, si octaventant » retrouve « N’ouvre pas. Si Octave entend ». Deux sons sur trois doivent correspondre.
- Un souffle vaut en moyenne 0,22 fois le niveau fort de la prise au plus, une voix 0,31 au moins. Whisper écrit un bruit entre astérisques.
- `placer` compare tous les partages possibles : durée de chaque phrase en syllabes, vraies pauses, distance au segment entendu. Un segment peut se
  tromper de 0,8 s : une règle « la phrase tombe dans son segment » dégradait une prise déjà juste.
- Vrais temps établis en passant chaque passage sonore, seul, dans Qwen3-ASR : un souffle rend « Ah » ou « oui », une phrase son texte. Les seize
  prises sont à moins de 0,2 s, sauf quatre (0,9 s au plus) : un « hum » aussi fort qu’une voix, ou deux phrases dites sans pause. Refaire cette
  mesure avant de changer un seuil.
- Sans plan prévu (Grok, fichier importé), un bruit fort dans le segment peut encore décaler une réplique de plus de 3 s.

## Sous-titres mot par mot (vérifié le 23 décembre 2026)

`groupesMots` (`motsSousTitres.ts`) découpe chaque réplique et place les mots selon leurs syllabes dans les passages parlés, les
pauses servant d’abord à la ponctuation. Sur la vraie prise Happy Wan, l’écart avec le spectrogramme reste sous 0,15 s. C’est une
estimation : elle suppose que la voix dit bien le texte. `buildAss` (`ass.ts`) écrit `sous-titres.ass`, une ligne par mot prononcé.

- Incruster avec le filtre `ass`, jamais `subtitles` : le FFmpeg livré n’a ni démultiplexeur ni décodeur ASS et répond
  « Unable to open ». `ass` passe directement par libass.
- Vérifié le 28 décembre 2026 : l’incrustation passe toujours par ce fichier, en blanc et mot par mot. `sous-titres.srt` reste livré et sert à la
  piste séparée. Une réplique sans mot prononçable (« … ») ou sans voix repérée garde sa place dans l’ASS, avec un temps estimé. Si le moteur
  reçoit un SRT sans ASS (demande d’une ancienne version), il livre une piste séparée, que l’écran annonce, au lieu d’un film sans texte.
- `checkedMix` ignore `yellow` et `mots` et ramène la taille 9 à 10. Un ancien film s’ouvre, prend cette présentation à son prochain export et garde
  son réglage enregistré tel quel jusqu’au prochain enregistrement. Son MP4 déjà fait ne change pas.
- Une scène peut avoir sa position (`mix.positions`, par numéro de scène, vérifié le 27 décembre 2026) : l’ASS la porte, un SRT n’en a qu’une pour tout le film.
- `ass.ts` et `planMontage.ts` sont chargés par Node dans `test/electron/rendu.mjs` : importer avec l’extension `.ts` et sans `parse.ts`.

## Couleur du mot prononcé (vérifié le 27 décembre 2026)

`couleursDuFilm` (`couleurs.ts`) part de la ligne `Couleur dominante : #RRGGBB` de chaque fiche, écrite par l’IA avec le scénario : aucune
demande de plus, et la couleur suit le film et ses sauvegardes. Sans elle, ou pour un blanc ou un gris, la teinte de la planche sert.
Un film où aucune fiche ne la donne garde `couleursPersonnages`, sans contraste homme et femme.

- L’écart se mesure dans OKLab, sous 0,15 deux personnages passent aux nuances de leur genre. Sur un vrai film, jaune et orange valent 0,14,
  corail et rouge 0,12, orange et corail 0,10. L’écart de teinte en degrés ne suffit pas : il ignore la clarté.
- Un choix manuel (`mix.couleurs`) remplace la couleur d’un seul personnage et ne déplace pas celles des autres.

## Police des sous-titres (vérifié le 23 décembre 2026)

`src/public/polices/Poppins-ExtraBold.ttf` vient de Poppins 4.004 (licence SIL OFL, sans nom réservé). Seule la hauteur
« win » de la table OS/2 a changé, de 1135/627 à 1050/350 comme `hhea` : libass en tire la taille et l’interligne,
trop large avec le fichier d’origine. Refaire ce réglage et `POLICE.ligne` si la police change. Le montage copie ce
fichier seul dans `polices/`, car `fontsdir` charge tout le dossier. Ne jamais y pointer le dossier du film.

## Raccord principal (vérifié le 20 décembre 2026)

Sur un essai réel, Grok Build 1.0.112 a fait tomber un compteur de six secondes à zéro en moins de trois secondes.
Garde le délai dans la réplique. Pour une manipulation, compare les mains de l’image de départ au geste demandé
avant de relancer une vidéo. Le raccord principal décrit le départ pour l’image et les deux états pour la correction vidéo.
Si le départ écrit diffère de la fin connue de l’objet, `raccordPrompt` envoie les deux et le modèle tranche (24 décembre 2026) : comparés mot à mot,
« posé sur le banc » et « sur le banc » passaient pour un écart.

## Incrustation et progression du montage (vérifié le 27 décembre 2026)

Dans `rendre`, incruster pendant la préparation de chaque scène évite un second encodage du film.
Après `fps=30` et la coupe, décaler les PTS pour libass du nombre **mesuré** d’images déjà gardées,
puis retirer ce décalage. Les scripts gardent les plans sans texte pour pouvoir les réutiliser.
Sur 9 scènes de 75 s au total avec le FFmpeg livré, l’assemblage commence vers 88 % du temps de rendu
et le contrôle vers 94 %. Les encodages longs lisent `frame=` dans `-progress pipe:1`.
`commande()` ne rend pas sa sortie quand elle sert à la progression.

## Changement de plan dans une prise (vérifié le 27 décembre 2026)

Grok et Wan coupent parfois au milieu d'une prise. Sur la vraie scène « La Clé Dorée », la clé et son pompon quittent la veste à 3,0 s et y
reviennent à 4,2 s. `sauts` (`quality.ts`) compare toutes les images en 27 × 48. Sur 22 vidéos locales, une coupe repérée vaut 28 à 75 et au
moins 2,8 fois ses voisines. Aucun panoramique, zoom ou mouvement de caméra ne réunit 20 et 2. L'alerte reste une indication : la coupe peut être voulue.

## Contrôle visuel (vérifié le 20 décembre 2026)

Sur les prises Grok, la grille de 16 vues a permis à Codex de repérer une médaille en double.
Pour le décompte de six secondes, le premier essai a manqué le défaut. Avec l’intervalle entre les
vues et la consigne de vérifier le décompte, Codex a signalé le zéro vers 2,8 s. Ces alertes restent
des indications pour la relecture. Ne pas déclencher de génération à partir d’une alerte.
Depuis le 27 décembre 2026, chaque vue porte son numéro et son instant dans un bandeau sous l’image, au lieu d’une numérotation « mentale ».
« Regarder de plus près » a disparu le 28 décembre 2026. Les réponses déjà enregistrées (`avis: 'confirmee' | 'ecartee'`) se lisent toujours.

## Vérification automatique au montage (vérifié le 28 décembre 2026)

`Verification` part sans clic : le créateur a donné son accord pour ces contrôles comptés dans l’abonnement, jamais pour refaire une image ou une vidéo.

- L’analyse locale finit d’abord : elle dit quelles vidéos ont du son. Rien ne part pendant une production, une confirmation de prix, un montage,
  ni chez un compte non relié. L’écoute locale n’a besoin d’aucun compte.
- Depuis le 28 décembre 2026, l’histoire, les planches et les images se relisent aussi sans clic, avant le montage (`relireSansClic`, posé dans `App.svelte`).
  Une image déjà envoyée (`imagesJamaisEnvoyees`) ne repart pas au montage. Une passe coupée par une production repart, un arrêt du créateur attend son clic.
  L’histoire ne se relit seule qu’à sa première version : relire chaque modification pousserait à retoucher sans fin.
- Une seule tentative automatique par fichier et par étape, gardée en mémoire par film (`sessions`). Une panne ou une limite attend « Réessayer ».
- Whisper Base écrit « T’éviraient » pour « T’es viré » sur une vraie prise Happy Wan juste. `compareDialogue` compare donc les longues répliques
  par leurs sons, à moins d’un sur douze, et garde l’égalité stricte pour une réplique courte ou un nombre. Réglé sur cette seule prise : à revoir
  si de vraies erreurs passent. Dans le film de Tino, les scènes 2 à 9 ne disent pas leur texte : leur alerte est juste.
- La transcription écrit « 4 ans » pour « Quatre ans » : trois scènes justes du « Garage de Tino » proposaient d’être refaites (28 décembre 2026).
  `motsDits` (`src/lib/nombres.ts`) met les nombres en lettres des deux côtés, pour la comparaison et les mots soulignés seulement.
  Le calage des sous-titres garde `spokenWords`. Un chiffre collé à des lettres (« 8h », « 2e ») reste comparé tel quel.
- Tout résultat s’enregistre dans `state.avis` (`video:N`, `dialogue:N`, l’image). `verification` porte « Arrêter », qui tient pour le film.
  Un avis écrit pendant le rendu ferait refuser le MP4 (« Les scènes ont changé ») : la passe se coupe avant.
- `correctionVideo` donne toujours un texte : celui de l’IA, puis celui de chaque mesure locale (`Report.corrections`), sinon une consigne générale.
  `cumuler` garde la correction de la prise précédente, que `corrigerPrompt` effacerait.

## Affiche de la miniature (vérifié le 27 décembre 2026)

ChatGPT dessine l’affiche entière, titre et numéro compris (`prompt-miniature.txt`, deux parties séparées par `---` : nouvelle affiche, suite de série).
Treize essais réels avec Codex : titre en logo et numéro sans faute, personnages fidèles aux planches. Avec l’affiche de l’épisode 1 en première
image jointe, seuls le numéro et la variation demandée changent.

- Premier épisode : le scénario écrit `Affiche 1` à `Affiche 3`, une génération chacune (`mini`, `mini:2`, `mini:3`). `choisirMiniature` place l’affiche retenue
  dans `mini` et les autres dans ses prises. Les vidéos attendent ce choix. `mini` garde toujours une image : c’est elle que la suite reprend.
- `affiche` est le média repris du film précédent. Il vient toujours de la première affiche de la série : recopier une copie déformerait le logo.
  `neuve` repart d’une nouvelle affiche, qui devient la référence des épisodes suivants.
- Juger une affiche dans le recadrage 3:4 du profil, jamais seulement en 9:16. Avec « entre 15 % et 82 % » et l’écusson « près du titre »,
  le numéro était coupé sur deux affiches sur trois. À 80 %, un titre sur deux était encore entamé. À 75 %, écusson au-dessus ou sur un côté,
  tout tient (trois affiches neuves).
- Des épisodes de séries différentes se mélangent sur le profil. Une seule couleur dominante par série, demandée dans l’idée d’affiche, suffit à les séparer
  en vignette de 120 px. Le chiffre du numéro est aussi haut que les grandes lettres du titre.
- « Aucun autre texte » dans la consigne de suite effaçait les prix gravés sur les fronts : elle garde les mots courts déjà présents.
- Le texte peut quand même sortir faux : la relecture compare le titre et le numéro lettre pour lettre.
- Le titre par défaut est le nom de la série (`Série :` dans l’en-tête), pas le titre de l’histoire : toute la chaîne est faite de séries.
- `localCover` pose un titre simple sur une image choisie, pour le studio de miniatures libre seulement.
