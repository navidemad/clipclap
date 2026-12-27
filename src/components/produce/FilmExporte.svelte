<script lang="ts">
import { horloge } from '@/lib/frise';
import { musiques } from '@/lib/musiques.svelte';
import type { Film } from '@/lib/platform/montage';
import { production } from '@/lib/production.svelte';
import BoutonLecture from '../BoutonLecture.svelte';
import PhonePreview from '../PhonePreview.svelte';
import DernierMP4 from './DernierMP4.svelte';

// Le vrai MP4, dans l’habillage de TikTok : un clic sur l’image le lit. Il ne démarre jamais seul.
let { film, habillage }: { film: Film; habillage: boolean } = $props();
const P = $derived(production.pkg);
let video = $state<HTMLVideoElement>();
let playing = $state(false);
let temps = $state(0);
let duree = $state(0);
let illisible = $state(false);
function basculer() {
  if (!video) return;
  if (playing) video.pause();
  else void video.play().catch(() => (playing = false));
}
</script>

{#if P}
  <div class="grid gap-2">
    <PhonePreview width="100%" chrome={habillage} barre={false} caption={production.state.publication?.description || P.title} sound={musiques.choisie(P.id)?.titre}>
      <!-- svelte-ignore a11y_media_has_caption (les sous-titres sont dans l’image) -->
      <video bind:this={video} src={'/films/' + film.jeton} preload="auto" playsinline
        onplay={() => (playing = true)} onpause={() => (playing = false)} onerror={() => (illisible = true)}
        onloadedmetadata={(e) => { duree = e.currentTarget.duration; }} ontimeupdate={(e) => { temps = e.currentTarget.currentTime; }}></video>
      <BoutonLecture {playing} onclick={basculer} />
    </PhonePreview>
    {#if illisible}<p role="alert" class="text-sm text-danger">Film illisible ou déplacé. Clique sur « Recréer le MP4 ».</p>{/if}
    <div class="flex items-center gap-3 text-xs text-fg-muted tabular-nums">
      <input type="range" class="min-w-0 flex-1 accent-link" aria-label="Instant du film" aria-valuetext="{horloge(temps)} sur {horloge(duree)}" min="0" max={duree || 1} step="0.1" value={temps}
        oninput={(e) => { if (video) video.currentTime = temps = e.currentTarget.valueAsNumber; }} />
      <span>{horloge(temps)} / {horloge(duree)}</span>
    </div>
    <DernierMP4 {film} projet={P.id} />
  </div>
{/if}
