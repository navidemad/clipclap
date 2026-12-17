<script lang="ts">
import type { ComponentProps, Snippet } from 'svelte';
import { repliques } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import FilmPlayer from './FilmPlayer.svelte';
import FilmStrip from './FilmStrip.svelte';
import MixEditor from './MixEditor.svelte';
import SubtitleEditor from './SubtitleEditor.svelte';
import { sectionHead } from './ui';
import Button from './ui/Button.svelte';

let {
  status,
  finish,
  shots,
  selected = $bindable(),
  onpreview,
  onview,
}: {
  status: Snippet;
  finish: Snippet;
  shots: ComponentProps<typeof FilmStrip>['shots'];
  selected: number;
  onpreview: () => void;
  onview: (src: string, video: boolean) => void;
} = $props();
const scene = $derived(production.timeline.find((s) => s.n === selected));
const clip = $derived(production.urls['video:' + selected]);
</script>

<section aria-labelledby="tFilm" class="grid min-w-0 grid-cols-1 gap-3">
  <div class="grid grid-cols-[232px_minmax(0,1fr)] items-start gap-4">
    <section class="sticky top-[calc(var(--bandeau,0px)+1rem)]" aria-label="Lecture du montage">
      <FilmPlayer inline bind:selected />
    </section>
    <div class="grid min-w-0 gap-3">
      {@render status()}
      <div id="detail" tabindex="-1" class="grid gap-3">
        <h2 id="tFilm" class="{sectionHead} text-lg font-semibold">Sous-titres et musique</h2>
        <div class="flex flex-wrap gap-2">
          <MixEditor/>
          <Button size="sm" onclick={onpreview}>Aperçu TikTok</Button>
        </div>
        {#if scene}
          <div class="flex flex-wrap items-center gap-2">
            <h3 id="tScene" class="text-sm font-semibold">Scène {scene.n} · {scene.title}</h3>
            {#if clip}<Button variant="ghost" size="sm" onclick={()=>onview(clip,true)}>Voir la vidéo, scène {scene.n}</Button>{/if}
          </div>
          {#if repliques(scene.vid).length}
            {#key scene.n}<SubtitleEditor {scene}/>{/key}
          {/if}
        {/if}
        {@render finish()}
      </div>
    </div>
  </div>
  <FilmStrip {shots} montage bind:selected />
</section>
