# Migration entre installations

Vérifié en décembre 2026 dans Chromium avec deux identifiants d’extension distincts.

- Un média IndexedDB peut être un `File`. Sa conversion en tranche de `Blob` conserve les octets mais perd le nom et la date. Les conserver dans l’index de la sauvegarde et les rétablir à la lecture.
- Le test de migration de `test/parcours/import.mjs` supprime l’archive avant la reprise des réglages. Garder cette étape pour détecter les références au fichier source et comparer les données des deux profils après redémarrage.
- Lors d’un ajout à `window.studio.stockage`, vérifier si la clé doit rejoindre `preferences` dans `src/lib/studioArchive.ts`. Les identifiants de téléchargement, onglets et autorisations de dossier restent propres au profil.
