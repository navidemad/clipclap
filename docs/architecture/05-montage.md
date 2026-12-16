# 05 · Produire et contrôler le MP4 dans le Studio

**Contexte.** L’export actuel demande d’installer FFmpeg puis d’exécuter un script. Le Studio connaît déjà
les clips, le mix et le minutage. Il peut piloter le rendu et expliquer ses échecs.

**Décision.** Dériver un plan de montage commun au rendu intégré et aux exports de secours.
Le moteur lance FFmpeg et ffprobe en processus séparés, avec arguments structurés et chemins résolus côté bureau.
Distribuer les binaires par plateforme avec version, provenance, licences vérifiées, index signé et empreintes.
Si le lot des outils ACP change, mettre à jour son empreinte dans la même PR. Permettre une reprise du téléchargement. Détecter les codecs et le filtre `subtitles` avant le rendu.

**Conséquence.** Afficher la progression, permettre l’annulation et ouvrir le résultat depuis le Studio.
Vérifier le fichier temporaire avant remplacement. Conserver le dernier film valide en cas d’échec.
Maintenir les exports `.sh`, `.bat` et SRT autonome, y compris en l’absence de libass.

**Sortie.** Depuis Electron sur Mac et Windows, monter les mêmes clips de test sans FFmpeg système.
Contrôler le MP4 vertical 720 × 1 280 à 30 i/s, les durées, les raccords, les voix par décodage PCM,
la musique et les sous-titres avec et sans libass. Vérifier annulation et disque plein.
Exécuter aussi `bun run test:montage` pour les scripts de secours.

**Repli.** Conserver l’export manuel disponible et ne remplacer aucun binaire ou film valide par un téléchargement incomplet.
