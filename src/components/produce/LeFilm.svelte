<script lang="ts">
import Smartphone from '@lucide/svelte/icons/smartphone';
import type { ComponentProps, Snippet } from 'svelte';
import { production } from '@/lib/production.svelte';
import { sceneCount } from '@/lib/text';
import FilmStrip from '../FilmStrip.svelte';
import { sectionHead } from '../ui';
import Button from '../ui/Button.svelte';

// Le film scène par scène, à gauche de l’inspecteur pendant les visuels. L’animation a sa propre liste (`ListeScenes`).
let {
  shots,
  selected = $bindable(),
  onpreview,
  children,
}: {
  shots: ComponentProps<typeof FilmStrip>['shots'];
  selected: number;
  onpreview: () => void;
  children?: Snippet;
} = $props();
</script>

<section aria-labelledby="tFilm" class="grid min-w-0 grid-cols-1 gap-bloc">
  <div class={sectionHead}>
    <h2 id="tFilm" tabindex="-1" class="scroll-mt-8 text-lg font-semibold">Le film</h2>
    <span class="grow text-sm text-fg-muted">{sceneCount(shots.length)} · {production.durationSummary}</span>
    <Button variant="secondary" size="sm" onclick={onpreview}><Smartphone size={16} aria-hidden="true" />Aperçu TikTok</Button>
  </div>
  <FilmStrip {shots} bind:selected />
  {@render children?.()}
</section>
