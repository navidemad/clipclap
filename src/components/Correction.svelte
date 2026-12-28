<script lang="ts">
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Save from '@lucide/svelte/icons/save';
import Sparkles from '@lucide/svelte/icons/sparkles';
import Undo from '@lucide/svelte/icons/undo-2';
import { onDestroy } from 'svelte';
import { DEFAUT_LIBRE, defauts } from '@/lib/correction';
import { type Job, production } from '@/lib/production.svelte';
import { DemandeIA } from '@/lib/retouche.svelte';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { errText } from '@/lib/util';
import AttenteIA from './produce/AttenteIA.svelte';
import ComparerTexte from './produce/ComparerTexte.svelte';
import { dialogActions, field, hint, label, pastille } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// `bouton` : faux quand un menu porte déjà la commande et ouvre la fenêtre lui-même.
let { job, onrefaire, bouton = true }: { job: Job; onrefaire: () => void; bouton?: boolean } = $props();
let dialog = $state<HTMLDialogElement>();
const id = $props.id();
const video = $derived(job.kind === 'video');
const planche = $derived(job.group === 'char');
const laPrise = $derived(planche ? 'la planche' : video ? 'la vidéo' : 'l’image');
const actuel = $derived(planche ? 'Ta planche actuelle' : video ? 'Ta vidéo actuelle' : 'Ton image actuelle');
// Une vidéo Happy Wan suit son propre prompt : l’IA de l’écriture le réécrit, et la vidéo peut être refaite aussitôt.
// Les autres visuels gardent leur consigne du scénario, complétée d’une correction par ChatGPT.
const ia = new DemandeIA();
const magi = $derived(production.suitPromptMagi(job));
const auteur = $derived(magi ? writerName(storyWriter()) : 'ChatGPT');
const occupe = $derived(production.ecritureMagi ? 'Attends la fin de l’écriture en cours.' : '');
// Le défaut se décrit en regardant le résultat, pas les exemples.
const actuelle = $derived(production.ready[job.out] ? production.urls[job.out] : undefined);
let defaut = $state('');
let precision = $state('');
let proposition = $state('');
let erreur = $state('');
let controller = $state<AbortController>();
let saving = $state(false);
let enregistree = $state(false);
// Corriger une vidéo Higgsfield change son texte : son prompt est alors à réécrire avant de la refaire.
const attente = $derived(enregistree ? production.blockedJob(job) : '');
let depart = $state(0);
let before = '';
let url = '';
function stop() {
  controller?.abort();
  controller = undefined;
  ia.arreter();
}
onDestroy(stop);
export function open() {
  proposition = '';
  erreur = '';
  enregistree = false;
  ia.oublier();
  dialog?.showModal();
}
async function demander() {
  if (magi) return ia.demander(job, [defaut, precision.trim()].filter(Boolean).join(' : '));
  const request = new AbortController();
  controller = request;
  depart = Date.now();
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
  if (ia.proposition) {
    enregistree = await ia.garder(job);
    return;
  }
  saving = true;
  const ok = await production.appliquerCorrection(job, before, url, proposition);
  saving = false;
  if (ok) enregistree = true;
  else erreur = 'Consigne non enregistrée. Ferme cette fenêtre et vérifie la prise avant de réessayer.';
}
</script>
{#if bouton}<Button size="sm" class="justify-self-start" aria-haspopup="dialog" onclick={open} align="start"><Sparkles size={16} aria-hidden="true" />Corriger avec l’IA</Button>{/if}
<Dialog width="atelier" heading={'Corriger avec l’IA · '+job.label} bind:element={dialog} aria-labelledby={id} onclose={stop}>
  <div class="grid gap-3 text-sm">
    {#if enregistree}
      <p role="status">Consigne enregistrée. {laPrise[0].toUpperCase()+laPrise.slice(1)} actuelle ne change pas tant que tu ne la refais pas.</p>
      {#if attente}<p class="text-fg-muted">{attente}</p>{/if}
      <div class={dialogActions}>
        <Button onclick={()=>dialog?.close()}>Plus tard</Button>
        {#if !attente}<Button variant="primary" onclick={()=>{dialog?.close();onrefaire()}}><RefreshCw size={16} aria-hidden="true" />Refaire maintenant</Button>{/if}
      </div>
    {:else if ia.proposition}
      <ComparerTexte avant={ia.avant} apres={ia.proposition.texte} changements={ia.proposition.changements} {auteur} />
      <div class={dialogActions}>
        <p class="{hint} mr-auto">La vidéo actuelle ne change pas. Le prix s’affichera avant d’en demander une nouvelle.</p>
        <Button disabled={ia.enregistre} title={ia.enregistre?'Enregistrement en cours':undefined} onclick={()=>ia.oublier()}><Undo size={16} aria-hidden="true" />Garder mon texte</Button>
        <Button variant="primary" disabled={ia.enregistre} title={ia.enregistre?'Enregistrement en cours':undefined} onclick={appliquer}><Save size={16} aria-hidden="true" />Accepter la proposition</Button>
      </div>
    {:else if proposition}
      <p>Consigne proposée pour la prochaine génération. Elle remplacera la correction précédente, sans modifier la prise actuelle.</p>
      <p class="rounded-control bg-input p-3 wrap-anywhere">{proposition}</p>
      <p class="text-fg-muted">Après enregistrement, tu pourras refaire {laPrise} tout de suite ou plus tard.</p>
      <div class={dialogActions}>
        <Button disabled={saving} onclick={()=>{proposition='';erreur=''}}><Undo size={16} aria-hidden="true" />Revoir le défaut</Button>
        <Button variant="primary" disabled={saving} onclick={appliquer}><Save size={16} aria-hidden="true" />Enregistrer la consigne</Button>
      </div>
    {:else if ia.depuis || controller}
      <AttenteIA titre="{auteur} prépare une proposition" depuis={ia.depuis ?? depart} onarreter={stop} />
    {:else}
      <!-- Une planche montre un personnage seul : les défauts d’une scène ne lui vont pas, le créateur dit le sien. -->
      {#if !planche}
        <p id="{id}-choix" class="font-semibold">Que veux-tu corriger ?</p>
        <div class="grid {video?'grid-cols-6':'grid-cols-5'} gap-3" role="group" aria-labelledby="{id}-choix">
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
      {/if}
      <div class="grid {actuelle?'grid-cols-[auto_minmax(0,1fr)]':''} items-start gap-bloc">
        {#if actuelle}
          <figure class="grid gap-1">
            {#if video}<!-- svelte-ignore a11y_media_has_caption --><video src={actuelle} controls preload="metadata" class="h-[26vh] rounded-md bg-sunk"></video>
            {:else}<img src={actuelle} alt="" class="{planche?'h-[50vh]':'h-[26vh]'} rounded-md bg-sunk" />{/if}
            <figcaption class={hint}>{actuel}</figcaption>
          </figure>
        {/if}
        <label class={label}>{planche?'Que veux-tu corriger ?':defaut?'Précision facultative':'Ou décris le défaut avec tes mots'}
          <textarea rows={planche?4:2} maxlength="500" class="{field} text-sm font-normal" bind:value={precision} placeholder={planche?'Ex. Elle doit paraître 75 ans, avec des rides douces.':'Ex. La clé doit rester dans sa main droite.'}></textarea>
        </label>
      </div>
      <div class={dialogActions}>
        <p class="{hint} mr-auto max-w-[90ch]">{auteur} recevra {planche?'la consigne et la planche à corriger':`${magi?'la consigne vidéo':'la consigne'}, les références de la scène et ${video?'jusqu’à trois images extraites de la vidéo, sans le son':'l’image à corriger'}`}, avec ton abonnement. Aucune prise ne sera relancée.{planche?'':' Les exemples sont des images créées par IA.'}</p>
        <Button variant="primary" disabled={(!defaut&&!precision.trim())||!!occupe} title={occupe||(defaut||precision.trim()?undefined:planche?'Décris ce qu’il faut corriger.':'Choisis un défaut ou décris-le.')} onclick={demander}><Sparkles size={16} aria-hidden="true" />Demander une correction</Button></div>
    {/if}
    {#if erreur||ia.erreur}<p role="alert" class="text-danger">{erreur||ia.erreur}</p>{/if}
  </div>
</Dialog>
