<script lang="ts">
import { tick } from 'svelte';
import type { WritingProgress } from '@/lib/draft.svelte';
import { packageStep } from '@/lib/packageProgress';
import { writerName } from '@/lib/settings.svelte';
import { elapsed } from '@/lib/text';
import Button from './ui/Button.svelte';

let { live, label, onstop }: { live: WritingProgress; label: string; onstop: () => void } = $props();
let now = $state(Date.now());
let preview = $state<HTMLDivElement>();
const step = $derived(live.package ? packageStep(live.text, live.package.total) : '');
const phase = $derived(
  live.text ? 'Réponse en direct' : live.phase === 'connecting' ? `Connexion à ${writerName(live.writer)}` : 'Demande envoyée',
);
$effect(() => {
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});

// Suivre la dernière ligne tant qu’on n’est pas remonté pour relire un passage.
$effect.pre(() => {
  const box = preview;
  if (!live.text || (box && box.scrollHeight - box.clientHeight - box.scrollTop > 4)) return;
  tick().then(() => {
    if (preview) preview.scrollTop = preview.scrollHeight;
  });
});
</script>

<div class="grid min-w-0 gap-2 rounded-control bg-run-soft p-3">
  <div class="flex items-center gap-3">
    <div class="min-w-0 grow">
      <div role="status" aria-live="polite">
        <p class="font-semibold text-run">{step || label}</p>
        {#if live.package?.retry}
          <p class="my-1 text-sm">{live.package.retry}</p>
        {/if}
        <span class="sr-only">{phase}</span>
      </div>
      <p class="text-xs tabular-nums"><span aria-hidden="true">{phase} ·&nbsp;</span>{elapsed(live.since, now)}</p>
    </div>
    <Button size="sm" onclick={onstop}>Arrêter</Button>
  </div>
  {#if live.text}
    <!-- Le clavier doit pouvoir remonter dans le texte sans déplacer la page. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div bind:this={preview} role="region" tabindex="0" aria-label="Réponse en cours de {writerName(live.writer)}"
      class="max-h-32 overflow-y-auto rounded-md bg-input px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{live.text}</div>
  {:else if live.phase === 'legacy'}
    <p class="text-xs">La réponse s’affichera en une fois. Pour suivre la prochaine en direct, relance le dernier installateur avec le choix 1 après la génération.</p>
  {/if}
</div>
