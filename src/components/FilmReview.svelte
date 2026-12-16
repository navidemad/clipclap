<script lang="ts">
import { onMount } from 'svelte';
import type { Package } from '@/lib/parse';
import { durationLabel, filmInfo, sceneCount } from '@/lib/text';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let {
  film,
  source,
  origin,
  onclose,
}: {
  film: Package;
  source: boolean;
  origin?: string;
  onclose: () => void;
} = $props();

let dialog = $state<HTMLDialogElement>();
onMount(() => dialog?.showModal());
</script>

<Dialog width="review" bind:element={dialog} {onclose} aria-labelledby="reviewTitle">
  <header class="mb-4 flex items-center justify-between gap-4">
    <h2 id="reviewTitle" class="font-display text-lg font-bold">{source ? 'Source du film' : 'Adaptation'}</h2>
    <Button size="sm" onclick={() => dialog?.close()}>Fermer</Button>
  </header>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <section class="grid max-h-[60vh] gap-3 overflow-y-auto pr-2 text-sm [overflow-wrap:anywhere]" aria-label="Contenu du scénario" tabindex="0">
    <h3 class="font-semibold">{film.title} · {sceneCount(film.scenes.length)}</h3>
    {#if source}
      <p class="text-fg-muted">{origin?.split(' · ')[0] ?? 'Scénario importé'}</p>
      <p>La production part de ce scénario. Il ne contient pas la vidéo d’origine.</p>
      {#each film.meta as line, i (i)}<p>{filmInfo(line)}</p>{/each}
    {:else}
      {#each film.scenes as scene (scene.n)}
        <article class="grid gap-2 rounded-control bg-input p-3">
          <h4 class="font-medium">Scène {scene.n} · {scene.title} · {durationLabel(scene.dur)}</h4>
          <p class="whitespace-pre-wrap text-fg-muted">{scene.vid || scene.img}</p>
        </article>
      {/each}
    {/if}
  </section>
</Dialog>
