<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import type { ComponentProps, Snippet } from 'svelte';
import { stepOf, stepPath, stepTitles } from '@/lib/filmSteps';
import { defaultMix, type Mix, styleSousTitres } from '@/lib/mix';
import { repliques, subtitleCues } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import FilmPlayer from './FilmPlayer.svelte';
import FriseTemps from './FriseTemps.svelte';
import MixButton from './MixButton.svelte';
import MixEditor from './MixEditor.svelte';
import StepHead from './StepHead.svelte';
import SubtitleEditor from './SubtitleEditor.svelte';
import { sectionHead } from './ui';
import Button from './ui/Button.svelte';

let {
  onexport,
  verifier,
  shots,
  selected = $bindable(),
}: {
  onexport: () => void;
  verifier: Snippet;
  shots: ComponentProps<typeof FriseTemps>['shots'];
  selected: number;
  /** Encore passé par `ProduceView`, sans effet : la miniature se juge dans son studio. */
  onpreview?: () => void;
} = $props();
const etape = stepOf('Montage');
const scene = $derived(production.timeline.find((s) => s.n === selected));
// Les temps se règlent sur la vidéo reçue, entière, même si le film en coupe les blancs.
const prise = $derived(production.prises.find((s) => s.n === selected));
const cues = $derived(subtitleCues(production.timeline));
let lecteur = $state<FilmPlayer>();
let mixage = $state(false);
// Le style en cours de réglage se voit dans le lecteur, sur le vrai film.
let essai = $state<Mix>({ ...defaultMix });
</script>

<!-- Le lecteur prend la hauteur que laissent l'en-tête, la frise et la file : tout tient sans défiler. -->
<section aria-labelledby="tFilm" class="grid min-w-0 grid-cols-1 gap-cartes [--lecteur:clamp(212px,calc((100dvh-474px)*9/16),520px)]">
  <StepHead id="tFilm" path={stepPath(etape)} title={stepTitles[etape]}>
    <!-- Pendant un réglage, « Enregistrer les réglages » est la seule action principale. -->
    {#if !mixage}<Button id="nextStep" variant="primary" onclick={onexport}><ArrowRight size={16} aria-hidden="true" />Passer à l’export</Button>{/if}
  </StepHead>
  <div class="grid grid-cols-[var(--lecteur)_minmax(0,1fr)] items-start gap-sections">
    <section class="sticky top-sous-bandeau" aria-label="Lecture du montage">
      <FilmPlayer bind:this={lecteur} inline frise mix={mixage ? essai : production.mix} bind:selected />
    </section>
    {#if mixage}<div class="min-w-0"><MixEditor montage bind:draft={essai} onmontrer={(t) => lecteur?.aller(t)} onclose={() => (mixage = false)} /></div>
    {:else}
      <div class="grid min-w-0 grid-cols-2 items-start gap-sections">
        {@render verifier()}
        <div class="grid min-w-0 grid-cols-1 gap-sections">
          <section class="grid min-w-0 gap-bloc text-sm" aria-labelledby="tSousTitres">
            <div class={sectionHead}><h2 id="tSousTitres" class="grow text-lg font-semibold">Sous-titres et coupe</h2><MixButton montage bind:open={mixage} /></div>
            <p>{styleSousTitres(production.mix)}</p>
            <p class="text-xs text-fg-muted">{production.mix.couper ? 'Les blancs au début et à la fin des scènes sont coupés, sauf quand un geste sans parole y est prévu.' : 'Les scènes gardent leurs blancs au début et à la fin.'}</p>
          </section>
          {#if scene}
            <div id="detail" tabindex="-1" class="grid min-w-0 gap-bloc">
              <h2 id="tScene" class="{sectionHead} text-lg font-semibold">Scène {scene.n} · {scene.title}</h2>
              {#if prise && repliques(scene.vid).length}
                {#key scene.n}<SubtitleEditor scene={prise}/>{/key}
              {:else}<p class="text-sm text-fg-muted">Pas de réplique dans cette scène.</p>{/if}
            </div>
          {/if}
        </div>
      </div>
    {/if}
  </div>
  <FriseTemps {shots} {cues} bind:selected temps={lecteur?.instant() ?? 0} resume={production.durationSummary} onaller={(t) => lecteur?.aller(t)} />
</section>
