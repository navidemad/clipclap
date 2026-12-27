<script lang="ts">
import type { Snippet } from 'svelte';
import Affiche from './Affiche.svelte';
import type { Version } from './versions';

// Colonne de gauche : toutes les versions en vignettes. Un clic montre la version en grand, sans rien retenir.
let {
  titre = 'Versions',
  versions,
  choisie,
  busy,
  onchoisir,
  children,
}: { titre?: string; versions: Version[]; choisie: string; busy?: string; onchoisir: (cle: string) => void; children?: Snippet } = $props();
const id = $props.id();
</script>

<section aria-labelledby={id} class="grid content-start gap-bloc">
  <h3 {id} class="text-sm font-semibold">{titre}</h3>
  <div class="grid grid-cols-2 gap-bloc" role="group" aria-labelledby={id}>
    {#each versions as v (v.cle)}
      {const active = $derived(v.cle === choisie)}
      <button type="button" class="grid min-w-0 content-start gap-1 rounded-md text-left text-xs disabled:cursor-not-allowed" aria-pressed={active} disabled={!!busy} title={busy} onclick={() => onchoisir(v.cle)}>
        <span class="block aspect-[9/16] w-full overflow-hidden rounded-md {active ? 'ring-2 ring-link ring-offset-2 ring-offset-app' : ''}"><Affiche fond={v.fond} titre={v.titre} /></span>
        <span class="mt-1 truncate font-semibold">{active ? '✓ ' : ''}{v.nom}</span>
        {#if v.etat}<span class="text-fg-muted">{v.etat}</span>{/if}
      </button>
    {/each}
  </div>
  {@render children?.()}
</section>
