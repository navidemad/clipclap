# Le garage de Tino : Viré

Vrai film de ClipClap, réduit pour les essais : 9 scènes, 75 s, 4 personnages. **Images, voix et vidéos sont produites par IA.**

- `scenario.html`, `film.json` : scénario et prompts Happy Wan, tels que l’app les a enregistrés. Les dates `at` gardent les prompts
  à jour : ils se comparent à l’heure de réception de chaque image.
- `images/` : planches, images de départ et miniature, en WebP de 540 pixels de large.
- `videos/scene-1.mp4` : vraie prise Happy Wan, réencodée en 480p.
- `videos/scene-2.mp4` à `scene-9.mp4` : image de départ animée par un zoom, avec la voix de synthèse de `voix-fr.mp3`.
  Elles ont la bonne durée, mais ne disent pas les répliques.

`film-tino.mjs` en fait un fichier `.studio`. La vidéo TikTok d’origine n’est pas dans le dépôt.
