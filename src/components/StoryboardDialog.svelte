<script lang="ts">
import { lireSon } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { storyboard } from '@/lib/storyboard';
import { sentenceStart } from '@/lib/text';
import { hint } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let { size = 'sm' }: { size?: 'sm' | 'md' } = $props();
let dialog = $state<HTMLDialogElement>();
let temps = $state(0);
let lecture = $state(false);
const film = $derived(storyboard(production.pkg?.scenes ?? []));
const plan = $derived(film.position(temps));
const url = $derived(plan && production.urls['scene:' + plan.scene.n]);
// Écrit par l’IA avec le scénario : le créateur le lit, il ne le règle pas.
const son = $derived(plan && lireSon(plan.scene.vid));
const index = $derived(plan ? film.plans.indexOf(plan) : 0);
function aller(t: number) {
  lecture = false;
  temps = t;
}
$effect(() => {
  if (!lecture) return;
  const timer = setInterval(() => {
    if (temps + 1 >= film.total) aller(film.total);
    else temps++;
  }, 1000);
  return () => clearInterval(timer);
});
</script>

{#if plan}
  <Button {size} aria-haspopup="dialog" onclick={()=>{aller(0);dialog?.showModal()}}>Voir le storyboard</Button>
  <Dialog heading="Storyboard" width="wide" aria-label="Storyboard" bind:element={dialog} onclose={()=>aller(0)}>
    <div class="grid grid-cols-[var(--panneau-fixe)_minmax(0,1fr)] gap-cartes">

      <div class="grid aspect-[9/16] place-items-center overflow-hidden rounded-md bg-sunk">
        {#if url}<img src={url} alt="Scène {plan.scene.n}" class="size-full object-contain" />{:else}<p class={hint}>Image manquante</p>{/if}
      </div>
      <div class="flex min-w-0 flex-col gap-3">
        <p class={hint}>Aperçu sans son, avec les images de départ. Aucune vidéo ne sera générée.</p>
        <div class="grow space-y-3">
        <div class="space-y-3 break-words" aria-live="polite">
          <p class="text-sm text-fg-muted">Scène {plan.scene.n} · {plan.scene.dur} s · {plan.jeu}</p>
          <h3 class="text-lg font-semibold">{plan.scene.title}</h3>
          {#if plan.scene.change}<p class="text-sm">{sentenceStart(plan.scene.change)}</p>{/if}
          {#each plan.lignes as ligne,i (i)}<p>« {ligne} »</p>{/each}
        </div>
        {#if son}
          <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm break-words" aria-label="Son de la scène {plan.scene.n}">
            <dt class="text-fg-muted">Ambiance</dt><dd>{son.lieu}</dd>
            <dt class="text-fg-muted">Bruitages</dt><dd>{son.effet}</dd>
            <dt class="text-fg-muted">Silence</dt><dd>{son.pause}</dd>
          </dl>
        {/if}
        </div>
        <div class="flex gap-3 text-sm tabular-nums">
          <input type="range" class="min-w-0 grow accent-link" aria-label="Position dans le storyboard" min="0" max={film.total} value={temps} oninput={e=>aller(e.currentTarget.valueAsNumber)}/>
          {temps} / {film.total} s
        </div>
        <div class="flex items-center justify-between gap-2">
          {#if index>0}<Button onclick={()=>aller(film.plans[index-1].debut)}>Plan précédent</Button>{:else}<span></span>{/if}
          <Button variant="primary" onclick={()=>{if(temps===film.total)temps=0;lecture=!lecture}}>{lecture?'Pause':temps===film.total?'Revoir':'Lire'}</Button>
          {#if index+1<film.plans.length}<Button onclick={()=>aller(plan!.fin)}>Plan suivant</Button>{:else}<span></span>{/if}
        </div>
      </div>
    </div>
  </Dialog>
{/if}
