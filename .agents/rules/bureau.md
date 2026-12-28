---
paths:
  - "desktop/src/**"
  - "src/lib/platform/**"
  - "test/{desktop,pont,pont-acces}.test.js"
---

# Coquille Electron et pont (vérifié le 16 décembre 2026)

L’application `desktop/` (Electron 46.0.0-beta.7 épinglé) sert le build Vite sous l'origine fixe `studio://app`, sur la session
par défaut : IndexedDB, réglages et verrou survivent à un changement du dossier servi. Le schéma est déclaré
`standard` et `secure` avant `ready`, sinon `navigator.locks`, le cache de Whisper et les API sécurisées manquent.
- Pour Node, l'origine d'une URL `studio://…` vaut `null` : comparer protocole et hôte (`estStudio`), jamais `.origin`.
- La CSP de la coquille doit garder `blob:` et `data:` dans `connect-src` (fichiers envoyés, médias reçus de la liaison) et
  `'wasm-unsafe-eval'` (Whisper). `test:electron` échoue si l'un manque.
- Hors paquet, `bun run app` utilise le profil « ClipClap (développement) », distinct de l’app installée :
  les deux s’ouvrent en même temps sans partager verrou ni projets. `STUDIO_DONNEES` choisit un autre dossier.
- `bun run app:dev` (vérifié le 28 décembre 2026 sur Mac) : `STUDIO_VITE` ne porte qu’un port, lu par `portVite`, jamais dans un paquet.
  `relayerVite` (`main.ts`) relaie environ 520 modules par chargement, en 0,6 à 6 s selon la charge de la machine.
  `cspVite` n’ouvre la WebSocket qu’au studio et au Kit. La donner à `atelier.html` rechargerait une production en cours.
  Garder le plugin `apercu-studio` dans la liste même coupé : son nom entre dans l’empreinte du cache de Vite, partagé avec `bun run dev`.
  `performance.getEntriesByType('resource')` reste vide sous `studio://` : compter les modules avec `requestfinished` de Playwright.
- Le choix du dossier de sortie reste dans `sortie.json` côté bureau. La page conserve un identifiant révocable.
  Seul le dossier en cours s’écrit. Depuis le 28 décembre 2026, les précédents restent dans `anciens` et servent à relire les fichiers du registre
  (`Dossiers.lisibles`, `Telechargements.retrouver`) : avant, changer de dossier rendait leurs MP4 illisibles pour toujours.
  Un ancien `__outDir` demande une nouvelle sélection. Les archives n’exportent aucune autorisation.
  Vérifié en décembre 2026, une écriture partielle exige de reprendre au nombre d’octets réellement écrits.
- La page ne transmet jamais un chemin absolu ni un programme : la coquille choisit les dossiers et refuse les appels
  qui ne viennent pas du cadre principal de sa fenêtre.
- Déclarer toute commande de `window.studio` dans `src/lib/platform/contrat.ts`, valider ses arguments côté bureau et tester le refus.
  Elle s’écrit dans le contrat, `preload.ts` et `pont.ts`, plus la liste `commandes` si la page de production s’en sert.
  `test/pont-acces.test.js` compare ce que chaque preload appelle à ce que le pont accepte. Pas de table commune des canaux
  (décidé le 24 décembre 2026) : les 69 canaux concordaient, et l’essai trouve un oubli sans déplacer cette frontière.
- Vérifié le 23 décembre 2026, un arrêt brutal pendant un montage laisse un dossier `rendu-XXXXXX` dans les données (87 Mo pour
  60 s de film). `Montages` les retire à sa construction, dans le processus principal et sous le verrou d'instance. Ne pas déplacer
  ce nettoyage dans `processus.ts` : le moteur peut redémarrer seul pendant un rendu. Le motif et sa création restent dans `travail.ts`.
