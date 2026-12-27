<script lang="ts">
import Play from '@lucide/svelte/icons/play';

// Toute l’image lance ou arrête la lecture, comme sur le téléphone. Le symbole s’efface pendant la lecture.
let {
  playing,
  doublon = false,
  onclick,
}: {
  playing: boolean;
  /** Un vrai bouton est déjà à côté : celui-ci ne sert qu’à la souris. */
  doublon?: boolean;
  onclick: () => void;
} = $props();
</script>

<button type="button" class="absolute inset-0 grid size-full cursor-pointer place-items-center" {onclick}
  onmousedown={(e) => { if (doublon) e.preventDefault(); }}
  tabindex={doublon ? -1 : undefined} aria-hidden={doublon ? 'true' : undefined} aria-label={doublon ? undefined : playing ? 'Pause' : 'Lire le film'}>
  {#if !playing}<span class="grid size-16 place-items-center rounded-full bg-app/70 text-fg"><Play size={32} class="fill-current" aria-hidden="true" /></span>{/if}
</button>
