<script lang="ts">
import { onDestroy } from 'svelte';
import { DEFAUT_LIBRE, defauts } from '@/lib/correction';
import { type Job, production } from '@/lib/production.svelte';
import { errText } from '@/lib/util';
import { dialogActions, field, hint, label, pastille } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// `bouton` : faux quand un menu porte déjà la commande et ouvre la fenêtre lui-même.
let { job, onrefaire, bouton = true }: { job: Job; onrefaire: () => void; bouton?: boolean } = $props();
let dialog = $state<HTMLDialogElement>();
const id = $props.id();
const video = $derived(job.kind === 'video');
let defaut = $state('');
let precision = $state('');
let proposition = $state('');
let erreur = $state('');
let controller = $state<AbortController>();
let saving = $state(false);
let enregistree = $state(false);
// Corriger une vidéo Higgsfield change son texte : son prompt est alors à réécrire avant de la refaire.
const attente = $derived(enregistree ? production.blockedJob(job) : '');
let before = '';
let url = '';
function stop() {
  controller?.abort();
  controller = undefined;
}
onDestroy(stop);
export function open() {
  proposition = '';
  erreur = '';
  enregistree = false;
  dialog?.showModal();
}
async function demander() {
  const request = new AbortController();
  controller = request;
  erreur = '';
  before = job.prompt;
  url = production.urls[job.out];
  try {
    const texte = await production.conseiller(job, defaut || DEFAUT_LIBRE, precision, request.signal);
    if (!request.signal.aborted) proposition = texte;
  } catch (e) {
    if (!request.signal.aborted) erreur = errText(e);
  } finally {
    if (controller === request) controller = undefined;
  }
}
async function appliquer() {
  saving = true;
  const ok = await production.appliquerCorrection(job, before, url, proposition);
  saving = false;
  if (ok) enregistree = true;
  else erreur = 'Consigne non enregistrée. Ferme cette fenêtre et vérifie la prise avant de réessayer.';
}
</script>
{#if bouton}<Button size="sm" class="justify-self-start" aria-haspopup="dialog" onclick={open}>Corriger la consigne</Button>{/if}
<Dialog width="wide" heading={'Corriger la consigne · '+job.label} bind:element={dialog} aria-labelledby={id} onclose={stop}>
  <div class="grid gap-3 text-sm">
    {#if enregistree}
      <p role="status">Consigne enregistrée. {video?'La vidéo':'L’image'} actuelle ne change pas tant que tu ne la refais pas.</p>
      {#if attente}<p class="text-fg-muted">{attente}</p>{/if}
      <div class={dialogActions}>
        <Button onclick={()=>dialog?.close()}>Plus tard</Button>
        {#if !attente}<Button variant="primary" onclick={()=>{dialog?.close();onrefaire()}}>Refaire maintenant</Button>{/if}
      </div>
    {:else if proposition}
      <p>Consigne proposée pour la prochaine génération. Elle remplacera la correction précédente, sans modifier la prise actuelle.</p>
      <p class="rounded-control bg-input p-3 wrap-anywhere">{proposition}</p>
      <p class="text-fg-muted">Après enregistrement, tu pourras refaire {video?'la vidéo':'l’image'} tout de suite ou plus tard.</p>
      <div class={dialogActions}>
        <Button disabled={saving} onclick={()=>{proposition='';erreur=''}}>Revoir le défaut</Button>
        <Button variant="primary" disabled={saving} onclick={appliquer}>Enregistrer la consigne</Button>
      </div>
    {:else if controller}
      <p role="status">ChatGPT prépare la correction…</p>
      <Button onclick={stop}>Arrêter</Button>
    {:else}
      <p id="{id}-choix" class="font-semibold">Que veux-tu corriger ?</p>
      <div class="grid grid-cols-3 gap-3" role="group" aria-labelledby="{id}-choix">
        {#each (video?defauts:defauts.slice(0,-1)) as choix (choix.nom)}
          <button type="button" class="grid content-start gap-2 rounded-card border border-border-strong bg-card p-3 text-left hover:border-accent aria-pressed:border-accent aria-pressed:bg-accent-soft"
            aria-pressed={defaut===choix.nom} onclick={()=>defaut=defaut===choix.nom?'':choix.nom}>
            <span class="grid grid-cols-2 gap-2">
              {#each [['avant','Avant'],['apres','Après']] as [cote,mot] (cote)}
                <span class="relative block aspect-[4/5] overflow-hidden rounded-md bg-sunk">
                  <img src="/exemples/{choix.image}-{cote}.webp" alt="" loading="lazy" class="size-full object-cover" />
                  <span class="{pastille} absolute bottom-1 left-1 bg-sunk">{cote==='avant'?'✕':'✓'} {mot}</span>
                </span>
              {/each}
            </span>
            <span class="font-semibold">{choix.nom}</span>
            <span class={hint}>Ex. {choix.exemple}</span>
          </button>
        {/each}
      </div>
      <label class={label}>{defaut?'Précision facultative':'Ou décris le défaut avec tes mots'}
        <textarea rows="2" maxlength="500" class="{field} text-sm font-normal" bind:value={precision} placeholder="Ex. La clé doit rester dans sa main droite."></textarea>
      </label>
      <p class="text-fg-muted">ChatGPT recevra la consigne, les références de la scène et {video?'jusqu’à trois images extraites de la vidéo, sans le son':'l’image à corriger'}. Aucune prise ne sera relancée. Les exemples sont des images créées par IA.</p>
      <div class={dialogActions}><Button variant="primary" disabled={!defaut&&!precision.trim()} title={defaut||precision.trim()?undefined:'Choisis un défaut ou décris-le.'} onclick={demander}>Demander une correction</Button></div>
    {/if}
    {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
  </div>
</Dialog>
