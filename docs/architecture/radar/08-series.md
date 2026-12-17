# R08 · Mesurer la tenue d’une série à âge égal

**Contexte.** Les vues publiques ne donnent ni les spectateurs uniques communs entre deux épisodes ni leur
temps de visionnage. Un rapport de vues ne mesure donc pas la fidélité individuelle. Un cumul favorise les longues saisons.

**Décision.** Utiliser les épisodes principaux validés de R07. Prendre le relevé le plus proche de 24 h à ±1 h,
puis proposer séparément 48 h à ±3 h. Pour une série naissante, aperçu à 6 h ±30 min. Afficher horizon, effectif,
rangs manquants et nombre encore trop jeunes. Jamais de reconstitution depuis un compteur actuel.
Dès deux épisodes consécutifs comparables, afficher leur rapport si le premier est positif, avec mention provisoire.
Pour un score, exiger cinq épisodes mesurés dont les deux premiers et les deux derniers éligibles, et au moins
80 % des rangs du premier au dernier éligible. Sinon afficher les jalons seuls.

**Score candidat.** Calculer les percentiles entre séries de même langue, horizon et tranche de longueur
(5–7, 8–12, 13 et plus), avec au moins 20 séries de cinq auteurs. Sans cohorte suffisante, garder le tableau brut.
Geler un seul instantané par saison à la date de comparaison. Refuser un dénominateur nul.

| Poids | Indicateur pour les vues à l’horizon choisi |
| --- | --- |
| 35 % | Médiane des épisodes, robuste à un pilote exceptionnel |
| 30 % | Médiane des deux derniers divisée par celle des deux premiers |
| 20 % | Médiane des différences de vues entre rangs consécutifs observés, divisée par la médiane de saison |
| 15 % | Premier quartile divisé par la médiane, pour repérer les creux fréquents |

Afficher à part cadence, demandes de suite et écart à l’auteur. Les intégrer pénaliserait les sources dépourvues
de commentaires et compterait deux fois certains signaux. Présenter aussi le cumul courant avec sa propre date.
Signaler le biais des séries terminées en incluant celles qui s’arrêtent tôt dans le bilan R14.

**Preuve et repli.** À 24 h, les suites fictives en milliers [8000, 1000, 300, 100, 80] et [200, 450, 900, 1200, 2100]
donnent des rapports fin/début de 0,02 et 5,08 arrondi. Vérifier qu’un sixième épisode de deux heures ne change rien.
Si le classement est instable, conserver courbe, médiane et rapports avec les effectifs.
