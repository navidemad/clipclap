# R14 · Évaluer les recommandations et les propres publications

**Contexte.** Optimiser un score sur les vidéos déjà virales crée une illusion de prédiction. Les choix du créateur,
le créneau de publication et la taille de son audience empêchent d’attribuer causalement un résultat au Radar.

**Décision.** Avant essai, figer version, cohortes, seuils et métriques. Séparer trois évaluations locales.

1. **Vidéos.** Chaque jour à heure fixe pendant quatre semaines, figer les candidats de moins de 24 h comparables.
   Comparer les cinq premiers de R05 aux cinq premiers par vues et par vitesse seule sur le même ensemble.
   Succès si le gain de vues dans les 24 h suivantes atteint le premier décile de sa cohorte de départ.
   Mesurer la proportion de succès parmi les cinq, le délai de détection et la part du corpus sans score.
2. **Séries.** Figer la sélection au cinquième épisode mesuré à 24 h. Comparer R08 au tri par vues du pilote.
   Suivre sur 30 jours la sortie des épisodes 6 à 10 et leur médiane à 24 h rapportée à celle des cinq premiers.
   Distinguer absence de suite, épisode trop jeune et collecte manquante. Rapporter séparément les arrêts
   avant cinq épisodes pour rendre visible le biais de sélection. Ne pas traiter une absence de mesure comme zéro.
3. **Mes publications.** Lier manuellement un film à sa publication confirmée, par saisie ou accès autorisé.
   Comparer à 6/24/48 h aux films antérieurs de même format et langue. Montrer séries poursuivies, temps de production
   et coût saisi par épisode. Choisir explicitement toute modification de pondération. Aucune publication automatique.

**Critère de choix.** Réserver les deux dernières semaines à la validation sans retoucher les seuils. Dédupliquer
les apparitions répétées, journaliser les écarts par langue et les cas indécidables. Exiger au moins dix journées
avec cinq choix évaluables par méthode et 80 % de suivi. Viser cinq points de précision de plus que le meilleur
tri simple. Sinon prolonger si données insuffisantes ou conserver le tri simple. Pour les séries, attendre 20 saisons
comparables et la fin du suivi avant de privilégier le score. Publier effectifs et dispersion, sans promesse de gain.

**Qualification et repli.** Rejouer les cas limites de chaque ADR avec horloge et collecteurs simulés, sans quota.
Vérifier sur profils jetables Mac et Windows le parcours exclusion → collecte → série corrigée → brouillon →
pilote → restauration. Couper séparément collecte, IA et scores en conservant les projets. Les essais réels de R02
restent distincts des tests automatisés et demandent des sources admissibles.
