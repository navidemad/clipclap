<script lang="ts">
import ChevronLeft from '@lucide/svelte/icons/chevron-left';
import ChevronRight from '@lucide/svelte/icons/chevron-right';
import { tick } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import CompareImages from './CompareImages.svelte';
import JobActions from './JobActions.svelte';
import TakeHistory from './TakeHistory.svelte';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let {
  src = $bindable<string | null>(null),
  video = false,
  imageKey,
}: { imageKey?: string; src: string | null; video?: boolean } = $props();
let ended = $state(false);
let duration = $state(0);
// Les planches se parcourent entre elles, les images du film et la miniature aussi.
const ouvert = $derived(production.producer(imageKey ?? ''));
const images = $derived(
  production.jobs.filter(
    (j) => j.kind === 'image' && (j.group === 'char') === (ouvert?.group === 'char') && production.ready[j.out] && production.urls[j.out],
  ),
);
// Le moteur déduplique les médias. Deux scènes peuvent avoir exactement la même URL.
let index = $derived(src && imageKey ? images.findIndex((j) => j.out === imageKey) : -1);
const job = $derived<Job | undefined>(video ? undefined : images[index]);
// Une demande en attente suspend les prises, où que le visuel soit ouvert.
const late = $derived(production.jobs.some((j) => production.awaitingResult(j)));
let panneau = $state<'prises' | 'variante'>();
let actions = $state<HTMLElement>();
function move(delta: number) {
  if (!images[index + delta]) return;
  panneau = undefined;
  index += delta;
}
async function fermer() {
  panneau = undefined;
  await tick();
  actions?.querySelector<HTMLElement>('button:enabled')?.focus();
}
let dlg = $state<HTMLDialogElement>();
$effect(() => {
  if (src && !dlg?.open) dlg?.showModal();
  if (!src && dlg?.open) dlg?.close();
});
</script>

<Dialog heading={(video ? ouvert?.label : job?.label) ?? `Aperçu ${video ? 'de la vidéo' : 'de l’image'}`} width={video ? 'media' : 'image'}
  bind:element={dlg}
  onclose={() => {src = null; ended=false; panneau = undefined}}
  aria-labelledby="viewerTitle"
>
  {#if src && video}
    <div class="grid gap-4">
      <!-- La personne vient d’ouvrir cette vidéo pour la voir et l’entendre : elle démarre avec le son. -->
      <!-- svelte-ignore a11y_media_has_caption, a11y_autoplay -->
      <video {src} controls autoplay onended={e=>{duration=e.currentTarget.duration;ended=true}} onplay={()=>ended=false} class="mx-auto max-h-[75vh] rounded-md"></video>
      <p role="status" class="text-center text-sm text-fg-muted">{#if ended}Fin de la vidéo · {duration.toLocaleString('fr-FR',{maximumFractionDigits:2})} s{/if}</p>
    </div>
  {:else if src}
    <!-- Grand visuel : ses actions sont à côté, en toutes lettres (DESIGN.md, « Actions d’un visuel »). -->
    <div class="flex items-start gap-sections">
      <img src={job ? production.urls[job.out] : src} alt={job?.label ?? 'Aperçu'} class="h-[78vh] w-auto max-w-none rounded-md" />
      {#if job}
        <div bind:this={actions} class="grid w-105 shrink-0 content-start gap-cartes">
          {#if images.length > 1}
            <div class="flex items-center justify-between gap-2">
              <Button size="sm" disabled={!index} title={index ? undefined : 'Première image'} onclick={() => move(-1)}><ChevronLeft size={16} aria-hidden="true" />Précédente</Button>
              <span role="status" class="text-sm tabular-nums">{index + 1}/{images.length}</span>
              <Button size="sm" disabled={index === images.length - 1} title={index === images.length - 1 ? 'Dernière image' : undefined} onclick={() => move(1)}>Suivante<ChevronRight size={16} aria-hidden="true" /></Button>
            </div>
          {/if}
          {#key job.id}
            {#if panneau === 'prises'}<TakeHistory {job} onclose={fermer} />
            {:else}<div class="grid gap-bloc"><JobActions {job} awaitingResult={late} forme="boutons" reperes={false} onpanneau={(vue) => (panneau = vue)} /></div>{/if}
            {#if panneau === 'variante'}<CompareImages {job} onclose={fermer} />{/if}
          {/key}
        </div>
      {/if}
    </div>
  {/if}
</Dialog>
