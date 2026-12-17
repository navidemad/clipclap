<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { stages as labels } from '@/lib/filmSteps';

let { current, reached = current, onreview }: { current: number; reached?: number; onreview: (index: number) => void } = $props();

// Une colonne par étape, posée sur la ligne de progression qui borde le bandeau (DESIGN.md, section 4).
const step = 'grid w-full gap-1 pt-1 text-left';
const label = 'flex items-center gap-1 px-1';
const line = 'block h-[3px] rounded-full';
</script>

<ol aria-label="Étapes du film" class="@container grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1.2fr)_repeat(7,minmax(0,1fr))] gap-1 text-xs">
  {#each labels as name, i (name)}
    <li aria-current={i === current ? 'step' : undefined}>
      {#if i !== current && i <= reached}
        <button type="button" class="{step} rounded-t-control text-fg-muted hover:text-fg" onclick={() => onreview(i)}>
          <span class={label}>
            {#if i < reached}<Check size={13} class="hidden text-success @min-[1000px]:block" aria-hidden="true" />
            <span class="sr-only">Revoir l’étape terminée</span>{:else}<span class="sr-only">Aller à l’étape</span>{/if}
            <span class="tabular-nums">{i+1}</span> {name}
          </span>
          <span class="{line} bg-accent" aria-hidden="true"></span>
        </button>
      {:else}
        <span class="{step} {i === current ? 'font-semibold text-fg' : 'cursor-default text-fg-subtle'}">
          <span class={label}><span class="tabular-nums">{i+1}</span> {name}</span>
          <span class="{line} {i === current ? 'bg-drama' : 'bg-border-strong'}" aria-hidden="true"></span>
        </span>
      {/if}
    </li>
  {/each}
</ol>
