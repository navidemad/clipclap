<script lang="ts">
import { onMount } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import { fieldInline } from './ui';
import Button from './ui/Button.svelte';

let { job, onclose }: { job: Job; onclose: () => void } = $props();
let dialog: HTMLDialogElement;
const takes = $derived(production.takesFor(job.out));
const current = $derived(production.urls[job.out]);
let selected = $state('');
const key = $derived(takes.includes(selected) ? selected : takes[0]);
let file = $state<{ key: string; url: string }>();
let error = $state('');
let busy = $state(false);
let confirmDelete = $state(false);
onMount(() => dialog.showModal());
$effect(() => {
  const id = key;
  if (!id) return;
  let active = true;
  let url = '';
  production
    .takeFile(id)
    .then((blob) => {
      if (!active) return;
      if (!blob) throw new Error();
      url = URL.createObjectURL(blob);
      file = { key: id, url };
    })
    .catch(() => {
      if (active) error = 'Prise illisible. Choisis une autre prise.';
    });
  return () => {
    active = false;
    if (url) URL.revokeObjectURL(url);
  };
});
async function apply(remove: boolean) {
  if (busy || !key) return;
  busy = true;
  const done = remove ? await production.deleteTake(key) : await production.chooseTake(job.out, key);
  busy = false;
  confirmDelete = false;
  if (!done) error = 'Modification impossible. Termine les opérations en cours et vérifie l’espace libre.';
  else if (!remove || !takes.length) dialog.close();
}
</script>
{#snippet player(url:string,caption:string)}
  <figure class="grid gap-2">
    <figcaption class="font-semibold">{caption}</figcaption>
    {#if job.kind==='video'}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video src={url} controls class="h-[50vh] w-full rounded-control bg-input object-contain"></video>
    {:else}
      <img src={url} alt={caption} class="h-[50vh] w-full rounded-control bg-input object-contain"/>
    {/if}
  </figure>
{/snippet}
<dialog bind:this={dialog} aria-label="Historique des prises" class="m-auto w-full max-w-[840px] rounded-card bg-raised p-5 text-fg shadow-2xl backdrop:bg-black/60"
  {onclose} oncancel={e=>{if(busy)e.preventDefault()}}>
  <header class="flex items-center justify-between gap-3">
    <h2 class="font-display text-lg font-bold">Scène {job.n} · {job.kind==='video'?'Vidéos':'Images'}</h2>
    <Button variant="ghost" disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={()=>dialog.close()}>Fermer</Button>
  </header>
  <div class="my-4 grid gap-4 {current?'grid-cols-2':'grid-cols-1'}">
    {#if current}{@render player(current,'✓ Prise retenue')}{/if}
    {#if file && file.key===key}{@render player(file.url,'Prise précédente')}{:else if !error}<p role="status">Ouverture…</p>{/if}
  </div>
  <p class="text-sm text-fg-muted">La prise retenue reste dans l’historique si tu la remplaces. {job.kind==='image'?'Les scènes qui dépendent de cette image seront à revoir. Leurs prises seront conservées.':'Vérifie que la vidéo correspond encore à l’image de départ.'}</p>
  <div class="mt-4 flex flex-wrap items-center gap-3">
    <label>Historique <select class={fieldInline} value={key} disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onchange={e=>{selected=e.currentTarget.value;confirmDelete=false;error=''}}>
      {#each takes as id,i (id)}<option value={id}>Prise {takes.length-i}{i===0?' · dernière écartée':''}</option>{/each}
    </select></label>
    {#if confirmDelete}
      <span>Supprimer définitivement cette prise ?</span>
      <Button disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={()=>confirmDelete=false}>Annuler</Button>
      <Button variant="danger" disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={()=>apply(true)}>Oui, supprimer</Button>
    {:else}
      <Button variant="ghost" disabled={busy} title={busy?'Attends la fin de l’enregistrement.':undefined} onclick={()=>confirmDelete=true}>Supprimer</Button>
      <Button variant="primary" class="ml-auto" disabled={busy||file?.key!==key} title={busy?'Enregistrement en cours':file?.key!==key?'Attends que la prise soit prête.':undefined} onclick={()=>apply(false)}>Retenir cette prise</Button>
    {/if}
  </div>
  {#if error}<p class="mt-2 text-danger" role="alert">{error}</p>{/if}
</dialog>
