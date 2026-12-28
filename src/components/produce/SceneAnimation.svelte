<script lang="ts">
import Loader2 from '@lucide/svelte/icons/loader-circle';
import { tick } from 'svelte';
import { propositionsVideos } from '@/lib/controles';
import { type Job, production } from '@/lib/production.svelte';
import type { Reviewed } from '@/lib/quality';
import { sceneReview } from '@/lib/sceneReview';
import { durationLabel, sentenceStart } from '@/lib/text';
import type { Verification } from '@/lib/verification.svelte';
import CompareImages from '../CompareImages.svelte';
import JobActions from '../JobActions.svelte';
import Replique from '../Replique.svelte';
import TakeHistory from '../TakeHistory.svelte';
import Thumb from '../Thumb.svelte';
import { card, pastille } from '../ui';
import AlerteScene from './AlerteScene.svelte';
import PromptMagi from './PromptMagi.svelte';
import RefaireVideo from './RefaireVideo.svelte';

// La scène choisie à l’étape Animation, en large au-dessus du film : l’image et la vidéo côte à côte, ce qui s’y dit,
// et toutes les actions en boutons. Les prises et la comparaison prennent sa place, la frise reste visible dessous.
let {
  scene,
  clip,
  late,
  verification,
  suivante,
  onretry,
  onsuivante,
  onview,
}: {
  scene: (typeof production.timeline)[number];
  clip?: Reviewed;
  late: boolean;
  verification: Verification;
  /** Prochaine scène à regarder, après celle-ci. */
  suivante?: number;
  onretry?: (n: number) => void;
  onsuivante?: (n: number) => void;
  onview: (src: string, video: boolean) => void;
} = $props();
let panneau = $state<{ vue: 'prises' | 'variante'; job: Job }>();
let lecteur = $state<HTMLVideoElement>();
let titre = $state<HTMLElement>();
let refaire = $state<RefaireVideo>();
// Signalée, la vidéo porte « Refaire » dans son alerte, à côté de « Garder ». Un seul bouton à la fois pour le même geste.
const signalee = $derived(!!clip && propositionsVideos([clip]).length > 0);
const jobOf = (id: string) => production.jobs.find((j) => j.id === id);
const im = $derived(jobOf(`img:${scene.n}`));
const vi = $derived(jobOf(`vid:${scene.n}`));
const video = $derived(vi && production.ready[vi.out] ? production.urls[vi.out] : undefined);
const lignes = $derived(sceneReview(scene, production.pkg?.chars ?? []).lines);
// Sans prise écartée, le bouton des prises n’existe pas : la première action du visuel reprend le focus.
async function fermer() {
  const ouvert = panneau?.job;
  panneau = undefined;
  await tick();
  if (ouvert) (document.getElementById(`prises-${ouvert.out}`) ?? document.getElementById(`action-${ouvert.id}`) ?? titre)?.focus();
}
/** Une seconde d’avance : un changement se juge en voyant ce qui le précède. */
function lire(temps: number) {
  if (!lecteur) return;
  lecteur.currentTime = Math.max(0, temps - 1);
  void lecteur.play().catch(() => {});
}
</script>

{#snippet actions(job: Job, nom: string)}
  {const origine = $derived(production.origine(job))}
  <section class="grid content-start gap-bloc rounded-md bg-app p-3" aria-label="{nom} de la scène {scene.n}">
    <JobActions {job} awaitingResult={late} forme="boutons" relancer={job !== vi || !signalee}
      onrefaire={job === vi && video ? () => refaire?.open() : undefined} onpanneau={(vue, choisi) => (panneau = { vue, job: choisi })}>
      <h3 class="text-sm font-semibold">{nom}{origine ? ` · ${origine}` : ''}</h3>
    </JobActions>
  </section>
{/snippet}

<section id="detail" aria-label="Inspecteur de la scène {scene.n}" class="{card} grid min-w-0 gap-bloc wrap-anywhere [--visuel:clamp(150px,calc((100dvh-750px)*9/16),320px)]">
  <header class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
    <h2 bind:this={titre} id="tScene" tabindex="-1" class="text-lg font-semibold">Scène {scene.n} : {scene.title}</h2>
    <span class="{pastille} bg-sunk tabular-nums">{durationLabel(scene.dur)}</span>
    {#if scene.change}<p class="text-sm text-fg-muted">{sentenceStart(scene.change)}</p>{/if}
  </header>
  {#if panneau?.vue === 'prises'}
    <TakeHistory job={panneau.job} onclose={fermer} />
  {:else}
    <div class="grid grid-cols-[var(--visuel)_var(--visuel)_minmax(0,1fr)] items-start gap-cartes">
      {#if im}
        <figure class="grid gap-1"><Thumb job={im} {onview} /><figcaption class="text-center text-xs text-fg-muted">Image de départ</figcaption></figure>
      {/if}
      {#if vi}
        <figure class="col-start-2 grid gap-1">
          {#if production.suivi(vi)}
            <div class="grid aspect-[9/16] place-content-center justify-items-center gap-2 rounded-md bg-sunk p-3 text-center text-sm text-info">
              <Loader2 size={32} class="animate-spin" aria-hidden="true" />{production.service(vi)} génère la vidéo
            </div>
          {:else if video}
            <!-- svelte-ignore a11y_media_has_caption -->
            <video bind:this={lecteur} id="thumb-{vi.id}" src={video} controls playsinline preload="metadata" aria-label="Vidéo de la scène {scene.n}" class="aspect-[9/16] w-full rounded-md bg-sunk object-contain"></video>
          {:else}<Thumb job={vi} {onview} />{/if}
          <figcaption class="text-center text-xs text-fg-muted">Vidéo</figcaption>
        </figure>
      {/if}
      <div class="col-start-3 grid min-w-0 content-start gap-bloc">
        {#if clip}<AlerteScene {clip} {verification} {suivante} onrefaire={() => refaire?.open()} onlire={lire} ongarde={() => (suivante ? onsuivante?.(suivante) : titre?.focus())} />{/if}
        <div class="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-controle" role="group" aria-label="Répliques de la scène">
          {#each lignes as { name, text }, i (i)}<Replique nom={name} texte={text} />{:else}<p class="text-sm text-fg-muted">Pas de réplique dans cette scène.</p>{/each}
        </div>
        <!-- Deux blocs de même hauteur : ce qui touche à la vidéo, puis à son image. -->
        <div class="grid grid-cols-2 gap-bloc">
          {#if vi}{@render actions(vi, 'Vidéo')}{/if}
          {#if im}{@render actions(im, 'Image')}{/if}
        </div>
        <PromptMagi n={scene.n} />
      </div>
    </div>
  {/if}
  {#if vi && video}<RefaireVideo bind:this={refaire} job={vi} {clip} {verification} {onretry} />{/if}
  <!-- La comparaison s’ouvre par-dessus, en grand : la fiche reste en place dessous. -->
  {#if panneau?.vue === 'variante'}<CompareImages job={panneau.job} onclose={fermer} />{/if}
</section>
