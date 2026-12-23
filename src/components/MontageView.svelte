<script lang="ts">
import type { ComponentProps, Snippet } from 'svelte';
import { repliques } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import FilmPlayer from './FilmPlayer.svelte';
import FilmStrip from './FilmStrip.svelte';
import FilmSummary from './FilmSummary.svelte';
import MixButton from './MixButton.svelte';
import MixEditor from './MixEditor.svelte';
import SubtitleEditor from './SubtitleEditor.svelte';
import { sectionHead } from './ui';
import Button from './ui/Button.svelte';

let {
  onexport,
  finish,
  shots,
  selected = $bindable(),
  onpreview,
  onview,
}: {
  onexport: () => void;
  finish: Snippet;
  shots: ComponentProps<typeof FilmStrip>['shots'];
  selected: number;
  onpreview: () => void;
  onview: (src: string, video: boolean) => void;
} = $props();
const scene = $derived(production.timeline.find((s) => s.n === selected));
// Les temps se règlent sur la vidéo reçue, entière, même si le film en coupe les blancs.
const prise = $derived(production.prises.find((s) => s.n === selected));
const clip = $derived(production.urls['video:' + selected]);
let mixage = $state(false);
</script>

<section aria-labelledby="tFilm" class="grid min-w-0 grid-cols-1 gap-3">
  <div class="grid grid-cols-[232px_minmax(0,1fr)_minmax(440px,40%)] items-start gap-3">
    <section class="sticky top-[calc(var(--bandeau,0px)+1rem)]" aria-label="Lecture du montage">
      <FilmPlayer inline bind:selected />
    </section>
    <!-- Le réglage du son et du texte prend toute la colonne : le lecteur et la frise restent à côté. -->
    {#if mixage}<MixEditor onclose={() => (mixage = false)} />{:else}
    <div class="grid min-w-0 gap-3">
      <FilmSummary/>
      <div class="flex items-center justify-between gap-2">
        <Button id="nextStep" variant="primary" onclick={onexport}>Passer à l’export</Button>
        <Button size="sm" onclick={onpreview}>Aperçu TikTok</Button>
      </div>
      <div id="detail" tabindex="-1" class="grid gap-3">
        <h2 id="tFilm" class="{sectionHead} text-lg font-semibold">Sous-titres et musique</h2>
        <div class="flex flex-wrap gap-2">
          <MixButton bind:open={mixage} />
        </div>
        {#if scene}
          <div class="flex flex-wrap items-center gap-2">
            <h3 id="tScene" class="text-sm font-semibold">Scène {scene.n} · {scene.title}</h3>
            {#if clip}<Button variant="ghost" size="sm" onclick={()=>onview(clip,true)}>Voir la vidéo, scène {scene.n}</Button>{/if}
          </div>
          {#if prise && repliques(scene.vid).length}
            {#key scene.n}<SubtitleEditor scene={prise}/>{/key}
          {/if}
        {/if}
        {@render finish()}
      </div>
    </div>
    {/if}
    <section class="grid min-w-0 grid-cols-1 gap-2" aria-label="Séquence du film">
      <h2 class="{sectionHead} text-lg font-semibold">Scènes du film</h2>
      <FilmStrip {shots} montage bind:selected />
    </section>
  </div>
</section>
