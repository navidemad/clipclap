<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import Check from '@lucide/svelte/icons/check';
import Trash2 from '@lucide/svelte/icons/trash-2';
import { onMount, tick } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import SuitesRemplacement from './SuitesRemplacement.svelte';
import TakeStrip from './TakeStrip.svelte';
import Button from './ui/Button.svelte';

// Prises d’une image ou d’une vidéo, dans l’inspecteur de la scène (DESIGN.md, « Inspecteur de scène ») :
// la frise reste visible, « Retour à la scène » ou Échap rendent la fiche de la scène.
let { job, onclose }: { job: Job; onclose: () => void } = $props();
let panel = $state<HTMLElement>();
const takes = $derived(production.takesFor(job.out));
const suite = $derived(production.suites(job));
const current = $derived(production.urls[job.out]);
let selected = $state('');
const key = $derived(takes.includes(selected) ? selected : takes[0]);
let urls = $state<Record<string, string>>({});
let error = $state('');
let busy = $state(false);
let confirmation = $state('');
const file = $derived(urls[key]);
onMount(() => panel?.querySelector<HTMLElement>('h3')?.focus());
const back = () => !busy && onclose();
$effect(() => {
  const previews: string[] = [];
  let active = true;
  function release(url: string) {
    if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  }
  for (const id of takes) {
    production
      .takePreview(id)
      .catch(() => undefined)
      .then((url) => {
        if (!active) {
          if (url) release(url);
          return;
        }
        if (url) previews.push(url);
        urls[id] = url ?? '';
      });
  }
  return () => {
    active = false;
    for (const url of previews) release(url);
  };
});
async function confirmRemoval(id: string) {
  confirmation = id;
  await tick();
  panel?.querySelector<HTMLButtonElement>('[data-removal]')?.focus();
}
async function apply(remove: boolean) {
  if (busy || !key || (remove && confirmation !== key)) return;
  busy = true;
  const done = remove ? await production.deleteTake(key) : await production.chooseTake(job.out, key);
  busy = false;
  confirmation = '';
  if (!done) error = 'Modification impossible. Termine les opérations en cours et vérifie l’espace libre.';
  else if (!remove || !takes.length) onclose();
  else await confirmRemoval('');
}
</script>
{#snippet player(url:string,caption:string)}
  <figure class="grid min-w-0 content-start gap-1">
    <figcaption class="text-sm font-semibold">{caption}</figcaption>
    {#if job.kind==='video'}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video src={url} controls class="h-[30vh] w-full rounded-control bg-input object-contain"></video>
    {:else}
      <img src={url} alt={caption} class="h-[30vh] w-full rounded-control bg-input object-contain"/>
    {/if}
  </figure>
{/snippet}
<!-- svelte-ignore a11y_no_noninteractive_element_interactions (Échap rend la fiche de la scène) -->
<section bind:this={panel} aria-labelledby="takesTitle" class="grid gap-3" onkeydown={(e) => { if (e.key === 'Escape') { e.preventDefault(); back(); } }}>
  <div class="flex flex-wrap items-center justify-between gap-2">
    <h3 id="takesTitle" tabindex="-1" class="text-base font-semibold">Prises · {job.kind==='video'?'vidéo':job.group==='scene'?'image de départ':job.name??'miniature'}</h3>
    <Button size="sm" variant="ghost" disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={back}><ArrowLeft size={16} aria-hidden="true"/>{job.group==='char' || job.group==='mini' ? 'Retour à l’image' : 'Retour à la scène'}</Button>
  </div>
  <!-- Côte à côte, comme les deux prises à départager : la bande et les actions restent visibles sans défiler. -->
  <div class="grid gap-2 {current?'grid-cols-2':'grid-cols-1'}">
    {#if current}{@render player(current,'✓ Prise retenue')}{/if}
    {#if file}{@render player(file,'Prise '+(takes.length-takes.indexOf(key))+' · écartée')}{:else if file===''}<p role="alert">Prise illisible.</p>{:else if !error}<p role="status">Ouverture…</p>{/if}
  </div>
  {#if takes.length>1}
    <TakeStrip {takes} {urls} selected={key} video={job.kind==='video'} {busy} onchoose={id=>{selected=id;confirmation='';error=''}}/>
  {/if}
  <div class="flex flex-wrap items-center gap-2">
    {#if confirmation && confirmation===key}
      <span>Supprimer définitivement cette prise ?</span>
      <Button data-removal disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={()=>confirmRemoval('')}>Annuler</Button>
      <Button variant="danger" disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={()=>apply(true)}><Trash2 size={16} aria-hidden="true" />Oui, supprimer</Button>
    {:else}
      <Button data-removal variant="danger-ghost" disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={()=>confirmRemoval(key)}><Trash2 size={16} aria-hidden="true" />Supprimer la prise affichée</Button>
      <Button variant="primary" class="ml-auto" disabled={busy||!file} title={busy?'Enregistrement en cours':!file?'Attends que la prise soit prête.':undefined} onclick={()=>apply(false)}><Check size={16} aria-hidden="true" />Retenir cette prise</Button>
    {/if}
  </div>
  {#if error}<p class="text-danger" role="alert">{error}</p>{/if}
  <div class="grid gap-1 text-sm text-fg-muted">
    <p>La prise retenue reste dans l’historique si tu la remplaces.{job.kind==='video'?' Vérifie que la vidéo correspond encore à l’image de départ.':''}</p>
    {#if suite}<SuitesRemplacement {suite} />{/if}
  </div>
</section>
