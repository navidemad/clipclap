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
| `marque-seedance` | `#38C6E8` | initiales de Seedance : un cyan choisi pour ne ressembler à aucune des quatre autres, pas une couleur officielle |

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

### Par écran

Décris chaque motif dans la fiche de son écran. Les fiches regroupent aussi les règles de mise en page propres à cet écran.

- [Navigation et projets](docs/design/ecrans/navigation.md)
- [Comptes, réglages et journal](docs/design/ecrans/reglages.md)
- [Radar et Mon TikTok](docs/design/ecrans/radar.md)
- [Création, source et histoire](docs/design/ecrans/creation.md)
- [Planches et images](docs/design/ecrans/visuels.md)
- [Miniatures](docs/design/ecrans/miniatures.md)
- [Frise, file de production et générations](docs/design/ecrans/production.md)
- [Animation](docs/design/ecrans/animation.md)
- [Montage et export](docs/design/ecrans/montage.md)
- [Publication sur TikTok](docs/design/ecrans/publication.md)

### Motifs partagés

- **Infobulle** — Sur le rail et la frise, `tooltip` (`{@attach fromAction(tooltip, () => texte)}`) attend 450 ms au premier survol. Pendant les 300 ms qui suivent la sortie, le détail voisin apparaît sans attendre. Garder la même information accessible au lecteur d’écran.

- **Bouton et interrupteur** — `Button` garde un libellé sur une ligne. Une action discrète indisponible garde son fond transparent avec un contour en pointillés. Un autre bouton indisponible utilise
  `disabled-fg` sur `disabled-bg`. `Switch` annonce son état au clavier avec `aria-checked`.

- **Étiquette d'état** — `StatusBadge` associe une icône Lucide et un mot. La frise affiche le type de fichier
  et l’icône, et rien d’autre : l’icône et la couleur changent ensemble, le mot de l’état est dans l’infobulle et le nom accessible de la scène. Le badge tient toujours sur une ligne. Les états viennent de `STATES`.
- **Carte de liste** : `carteListe`, vignette de 72 px à gauche, titre et une ou deux lignes à droite.
- **Lien avec icône** : `lienIcone`, icône de 14 ou 16 px à 4 px du texte.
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
- **Interrupteur avec une aide** — Avec une description, `Switch` place le libellé et l’aide à gauche, la commande à droite. Toute la ligne est cliquable.
- **Section** : titre `text-lg font-semibold` posé sur un trait (`sectionHead` de `ui.ts`), contenu sans cadre. Dans Produire :
  la première section (en-tête d’étape : la consigne de l’étape, « À faire maintenant », « Suivi de la production » ou « Suivi du montage », compteurs sous un trait), Personnages et Le film. Au montage, « À vérifier », puis « Sous-titres et coupe » et la scène choisie quand rien n’attend.
  Une carte (`card`) reste pour ce qui se manipule : tâche à régler, scène, inspecteur, planche, miniature, fichiers. Jamais une carte autour d’autres cartes.
- **Volet de l’inspecteur** — « Consigne vidéo » (Visuels, Animation) et « Sous-titres » (Montage) partagent `voletTitre` (`ui.ts`) : titre à gauche, chevron de 16 px à droite qui pivote à l’ouverture.
- **Section repliable** — `EditSection` associe le titre et le résumé à un bouton « Modifier » ou « Replier ».
- **Dialogue**. Le cadre commun utilise un `<dialog>` natif, `bg-raised rounded-card`, une bordure `border-strong` et un voile `backdrop:bg-black/60`. Le titre et « Fermer » précèdent le contenu. L’import garde le compteur de caractères. Le clic extérieur et Échap ferment tout dialogue hors enregistrement : `Dialog` s’en charge (`closedby`), aucun écran ne le recode. Une planche ou une image seule prend `width="image"` : la fenêtre épouse sa largeur. La largeur maximale passe de 680 px à 880 px pour l'Aperçu TikTok, qui montre le téléphone à côté de la liste des scènes. `width="atelier"` (1 400 px, 94 % de la fenêtre au plus) sert à corriger : tous les choix sur une ligne, ou deux textes face à face.
- **Ouverture impossible** — `OuvertureImpossible` remplace l’écran quand les projets ne s’ouvrent pas. Si leur fichier est perdu et qu’une copie existe, il en donne la date, dit ce qui manquera et propose « Restaurer cette copie », seule action de l’écran. Sinon il donne la raison et demande de redémarrer.
- **Message éphémère** : `Toast.svelte`, en bas au centre, seul élément clair (`bg-fg text-app`). La dernière confirmation reste lisible 3,5 s dans l’onglet visible. Une erreur à corriger reste dans la page.
- **Menu « ⋯ »** : `ActionMenu`, bouton nommé avec état ouvert et navigation par flèches, qui se ferme au clic extérieur et sur Échap ; son panneau flotte (`border-border-strong`, `shadow-lg`) au premier plan (`popover`), ancré au bouton et retourné quand la place manque : le rail, la file ou un cadre qui défile ne le coupent jamais. Où un visuel porte ses actions : « Actions d’un visuel ». « Corriger avec l’IA » demande le défaut par des vignettes avant et après, jamais par une liste déroulante, tous sur une ligne, avec une phrase libre toujours possible. Il ne change que le texte, puis propose « Refaire maintenant », avec la confirmation habituelle. Les exemples (`src/public/exemples/`) sont des images créées par IA, et la fenêtre le dit.
- **Réplique** — `Replique` donne partout la même forme à ce qui se dit : nom du personnage avec une bulle, filet et nom dans sa couleur de sous-titre, texte entre guillemets. Sans voix reconnue, ni nom ni couleur : on ne devine pas qui parle.
- **Vignette 9:16** : `Thumb.svelte`, `aspect-[9/16]`, 3:4 sur les cartes de personnage de 96 px de large, accepte un fichier déposé. Un clic ouvre le sélecteur quand elle est vide et l’aperçu quand elle est prête.
- **Sélecteur segmenté** — Le journal de Debug utilise `segmentGroup` et `segment` avec `aria-pressed`. Dans l’aperçu, rangée `bg-sunk p-1`, le choix courant en `bg-raised text-fg` (`aria-current` ou
  `aria-pressed`).
