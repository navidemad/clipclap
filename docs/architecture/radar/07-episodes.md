# R07 · Reconstituer les saisons sans inventer les épisodes

**Contexte.** Un auteur peut publier deux feuilletons alternés, chacun avec une « partie 2 », puis une compilation.
Le fil antéchronologique et un hashtag commun produisent des regroupements trompeurs.

**Décision.** Distinguer créateur, série observée, saison et publication. Extraire sur une copie normalisée du texte
les marqueurs bornés « épisode », « ep », « parte », « capítulo », « part », « S02E03 » avec leurs nombres.
Préserver le titre d’origine. Séparer saison inconnue de saison 1. Ignorer années, durées et numéros de hashtags
isolés. Une mention « partie 2 demain » annonce une suite et ne numérote pas la vidéo courante.

- Affecter automatiquement si auteur, titre distinctif normalisé, saison compatible et numéro explicite concordent
  avec un seul groupe sans conflit. Garder la justification visible. Ne jamais réunir des auteurs par simple traduction.
- Suggérer à confirmer si seul le contexte concorde (personnages, décor, résumé, ordre des dates). Une illustration
  réutilisée seule est insuffisante. Une correction humaine prime sur chaque recalcul et reste annulable.
- Marquer séparément bande-annonce, récapitulatif, compilation, doublon probable et hors-série. Deux versions
  du même rang demandent un choix de référence avant calcul. Ne pas additionner leurs vues.
- Conserver les trous. « 1, 2, 4 » donne trois épisodes observés, le troisième reste à retrouver. Distinguer
  « fin annoncée », « en cours » et « état inconnu ». Dix épisodes ou une longue pause ne prouvent pas la fin.

**Compromis.** Préférer une série incomplète à deux intrigues fusionnées. Permettre de séparer, réunir ou renuméroter
manuellement avec prévisualisation des scores invalidés. Ne jamais réordonner les films déjà produits.

**Preuve et repli.** Constituer 40 cas annotés équilibrés entre langues, avec homonymes, saison 2, compte renommé
et republication. Mesurer précision et rappel des paires réunies. Viser 95 % de précision sur au moins 20 paires
prédites et aucune fusion entre auteurs. Sinon revenir aux regroupements confirmés seulement.

**Appliqué dans le Studio (24 décembre 2026).** Le numéro n’est plus extrait par une expression régulière. Celle-ci ignorait six des
treize langues acceptées (roumain, russe, turc, arabe, ourdou, indonésien) et des formes comme « Partie II » ou « 2/5 ».
ChatGPT le rend avec la lecture des légendes, champ `episode`, avec les mêmes refus : suite annoncée, année, durée, hashtag seul.
Une vidéo pas encore lue n’a donc ni numéro ni suite. Une lecture plus ancienne que ce champ est refaite une fois.

**Séries dans le Studio (27 décembre 2026).** `src/lib/radarSeries.ts` réunit les vidéos d’une chaîne que ChatGPT range sous le même nom (`serie`), à partir
de la légende et d’un extrait des sous-titres (650 premiers signes, 300 derniers). Jamais deux chaînes ensemble. Une vidéo seule compte si elle porte un numéro.
Une partie 1 seule reste à part. Écart avec la décision : un rapprochement par la seule histoire n’est pas confirmé à la main, l’écran demande de vérifier sur TikTok.
Essai sur 80 vidéos réelles de 27 chaînes, un modèle, une lecture : 33 séries, dont des suites sans numéro ni titre. Relu à l’œil, sans corpus annoté : la précision
de 95 % reste à mesurer. TikTok a rendu 78 textes sur 80 en 18 s, ChatGPT prend environ 70 s par lot de 40.
La tenue compare la première et la dernière partie mesurées au même âge (48, 24, 12 ou 6 h). Le classement suit la médiane des vues par partie, sans le score de R08 :
il exige cinq épisodes et vingt séries comparables.
