# 08 · Rendre l’activité accessible depuis Mac et Windows

**Contexte.** Le travail continue fenêtre fermée. Il faut un accès explicite aux commandes,
y compris quand les notifications sont refusées.

**Décision.** Compléter le moyen de réouverture de 06 avec `Tray`, le Dock ou la barre des tâches,
la progression native et une notification de fin ou d’intervention requise.
Proposer de rouvrir le bon film, mettre en pause et quitter. Afficher l’état du stockage, des outils
et des tâches bloquées. Distinguer les caches reconstruisibles des originaux avant tout nettoyage.

Associer `.studio` et `.studio-local` au paquet. Acheminer les ouvertures au démarrage et celles reçues
par une instance déjà active vers le même parcours d’import validé. Prévisualiser avant restauration.
Un double-clic ne déclenche ni exécution d’un fichier, ni écrasement, ni génération.

**Sortie.** Sur les paquets Mac et Windows, ouvrir depuis le système à froid puis à chaud,
refuser une archive invalide et vérifier qu’une seule instance traite la demande.
Tester la réouverture sans notification, la progression, les raccourcis et la sortie sans processus résiduel.
Contrôler le Kit et les écrans en français au format minimal du Studio.

**Repli.** Désactiver séparément l’association ou les notifications. Maintenir import manuel et réouverture de la fenêtre.
