# R02 · Qualifier chaque source avant de choisir un collecteur

**Contexte.** [lireTikTok](../../../scripts/acp/tiktok.mjs) tente de récupérer une vidéo et ses sous-titres.
L’appeler pour chaque compteur chargerait des médias inutilement. Ce parcours ne démontre ni l’énumération
des publications d’un tiers ni la disponibilité des statistiques. Séparer ces capacités.

| Voie examinée le 16 décembre 2026 | Décision et limite |
| --- | --- |
| Saisie ou fichier fourni | Référence hors ligne. Exiger auteur, ID vidéo, dates de publication et de mesure, vues. Pas de découverte implicite. |
| [Display API](https://developers.tiktok.com/docs/en/display-api-get-started) | L’utilisateur autorise video.list. À étudier pour ses propres résultats, insuffisant pour les autres comptes. |
| [Research API](https://developers.tiktok.com/docs/en/research-api-faq/) | Écarter pour ce projet de créateur. Jusqu’à 48 h pour indexer et 10 jours pour actualiser les statistiques. |
| [Contenu commercial](https://developers.tiktok.com/docs/en/commercial-content-api-query-commercial-content) | Périmètre commercial, ne représente pas les publications organiques de la niche. |
| Pages publiques ou prestataire | Candidats à instruire, aucune autorisation présumée. Vérifier conditions applicables, droits de conservation, quotas, destinataires et prix avant essai. Aucun contournement de refus. |

**Décision.** Un adaptateur déclare séparément profil, recherche, compteurs, commentaires et médias.
Il rend des pages bornées, curseur, heure des données, provenance et erreurs typées. Le [schéma vidéo officiel](https://developers.tiktok.com/docs/en/tiktok-api-v2-video-object)
distingue vues, likes, commentaires et partages. Garder les republications absentes sans champ distinct documenté.
Aucun abonnement ni secret distribué dans l’application. Toute offre nécessitant un serveur sort de cette version.

**Essai proposé.** Après R01, constituer manuellement une référence de 40 liens autorisés, dix par langue,
sur plusieurs comptes dont @fruitstoryone si accessible. Distinguer recherche libre et lecture de liens connus.
Sur 48 h, comparer aux relevés manuels horodatés à 0, 1, 6, 24 et 48 h. Consigner par langue la fraction retrouvée,
les champs manquants, les décalages de compteurs, les refus, le coût et le retard de détection des nouveaux posts.

**Sortie.** Pour tester la veille, viser au moins 9 liens lisibles sur 10 par langue, identité et date exactes
pour chaque ligne retenue, et un retard médian de détection inférieur à 60 min sur au moins 10 nouveautés.
Prolonger si l’échantillon manque. Publier les dénominateurs. Une lecture réussie ne valide pas la recherche.
Si fraîcheur ou permissions manquent, garder uniquement les capacités prouvées et la saisie manuelle.
