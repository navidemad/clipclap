<script lang="ts">
import Pause from '@lucide/svelte/icons/pause';
import Play from '@lucide/svelte/icons/play';

// Toute l’image lance ou arrête la lecture, comme sur le téléphone. Pendant la lecture, « pause » n’apparaît qu’au survol et au clavier.
let { playing, onclick }: { playing: boolean; onclick: () => void } = $props();
const Icon = $derived(playing ? Pause : Play);
</script>

<button type="button" class="group absolute inset-0 grid size-full cursor-pointer place-items-center focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-link" {onclick}
  aria-label={playing ? 'Pause' : 'Lire le film'}>
  <span class="grid size-16 place-items-center rounded-full bg-app/70 text-fg move {playing ? 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100' : ''}"><Icon size={32} class="fill-current" aria-hidden="true" /></span>
</button>
