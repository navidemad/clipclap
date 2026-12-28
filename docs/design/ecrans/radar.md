# Radar et Mon TikTok

## Motifs du Kit UI

- **Radar sans accès** — `RadarAcces` prend toute la largeur : trois colonnes disent ce qu’apporte le Radar, une idée par ligne, puis « Importer mon fichier .radar » sous la phrase qui dit où trouver ce fichier. Aucun faux relevé.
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
- **Série du Radar** — `CarteSerie` donne le nom français de la série, l’histoire de sa première partie vue, les vues typiques par partie, une phrase sur leur tenue au même âge (un âge que chaque partie a vraiment atteint, sinon « Trop tôt pour comparer les parties »),
  puis une barre par partie (cinq au plus, la première et les dernières). Un trou reste visible (« Parties 122, 123, 127 et 128 ») et une partie 1 jamais vue est dite : l’action principale devient alors « Chercher le début sur TikTok », qui ouvre la chaîne, et « Adapter la partie 3 » passe en secondaire. Le bouton adapte la première partie vue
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

## Mise en page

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
  Sans clé, la page dit d’abord que c’est facultatif et ce qu’il faut avoir (un compte développeur TikTok, l’adresse d’un site à soi), puis montre les étapes à gauche et le formulaire à droite. Un accès retiré garde les relevés à l’écran, avec « Reconnecter mon compte » en action principale.
