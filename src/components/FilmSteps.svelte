<script lang="ts">
import Check from '@lucide/svelte/icons/check';

let { current, onreview }: { current: number; onreview: (index: number) => void } = $props();
const labels = ['Source', 'Adaptation', 'Production', 'Montage'];
const segment = 'flex items-center gap-1.5 rounded-control border px-2.5 py-2';
</script>

<ol aria-label="Étapes du film" class="inline-flex items-center gap-1 rounded-card border border-border-subtle bg-surface p-1 text-xs">
  {#each labels as name, i (name)}
    <li aria-current={i === current ? 'step' : undefined}>
      {#if i < current}
        <button type="button" class="{segment} border-transparent text-fg-muted hover:text-fg" onclick={() => onreview(i)}>
          <Check size={15} class="text-success" aria-hidden="true" />
          <span class="sr-only">Revoir l’étape terminée</span>
          <span class="tabular-nums">{i+1}</span> {name}
        </button>
      {:else}
        <span class="{segment} {i === current
          ? 'border-border-strong bg-card font-medium text-fg shadow-sm'
          : 'cursor-default border-transparent text-fg-subtle'}">
          <span class="tabular-nums">{i+1}</span> {name}
        </span>
      {/if}
    </li>
  {/each}
</ol>
