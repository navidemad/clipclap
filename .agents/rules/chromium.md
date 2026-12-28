---
paths:
  - "test/electron/**"
  - "test/parcours/**"
  - "desktop/src/fermeture.ts"
---

# Essais hors ligne dans Electron

Les tests de `test/parcours` lancent le binaire du dépôt avec un profil et un répertoire de téléchargement
jetables, un faux dossier d’outils, le proxy désactivé et les résolutions réseau bloquées avant le démarrage.
Utiliser les réponses simulées de la liaison pour TikTok et les agents, sans ouvrir de compte ni de terminal.
Les profils et les agents installés sur la machine ne doivent jamais servir aux tests.
Les règles Playwright de la page seules ne couvrent ni la première navigation d’une autre fenêtre ni les
appels des processus Node. Garder les contrôles sur les appels reçus et les fichiers écrits.

## Interactions système

Une fenêtre masquée peut encore ouvrir un terminal. Garder le double de `shell.openPath`
dans `lancerElectron`. Pour tester le vrai pont de connexion, vérifier avant l’appel que
`shell.openPath.ouvertures` est vide, puis contrôler le script demandé pour chaque agent
(voir `test/parcours/ecrans/comptes.mjs`). Pour isoler le seul écran de reconnexion, intercepter
`studio:comptes:connecter` sur la fenêtre concernée. Simuler aussi toute autre interaction
native qui sortirait du profil de test. Vérifier les fichiers produits dans le dossier jetable.

## Fenêtres et profils

- Les essais restent en arrière-plan par défaut. Réserve `STUDIO_VISIBLE=1` au débogage visible demandé.
  Utilise `lancerElectron` de `test/electron/lancement.mjs` pour tout nouveau parcours. Vérifié le 16 décembre 2026
  sur Mac, le zoom au clavier et les captures fonctionnent même avec une fenêtre masquée et non activable.
  Seuls les tests de réouverture utilisent `reouverture: true` pour vérifier la visibilité native sans prendre le focus.
  La CI Linux garde les fenêtres ordinaires sur l’écran virtuel Xvfb.
  Vérifié le 16 décembre 2026, `open -a` active le paquet sur Mac même sans fenêtre visible. Garder `open -g -a`
  dans le test d’association de fichiers.
- Vérifié le 24 décembre 2026 sur Mac, `window.confirm()` ouvre une boîte native qui affiche aussi la fenêtre masquée,
  et les deux restent visibles même après la réponse de `page.on('dialog')`. Utiliser `repondreConfirmation`
  (`test/electron/lancement.mjs`). `testStudio` échoue si une fenêtre est visible à la fin d’un parcours.
- La fenêtre d’essai a la taille de l’app agrandie sur l’écran de la machine (`occuperEcran`, `desktop/src/ecran.ts`), sans être montrée.
- Vérifié le 28 décembre 2026, Xvfb n’a pas de gestionnaire de fenêtres : `maximize()` n’y fait rien. La CI Linux jugeait une fenêtre
  de 1280 × 1000 et trois parcours y échouaient, verts sur Mac. L’écran virtuel fait maintenant 1920 × 1080 (`ci.yml`, `montage.yml`)
  et `lancement.mjs` y étend la fenêtre. Agrandir l’écran seul ne suffit pas : la fenêtre resterait à 1440 × 1000.
  N’appelle `setViewportSize` que si la règle testée dépend d’une taille, et dis pourquoi : aucun essai ne contrôle une petite fenêtre.
  Compare les positions à `innerWidth` et `innerHeight`,
  jamais à un nombre écrit en dur : un parcours doit passer sur tout écran.
- Vérifié le 16 décembre 2026 sous Windows, si l’attente de « Nouveau projet » échoue avant le retour de
  `lancer`, le `finally` du test ne s’exécute pas. Electron garde le profil verrouillé (`EBUSY`) et le job peut
  durer 35 minutes. Pour les essais du Studio et de la liaison, utiliser `attendreStudio` dans `test/electron/lancement.mjs`.
- `bun run ci` répartit les parcours Electron en trois processus locaux (`STUDIO_PARTIE=k/3`, un test sur trois chacun),
  à côté de la coquille et, sur Mac, du film complet :
  un parcours ne dépend jamais d'un autre ni de leur ordre.

Dans un nouveau worktree, construire le contenu et `desktop/out/main.js` avant tout lancement.
Sinon macOS peut ouvrir une alerte bloquante à chaque essai.

## Essai du moteur (vérifié le 16 décembre 2026)

- Dans le point d’entrée ESM de l’essai, utiliser `void app.whenReady().then(...)`. Avec Electron 46 bêta 4
  sous macOS, `await app.whenReady()` au niveau du module a bloqué le démarrage jusqu’au délai de 40 s.

## Fermeture de l'app (vérifié le 16 décembre 2026)

- Pendant le travail, fermer la fenêtre la masque si elle peut être rouverte. Quitter explicitement
  demande confirmation (`desktop/src/fermeture.ts`). La page enregistre ensuite son journal et ses réglages, 3 s au plus.
- Vérifié le 28 décembre 2026, une saisie enregistrée après un délai se perd si l’app ferme avant. L’enregistrer dans
  `bureau.fermeture.preparer` (`src/lib/bureau.svelte.ts`), comme `garderMiniatures` : quitter le champ ne suffit pas toujours.
- Vérifié le 28 décembre 2026, `page.reload()` coupe les écritures en cours, alors que la fermeture de l’app les attend.
  Pour relire un travail juste après l’avoir modifié, utiliser `relancer` (`test/parcours/commun.mjs`), jamais un délai.
