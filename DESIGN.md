# DESIGN.md — ClipClap, « banc de montage »

Référence visuelle du studio pour les humains et les agents. Les valeurs font foi dans
`src/styles/theme.css` (jetons), `src/components/ui/` (primitives) et `src/components/ui.ts` (classes des champs) ; ce fichier dit
comment s'en servir. En cas d'écart, le code gagne et ce fichier est à corriger.

## 1. Ambiance

Un outil de studio vidéo, sombre comme une salle de montage : l'interface s'efface pour que les
images et les vidéos générées ressortent. Calme, précis, lisible au premier coup d'œil pendant une
production qui dure des dizaines de minutes. Pas de décoration : chaque bordure, couleur ou
étiquette porte une information.

- **Pour qui** : voir [Principes produit](docs/PRODUCT.md). Écran de portable 13–15 pouces ou externe.
- **Ce qui doit se voir tout de suite** : où en est le film, ce qui bloque, la prochaine action.

## 2. Couleurs et rôles

Un seul thème, sombre, quel que soit le réglage du système (`color-scheme: dark`).

| Jeton Tailwind | Valeur | Rôle |
|---|---|---|
| `app` | `#0A0911` | fond de page (nuit prune) |
| `sunk` | `#06050B` | creux : zones de dépôt vides, pistes, code |
| `input` | `#0D0B15` | fond des champs |
| `surface` | `#110F1B` | surface de navigation |
| `card` | `#15121F` | cartes |
| `card-hover` | `#1F1B2E` | carte survolée, choix courant |
| `raised` | `#1B1728` | dialogues, panneaux au-dessus de la page |
| `border-subtle` | `blanc à 8 %` | contour des cartes |
| `border-strong` | `blanc à 14 %` | traits, contour des boutons secondaires |
| `border-field` | `#756D90` | contour des champs, contraste de 3:1 au minimum |
| `fg` | `#F4F1FF` | texte principal |
| `fg-muted` | `#AEA8C7` | texte secondaire, aide, horodatage |
| `fg-subtle` | `#A49EBF` | texte discret, repères |
| `link` | `#B8A4FF` | liens, focus, « Modifier » (lilas) |
| `accent` | `#9B82FF` | sélection (ultraviolet), début du dégradé et du logo |
| `accent-hover` | `#B19DFF` | sélection survolée |
| `accent-soft` | `#251E3E` | sélection douce : élément choisi, bulle de l’utilisateur |
| `spark` | `#FF9E6B` | étincelle (pêche) : contour du style choisi, fin du dégradé et du logo |
| `on-accent` | `#0A0911` | texte sur accent, lien ou dégradé |
| `disabled-bg` | `#0D0B15` | fond inactif |
| `disabled-fg` | `#837E99` | texte inactif |
| `success` | `#22C55E` | prêt, enregistré |
| `success-soft` | `#123528` | fond prêt |
| `info` | `#38BDF8` | en cours : étiquette et bloc d’avancement |
| `info-soft` | `#0F2A3D` | fond du bloc d’avancement |
| `warning` | `#FFB547` | à surveiller, à vérifier, à récupérer |
| `warning-soft` | `#3A2A12` | fond d’un encart « À vérifier » |
| `danger` | `#FF8787` | échec, bloqué, à régler |
| `danger-soft` | `#3B1717` | fond d’alerte |
| `danger-fg` | `#FECACA` | texte d’erreur dans le journal |
| `marque-claude` | `#D97757` | initiales de Claude : l’orange d’Anthropic |
| `marque-gpt` | `#10A37F` | initiales de ChatGPT : son vert historique |
| `marque-grok` | `#FFFFFF` | initiales de Grok : marque en noir et blanc |
| `marque-wan` | `#654CEA` | initiales d’Happy Wan : l’indigo de Wan |

Un rôle n’a qu’un jeton. `test/theme.test.js` échoue si un jeton du thème manque dans ce tableau ou sur la page Kit UI.

- Le texte d'état va sur son fond doux (`text-warning` sur `bg-warning-soft`) ou sur `app` / `raised`.
- Les paires texte / fond sont testées à 4,5:1 (`test/theme.test.js`) : un nouveau couple texte / fond s'y ajoute.
- Jamais de couleur en dur dans un composant : toujours un jeton (`bg-raised`, `text-fg-muted`…). Sur une image ou une vidéo,
  une étiquette prend `bg-sunk/85 text-fg`, pas du blanc sur noir. `test/design.test.js` le vérifie, comme les points
  de rupture, les tailles de texte, les ombres et l'usage d'Unbounded.
- `link` et `accent` servent à agir ou à montrer la sélection, jamais à décorer.

## 3. Typographie

| Rôle | Police | Taille / graisse |
|---|---|---|
| Nom du film dans le bandeau (h1) | Onest Variable | 15 px (`text-base`), 600, une ligne coupée, entier en infobulle |
| Titre de la page Kit (h1) | Onest Variable | 32 px (`text-2xl`), 600, `tracking-tight` |
| Titres de dialogue, nom « ClipClap » (`Brand.svelte`) | Unbounded Variable | 18 px (`text-lg`), 700 |
| Titre de l'écran d'accueil (h2) | Onest Variable | 24 px (`text-xl`), 600 |
| Titre de section (h2) | Onest Variable | 18 px (`text-lg`), 600 |
| Corps | Onest Variable | 15 px (`text-sm` / `text-base`) |
| Libellés, aide, compteurs | Onest Variable | 13 px (`text-xs`) |

- Échelle fixe : 13, 15, 18, 24, 32, 44 px. Pas d'autre taille, sauf dans l'aperçu du téléphone (section 11).
- Polices embarquées (`@fontsource-variable`), identiques sur Mac et Windows. Poppins ExtraBold (`src/public/polices/`)
  est réservée aux sous-titres du film, jamais à l'interface.
- Chiffres qui changent (durées, compteurs, heures) : `tabular-nums`.
- Réserver la chasse fixe aux chemins, identifiants et journaux.

## 4. Composants

Les primitives vivent dans `src/components/ui/` : elles seules portent la couleur, le rayon et la hauteur d'un contrôle.
Un écran les compose et ne leur passe que du placement (`class="ml-auto"`).

| Primitive | Usage |
|---|---|
| `<Button variant="primary">` | **la** prochaine action de l'écran ou de la carte (une seule visible) |
| `<Button>` (`secondary`) | action secondaire, fond `card`, contour `border-strong` |
| `<Button variant="halo">` | le « Nouveau projet » de la page Projets, seul : contour lilas `link`, fond `accent/12`, halo `shadow-halo`. Jamais le dégradé, réservé à l’action de l’écran |
| `<Button variant="ghost">` | action discrète (texte `fg-muted`) : annuler, oublier, copier |
| `<Button variant="danger">`, `danger-ghost` | suppression à confirmer, avec ou sans bordure |
| `size="sm"` | variante compacte (32 px au lieu de 40) dans les cartes et listes |
| `<FileButton accept onpick>` | choisir un fichier : mêmes variantes, champ natif caché |
| `<Switch>`, `<StatusBadge>` | interrupteur ; étiquette d'état (icône + mot, depuis `STATES`) |
| `<Notice tone title>` | encart d'état : `info` en cours, `warning` à vérifier, `danger` échec. Le titre prend la couleur du ton, le message reste en `fg`. `aside` (bouton, chronomètre) et `extra` (détail dessous) restent hors des annonces |

Trois niveaux, pas plus : les primitives (`ui/`), les blocs d'un écran (`produce/`, `create/`, et les composants partagés
à la racine de `src/components/`), puis l'écran (`ProduceView`, `CreateView`…) qui les assemble et garde ce qu'ils partagent.

Les éléments natifs liés à une valeur gardent leur balise et prennent une classe de `src/components/ui.ts` :

| Classe | Usage |
|---|---|
| `field` / `fieldInline` | champs et listes, 40 px comme un bouton, fond `input`, contour `border-field`, anneau de focus `accent` |
| `label`, `hint` | libellé de champ (13 px gras), aide sous un champ (13 px `fg-muted`) |
| `card` | fond `card`, coins `rounded-card`, 20 px de marge intérieure, bordure `border-subtle` |
| `carteListe` | la même carte avec 12 px de marge, pour un élément de liste avec sa vignette |
| `segmentGroup`, `segment` | sélecteur segmenté avec `aria-pressed`, 40 px comme un bouton |
| `pastille` | étiquette d’une ligne en 13 px, 24 px de haut ; l’écran ajoute seulement son fond et sa couleur |
| `puce` | choix à cocher de 32 px avec `aria-pressed`, dans une rangée à 8 px d’écart |
| `lienIcone` | lien ou action discrète avec son icône, dans un texte, 24 px de haut au minimum |

Le fond de page utilise `app`. Les contrôles de `src/components/ui/` utilisent `card`, `input`, `fg` et leurs variantes.
Les boutons principaux actifs utilisent `bg-drama` (de l’ultraviolet `accent` à la pêche `spark`, interpolé en oklch) avec le texte sombre `on-accent`. Les couleurs des commandes sont ajustées pour garder au moins 4,5:1, même au survol.

Autres motifs du studio :

- **Calage à l’écoute** — VoiceTrack trace l’enveloppe sonore, les temps de lecture en violet et le repère actif en pêche. Le sélecteur nomme le repère et la glissière le déplace au clavier. La boucle permet de réécouter la coupure avant enregistrement.

- **Miniature TikTok** — Dans un film, ChatGPT dessine toujours une affiche entière : la scène, le titre en logo unique et le numéro. ClipClap ne pose rien par-dessus. Elle se règle à un seul endroit, le studio du film (`StudioFilm`), ouvert par l’onglet Miniature de Visuels, la page Visuels, l’aperçu TikTok, « Voir » dans la file de production et « Modifier la miniature » à la publication. Il s’ouvre par-dessus l’étape en cours et la rend en sortant. Chaque réglage valable s’enregistre seul et prépare la prochaine affiche, sans lancer de génération ; un réglage impossible attend et dit pourquoi. « Garder l’affiche de la série » apparaît sur un épisode créé depuis le précédent, coché d’avance : même image, même titre, seul le numéro et un détail changent. Le titre est alors verrouillé. Un film sans miniature n’en gagne une qu’avec « Ajouter la miniature au film ».
- **Choix de la miniature** — Au premier épisode d’une série, le studio s’ouvre sur « Comparer » et montre les trois affiches côte à côte (`ChoixMiniature`), chacune avec son idée, son menu et « Choisir celle-ci ». Trois choix égaux : aucun n’est l’action principale. L’étape Images le demande avant la validation, avec « Choisir la miniature ». L’affiche choisie devient la miniature et le modèle des épisodes suivants, les autres rejoignent ses versions. Une suite n’a qu’une image à créer.
- **Studio de miniatures** — Une page, jamais une fenêtre : elle occupe la hauteur libre et seules ses zones défilent. En haut les versions, une rangée de vignettes avec leur nom (`Versions`) ; dessous la miniature en grand dans l’habillage de TikTok (`Plateau`) avec ce qu’on peut en faire ; à droite une carte de réglages dont l’action principale reste visible en bas. Deux affichages, à un clic (`ChoixVue`) : « Dans TikTok » et « Comparer », trois versions par rangée à la place de la rangée et de l’image. Ce que ChatGPT n’a pas encore dessiné y garde sa place en pointillé. Cliquer sur une version la montre, « Retenir » la choisit : l’ancienne reste. Les réglages montrent leur effet : la mention s’écrit dans son bouton, une mise en scène est un croquis (`MiseEnScene`), une couleur une pastille avec sa coche, un personnage sa planche. Croquis et pastilles écrivent une phrase dans « Idée d’affiche », que le créateur corrige ; une seule par famille.
  - **Demande à ChatGPT** : elle part au clic, sans fenêtre de confirmation, parce que la version actuelle reste. Le nombre de demandes est écrit sous le bouton.
  - **Couleur de la série** : huit pastilles et une couleur au choix (le sélecteur du système, sur la pastille à la pipette). ChatGPT reçoit son nom et son code. Elle vaut pour toutes les propositions et passe à l’épisode suivant avec l’affiche. La coche change de clarté selon la couleur.
  - **Depuis le rail** (`StudioLibre`), le studio sert une vidéo montée ailleurs : le créateur choisit son image, « Dessiner 3 titres avec ChatGPT » est l’action principale tant qu’aucun titre n’est dessiné, puis « Exporter en PNG » la remplace. L’image, le titre et les dessins se retrouvent en revenant et au prochain lancement. « Mes séries » reprend le titre, son dessin et les numéros. Le numéro change localement.
  - **Titres de ChatGPT** : trois lettrages vectoriels dessinés en parallèle (Cinéma, Pop, Mystère) à partir du titre, de l’ambiance et du fond réduit si disponible. Ils arrivent parmi les versions, dans un ordre fixe, sans remplacer celle qui est choisie. Après un arrêt ou un échec partiel, seuls les manquants se relancent. « Exporter le titre seul » donne un PNG transparent avec le titre et la mention. Le « Titre simple » posé par ClipClap sert en attendant ; une série mémorisée garde son ancien lettrage.
