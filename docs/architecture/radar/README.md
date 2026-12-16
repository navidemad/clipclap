# Radar TikTok et création de séries

**Statut commun aux ADR R01 à R08 · Propositions du 16 décembre 2026.** Aucune collecte ni fonctionnalité activée.
Chaque fiche peut être acceptée, amendée ou abandonnée séparément. Les seuils sont des hypothèses de départ.
Pour adopter une décision, joindre le résultat de son essai, la version de la règle et ses limites à la fiche.

**Scénario cible.** Une histoire de fruits humanoïdes en portugais démarre. Au deuxième épisode, le créateur
voit combien de vues elle gagne, retrouve le premier volet et décide de la suivre. Au cinquième, il compare
sa progression à celle de séries francophones, étudie les ressorts narratifs et prépare dix épisodes originaux.
Il ne finance que le pilote avant de décider de poursuivre. Une vidéo isolée reste adaptable directement.

| Étape | Décision | Question à trancher avant de poursuivre |
| --- | --- | --- |
| V0 | [R01 · Exclusions privées](01-exclusions.md) | Peut-on garantir le périmètre avant la première requête ciblée ? |
| V0 | [R02 · Sources et faisabilité](02-sources.md) | Quelles données peut-on légitimement obtenir, à quelle fraîcheur et à quel coût ? |
| V0 | [R03 · Historique local](03-historique.md) | Peut-on reproduire une mesure sans toucher aux projets ? |
| V1 | [R04 · Collecte et reprise](04-collecte.md) | Que fait le moteur après une nuit de veille ou un refus ? |
| V1 | [R05 · Vidéos et pépites](05-videos.md) | Qui accélère vraiment et avec quelle confiance ? |
| V1 | [R06 · Consultation et alertes](06-consultation.md) | Quel choix peut-on faire en moins d’une minute ? |
| V2 | [R07 · Identification des séries](07-episodes.md) | Quels épisodes racontent la même histoire ? |
| V2 | [R08 · Performance des séries](08-series.md) | Le succès se maintient-il au-delà du premier épisode ? |

## Ordre et limites

Commencer par R01 et R02 avec des données synthétiques. Valider R03 avant de conserver des observations réelles.
Si seule la saisie manuelle passe, livrer une bibliothèque et des séries corrigibles sans promettre de veille.

Conserver la [répartition Electron](../README.md) et le [contrat des projets](../04-donnees.md).
Le flux va des candidats filtrés aux observations, puis aux classements explicables et enfin à une sélection humaine.
Seule cette dernière peut alimenter un brouillon. Une tendance n’ordonne jamais de génération ou de publication.
