<script lang="ts">
import { onMount, tick } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import TakeStrip from './TakeStrip.svelte';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let { job, onclose }: { job: Job; onclose: () => void } = $props();
let dialog = $state<HTMLDialogElement>();
const takes = $derived(production.takesFor(job.out));
const current = $derived(production.urls[job.out]);
let selected = $state('');
const key = $derived(takes.includes(selected) ? selected : takes[0]);
let urls = $state<Record<string, string>>({});
let error = $state('');
let busy = $state(false);
let confirmation = $state('');
const file = $derived(urls[key]);
onMount(() => dialog?.showModal());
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
  dialog?.querySelector<HTMLButtonElement>('[data-removal]')?.focus();
}
async function apply(remove: boolean) {
  if (busy || !key || (remove && confirmation !== key)) return;
  busy = true;
  const done = remove ? await production.deleteTake(key) : await production.chooseTake(job.out, key);
  busy = false;
  confirmation = '';
  if (!done) error = 'Modification impossible. Termine les opérations en cours et vérifie l’espace libre.';
  else if (!remove || !takes.length) dialog?.close();
  else await confirmRemoval('');
}
</script>
{#snippet player(url:string,caption:string)}
  <figure class="grid gap-2">
    <figcaption class="font-semibold">{caption}</figcaption>
    {#if job.kind==='video'}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video src={url} controls class="h-[42vh] w-full rounded-control bg-input object-contain"></video>
    {:else}
      <img src={url} alt={caption} class="h-[42vh] w-full rounded-control bg-input object-contain"/>
    {/if}
  </figure>
{/snippet}
<Dialog heading="Scène {job.n} · {job.kind==='video'?'Vidéos':'Images'}" locked={busy?"Enregistrement en cours":undefined} width="wide" bind:element={dialog} aria-labelledby="takesTitle"
  {onclose} oncancel={e=>{if(busy)e.preventDefault()}}>
  <div class="my-4 grid gap-4 {current?'grid-cols-2':'grid-cols-1'}">
    {#if current}{@render player(current,'✓ Prise retenue')}{/if}
    {#if file}{@render player(file,'Prise '+(takes.length-takes.indexOf(key))+' · écartée')}{:else if file===''}<p role="alert">Prise illisible.</p>{:else if !error}<p role="status">Ouverture…</p>{/if}
  </div>
  <p class="text-sm text-fg-muted">La prise retenue reste dans l’historique si tu la remplaces. {job.kind==='image'?'Les scènes qui dépendent de cette image seront à revoir. Leurs prises seront conservées.':'Vérifie que la vidéo correspond encore à l’image de départ.'}</p>
  {#if takes.length>1}
    <TakeStrip {takes} {urls} selected={key} video={job.kind==='video'} {busy} onchoose={id=>{selected=id;confirmation='';error=''}}/>
  {/if}
  <div class="mt-4 flex flex-wrap items-center gap-3">
    {#if confirmation && confirmation===key}
      <span>Supprimer définitivement cette prise ?</span>
      <Button data-removal disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={()=>confirmRemoval('')}>Annuler</Button>
      <Button variant="danger" disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={()=>apply(true)}>Oui, supprimer</Button>
    {:else}
      <Button data-removal variant="danger-ghost" disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={()=>confirmRemoval(key)}>Supprimer la prise affichée</Button>
      <Button variant="primary" class="ml-auto" disabled={busy||!file} title={busy?'Enregistrement en cours':!file?'Attends que la prise soit prête.':undefined} onclick={()=>apply(false)}>Retenir cette prise</Button>
    {/if}
  </div>
  {#if error}<p class="mt-2 text-danger" role="alert">{error}</p>{/if}
</Dialog>