- **Projets à venir** — Avant le premier projet, chaque catégorie présente un cadre pointillé non interactif avec un pictogramme et une explication. Dès le premier projet, seuls les groupes remplis restent visibles. Une recherche sans résultat garde son message.
- **Projet** — `ProjectCard` : image 3:4 sur toute la largeur de la carte ou pictogramme, puis titre sur trois lignes au plus, état (icône et mot), « 3/7 vidéos », prochain geste (`prochaineAction`) et coût s’il est connu. `projectStage` (`refs.ts`) lit l’état. Un numéro distingue les homonymes. L’affiche est cadrée à 36 % de sa hauteur, pour garder le titre et les visages ; une planche garde son haut, où se lit le nom. La carte fait 280 px de large. Ses actions sont en bas, toutes avec une bordure, une icône et leur nom, jamais dans un menu : épisode suivant, relier, adaptation d’origine, puis renommer (`ProjectEdit`) et supprimer (`danger`) sur la même ligne. Un film monté propose d’abord « Je l’ai publié sur TikTok », réversible par « Ce n’est pas publié » (`PkgState.publie`). Publié, son nom ne change plus et « Renommer » dit pourquoi.
- **Série** — `SerieLigne` montre une série sur sa ligne : son nom, le crayon et « Changer l’ordre », ses épisodes côte à côte dans l’ordre (`ProjectCard`), puis un cadre pointillé de la taille d’une carte avec « Créer l’épisode suivant » ou « Reprendre l’épisode 3 ». Une longue série défile et s’ouvre sur ses derniers épisodes ; le cadre reste visible. `seriesDuStudio` (`serie.ts`) réunit les films dont le scénario ou la bible porte le même nom de série, plus celui dont le titre et le numéro ont servi à la créer. « Relier à une autre vidéo » (`RelierVideos`) demande l’autre vidéo ou la série, l’ordre, puis le nom quand la série est nouvelle ; il écrit ce lien dans chaque scénario, sans toucher aux titres. « Retirer de la série » le retire. Dès qu’un épisode est publié, le nom de la série ne change plus et le crayon dit pourquoi.

- **Préparation** — `Preparation` remplace l’accueil du nouveau projet tant qu’un service utile manque ou que le dossier des films a perdu son autorisation. C’est un passage obligé : ni report, ni import, ni rappel plus loin dans la création. `preparation.bloque` (`src/lib/preparation.svelte.ts`) le décide pour toute l’app et ne concerne que les nouveaux films, jamais un film commencé. Les comptes déjà vérifiés sur ce poste sont retenus, hors des sauvegardes : une panne, une limite atteinte ou un réglage à revoir ne redemande rien, seul un compte absent le fait. L’écran vérifie les comptes dès son ouverture, puis au retour de la fenêtre de connexion, sans lancer de génération, et disparaît seul. L’action principale est le geste du premier compte qui attend (« Connecter Claude »).
- **Comptes** — `CarteService` : trois cartes côte à côte, « Écrire », « Dessiner », « Animer », les mêmes avant le premier film et dans Comptes (`ComptesRequis`). Chacune tient en peu de lignes : l’étape avec son état en toutes lettres, le choix du service quand il y en a un, son usage, puis un seul bouton juste dessous, le geste utile. Le quota et les réglages repliés viennent après. Pas d’initiales ici : le nom du service suffit. Un compte prêt n’a aucun bouton : « Vérifier » et « Reconnecter » restent dans son menu « … ». Quand ChatGPT écrit et dessine, la deuxième carte dit que c’est le même compte. `etatCompte` (`src/lib/accounts.ts`) choisit l’état, le conseil et le geste : À connecter, Clé à ajouter, À régler, Limite atteinte ou Vérification impossible. Ces deux derniers proposent « Réessayer », jamais de reconnecter un compte qui marche. Un service qui ne sert pas passe sous « Pas nécessaire avec tes choix », avec la phrase qui dit dans quel cas il servirait, sans rouge ni alerte. Grok fait exception : sa carte n’apparaît que si le créateur l’a choisi pour animer, et une ligne dit où le retrouver. Son compte reste relié entre-temps. Avant la première demande, AccountGuide propose de vérifier le compte directement dans le projet, sans lancer la génération. Sous un abonnement vérifié, `QuotaCompte` montre par limite la période, « Il reste 43 % », une barre qui se vide et la date de renouvellement. À 10 % ou moins, la barre et le texte passent en `warning`, précédés de « ! ». Higgsfield ne donne pas de solde : la carte renvoie vers sa console.
- **Clé Higgsfield** — `CleHiggsfield` se déplie dans la carte de Happy Wan. Trois étapes mènent de la console Higgsfield au champ masqué, qui demande la clé complète (`identifiant:secret`), la vérifie sans rien générer puis se vide. Une clé enregistrée n’est jamais réaffichée : l’écran dit où elle est rangée selon le système (`rangementCle`), comment la changer, et permet de la remplacer ou de la supprimer après confirmation.
- **Confidentialité de Grok** — `ConfidentialiteGrok` se déplie dans la carte de Grok, et s’ouvre d’office quand ce réglage bloque les vidéos. Deux onglets, « Mac » et « Windows », ouverts sur le système de l’ordinateur : ils changent l’application à ouvrir et la commande. L’onglet Windows dit que ses étapes n’ont pas encore été essayées. Cinq étapes numérotées, une commande par bloc `bg-sunk` avec son bouton « Copier », puis ce que le créateur accepte et l’autre choix possible. ClipClap ne change jamais ce réglage.
- **Radar sans accès** — `RadarAcces` prend toute la largeur : trois colonnes disent ce qu’apporte le Radar, une idée par ligne, puis « Importer mon fichier .radar » sous la phrase qui dit où trouver ce fichier. Aucun faux relevé.
- **Prix Higgsfield** — `ConfirmationMagi` s’ouvre avant toute vidéo payante, pour une scène ou un lot. Il demande le prix à Higgsfield à l’ouverture et l’écrit en dollars dans le bouton (« Payer 0,60 $US et générer »). Ce prix est un maximum. Le montant n’est écrit que dans le bouton, pour une vidéo comme pour un lot : la fenêtre garde ce qui part (nombre, durée, définition), où relire les prompts et les avertissements qui changent la décision (demande sans résultat, vidéo remplacée, prix indisponible). Pour un lot, « Ce qui est facturé et envoyé », replié, dit que le prix est un maximum, ce qui n’est pas facturé et ce qui part chez Higgsfield. Il remplace `GenerationDialog` avec ce moteur : jamais deux confirmations à la suite. Pour Happy Wan, « Vidéos à la fois » propose 1, 2 ou 3 selon les raccords du lot. Le choix revient à 1 à chaque ouverture. Une phrase par choix dit ce qu’on gagne en vitesse et combien d’autres vidéos seront déjà payées si une scène déçoit. Le choix disparaît pour MAGI-2 ou si une seule vidéo peut avancer à la fois.
- **Prompt Higgsfield** — `PromptMagi` se déplie sous les actions de la scène, avec un champ haut de la moitié de la fenêtre. Une phrase dit à quoi sert ce texte et pourquoi ses consignes restent en anglais, sauf les répliques. Chaque bouton nomme son effet : « Copier pour l’utiliser ailleurs », « Réécrire avec Claude », « Enregistrer mes retouches ». Les images jointes gardent leur repère (@Image1…) sous le champ. Un prompt écrit avant un changement d’image ou de texte reste lisible avec un encart `warning`. Réécrire un texte corrigé à la main demande une confirmation.
- **Relecture de l’histoire** — Sous la proposition, « Faire relire l’histoire » rend « Prête » ou « À retoucher », une phrase d’avis et cinq retouches au plus (`RelectureHistoire`). Elles sont toutes cochées, le changement exact est replié, et un seul bouton secondaire envoie celles qui restent. La validation garde l’action principale. L’avis disparaît dès que la proposition change.
- **Relecture des images** — `Relecture` se place au-dessus des planches et de la galerie. Le bouton secondaire dit qui relit et combien d’images partent (« Demander à Claude de relire les 4 planches »). La phrase dessous annonce la réponse, « à garder ou à refaire, et pourquoi », et que la demande compte dans l’abonnement. Un bilan d’une ligne la remplace ensuite. `AvisImage` pose sous chaque image « À garder » ou « À refaire », une phrase, et pour une image à refaire la correction repliée avec « Corriger et refaire », qui passe par la confirmation habituelle. L’avis ne bloque jamais la validation, et une image déjà refaite rappelle qu’on peut la garder.
- **Publier sur TikTok** — `PublicationFilm` est le troisième onglet du montage, disponible dès qu’un MP4 existe. Il s’ouvre seul à la fin d’un rendu suivi depuis Export (`publierALaFin`), le clavier sur son titre et jamais sur l’envoi. `PublierTikTok` tient en quatre colonnes. Le film d’abord, à regarder sur place (`FilmExporte`, `DernierMP4`). Puis la description et les hashtags : l’IA les écrit sur demande, chaque champ se corrige et s’enregistre à la sortie, un seul bouton copie les deux, car TikTok n’a qu’un champ. La couverture est dessous. Puis la musique et « Contenu généré par l’IA : à activer », avec le nom exact que porte ce réglage dans TikTok. Puis l’envoi. Deux boutons ferment la page, sans carte ni compteur : sauvegarder le projet et copier ses médias. ClipClap ne publie rien.
- **Envoi vers le téléphone** — `EnvoiTelephone` est une carte, jamais une fenêtre. Avant le clic, trois lignes disent ce qui va se passer, et une aide rappelle le même Wi-Fi. « Envoyer vers mon téléphone », l’action principale de l’onglet, affiche sur place le QR code (modules `app` sur fond `fg`, quatre modules de marge pour rester lisible par l’appareil photo), ce qui part vraiment, un compte à rebours de 30 minutes et « Arrêter l’envoi ». Le compte à rebours est un `role="timer"` sans annonce. À zéro, le code disparaît et le bouton devient « Créer un nouveau code ». Un texte, une musique ou une miniature changés après l’affichage le proposent aussi, sous le code. Quitter l’onglet, le film ou l’app coupe l’accès.
- **Musique du film** — `MusicLibrary`, dans Publication, met en avant une seule musique, avec la raison écrite par l’IA et le temps fort du film, puis les deux autres dessous. Chaque titre dit son style en mots simples (`styleDe` : « Phonk brésilien, puissant et triomphant »), et la recherche le lit aussi. Un son repris d’une vidéo importée affiche « Style inconnu » et un avertissement : il n’est pas dans le catalogue. La musique vient du scénario, du Radar ou, sur clic, de ChatGPT, dont les trois idées restent enregistrées avec le film. Sans raison reçue, l’écran ne donne que l’origine. « Explorer les musiques TikTok » ouvre tout le catalogue et les favoris.
- **Badge à régler** — Dans le bandeau d’un film, `ARegler` affiche une icône et « 2 à régler » en `danger` dès qu’une tâche attend un geste, à toutes les étapes, montage compris. Il lit `production.problemes`, la même liste que le panneau à régler. Un clic rouvre la file de production et place le focus sur son premier remède. Son nom accessible (« 2 tâches attendent ton intervention · Voir la première ») ne se confond pas avec le filtre « À régler (n) » de la frise.
- **Mise à jour** — `AppVersion`, tout en bas de la barre latérale : « ClipClap 0.12.0 · À jour » en `fg-subtle` et une icône pour chercher une version. Une fois la version téléchargée, le bouton « Installer la 0.13.0 » apparaît au-dessus, sur toutes les pages. Une mise à jour bloquée ou retardée par une génération l’écrit en toutes lettres. Sans redémarrage, la version s’installe à la fermeture.
- **Infobulle** — Sur le rail et la frise, `tooltip` (`{@attach fromAction(tooltip, () => texte)}`) attend 450 ms au premier survol. Pendant les 300 ms qui suivent la sortie, le détail voisin apparaît sans attendre. Garder la même information accessible au lecteur d’écran.

