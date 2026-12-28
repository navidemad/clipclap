<script lang="ts">
// Gabarit du studio pendant l'ouverture des projets : la fenêtre montre déjà le bandeau et la page,
// plutôt qu'un fond vide. Purement décoratif : `ProjectStatus` annonce l'ouverture aux lecteurs d'écran.
import Brand from './Brand.svelte';

let { part }: { part: 'header' | 'main' } = $props();
</script>

{#snippet bar(cls: string)}
  <span class="skeleton block rounded-sm bg-fg/10 {cls}"></span>
{/snippet}

{#if part === 'header'}
  <!-- Mêmes trois lignes que le bandeau d’un film : la page ne descend pas à l’ouverture. -->
  <div aria-hidden="true">
    <div class="flex h-11 items-center px-page"><Brand size={30}/></div>
    <div class="flex h-11 items-center gap-4 border-t border-border-subtle bg-card px-page">
      {#each [0, 1, 2, 3, 4] as i (i)}{@render bar('h-4 w-28')}{/each}
    </div>
    <div class="flex h-11 items-center gap-4 border-t border-border-subtle bg-partie px-page">
      {#each [0, 1, 2] as i (i)}{@render bar('h-4 w-20')}{/each}
    </div>
  </div>
{:else}
  <div aria-hidden="true" class="grid gap-cartes">
    <div class="grid grid-cols-[minmax(0,1fr)_var(--panneau-large)] overflow-hidden rounded-card border border-border-subtle bg-card">
      <div class="grid content-start gap-4 p-8">
        {@render bar('h-7 w-2/3')}
        {@render bar('h-3.5 w-5/6')}
        {@render bar('h-3.5 w-1/2')}
        {@render bar('mt-4 h-11 w-full rounded-control')}
        {@render bar('h-32 w-full rounded-card')}
      </div>
      {@render bar('h-full min-h-80 rounded-none')}
    </div>
    <div class="grid grid-cols-2 gap-cartes">
      {#each [0, 1] as i (i)}
        <div class="grid gap-3 rounded-card border border-border-subtle bg-card p-cartes">
          {@render bar('h-4 w-1/3')}
          {@render bar('h-3 w-5/6')}
          {@render bar('h-3 w-2/3')}
        </div>
      {/each}
    </div>
  </div>
{/if}
