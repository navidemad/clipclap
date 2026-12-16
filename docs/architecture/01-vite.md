# 01 · Construire l’interface avec Vite

**Contexte.** WXT fournit les pages, les alias TypeScript, un environnement Chrome pour Vitest et le dossier
embarqué par electron-builder. Supprimer le manifeste seul laisserait ces dépendances dans la CI.

**Décision.** Conserver Svelte 5, Tailwind, Vite 8 en dépendance directe et `Bun.build` pour main et preload.
Reprendre la séparation des processus de [vite-electron-builder](https://github.com/cawa-93/vite-electron-builder).
Garder notre sandbox et notre distribution. Le [modèle Svelte d’electron-vite](https://github.com/alex8088/quick-start/blob/master/packages/create-electron/template/svelte-ts/src/main/index.ts)
désactive la sandbox dans sa configuration de départ. Réévaluer [electron-vite](https://electron-vite.org/guide/) si le rechargement à chaud justifie un nouvel outil.

**Transition.** Porter d’abord les scénarios de `test/chromium` vers Playwright Electron et documenter la correspondance,
y compris montage, verrou et incidents d’import. Remplacer `WxtVitest` par un double explicite.
Construire `studio.html` et `kit.html` dans un répertoire commun aux tests, à l’aperçu et au paquet.
Mettre à jour chemins, contrôles de version, CI, consignes et skills avant de retirer WXT et le background.
Préserver `studio://app`, son profil, sa politique de sécurité et provisoirement l’adaptateur Chrome.

**Sortie.** Installation propre sans `.wxt`, développement et aperçu fonctionnels, import et export réels
dans Electron, contrôle des prompts et fichiers Whisper octet par octet. Vérifier les deux pages à 1 180 px.
Retirer les anciens tests seulement après comparaison de leur couverture.

**Repli.** Rétablir ensemble la construction et ses consommateurs. Aucune conversion de données ici.
