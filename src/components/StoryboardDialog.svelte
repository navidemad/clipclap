<script lang="ts">
import { plageGeste } from '@/lib/continuity';
import { production } from '@/lib/production.svelte';
import { storyboard } from '@/lib/storyboard';
import SonScene from './SonScene.svelte';
import { hint } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let dialog = $state<HTMLDialogElement>();
let temps = $state(0);
let lecture = $state(false);
const film = $derived(storyboard(production.pkg?.scenes ?? []));
const plan = $derived(film.position(temps));
const phases = $derived(plan?.mouvement.phases ?? []);
const phase = $derived(film.phase(temps));
const url = $derived(plan && production.urls['scene:' + plan.scene.n]);
const index = $derived(plan ? film.plans.indexOf(plan) : 0);
function aller(t: number) {
  lecture = false;
  temps = t;
}
$effect(() => {
  if (!lecture) return;
  let precedent = performance.now();
  const timer = setInterval(() => {
    const maintenant = performance.now();
    const pas = Math.floor((maintenant - precedent) / 100);
    precedent += pas * 100;
    const prochain = Math.round(temps * 10 + pas) / 10;
    if (prochain >= film.total) aller(film.total);
    else temps = prochain;
  }, 100);
  return () => clearInterval(timer);
});
</script>

{#if plan}
  <Button size="sm" aria-haspopup="dialog" onclick={()=>{aller(0);dialog?.showModal()}}>Voir le storyboard</Button>
  <Dialog heading="Storyboard" width="wide" aria-label="Storyboard" bind:element={dialog} onclose={()=>aller(0)}>
    <div class="grid grid-cols-[32%_1fr] gap-5">

      <div class="grid aspect-[9/16] place-items-center overflow-hidden rounded-md bg-sunk">
        {#if url}<img src={url} alt="Scène {plan.scene.n}" class="size-full object-contain" />{:else}<p class={hint}>Image manquante</p>{/if}
      </div>
      <div class="flex min-w-0 flex-col gap-3">
        <p class={hint}>Aperçu sans son, avec les images de départ. Aucune vidéo ne sera générée.</p>
        <div class="grow space-y-3 break-words" aria-live="polite">
          <p class="text-sm text-fg-muted">Scène {plan.scene.n} · {plan.scene.dur} s · {plan.jeu}</p>
          <h3 class="text-lg font-semibold">{plan.scene.title}</h3>
          {#if plan.scene.change}<p class="text-sm">{plan.scene.change}</p>{/if}
          {#if plan.mouvement.erreur}
            <p class="text-sm text-warning">Mouvement à vérifier · {plan.mouvement.erreur}</p>
          {:else if plan.mouvement.postures.length}
            <div class="grid gap-2 text-sm">
              {#if plan.mouvement.source!=null}<p class={hint}>Raccord depuis la scène {plan.mouvement.source}</p>{/if}
              {#each plan.mouvement.postures as pose (pose.nom)}
                <p><strong>{pose.nom}</strong> · {pose.debut} → {pose.fin}</p>
              {/each}
              {#if phase}
                <p class="rounded-control bg-input p-3"><strong>{plageGeste(phase)}</strong> · {phase.texte}</p>
              {/if}
            </div>
          {/if}
          {#each plan.lignes as ligne,i (i)}<p>« {ligne} »</p>{/each}
        </div>
        {#if phase && phases.length}
          {@const active=phases.indexOf(phase)}
          <div class="flex items-center justify-between gap-2">
            <Button size="sm" disabled={active===0} title={active===0?'Début du geste':undefined} onclick={()=>aller(plan!.debut+phases[active-1].debut)}>Phase précédente</Button>
            <span class={hint}>Phase {active+1}/{phases.length}</span>
            <Button size="sm" disabled={active===phases.length-1} title={active===phases.length-1?'Fin du geste':undefined} onclick={()=>aller(plan!.debut+phases[active+1].debut)}>Phase suivante</Button>
          </div>
        {/if}
        <SonScene scene={plan.scene} pause={()=>lecture=false}/>
        <div class="flex gap-3 text-sm tabular-nums">
          <input type="range" class="min-w-0 grow accent-link" aria-label="Position dans le storyboard" min="0" step="0.1" max={film.total} value={temps} oninput={e=>aller(e.currentTarget.valueAsNumber)}/>
          {String(temps).replace('.',',')} / {film.total} s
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
