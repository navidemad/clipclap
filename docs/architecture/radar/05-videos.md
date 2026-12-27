# R05 · Distinguer vitesse, accélération et surprise

**Contexte.** Une vidéo de six heures à 600 k vues affiche 100 k/h depuis sa publication. Si elle vient de
gagner 12 k vues, une autre à 300 k cumulées mais +150 k sur la même heure mérite de passer devant.

**Décision.** Comparer uniquement des mesures fiables d’une même source, ordonnées par heure des données.
Afficher la moyenne cumulée V/âge en heures à partir de 15 minutes. Pour la vitesse récente, choisir le point
le plus proche de t−60 min à ±10 min et diviser le delta par la durée réelle en heures. Exiger un dernier point
datant de moins de 45 min. Calculer la vitesse précédente de la même façon à partir du point de départ retenu.
Sans fenêtre valide, afficher « Mesure en cours » ou la durée réelle d’une autre fenêtre, hors classement horaire.
Une baisse de compteur coupe la série de calcul. Ne pas interpoler les trous ni mélanger compteurs corrigés et anciens.

**Classement expérimental.** Comparer dans la niche par langue parlée et âge [0,2[, [2,6[, [6,12[, [12,24[ h.
Sur au moins 30 vidéos de cinq auteurs, convertir chaque variable en percentile de 0 à 100 avec rang moyen
des ex æquo. Sinon proposer le tri brut sans score. Utiliser uniquement des observations disponibles à la date du calcul.

| Poids | Variable |
| --- | --- |
| 30 % | Vitesse récente en vues par heure |
| 20 % | Différence des deux vitesses successives. Afficher aussi la variation relative si la précédente est positive. |
| 20 % | Vues divisées par la médiane positive des 20 publications antérieures du compte au même âge ±10 %, huit comparables minimum |
| 15 %, 10 %, 5 % | Partages, likes, commentaires divisés séparément par les vues, à partir de 1 000 vues |

Exiger la vitesse et 70 % du poids disponible. Diviser la somme pondérée par le poids présent et afficher la couverture.
Exemple avec six percentiles de 90, 80, 70, 60, 50 et 40, le score vaut 73. Un score n’est pas une probabilité.
Distinguer « Pépites » par un multiplicateur ≥3 et une vitesse au-dessus de la médiane. Réserver une vue sans
minimum d’historique aux nouveaux comptes, pour éviter de les rendre invisibles.

**Appliqué dans le Studio (23 décembre 2026).** `src/lib/radarTendances.ts` calcule l’écart à la chaîne sur l’archive locale,
car le collecteur ne rend que deux vidéos par chaîne. Trois écarts avec la règle ci-dessus, à revoir avec R14 :
- trois vidéos comparables au lieu de huit, prises aussi après la vidéo, faute d’un historique assez long ;
- âge accepté à un facteur 1,5 près au lieu de ±10 %, le Studio n’étant pas ouvert à chaque relevé. Mesuré sur 345 vidéos
  réelles, un compteur caché se retrouve avec une erreur médiane de ×1,01 et de ×1,13 au 90e centile, et la part de
  comparaisons possibles passe de 18 à 37 % ;
- une pépite a moins de trois jours et ne perd pas de terrain. Les autres signaux (avance prise sur le relevé, partages, thème qui marche
  chez au moins deux autres chaînes) la confirment et la classent, sans jamais la créer.

**Tendance ramenée au relevé (23 décembre 2026).** L’élan médian des vidéos de moins de 72 h passait de 0,42 à 1,46 en quatre heures
(10:54 puis 14:54 UTC) : 47 des 58 vidéos « qui ralentissent » accéléraient au relevé suivant, et 6 des 10 plus rapides étaient
écartées des choix le matin. Le Studio divise l’élan par cette médiane à partir de 30 élans connus. Au-delà d’un million de vues, le
compteur avance par pas de 100 000 : la vitesse se mesure sur la plus courte fenêtre qui gagne quatre pas, 24 h au plus, et l’élan
n’est pas calculé. Une vidéo sortie du relevé reste une pépite possible jusqu’à trois jours, rangée après les autres.

**Sorties du relevé dans le classement (27 décembre 2026).** L’onglet Vidéos ne lisait que le relevé : une vidéo à 4,7 M de vues disparaissait
dès que sa chaîne en publiait deux autres. Il lit maintenant aussi l’archive locale. Sur un profil réel, 78 vidéos reviennent, dont 69 de moins
de sept jours et aucune de moins de trois jours. Leur vitesse n’est plus connue : elle ne s’affiche pas et ne les classe pas.

**Retiré le même jour.** « Quand publier » : la case gagnante comptait deux vidéos dans les 14 relevés rejoués, et la vitesse depuis la
publication baisse avec l’âge. La tendance d’une chaîne : 79 « Ralentit » sur 108 par construction. Essai non concluant à refaire avec
R14 : la vitesse seule prédit mieux le gain des 16 à 32 h suivantes (corrélation de rang 0,94) que son mélange avec l’élan (0,77),
sur cinq jours et 120 observations seulement. Les poids restent ceux de R05.

Un thème (idée lue par ChatGPT, hashtag, durée) exige trois chaînes et donne une voix à chacune. Le thème d’une pépite se juge
sans sa propre chaîne. Le rythme compare la part des chaînes actives qui le reprennent sur deux périodes de 72 h, et n’annonce un changement
qu’avec un rapport de 1,5 et cinq chaînes d’écart.
**Hashtags de publication (27 décembre 2026).** L’écriture du texte TikTok reçoit jusqu’à 30 hashtags communs à deux chaînes au moins, une voix par chaîne
(`hashtagsRepris`), lus dans l’archive locale sans appel réseau. L’IA garde ceux qui décrivent l’histoire. Le classement suit l’usage, pas les vues : sur un
profil réel, 78 vidéos sur 232 ont une légende et 37 une habitude connue. Les légendes n’arrivent qu’avec « Chercher des séries » : sans elles, l’IA choisit seule.

Aucune prédiction n’est validée : l’essai 1 de [R14](14-validation.md) reste à faire.

**Preuve et repli.** Vérifier +65 k/h puis +150 k/h (hausse de 131 % arrondie), zéro initial, compteur absent,
mesures inversées, doublons et nuit sans relevés. Si le score échoue face au tri simple de R14, garder les mesures.
