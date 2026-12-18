<script lang="ts">
import { onMount } from 'svelte';
import type { Package } from '@/lib/parse';
import { sceneReview } from '@/lib/sceneReview';
import { durationLabel, filmInfo, sceneCount } from '@/lib/text';
import { segment, segmentGroup } from './ui';
import Dialog from './ui/Dialog.svelte';

let {
  film,
  step,
  origin,
  onclose,
}: {
  film: Package;
  step: number;
  origin?: string;
  onclose: () => void;
} = $props();

// L’étape Histoire regroupe trois onglets : depuis la production, la relecture les garde tous à portée.
const noms = ['Source du film', 'Personnages', 'Adaptation', 'Scénario'];
let vue = $derived(step);
let dialog = $state<HTMLDialogElement>();
onMount(() => dialog?.showModal());
</script>

<Dialog heading={noms[vue]} width="review" bind:element={dialog} {onclose} aria-labelledby="reviewTitle">
  {#if vue > 0}
    <div class="{segmentGroup} mb-3" role="group" aria-label="Partie de l’histoire">
      {#each [1, 2, 3] as i (i)}<button type="button" class={segment} aria-pressed={vue === i} onclick={() => (vue = i)}>{noms[i]}</button>{/each}
    </div>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <section class="grid max-h-[60vh] gap-3 overflow-y-auto pr-2 text-sm [overflow-wrap:anywhere]" aria-label="Contenu du scénario" tabindex="0">
    <h3 class="font-semibold">{film.title} · {sceneCount(film.scenes.length)}</h3>
    {#if vue === 0}
      <p class="text-fg-muted">{origin?.split(' · ')[0] ?? 'Scénario importé'}</p>
      <p>La production part de ce scénario. Il ne contient pas la vidéo d’origine.</p>
      {#each film.meta as line, i (i)}<p>{filmInfo(line)}</p>{/each}
    {:else if vue === 1}
      {#each film.chars as char,i (i)}
        <article class="grid gap-1 rounded-control bg-input p-3">
          <h4 class="font-semibold">{char.name}</h4>
          <p>{char.desc}</p>
          {#if char.voice}<p class="text-fg-muted">{char.voice}</p>{/if}
        </article>
      {:else}<p>Ce scénario ne précise pas les personnages.</p>{/each}
    {:else if vue === 2}
      {#each film.scenes as scene (scene.n)}
        <article class="rounded-control bg-input p-3">
          <h4 class="font-medium">Scène {scene.n} · {scene.title} · {durationLabel(scene.dur)}</h4>
          {#if scene.change}<p class="mt-1 text-fg-muted">{scene.change}</p>{/if}
        </article>
      {/each}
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