- **Pastille de durée** : `rounded-full bg-sunk text-xs font-bold tabular-nums` (« 6 s »).
- **Compteur d'avancement** : catégories présentes uniquement, sur une ligne de texte (« Vidéos 1/3 »), avec une coche quand tout est prêt. Chaque compteur garde `role="progressbar"` pour un lecteur d’écran. Pas de barres : elles tiraient l’œil loin des images.
- **Alerte** : `<Notice tone="danger">` (annoncée avec `role="alert"`), pour ce qui empêche de continuer ; dit quoi faire.
  `tone="warning"` pour ce qui demande un regard sans bloquer (« À vérifier », « Scénario incomplet »).
- **États partagés** : `src/lib/states.ts` (`STATES`, `stateOf`) donne symbole, mot et classes ; ne pas les redéfinir.
  Les badges de la frise et les libellés lus par un lecteur d'écran en sortent aussi.

Chaque motif en gras dans cette liste et dans les sections « Motifs du Kit UI » des fiches se retrouve sous le même nom
dans la rubrique correspondante de `src/components/kit/`. `Kit.svelte` assemble la page et son sommaire.
Ouvre `/kit.html` avec `bun run preview`. Le test `test/design.test.js` vérifie la correspondance.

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
- Les contrôles cliquables actifs utilisent le pointeur. Toutes les pages partent de la gauche et prennent la largeur disponible, avec 20 px de marge de chaque côté : aucun bloc de page n’est centré ni limité par une largeur maximale. Exceptions : dans Réglages, un bloc suit la largeur de son contenu, pour garder un bouton près de son texte ; à l’export, le film et sa carte sont centrés. Seuls un paragraphe à lire (`max-w-[70ch]`) et les dialogues gardent une limite.
- Grilles fixes, sauf les planches et les personnages de Source : des cartes verticales de 320 px au plus, qui passent à la ligne.
- L'action principale reste visible sans défiler dans l’app agrandie (`bun run ecran`) quand c'est possible.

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
| Une page quand le contenu la remplit, une fenêtre large pour un geste court | Une petite fenêtre ou un tiroir devant une page à moitié vide |
| Un choix visuel en vignettes, chacune avec son exemple | Une liste déroulante, ou un seul exemple pour tous les choix |
| Les actions courantes en boutons visibles dès que la place existe | Les ranger dans « ⋯ » à côté d’un espace vide |
| Une information à un seul endroit, là où elle sert | Le prix, un état ou les planches répétés sur l’écran suivant |
| Une proposition de l’IA à accepter ou à corriger | Un champ technique que le créateur ne saurait pas remplir |

Les cinq dernières lignes viennent des remarques de l’utilisateur sur 77 écrans (décembre 2026), où elles revenaient d’un écran à l’autre.
Vérifie-les avant de lui montrer un nouvel écran.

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
| Aucun composant au-delà de 260 lignes, Kit UI compris | un écran assemble des blocs (`produce/`, `create/`) ; il ne les contient pas |

Une exception se décide ici d'abord, puis dans le test, avec sa raison.

## 10. Guide pour un agent

Avant d'écrire une interface, relis les sections 2, 4 et 8 et la fiche de l’écran, puis :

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