- **Bouton et interrupteur** — `Button` garde un libellé sur une ligne. Une action discrète indisponible garde son fond transparent avec un contour en pointillés. Un autre bouton indisponible utilise
  `disabled-fg` sur `disabled-bg`. `Switch` annonce son état au clavier avec `aria-checked`.

- **Tendance du Radar** — `TendanceBadge` associe un symbole et un mot : ↗ Prend de l’avance, → Suit le rythme, ↘ Perd du terrain, = À l’arrêt,
  ↓ Compteur en baisse, ✦ Premier relevé. Le fond doux suit le ton (`success`, `warning`, `info`), les tendances neutres gardent un contour.
  Elle se juge face aux autres vidéos du même relevé, jamais seule : la nuit, toutes ralentissent.
  Une vitesse au-delà d’un million de vues s’écrit « ≈ 50 k/h » : TikTok arrondit alors le compteur.
- **Avertissement lu par ChatGPT** — `Avertissements` écrit « ! Langage cru », « ! Ambiance sombre » ou « ! Sujet sensible » sur fond
  `warning-soft`, à côté du résumé de la légende. Le classement les écrit en texte `warning` sous la ligne.
- **Accroche du Radar** — `Accroche` cite la première réplique entre guillemets, en italique, avec un filet `accent` à gauche.
  La légende dit sa source : « Accroche en ES » pour l’original, « Accroche traduite par ChatGPT » après lecture, l’original restant en infobulle.
- **Nouveauté du Radar** — `Nouvelle` écrit « + Nouvelle » sur fond `info-soft` pour une vidéo reçue depuis la visite précédente.
  Le bandeau « Depuis ta visite de … » résume les nouvelles vidéos, suites et idées, et propose « Voir les N nouvelles » ; rien à la toute première visite.
- **Pépite du Radar** — `Pepite` écrit « Pépite » avec l’icône `Gem` sur fond `success-soft`, ses preuves en infobulle, dans le classement et les choix du moment.
  `Preuves` les liste sur sa carte et dans sa fiche, chacune avec son icône : `Gauge` pour l’écart à l’habitude, `Share2` pour les partages, `Users` pour un thème qui marche ailleurs.
- **Série du Radar** — `CarteSerie` donne le nom français de la série, l’histoire de sa première partie vue, les vues typiques par partie, une phrase sur leur tenue au même âge,
  puis une barre par partie (cinq au plus, la première et les dernières). Un trou reste visible (« Parties 122, 123, 127 et 128 ») et une partie 1 jamais vue est dite. Le bouton adapte la première partie vue
  et passe au projet une piste « série », que le créateur peut retirer. Les parties 1 sans suite ont leur propre section, « Une seule partie pour l’instant ».
- **Bouton Adapter du Radar** — `Adapter` est le seul bouton qui lance une vidéo, partout. Il devient « Reprendre » si un brouillon existe, « Ouvrir le projet »
  si le scénario existe. Seules les vidéos avec un scénario comptent comme adaptées et se masquent. Son nom accessible ajoute la chaîne et les vues.
- **Origine d’une vidéo** — `Origine` écrit sur une ligne la langue, la chaîne, la durée, le nombre de scènes à longueur égale et la partie (« EN · @nom · 1:25 · environ 10 scènes · partie 2 »).
  Une durée absente ne laisse rien. `CarteVideo` la reprend en tête des choix du moment et des pépites, actions alignées en bas.
- **Jauge d’habitude** — `Jauge` place l’écart d’un thème autour d’un trait central, l’habitude de la chaîne : barre `success` à droite au-dessus, `warning` à gauche en dessous,
  échelle logarithmique bornée à ×4. Le chiffre (« ×2,4 ») est toujours écrit à côté.
- **Vidéo sortie du relevé** — `Sortie` écrit « Mesurée jusqu’au 20 déc., 15:54 » avec l’icône `History` et un contour neutre : ses chiffres ne sont pas ceux d’aujourd’hui. Dans le classement, sa vitesse devient « — ».
- **Courbe du Radar** — `Sparkline` trace les vues d’une vidéo ou les vues gagnées d’une chaîne au fil des relevés gardés sur l’ordinateur,
  en `link`, sans axe, du premier au dernier point. Son nom accessible donne les chiffres (« Vues : de 1 000 à 21 000 sur 4 relevés »).
  Avec un seul relevé, elle laisse la place à « Un seul relevé ».
- **Étiquette d'état** — `StatusBadge` associe une icône Lucide et un mot. La frise affiche le type de fichier
  et l’icône, et rien d’autre : l’icône et la couleur changent ensemble, le mot de l’état est dans l’infobulle et le nom accessible de la scène. Le badge tient toujours sur une ligne. Les états viennent de `STATES`.
- **Bibliothèque de personnages** — L’écran Personnages montre en haut le style choisi, puis deux vignettes couchées (`enLigne`) : la bibliothèque et la description libre. Sans choix, les fruits humanoïdes apparaissent choisis dans la bibliothèque, sans être enregistrés : la demande reste la même. « Ajoute un détail » complète le style en une phrase (« cheveux longs ») et part avec lui. Le champ disparaît derrière une description libre, qui dit déjà tout. Le style choisi porte la pastille « Choisi », en plus de son contour. La raison du conseil se lit au-dessus de sa rangée. La bibliothèque, ouverte d’office, se replie quand la description est prise. Elle montre les 48 styles dans une zone qui défile, rangés par `rangerStyles` : la famille proche de l’histoire d’abord, style conseillé en tête, sinon les populaires, puis chaque famille sous son nom. La recherche et les filtres se combinent sans changer le personnage choisi. Les flèches parcourent les styles sans les appliquer, Tab mène à la loupe du style actif, qui ouvre sa fiche sans l’appliquer. Seule la consigne textuelle est envoyée. La fenêtre de description (largeur `atelier`) place le champ et des fragments à cocher (qui, matière, tenue, caractère) à gauche, six exemples complets à droite, chacun avec une image de la bibliothèque et un texte écrit d’après elle.
- **Écrans de la création** — Une décision par écran, dans l’ordre de `src/lib/creation.ts` : point de départ, source, personnages, ambiance, caméra, durée, ton, demande. La source ne montre d’abord que ce que le départ demande, avec son titre : un lien, un fichier, une idée ou des dialogues ; le reste (« J’ai aussi la vidéo ») est replié. `SuiteEcrans` les montre sous l’en-tête d’étape : un trait `accent` jusqu’à l’écran ouvert, son nom en gras, un clic pour aller à n’importe lequel dès qu’une source existe. « Retour » et « Continuer » vivent dans l’en-tête. Aucun choix n’est obligatoire : le premier de chaque écran laisse faire « l’IA », sans nommer le modèle, et « Continuer » le garde. Avec une proposition déjà reçue, « Revenir à la proposition » devient l’action principale.
- **Demande** — `EtapeDemande` tient dans une carte : une ligne par choix, fin comprise, avec « Modifier » (`Recapitulatif`), la façon de faire, puis l’envoi juste en dessous. Un réglage d’un ancien brouillon sans écran à lui (rôles à part, précision libre) et les pistes du Radar y ont leur ligne avec « Retirer » : ce qui part à l’IA se voit toujours. Le texte envoyé, lui, ne s’affiche pas.
- **Durée** — Aucun format ne tient en une minute ou moins (`DUREE_MIN`), car TikTok ne le rémunère pas. Un trait pointillé marque « 1 min » sur chaque frise. La durée plus courte d’un ancien brouillon garde sa vignette, choisie, tant qu’on ne la change pas.
- **Vignette de choix** — `Vignette` montre un exemple, puis le nom du choix et ce qu’il change. Choisie : contour `spark`, fond `accent-soft` et coche. L’exemple doit rendre la différence visible : un portrait déjà éclairé ainsi et sa palette pour une ambiance, trois cadres d’un même plan pour une caméra, les scènes à l’échelle pour une durée, une même réplique pour un ton. Sans `choisi`, elle ouvre la suite : les quatre points de départ, en grille 2 × 2, avec une icône chacun. Avec `cumul`, c’est une case à cocher, visible même vide : les tons se cumulent. La fin ne se choisit pas : chaque film est un épisode, dont l’IA invente la question en suspens. Une seule case, « C’est le dernier épisode », ferme l’histoire, et le texte à côté dit ce que l’IA écrira. Le « Gros retournement final » d’un ancien brouillon garde sa case tant qu’on ne la décoche pas. Son nom accessible est le titre seul.
- **Conseil** — « Conseillé » en `pastille` à contour `link`, suivi d’une phrase qui cite l’indice trouvé dans l’histoire. `conseiller` (`src/lib/recommandation.ts`) le calcule sur place, sans IA. Il ne coche rien et se tait sans indice net : le choix automatique porte alors l’étiquette. Sur Durée et Ton, tant que le créateur n’a rien choisi, « Garder le conseil et continuer » devient l’action principale (`suivreConseil`).
- **Pastille de choix** — `CharacterIdeas` associe `aria-pressed` et une étincelle au choix actif. Même classe `puce` que les fragments de la description libre et les familles de la bibliothèque : contour `accent` et fond `accent-soft` au choix.
- **Carte de liste** : `carteListe`, vignette de 72 px à gauche, titre et une ou deux lignes à droite.
- **Lien avec icône** : `lienIcone`, icône de 14 ou 16 px à 4 px du texte.
- **Pastille d'origine** : `pastille` sur `bg-success-soft text-success` (« Sous-titres TikTok », « Collée à la main »).
- **Temps restant** — Pendant un lot, `TempsRestant` ajoute une ligne à la file : « Environ 12 min restantes » et une barre sans pourcentage. L’estimation part des durées mesurées dans ce film (`estimerLot`). Avant le premier fichier reçu, elle dit quand elle viendra. La barre ne se remplit jamais avant le dernier fichier.
- **Bloc d'avancement** — `<Notice tone="info">` : le titre et l’étape sont annoncés avec `role="status" aria-live="polite"`.
  Dans `WritingProgress`, le temps écoulé et le texte provisoire restent hors des annonces. Le bouton « Arrêter » reste visible.
  Pendant le package, le titre suit la section en cours. Chaque relance rappelle le nombre de scènes
  déjà repérées et son motif. Le total n’apparaît que si l’IA l’a annoncé.
  Dans Source, `MediaProgress` suit la transcription locale, du chargement à l’enregistrement.
  Les Mo lus et le temps écoulé restent hors des annonces. Chaque passage suit le découpage de Whisper.
  Dans Produire, `MediaProgress` indique la planche ou la scène, le nombre de références et la dernière
  étape observée. Le délai réglé concerne l’attente du résultat. Le chronomètre mesure toute la tâche
  et reste hors des annonces, y compris pendant une relance.
  Pour le montage, ce même bloc suit la vérification des vidéos et la copie des fichiers. Le script
  affiche ensuite l’avancement de FFmpeg dans sa propre fenêtre.
  L’aperçu suit la dernière ligne tant qu’on ne remonte pas dans la réponse.
