<script lang="ts">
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
import { card, hint, pastille } from '../ui';
import AlerteScene from './AlerteScene.svelte';
import LecteurScene from './LecteurScene.svelte';
import PromptMagi from './PromptMagi.svelte';
import RefaireVideo from './RefaireVideo.svelte';

// La scène choisie à l’étape Animation, à droite de la liste : sa vidéo en grand au milieu, puis ce qui s’y dit et ses actions.
// L’image, déjà validée, tient dans une petite carte. Les prises prennent la place de la fiche, la liste reste visible.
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
let lecteur = $state<LecteurScene>();
let titre = $state<HTMLElement>();
let refaire = $state<RefaireVideo>();
// Signalée, la vidéo porte « Refaire » dans son alerte, à côté de « Garder ». Un seul bouton à la fois pour le même geste.
const signalee = $derived(!!clip && propositionsVideos([clip]).length > 0);
const jobOf = (id: string) => production.jobs.find((j) => j.id === id);
const im = $derived(jobOf(`img:${scene.n}`));
const vi = $derived(jobOf(`vid:${scene.n}`));
const video = $derived(!!vi && production.ready[vi.out]);
const dependances = $derived(im && production.ready[im.out] ? production.suites(im)?.resume : undefined);
const lignes = $derived(sceneReview(scene, production.pkg?.chars ?? []).lines);
// Les actions de l’image sont dans son menu, qui reprend le focus. Sans prise écartée, le bouton des prises de la vidéo
// n’existe pas : sa première action le reprend.
async function fermer() {
  const ouvert = panneau?.job;
  panneau = undefined;
  await tick();
  if (!ouvert) return;
  const reperes = [`menu-${ouvert.id}`, `prises-${ouvert.out}`, `action-${ouvert.id}`];
  (reperes.map((id) => document.getElementById(id)).find(Boolean) ?? titre)?.focus();
}
</script>

{#snippet titreMedia(job: Job, nom: string)}
  {const origine = $derived(production.origine(job))}
  <h3 class="text-sm font-semibold">{nom}{origine ? ` · ${origine}` : ''}</h3>
{/snippet}

<section id="detail" aria-label="Inspecteur de la scène {scene.n}" class="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)] gap-cartes wrap-anywhere {panneau?.vue === 'prises' ? 'grid-cols-1' : 'grid-cols-[minmax(0,1fr)_var(--panneau-large)]'}">
  {#if panneau?.vue === 'prises'}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div tabindex="0" role="region" aria-label="Prises de la scène {scene.n}" class="{card} min-h-0 overflow-y-auto"><TakeHistory job={panneau.job} onclose={fermer} /></div>
  {:else}
    <LecteurScene bind:this={lecteur} n={scene.n} video={vi} image={im} {onview} />
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div tabindex="0" role="region" aria-label="Fiche de la scène {scene.n}" class="{card} grid min-h-0 content-start gap-bloc overflow-y-auto">
      <header class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 bind:this={titre} id="tScene" tabindex="-1" class="text-lg font-semibold">Scène {scene.n} : {scene.title}</h2>
        <span class="{pastille} bg-sunk tabular-nums">{durationLabel(scene.dur)}</span>
        {#if scene.change}<p class="w-full text-sm text-fg-muted">{sentenceStart(scene.change)}</p>{/if}
      </header>
      {#if clip}<AlerteScene {clip} {verification} {suivante} onrefaire={() => refaire?.open()} onlire={(t) => lecteur?.lire(t)} ongarde={() => (suivante ? onsuivante?.(suivante) : titre?.focus())} />{/if}
      {#if vi}
        <section class="grid gap-bloc" aria-label="Vidéo de la scène {scene.n}">
          <JobActions job={vi} awaitingResult={late} forme="boutons" relancer={!signalee}
            onrefaire={video ? () => refaire?.open() : undefined} onpanneau={(vue, choisi) => (panneau = { vue, job: choisi })}>
            {@render titreMedia(vi, 'Vidéo')}
          </JobActions>
          {#if production.running && !production.suivi(vi)}<p class={hint}>{video ? 'Refaire' : 'Générer'} attend la fin de la production.</p>{/if}
        </section>
      {/if}
      <div class="grid gap-controle" role="group" aria-label="Répliques de la scène">
        {#each lignes as { name, text }, i (i)}<Replique nom={name} texte={text} />{:else}<p class="text-sm text-fg-muted">Pas de réplique dans cette scène.</p>{/each}
      </div>
      {#if im}
        <section class="grid grid-cols-[var(--colonne-vignette)_minmax(0,1fr)] items-start gap-bloc rounded-md bg-app p-3" aria-label="Image de la scène {scene.n}">
          <Thumb job={im} {onview} />
          <div class="grid min-w-0 content-start gap-1">
            {#if production.ready[im.out]}
              <JobActions job={im} awaitingResult={late} forme="menu" onpanneau={(vue, choisi) => (panneau = { vue, job: choisi })}>{@render titreMedia(im, 'Image de départ')}</JobActions>
            {:else}
              {@render titreMedia(im, 'Image de départ')}
              <JobActions job={im} awaitingResult={late} onpanneau={(vue, choisi) => (panneau = { vue, job: choisi })} />
            {/if}
            {#if dependances}<p class={hint}>{dependances}</p>{/if}
          </div>
        </section>
      {/if}
      <PromptMagi n={scene.n} />
    </div>
  {/if}
  {#if vi && video}<RefaireVideo bind:this={refaire} job={vi} {clip} {verification} {onretry} />{/if}
  <!-- La comparaison s’ouvre par-dessus, en grand : la fiche reste en place dessous. -->
  {#if panneau?.vue === 'variante'}<CompareImages job={panneau.job} onclose={fermer} />{/if}
</section>
