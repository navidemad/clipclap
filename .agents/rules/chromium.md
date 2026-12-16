# Essais hors ligne dans Electron

Les tests de `test/parcours` lancent le binaire du dépôt avec un profil et un répertoire de téléchargement
jetables, un faux dossier d’outils, le proxy désactivé et les résolutions réseau bloquées avant le démarrage.
Utiliser les réponses simulées de la liaison pour TikTok et les agents, sans ouvrir de compte ni de terminal.
Les profils et les agents installés sur la machine ne doivent jamais servir aux tests.
Les règles Playwright de la page seules ne couvrent ni la première navigation d’une autre fenêtre ni les
appels des processus Node. Garder les contrôles sur les appels reçus et les fichiers écrits.
