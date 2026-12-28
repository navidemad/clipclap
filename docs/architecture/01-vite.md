# 01 · Construire l’interface avec Vite

**Contexte.** WXT fournit les pages, les alias TypeScript, un environnement Chrome pour Vitest et le dossier
embarqué par electron-builder. Supprimer le manifeste seul laisserait ces dépendances dans la CI.

**Décision.** Conserver Svelte 5, Tailwind, Vite 8 en dépendance directe et `Bun.build` pour main et preload.
Reprendre la séparation des processus de [vite-electron-builder](https://github.com/cawa-93/vite-electron-builder).
Garder notre sandbox et notre distribution. Le [modèle Svelte d’electron-vite](https://github.com/alex8088/quick-start/blob/master/packages/create-electron/template/svelte-ts/src/main/index.ts)
désactive la sandbox dans sa configuration de départ. Le rechargement à chaud n’a pas demandé [electron-vite](https://electron-vite.org/guide/), voir ci-dessous.

**Rechargement à chaud (28 décembre 2026).** `bun run app:dev` ouvre la vraie app sur les sources, sans build de l’interface.
`scripts/release/vite.mjs` démarre Vite sur un port libre de `127.0.0.1` et la coquille relaie ses fichiers sous `studio://app`,
donc la page garde son origine, son profil, son verrou et le vrai pont. Un composant modifié se remplace sur place. Un module partagé
de `src/lib/` recharge la page. L’atelier et la transcription ne reçoivent aucune retouche : une production finit avec le code
de son départ, et la suivante prend le nouveau. Une retouche de `desktop/src/` demande de relancer la commande.
electron-vite n’apporterait que la relance du processus principal, au prix d’un second système de construction.
Le réévaluer si cette relance devient le frein. `bun run app`, les tests et le paquet utilisent toujours le build.

**Transition.** Porter d’abord les scénarios de `test/chromium` vers Playwright Electron et documenter la correspondance,
y compris montage, verrou et incidents d’import. Remplacer `WxtVitest` par un double explicite.
Construire `studio.html` et `kit.html` dans un répertoire commun aux tests, à l’aperçu et au paquet.
Mettre à jour chemins, contrôles de version, CI, consignes et skills avant de retirer WXT et le background.
Préserver `studio://app`, son profil, sa politique de sécurité et provisoirement l’adaptateur Chrome.

**Sortie.** Installation propre sans `.wxt`, développement et aperçu fonctionnels, import et export réels
dans Electron, contrôle des prompts et fichiers Whisper octet par octet. Vérifier les deux pages à 1 180 px.
Retirer les anciens tests seulement après comparaison de leur couverture.

**Repli.** Rétablir ensemble la construction et ses consommateurs. Aucune conversion de données ici.

**Réglages vérifiés le 28 décembre 2026 (Vite 8.4.6).**
- Garder l’alias `@` : avec `resolve.tsconfigPaths`, le build ne résout plus les imports `@/…` écrits dans les fichiers `.svelte`.
- Dans `server.watch.ignored`, écrire des chemins absolus. `**/.claude/**` exclut tout le dépôt quand le serveur part d’un worktree.
- Pas de `svelte.config.js` : le JS et le CSS construits sont identiques sans `vitePreprocess`, car aucun composant n’utilise `<style lang>`.

## Correspondance des parcours

| Ancien test dans Chromium | Contrôle dans le Studio |
| --- | --- |
| `extension.mjs`, service worker et profil éphémère | `test/parcours/app.mjs`, binaire Electron du dépôt, un profil et un répertoire de sortie par test, résolution réseau bloquée |
| `import.mjs`, import, erreurs, conservation, ACP simulé, Whisper, TikTok, réglages | Mêmes scénarios dans `test/parcours/ecrans/`, chargés par `test/parcours/import.mjs` et répartis par `STUDIO_PARTIE` |
| Deux onglets, verrou et Kit | Le Kit sans preload conserve le verrou pendant un rechargement. Sa fermeture permet la reprise du film. Le Kit ne modifie pas le brouillon. |
| Deux identifiants d'extension | Deux processus et profils indépendants, interruption de la copie puis des réglages et reprise sans archive |
| Permissions Grok du manifeste | Absence de pilotage d’onglets, CSP de la page et refus des navigations externes dans `test/electron/studio.mjs` |
| Téléchargements et montage de la version courante | Fichiers réels du pont, contrôles FFmpeg et ffprobe dans `test/parcours/montage.mjs`. Pour rejouer une ancienne extension, garder son banc de test à la même révision. |
