<script lang="ts">
import AudioLines from '@lucide/svelte/icons/audio-lines';
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import Save from '@lucide/svelte/icons/save';
import Scissors from '@lucide/svelte/icons/scissors';
import Undo2 from '@lucide/svelte/icons/undo-2';
import { onDestroy } from 'svelte';
import { CADENCE } from '@/lib/coupe';
import { marginVChoices } from '@/lib/mix';
import { type Scene, splitCues, subtitleCues } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { timeLabel } from '@/lib/text';
import type { Timing } from '@/lib/timing';
import { fieldInline, label, voletTitre } from './ui';
import Button from './ui/Button.svelte';
import VoiceTrack from './VoiceTrack.svelte';

let { scene }: { scene: Scene } = $props();
const hint = $props.id();
const original = $derived(subtitleCues([scene]));
// Les repères suivent la vidéo reçue, entière : dire ce que le film en garde explique une fin au-delà de sa durée.
const coupe = $derived(production.timeline.find(({ n }) => n === scene.n)?.coupe);
const split = $derived(splitCues(original));
let cues = $derived(original);
let open = $state(false);
let times = $derived($state.snapshot(cues).map(({ start, end }) => ({ start: +start.toFixed(3), end: +end.toFixed(3) })));
let controller = $state<AbortController>();
let message = $state('');
let selectedEdge = $state(0);
function changed() {
  message = 'Modifications non enregistrées.';
}
onDestroy(() => controller?.abort());
const reason = $derived(
  controller ? 'Attends la fin de l’écoute ou arrête-la.' : production.running ? 'Attends la fin de la production.' : undefined,
);
const position = $derived(production.mix.positions?.[scene.n]);
const positionFilm = $derived(marginVChoices.find(([n]) => n === production.mix.marginV)?.[1]);
// Le texte est placé dans un cadre de 288 lignes, comme dans le film.
const places = $derived([
  { marge: undefined, nom: 'Comme le film', haut: production.mix.marginV },
  ...marginVChoices.map(([marge, nom]) => ({ marge, nom, haut: marge })),
]);
// Le dernier calage remplacé, à rendre d’un clic. `undefined` : rien à annuler. Un tableau vide : les temps étaient estimés.
let avant = $state.raw<Timing[]>();
let place = $state('');
const annulable = () => $state.snapshot(scene.timing) ?? [];
/** Garde les temps d’avant seulement si le nouvel enregistrement a changé quelque chose. */
function retenir(ancien: Timing[]) {
  if (JSON.stringify(ancien) !== JSON.stringify(annulable())) avant = ancien;
}
async function placer(marge?: number) {
  place = '';
  place = (await production.setPosition(scene.n, marge)) ? '✓ Position enregistrée' : 'Position non enregistrée. Réessaie.';
}
async function annuler() {
  const retour = avant;
  avant = undefined;
  if ((await production.setTiming(scene.n, retour?.length ? retour : undefined)) !== undefined) message = 'Dernier calage annulé.';
}
async function align() {
  const ancien = annulable();
  controller = new AbortController();
  try {
    message = (await production.setTiming(scene.n, { signal: controller.signal, progress: (text) => (message = text) })) ?? '';
    retenir(ancien);
  } finally {
    controller = undefined;
  }
}
async function save(form: HTMLFormElement) {
  const data = new FormData(form);
  const ancien = annulable();
  message =
    (await production.setTiming(
      scene.n,
      cues.map((_, i) => ({ start: Number(data.get(`start${i}`)), end: Number(data.get(`end${i}`)) })),
    )) ?? '';
  retenir(ancien);
}
async function estimer() {
  const ancien = annulable();
  message = (await production.setTiming(scene.n, undefined)) ?? '';
  retenir(ancien);
}
</script>
<details bind:open class="group rounded-md bg-app p-2 text-sm">
  <summary class={voletTitre}>
    <span class="grow font-semibold">Sous-titres · {scene.timing?'temps enregistrés':scene.voix?.length?'calés sur la voix':'temps estimés'}</span>
    <span class="text-xs text-fg-muted">Corriger</span>
    <ChevronDown size={16} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" />
  </summary>
  <div class="mt-2 grid gap-3">
    <div class={label}><span id="{hint}-place">Position pour cette scène</span>
      <div class="grid grid-cols-6 gap-2" role="group" aria-labelledby="{hint}-place">
        {#each places as {marge,nom,haut} (nom)}
          <button type="button" class="grid content-start justify-items-center gap-1 rounded-md border border-border-strong bg-card p-1 text-center text-xs font-normal hover:border-accent disabled:text-disabled-fg aria-pressed:border-accent aria-pressed:bg-accent-soft"
            aria-pressed={position===marge} aria-label="{nom}{marge===undefined&&positionFilm?` (${positionFilm})`:''}" disabled={production.running} title={reason} onclick={()=>placer(marge)}>
            <span class="relative block aspect-[9/16] w-full rounded-sm bg-sunk"><span class="absolute inset-x-1 h-1 rounded-full bg-fg" style:bottom="{haut/2.88}%"></span></span>
            {nom}
          </button>
        {/each}
      </div>
      <p class="min-h-4 text-xs font-normal" role="status">{#if place}{place}{:else}<span class="text-fg-muted">Ton choix s’enregistre tout seul.</span>{/if}</p>
    </div>
    <p class="text-xs text-fg-muted">Ajuste les temps à la voix de cette scène. Ton texte reste intact.{#if coupe}{' '}Les temps suivent la vidéo entière. Le film garde la partie de {timeLabel(coupe.debut / CADENCE)} à {timeLabel(coupe.fin / CADENCE)} s.{/if}</p>
    {#if controller}
      <Button size="sm" onclick={()=>controller?.abort()}>Arrêter l’écoute</Button>
    {:else}
      <Button size="sm" disabled={production.running} title={reason} aria-describedby={reason ? hint : undefined} onclick={align}><AudioLines size={16} aria-hidden="true" />Caler sur la voix</Button>
    {/if}
    {#if reason}<p id={hint} class="text-fg-muted">{reason}</p>{/if}
    {#if split.length>original.length}
      <Button size="sm" disabled={!!reason} title={reason} onclick={()=>{selectedEdge=0;changed();cues=cues===original?split:original}}>{#if cues!==original}<Undo2 size={16} aria-hidden="true" />Annuler la séparation{:else}<Scissors size={16} aria-hidden="true" />Séparer les phrases{/if}</Button>
    {/if}
    {#key cues}
      {#if open && cues.length}<VoiceTrack url={production.urls['video:'+scene.n]} duration={scene.dur} bind:times bind:edge={selectedEdge} onchange={changed} disabled={!!reason}/>{/if}
      <form class="grid gap-3" onsubmit={event=>{event.preventDefault();save(event.currentTarget)}}>
        {#each cues as cue,i (i+cue.text)}
          <fieldset disabled={!!controller||production.running} title={reason} aria-describedby={reason ? hint : undefined} class="grid min-w-0 grid-cols-2 gap-2">
            <legend class="mb-1">{cue.text}</legend>
            {#each ['start','end'] as edge (edge)}
              <label class="{label} min-w-0">{edge==='start'?'Début':'Fin'} (s)
                <input class="{fieldInline} w-full min-w-0" type="number" required min="0" max={scene.dur} step="any" name={edge+i} value={edge==='start'?times[i].start:times[i].end} onfocus={()=>selectedEdge=2*i+(edge==='end'?1:0)} oninput={e=>{changed();if(Number.isFinite(e.currentTarget.valueAsNumber)) times=times.map((t,k)=>k===i?{...t,[edge]:e.currentTarget.valueAsNumber}:t)}} />
              </label>
            {/each}
          </fieldset>
        {/each}
        <div class="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={!!controller||production.running} title={reason} aria-describedby={reason ? hint : undefined}><Save size={16} aria-hidden="true" />Enregistrer les temps</Button>
          {#if scene.timing}
            <Button variant="ghost" size="sm" disabled={!!controller||production.running} title={reason} aria-describedby={reason ? hint : undefined} onclick={estimer}>Revenir à l’estimation</Button>
          {/if}
        </div>
      </form>
    {/key}
    <p role="status" class={message ? undefined : 'sr-only'}>{message}</p>
    {#if avant}<Button size="sm" class="justify-self-start" disabled={!!reason} title={reason} onclick={annuler}><Undo2 size={16} aria-hidden="true" />Annuler le dernier calage</Button>{/if}
  </div>
</details>
