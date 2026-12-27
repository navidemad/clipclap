# Format du relevé lu par le Studio

Le collecteur publie un JSON derrière le lien signé du fichier `.radar`. `verifierRadar` (`src/lib/radar.ts`)
refuse tout le relevé si une valeur sort de ces bornes. Le Studio n'exécute aucun texte reçu.

| Champ | Obligatoire | Règle |
| --- | --- | --- |
| `date` | oui | Instant ISO UTC du passage, postérieur ou égal à chaque `releve`. |
| `profiles` | oui | 1 à 100 chaînes `[a-z0-9._]{1,24}` → langue de narration parmi `FR`, `ES`, `PT`, `EN`, `DE`, `IT`, `RO`, `PL`, `RU`, `TR`, `AR`, `UR`, `ID` (`LANGUES`), suivie si besoin du pays visé en code ISO à deux lettres (`ES-MX`, `AR-MA`). Le pays ne change ni le filtre ni les comparaisons entre langues. |
| `rows[].auteur`, `video` | oui | Chaîne listée dans `profiles`, identifiant numérique de 15 à 22 chiffres, unique. 300 lignes au plus. |
| `rows[].publication`, `releve` | oui | Instants ISO UTC, publication avant relevé. |
| `rows[].vues` | oui | Entier positif. |
| `rows[].likes`, `partages` | oui | Entier positif ou `null` si inconnu. |
| `rows[].avant`, `depuis` | ensemble | Vues au relevé précédent et son instant, antérieur à `releve`. Absents au premier relevé. |
| `rows[].legende` | non | Texte de la description, 2 200 caractères au plus. Affiché comme texte brut. |
| `rows[].accroche` | non | Première réplique entendue, dans la langue de la vidéo, 280 caractères au plus. Texte brut, traduit par la lecture ChatGPT. |
| `rows[].duree` | non | Durée en secondes, entier de 1 à 3 600. |
| `rows[].commentaires` | non | Entier positif ou `null`. Complète le score (5 %, R05). |

## Historique sur l’ordinateur

À chaque lecture, le moteur ajoute `releve`/`vues` et `depuis`/`avant` à `radar.sqlite` sans écraser un point
déjà connu, puis supprime les mesures de plus de 30 jours. La date maximale acceptée est conservée dans `passage`, même pour un relevé vide. Un décalage de plus de 15 minutes dans le futur empêche l’écriture. Les caches locaux expirent selon l’horloge de réception. Les vidéos suivies y restent jusqu’à leur retrait, possible aussi sans fiche.
La table `fiche` garde 30 jours la dernière mesure complète de chaque vidéo (chaîne, langue, légende, durée, compteurs), même sortie
du relevé : le collecteur ne rend que les deux dernières de chaque chaîne. Constaté le 23 décembre 2026 sur un profil réel : 221 vidéos
sur 345 en étaient sorties en cinq jours. Les mesures d’avant cette table restent sans chaîne ni légende. Les tendances se remplissent donc
à partir de la mise à jour. `archive()` rend 3 000 fiches au plus et ignore celles que `verifierRadar` refuse.
La dernière analyse ChatGPT de chaque vidéo y est gardée 30 jours. Le moteur la revérifie avant écriture
(`verifierAnalyse`) et ignore une ligne illisible à la lecture.
La lecture des légendes par ChatGPT (`src/lib/radarLecture.ts`) y est gardée 30 jours, une ligne par vidéo :
résumé en français, concept, genre, avertissements, accroche et numéro d'épisode. Le moteur revérifie chaque lot (`verifierLecture`) et le refuse
entier si une lecture est invalide. Une ligne illisible rend seulement sa vidéo à lire.
La table `texte` garde 30 jours la légende, la première réplique, un extrait des sous-titres et la durée lus sur TikTok quand le créateur cherche des séries
(`lireTextes`, `src/lib/radarAnalyse.ts`). Ils complètent un relevé sans légende, jamais l’inverse (`completer`).
La table `apparition` garde l'heure à laquelle le Studio a reçu chaque vidéo pour la première fois (30 jours) et `visite`
la dernière visite du Radar, notée après un relevé lu, à la première ouverture puis au retour après 4 h d'absence. Une vidéo est « nouvelle » si elle est
apparue après la visite précédente.
Ce fichier ne fait partie ni des sauvegardes `.clipclap` ni des préférences exportées.

## Collecteur Apify (vérifié le 18 décembre 2026)

L'acteur privé `clipclap-radar-v04` tourne à 2 h 54, 6 h 54… (UTC, toutes les 4 h) avec l'entrée de sa planification
du même nom : `profiles`, les deux clés `radar-…`, l'acteur source `laptime/tiktok-profile-scraper` et son build.
Il refuse de tourner si le nombre de chaînes diffère de celui écrit dans son code (65), et plafonne chaque collecte
(`resultsPerPage` 2, `maxTotalChargeUsd` 0,0195, 130 vidéos au plus). Pour changer la liste, modifier ensemble ces
valeurs et l'entrée planifiée, reconstruire, puis lancer un passage : un créneau déjà collecté republie le dernier relevé
sans nouvelle collecte. À 0,15 $ pour 1 000 vidéos et 6 passages par jour, 130 vidéos coûtent environ 3,6 $ par mois,
dans le crédit gratuit d'Apify. N'ajouter une langue hors FR, ES, PT, EN, un pays visé ou plus de 100 chaînes
qu'après la publication d'un Studio qui les accepte : une version plus ancienne refuse tout le relevé.

Constaté le 27 décembre 2026 : ses lignes n’ont ni `legende`, ni `accroche`, ni `duree`, ni `commentaires`. Les fournir éviterait d’ouvrir TikTok depuis le Studio.

## Accroche : ce que le collecteur doit fournir

Le Studio ne lit pas lui-même les sous-titres des 300 vidéos : ce serait une lecture périodique des pages, écartée par
[Radar V0](../radar-v0.md). Le collecteur peut remplir `accroche` s'il dispose déjà des sous-titres de la vidéo
(piste automatique ou du créateur, dans la langue de la vidéo). Prendre la première réplique non vide après 0 s,
prolongée jusqu'à la fin de sa phrase sans dépasser 280 caractères, sans horodatage ni balise. Laisser le champ absent
plutôt que d'y mettre la légende, une traduction ou une transcription incertaine. Le Studio affiche l'original avec sa
langue, puis la traduction française après la lecture ChatGPT. Une vidéo déjà lue est relue une fois quand son accroche arrive.

## Miniatures

Vérifié le 17 décembre 2026 depuis un Mac en France : l’oEmbed officiel de TikTok ne renvoie ni `thumbnail_url`
ni `title` pour une vidéo publique. Une miniature devra venir du collecteur. Ses liens d’images expirent : le Studio
devra la télécharger et la garder en cache local avec une durée bornée (R03), ce qui ajoute un accès réseau à signaler.
