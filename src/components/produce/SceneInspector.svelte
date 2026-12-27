<script lang="ts">
import { tick } from 'svelte';
import { repliques } from '@/lib/parse';
import { type Job, production } from '@/lib/production.svelte';
import { durationLabel, sentenceStart } from '@/lib/text';
import CompareImages from '../CompareImages.svelte';
import JobActions from '../JobActions.svelte';
import SubtitleEditor from '../SubtitleEditor.svelte';
import TakeHistory from '../TakeHistory.svelte';
import Thumb from '../Thumb.svelte';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import PromptMagi from './PromptMagi.svelte';

// Inspecteur de la scène choisie dans la frise : son image, sa vidéo, ses sous-titres. Les prises et la comparaison
// d’une variante prennent la place de la fiche, sans dialogue : la frise reste visible.
let {
  scene,
  alerts,
  late,
  onmontage,
  onview,
}: {
  scene: (typeof production.timeline)[number];
  alerts: string[];
  late: boolean;
  /** Film fini : les sous-titres se règlent au montage, à côté du lecteur. */
  onmontage?: () => void;
  onview: (src: string, video: boolean) => void;
} = $props();
let panneau = $state<{ vue: 'prises' | 'variante'; job: Job }>();
// Fermer rend la fiche et le focus au menu qui a ouvert le panneau.
async function fermer() {
  const ouvert = panneau;
  panneau = undefined;
  await tick();
  if (ouvert) document.getElementById(`menu-${ouvert.job.id}`)?.focus();
}
const jobOf = (id: string) => production.jobs.find((j) => j.id === id);
// Les temps se règlent sur la vidéo reçue, entière, même si le film en coupe les blancs.
const prise = $derived(production.prises.find((s) => s.n === scene.n));
const im = $derived(jobOf(`img:${scene.n}`));
const vi = $derived(jobOf(`vid:${scene.n}`));
</script>

<!-- Inspecteur de la scène : il suit la page tant que la frise est à l'écran, sans passer sous la file de production repliée -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier sur les petites hauteurs) -->
<section id="detail" aria-label="Inspecteur de la scène {scene.n}" tabindex="0"
  class="{card} sticky top-[calc(var(--bandeau,0px)+1rem)] col-start-2 row-span-4 row-start-1 grid max-h-[calc(100dvh-var(--bandeau,0px)-5rem)] scroll-pt-20 gap-2 overflow-y-auto">
  <!-- Le titre reste en haut quand la fiche défile : on sait toujours quelle scène on règle. -->
  <header class="sticky -top-5 z-10 -mx-5 -mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1 bg-card px-5 pt-5 pb-2">
    <h2 id="tScene" class="text-lg font-semibold">Scène {scene.n} : {scene.title}</h2>
    <span class="rounded-full bg-sunk px-2.5 py-0.5 text-xs font-bold">{durationLabel(scene.dur)}</span>
  </header>
  {#if panneau?.vue === 'prises'}
    <TakeHistory job={panneau.job} onclose={fermer} />
  {:else if panneau}
    <CompareImages job={panneau.job} onclose={fermer} />
  {:else}
  {#if alerts.length}
    <Notice tone="warning" title="Qualité à vérifier">
      {#each alerts as alert (alert)}<p>{alert}</p>{/each}
    </Notice>
  {/if}
  {#if scene.change}<p class="text-sm text-fg-muted">{sentenceStart(scene.change)}</p>{/if}
  {#each [[im, 'Image'], [vi, 'Vidéo']] as const as [j, titre] (titre)}
    {#if j}
      {const origine=$derived(production.origine(j))}
      <div class="grid grid-cols-[72px_minmax(0,1fr)] items-start gap-2 rounded-md bg-app p-2 [overflow-wrap:anywhere]">
        <Thumb job={j} {onview} />
        <div class="grid gap-2">
          <h3 class="text-sm font-semibold">{titre}{origine ? ` · ${origine}` : ''}</h3>
          <JobActions awaitingResult={late} job={j} onpanneau={(vue, job) => (panneau = { vue, job })} />
          {#if j.kind === 'image' && j.refs.length}<p class="text-xs text-fg-muted">Avec : {j.refs.map(production.refLabel).join(', ')}</p>{/if}
        </div>
      </div>
    {/if}
  {/each}
  {#key `${production.pkg?.id}:${scene.n}`}<PromptMagi n={scene.n} />{/key}
  {#if vi && prise && production.ready[vi.out] && repliques(scene.vid).length}
  {#if onmontage}
    <Button variant="ghost" size="sm" class="justify-self-start" onclick={onmontage}>Régler les sous-titres au montage</Button>
  {:else}
  {#key production.pkg?.id+vi.out+production.st(vi).at}
  <SubtitleEditor scene={prise}/>
  {/key}
  {/if}
  {/if}
  {/if}
</section>
