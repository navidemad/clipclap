# Radar V0.3 — essai isolé

La collecte existante reste l’unique source. Le poste du collecteur garde son jeton hors du dépôt.
Avant chaque ajout, vérifier le forfait gratuit et sa marge, puis le nom et l’accès
`RESTRICTED` du dataset dédié. Un seul processus écrit. Relire le jeu entier avant toute
reprise et ajouter uniquement le résultat de `aAjouter(existantes, collectees, auteurs)`.
La limite de 588 mesures correspond à 49 passages de 12 vidéos. Un relevé contradictoire
ou hors périmètre bloque tout le lot. Comparer les lignes relues avec les lignes attendues.

Le lecteur `lireRadar(lien)` reçoit en mémoire une URL signée de courte durée créée par
`dataset(id).createItemsPublicUrl({expiresInSecs})`. Elle ouvre toutes les lignes à son
porteur jusqu’à expiration. Ne jamais journaliser le lien, le coder en dur ou le joindre
à un rapport. Deux liens ne constituent pas deux comptes révocables séparément.
La lecture ne doit ni lancer un Actor ni exiger une clé du compte.

Pour la qualification Windows, créer un autre dataset restreint exclusivement fictif.
Utiliser quatre auteurs, douze identifiants croissants et deux relevés espacés d’une heure.
La vidéo de rang n gagne n vues (1 à 12). Fournir uniquement le lien signé de cet essai
dans le secret temporaire GitHub Actions `RADAR_V03_FIXTURE_URL`, puis le supprimer après
le passage de la tâche Radar. En local, le même test se lance avec
`node scripts/radar/essai.mjs` et la variable d’environnement `RADAR_FIXTURE_URL`.
Cette qualification ne couvre ni l’interface Electron ni la distribution des liens.
