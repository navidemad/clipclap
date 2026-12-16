# 04 · Conserver les métadonnées dans SQLite et les médias sur disque

**Contexte.** IndexedDB associe média et avancement dans une transaction. Avec des fichiers séparés,
un arrêt peut laisser un clip sans référence ou une scène annoncée prête sans clip.

**Décision.** Le moteur gère les projets par identifiant stable, les versions de schéma, les prises et les références.
Séparer originaux internes, caches reconstruisibles et exports choisis par le créateur. Écrire chaque nouveau média
dans un temporaire du même volume, vérifier taille et empreinte, synchroniser puis renommer vers un nom immuable.
Valider ensuite la référence et l’avancement dans la même transaction SQLite. Réconcilier les orphelins au redémarrage
avant tout nettoyage. Garder la prise précédente jusqu’à validation. Servir les aperçus par identifiant avec lecture partielle.

**Migration locale.** S’appuyer sur [le stockage actuel](../../src/lib/db.ts) et [la restauration](../../src/lib/studioTransfer.ts).
Le format de transfert [portable](../../src/lib/studioArchive.ts) retire les identifiants de demande.
L’utiliser seul pour la migration locale ferait perdre la récupération des résultats.

1. Bloquer les mutations, terminer les écritures, reprendre une éventuelle restauration des réglages et vérifier l’espace libre. Lire `pkgs`, `state` et `media`
   depuis la page sous `studio://app`. Préserver les réglages, brouillons, noms, variantes, mix et demandes en attente.
2. Copier par blocs vers une destination provisoire avec journal de reprise. Comparer inventaire, empreintes et liens.
   Redemander le dossier de sortie si son autorisation ne peut être transférée.
3. Basculer par un marqueur transactionnel unique. Le moteur devient le seul auteur. Conserver l’ancienne base intacte.
   Toute génération après la bascule passe par le registre des tentatives de 03, même si Svelte orchestre encore les étapes.

**Portabilité.** Une migration locale conserve les identifiants de récupération. Un import externe les neutralise.
Tester les formats historiques `.studio` et `.studio-local` dans les deux sens, y compris les refus de fichiers tronqués,
la restauration complète dans un studio vide et la restauration d’un film en copie.

**Sortie et repli.** Simuler manque de place, interruption à chaque étape et double démarrage.
Comparer les deux films homonymes, leurs médias et les tâches incertaines. Avant bascule, reprendre ou revenir à IndexedDB.
Après bascule, garder les nouvelles écritures, exporter et vérifier une restauration sur profil isolé avant tout retour.
Une ancienne base devenue obsolète ne doit jamais reprendre la main silencieusement.
