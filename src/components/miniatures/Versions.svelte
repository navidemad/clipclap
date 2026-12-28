<script lang="ts">
import Affiche from './Affiche.svelte';
import type { Version } from './versions';

// Les versions en vignettes, au-dessus de l’image. Un clic montre la version en grand, sans rien retenir.
// Avec un `titre`, la liste passe à la ligne sous lui. Sans titre, c’est une seule rangée qui défile.
let { titre, versions, choisie, onchoisir }: { titre?: string; versions: Version[]; choisie: string; onchoisir: (cle: string) => void } =
  $props();
</script>

<div class="grid min-w-0 content-start gap-2">
  {#if titre}<h3 class="text-sm font-semibold">{titre}</h3>{/if}
  <div class="flex gap-controle {titre ? 'flex-wrap' : 'overflow-x-auto'}" role="group" aria-label={titre ?? 'Versions'}>
    {#each versions as v (v.cle)}
      {const active = $derived(v.cle === choisie)}
      <button type="button" class="flex w-48 shrink-0 items-center gap-bloc rounded-card border border-border-subtle bg-card p-1 text-left text-xs hover:bg-card-hover aria-pressed:border-link aria-pressed:bg-accent-soft" aria-pressed={active} onclick={() => onchoisir(v.cle)}>
        <span class="block aspect-[9/16] h-24 shrink-0 overflow-hidden rounded-md"><Affiche fond={v.fond} titre={v.titre} /></span>
        <span class="grid min-w-0 gap-1"><b class="line-clamp-2 [overflow-wrap:anywhere]">{active ? '✓ ' : ''}{v.nom}</b>{#if v.etat}<span class="text-fg-muted">{v.etat}</span>{/if}</span>
      </button>
    {/each}
  </div>
</div>
