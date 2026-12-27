<script lang="ts">
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import { FILM_SCRIPT } from '@/lib/sourceFilm';
import { durationLabel } from '@/lib/text';
import Button from '../ui/Button.svelte';
import Switch from '../ui/Switch.svelte';
import SourceAcquire from './SourceAcquire.svelte';

// Colonne de gauche de Créer : la vidéo source, ses images clés, et de quoi en changer.
let {
  chat,
  modelSize,
  video = $bindable(),
  changing = $bindable(false),
}: {
  chat: boolean;
  modelSize: string;
  video?: HTMLVideoElement /** Le choix d'une autre source est ouvert */;
  changing?: boolean;
} = $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const save = () => draft.save().catch(() => reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
</script>

<section id="sourcePanel" tabindex="-1" aria-label="Aperçu de la source" class="grid min-w-0 gap-bloc">
  {#if chat}
    <header class="flex flex-wrap items-center justify-between gap-1">
      <h2 class="font-semibold">{draft.videoUrl ? 'Vidéo source' : 'Source'}</h2>
      <Button variant="ghost" size="sm" aria-expanded={changing} disabled={dis} title={dis ? draft.status : undefined}
        onclick={() => (changing = !changing)}>{changing ? 'Fermer' : 'Changer la source'}</Button>
    </header>
    {#if changing}
      <div class="grid min-w-0 gap-bloc">
        <SourceAcquire {modelSize} />
      </div>
    {:else if !draft.videoUrl}
      <p class="text-sm text-fg-muted">{D.transcript ? 'Adaptation à partir de la transcription.' : 'Vidéo indisponible.'}</p>
    {/if}
  {/if}
  {#if draft.videoUrl}
    <!-- svelte-ignore a11y_media_has_caption -->
    <video bind:this={video} src={draft.videoUrl} controls playsinline class="aspect-[9/16] max-h-[38vh] w-full rounded-lg bg-sunk object-contain"></video>
    {#if D.author || D.desc}
      <p class="text-xs text-fg-muted">
        {#if D.author}@{D.author}{D.duration ? `, ${D.duration} s` : ''}.{/if}
        {D.desc}
      </p>
    {/if}
  {:else if !chat}
    {#if D.url.includes('tiktok.com/')}<p class="text-xs text-fg-muted">Son TikTok · Référence uniquement. Ajoute la musique dans TikTok à la publication.</p>{/if}
    {#if D.tsource === FILM_SCRIPT}
      <p role="status" class="text-sm text-fg-muted">La vidéo source manque. Cette variante reprend les scènes et les répliques du film. Tu peux aussi ajouter la vidéo ici.</p>
    {/if}
    <SourceAcquire {modelSize} />
  {/if}
  {#if D.frames.length}
    <div class="grid gap-2">
      <p class="text-sm font-semibold">Images clés</p>
      {#if chat || !draft.videoUrl}
        <p class="text-xs text-fg-muted">{chat?'Images déjà envoyées. Tu peux les modifier à l’étape 1 · Source avant une nouvelle adaptation.':'Ajoute la vidéo pour changer les images.'}</p>
      {:else}
        <p class="text-xs text-fg-muted">Mets la vidéo en pause, puis clique sur l’image à remplacer par ce moment.</p>
      {/if}
      <div class="grid grid-cols-6 gap-2">
        {#each D.frames as f, i (i)}
          {#snippet frame()}
            <img src={f.data} alt="Image clé {i + 1} à {durationLabel(f.t)}" class="aspect-[9/16] w-full rounded-sm object-cover {D.useFrames ? '' : 'opacity-40'}" />
            <span class="mt-1 block text-center text-xs text-fg-muted tabular-nums">{durationLabel(f.t)}</span>
          {/snippet}
          {#if chat || !draft.videoUrl}
            <div class="min-w-0">{@render frame()}</div>
          {:else}
          <button type="button" class="min-w-0 rounded-sm enabled:hover:ring-2 enabled:hover:ring-link"
            title={dis ? "Attends la fin de la tâche" : "Utiliser le moment affiché dans la vidéo"}
            aria-label="Remplacer l’image {i+1} à {durationLabel(f.t)}"
            disabled={dis} onclick={() => video && draft.replaceFrame(i,video)}>
            {@render frame()}
          </button>
          {/if}
        {/each}
      </div>
      <!-- Enregistrer pendant une transcription ferait refuser son résultat : le moteur ne remplace pas un brouillon modifié. -->
      <Switch label="Joindre les images à la demande" bind:checked={draft.d.useFrames} disabled={dis} onchange={save} />
    </div>
  {/if}
  {#if !chat && draft.videoUrl}
    <details class="grid gap-3">
      <summary class="cursor-pointer text-sm font-semibold text-fg-muted hover:text-fg">Changer de vidéo</summary>
      <div class="mt-3 grid gap-3">
        <SourceAcquire {modelSize} />
      </div>
    </details>
  {/if}
</section>
