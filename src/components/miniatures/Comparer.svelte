<script lang="ts">
import Button from '../ui/Button.svelte';
import Affiche from './Affiche.svelte';
import type { Version } from './versions';

// Toutes les versions côte à côte, trois par rangée. « Retenir » garde les autres.
let {
  versions,
  choisie,
  action,
  busy,
  onchoisir,
}: { versions: Version[]; choisie: string; action: string; busy?: string; onchoisir: (cle: string) => void } = $props();
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
<div class="grid min-h-0 grid-cols-3 content-start gap-cartes overflow-y-auto" role="region" aria-label="Comparaison des versions" tabindex="0">
  {#each versions as v (v.cle)}
    <article aria-label={v.nom} class="grid content-start gap-2">
      <span class="block aspect-[9/16] w-full overflow-hidden rounded-card"><Affiche fond={v.fond} titre={v.titre} /></span>
      <div class="flex min-h-10 items-center justify-between gap-2">
        <span class="grid min-w-0 text-sm"><b class="truncate">{v.nom}</b>{#if v.etat && v.cle !== choisie}<span class="text-xs text-fg-muted">{v.etat}</span>{/if}</span>
        {#if v.cle === choisie}<span class="text-sm font-semibold text-success">✓ Retenue</span>
        {:else}<Button size="sm" disabled={!!busy} title={busy} aria-label="{action} · {v.nom}" onclick={() => onchoisir(v.cle)}>{action}</Button>{/if}
      </div>
    </article>
  {/each}
</div>
