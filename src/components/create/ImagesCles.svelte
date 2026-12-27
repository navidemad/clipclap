<script lang="ts">
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import { durationLabel } from '@/lib/text';
import { sectionHead } from '../ui';
import Switch from '../ui/Switch.svelte';

// Les six images que l’IA reçoit avec la demande.
let { chat, video }: { chat: boolean; video?: HTMLVideoElement } = $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const fige = $derived(chat || !draft.videoUrl);
const save = () => draft.save().catch(() => reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
</script>

<section class="grid gap-bloc" aria-labelledby="tImages">
  <div class={sectionHead}>
    <h3 id="tImages" class="text-lg font-semibold">Images clés</h3>
    <p class="min-w-0 flex-1 text-sm text-fg-muted">
      {chat ? 'Images déjà envoyées avec ta demande.' : draft.videoUrl ? 'Pour en changer une, mets la vidéo en pause au bon moment, puis clique sur l’image à remplacer.' : 'Ajoute la vidéo pour changer les images.'}
    </p>
    <!-- Enregistrer pendant une transcription ferait refuser son résultat : le moteur ne remplace pas un brouillon modifié. -->
    <Switch label="Joindre les images à la demande" bind:checked={draft.d.useFrames} disabled={dis} onchange={save} />
  </div>
  <div class="grid grid-cols-6 gap-bloc">
    {#each D.frames as f, i (i)}
      {#snippet frame()}
        <img src={f.data} alt="Image clé {i + 1} à {durationLabel(f.t)}" class="aspect-[9/16] max-h-[32vh] w-full rounded-sm bg-sunk object-contain {D.useFrames ? '' : 'opacity-40'}" />
        <span class="mt-1 block text-center text-xs text-fg-muted tabular-nums">{durationLabel(f.t)}</span>
      {/snippet}
      {#if fige}
        <div class="min-w-0">{@render frame()}</div>
      {:else}
        <button type="button" class="min-w-0 rounded-sm enabled:hover:ring-2 enabled:hover:ring-link"
          title={dis ? 'Attends la fin de la tâche' : 'Utiliser le moment affiché dans la vidéo'}
          aria-label="Remplacer l’image {i + 1} à {durationLabel(f.t)}"
          disabled={dis} onclick={() => video && draft.replaceFrame(i, video)}>
          {@render frame()}
        </button>
      {/if}
    {/each}
  </div>
</section>