- **File de production** — `FileProduction`, collée en bas de Produire (`sticky bottom-0`, `bg-surface`, filet `border-border-strong`) à toutes les étapes, montage compris. Sous un film court, elle reste en bas de la fenêtre. Au repos, elle tient sur une ligne : « Aucune tâche en cours », le coût du film et « Déplier la file », qui annonce les erreurs non lues et l’ouvre sur place. Dépliée, elle finit par les huit étapes récentes, les erreurs non lues même plus anciennes (badge « Échec ») et le coût (`BilanFilm` : prix accepté, total, promotions déduites). `coutFilm` écrit le même coût dans la page Projets : les dollars d’Higgsfield (« au plus » tant que le coût réel n’est pas relevé) et « Abonnements » pour les autres demandes. Rien ne s’affiche avant la première demande suivie. Elle se déploie dès qu’une tâche tourne, attend ou doit être réglée. Elle regroupe le bilan annoncé (« Production à l’arrêt : 2 tâches attendent ton intervention. »), les commandes d’arrêt, la demande à récupérer avec son action principale, l’avancement des tâches et le panneau à régler. L’en-tête d’étape s’efface alors de l’action principale : jamais deux. « Replier la file » la réduit à une ligne ; sa hauteur est réservée au défilement (`scroll-padding-bottom`) pour qu’un élément focalisé ne passe pas dessous. Pendant un lot, `FichiersLot` nomme chaque fichier demandé avec son état : reçu, en cours, en attente ou à régler.
- **Panneau à régler** — dans la file de production, accordéon ouvert à l’arrêt avant les compteurs et les contrôles facultatifs. Une demande isolée à récupérer garde son bouton principal. Les tâches dépendantes restent sous leur cause. Les gestes suivent le texte, alignés à gauche. Après un refus, « Modifier la scène » (`ModifierScene`) ouvre le texte exact envoyé au service, puis « Enregistrer et réessayer » : relancer sans rien changer redonnerait la même erreur. À l’étape Animation, la suite du lot (« Générer les 8 vidéos restantes ») se lit sous le problème et l’en-tête n’a plus de bouton : une seule action principale, à l’endroit où l’on vient de lire la cause.
- **Retouche par l’IA** — `ModifierScene` et « Corriger avec l’IA » d’une vidéo Higgsfield partagent `DemandeIA` : le créateur écrit ce qu’il veut changer ou choisit « Propose une correction ». `AttenteIA` montre le temps écoulé et « Arrêter ». `ComparerTexte` résume le changement en français, puis met face à face les seuls passages changés, mots retirés barrés et mots ajoutés surlignés. Rien ne remplace le texte sans « Accepter la proposition » ou « Enregistrer », et « Garder mon texte » est toujours là. Un texte accepté est protégé comme une retouche à la main. La demande compte dans l’abonnement et ne lance aucune vidéo.
- **Remède** — la première demande en attente se récupère dans le bandeau. Les autres causes restent visibles dessous. La carte renvoie à la commande unique. Regrouper les autres actions
  dans le menu de la tâche pour éviter une nouvelle génération accidentelle.
- **Carte de choix** — `CarteChoix` remplace un sélecteur segmenté quand le choix engage un compte, de l’argent ou de l’attente : marque ou pictogramme, nom,
  pastille « quand la prendre », une phrase, puis les mêmes lignes sur toutes les cartes du groupe, chacune avec son pictogramme (Compte et Coût, ou Qualité, Attente et Quota). La carte choisie prend un contour
  `accent` épais et la pastille pleine « ✓ Choisi », sans voile de couleur. `recommande` pose « Recommandé » sur un choix au plus par groupe, seulement si ClipClap en conseille vraiment un (Équilibré, 720p) :
  ni l’IA d’écriture ni le moteur n’en ont, le créateur prend selon ses comptes. Une carte fait 320 px au plus et le groupe suit son contenu (`w-fit`). Un prix cité vient de `tarifsSeconde`, reste précédé d’« environ » et ne remplace pas le prix demandé avant chaque lancement.
  `MarqueIA` pose les initiales du service sur un carré à la couleur de sa marque (jetons `marque-*`, réservés à cet usage). Aucun logo : Anthropic, OpenAI et Sand.ai
  demandent un accord selon l’usage (règles lues le 28 décembre 2026) et le dépôt est public. Ne pas en redessiner un.
- **Interrupteur avec une aide** — Avec une description, `Switch` place le libellé et l’aide à gauche, la commande à droite. Toute la ligne est cliquable.
- Page de réglages : le titre d’une carte porte un pictogramme `link` de 20 px qui dit son sujet. Un volet facultatif (« Choisir moi-même les modèles ») reste replié
  tant qu’il ne sert pas, son chevron pivote à l’ouverture. Ce que l’app sait décider seule n’y figure pas : planches et image de raccord toujours jointes,
  message envoyé tel quel, délai d’attente calculé sur les demandes déjà reçues (`delaiMinutes`).
- **Section** : titre `text-lg font-semibold` posé sur un trait (`sectionHead` de `ui.ts`), contenu sans cadre. Dans Produire :
  la première section (en-tête d’étape : la consigne de l’étape, « À faire maintenant », « Suivi de la production » ou « Suivi du montage », compteurs sous un trait), Personnages et Le film. Au montage, « À vérifier », puis « Sous-titres et coupe » et la scène choisie quand rien n’attend.
  Une carte (`card`) reste pour ce qui se manipule : tâche à régler, scène, inspecteur, planche, miniature, fichiers. Jamais une carte autour d’autres cartes.
