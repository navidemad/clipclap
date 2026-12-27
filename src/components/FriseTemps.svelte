<script lang="ts">
import CircleAlert from '@lucide/svelte/icons/circle-alert';
import { onDestroy } from 'svelte';
import { fromAction } from 'svelte/attachments';
import { debuts, echelle, graduations, horloge } from '@/lib/frise';
import type { Cue } from '@/lib/parse';
import { STATES, type StateKey } from '@/lib/states';
import { durationLabel } from '@/lib/text';
import { tooltip } from './tooltip';

// Frise du montage (DESIGN.md, « Frise du montage ») : les scènes à l’échelle de leur durée, leurs sous-titres et la tête
// de lecture. Elle montre et déplace la lecture ; elle ne découpe ni ne réordonne le film.
interface Plan {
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
let {
  shots,
  cues,
  selected = $bindable(),
  temps,
  resume = '',
  onaller,
  demo = false,
}: {
  shots: Plan[];
  cues: Pick<Cue, 'start' | 'end' | 'text'>[];
  selected: number;
  /** Instant du film affiché par le lecteur, en secondes */
  temps: number;
  resume?: string;
  onaller: (t: number) => void;
  /** Dans le Kit : la frise reste à sa place au lieu de se coller en bas */
  demo?: boolean;
} = $props();
const uid = $props.id();
let cadre = $state<HTMLElement>();
let piste = $state<HTMLElement>();
let largeur = $state(0);
let hauteur = $state(0);
let glisse = $state(false);
const durees = $derived(shots.map((s) => s.dur));
const total = $derived(durees.reduce((a, b) => a + (b || 0), 0));
const starts = $derived(debuts(durees));
const pixels = $derived(echelle(durees, largeur - 16));
const courant = $derived(shots.findIndex((s) => s.n === selected));

// Le focus d’un champ ne doit pas s’arrêter derrière la frise : la file de production ajoute cette hauteur à la sienne.
$effect(() => {
  if (!demo) document.documentElement.style.setProperty('--frise', `${hauteur}px`);
});
onDestroy(() => {
  if (!demo) document.documentElement.style.removeProperty('--frise');
});

function montrer(debut: number, fin: number) {
  if (!cadre || !largeur) return;
  if (debut < cadre.scrollLeft) cadre.scrollLeft = debut - 16;
  else if (fin > cadre.scrollLeft + largeur) cadre.scrollLeft = Math.min(debut - 16, fin - largeur + 24);
}
$effect(() => {
  if (courant >= 0) montrer(starts[courant] * pixels, (starts[courant] + durees[courant]) * pixels);
});
$effect(() => montrer(temps * pixels, temps * pixels));

function viser(e: PointerEvent) {
  if (!piste) return;
  onaller(Math.max(0, Math.min(total, (e.clientX - piste.getBoundingClientRect().left) / pixels)));
}
function saisir(e: PointerEvent) {
  if (e.button) return;
  glisse = true;
  viser(e);
}
function deplacer(e: KeyboardEvent) {
  const vers = { ArrowLeft: temps - 0.1, ArrowRight: temps + 0.1, PageDown: temps - 1, PageUp: temps + 1, Home: 0, End: total }[e.key];
  if (vers === undefined) return;
  e.preventDefault();
  onaller(Math.max(0, Math.min(total, vers)));
}
function fleches(e: KeyboardEvent) {
  const boutons = [...(e.currentTarget as HTMLElement).querySelectorAll('button')];
  const ici = boutons.indexOf(e.target as HTMLButtonElement);
  const vers = { ArrowLeft: ici - 1, ArrowRight: ici + 1, Home: 0, End: shots.length - 1 }[e.key];
  if (vers === undefined || !shots[vers]) return;
  e.preventDefault();
  selected = shots[vers].n;
  boutons[vers].focus({ preventScroll: true });
}
</script>

<svelte:window onpointermove={(e) => glisse && viser(e)} onpointerup={() => (glisse = false)} onpointercancel={() => (glisse = false)} />
<section bind:offsetHeight={hauteur} aria-label="Séquence du film" class="grid min-w-0 grid-cols-1 gap-1 {demo ? '' : 'sticky bottom-(--file) z-10 -mx-page border-t border-border-strong bg-app px-page py-2'}">
  <div class="flex items-baseline gap-3 text-xs text-fg-muted tabular-nums">
    <p class="font-semibold text-fg">{horloge(temps)} / {horloge(total)}</p>
    <p class="min-w-0 grow truncate">Scène {courant + 1} sur {shots.length}{shots[courant]?.title ? ` · ${shots[courant].title}` : ''}</p>
    <p class="whitespace-nowrap">{resume}</p>
  </div>
  <div bind:this={cadre} bind:clientWidth={largeur} class="overflow-x-auto px-1 pb-1" role="group" aria-label="Frise du film">
    <!-- svelte-ignore a11y_no_static_element_interactions (le clavier passe par la règle et par les scènes) -->
    <div bind:this={piste} class="relative grid touch-none gap-1 select-none" style:width="{total * pixels}px" onpointerdown={saisir}>
      <div role="slider" tabindex="0" aria-label="Instant du film" aria-valuemin={0} aria-valuemax={Math.round(total * 10) / 10} aria-valuenow={Math.round(temps * 10) / 10}
        aria-valuetext="{horloge(temps)} sur {horloge(total)}, scène {courant + 1}" class="relative h-5 cursor-pointer overflow-hidden rounded-sm" onkeydown={deplacer}>
        {#each graduations(total, pixels) as s (s)}
          <span class="absolute inset-y-0 border-l border-border-strong pl-1 text-xs text-fg-subtle tabular-nums" style:left="{s * pixels}px">{horloge(s)}</span>
        {/each}
      </div>
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div class="flex h-16" role="group" aria-label="Scènes" onkeydown={fleches}>
        {#each shots as shot (shot.n)}
          {const duree = $derived(durationLabel(shot.dur))}
          <!-- À la souris, l’appui a déjà placé la lecture à cet instant ; au clavier, la scène part de son début. -->
          <button type="button" tabindex={selected === shot.n ? 0 : -1} aria-pressed={selected === shot.n}
            aria-label="Scène {shot.n}, {duree}, Image : {STATES[shot.img].word}, vidéo : {STATES[shot.vid].word}{shot.warning ? ', à vérifier' : ''}"
            aria-describedby="{uid}-{shot.n}" {@attach fromAction(tooltip, () => shot.line || 'Pas de réplique')}
            class="relative flex min-w-0 shrink-0 items-center gap-1 overflow-hidden rounded-md border p-1 text-left {selected === shot.n ? 'border-link bg-card-hover ring-1 ring-link ring-inset' : 'border-border-strong bg-card hover:bg-card-hover'}"
            style:width="{shot.dur * pixels}px" onclick={(e) => { if (!e.detail) selected = shot.n; }}>
            <span class="aspect-[9/16] h-full shrink-0 overflow-hidden rounded-sm bg-sunk">
              {#if shot.image}<img src={shot.image} alt="" draggable="false" class="size-full object-cover object-top" />
              {:else if shot.clip}<video muted playsinline preload="metadata" src={shot.clip} class="size-full object-cover object-top"></video>{/if}
            </span>
            <span class="grid min-w-0 flex-1 text-xs">
              <span class="truncate font-semibold">Scène {shot.n}</span>
              <span class="flex min-w-0 items-center gap-1 text-fg-muted tabular-nums"><span class="truncate">{duree}</span>{#if shot.warning}<CircleAlert size={14} class="shrink-0 text-warning" aria-hidden="true" />{/if}</span>
              <span id="{uid}-{shot.n}" class="sr-only">{shot.line || 'Pas de réplique'}</span>
            </span>
          </button>
        {/each}
      </div>
      <!-- Le texte de chaque scène est déjà lu avec elle ; ici, le fond montre quand il s’affiche. Le texte peut le dépasser
        jusqu’à la réplique suivante, et l’infobulle le donne en entier. -->
      <div class="relative h-6 overflow-hidden" aria-hidden="true">
        {#each cues as cue, i (i)}
          {const entendue = $derived(temps >= cue.start && temps < cue.end)}
          <span class="absolute inset-y-0" style:left="{cue.start * pixels}px" style:width="{Math.max(2, ((cues[i + 1]?.start ?? total) - cue.start) * pixels - 4)}px"
            {@attach fromAction(tooltip, () => cue.text)}>
            <span class="absolute inset-y-0 left-0 max-w-full rounded-sm {entendue ? 'bg-accent-soft' : 'bg-raised'}" style:width="{Math.max(2, (cue.end - cue.start) * pixels - 1)}px"></span>
            <span class="relative block truncate px-1 text-xs/6 {entendue ? 'text-fg' : 'text-fg-muted'}">{cue.text}</span>
          </span>
        {/each}
      </div>
      <div class="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-fg" style:left="{temps * pixels}px" aria-hidden="true">
        <span class="absolute top-0 left-1/2 h-3 w-2.5 -translate-x-1/2 rounded-sm bg-fg"></span>
      </div>
    </div>
  </div>
</section>
