<script lang="ts">
import { onDestroy } from 'svelte';
import { type Scene, splitCues, subtitleCues } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { fieldInline, label } from './ui';
import Button from './ui/Button.svelte';
import VoiceTrack from './VoiceTrack.svelte';

let { scene }: { scene: Scene } = $props();
const hint = $props.id();
const original = $derived(subtitleCues([scene]));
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
async function align() {
  controller = new AbortController();
  try {
    message = (await production.setTiming(scene.n, { signal: controller.signal, progress: (text) => (message = text) })) ?? '';
  } finally {
    controller = undefined;
  }
}
async function save(form: HTMLFormElement) {
  const data = new FormData(form);
  message =
    (await production.setTiming(
      scene.n,
      cues.map((_, i) => ({ start: Number(data.get(`start${i}`)), end: Number(data.get(`end${i}`)) })),
    )) ?? '';
}
</script>
<details bind:open class="rounded-md bg-app p-3 text-sm">
  <summary class="cursor-pointer font-semibold">Sous-titres · {scene.timing?'temps enregistrés':scene.voix?.length?'calés sur la voix':'temps estimés'}</summary>
  <div class="mt-3 grid gap-3">
    <p class="text-xs text-fg-muted">Ajuste les temps à la voix de cette scène. Ton texte reste intact.</p>
    {#if controller}
      <Button size="sm" onclick={()=>controller?.abort()}>Arrêter l’écoute</Button>
    {:else}
      <Button size="sm" disabled={production.running} title={reason} aria-describedby={reason ? hint : undefined} onclick={align}>Caler sur la voix</Button>
    {/if}
    {#if reason}<p id={hint} class="text-fg-muted">{reason}</p>{/if}
    {#if split.length>original.length}
      <Button size="sm" disabled={!!reason} title={reason} onclick={()=>{selectedEdge=0;changed();cues=cues===original?split:original}}>{cues!==original?'Annuler la séparation':'Séparer les phrases'}</Button>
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
          <Button type="submit" size="sm" disabled={!!controller||production.running} title={reason} aria-describedby={reason ? hint : undefined}>Enregistrer les temps</Button>
          {#if scene.timing}
            <Button variant="ghost" size="sm" disabled={!!controller||production.running} title={reason} aria-describedby={reason ? hint : undefined} onclick={async()=>{message=(await production.setTiming(scene.n,undefined))??''}}>Revenir à l’estimation</Button>
          {/if}
        </div>
      </form>
    {/key}
    <p role="status" class={message ? undefined : 'sr-only'}>{message}</p>
  </div>
</details>
