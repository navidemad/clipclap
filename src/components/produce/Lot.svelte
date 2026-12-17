<script lang="ts">
import { type Job, production } from '@/lib/production.svelte';
import { stateWord } from '@/lib/states';
import MediaProgress from '../MediaProgress.svelte';
import Button from '../ui/Button.svelte';
import ProductionCounts from './ProductionCounts.svelte';

let {
  pilot,
  onview,
  onshow,
  onselect,
  counts,
}: {
  pilot?: Job;
  onview: (url: string, video: boolean) => void;
  onshow: (j: Job) => void;
  onselect: (n: number) => void;
  counts: boolean;
} = $props();
const active = $derived(Object.values(production.progress));
</script>
  {#if pilot && !production.running}
    {@const clip = production.urls[pilot.out]}
    <div class="flex flex-wrap items-center gap-3">
      {#if clip}
        <Button onclick={() => onview(clip, true)}>Écouter la scène {pilot.n}</Button>
        <Button variant="ghost" onclick={() => pilot && onshow(pilot)}>Voir la scène pour la refaire</Button>
        <span class="text-sm text-fg-muted">La suite gardera cette vidéo.</span>
      {:else}
        <Button onclick={() => { if (!pilot) return; if (pilot.n) onselect(pilot.n); production.runOne(pilot.id); }}>Tester la voix · Générer uniquement la scène {pilot.n}</Button>
        <span class="text-sm text-fg-muted">1 génération sur Grok · Cette scène dure {pilot.duration} s. La prise sera conservée pour le film.</span>
      {/if}
    </div>
  {/if}

  {#if counts}<ProductionCounts />{/if}
  {#each active as live (live.id)}
    <MediaProgress {live} start={production.lot && production.lot.ids.length>1 ? production.lot.since : undefined}/>
  {/each}
  {#if production.lot && production.lot.ids.length}
    {@const ids=production.lot.ids}
    <div class="flex flex-wrap gap-2 text-xs text-fg-muted">
      <strong aria-live="polite">{ids.length===1?"Une seule tâche · ":""}Fichiers reçus · {ids.filter(id=>production.ready[production.jobs.find(j=>j.id===id)?.out??'']).length}/{ids.length}</strong>
      {#each ids as id,i (id)}
        {@const j=production.jobs.find(j=>j.id===id)}
        {#if j}<span>{j.label} · {active.some(l=>l.id===id)?stateWord('run'):production.ready[j.out]?'Reçu':production.st(j).st==='err'?stateWord('err'):'À venir · '+(i+1)+' sur '+ids.length}</span>{/if}
      {/each}
    </div>
  {/if}