- La CI Linux joue sur un petit écran : la barre latérale y est réduite et n’écrit plus l’étape des films. Chercher le nom du bouton, pas ce
  texte. `page.setViewportSize({ width: 1280, height: 1024 })` reproduit cet échec sur un Mac (vérifié le 28 décembre 2026).
- Au redémarrage avec une vidéo payée en attente, l’app ouvre l’atelier caché en même temps que le studio et lit aussitôt la clé.
  Choisir la fenêtre par son adresse (`attendreStudio`), jamais par `firstWindow()` seul, et poser le faux coffre avant l’app avec
  `-r test/electron/coffre.cjs`. Sans cela, 3 relances sur 45 échouaient sur une machine chargée (vérifié le 28 décembre 2026).
- Vérifié le 28 décembre 2026, `page.waitForFunction` ignore la valeur d’une condition `async` : elle rend la main même sur `false`.
  Utiliser `attendre` (`test/parcours/commun.mjs`).
- Vérifié le 28 décembre 2026, la page de préparation contrôle les comptes dès l’ouverture et réécrit `comptes`. Avec un faux hôte, donner
  les comptes dans `reglages.json` avant le lancement : écrits depuis la page, ils se perdaient 1 fois sur 96 en charge.
- Le redémarrage proposé par la notification de mise à jour attend que plus rien ne soit en cours.
- À la sortie, `will-quit` arrête les hôtes encore ouverts et force au bout de 3 s ceux qui ignorent SIGTERM :
  sinon un hôte et son agent survivent à l'app. L'installation d'une mise à jour passe après.
- Hors paquet, `STUDIO_FERMETURE=attendre|quitter` répond à la confirmation dans les tests.
  Après « Attendre », simuler « Quitter » et fermer via Playwright. Vérifié le 16 décembre 2026,
  `app.exit()` court-circuite `will-quit` et laisse le faux hôte et son agent détachés en vie.

## Parcours et captures

Ajoute chaque parcours dans `test/parcours/ecrans/<écran>.mjs`. Pour le jouer seul, passe ce fichier à `node --test`.
`test/parcours/import.mjs` charge tous les écrans dans le même ordre pour les trois parties de la CI.
Garde les aides propres à un écran dans son fichier et les gestes partagés dans `test/parcours/commun.mjs`.

- Ouverture d’un film (vérifié le 24 décembre 2026) : l’ancien écran reste cliquable pendant la relecture, et un clic donné trop
  tôt est perdu sur une machine lente. Après un clic sur un projet, attendre ce que seul le film relu affiche : son titre, un compteur,
  ou passer d’abord par « Nouveau projet » quand c’est le même film. Après une génération, le film est relu deux fois : les
  actions faites pendant ce temps attendent (`exclusive` dans `production.svelte.ts`). Elles restent refusées derrière une autre
  action de l’utilisateur, pour qu’un double clic ne paie pas deux générations. Pour trouver ces courses, ajouter 400 ms dans `loadPackage` (`src/lib/production.svelte.ts`) avant la publication du film, puis rejouer les parcours.
- Lecture d’une vidéo d’essai (vérifié le 24 décembre 2026) : sous charge, un clic Playwright peut rendre la main plus de 2 s après
  avoir agi. Un film de 1,5 s est alors fini avant l’action suivante, et « Pause » a disparu. Mettre `video.loop = true` avant
  de lancer la lecture, plutôt que d’allonger la vidéo ou le délai.
- `MediaRecorder` (vérifié le 24 décembre 2026) : sous charge, un enregistrement de 0,5 s peut ne contenir aucune image. Le WebM fait
  110 octets et `play()` est refusé (`NotSupportedError`). `studioDemo.video` relit donc sa vidéo et recommence si elle est illisible.
- Dialogues (vérifié le 16 décembre 2026) : le snapshot Playwright de `body` inclut le fond
  même sous `showModal()`. Vérifier l’inertie avec `Accessibility.getFullAXTree` avant de capturer
  le dialogue seul. Dans Chromium, Maj+Tab depuis le premier bouton peut quitter le dialogue.
- Tiroir d’activité (vérifié le 16 décembre 2026) : attendre le déplacement à l’écran et la fin du retour.
  Si le tiroir reste ouvert sous Linux, comparer les instantanés de `trace.zip` avant et après `mouseUp`.
  Un geste de 200 px a été interrompu avant le relâchement, avec le style de glissement déjà effacé.
- Menu ancré (vérifié le 28 décembre 2026) : un clic Playwright pouvait se terminer avec le menu « ⋯ » encore ouvert. Le menu
  s’agrandit en s’ouvrant ; jugé trois fois instable, il pousse Playwright à faire défiler la page de force. Le menu garde alors son
  ancienne position une ou deux images, et le clic part à côté. L’app n’est pas en cause. `testStudio` tourne donc en mouvement réduit,
  où seul le fondu reste. Un essai qui vérifie une animation rétablit `reducedMotion: 'no-preference'`.
- Vérifié le 16 décembre 2026, Whisper lit quatre JSON en parallèle. Dans le parcours hors ligne sans
  taille annoncée, alimente les quatre entrées du cache. Un refus réseau peut masquer l’erreur JSON attendue.

## Services hors ligne (vérifié en décembre 2026)

Le double de `fetch` dans Electron et les règles DNS de Chromium ne couvrent pas les processus Bun.
Pour un parcours hors ligne, `lancerElectron` compile `test/electron/services-hors-ligne.mjs` avec le même
point d’entrée de services. Le processus Qwen écoute la fermeture de son entrée standard. En cas d’échec,
`process.exitCode = 1` seul a laissé Electron attendre plus de 30 s. Garder la sortie explicite.
