---
paths:
  - "src/**/*.svelte"
  - "src/**/*.svelte.ts"
---

# Svelte 5

- Runes seulement : `$state`, `$derived`, `$props`, `$effect`. Jamais `export let`, `$:`, stores, `on:click`, `<slot>`.
- Vérifié le 27 décembre 2026, Svelte 5.62 déprécie `{@const}`, `use:` et `class:`, et `bun run check` refuse tout avertissement.
  Écrire `{const x = $derived(…)}`, `{@attach …}` (`fromAction` quand le paramètre change en cours de route) et `class={{ nom: condition }}`.
- Vérifié le 27 décembre 2026, TypeScript 7.1 ne lit les `.svelte` que par `contentMappers` (`@sveltejs/ts-content-mapper`),
  déclaré dans `tsconfig.svelte.json`. Ne le mets pas dans `tsconfig.json` : `bun compile` lit ce fichier pour la liaison
  et refuse d’y lancer du code externe (TS18068). Ce mode de `svelte-check` est expérimental : monte les deux paquets ensemble, puis
  sème une faute de type et une prop inconnue dans un composant pour confirmer que `bun run check` les refuse encore.
- `$derived` (ou `$derived.by`) pour toute valeur calculée ; `$effect` en dernier recours, sans écrire d'état qu'un
  `$derived` pourrait donner. Un `$effect` qui pose un écouteur ou un minuteur rend sa fonction de nettoyage.
- Événements en attributs (`onclick={…}`), écouteurs globaux par `<svelte:window>` ou un `$effect` avec nettoyage.
- `{#each}` toujours avec une clé stable (`(j.id)`), jamais l'index si la liste bouge.
  Dans la galerie, la clé est la sortie (`job.out`) : deux scènes avec le même fichier ont la même URL `/media/…`
  dans Electron (vérifié en décembre 2026, le parcours de validation utilise quatre images identiques).
- Jamais un texte écrit par une IA comme clé (titre, levier, réplique) sans dédoublonnage à la lecture : deux clés égales
  arrêtent le rendu, aussi dans l'app installée (`each_key_duplicate`, vérifié le 27 décembre 2026). L'objet lui-même suffit.
- Snippets (`{#snippet}` / `{@render}`) plutôt que des composants pour une répétition locale.
- L'état partagé vit dans des classes `*.svelte.ts` de `src/lib/` (`production`, `draft`, `settings`) ; un composant lit,
  appelle des méthodes, ne réimplémente pas la logique.
- `put` et `commit` copient par `structuredClone`, qui refuse un objet ou un tableau encore lié à l’écran (« could not be cloned »).
  Passe par `$state.snapshot` tout ce qui vient d’un composant, même recopié avec `{ ...x }` : ses tableaux restent liés.
  Un essai qui remplace `$state` par une fonction neutre ne le voit pas (vérifié le 31 décembre 2026).
- Vérifié le 28 décembre 2026, l’événement `scroll` n’arrive qu’à l’image suivante : un texte reçu entre-temps passe avant lui.
  Pour savoir si l’utilisateur a fait défiler une zone, lire sa position dans un `$effect.pre`, avant que le nouveau contenu ne la remplace.
  Dans un essai, retenir l’événement sur `window` en phase de capture (voir `test/parcours/ecrans/histoire.mjs`).
- Vérifié le 28 décembre 2026, `dialog.close()` n’envoie `close` qu’après coup. Un `$effect` qui appelle `showModal()` et lit aussi l’état du
  film rouvre la fenêtre entre les deux : après « Payer », elle restait vide et bloquait l’écran (vu sous Windows). Ouvrir dans un effet
  qui ne lit que la demande, et dans `onclose` ne rien effacer si la fenêtre est ouverte (`ConfirmationMagi.svelte`).
- Si le MCP Svelte est disponible, passe `svelte-autofixer` sur le code Svelte écrit.
