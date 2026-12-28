<script lang="ts">
import type { SceneARevoir } from '@/lib/avantExport';
import { production } from '@/lib/production.svelte';
import type { Reviewed } from '@/lib/quality';
import { hint } from './ui';

// À l’export, les scènes à revoir avant de créer le MP4. Un clic ramène au montage sur la scène : rien ne se corrige ici.
let { scenes, clips, onscene }: { scenes: SceneARevoir[]; clips: Reviewed[]; onscene: (n: number) => void } = $props();
</script>

<ul aria-label="Scènes à revoir" class="grid gap-controle {scenes.length > 4 ? 'grid-cols-2 [--colonne-vignette:56px]' : ''}">
  {#each scenes as { n, title, raison, autres } (n)}
    {const vignette = $derived(clips.find((c) => c.n === n)?.report?.first ?? production.urls[`scene:${n}`])}
    <li>
      <button type="button" class="grid size-full grid-cols-[var(--colonne-vignette)_minmax(0,1fr)] items-center gap-bloc rounded-control bg-input p-2 text-left text-sm hover:bg-card-hover" onclick={() => onscene(n)}>
        <span class="block aspect-[9/16] w-full overflow-hidden rounded-md bg-sunk">{#if vignette}<img src={vignette} alt="" class="size-full object-cover" />{/if}</span>
        <span class="grid min-w-0 gap-1 wrap-anywhere">
          <span class="font-semibold">Scène {n} · {title}</span>
          <span class="line-clamp-3 text-warning">! {raison}</span>
          {#if autres}<span class={hint}>et {autres} autre{autres > 1 ? 's' : ''} point{autres > 1 ? 's' : ''}</span>{/if}
        </span>
      </button>
    </li>
  {/each}
</ul>
