<script lang="ts">
import type { ComponentProps } from 'svelte';
import { production } from '@/lib/production.svelte';
import { sceneCount } from '@/lib/text';
import FilmPlayer from '../FilmPlayer.svelte';
import FilmStrip from '../FilmStrip.svelte';
import MixButton from '../MixButton.svelte';
import { sectionHead } from '../ui';
import Button from '../ui/Button.svelte';

// Le film scène par scène, à gauche de l’inspecteur. Une fois toutes les vidéos reçues (`fini`), le lecteur suit la
// scène choisie ; la musique et les sous-titres se règlent alors au montage.
let {
  shots,
  fini,
  selected = $bindable(),
  mixage = $bindable(),
  onpreview,
}: {
  shots: ComponentProps<typeof FilmStrip>['shots'];
  fini: boolean;
  selected: number;
  mixage: boolean;
  onpreview: () => void;
} = $props();
</script>

<section aria-labelledby="tFilm" class="grid min-w-0 grid-cols-1 gap-3">
  <div class={sectionHead}>
    <h2 id="tFilm" tabindex="-1" class="scroll-mt-8 text-lg font-semibold">Le film</h2>
    <span class="grow text-sm text-fg-muted">{sceneCount(shots.length)}{fini ? '' : ` · ${production.durationSummary}`}</span>
    <Button variant="secondary" size="sm" onclick={onpreview}>Aperçu TikTok</Button>
  </div>
  {#if fini}
    <div class="grid grid-cols-[232px_minmax(0,1fr)] items-start gap-4">
      <section aria-label="Lecture du film"><FilmPlayer inline bind:selected /></section>
      <div class="grid min-w-0 grid-cols-1 gap-3"><FilmStrip {shots} montage={false} bind:selected /></div>
    </div>
  {:else}
    <FilmStrip {shots} montage={false} bind:selected />
    <div class="flex flex-wrap items-center gap-3">
      <MixButton bind:open={mixage} />
      <span class="text-xs text-fg-muted">{production.mix.yellow ? 'Texte jaune' : 'Texte blanc'}</span>
    </div>
  {/if}
</section>
