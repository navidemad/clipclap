<script lang="ts">
import type { Component } from 'svelte';

// Une moitié de « ce qui part, ce qui reste » : un titre avec son pictogramme, puis quelques lignes à lire d’un coup d’œil.
let { titre, Icone, lignes }: { titre: string; Icone: Component; lignes: readonly string[] } = $props();
const id = $props.id();
</script>

<div class="grid content-start gap-controle text-sm">
  <h3 {id} class="flex items-center gap-2 font-semibold"><Icone size={16} class="shrink-0 text-link" aria-hidden="true" />{titre}</h3>
  <ul aria-labelledby={id} class="grid list-disc gap-1 pl-5 text-fg-muted">
    {#each lignes as ligne (ligne)}<li>{ligne}</li>{/each}
  </ul>
</div>
