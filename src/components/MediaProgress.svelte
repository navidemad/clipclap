<script lang="ts">
import { attente, type MediaProgress } from '@/lib/mediaProgress';
import { elapsed } from '@/lib/text';
import Notice from './ui/Notice.svelte';

let {
  live,
  detail,
  ligne = false,
}: { live: MediaProgress; detail?: string /** Tout sur une ligne, dans la file de production. */; ligne?: boolean } = $props();
let now = $state(Date.now());
$effect(() => {
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
const delai = $derived(attente(live, now));
</script>

<Notice tone="info" title={ligne ? undefined : live.title}>
  <p>{#if ligne}<b class="mr-2 font-semibold text-info">{live.title}</b>{/if}{live.stage}{#if delai}&nbsp;· {delai}{/if}{#if live.references}&nbsp;· {live.references} référence{live.references > 1 ? 's' : ''}{/if}</p>
  {#snippet aside()}
    <div class="grid gap-1 text-right tabular-nums">
      <span>{ligne ? 'Tâche · ' : ''}<span class="sr-only">Temps écoulé </span>{elapsed(live.since, now)}</span>
      {#if detail}<span>{detail}</span>{/if}
    </div>
  {/snippet}
</Notice>
