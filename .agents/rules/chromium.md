# Simuler les sites IA dans Chromium

Vérifié le 14 décembre 2026 avec Playwright et l’extension chargée.

La première navigation de `chrome.tabs.create({ url })` peut échapper à `context.route`.
Lors d’un essai sur une URL locale, le serveur a reçu la requête malgré la règle d’interception.
Avec une adresse de site IA, le test risque donc de contacter le site réel.

Pour tester les scripts de contenu sur des pages simulées, installe les routes avant le lancement
du studio. Dans la page de test du studio, remplace `chrome.tabs.create` par un appel à une
fonction exposée par Playwright. Cette fonction ouvre une page avec `context.newPage()`, appelle
`page.goto(url)` puis renvoie l’onglet trouvé avec `chrome.tabs.query` dans le service worker.

Avec la même URL locale, Playwright a alors intercepté la navigation. Sur les pages simulées
de ChatGPT et de Grok, les vrais scripts de contenu ont pu saisir les messages et joindre les images.

Vérifié le 15 décembre 2026 sur TikTok. Même avec `context.newPage()` puis `goto`, une page réelle
s’est chargée avec `context.route('https://**', …)` posé après l’ouverture du studio. Pour les tests
de source, utiliser `{ offline: true }` dans `testExtension` (résolution bloquée et proxy désactivé),
poser `page.route(/^https:/, …)` sur les deux pages et vérifier le marqueur de la page simulée.
