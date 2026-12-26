# Radar V0 · Essai local du 16 décembre 2026

**Décision.** Retenir une sélection assistée de liens et le contrôle des profils. Reporter la veille automatique
des comptes tiers. Aucun flux évalué ne réunit découverte, attribution, compteurs et fraîcheur.
Ce résultat concerne les voies testées depuis un Mac en France, sans compte TikTok ni service payant.
Il ne constitue pas un inventaire de tous les fournisseurs. Aucun traitement périodique installé.

## Protocole et résultats

1. Confirmer les exclusions dans un fichier privé avant toute cible. Utiliser uniquement des liens explicites.
   Écarter les résultats hors périmètre avant sélection. Conserver le corpus et les réponses synthétisées hors Git.
2. Partir d’un profil de référence de fiction en épisodes. En navigation anonyme, l’en-tête est visible,
   puis un défi empêche de valider la liste des vidéos. Arrêt sans résoudre le défi.
   Sur un lien vidéo connu ouvert séparément, la page présente les interactions. Un contrôle ponctuel
   du document reçu avec [donnees](../../scripts/acp/tiktok.mjs) retrouve auteur, ID, date, vues, likes,
   commentaires, partages et favoris. Ni mesure de fréquence ni preuve de précision des compteurs.
3. Rechercher des légendes de feuilletons de fruits dans un index web public (TikWM via moteur de recherche).
   Exemples de requêtes par langue, « histoire de fruits partie », « frutinovelas parte », « novela das frutas »
   et « fruitdrama fruitstory part ». Retenir dix ID distincts par langue estimée, référence incluse.
   Échantillon de convenance, sans contrôle audio ni garantie de récence. Des épisodes d’un même auteur
   restent utiles pour tester l’attribution. Ne pas traiter la date d’indexation comme heure de mesure.
4. De 20 h 51 min 14 à 20 h 52 min 43 UTC, interroger depuis Node le service oEmbed officiel, en série,
   une seconde de pause entre réponses, sans répéter les erreurs. Une requête par profil distinct et par vidéo,
   76 au total dans ce lot, hors essais exploratoires. Encoder le lien canonique dans le paramètre url de
   https://www.tiktok.com/oembed et refuser les redirections. N’exécuter aucun HTML renvoyé.
   Comparer le type et l’URL auteur pour le profil, le type et l’ID texte pour la vidéo. Relever les clés reçues.

| Langue probable | Profils concordants | ID vidéo concordants | Vidéos avec auteur, date et vues via oEmbed |
| --- | ---: | ---: | ---: |
| Français | 9/9 | 10/10 | 0/10 |
| Espagnol | 10/10 | 10/10 | 0/10 |
| Portugais | 10/10 | 10/10 | 0/10 |
| Anglais | 6/7 | 10/10 | 0/10 |
| Total | 35/36 | 40/40 | 0/40 |

Le profil en échec reçoit HTTP 400. Son ID vidéo revient malgré tout dans une réponse HTTP 200.
Le résultat vidéo contient des dimensions, des renseignements sur le fournisseur, un code d’intégration,
un type et un identifiant. Aucune des 40 réponses ne fournit l’auteur, la date ou les compteurs.
Un ID concordant ne confirme donc ni la disponibilité du film ni le lien avec un compte admissible.
Le [profil intégré](https://developers.tiktok.com/docs/en/embed-creator-profiles) ne fournit aucune liste structurée
de publications dans ces réponses. Le [lecteur](https://developers.tiktok.com/docs/en/embed-player) sert au visionnage.

## Pourquoi arrêter avant les relevés à 1, 6, 24 et 48 heures

Les [conditions européennes de TikTok](https://www.tiktok.com/legal/page/eea/terms-of-service/fr) limitent
l’extraction automatisée aux solutions fournies ou approuvées par écrit par TikTok. Aucune autorisation
supplémentaire établie pour ce projet. Écarter la lecture périodique du HTML, même si un lien connu fonctionne.
La [requête vidéo de la Display API](https://developers.tiktok.com/docs/en/tiktok-api-v2-video-query) vise les
publications de l’utilisateur autorisé. Les [outils de recherche](https://developers.tiktok.com/docs/en/research-api-faq/)
ne répondent pas au cas d’un créateur cherchant des tendances récentes.

Le seuil de neuf observations exploitables sur dix par langue échoue dès le premier passage oEmbed.
Aucun délai de détection, gain horaire, taux de republication ou classement viral validé.
Reprendre le protocole temporel uniquement avec une source autorisée fournissant les champs manquants.
Comparer alors aux relevés manuels à heure connue et mesurer le retard sur au moins dix nouvelles publications.
**Exception du 27 décembre 2026.** Le collecteur n’envoie que des compteurs : sur un profil réel, 0 légende pour 202 vidéos, donc aucune série visible.
« Chercher des séries » lit à la demande la page de 80 vidéos au plus, une seule fois chacune, et s’arrête après six refus d’affilée. Aucune lecture
périodique ni en arrière-plan. À retirer le jour où le collecteur fournit légende et sous-titres : le relevé l’emporte déjà sur ces textes.

À court terme, accepter des observations saisies ou fournies par les créateurs et présenter les liens incertains
à confirmer avant classement. Ne pas convertir des nombres abrégés ou des extraits de recherche en mesures exactes.
