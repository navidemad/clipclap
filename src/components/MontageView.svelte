<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import Captions from '@lucide/svelte/icons/captions';
import { type ComponentProps, type Snippet, tick, untrack } from 'svelte';
import { stepOf, stepPath, stepTitles } from '@/lib/filmSteps';
import { defaultMix, type Mix, styleSousTitres } from '@/lib/mix';
import { repliques, subtitleCues } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import type { Verification } from '@/lib/verification.svelte';
import FilmPlayer from './FilmPlayer.svelte';
import FriseTemps from './FriseTemps.svelte';
import MixButton from './MixButton.svelte';
import MixEditor from './MixEditor.svelte';
import StepHead from './StepHead.svelte';
import SubtitleEditor from './SubtitleEditor.svelte';
import { hint, sectionHead } from './ui';
import Button from './ui/Button.svelte';

let {
  onexport,
  verifier,
  shots,
  selected = $bindable(),
  verification,
  aRevoir,
}: {
  onexport: () => void;
  /** Reçoit de quoi lire un moment d’une scène dans le lecteur. */
  verifier: Snippet<[(n: number, temps: number) => void]>;
  shots: ComponentProps<typeof FriseTemps>['shots'];
  selected: number;
  verification: Pick<Verification, 'propositions'>;
  /** Scène choisie à l’export pour être revue ici. */
  aRevoir?: number;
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
// Les problèmes à trancher prennent la place des sous-titres.
const points = $derived(verification.propositions().length);
// Une scène choisie à l’export sans aucune carte : ce sont ses sous-titres qui demandent un regard.
const sansCarte = $derived(selected === aRevoir && !verification.propositions(false).some((p) => p.n === aRevoir));
// Sous-titres montrés à côté des problèmes : le créateur les a demandés ou s’en sert.
let ouverts = $state(untrack(() => sansCarte));
let colonne = $state<HTMLElement>();
const enReglage = () => !!colonne?.querySelector('details[open]');
// Sans problème, seul un volet ouvert compte : une vérification qui trouve quelque chose ne doit pas le refermer en pleine saisie.
$effect(() => {
  void selected;
  if (!points) ouverts = untrack(() => sansCarte || enReglage());
});
async function montrer(oui: boolean) {
  ouverts = oui;
  await tick();
  document.getElementById(oui ? 'ouvrirMixage' : 'montrerSousTitres')?.focus({ preventScroll: true });
}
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
    {#if mixage}<div class="min-w-0"><MixEditor montage bind:draft={essai} onmontrer={(t) => lecteur?.aller(t)} onclose={() => { mixage = false; ouverts = points > 0; }} /></div>
    {:else}
      {const cote = $derived(!points || ouverts)}
      <div class="{cote ? 'grid grid-cols-2' : 'flex justify-between'} min-w-0 items-start gap-sections">
        <div class={cote ? 'min-w-0' : 'max-w-[820px] min-w-0 grow [--colonne-vignette:96px]'}>{@render verifier((n, temps) => lecteur?.voir(n, temps))}</div>
        {#if !cote}
          <div class="grid max-w-72 shrink-0 justify-items-end gap-2 text-right">
            <Button id="montrerSousTitres" size="sm" variant="ghost" onclick={() => montrer(true)}><Captions size={16} aria-hidden="true" />Régler les sous-titres</Button>
            <p class={hint}>Ils reviennent une fois ces points réglés.</p>
          </div>
        {:else}<div bind:this={colonne} class="grid min-w-0 grid-cols-1 gap-sections" ontogglecapture={() => { ouverts = points ? true : enReglage(); }}>
          <section class="grid min-w-0 gap-bloc text-sm" aria-labelledby="tSousTitres">
            <div class={sectionHead}><h2 id="tSousTitres" class="grow text-lg font-semibold">Sous-titres et coupe</h2>{#if points}<Button size="sm" variant="ghost" onclick={() => montrer(false)}>Masquer</Button>{/if}<MixButton montage bind:open={mixage} /></div>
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
        </div>{/if}
      </div>
    {/if}
  </div>
  <FriseTemps {shots} {cues} bind:selected temps={lecteur?.instant() ?? 0} resume={production.durationSummary} onaller={(t) => lecteur?.aller(t)} />
</section>
