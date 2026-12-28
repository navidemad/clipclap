<script lang="ts">
import ChevronLeft from '@lucide/svelte/icons/chevron-left';
import ChevronRight from '@lucide/svelte/icons/chevron-right';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import AlertTriangle from '@lucide/svelte/icons/triangle-alert';
import { fromAction } from 'svelte/attachments';
import { STATES, type StateKey } from '@/lib/states';
import { durationLabel } from '@/lib/text';
import { tooltip } from './tooltip';
import { pastille, segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import StatusBadge from './ui/StatusBadge.svelte';

interface Shot {
  n: number;
  title?: string;
  dur: number;
  img: StateKey;
  vid: StateKey;
  image?: string;
  line: string;
  warning?: boolean;
}

let { shots: all, selected = $bindable() }: { shots: Shot[]; selected: number } = $props();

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

<!-- Sans scène à régler, un filtre vide ne ferait que charger l’écran. -->
{#if all.length>6 && issues.length}
  <div class="{segmentGroup} justify-self-start" role="group" aria-label="Filtrer les scènes">
    <button type="button" class={segment} aria-pressed={!onlyIssues} onclick={()=>filtered=false}>Toutes ({all.length})</button>
    <button type="button" class={segment} aria-pressed={onlyIssues} onclick={()=>{if(!issues.some(s=>s.n===selected))selected=issues[0].n;filtered=true}}>À régler ({issues.length})</button>
  </div>
{/if}
{#if available && content + 8 > available}
  <div class="flex items-center justify-between gap-2">
    <Button size="sm" disabled={current <= 0} title={current <= 0 ? 'Début du film' : undefined} onclick={() => move(-1)}><ChevronLeft size={16} aria-hidden="true" />Précédente</Button>
    <span class="text-xs text-fg-muted">Scène {current + 1} sur {shots.length}</span>
    <Button size="sm" disabled={current === shots.length - 1} title={current === shots.length - 1 ? 'Fin du film' : undefined} onclick={() => move(1)}>Suivante<ChevronRight size={16} aria-hidden="true" /></Button>
  </div>
{/if}
<div bind:this={strip} bind:clientWidth={available} class="relative -mx-1 overflow-x-auto p-1 pb-2" role="group" aria-label="Frise du film">
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div bind:offsetWidth={content} style:min-width={`calc(${shots.length} * 8.5rem + ${Math.max(0,shots.length-1)} * 0.5rem)`} class="flex items-start gap-2" role="group" aria-label="Scènes" onkeydown={arrows}>
    {#each shots as shot (shot.n)}
      {const duration = $derived(durationLabel(shot.dur))}
      {const status = $derived(`Image : ${STATES[shot.img].word}, vidéo : ${STATES[shot.vid].word}`)}
      <button type="button" tabindex={selected === shot.n ? 0 : -1} aria-pressed={selected === shot.n}
        aria-label="Scène {shot.n}, {duration}, {status}{shot.warning?', à regarder':''}"
        aria-describedby="{stripId}-{shot.n}" {@attach fromAction(tooltip, () => `${shot.line || 'Pas de réplique'} · ${status}`)}
        class="grid grid-cols-1 gap-2 w-34 shrink-0 rounded-md text-left"
        onclick={()=>selected = shot.n}>
        <span class="relative flex w-full flex-col overflow-hidden rounded-md bg-sunk
          aspect-[9/16] justify-between p-1
          {selected === shot.n ? 'ring-2 ring-link ring-offset-2 ring-offset-card' : ''}">
          {#if shot.image}
            <img src={shot.image} alt="" class="absolute inset-0 size-full object-cover object-top" />
          {/if}
          <span class="relative flex items-center justify-between gap-1 text-xs font-semibold">
            <span class="rounded-sm bg-sunk/85 px-1">Scène {shot.n}</span>
            <span class="rounded-sm bg-sunk/85 px-1 font-bold whitespace-nowrap tabular-nums">{duration}</span>
          </span>
          {#if !shot.image && shot.title}
            <span class="flex min-w-0 items-center justify-center gap-2 px-1 text-xs text-fg-muted">
              <Clapperboard size={16} class="shrink-0" aria-hidden="true" />
              <span class="line-clamp-2 wrap-anywhere">{shot.title}</span>
            </span>
          {/if}
          <!-- L’alerte se pose sur l’image : sous elle, elle décalerait le texte d’une seule scène. -->
          <span class="relative grid justify-items-start gap-1" aria-hidden="true">
          {#if shot.warning}<span class="{pastille} bg-warning-soft text-xs text-warning"><AlertTriangle size={14} class="shrink-0" aria-hidden="true" />À regarder</span>{/if}
          <span class="flex flex-wrap items-end gap-1">
            {#each [['Image', shot.img], ['Vidéo', shot.vid]] as const as [name, key] (name)}
              <!-- Une seule ligne : l’icône et la couleur disent l’état ici, son mot est dans l’infobulle et le nom du bouton. -->
              <span class="inline-flex rounded-full bg-sunk"><StatusBadge status={STATES[key].status} size="strip" label={name}/></span>
            {/each}
          </span>
          </span>
        </span>
        <!-- La réplique entière : tronquée, elle obligeait à ouvrir chaque scène pour la lire. « ! » reste avec son mot. -->
        <span id="{stripId}-{shot.n}" class="text-center text-xs text-balance text-fg-muted [overflow-wrap:anywhere]">{shot.line?.replace(/ (?=[!?;:»])/g, '\u00a0') || 'Pas de réplique'}</span>
      </button>
    {/each}
  </div>
</div>
