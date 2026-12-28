<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import LoaderCircle from '@lucide/svelte/icons/loader-circle';
import Sparkles from '@lucide/svelte/icons/sparkles';
import Button from '../ui/Button.svelte';
import Affiche from './Affiche.svelte';
import type { Attendue, Version } from './versions';

// Toutes les versions côte à côte, trois par rangée. « Retenir » garde les autres.
let {
  versions,
  attendues = [],
  choisie,
  busy,
  onchoisir,
}: {
  versions: Version[];
  attendues?: Attendue[];
  choisie: string;
  busy?: string;
  onchoisir: (cle: string) => void;
} = $props();
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
<div class="grid min-h-0 grid-cols-3 content-start gap-cartes overflow-y-auto" role="region" aria-label="Comparaison des versions" tabindex="0">
  {#each versions as v (v.cle)}
    <article aria-label={v.nom} class="grid content-start gap-2">
      <span class="block aspect-[9/16] w-full overflow-hidden rounded-card"><Affiche fond={v.fond} titre={v.titre} /></span>
      <div class="flex min-h-10 items-center justify-between gap-2">
        <span class="grid min-w-0 text-sm"><b class="truncate">{v.nom}</b>{#if v.etat && v.cle !== choisie}<span class="text-xs text-fg-muted">{v.etat}</span>{/if}</span>
        {#if v.cle === choisie}<span class="text-sm font-semibold text-success">✓ Retenue</span>
        {:else}<Button size="sm" disabled={!!busy} title={busy} aria-label="Retenir · {v.nom}" onclick={() => onchoisir(v.cle)}><Check size={16} aria-hidden="true" />Retenir</Button>{/if}
      </div>
    </article>
  {/each}
  {#each attendues as a (a.nom)}
    <div class="grid aspect-[9/16] w-full place-content-center justify-items-center gap-2 rounded-card border border-dashed border-border-strong p-cartes text-center text-sm">
      {#if a.active}<LoaderCircle size={24} class="animate-spin text-info" aria-hidden="true" />{:else}<Sparkles size={24} class="text-fg-muted" aria-hidden="true" />{/if}
      <b>{a.nom}</b>
      <span class="text-fg-muted">{a.texte}</span>
    </div>
  {/each}
</div>
