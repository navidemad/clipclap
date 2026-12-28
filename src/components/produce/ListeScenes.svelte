<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import Smartphone from '@lucide/svelte/icons/smartphone';
import AlertTriangle from '@lucide/svelte/icons/triangle-alert';
import type { ComponentProps } from 'svelte';
import { production } from '@/lib/production.svelte';
import { STATES, stateWord } from '@/lib/states';
import { durationLabel, elapsed, sceneCount } from '@/lib/text';
import type FilmStrip from '../FilmStrip.svelte';
import { pastille, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import StatusBadge from '../ui/StatusBadge.svelte';

// Le film à l’étape Animation : une ligne par scène, avec l’état de sa vidéo en toutes lettres.
// La liste défile seule : le lecteur et la scène choisie restent en place à côté.
let {
  shots,
  selected = $bindable(),
  onpreview,
}: {
  shots: ComponentProps<typeof FilmStrip>['shots'];
  selected: number;
  onpreview: () => void;
} = $props();
let liste: HTMLDivElement;
const duree = $derived(shots.reduce((t, s) => t + s.dur, 0));
const departs = $derived(
  new Map(
    production.jobs.flatMap((j) => (j.kind === 'video' && j.n && production.suivi(j) ? [[j.n, production.suivi(j)?.since ?? 0]] : [])),
  ),
);
let now = $state(Date.now());
$effect(() => {
  if (!departs.size) return;
  now = Date.now();
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
// La scène peut aussi être choisie depuis la file ou l’alerte : la montrer sans faire bouger le reste de la page.
$effect(() => {
  const ligne = liste.querySelectorAll('button')[shots.findIndex((s) => s.n === selected)];
  if (!ligne) return;
  const haut = ligne.offsetTop - 4;
  const bas = ligne.offsetTop + ligne.offsetHeight + 4;
  if (haut < liste.scrollTop) liste.scrollTop = haut;
  else if (bas > liste.scrollTop + liste.clientHeight) liste.scrollTop = bas - liste.clientHeight;
});
function fleches(e: KeyboardEvent) {
  const i = shots.findIndex((s) => s.n === selected);
  const cible = { ArrowUp: i - 1, ArrowLeft: i - 1, ArrowDown: i + 1, ArrowRight: i + 1, Home: 0, End: shots.length - 1 }[e.key];
  if (cible === undefined) return;
  e.preventDefault();
  if (!shots[cible]) return;
  selected = shots[cible].n;
  liste.querySelectorAll('button')[cible].focus({ preventScroll: true });
}
</script>

<section aria-labelledby="tFilm" class="grid min-h-0 min-w-0 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] gap-bloc">
  <div class={sectionHead}>
    <h2 id="tFilm" tabindex="-1" class="text-lg font-semibold">Le film</h2>
    <span class="grow text-sm text-fg-muted">{sceneCount(shots.length)} · {durationLabel(duree)}</span>
    <Button size="sm" onclick={onpreview}><Smartphone size={16} aria-hidden="true" />Aperçu TikTok</Button>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div bind:this={liste} class="relative -mx-1 grid grid-cols-1 content-start gap-controle overflow-y-auto p-1" role="group" aria-label="Liste des scènes" onkeydown={fleches}>
    {#each shots as shot (shot.n)}
      {const choisie = $derived(shot.n === selected)}
      {const depart = $derived(departs.get(shot.n))}
      <button type="button" tabindex={choisie ? 0 : -1} aria-pressed={choisie}
        aria-label="Scène {shot.n}, {durationLabel(shot.dur)}, Image : {STATES[shot.img].word}, vidéo : {STATES[shot.vid].word}{shot.warning ? ', à regarder' : ''}"
        class="flex min-w-0 items-center gap-bloc rounded-md p-2 text-left {choisie ? 'bg-accent-soft ring-2 ring-link' : 'bg-card hover:bg-card-hover'}"
        onclick={() => (selected = shot.n)}>
        <span class="grid aspect-[9/16] w-13 shrink-0 place-items-center overflow-hidden rounded-sm bg-sunk text-fg-muted">
          {#if shot.image}<img src={shot.image} alt="" class="size-full object-cover" />{:else}<Clapperboard size={16} aria-hidden="true" />{/if}
        </span>
        <span class="grid min-w-0 grow grid-cols-1 gap-1">
          <span class="flex items-baseline gap-2 text-sm">
            <b class="min-w-0 grow truncate font-semibold">{shot.n}{shot.title ? ` · ${shot.title}` : ''}</b>
            <span class="shrink-0 text-xs text-fg-muted tabular-nums">{durationLabel(shot.dur)}</span>
          </span>
          <span class="truncate text-xs text-fg-muted">{shot.line || 'Pas de réplique'}</span>
          <span class="flex flex-wrap items-center gap-2 text-xs">
            {#if shot.warning}<span class="{pastille} bg-warning-soft text-warning"><AlertTriangle size={14} class="shrink-0" aria-hidden="true" />À regarder</span>
            {:else}<StatusBadge status={STATES[shot.vid].status} label={stateWord(shot.vid)} />{/if}
            {#if depart}<span class="text-fg-muted tabular-nums">{elapsed(depart, now)}</span>{/if}
            {#if shot.img !== 'ready'}<StatusBadge status={STATES[shot.img].status} label="Image {STATES[shot.img].word}" />{/if}
          </span>
        </span>
      </button>
    {/each}
  </div>
</section>
