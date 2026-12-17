# R04 · Planifier les relevés dans le moteur

**Contexte.** Un minuteur par fenêtre multiplie les requêtes. Après une veille, le delta nocturne ne décrit
pas la dernière heure. La production d’un film doit garder la priorité sur la veille.

**Décision.** Une seule file de relevés dans le moteur, indépendante de la [file de production](../../../desktop/src/moteur/file.ts).
Activation explicite par source qualifiée. Une tâche porte source, cible, échéance UTC, révision R01 et tentative.
Le moteur réserve une tâche par clé et créneau, borne la réponse et vérifie la révision avant écriture atomique.
Les opérations de lecture interrompues redeviennent éligibles après expiration du bail. Vérifier la facturation
avant toute répétition payante. Reprendre au dernier curseur validé. Arrêter à la sortie réelle de l’application.

**Budget proposé.** D’abord une requête à la fois, sans dépasser les limites du fournisseur. Pour les vidéos
sélectionnées, viser 30 min jusqu’à 6 h, 2 h jusqu’à 24 h puis 6 h jusqu’à 48 h. Prioriser les jalons R08.
Vingt comptes consultés chaque heure et cinquante vidéos toutes les demi-heures représentent jusqu’à
480 + 2 400 lectures par jour sans regroupement, hors pagination, recherche et reprises. Mesurer les appels
facturés par lot et le prix par résultat. Sans budget accepté, plafond payant nul. Espacer avant de dépasser.

**Incidents.** Sur limitation, respecter le délai annoncé, sinon différer avec délai croissant et aléatoire.
Limiter les reprises transitoires à deux. Sur refus, authentification exigée ou format inconnu, suspendre la source.
Une vidéo indisponible quitte le classement courant. Une panne collective ne transforme pas les compteurs en zéros.
Au réveil, abandonner les créneaux expirés et étaler une seule actualisation par cible. Signaler les trous.

**Preuve et repli.** Horloge simulée, deux fenêtres, interruption entre réponse et écriture, quota épuisé,
veille de huit heures et fermeture pendant une production. Vérifier absence de doublons, de rafale et de requête
après désactivation. Garder la consultation du dernier état daté et l’import manuel.
