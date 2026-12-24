<script lang="ts">
import type { ComponentProps, Snippet } from 'svelte';
import { stepOf, stepPath, stepTitles } from '@/lib/filmSteps';
import { styleSousTitres } from '@/lib/mix';
import { repliques } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import FilmPlayer from './FilmPlayer.svelte';
import FilmStrip from './FilmStrip.svelte';
import MixButton from './MixButton.svelte';
import MixEditor from './MixEditor.svelte';
import MusicLibrary from './MusicLibrary.svelte';
import StepHead from './StepHead.svelte';
import SubtitleEditor from './SubtitleEditor.svelte';
import { sectionHead } from './ui';
import Button from './ui/Button.svelte';

let {
  onexport,
  verifier,
  shots,
  selected = $bindable(),
  onpreview,
}: {
  onexport: () => void;
  verifier: Snippet;
  shots: ComponentProps<typeof FilmStrip>['shots'];
  selected: number;
  onpreview: () => void;
} = $props();
const etape = stepOf('Montage');
const scene = $derived(production.timeline.find((s) => s.n === selected));
// Les temps se règlent sur la vidéo reçue, entière, même si le film en coupe les blancs.
const prise = $derived(production.prises.find((s) => s.n === selected));
let mixage = $state(false);
</script>

<!-- Le lecteur s'agrandit avec la fenêtre, sans jamais pousser ses commandes sous le bas de l'écran. -->
<section aria-labelledby="tFilm" class="grid min-w-0 grid-cols-1 gap-4 [--lecteur:clamp(232px,calc((100dvh-380px)*9/16),340px)]">
  <StepHead id="tFilm" path={stepPath(etape)} title={stepTitles[etape]}>
    <!-- Pendant un réglage, « Enregistrer les réglages » est la seule action principale. -->
    {#if !mixage}
      <Button onclick={onpreview}>Aperçu TikTok</Button>
      <Button id="nextStep" variant="primary" onclick={onexport}>Passer à l’export</Button>
    {/if}
  </StepHead>
  <div class="grid grid-cols-[var(--lecteur)_minmax(0,1fr)] items-start gap-6">
    <section class="sticky top-[calc(var(--bandeau,0px)+1rem)]" aria-label="Lecture du montage">
      <FilmPlayer inline bind:selected />
    </section>
    <div class="grid min-w-0 grid-cols-1 gap-6">
      {#if mixage}<MixEditor montage onclose={() => (mixage = false)} />{:else}{@render verifier()}{/if}
      <!-- La frise reste à côté du lecteur : sous lui, cliquer une scène ne montrerait rien sur un portable. -->
      <section class="grid min-w-0 grid-cols-1 gap-3" aria-label="Séquence du film">
        <h2 class="{sectionHead} text-lg font-semibold">Scènes du film</h2>
        <!-- Un film court laisse la place de régler la scène à côté de sa vignette. -->
        <div class="grid min-w-0 gap-3 {shots.length > 0 && shots.length < 3 ? 'grid-cols-[auto_minmax(0,1fr)]' : 'grid-cols-1'}">
          <div class="grid min-w-0 grid-cols-1 content-start gap-2"><FilmStrip {shots} montage bind:selected /></div>
          {#if scene && !mixage}
            <div id="detail" tabindex="-1" class="grid min-w-0 content-start gap-2">
              <h3 id="tScene" class="text-sm font-semibold">Scène {scene.n} · {scene.title}</h3>
              {#if prise && repliques(scene.vid).length}
                {#key scene.n}<SubtitleEditor scene={prise}/>{/key}
              {/if}
            </div>
          {/if}
        </div>
      </section>
      {#if !mixage}
        <div class="grid grid-cols-2 items-start gap-6">
          <section class="grid min-w-0 gap-3 text-sm" aria-labelledby="tSousTitres">
            <div class={sectionHead}><h2 id="tSousTitres" class="grow text-lg font-semibold">Sous-titres et coupe</h2><MixButton montage bind:open={mixage} /></div>
            <p>{styleSousTitres(production.mix)}</p>
            <p class="text-xs text-fg-muted">{production.mix.couper ? 'Les blancs au début et à la fin des scènes sont coupés.' : 'Les scènes gardent leurs blancs au début et à la fin.'}</p>
          </section>
          <section class="grid min-w-0 gap-3" aria-labelledby="tMusique">
            <div class="{sectionHead} min-h-10.5"><h2 id="tMusique" class="text-lg font-semibold">Musique TikTok</h2></div>
            {#key production.pkg?.id}<MusicLibrary bilan/>{/key}
          </section>
        </div>
      {/if}
    </div>
  </div>
</section>
