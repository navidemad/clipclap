<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import { libelleRetour, stepOf } from '@/lib/filmSteps';
import { type Job, production } from '@/lib/production.svelte';
import { cardState, STATES, stateWord } from '@/lib/states';
import { rangees, visuelOuvert } from '@/lib/visuels';
import StepHead from '../StepHead.svelte';
import StoryboardDialog from '../StoryboardDialog.svelte';
import { sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import StatusBadge from '../ui/StatusBadge.svelte';
import ExempleMiniature from './ExempleMiniature.svelte';
import VisuelInspecteur from './VisuelInspecteur.svelte';

// Visuels une fois les images validées (DESIGN.md, « Page Visuels ») : tout sur une page, à revoir, refaire ou reprendre.
// Avant, chaque onglet guide encore sa production.
let {
  choisi = $bindable(),
  fini,
  late,
  onview,
  onretour,
  onstudio,
}: {
  choisi: string;
  /** Toutes les vidéos sont reçues : le film se regarde, le storyboard n’apprend plus rien. */
  fini: boolean;
  late: boolean;
  onview: (src: string, video: boolean, imageKey?: string) => void;
  onretour: () => void;
  onstudio: () => void;
} = $props();
let exemple = $state('');
const visuels = $derived(rangees(production.jobs));
const ouvert = $derived(visuelOuvert(choisi, production.jobs));
const ordre = $derived([
  ...visuels.personnages.map((j) => j.out),
  ...(visuels.miniature.length || production.thumbnail ? ['mini'] : []),
  ...visuels.images.map((j) => j.out),
]);
// « Reprendre une ancienne prise » ne se promet que s’il en existe une.
const prises = $derived(ordre.some((cle) => production.takesFor(cle).length));
const titres = $derived(new Map(production.pkg?.scenes.map((s) => [s.n, s.title])));
const etat = (job: Job) => {
  const s = production.st(job);
  return cardState(!!production.ready[job.out], production.suivi(job) ? 'run' : s.st, s.pendingResult, s.collectionFailed);
};
const cadre = 'relative block aspect-[9/16] w-full overflow-hidden rounded-md bg-sunk';
const choix = 'ring-2 ring-link ring-offset-2 ring-offset-app';
</script>

{#snippet vignette(job: Job, nom: string, detail: string)}
  {const key = $derived(etat(job))}
  <button type="button" class="grid w-34 content-start gap-2 rounded-md text-left" aria-pressed={ouvert === job.out}
    aria-label="{nom}{detail ? ` : ${detail}` : ''}, {STATES[key].word}" onclick={() => (choisi = job.out)}>
    <span class="{cadre} {ouvert === job.out ? choix : ''}">
      {#if production.ready[job.out] && production.urls[job.out]}
        <!-- Entière : le visage d’une planche est tout en haut, un cadrage le couperait. -->
        <img src={production.urls[job.out]} alt="" class="size-full object-contain" />
      {/if}
      {#if key !== 'ready'}<span class="absolute bottom-1 left-1 rounded-full bg-sunk"><StatusBadge status={STATES[key].status} label={stateWord(key)} /></span>{/if}
    </span>
    <span class="grid text-xs">
      <span class="font-semibold">{nom}</span>
      {#if detail}<span class="line-clamp-2 text-fg-muted [overflow-wrap:anywhere]">{detail}</span>{/if}
    </span>
  </button>
{/snippet}

<div class="grid grid-cols-[minmax(0,1fr)_var(--panneau-large)] items-start gap-cartes">
  <div class="grid min-w-0 gap-cartes">
    <StepHead path="Visuels" title={production.imagesReady ? 'Tes visuels sont prêts' : 'Tes visuels'} sub="Choisis une image pour la refaire{prises ? ', la corriger ou reprendre une ancienne prise' : ' ou la corriger'}.">
      {#if !fini}<StoryboardDialog size="md" />{/if}
      <Button onclick={onretour}><ArrowLeft size={16} aria-hidden="true" />{libelleRetour(stepOf(fini ? 'Montage' : 'Vidéos'))}</Button>
    </StepHead>
    <!-- Côte à côte : la miniature reste visible sans défiler, même sous une longue liste d’images. -->
    <div class="flex items-start gap-sections">
    <section aria-labelledby="tChars" class="grid min-w-0 gap-bloc">
      <div class={sectionHead}><h3 id="tChars" tabindex="-1" class="text-base font-semibold">Personnages</h3></div>
      <div class="-mx-1 flex flex-wrap gap-4 p-1">
        {#each visuels.personnages as job (job.id)}{@render vignette(job, job.name ?? job.label, '')}
        {:else}<p class="text-sm text-fg-muted">Ce film réutilise des personnages sans planche à créer.</p>{/each}
      </div>
    </section>
    {#if ordre.includes('mini')}
      <section aria-labelledby="tMini" class="grid shrink-0 gap-bloc">
        <div class={sectionHead}><h3 id="tMini" class="text-base font-semibold">Miniature TikTok</h3></div>
        <div class="-mx-1 flex flex-wrap gap-4 p-1">
          {#each visuels.miniature as job (job.id)}{@render vignette(job, 'Miniature', '')}
          {:else}
            <button type="button" class="grid w-34 content-start gap-2 rounded-md text-left" aria-pressed={ouvert === 'mini'} onclick={() => (choisi = 'mini')}>
              <span class="{cadre} border-2 border-dashed border-border-strong {ouvert === 'mini' ? choix : ''}"><ExempleMiniature bind:titre={exemple} /></span>
              <span class="grid text-xs"><span class="font-semibold">Miniature</span><span class="text-fg-muted">Pas encore créée · exemple</span></span>
            </button>
          {/each}
        </div>
      </section>
    {/if}
    </div>
    <section aria-labelledby="tImages" class="grid gap-bloc">
      <div class={sectionHead}><h3 id="tImages" class="text-base font-semibold">Images de départ</h3></div>
      <div class="-mx-1 flex flex-wrap gap-4 p-1">
        {#each visuels.images as job (job.id)}{@render vignette(job, `Scène ${job.n}`, titres.get(job.n ?? 0) ?? '')}{/each}
      </div>
    </section>
  </div>
  {#key ouvert}
    <VisuelInspecteur cle={ouvert} {ordre} {exemple} {late} titre={titres.get(production.producer(ouvert)?.n ?? 0)} {onview} onchoisir={(cle) => (choisi = cle)} {onstudio} />
  {/key}
</div>
