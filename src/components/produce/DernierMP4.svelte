<script lang="ts">
import FolderOpen from '@lucide/svelte/icons/folder-open';
import type { Snippet } from 'svelte';
import type { Film } from '@/lib/platform/montage';
import { durationLabel } from '@/lib/text';
import Button from '../ui/Button.svelte';

// Le dernier MP4 : ce qu’il contient et où il est. La durée se lit dans le fichier, la frise peut avoir changé depuis ce rendu.
let { film, projet, children }: { film: Film; projet: string; children?: Snippet } = $props();
let duree = $state<{ jeton: string; secondes: number }>();
let introuvable = $state(false);
async function montrer() {
  introuvable = false;
  try {
    await window.studio.montage?.montrer(projet);
  } catch {
    introuvable = true;
  }
}
</script>

<div class="grid gap-2">
  <div class="flex flex-wrap items-center gap-3">
    <div class="min-w-0 flex-1">
      <h2 class="font-semibold">Dernier MP4 vérifié</h2>
      <p role="status" class="text-xs text-fg-muted">{duree?.jeton === film.jeton ? `${durationLabel(duree.secondes)} · ` : ''}720 × 1 280 · 30 images/s</p>
      <!-- svelte-ignore a11y_media_has_caption -->
      <video hidden preload="metadata" src={'/films/' + film.jeton} onloadedmetadata={(e) => { duree = { jeton: film.jeton, secondes: e.currentTarget.duration }; }}></video>
    </div>
    {@render children?.()}
    <Button size="sm" onclick={montrer}><FolderOpen size={16} aria-hidden="true" />Montrer le fichier</Button>
  </div>
  {#if introuvable}<p role="alert" class="text-sm text-danger">Film introuvable. Relance le montage.</p>{/if}
  {#if film.mode === 'separes'}<p class="text-sm text-warning">Les sous-titres sont sur une piste séparée. TikTok ne les affichera pas.</p>{/if}
</div>
