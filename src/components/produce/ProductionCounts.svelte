<script lang="ts">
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
  <div class="grid auto-cols-fr grid-flow-col gap-cartes border-t border-border-subtle pt-bloc">
    {#each counts as [name, [a, b]] (name)}
      <div>
        <div class="flex justify-between text-xs"><span class="text-fg-muted">{name}</span><b class="tabular-nums">{a} sur {b}</b></div>
        <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-sunk" role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={b} aria-valuenow={a} aria-valuetext="{a} sur {b}">
          <i class="block h-full origin-left bg-success move" style:transform={`scaleX(${b ? a / b : 0})`}></i>
        </div>
      </div>
    {/each}
  </div>
{/if}
