<script lang="ts">
import { onDestroy } from 'svelte';
import { defauts } from '@/lib/correction';
import { type Job, production } from '@/lib/production.svelte';
import { errText } from '@/lib/util';
import { dialogActions, field } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let { job }: { job: Job } = $props();
let dialog = $state<HTMLDialogElement>();
const id = $props.id();
const video = $derived(job.kind === 'video');
let defaut = $state(defauts[0]);
let precision = $state('');
let proposition = $state('');
let erreur = $state('');
let controller = $state<AbortController>();
let saving = $state(false);
let before = '';
let url = '';
function stop() {
  controller?.abort();
  controller = undefined;
}
onDestroy(stop);
async function demander() {
  const request = new AbortController();
  controller = request;
  erreur = '';
  before = job.prompt;
  url = production.urls[job.out];
  try {
    const texte = await production.conseiller(job, defaut, precision, request.signal);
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
  if (ok) dialog?.close();
  else erreur = 'Consigne non enregistrée. Ferme cette fenêtre et vérifie la prise avant de réessayer.';
}
</script>
<Button size="sm" class="justify-self-start" aria-haspopup="dialog" onclick={()=>{proposition='';erreur='';dialog?.showModal()}}>Corriger avec ChatGPT</Button>
<Dialog width="edit" heading={'Corriger · '+job.label} bind:element={dialog} aria-labelledby={id} onclose={stop}>
  <div class="grid gap-3 text-sm">
    {#if proposition}
      <p>Consigne proposée pour la prochaine génération. Elle remplacera la correction précédente, sans modifier la prise actuelle.</p>
      <p class="rounded-control bg-input p-3 wrap-anywhere">{proposition}</p>
      <p class="text-fg-muted">Après enregistrement, tu pourras refaire {video?'la vidéo':'l’image'} séparément.</p>
      <div class={dialogActions}>
        <Button disabled={saving} onclick={()=>{proposition='';erreur=''}}>Revoir le défaut</Button>
        <Button variant="primary" disabled={saving} onclick={appliquer}>Enregistrer la consigne</Button>
      </div>
    {:else if controller}
      <p role="status">ChatGPT prépare la correction…</p>
      <Button onclick={stop}>Arrêter</Button>
    {:else}
      <label>Que veux-tu corriger ?
        <select class={field} bind:value={defaut}>
          {#each (video?defauts:defauts.slice(0,-1)) as choix (choix)}<option>{choix}</option>{/each}
        </select>
      </label>
      <label>Précision facultative
        <textarea rows="2" maxlength="500" class={field} bind:value={precision} placeholder="Ex. La clé doit rester dans sa main droite."></textarea>
      </label>
      <p class="text-fg-muted">ChatGPT recevra la consigne, les références de la scène et {video?'jusqu’à trois images extraites de la vidéo, sans le son':'l’image à corriger'}. Aucune prise ne sera relancée.</p>
      <div class={dialogActions}><Button variant="primary" onclick={demander}>Demander une correction</Button></div>
    {/if}
    {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
  </div>
</Dialog>
