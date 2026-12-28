<script lang="ts">
import Loader2 from '@lucide/svelte/icons/loader-circle';
import { attente } from '@/lib/mediaProgress';
import { type Job, production } from '@/lib/production.svelte';
import { elapsed } from '@/lib/text';
import Thumb from '../Thumb.svelte';
import { segment, segmentGroup } from '../ui';

// La vidéo de la scène, aussi grande que la fenêtre le permet, au format du téléphone. L’image de départ se montre à sa place.
let { n, video, image, onview }: { n: number; video?: Job; image?: Job; onview: (src: string, video: boolean, imageKey?: string) => void } =
  $props();
let choix = $state<'video' | 'image'>('video');
let lecteur = $state<HTMLVideoElement>();
const adresse = (job?: Job) => (job && production.ready[job.out] ? production.urls[job.out] : undefined);
const depart = $derived(adresse(image));
const clip = $derived(adresse(video));
const vue = $derived(!video || (choix === 'image' && depart) ? 'image' : 'video');
const suivi = $derived(video && production.suivi(video));
let now = $state(Date.now());
$effect(() => {
  if (!suivi) return;
  now = Date.now();
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
/** Une seconde d’avance : un changement se juge en voyant ce qui le précède. */
export function lire(temps: number) {
  choix = 'video';
  if (!lecteur) return;
  lecteur.currentTime = Math.max(0, temps - 1);
  void lecteur.play().catch(() => {});
}
function montrerImage() {
  lecteur?.pause();
  choix = 'image';
}
</script>

<div class="grid min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)] justify-items-center gap-bloc">
  <div class={segmentGroup} role="group" aria-label="Montrer la vidéo ou l’image de départ">
    <button type="button" class={segment} aria-pressed={vue === 'video'} onclick={() => (choix = 'video')}>Vidéo</button>
    <button type="button" class={segment} aria-pressed={vue === 'image'} disabled={!depart} title={depart ? undefined : 'L’image de départ n’est pas encore prête.'} onclick={montrerImage}>Image de départ</button>
  </div>
  <!-- Le cadre garde le format 9:16 dans la place libre, en largeur comme en hauteur. -->
  <div class="grid size-full place-items-center [container-type:size]">
    <div class="relative aspect-[9/16] h-[min(100cqh,calc(100cqw*16/9))] overflow-hidden rounded-md bg-sunk">
      {#if depart && vue === 'image'}<img src={depart} alt="Image de départ de la scène {n}" class="absolute inset-0 size-full object-contain" />{/if}
      {#if video}
        <div class="size-full" hidden={vue !== 'video'}>
          {#if suivi}
            {#if depart}<img src={depart} alt="" class="absolute inset-0 size-full object-cover opacity-40" />{/if}
            <div class="relative grid size-full place-content-center justify-items-center p-4">
              <div class="grid justify-items-center gap-1 rounded-md bg-sunk/85 px-4 py-3 text-center text-sm">
                <Loader2 size={32} class="animate-spin text-info" aria-hidden="true" />
                <b class="text-info">{production.service(video)} génère la vidéo</b>
                <span class="tabular-nums"><span class="sr-only">Temps écoulé </span>{elapsed(suivi.since, now)}</span>
                <span class="text-xs text-fg-muted">{attente(suivi, now)}</span>
              </div>
            </div>
          {:else if clip}
            <!-- svelte-ignore a11y_media_has_caption -->
            <video bind:this={lecteur} id="thumb-{video.id}" src={clip} controls playsinline preload="metadata" aria-label="Vidéo de la scène {n}" class="size-full object-contain"></video>
          {:else}<Thumb job={video} fond={depart} {onview} />{/if}
        </div>
      {/if}
    </div>
  </div>
</div>
