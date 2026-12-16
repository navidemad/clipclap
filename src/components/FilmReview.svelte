<script lang="ts">
import { onMount } from 'svelte';
import type { Package } from '@/lib/parse';
import { sceneReview } from '@/lib/sceneReview';
import { durationLabel, filmInfo, sceneCount } from '@/lib/text';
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

<Dialog heading={source ? 'Source du film' : 'Adaptation'} width="review" bind:element={dialog} {onclose} aria-labelledby="reviewTitle">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <section class="grid max-h-[60vh] gap-3 overflow-y-auto pr-2 text-sm [overflow-wrap:anywhere]" aria-label="Contenu du scénario" tabindex="0">
    <h3 class="font-semibold">{film.title} · {sceneCount(film.scenes.length)}</h3>
    {#if source}
      <p class="text-fg-muted">{origin?.split(' · ')[0] ?? 'Scénario importé'}</p>
      <p>La production part de ce scénario. Il ne contient pas la vidéo d’origine.</p>
      {#each film.meta as line, i (i)}<p>{filmInfo(line)}</p>{/each}
    {:else}
      {#each film.scenes as scene (scene.n)}
        {@const review = sceneReview(scene,film.chars)}
        <article class="grid gap-2 rounded-control bg-input p-3">
          <h4 class="font-medium">Scène {scene.n} · {scene.title} · {durationLabel(scene.dur)}</h4>
          {#each review.lines as line,i (i)}
            <p>{#if line.name}<strong>{line.name}</strong>{' · '}{/if}{line.text}</p>
          {:else}
            <p>Aucune réplique reconnue.</p>
          {/each}
          {#if review.notes.length}
            <details class="text-fg-muted">
              <summary class="cursor-pointer">Mise en scène</summary>
              {#each review.notes as note,i (i)}<p class="mt-1 whitespace-pre-wrap">{note}</p>{/each}
            </details>
          {/if}
        </article>
      {/each}
    {/if}
  </section>
</Dialog>
