<script lang="ts">
// Gabarit du studio pendant l'ouverture des projets : la fenêtre montre déjà la barre latérale et la page,
// plutôt qu'un fond vide. Purement décoratif : `ProjectStatus` annonce l'ouverture aux lecteurs d'écran.
import Brand from './Brand.svelte';

let { part }: { part: 'sidebar' | 'main' } = $props();
</script>

{#snippet bar(cls: string)}
  <span class="skeleton block rounded-sm bg-fg/10 {cls}"></span>
{/snippet}

{#if part === 'sidebar'}
  <div aria-hidden="true" class="sticky top-0 flex h-screen w-64 shrink-0 flex-col gap-4 border-r border-border-subtle bg-surface px-3 pt-4 pb-3">
    <div class="flex items-center justify-between gap-2 px-1.5">
      <Brand />
      {@render bar('size-9 rounded-control')}
    </div>
    <div class="flex flex-1 flex-col gap-1 border-t border-border-subtle pt-3">
      {@render bar('mx-2 mb-2 h-3 w-24')}
      {#each [0, 1, 2, 3] as i (i)}
        <div class="flex items-center gap-3 px-2 py-2">
          {@render bar('h-10 w-7 shrink-0 rounded-xs')}
          <div class="grid grow gap-1.5">
            {@render bar(i % 2 ? 'h-3 w-3/4' : 'h-3 w-2/3')}
            {@render bar('h-2.5 w-1/3')}
          </div>
        </div>
      {/each}
    </div>
    <div class="flex items-center gap-2 border-t border-border-subtle pt-3">
      {@render bar('h-8 grow rounded-control')}
      {@render bar('size-8 rounded-control')}
      {@render bar('size-8 rounded-control')}
    </div>
  </div>
{:else}
  <div aria-hidden="true" class="grid gap-5">
    <div class="grid grid-cols-[minmax(0,1fr)_36%] overflow-hidden rounded-card border border-border-subtle bg-card">
      <div class="grid content-start gap-4 p-8">
        {@render bar('h-7 w-2/3')}
        {@render bar('h-3.5 w-5/6')}
        {@render bar('h-3.5 w-1/2')}
        {@render bar('mt-4 h-11 w-full rounded-control')}
        {@render bar('h-32 w-full rounded-card')}
      </div>
      {@render bar('h-full min-h-80 rounded-none')}
    </div>
    <div class="grid grid-cols-2 gap-5">
      {#each [0, 1] as i (i)}
        <div class="grid gap-3 rounded-card border border-border-subtle bg-card p-5">
          {@render bar('h-4 w-1/3')}
          {@render bar('h-3 w-5/6')}
          {@render bar('h-3 w-2/3')}
        </div>
      {/each}
    </div>
  </div>
{/if}
