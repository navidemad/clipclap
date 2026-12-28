# Frise, file de production et générations

## Motifs du Kit UI

- **Temps restant** — Pendant un lot, `TempsRestant` complète la ligne de la file : une barre sans pourcentage, puis « Environ 12 min restantes ». L’estimation part des durées mesurées dans ce film (`estimerLot`). Avant le premier fichier reçu, elle dit quand elle viendra. La barre ne se remplit jamais avant le dernier fichier.
- **Production sur une ligne** — Tant que rien n’attend le créateur, la file tient sur une ligne (`LigneProduction`) : ce qui tourne, le chrono, le temps restant, le coût, « Arrêter… » et « Détails ». « Arrêter… » (`ArretProduction`) ouvre les deux arrêts avec leur effet écrit : ce qui arrive encore, ce qui reste payé. « Détails » s’ouvre par-dessus l’écran, pour que la vidéo regardée ne change pas de taille : tâches en cours, fichiers reçus, étapes récentes et coût. Une tâche à régler rouvre la file entière, même si les détails ont été masqués.
- **File de production** — `FileProduction`, collée en bas de Produire (`sticky bottom-0`, `bg-surface`, filet `border-border-strong`) à toutes les étapes, montage compris. Sous un film court, elle reste en bas de la fenêtre. Au repos, elle tient sur une ligne : « Aucune tâche en cours », le coût du film et « Déplier la file », qui annonce les erreurs non lues et l’ouvre sur place. Dépliée, elle finit par les huit étapes récentes, les erreurs non lues même plus anciennes (badge « Échec ») et le coût (`BilanFilm` : prix accepté, total, promotions déduites). `coutFilm` écrit le même coût dans la page Projets : les dollars d’Higgsfield (« au plus » tant que le coût réel n’est pas relevé), les crédits de Dreamina (toujours « au plus », car il ne publie pas le débit réel) et « Abonnements » pour les autres demandes. Rien ne s’affiche avant la première demande suivie. Elle se déploie dès qu’une tâche attend ou doit être réglée. Elle regroupe le bilan annoncé (« Production à l’arrêt : 2 tâches attendent ton intervention. »), la demande à récupérer avec son action principale, l’avancement des tâches et le panneau à régler. Dans les détails d’une production, chaque tâche tient sur une ligne (`MediaProgress` avec `ligne`), deux par rangée, et `JournalFilm` (étapes récentes et coût) se déplie. À l’arrêt, ce journal est ouvert. L’en-tête d’étape s’efface alors de l’action principale : jamais deux. « Replier la file » la réduit à une ligne ; sa hauteur est réservée au défilement (`scroll-padding-bottom`) pour qu’un élément focalisé ne passe pas dessous. Pendant un lot, `FichiersLot` montre chaque fichier demandé avec son état : reçu, en cours, en attente ou à régler. Les fichiers sont rangés par type sous une icône (planches, images de départ, vidéos, miniatures) et portent un sigle : « S3 » pour la scène 3, « M2 » pour la proposition 2, le prénom pour une planche. Le nom entier et l’état sont dans l’infobulle et le nom lu. Le bilan d’une production sépare ce qui a échoué de ce qui n’est pas parti (« Vidéo, scène 2 : à corriger, 7 vidéos en attente », `bilanEtape`). Une fois la scène corrigée, sa ligne passe à « Réglé ».
- **Panneau à régler** — dans la file de production, accordéon ouvert à l’arrêt avant les compteurs et les contrôles facultatifs. Une demande isolée à récupérer garde son bouton principal. Les tâches dépendantes restent sous leur cause. Les gestes suivent le texte, alignés à gauche. Après un refus, « Modifier la scène » (`ModifierScene`) ouvre le texte exact envoyé au service, puis « Enregistrer et réessayer » : relancer sans rien changer redonnerait la même erreur. À l’étape Animation, la suite du lot (« Générer les 8 vidéos restantes ») se lit sous le problème et l’en-tête n’a plus de bouton : une seule action principale, à l’endroit où l’on vient de lire la cause. Quand une seule scène est à corriger, « Modifier la scène 2 » porte cette action et la suite du lot passe en second : on corrige avant de repayer. Cette scène s’affiche dès l’arrêt.
- **Remède** — la première demande en attente se récupère dans le bandeau. Les autres causes restent visibles dessous. La carte renvoie à la commande unique. Regrouper les autres actions
  dans le menu de la tâche pour éviter une nouvelle génération accidentelle.
- **Frise du film** — Aux étapes Visuels et Montage ; l’animation a sa liste (`ListeScenes`). Avant la première image, le clap et le titre identifient chaque scène. Avant la planche, une silhouette et la description identifient le personnage. Le sélecteur ne propose que les sources qui peuvent compléter le film. `FilmStrip` conserve les deux états en production. Au-delà de six scènes, le filtre « À régler » isole les échecs, blocages et demandes à récupérer. Une vidéo signalée porte « À regarder », posé sur l’image pour ne décaler aucun texte. Sous l’image, la réplique est entière, centrée et équilibrée (`text-balance`). La scène choisie porte `ring-2 ring-link` et `aria-pressed`.

## Mise en page

- Produire garde un inspecteur `panneau-large` (le film à gauche, la scène choisie en inspecteur collant à droite avec défilement interne au-delà de la hauteur disponible ; rien d’autre sous le film : les planches restent dans leur onglet).

- En production, chaque scène est une vignette 9:16 de 136 px de large, même quand le film n’en a qu’une : étirée, elle couperait les personnages.
  Quand la frise déborde, les boutons Précédente et Suivante complètent les flèches du clavier.
  « Fichiers du film » (`Deliverables`) n’apparaît sous la frise qu’après une copie ratée, avec le chemin du dossier et de quoi terminer la copie.

## Confirmer une nouvelle génération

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
