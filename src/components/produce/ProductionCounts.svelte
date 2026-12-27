<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { production } from '@/lib/production.svelte';

let { compact = false }: { compact?: boolean } = $props();
const J = $derived(production.jobs);
const counts = $derived.by(() => {
  const c = (f: (j: (typeof J)[number]) => boolean) => {
    const l = J.filter(f);
    return [l.filter((j) => production.ready[j.out]).length, l.length] as const;
  };
  const rows: [string, readonly [number, number]][] = [
    ['Planches', c((j) => j.group === 'char')],
    ['Images de départ', c((j) => j.group === 'scene' && j.kind === 'image')],
    ['Vidéos', c((j) => j.kind === 'video')],
  ];
  if (J.some((j) => j.group === 'mini'))
    rows.push([production.propositions.length ? 'Miniatures au choix' : 'Miniature', c((j) => j.group === 'mini')]);
  return rows.filter(([, [, total]]) => total > 0);
});
</script>

{#if compact}
  {#each counts as [name, [a, b]] (name)}
    <div class="flex justify-between gap-2"><dt>{name}</dt><dd class="tabular-nums text-fg">{a} sur {b}</dd></div>
  {/each}
{:else}
  <!-- Une ligne de texte : l’avancement se lit sans barres qui tirent l’œil loin des images. -->
  <div class="flex flex-wrap gap-x-cartes gap-y-1 text-xs text-fg-muted">
    {#each counts as [name, [a, b]] (name)}
      <span class="inline-flex items-center gap-1" role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={b} aria-valuenow={a} aria-valuetext="{a} sur {b}">
        {#if a === b}<Check size={14} class="text-success" aria-hidden="true" />{/if}{name}<b class="tabular-nums text-fg">{a}/{b}</b>
      </span>
    {/each}
  </div>
{/if}