- **Volet de l’inspecteur** — « Prompt Higgsfield » (Visuels, Animation) et « Sous-titres » (Montage) partagent `voletTitre` (`ui.ts`) : titre à gauche, chevron de 16 px à droite qui pivote à l’ouverture.
- **Section repliable** — `EditSection` associe le titre et le résumé à un bouton « Modifier » ou « Replier ».
- **Dialogue**. Le cadre commun utilise un `<dialog>` natif, `bg-raised rounded-card`, une bordure `border-strong` et un voile `backdrop:bg-black/60`. Le titre et « Fermer » précèdent le contenu. L’import garde le compteur de caractères. Le clic extérieur et Échap ferment tout dialogue hors enregistrement : `Dialog` s’en charge (`closedby`), aucun écran ne le recode. Une planche ou une image seule prend `width="image"` : la fenêtre épouse sa largeur. La largeur maximale passe de 680 px à 880 px pour l'Aperçu TikTok, qui montre le téléphone à côté de la liste des scènes. `width="atelier"` (1 400 px, 94 % de la fenêtre au plus) sert à corriger : tous les choix sur une ligne, ou deux textes face à face.
- **Ouverture impossible** — `OuvertureImpossible` remplace l’écran quand les projets ne s’ouvrent pas. Si leur fichier est perdu et qu’une copie existe, il en donne la date, dit ce qui manquera et propose « Restaurer cette copie », seule action de l’écran. Sinon il donne la raison et demande de redémarrer.
- **Message éphémère** : `Toast.svelte`, en bas au centre, seul élément clair (`bg-fg text-app`). La dernière confirmation reste lisible 3,5 s dans l’onglet visible. Une erreur à corriger reste dans la page.
- **Menu « ⋯ »** : `ActionMenu`, bouton nommé avec état ouvert et navigation par flèches, qui se ferme au clic extérieur et sur Échap ; son panneau flotte (`border-border-strong`, `shadow-lg`) au premier plan (`popover`), ancré au bouton et retourné quand la place manque : le rail, la file ou un cadre qui défile ne le coupent jamais. Où un visuel porte ses actions : « Actions d’un visuel ». « Corriger avec l’IA » demande le défaut par des vignettes avant et après, jamais par une liste déroulante, tous sur une ligne, avec une phrase libre toujours possible. Il ne change que le texte, puis propose « Refaire maintenant », avec la confirmation habituelle. Les exemples (`src/public/exemples/`) sont des images créées par IA, et la fenêtre le dit.
- **Actions d’un visuel** — `JobActions` tient une seule liste d’actions et la présente selon la place (`forme`). Petite vignette ou image de la galerie : tout est dans le menu « ⋯ » (`menu`), y compris « Corriger avec l’IA » et « Demander une nouvelle image », qui rappelle son coût. Grand visuel (`Viewer`), page Visuels, studio de miniatures et scène choisie à l’étape Animation : chaque action est un bouton visible (`boutons`), jamais cachée derrière un menu quand la place existe. La carte d’une planche a les mêmes boutons avec des mots courts (`carte`), sans menu. La carte d’une scène pendant les visuels garde « Refaire » et le menu (`fiche`). Les boutons vont par deux colonnes égales, icône et texte alignés à gauche. L’état se lit avant eux, sur la ligne du titre ou centré sous l’image.
- **Réplique** — `Replique` donne partout la même forme à ce qui se dit : nom du personnage avec une bulle, filet et nom dans sa couleur de sous-titre, texte entre guillemets. Sans voix reconnue, ni nom ni couleur : on ne devine pas qui parle.
- **Bande d’images** — `BandeImages` montre de grandes images 9:16 (51 % de la hauteur) sur une seule ligne. Elle défile à la molette, aux flèches du clavier et avec « Précédentes » et « Suivantes », qui n’apparaissent que si des images dépassent. Au bout de la ligne, la molette rend la page.
- **Vignette 9:16** : `Thumb.svelte`, `aspect-[9/16]`, 3:4 sur les cartes de personnage de 96 px de large, accepte un fichier déposé. Un clic ouvre le sélecteur quand elle est vide et l’aperçu quand elle est prête.
- **Zone de dépôt** — À l’import, un exemple repliable reste séparé du texte saisi. `VideoDrop` associe une bordure pointillée au bouton « Choisir un MP4 ». Seul un glisser de package fait apparaître l’invitation à le déposer sur la page.
- **Sous-titres et coupe** — Régler le style des sous-titres sans dialogue : `MixButton` ouvre `MixEditor` sur place, dans la colonne de l’inspecteur (Produire), avec son téléphone témoin. Au Montage, le lecteur du film sert de témoin, en grand. Les sous-titres sont toujours blancs et mot par mot : seuls la taille, le contour, la position et la couleur du mot prononcé se choisissent. La musique se choisit pour la publication, jamais ici. Il se place sur la réplique la plus longue et montre le réglage avant l’enregistrement ; la frise choisit un autre moment. Chaque réglage est une rangée de `VignetteSousTitre`, des boutons radio qui passent par le vrai rendu : un gros plan du texte pour la taille et le contour, le téléphone entier pour la position. La vignette choisie porte un contour `link` et une coche. Seules les valeurs qui se distinguent à l’œil sont montrées, plus celle du film s’il en garde une autre (`choixMontres`). La position vaut pour tout le film ; « Position pour cette scène », des vignettes en tête du volet « Sous-titres » de la fiche, déplace une seule scène et s’enregistre dès le choix. Le panneau et le résumé nomment les scènes à part. Le texte ne bouge jamais pendant une scène. Une seule case, cochée par défaut, coupe les blancs au début et à la fin des scènes. « Annuler » ou Échap rendent la fiche et le focus au bouton ; Échap dans la bibliothèque de musiques ne ferme qu’elle.
- **Historique des prises** — « Voir les prises », dans le menu « ⋯ » ou en bouton, remplace la fiche de la scène, dans l’inspecteur, par `TakeHistory` : la prise retenue et une prise écartée côte à côte, la bande des prises, « Retenir cette prise » et « Supprimer la prise affichée ». Aucun dialogue : la frise reste visible. « Retour à la scène » ou Échap rendent la fiche et le focus à la commande qui l’a ouvert, sauf pendant l’enregistrement d’un choix. Choisir une prise conserve la précédente. Une suppression se confirme sur place.
- **Comparer une variante** — « Comparer une variante » remplace la fiche par `CompareImages` : l’image actuelle et la variante côte à côte, en 9:16. Tant qu’il n’y a pas de variante, sa place est une zone où déposer ou choisir une image. Ce que le remplacement coûte et « Utiliser la variante » n’apparaissent qu’avec elle, juste sous les images. Les planches de la scène viennent après, pour comparer les visages. « Garder l’image actuelle » ou Échap rendent la fiche sans rien changer. La commande existe dans l’inspecteur et sur l’image ouverte en grand.
- **Rythme des dialogues** — Avant de payer les vidéos, `AlerteRythme` tient en une ligne : quelles scènes parlent trop vite ou trop lentement, et « Voir la proposition ». Rien ne paraît quand tout va bien ou quand la scène est déjà tournée. La fenêtre montre avant et après par scène, avec « Appliquer » et « Garder tel quel ». Une réponse de l’IA que l’app ne peut pas vérifier (`src/lib/rythme.ts`) laisse la correction à la main. Le détail de chaque scène (`DialogueCheck`) attend dans « Régler moi-même », ouvert d’office si l’IA est en panne. À l’étape Animation, on vient générer les vidéos : ni raccords, ni sous-titres, ni planches sous le film. Seuls le rythme et « Fichiers du film », quand une copie reste à terminer, peuvent s’y ajouter. Les compteurs restent au bandeau.
- **Scène en animation** — `SceneAnimation` montre la scène choisie en large, au-dessus du film : l’image et la vidéo côte à côte, puis les répliques, un bloc « Vidéo » et un bloc « Image » (service, état, actions en boutons) et le prompt. La vidéo se lit sur place. Une vidéo signalée ouvre `AlerteScene` : ce qu’il faut regarder, un bouton par passage cité, « C’est bon, je la garde » et « Refaire la vidéo ».
- **Essai d’une scène** — « Essayer une seule scène d’abord » se déplie sous l’en-tête d’Animation. Une carte par scène, trois au plus (`Essai`) : ce qu’on saura (voix, accroche, scène délicate), la durée, le prix demandé à l’ouverture et le bouton. Une seule porte « Conseillé ». La vidéo essayée reste dans le film.
- **À vérifier** — L’IA crée et contrôle, le créateur regarde et valide. Tant qu’une proposition attend, elle prend la place des sous-titres : « Régler les sous-titres » les rouvre à côté, « Masquer » les referme. Un réglage déjà ouvert ne se referme jamais seul. En arrivant au montage, `Verifications` lance seule l’écoute locale des dialogues, la relecture des images et le contrôle visuel des vidéos (`verification.svelte.ts`), une fois par fichier reçu. Aucun écran ne montre le détail des contrôles ni les raccords : ils servent à l’IA. À côté du titre, l’état (`EtatControle`) et un seul bouton : « Arrêter » pendant la vérification, puis « Reprendre la vérification » ou « Réessayer » s’il manque un résultat. Dessous, deux lignes à hauteur gardée : l’avancement et ce qui part chez qui, puis ce qui va bien ou la raison d’un arrêt. Le résultat est une liste courte, trois propositions d’abord. Une carte arrive complète, sous les précédentes, et ne bouge plus. `PropositionControle` montre la vignette, le constat précédé de « ! », « Ce qui change » (la correction qui partira dans la consigne), son coût et deux gestes : « Refaire la vidéo », « Refaire l’image » ou « Caler les sous-titres », et « Garder tel quel ». Refaire ne part jamais avec la même consigne, et passe toujours par la confirmation habituelle. Avant le montage (`AlertesFilm`), les vidéos déjà signalées s’affichent sans rien envoyer.
- **Frise du film** — Avant la première image, le clap et le titre identifient chaque scène. Avant la planche, une silhouette et la description identifient le personnage. Le sélecteur ne propose que les sources qui peuvent compléter le film. Dans Fichiers du film, les compteurs restent visibles et la copie apparaît au premier média. `FilmStrip` conserve les deux états en production. Au-delà de six scènes, le filtre « À régler » isole les échecs, blocages et demandes à récupérer. Une vidéo signalée porte « À regarder », posé sur l’image pour ne décaler aucun texte. Sous l’image, la réplique est entière, centrée et équilibrée (`text-balance`). La scène choisie porte `ring-2 ring-link` et `aria-pressed`.
- **Frise du montage** — `FriseTemps`, collée en bas du montage, au-dessus de la file de production. Les scènes sont à l’échelle de leur durée (108 px au minimum dès 2 s, puis la frise défile ; 160 px par seconde au plus), sous une règle graduée et au-dessus de leurs sous-titres. Un appui ou un glissement place la lecture à cet instant, la règle répond aux flèches (`role="slider"`) et les scènes aussi. La tête de lecture est un trait `fg`. La scène choisie prend le contour `link`, la réplique entendue le fond `accent-soft`. Le fond d’une réplique dure le temps de la voix ; son texte peut le dépasser jusqu’à la réplique suivante et l’infobulle le donne en entier. Une icône `warning` signale une vidéo à vérifier. La frise montre et déplace la lecture : ni découpe, ni pistes, ni glisser-déposer. `src/lib/frise.ts` porte les calculs.
- **En-tête d’étape** — `StepHead.svelte` ouvre l’écran d’un projet : un repère discret (« Visuels · Images », ou le seul nom de l’étape quand elle n’a qu’un onglet), la consigne de l’étape à l’impératif (« Génère les images de départ »), une phrase d’aide et, à droite, la seule action principale de l’écran. Dans Créer, il porte « Retour » et « Continuer » (`enTete`), la demande d’adaptation puis la validation (`createHead`). Dans Produire (région « Étape en cours »), son titre devient « À faire maintenant » ou « Suivi de la production » quand un geste est attendu ou qu’un lot tourne ; l’avancement et les remèdes vivent dans la file de production. Il porte le trait de section. `rappel` place à côté du repère un message d’une ligne qui peut arriver pendant que le créateur travaille (« Copie à terminer ») : sa place est gardée, la frise ne descend pas sous la souris. L’écran Nouveau projet n’en a pas. À l’export, le titre devient « Ton film est prêt » dès que le MP4 existe (`filmPret`), et la barre et la page Projets disent « Film prêt ». Quand l’IA propose trois concepts, chacun porte son bouton « Développer ce concept » à côté de son texte (`decouperConcepts`).
- **Étapes du film** — `FilmSteps.svelte` montre cinq étapes sur une ligne du bandeau : Source, Histoire, Visuels, Animation et Montage (`etapes`). Visuels et Animation portent leur compteur de fichiers prêts (« 4/5 », somme de leurs onglets). Chaque étape commence par une pastille ronde de 20 px : une coche verte (`success` sur `raised`) quand elle est terminée, sinon son numéro. Montage est terminée quand un MP4 vérifié existe (`etapeAtteinte`). L’étape ouverte (`aria-current="step"`) est un bloc `card-hover` bordé, au texte `fg`, et sa pastille numérotée passe en `accent` ; terminée, elle garde sa coche. Un trait relie les étapes, lilas (`accent`) jusqu’à la dernière atteinte, `border-strong` ensuite. Pastille et graisse gardent la même largeur dans tous les états : changer d’étape ne décale rien. Un clic ouvre l’onglet où en est le travail de l’étape (`ongletOf`) : au montage, le montage plutôt que l’export encore à faire, et l’export plutôt que la publication, pour revoir le film d’abord. Les étapes non atteintes restent inactives. Revoir une étape conserve la progression du film.
- **Storyboard** — `StoryboardDialog`, une grande fenêtre : l’image de la scène, son titre, son résumé, ses répliques et ses sons, puis la bande des scènes, larges selon leur durée, le curseur et « Plan précédent », « Lire », « Plan suivant ». Un son absent ne prend pas de ligne. Tout s’y lit, rien ne s’y règle.
- **Répliques de la source** — `SourceParoles` liste ce qui se dit dans la source d’un film, en lecture seule. Avec la vidéo et des sous-titres calés, chaque réplique est un bouton précédé de son moment en `link` (« 1:05 ») qui y place le lecteur ; celle du moment garde le fond `card-hover` et `aria-current`. Un texte corrigé à la main perd ses moments. Un sélecteur « Original / Français » apparaît si une traduction lui correspond encore.
- **Onglets d’étape** — `Onglets.svelte`, en tête du contenu sous le bandeau : les anciennes étapes deviennent les onglets de la leur. Histoire : Personnages, Adaptation, Scénario ; Visuels : Planches, Images, Miniature ; Montage : Montage, Export, Publication sur TikTok. Miniature s’ouvre dès les planches et ne porte jamais de coche : ce n’est pas un travail en cours, et un clic sur Visuels rouvre les images. Source et Animation n’en ont qu’un et n’affichent rien. Classe `onglet` dans un `segmentGroup` ; l’onglet ouvert porte `aria-current="step"`, un onglet terminé une coche, même ouvert, un onglet non atteint reste inactif. Ils restent présents quand on relit les planches ou la miniature : l’en-tête d’étape y porte « Reprendre la production ». Exceptions : une fois le film en production, Histoire n’a plus d’onglets (« Histoire du film ») ; une fois les images validées, Visuels non plus (« Page Visuels »).
- **Histoire du film** — En production, l’étape Histoire est une page, jamais une fenêtre ni des onglets (`produce/HistoireFilm`). En tête, « Tout le monde » et un bouton par personnage, avec sa planche, sa couleur et son nombre de répliques. Choisir un personnage ne laisse que ses répliques et les scènes où il parle, et ouvre sa fiche : description et voix, dont les repères (accent, débit, timbre…) ressortent en gras. Les scènes suivent en deux colonnes dans l’ordre du film : image de départ, titre et durée, résumé, répliques. Le prompt de la vidéo reste replié après elles, sous « Consignes pour l’IA, en anglais » : ce n’est pas un texte à relire. « Corriger les répliques » s’affiche tant que la scène n’a pas de vidéo. Une raison qui bloque toutes les scènes se dit une fois en tête. La seule sortie est « Retour au montage » ou « Reprendre la production ».
- **Vue des images** — L’étape Images s’affiche « Par scène » ou en « Galerie » (`VueImages`, sélecteur segmenté). La validation n’est pas une étape : tant que les images attendent, la galerie s’ouvre d’office sous le titre « Valide les images » et le choix se lit « Galerie à valider ». L’accord est la seule action principale de l’écran. `BarreValidation` le garde collé en bas, au-dessus de la file de production et sans la couvrir : « Valider ces 4 images », et le rappel que valider ne lance aucune vidéo. L’en-tête n’a alors ni bouton ni compteurs. Les vidéos ne s’ouvrent qu’après cette validation. La galerie est une « Bande d’images ».
- **Page Visuels** — Une fois les images validées, `VisuelsFilm` remplace les trois onglets : on revient pour revoir, refaire ou reprendre, plus pour produire. À gauche, Personnages et Miniature côte à côte, puis Images de départ, en vignettes 9:16 de 136 px montrées entières (le visage d’une planche est tout en haut). Seul un état autre que « prête » porte une étiquette. À droite, `VisuelInspecteur`, collant, montre le visuel choisi en grand, les flèches pour passer au suivant, son état centré dessous, puis toutes ses actions en boutons. Les prises et la variante s’ouvrent à la place de la fiche. L’en-tête porte « Retour au montage » ou « Retour aux vidéos », et le storyboard tant que des vidéos manquent. Sans miniature, `ExempleMiniature` pose le titre du film sur sa première image, en pointillés, et la fiche explique à quoi elle sert. La miniature se règle dans son studio, que la fiche ouvre.
- **Sélecteur segmenté** — Le journal de Debug utilise `segmentGroup` et `segment` avec `aria-pressed`. Dans l’aperçu, rangée `bg-sunk p-1`, le choix courant en `bg-raised text-fg` (`aria-current` ou
  `aria-pressed`).
