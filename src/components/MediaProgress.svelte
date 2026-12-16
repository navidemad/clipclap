<script lang="ts">
import type { MediaProgress } from '@/lib/mediaProgress';
import { elapsed } from '@/lib/text';

let { live, detail }: { live: MediaProgress; detail?: string } = $props();
let now = $state(Date.now());
$effect(() => {
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
</script>

<div class="flex items-start gap-3 rounded-control bg-warning-soft p-3">
  <div class="grid min-w-0 grow gap-1 [overflow-wrap:anywhere]" role="status" aria-live="polite">
    <p class="font-semibold text-warning">{live.title}</p>
    <p class="text-sm">{live.stage}{#if live.references}&nbsp;· {live.references} référence{live.references > 1 ? 's' : ''}{/if}</p>
  </div>
  <div class="grid shrink-0 gap-1 text-right text-sm tabular-nums">
    <span><span class="sr-only">Temps écoulé </span>{elapsed(live.since, now)}</span>
    {#if detail}<span>{detail}</span>{/if}
  </div>
</div>
