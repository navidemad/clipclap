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

**Preuve et repli.** Vérifier +65 k/h puis +150 k/h (hausse de 131 % arrondie), zéro initial, compteur absent,
mesures inversées, doublons et nuit sans relevés. Si le score échoue face au tri simple de R14, garder les mesures.