- **Pastille de durée** : `rounded-full bg-sunk text-xs font-bold tabular-nums` (« 6 s »).
- **Compteur d'avancement** : catégories présentes uniquement, sur une ligne de texte (« Vidéos 1/3 »), avec une coche quand tout est prêt. Chaque compteur garde `role="progressbar"` pour un lecteur d’écran. Pas de barres : elles tiraient l’œil loin des images.
- **Alerte** : `<Notice tone="danger">` (annoncée avec `role="alert"`), pour ce qui empêche de continuer ; dit quoi faire.
  `tone="warning"` pour ce qui demande un regard sans bloquer (« À vérifier », « Scénario incomplet »).
- **États partagés** : `src/lib/states.ts` (`STATES`, `stateOf`) donne symbole, mot et classes ; ne pas les redéfinir.
  Les badges de la frise et les libellés lus par un lecteur d'écran en sortent aussi.
- **Ligne de journal** — Le journal distingue la liste vide du filtre sans erreur. Dans Debug, heure fixe et message en chasse fixe. Un cercle barré, un liseré et
  la mention « Échec » pour les lecteurs d’écran signalent les erreurs. Effacer vise les lignes filtrées. Au-dessus, « Copier le rapport »
  réunit la version, les réglages d’IA et tout le journal pour le développeur ; `rapport` (`logs/rapport.ts`) masque clés, jetons, adresses et noms de compte.

