<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import { STATES, type StateKey } from '@/lib/states';
import { durationLabel } from '@/lib/text';
import { tooltip } from './tooltip';
import { segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import StatusBadge from './ui/StatusBadge.svelte';

interface Shot {
  n: number;
  title?: string;
  dur: number;
  img: StateKey;
  vid: StateKey;
  image?: string;
  clip?: string;
  line: string;
  warning?: boolean;
}

let { shots: all, selected = $bindable(), montage }: { shots: Shot[]; selected: number; montage: boolean } = $props();

const issues = $derived(all.filter((s) => [s.img, s.vid].some((key) => ['err', 'late', 'unfound', 'blocked'].includes(key))));
let filtered = $state(false);
const onlyIssues = $derived(filtered && issues.some((s) => s.n === selected));
const shots = $derived(onlyIssues ? issues : all);
$effect(() => {
  if (filtered && !onlyIssues) filtered = false;
});
const stripId = $props.id();
let strip: HTMLDivElement;
let available = $state(0);
let content = $state(0);

// Le navigateur peut laisser un bouton partiellement visible après le déplacement du focus.
// Ne faire défiler que la frise, sans déplacer l’inspecteur ni le reste de la page.
function reveal(button: HTMLButtonElement) {
  const left = button.offsetLeft - 4;
  const right = button.offsetLeft + button.offsetWidth + 4;
  if (left < strip.scrollLeft) strip.scrollLeft = left;
  else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth;
}

const current = $derived(shots.findIndex((shot) => shot.n === selected));
// Une sélection peut aussi venir du bilan, de l’inspecteur ou de la réouverture du projet.
$effect(() => {
  if (!available || !content) return;
  const button = strip.querySelectorAll('button')[current];
  if (button) reveal(button);
});
function move(step: number) {
  const button = strip.querySelectorAll('button')[current + step];
  button?.click();
}
function arrows(event: KeyboardEvent) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const buttons = Array.from((event.currentTarget as HTMLElement).querySelectorAll('button'));
  const i =
    event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? buttons.length - 1
        : buttons.indexOf(event.target as HTMLButtonElement) + (event.key === 'ArrowRight' ? 1 : -1);
  if (!buttons[i]) return;
  event.preventDefault();
  selected = shots[i].n;
  buttons[i].focus({ preventScroll: true });
}
</script>

 {#if all.length>6 && !montage}
  <div class="{segmentGroup} justify-self-start" role="group" aria-label="Filtrer les scènes">
    <button type="button" class={segment} aria-pressed={!onlyIssues} onclick={()=>filtered=false}>Toutes ({all.length})</button>
    <button type="button" class={segment} aria-pressed={onlyIssues} disabled={!issues.length} title={!issues.length?'Aucune scène à régler':undefined}
      onclick={()=>{if(!issues.some(s=>s.n===selected))selected=issues[0].n;filtered=true}}>À régler ({issues.length})</button>
  </div>
{/if}
{#if available && content + 8 > available}
  <div class="flex items-center justify-between gap-2">
    <Button size="sm" disabled={current <= 0} title={current <= 0 ? 'Début du film' : undefined} onclick={() => move(-1)}>← Précédente</Button>
    <span class="text-xs text-fg-muted">Scène {current + 1} sur {shots.length}</span>
    <Button size="sm" disabled={current === shots.length - 1} title={current === shots.length - 1 ? 'Fin du film' : undefined} onclick={() => move(1)}>Suivante →</Button>
  </div>
{/if}
<div bind:this={strip} bind:clientWidth={available} class="relative overflow-x-auto p-1 pb-2" role="group" aria-label="Frise du film">
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div bind:offsetWidth={content} style:min-width={`calc(${shots.length} * 8.5rem + ${Math.max(0,shots.length-1)} * ${montage ? 0.5 : 0.375}rem)`} class="flex items-start {montage ? 'gap-2' : 'gap-1.5'}" role="group" aria-label="Scènes" onkeydown={arrows}>
    {#each shots as shot (shot.n)}
      {@const duration = durationLabel(shot.dur)}
      {@const status = `Image : ${STATES[shot.img].word}, vidéo : ${STATES[shot.vid].word}`}
      <button type="button" tabindex={selected === shot.n ? 0 : -1} aria-pressed={selected === shot.n}
        aria-label="Scène {shot.n}, {duration}, {status}{shot.warning?', à vérifier':''}"
        aria-describedby="{stripId}-{shot.n}" use:tooltip={`${shot.line || 'Pas de réplique'} · ${status}`}
        class="grid grid-cols-1 gap-2 rounded-md text-left {montage ? 'min-w-34 max-w-48 flex-1' : 'min-w-34'}"
        style:flex={montage ? undefined : `${Math.max(shot.dur,1)} 1 0`}
        onclick={()=>selected = shot.n}>
        <span class="relative flex w-full flex-col overflow-hidden rounded-md bg-sunk
          {montage ? 'aspect-[9/16] justify-end' : 'h-28 justify-between p-1'}
          {selected === shot.n ? 'ring-2 ring-link ring-offset-2 ring-offset-card' : ''}">
          {#if shot.image}
            <img src={shot.image} alt="" class="absolute inset-0 size-full object-cover object-top" />
          {:else if montage && shot.clip}
            <video muted playsinline preload="metadata" src={shot.clip} class="absolute inset-0 size-full object-cover object-top"></video>
          {/if}
          <span class="relative flex items-center justify-between gap-1 text-xs font-semibold {montage ? 'bg-linear-to-t from-sunk/95 to-transparent px-2.5 pt-8 pb-1' : ''}">
            <span class="rounded-sm bg-sunk/85 px-1">Scène {shot.n}</span>
            <span class="rounded-sm bg-sunk/85 px-1 font-bold whitespace-nowrap tabular-nums">{duration}</span>
          </span>
          {#if !montage && !shot.image && shot.title}
            <span class="flex min-w-0 items-center justify-center gap-2 px-1 text-xs text-fg-muted">
              <Clapperboard size={16} class="shrink-0" aria-hidden="true" />
              <span class="line-clamp-2 wrap-anywhere">{shot.title}</span>
            </span>
          {/if}
          {#if montage}
            <span class="relative flex bg-sunk/95 px-2.5 pt-1 pb-2.5">
              <StatusBadge status={STATES[shot.vid].status} size="sm" />
            </span>
          {:else}
            <span class="relative flex flex-wrap gap-1 items-end" aria-hidden="true">
              {#each [['Image', shot.img], ['Vidéo', shot.vid]] as const as [name, key] (name)}
                {@const detail = ['late','unfound','err','blocked','run'].includes(key) ? STATES[key].word : undefined}
                <span class="inline-flex bg-sunk {detail?'rounded-md':'rounded-full'}"><StatusBadge status={STATES[key].status} size="strip" label={name} {detail}/></span>
              {/each}
            </span>
          {/if}
        </span>
        {#if shot.warning}<span class="rounded-md bg-warning-soft px-2 py-1 text-xs font-semibold text-warning">Qualité à vérifier</span>{/if}
        <span id="{stripId}-{shot.n}" class="text-xs text-fg-muted [overflow-wrap:anywhere] {montage ? 'line-clamp-3' : 'line-clamp-2 rounded-sm bg-input px-2 py-1'}">{shot.line || 'Pas de réplique'}</span>
      </button>
    {/each}
  </div>
</div>
