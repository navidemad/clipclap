# R03 · Conserver les observations séparément des films

**Contexte.** Un compteur écrasé interdit de recalculer une vitesse. Une veille volumineuse ne doit ni gonfler
les sauvegardes des films ni bloquer leur restauration. Les identifiants externes peuvent dépasser la précision JS.

**Décision.** Base radar.sqlite distincte sous le profil, ouverte uniquement par le moteur sur le modèle de
[Base](../../../desktop/src/moteur/base.ts). Transactions courtes et synchrones, aucun appel réseau en transaction.
Conserver les identifiants externes en texte, les instants UTC en millisecondes et les compteurs entiers validés.
Un inconnu vaut NULL. Refuser dates futures incohérentes, valeurs négatives, arrondies ou hors précision exacte.

| Relation proposée | Identité et invariants |
| --- | --- |
| auteur, alias | Clé interne, identité externe qualifiée par source, historique de pseudo. Pas de fusion par nom affiché. |
| video | Plateforme et ID uniques, auteur, publication, langue estimée, durée, disponibilité, première découverte. |
| mesure | Unique par vidéo, source et instant observé. Garder aussi instant de réception, compteurs et qualité. Index dans cet ordre. |
| serie, episode | Une affectation active par vidéo, saison, rang, type, preuve et correction manuelle. |
| calcul | Version, horizon, cohorte, mesures utilisées et résultat. Invalider sur correction de source ou exclusion. |
| suivi, favori, alerte | Choix locaux séparés du cache. Dédupliquer les alertes par cible, règle et fenêtre. |

**Coût et cycle de vie.** À 100 vidéos toutes les 30 min pendant 30 jours, plafond théorique de 144 000 mesures.
Mesurer octets et temps de requête sur ce volume. Proposer 30 jours de détails, 180 jours de jalons 6/24/48 h,
7 jours de miniatures si permis, puis purge par lots. Conserver les choix jusqu’au retrait, sous réserve de R01.
Une collision avec des valeurs différentes reste en anomalie jusqu’à résolution. Ne pas additionner deux sources.

**Repli.** Versionner les migrations, tester arrêt à mi-écriture, disque plein et redémarrage. Si ouverture impossible,
désactiver le Radar seul. Exclure veille et périmètre privé des [archives de films](../../../src/lib/studioArchive.ts).
Prévenir que les favoris restent locaux. Tester effacement complet puis réactivation soumise à R01 sur profil neuf.
