<script lang="ts">
import AudioLines from '@lucide/svelte/icons/audio-lines';
import ChevronLeft from '@lucide/svelte/icons/chevron-left';
import ChevronRight from '@lucide/svelte/icons/chevron-right';
import Images from '@lucide/svelte/icons/images';
import Pause from '@lucide/svelte/icons/pause';
import Play from '@lucide/svelte/icons/play';
import Trees from '@lucide/svelte/icons/trees';
import VolumeX from '@lucide/svelte/icons/volume-x';
import { lireSon } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { sceneReview } from '@/lib/sceneReview';
import { storyboard } from '@/lib/storyboard';
import { sentenceStart } from '@/lib/text';
import Replique from './Replique.svelte';
import { hint } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let { size = 'sm' }: { size?: 'sm' | 'md' } = $props();
let dialog = $state<HTMLDialogElement>();
let bande = $state<HTMLElement>();
let temps = $state(0);
let lecture = $state(false);
const film = $derived(storyboard(production.pkg?.scenes ?? []));
const plan = $derived(film.position(temps));
const url = $derived(plan && production.urls['scene:' + plan.scene.n]);
const lignes = $derived(plan ? sceneReview(plan.scene, production.pkg?.chars ?? []).lines : []);
// Écrit par l’IA avec le scénario : le créateur le lit, il ne le règle pas. « aucun » n’apprend rien, la ligne disparaît.
const son = $derived.by(() => {
  const lu = plan && lireSon(plan.scene.vid);
  if (!lu) return [];
  return [
    { nom: 'Ambiance', texte: lu.lieu, icone: Trees },
    { nom: 'Bruitages', texte: lu.effet, icone: AudioLines },
    { nom: 'Silence', texte: lu.pause, icone: VolumeX },
  ].filter(({ texte }) => texte && !/^aucune?\.?$/i.test(texte.trim()));
});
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
// Pendant la lecture, la scène en cours reste visible dans la bande, même avec vingt scènes.
$effect(() => {
  bande?.children[index]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
});
</script>

{#if plan}
  <Button {size} aria-haspopup="dialog" onclick={()=>{aller(0);dialog?.showModal()}}><Images size={16} aria-hidden="true" />Voir le storyboard</Button>
  <Dialog heading="Storyboard" width="image" aria-label="Storyboard" bind:element={dialog} onclose={()=>aller(0)}>
    <div class="grid w-[80vw] gap-cartes">
      <div class="grid h-[56vh] grid-cols-[auto_minmax(0,1fr)] gap-sections">
        <div class="grid aspect-[9/16] h-[56vh] place-items-center overflow-hidden rounded-md bg-sunk">
          {#if url}<img src={url} alt="Scène {plan.scene.n}" class="size-full object-contain" />{:else}<p class={hint}>Image manquante</p>{/if}
        </div>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier d’une scène très bavarde) -->
        <div class="min-w-0 overflow-y-auto" role="group" tabindex="0" aria-label="Détail de la scène {plan.scene.n}">
          <div class="grid content-start gap-cartes break-words" aria-live="polite">
            <div class="grid gap-1">
              <p class="text-sm text-fg-muted">Scène {plan.scene.n} sur {film.plans.length} · {plan.scene.dur} s · {plan.jeu}</p>
              <h3 class="text-xl font-semibold">{plan.scene.title}</h3>
              {#if plan.scene.change}<p class="max-w-[70ch] text-fg-muted">{sentenceStart(plan.scene.change)}</p>{/if}
            </div>
            {#if lignes.length}
              <div class="grid max-w-[70ch] gap-2">{#each lignes as { name, text },i (i)}<Replique nom={name} texte={text} />{/each}</div>
            {/if}
            {#if son.length}
              <dl class="grid gap-2 text-sm" aria-label="Son de la scène {plan.scene.n}">
                {#each son as { nom, texte, icone: Icone } (nom)}
                  <div class="flex items-start gap-2"><Icone size={18} class="mt-0.5 shrink-0 text-link" aria-hidden="true" /><dt class="w-20 shrink-0 text-fg-muted">{nom}</dt><dd>{texte}</dd></div>
                {/each}
              </dl>
            {/if}
          </div>
        </div>
      </div>
      <!-- Le film entier d’un coup d’œil : la largeur d’une scène suit sa durée, un clic y mène. -->
      <div bind:this={bande} class="-mx-1 flex gap-2 overflow-x-auto p-1" role="group" aria-label="Scènes du storyboard">
        {#each film.plans as p, i (p.scene.n)}
          {const vignette = $derived(production.urls['scene:' + p.scene.n])}
          <button type="button" class="relative h-24 min-w-20 overflow-hidden rounded-md bg-sunk {i === index ? 'ring-2 ring-link' : ''}" style:flex="{p.scene.dur} 0 0"
            aria-pressed={i === index} aria-label="Scène {p.scene.n} : {p.scene.title}, {p.scene.dur} s" onclick={() => aller(p.debut)}>
            {#if vignette}<img src={vignette} alt="" class="size-full object-cover {i === index ? '' : 'opacity-60'}" />{/if}
            <span class="absolute inset-x-1 top-1 flex justify-between text-xs font-semibold"><span class="rounded-sm bg-sunk/85 px-1">{p.scene.n}</span><span class="rounded-sm bg-sunk/85 px-1 tabular-nums">{p.scene.dur} s</span></span>
          </button>
        {/each}
      </div>
      <div class="flex items-center gap-3 text-sm tabular-nums">
        <input type="range" class="min-w-0 grow accent-link" aria-label="Position dans le storyboard" min="0" max={film.total} value={temps} oninput={e=>aller(e.currentTarget.valueAsNumber)}/>
        {temps} / {film.total} s
      </div>
      <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-cartes">
        <p class={hint}>Aperçu sans son, avec les images de départ. Aucune vidéo ne sera générée.</p>
        <div class="flex items-center gap-2">
          <Button disabled={!index} title={index ? undefined : 'Première scène'} onclick={()=>aller(film.plans[index-1].debut)}><ChevronLeft size={18} aria-hidden="true" />Plan précédent</Button>
          <Button variant="primary" onclick={()=>{if(temps===film.total)temps=0;lecture=!lecture}}>{#if lecture}<Pause size={18} aria-hidden="true" />{:else}<Play size={18} aria-hidden="true" />{/if}{lecture?'Pause':temps===film.total?'Revoir':'Lire'}</Button>
          <Button disabled={index+1>=film.plans.length} title={index+1>=film.plans.length ? 'Dernière scène' : undefined} onclick={()=>aller(plan!.fin)}>Plan suivant<ChevronRight size={18} aria-hidden="true" /></Button>
        </div>
      </div>
    </div>
  </Dialog>
{/if}
