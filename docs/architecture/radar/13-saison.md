# R13 · Produire une saison avec une bible versionnée

**Contexte.** Répéter une conversation indépendante par film risque de révéler un secret trop tôt. Produire dix
films d’un coup engage les coûts avant validation du pilote. Un package géant rendrait une correction locale difficile.

**Décision.** Distinguer la série observée du projet d’auteur. Ce dernier possède ses propres identifiants, une bible
et un plan modifiable de dix épisodes par défaut (cible 8 à 12, longueur libre). Un épisode produit reste un film
autonome avec son package, ses prises et son export. Toute référence créative nécessaire est interne au projet,
indépendante du cache Radar. Aucune modification du parseur pour représenter une saison.

| Objet | Contenu et invariant |
| --- | --- |
| Bible révisée | Personnages et références validées, relations, voix, décors, règles du monde, promesse et fin prévue. |
| Plan d’épisode | Rang stable dans une révision, accroche, objectif, obstacle, changement, question ouverte ou résolution. |
| Continuité | Avant/après par épisode, lieux, objets, secrets et liste des personnages qui connaissent chaque fait. |
| Film lié | Identifiant stable, révisions de bible et de plan figées, état de production et éventuelle publication déclarée. |

**Parcours.** Valider concept, plan et références avant le pilote. Exemple synthétique sur dix épisodes, le public
apprend une adoption au 2, l’héroïne au 6 et la famille au 9. Au 4, bloquer une réplique où l’héroïne affirme déjà
connaître la vérité. Au 10, vérifier les promesses encore ouvertes. Autoriser une exception motivée pour un flashback.
Produire uniquement l’épisode choisi. Après le pilote, proposer poursuivre, raccourcir ou revoir le plan.

**Révision et repli.** Une correction au 6 marque les épisodes dépendants à revoir, sans réécriture des films figés.
Conserver la dernière révision validée. Enregistrer plan et liens dans les données de projet du moteur. Avant activation,
versionner le transfert de saison, remapper les ID lors d’une copie et conserver la lecture des anciennes archives.
Tester restauration sans Radar, référence manquante, deux films homonymes, arrêt après validation et export isolé.
Si la continuité échoue, conserver le plan lisible et les films autonomes.
