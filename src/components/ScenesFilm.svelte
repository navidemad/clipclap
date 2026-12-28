<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { horloge } from '@/lib/frise';

// Les scènes à côté du lecteur, dans l’aperçu : leur instant, leur titre et ce qui les montre aujourd’hui.
let {
  scenes,
  courante,
  onchoisir,
}: {
  scenes: { n: number; title: string; debut: number; video: boolean; image: boolean }[];
  courante: number;
  onchoisir: (i: number) => void;
} = $props();
</script>

<!-- `grid-cols-1` : sans lui, un titre long élargit la liste au lieu d’être coupé. -->
<ol class="grid grid-cols-1 gap-1" aria-label="Scènes du film">
  {#each scenes as s, i (s.n)}
    <li>
      <button
        type="button"
        aria-current={i === courante ? 'true' : undefined}
        class="flex w-full items-baseline gap-3 rounded-md px-2 py-1 text-left text-sm {i === courante ? 'bg-accent-soft' : 'hover:bg-sunk'}"
        onclick={() => onchoisir(i)}
      >
        <span class="w-16 shrink-0 text-fg-muted tabular-nums">{horloge(s.debut)}</span>
        <span class="min-w-0 grow truncate">Scène {s.n} : {s.title}</span>
        <span class="shrink-0 text-xs text-fg-muted">{#if s.video}vidéo <Check size={14} class="inline" aria-hidden="true" />{:else}{s.image ? 'image seule' : 'storyboard'}{/if}</span>
      </button>
    </li>
  {/each}
</ol>