Tous ces motifs sont rendus sur la page **Kit UI**, sous le même nom (`src/components/Kit.svelte`, ouverte par
`kit.html` dans l'extension ou `http://127.0.0.1:4173/kit.html` avec `bun run preview`). Un motif nouveau s'y ajoute :
`test/design.test.js` échoue si un motif de cette section n'y est pas.

Le menu système permet de revenir au travail actif même si les notifications sont refusées.

## 5. Mise en page

### Espacements et largeurs

Une seule échelle, base 4 : **4, 8, 12, 16, 20, 24, 32, 40, 48 px** (`gap-1` à `gap-12`). Plus deux blocs sont liés, plus ils sont proches.
Cinq rôles nommés portent ce qui structure un écran ; ils s’écrivent comme une classe Tailwind (`gap-cartes`, `px-page`).

| Rôle | Valeur | Usage |
|---|---|---|
| `controle` | 8 px | dans un contrôle ou une rangée : icône et texte, boutons voisins, filtres |
| `bloc` | 12 px | dans une carte ou une section : titre, texte, commandes |
| `cartes` | 20 px | entre cartes et entre colonnes, marge intérieure d’une carte |
| `sections` | 24 px | entre sections sans cadre, marge intérieure d’un dialogue |
| `page` | 20 px | marge de page à gauche et à droite |

- Les autres pas complètent un rôle : 4 px entre deux lignes d’un même texte ou dans une étiquette de 13 px, 16 px dans une carte aérée, 32 à 48 px autour d’un état vide.
- 2 px ne sert qu’à l’œil : descendre une icône sur la première ligne de son texte (`mt-0.5` sur l’icône), serrer celle d’une étiquette de vignette.
- Une étiquette et un lien avec icône font au moins 24 px de haut (`pastille`, `lienIcone`), le titre d’un volet aussi (`summary`, dans `theme.css`) : la cible minimale de WCAG 2.2.

| Largeur | Valeur | Usage |
|---|---|---|
| `colonne-vignette` | 72 px | vignette 9:16 à gauche de son texte |
| `panneau-fixe` | 240 px | menu, lecteur d’appoint |
| `panneau-etroit` | 300 à 420 px, 24 % de la fenêtre | liste, source, lecture |
| `panneau-large` | 336 à 520 px, 30 % de la fenêtre | inspecteur, réglages, fichiers |

- Une grille d’écran s’écrit `grid-cols-[minmax(0,1fr)_var(--panneau-large)]` : le contenu prend le reste. Trois colonnes au plus.
- Un bloc collant du contenu prend `top-sous-bandeau` (12 px sous le bandeau, comme le début de la page : le bloc et la carte voisine s’alignent). S’il défile, `max-h-fenetre-libre` l’arrête au-dessus de la file de production, repliée ou non : un bouton au focus n’est jamais caché dessous.
- Les dialogues ont six largeurs, 440, 560, 680, 880, 1 040 et 1 400 px, choisies par leur usage dans `Dialog.svelte`.
- Le montage garde une largeur à part, `--lecteur`, calculée depuis la hauteur libre.

Sources, lues le 27 décembre 2026 : l’échelle vient de [Carbon](https://carbondesignsystem.com/elements/spacing/overview/) et de [Fluent 2](https://fluent2.microsoft.design/layout)
(2 px réservé à l’alignement des icônes), le lien entre distance et relation d’[Atlassian](https://atlassian.design/foundations/spacing), les panneaux fixes à côté d’un contenu souple de
[Carbon](https://carbondesignsystem.com/elements/2x-grid/overview/) et de [Material 3](https://m3.material.io/foundations/layout/breakpoints/large-extra-large) (trois panneaux au plus),
la cible de 24 px de [WCAG 2.2](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). ClipClap garde 20 px de marge là où Material en propose 24.

`test/design.test.js` refuse une valeur hors de l’échelle et une colonne sans nom. Sa liste d’exceptions, `A_MIGRER`, est vide depuis le 27 décembre 2026 : elle le reste.

La même base sans marque ni couleur, à copier dans un autre projet, est dans [docs/design/socle.md](docs/design/socle.md) et `socle.css`.
Un rôle ou une largeur qui change se change aux deux endroits : le test les compare.

### Pages

- Ordinateur seulement, dans l’app agrandie. Sous 1 180 px, la page défile de côté plutôt que de s'empiler : ce format n’est pas contrôlé.
- Le lien « ouvrir le Kit UI », dans Debug, ouvre une fenêtre isolée pour préserver le projet en cours.
- Le Radar est accessible depuis le rail, sur toute la largeur : fraîcheur du relevé, bandeau de visite, la recherche de séries
  (sur demande, 80 vidéos par clic : textes sur TikTok puis lecture par ChatGPT, dans le bandeau après la première recherche), puis les onglets Séries (ouvert en premier), Vidéos, Pépites, Plusieurs langues, Suivies et Chaînes, qui partagent la recherche et la langue, sauf Plusieurs langues, où elles ne sont pas montrées.
  Changer ou oublier l’accès passe par le menu « … », avec confirmation pour l’oubli. L’onglet reste ouvert au retour d’un projet.
  Le filtre de langue ne montre que « Hors FR » et les langues du relevé (le français d’abord, le nom en infobulle). Un pays visé s’écrit « ES · Mexique » sur les cartes et la fiche ; le classement garde le code de langue, le pays en infobulle.
  Une fois des légendes lues, le résumé en français remplace la légende d’origine (gardée en infobulle et dans la fiche) et un filtre de genre apparaît.
  « Plusieurs langues » montre une carte par idée vue dans au moins deux langues, les idées sans version française d’abord, avec la version étrangère à refaire en tête ; en haut de « Séries », « Suites à faire » n’apparaît que s’il y en a et liste les parties
  suivantes d’une vidéo adaptée ou suivie, en disant si le lien reste à confirmer. « Suivre » garde une vidéo dans l’onglet Suivies, quelle que soit sa date. « À adapter maintenant » propose trois cartes, une par chaîne, chacune avec ses raisons et « Adapter cette vidéo ».
  « Pépites » montre les vidéos qui font au moins trois fois l’habitude de leur chaîne au même âge, chacune avec ses preuves, puis le tableau des idées,
  hashtags et durées que partagent les bonnes vidéos des 30 derniers jours. Une liste vide dit s’il manque du recul ou si rien ne ressort.
  Le chiffre en tête dit « 6,6 M vues en 19 h » (heures jusqu’à trois jours, arrondi vers le bas) ; la vitesse du dernier relevé et sa tendance viennent dessous.
  Le classement replie les vidéos à l’arrêt et s’allonge par 200. Il garde 30 jours les vidéos sorties du relevé : après les autres au tri par vitesse, à leur place aux autres tris, jamais dans « À adapter maintenant ». Une vidéo déjà reprise mène à son projet au lieu d’en créer un autre.
  Le nom de la chaîne ouvre la fiche (dialogue `wide`) : mesures, grande courbe avec les gains de chaque relevé, valeurs brutes repliées
  et la même action principale.
- **Mon TikTok** (`MonTikTok`) prend toute la largeur : le nom du compte et l’heure du relevé, trois cartes (abonnés, vues sur 30 jours, abonnés gagnés pour 1 000 vues), puis le tableau des vidéos publiques.
  Le tableau nomme le film de ClipClap reconnu (« ! À confirmer » dans le doute) et un verdict : « ↑ Au-dessus », « ↓ En dessous », « ↕ Contrastée », « = Habituelle », ou « Pas encore ».
  « Détail » ouvre la fiche (dialogue `wide`) : le film, à confirmer ou à changer, chaque mesure face à l’habitude, puis « À garder » et « À essayer ». On écrit « pistes », jamais « défauts » ni « causes ».
  Un total que les relevés ne couvrent pas encore s’écrit « Au moins 41 250 », et ce qui manque « au plus ». Une barre `info` suit chaque seuil, `success` avec « ✓ Atteint » ensuite.
  Sans clé, la page montre les étapes à gauche et le formulaire à droite. Un accès retiré garde les relevés à l’écran, avec « Reconnecter mon compte » en action principale.
- La barre latérale (240 px, ou 96 px réduite) garde Projets, Radar, Miniatures et Mon TikTok en haut, les films récents au milieu, Comptes, Réglages, Debug et la version en bas. Le bandeau garde le nom du film, son crayon, son dossier, les cinq étapes et le badge à régler sur une ligne.
  **Page Projets** (`ProjectsView`) : toute la largeur, une ligne par série, puis les films seuls : « À toi de jouer » d’abord, puis « En cours » et « Terminés ». La recherche apparaît à partir de huit projets. Une adaptation dont le film existe se rouvre depuis la carte du film. « Nouveau projet » n’existe que sur cette page, en haut à droite.
  Les contrôles cliquables actifs utilisent le pointeur. Toutes les pages partent de la gauche et prennent la largeur disponible, avec 20 px de marge de chaque côté : aucun bloc de page n’est centré ni limité par une largeur maximale. Exceptions : dans Réglages, un bloc suit la largeur de son contenu, pour garder un bouton près de son texte ; à l’export, le film et sa carte sont centrés. Seuls un paragraphe à lire (`max-w-[70ch]`) et les dialogues gardent une limite. Le montage est pensé pour un écran d’au moins 1 800 × 1 000 : tout y tient sans défiler. Le lecteur collant à gauche prend la hauteur que laissent les autres blocs (212 à 520 px de large), puis viennent « À vérifier » et les sous-titres (style, puis scène choisie) en deux colonnes égales, ou « À vérifier » seul tant qu’une proposition attend, et la frise en bas. L’export centre le film, dans une largeur `--lecteur` calculée depuis la hauteur libre, et les scènes à revoir juste à côté.
- Grilles fixes, sauf les planches et les personnages de Source : des cartes verticales de 320 px au plus, qui passent à la ligne : Créer place la vidéo à gauche, la transcription et les images clés à droite ; les choix prennent toute la largeur, une rangée de vignettes par question ; un texte à saisir ou la demande s’arrêtent vers 1 000 px. Produire garde un inspecteur `panneau-large` (le film à gauche, la scène choisie en inspecteur collant à droite avec défilement interne au-delà de la hauteur disponible ; miniature et fichiers sous le film) ; à l’étape Animation, la scène choisie passe au-dessus du film, en pleine largeur (`EcranAnimation`), jusqu’à 4 compteurs,
  Réglages garde un menu de 240 px sous le bandeau et une rubrique visible à droite, avec un seul sujet par rubrique (Écriture, Niveau d’écriture, Vidéos, Dossier des films, Sauvegarde). Sous chaque rubrique, le menu écrit le choix en cours (« Happy Wan · 720p »). Comptes et Debug occupent toute la largeur, sans ce menu.
- La source d’un film a sa page (`SourceFilm`), jamais un dialogue. Elle suit ce que le projet a gardé, pas une liste de types : avec une vidéo ou des images clés, trois colonnes
  (lecteur collant et images clés, publication et répliques, demande et scénario) ; avec une idée ou un texte seul, deux colonnes, les personnages du film sous le texte ;
  pour un scénario importé ou une source supprimée, les personnages en vignettes verticales et l’histoire en blocs à gauche, « Le scénario en bref » à droite, chaque ligne avec son icône (`rangerFiche`). Les scènes se lisent dans Histoire, jamais ici. Une image clé ou une réplique mène à son moment de la vidéo.
  Le titre nomme l’origine (« Vidéo TikTok de @nom », « Idée originale », « Scénario importé »), l’aide dit ce qui manque.
- Le nouveau projet pose une seule question, « D’où part ton film ? », avec quatre vignettes de même poids : lien TikTok, vidéo MP4, idée, transcription.
  Importer un film ou un scénario IA est dans Réglages → Sauvegarde : l’IA écrit le scénario, cette porte ne sert qu’à reprendre un travail.
  Chacune montre ce qu’on apporte. Aucune image décorative.
- En production, chaque scène est une vignette 9:16 de 136 px de large, même quand le film n’en a qu’une : étirée, elle couperait les personnages.
  Quand la frise déborde, les boutons Précédente et Suivante complètent les flèches du clavier.
  Le chemin figure sous « Fichiers du film » pour garder le bouton d’aperçu près du titre.
- L'action principale reste visible sans défiler dans l’app agrandie (`bun run ecran`) quand c'est possible.
- **Rail** (`Rail.svelte`) : navigation « Navigation principale » collée à gauche sur fond `bg-sunk`. Large par défaut (240 px), ses boutons `size="ligne"` (40 px de haut) écrivent le libellé en 15 px à droite d’une icône de 18 px, et l’état de la commande au bord droit. Le bouton à côté du logo la réduit à 96 px : boutons `size="rail"` (80 × 60 px), libellé de 13 px sous une icône de 22 px. Le choix (`rail`, `src/lib/rail.svelte.ts`) reste sur ce poste, hors des sauvegardes. Sans choix, la barre est réduite sous 1 440 px de large. La page ouverte porte `aria-current="page"`. « Miniatures » ouvre la page du studio de miniatures. Le compteur de Projets donne le total « À toi de jouer » avant filtrage et disparaît à zéro. Comptes n’a pas de compteur, pour ne pas se confondre avec lui : un triangle `danger` signale un compte dont le contrôle a échoué (« À relier »), une coche dit que tout est prêt (« Prêts »), et rien ne s’affiche avant le premier contrôle. Le mot disparaît sur la barre réduite. L’infobulle nomme les comptes. Un nouveau projet sans fichier ni texte garde Projets allumé.
- **Films récents** (`RailFilms`, `RailFilm`, `RailIntitule`) : entre Mon TikTok et Comptes, pour suivre une production depuis toutes les pages. Deux sections intitulées, aussi sur la barre réduite : « Productions » (scénario validé, film créé) puis « Adaptations » (de la source au scénario). Une section vide disparaît. Une adaptation dont le film existe quitte la barre, sauf si elle est ouverte ou retravaillée ; (`sansDoublons`). Les places se partagent entre les deux : ce qui tourne passe devant, puis ce qui est « À régler », puis les plus récents (`filmsDuRail`) ; le film ouvert garde toujours une place. Sur la barre large, jusqu’à huit lignes de 60 px : vignette 9:16 de 40 px de haut (miniature, sinon planche, sinon pictogramme), titre, symbole et mot de l’état, vidéos prêtes (« 1/3 »), et un trait `info` d’avancement pendant une production. Réduite, jusqu’à cinq vignettes de 80 px avec le titre tronqué, le symbole et le compte. L’infobulle donne le titre entier et l’état en mots. Le nombre suit la hauteur libre (`placesDuRail`) : jamais de film coupé, et les commandes du bas ne défilent pas. Sans projet, la place reste vide. Le film ouvert porte `aria-current="page"` : une seule entrée de la barre est marquée à la fois. Renommer, supprimer et chercher restent dans la page Projets.
- **Bandeau du haut** (`Bandeau.svelte`) : collé en haut du contenu (`sticky top-0 z-30 bg-app`), il garde le nom
  du film, un crayon, « Accéder au dossier » (bouton avec bordure, qui l’ouvre dans le Finder ou l’Explorateur) et les étapes. Ailleurs, la barre latérale
  montre déjà la page : le `h1` reste pour les lecteurs d’écran et le bandeau ne prend pas de place. Le titre n’est pas une commande.
  Trop long, il se coupe et son infobulle le donne en entier. Un trait `border-subtle` le borde. Sa hauteur, publiée
  en `--bandeau`, règle `scroll-padding-top` : un bloc collant du contenu se place à `top-sous-bandeau`
  pour ne jamais passer dessous (`test/design.test.js`).

## 6. Profondeur

La page utilise `app`, la navigation `surface` et les cartes `card`. Les cartes restent sans ombre.
Les messages éphémères et menus flottants `shadow-lg`. Le bouton « Nouveau projet » de la page Projets porte la seule lueur, `shadow-halo`. Contour de focus lilas
de 3 px (`outline-link`) ou anneau et bordure pour les champs.

## 7. États et accessibilité

- Chaque état a un mot ou un symbole en plus de sa couleur, frise comprise.
- Avancement, erreurs et « Enregistré » annoncés par `aria-live`. La région existe avant le message : « À régler »
  s'affiche dans un conteneur `aria-live` toujours présent.
- Un bouton désactivé dit pourquoi (texte dessous ou `title`).
- Zones qui défilent focusables (`tabindex="0"`) avec un `aria-label` (journal, échange avec ChatGPT, frise du film).
  La liste de projets, qui ne contient que des boutons, a son `aria-label` sans arrêt de tabulation en plus.
- Clavier, navigation et choix des scènes immédiats. Activer le survol seulement avec un pointeur précis qui le permet.
- À la souris, pression à 97 % sur 120 ms, fondus de 130 à 180 ms, menus depuis leur bouton et dialogues depuis leur centre.
  Les transitions CSS utilisent `--ease-out` à l’ouverture et `--ease-in-out` pour déplacer un contrôle déjà visible (160 ms).
  Animer seulement l’opacité et les transformations. En mouvement réduit, conserver les fondus et le suivi direct du geste.
- Lien d'évitement « Aller au contenu » en tête de page.
- Pendant l’ouverture des projets, `LoadingSkeleton` dessine le bandeau et la page en blocs `bg-fg/10`
  (pulsation d’opacité `.skeleton`, figée en mouvement réduit), masqués aux lecteurs d’écran : « Ouverture des projets… »
  reste annoncé par `ProjectStatus`. La fenêtre de l’app s’ouvre agrandie (pas en plein écran).

## 8. Texte

- Français, tutoiement, phrases courtes, mots de l'utilisateur (« planche », « image de départ », « Grok »),
  pas ceux du code (« job », « lane », « calibrage » sauf dans Debug).
- Un bouton nomme l'action : « Générer les scènes et la miniature », « Importer ce scénario ».
  Le message qui suit reprend le même verbe (« Importé : 3 scènes, 2 personnages »).
- Une erreur dit ce qui s'est passé et quoi faire : « Vidéo non reçue après 15 min. Récupère le résultat sans nouvelle génération. »
- « Récupérer » retrouve le résultat d’une demande envoyée. « Enregistrer les médias dans le dossier » écrit les fichiers sur le disque. Réserver « Copie à terminer » à cet enregistrement. Le bandeau renvoie au détail unique dans « Fichiers du film ».
- Un écran vide invite à agir (« Dépose le MP4 ici »).
- L’application s’appelle **ClipClap** dans tous les textes affichés, jamais « le Studio » (`test/marque.test.js`). Le code et les consignes envoyées aux IA gardent « Studio ».
- Ponctuation française : espace avant `: ; ? !`, guillemets « ».

## 9. À faire, à éviter

| À faire | À éviter |
|---|---|
| Une action principale, la suivante du film | Deux boutons en dégradé côte à côte |
| « Il reste 2 vidéos et la miniature » | « Étape 2 sur 3 » |
| Étiquette « Vidéo ✕ » | Un point rouge seul |
| L'erreur et son remède sous la tâche | Un message éphémère pour une erreur |
| Jetons du thème | Couleur en dur, ombre sur une carte, thème clair |
| `renderMd()` pour le texte de ChatGPT | `{@html}` sur du texte venu d'ailleurs |
| Grille fixe pour l’app agrandie | Points de rupture mobiles (`sm:`, `md:`) |

### Lois vérifiées par les tests

`test/theme.test.js` et `test/design.test.js` échouent si l'une de ces lois est enfreinte, dans un écran comme dans
une primitive (`src/components/ui/`), un état (`src/lib/states.ts`) ou un point d'entrée :

| Loi | Pourquoi |
|---|---|
| Un rôle, un jeton ; chaque jeton a son rôle ici et sa pastille au Kit | deux noms pour un rôle : régler l'un oublie l'autre |
| Une classe de couleur nomme un jeton ; ni couleur Tailwind fixe, ni hex | une couleur en dur échappe au test de contraste |
| Un rayon vient de l'échelle : `xs` 4, `sm` 8, `md` 10, `lg` 14, `card` 12, `control` 8, `2xl` (dialogues), `full` | des coins de toutes tailles donnent une interface de plusieurs mains |
| Une valeur entre crochets ne sert qu'à la mise en page (largeur, hauteur, grille, proportion) | couleur, texte, rayon, ombre et espacement se règlent dans le thème |
| Une action est un `Button` ; aucun bouton recomposé à la main hors de `ui/` | deux boutons de 40 et 44 px ont coexisté |
| Un encart d'état est un `Notice` ; hors de `ui/`, un fond d'état (`*-soft`) ne sert qu'à une pastille (`text-xs`) | quatorze encarts à la main, trois rayons, quatre marges ; changer la couleur d'« en cours » a touché six fichiers |
| Un espacement vient de l’échelle ou d’un rôle, une colonne à largeur propre porte un nom (section 5) | des 6, 10 et 14 px et huit largeurs de colonne cohabitaient |
| Champ, bouton et sélecteur segmenté ont la même hauteur (40 px) | un champ de 44 px à côté d'un bouton de 40 px met la rangée en escalier |
| Un écran ne passe à une primitive que du placement (`ml-auto`, `shrink-0`, `justify-self-start`…) | un `class` libre recrée des variantes cachées |
| Aucun composant au-delà de 260 lignes, hors Kit UI | un écran assemble des blocs (`produce/`, `create/`) ; il ne les contient pas |

Une exception se décide ici d'abord, puis dans le test, avec sa raison.

## 10. Guide pour un agent

Avant d'écrire une interface, relis les sections 2, 4 et 8, puis :

> Écran du studio « banc de montage », thème sombre seul, ordinateur, app agrandie. Fond `app`, cartes `card`
> sans ombre, texte `fg` / `fg-muted`. Une seule action principale en `<Button variant="primary">` ; le reste en `secondary` ou `ghost`.
> Titres en Unbounded seulement pour le h1 et les titres de dialogue. États en étiquettes mot + symbole (✓ … ✕ ! ○) sur fond doux.
> Texte en français, tutoiement, l'action nommée par son verbe, chaque erreur avec quoi faire.
> Svelte 5 en runes, primitives de `ui/` et classes de `ui.ts`, aucune couleur en dur, aucun `{@html}` hors `renderMd()`.

Puis vérifie l'écran construit dans l’app agrandie, à la taille de `bun run ecran` (skill `studio-verifier-interface`).

## 11. Aperçu TikTok

Le studio montre le film comme il sera vu sur le téléphone, pour juger cadrage, sous-titres et miniature
avant de publier.

- **`PhonePreview.svelte`** : le film dans un téléphone, façon fil vertical, aux tailles et positions relevées sur des captures d’iPhone
  (28 décembre 2026). En haut l’heure, puis les onglets jusqu’à « Pour toi » et la loupe. À droite la bulle, l’avatar et son « + », j’aime,
  commentaires, favoris, partage et le disque du son. En bas à gauche le compte, la légende sur 2 lignes, « Contient du contenu généré par l’IA »
  et le son, puis la barre de recherche sur toute la largeur. Sous le film, la barre de navigation. Le boîtier noir porte ses boutons et l’îlot de la caméra. Son écran est plus allongé que la vidéo et en rogne
  environ 5 % de chaque côté, comme en vrai. La boîte reste en 9:16 avec ou sans téléphone : l’interrupteur ne déplace rien et montre la vidéo entière, plus grande. Option `safe` : zones recouvertes ou rognées, en rouge
  (approximatives, `PHONE_ZONES` dans `montage.ts` : 14 % en haut, 20 % en bas, 5 % sur les bords, et à droite 17 % entre 38 % et 61 % de la
  hauteur, puis 15,5 % jusqu’à 80 %). Les sous-titres du montage restent hors de ces zones à leur position standard (test dans `test/srt.test.js`).
- **Sous-titres** : mêmes police (Poppins ExtraBold, livrée avec l'app), taille, contour et marges que l'incrustation du montage, calculés
  depuis `SUB_STYLE` (`src/lib/montage.ts`) en unités de la hauteur du cadre ; mêmes instants que le SRT
  (`subtitleCues` / `cueAt` dans `parse.ts`). Changer le style du montage change l'aperçu.
- **Mot par mot** (toujours) : un à trois mots en capitales, le mot prononcé dans la couleur du personnage, 8 % plus grand après
  un bref rebond (`REBOND`, `ass.ts`). La couleur vient de la fiche écrite par l’IA, sinon de la planche (`couleurs.ts`), assez claire
  pour le contour noir. Deux personnages trop proches passent au bleu (homme), au rosé (femme) ou à une couleur neutre ; « Sous-titres et coupe » permet de la changer. Seule animation
  du studio sur la taille du texte : elle reproduit le film. En mouvement réduit, l'aperçu garde la couleur sans le rebond.
- **`TikTokPreview.svelte`** : dialogue ouvert par « Aperçu TikTok » dans Produire. Il lit les scènes
  bout à bout. Sans vidéo, le lecteur garde l’image de départ ou montre le storyboard provisoire avec le titre, l’action et les sous-titres prévus.
  « Voir la miniature » mène au studio de miniatures, qui porte aussi la grille du profil. « Travailler sur la scène N » ferme l'aperçu
  et sélectionne cette scène dans Produire. Au montage et à l’export, le film se lit déjà sur place.
- **Lecteurs** : `FilmPlayer` (montage, export avant le MP4) et `FilmExporte` (le vrai MP4, à l’export et à la publication) montrent toujours le film dans le téléphone, avec l’habillage :
  il se juge comme il sera vu. La légende et le son affichés sont ceux du film.
  L’image est le seul bouton (`BoutonLecture`) : un clic, Espace ou Entrée lit ou arrête. Le symbole de lecture de 64 px reste à l’arrêt, celui de pause n’apparaît qu’au survol
  et au clavier. Les scènes se choisissent dans la frise, la liste de l’Aperçu TikTok ou, sans l’une ni l’autre, le curseur « Instant du film ». Rien ne démarre seul.
- `PhonePreview.svelte` est le seul fichier où des couleurs fixes sont permises (texte et icônes blancs sur la vidéo,
  fond noir), comme l'application imitée. Ses textes suivent la taille du cadre (`cqh`), ceux de la barre de navigation sa largeur
  (`cqw`) : l'échelle de la section 3 ne s'y applique pas. `TikTokPreview.svelte`, autour, reste aux jetons. **Ni logo, ni nom de marque, ni couleurs de la marque** dans l'aperçu : icônes et boîtier génériques.

Une réplique reste modifiable avant la demande vidéo. Afficher le rythme recalculé et préserver les indications de jeu.

### Montage intégré

Une fois les vidéos disponibles, montrer le lecteur continu à côté des commandes de montage, du calage et du contrôle qualité unique. « 4 Animation » retrouve les tâches et la scène sélectionnée. « Retour au montage » ne lance aucun rendu.

Revenir sur Animation une fois toutes les vidéos reçues sert à regarder et à retoucher, plus à générer (`videosPretes`) : l’en-tête dit « Tes vidéos sont prêtes », les compteurs disparaissent et la vidéo de la scène choisie se lit au-dessus de la frise. S’il y a des scènes à regarder, l’en-tête les nomme. La musique et les sous-titres ne se règlent alors qu’au montage. Quand le film coupe des blancs, les durées distinguent la vidéo reçue et ce qui en reste dans le film.

L’export (`ExportFilm`) n’a qu’une action principale par état : « Créer le MP4 », puis « Passer à la publication », ou « Recréer le MP4 » après un échec.
Il ne montre que l’export, aligné à gauche : le film se lit scène après scène, avec à côté une carte « 3 scènes à revoir » ou « Ton film est prêt à créer ».
Un MP4 déjà créé n’y change rien d’autre que le bouton « Recréer le MP4 » : il se regarde dans Publication (`DernierMP4`), où un film exporté s’ouvre directement.
« Recréer le MP4 » y est aussi, et ramène à l’export pour suivre le rendu.
Pendant le rendu, afficher le pourcentage et l’étape dans le fond de progression avec « Arrêter le montage ».
Un rendu réussi et suivi depuis cet onglet ouvre la publication. Un échec, un rendu fini ailleurs ou une fenêtre ouverte ne changent rien à l’écran.
`FilmSummary` liste les scènes à revoir (`scenesARevoir`) : vignette, première raison et nombre d’autres points, sur deux colonnes au-delà de quatre. Un clic ouvre le montage sur la scène.
La liste s’efface pendant le rendu.
Aucun écran ne propose de montage manuel. « Copier les images et vidéos », dans Publication, ajoute au dossier les sous-titres et les scripts de secours.

### Confirmer une nouvelle génération

Afficher le nombre de demandes manquantes et le service. Confirmer dès trois demandes ou dès deux images indépendantes. Ne pas promettre de délai.
Dans ce dernier cas, `GenerationDialog` propose « Générer deux images à la fois ». Le choix revient à une image à chaque ouverture.
Pour les scènes Higgsfield avec Claude, activer deux images révèle un second choix, désactivé par défaut.
Préciser que Claude reçoit les références avant validation et consomme du quota. La file affiche la scène en cours
d’écriture. Le créateur valide toujours les images puis le prix.
La file affiche les deux demandes en cours. Les scènes qui débloquent la plus longue chaîne de références passent en premier.
À 10 % de quota restant ou moins, le lot repasse à une image à la fois.

Sur une prise prête ou une demande en attente, `GenerationDialog` annonce le coût avant tout nouvel envoi.
Toute image ou vidéo remplacée reste dans les prises, planches et miniature comprises.
Quand d’autres médias ont été faits à partir de l’image, `SuitesRemplacement` nomme ce que le film perd et le nombre de générations
pour le refaire. Même texte avant une génération, une prise reprise, une variante ou un fichier choisi ou déposé : ce dernier
s’arrête alors sur « Remplacer cette image » (`RemplacementDialog`). Sans dépendance, le fichier est ajouté tout de suite.
Annuler et Échap conservent la prise et la demande. Après un échec de récupération, garder au même endroit
la recherche du résultat, l’ajout manuel et l’abandon avec confirmation (`DiscardDialog`, y compris dans le menu).
Indiquer que les autres générations attendent. Lister les prérequis ensemble et garder la relance payante repliée.

### Dialogues de création et de reprise

Le composant `src/components/ui/Dialog.svelte` conserve le dialogue natif, son focus et la touche Échap. Il partage le fond
surélevé, le voile et les marges. La bordure délimite la fenêtre sans ombre. La largeur dépend du contenu. Le titre utilise Unbounded en gras.
« Fermer » reste à droite du titre. Dans le pied commun `dialogActions`, « Annuler » précède l’action qui engage, toujours en dernier à droite.
La confirmation de génération dans le Kit montre ce cadre.

## 12. Marque

- **Nom** : « ClipClap », en un mot avec deux capitales, partout : interface, fenêtre, menus, notifications, paquet et site.
  Le clip, et le clap du logo. Les phrases aussi disent « ClipClap » depuis le 24 décembre 2026, plus « le Studio » : deux noms laissaient croire à deux applications.
  Le nom ne reprend pas la marque TikTok, qui ne sert qu’à désigner la plateforme (« lien TikTok »).
- **Logo** : `src/public/logo.svg`, seule source du dessin. Un écran vertical 9:16 qui est aussi un personnage,
  coiffé d’un clap de tournage, avec l’étincelle de l’IA en haut à droite : le format, les personnages, le tournage et l’IA.
  Il ne reprend ni la note, ni le décalage cyan et rouge, ni les couleurs de la marque TikTok.
- **Dans l’interface** : `Brand.svelte` en tête du rail (logo de 28 px et nom en Unbounded 18 px gras à côté, ou logo de 32 px et nom de 13 px dessous sur la barre réduite).
  Ailleurs, le logo seul en `<img src="/logo.svg" alt="">`. Le logo reste au moins à 16 px et ne se déforme pas.
- **Icônes** : `desktop/ressources/icon.svg` pose le logo sur un carré arrondi nuit prune, avec la marge des icônes macOS
  (`icon.png`, 1 024 px). `src/public/icon16.png`, `icon48.png` et `icon128.png` (barre des menus, notifications)
  sont le logo seul. Les PNG se régénèrent avec `rsvg-convert`.
- **Couleurs de marque** : nuit prune (`app`) pour le fond, ultraviolet (`accent`) et pêche (`spark`) pour le dégradé du logo
  et de l’action principale. `test/marque.test.js` vérifie que le logo garde les couleurs du thème.

La bibliothèque de musiques conserve le choix du film et les favoris dès le clic. Le lien du titre ouvre TikTok. La musique n’entre jamais dans le MP4, pour les droits : elle s’ajoute dans TikTok à la publication.
