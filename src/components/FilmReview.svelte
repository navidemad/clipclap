<script lang="ts">
import { onMount } from 'svelte';
import type { Package } from '@/lib/parse';
import { filmInfo, sceneCount } from '@/lib/text';
import Dialog from './ui/Dialog.svelte';

let { film, origin, onclose }: { film: Package; origin?: string; onclose: () => void } = $props();
let dialog = $state<HTMLDialogElement>();
onMount(() => dialog?.showModal());
</script>

<Dialog heading="Source du film" width="review" bind:element={dialog} {onclose} aria-labelledby="reviewTitle">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <section class="grid max-h-[60vh] gap-3 overflow-y-auto pr-2 text-sm [overflow-wrap:anywhere]" aria-label="Source du film" tabindex="0">
    <h3 class="font-semibold">{film.title} · {sceneCount(film.scenes.length)}</h3>
    <p class="text-fg-muted">{origin?.split(' · ')[0] ?? 'Scénario importé'}</p>
    <p>La production part de ce scénario. Il ne contient pas la vidéo d’origine.</p>
    {#each film.meta as line, i (i)}<p>{filmInfo(line)}</p>{/each}
  </section>
</Dialog>
