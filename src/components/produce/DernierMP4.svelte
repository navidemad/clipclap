<script lang="ts">
import FolderOpen from '@lucide/svelte/icons/folder-open';
import type { Snippet } from 'svelte';
import type { Film } from '@/lib/platform/montage';
import { durationLabel } from '@/lib/text';
import Button from '../ui/Button.svelte';

// Le dernier MP4 : ce qu’il contient et où il est. Seul le fichier est contrôlé : le titre ne doit pas faire croire que l’histoire l’est. Durée et taille se lisent dans le fichier : la frise peut avoir changé
// depuis ce rendu, et un film créé avant le passage en 1080p reste en 720p.
let { film, projet, children }: { film: Film; projet: string; children?: Snippet } = $props();
let lu = $state<{ jeton: string; secondes: number; largeur: number; hauteur: number }>();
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
      <h2 class="font-semibold">Fichier MP4 vérifié</h2>
      <p role="status" class="text-xs text-fg-muted">{lu?.jeton === film.jeton ? `${durationLabel(lu.secondes)} · ${lu.largeur.toLocaleString('fr-FR')} × ${lu.hauteur.toLocaleString('fr-FR')} · ` : ''}30 images/s</p>
      <!-- svelte-ignore a11y_media_has_caption -->
      <video hidden preload="metadata" src={'/films/' + film.jeton} onloadedmetadata={({ currentTarget: v }) => { lu = { jeton: film.jeton, secondes: v.duration, largeur: v.videoWidth, hauteur: v.videoHeight }; }}></video>
    </div>
    {@render children?.()}
    <Button size="sm" onclick={montrer}><FolderOpen size={16} aria-hidden="true" />Montrer le fichier</Button>
  </div>
  {#if introuvable}<p role="alert" class="text-sm text-danger">Film introuvable. Clique sur « Recréer le MP4 ».</p>{/if}
  {#if film.mode === 'separes'}<p class="text-sm text-warning">Les sous-titres sont sur une piste séparée. TikTok ne les affichera pas.</p>{/if}
</div>
