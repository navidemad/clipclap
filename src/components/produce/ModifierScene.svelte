<script lang="ts">
import { type Job, production } from '@/lib/production.svelte';
import { applyRemedy } from '@/lib/remedy';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { estHiggsfield, serviceMessage } from '@/lib/tabs';
import DialogueEditor from '../DialogueEditor.svelte';
import { dialogActions, field, hint, label } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';
import Notice from '../ui/Notice.svelte';

// Le texte exact envoyé au service, à corriger après un refus. Réessayer sans rien changer redonnerait la même erreur.
let { job }: { job: Job } = $props();
const id = $props.id();
let dialog = $state<HTMLDialogElement>();
let saving = $state(false);
let refus = $state('');
let depart = $state('');
let retouche = $state<string>();
const n = $derived(job.n ?? 0);
// Happy Wan et Magi 2 reçoivent un prompt écrit d’après la scène, pas la consigne du scénario.
const higgsfield = $derived(job.kind === 'video' && estHiggsfield(production.site(job)));
const enregistre = $derived(higgsfield ? (production.state.magi?.[n]?.texte ?? '') : job.prompt);
const texte = $derived(retouche ?? enregistre);
const scene = $derived(production.pkg?.scenes.find((s) => s.n === job.n));
const ancien = $derived(higgsfield && !production.magiAJour(n));
const ecriture = $derived(production.ecritureMagi?.n === n);
const occupe = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : saving
      ? 'Enregistrement en cours'
      : ecriture
        ? 'Attends la fin de l’écriture.'
        : '',
);
const attente = $derived(occupe || (texte.trim() === depart.trim() && !ancien ? 'Change le texte avant de réessayer.' : ''));
export function open() {
  depart = enregistre;
  retouche = undefined;
  refus = '';
  dialog?.showModal();
}
async function enregistrer() {
  if (texte.trim() === enregistre.trim() && !ancien) return true;
  saving = true;
  if (higgsfield) refus = await production.modifierMagi(n, texte);
  else
    refus = (await production.modifierConsigne(job, job.prompt, texte))
      ? ''
      : 'Texte non enregistré. Garde les lignes « RÉPLIQUE » et leur format, puis réessaie.';
  saving = false;
  if (refus) return false;
  retouche = undefined;
  return true;
}
async function reessayer() {
  if (!(await enregistrer())) return;
  dialog?.close();
  await applyRemedy(job, { action: 'retry', label: 'Réessayer' });
}
async function reecrire() {
  refus = '';
  retouche = undefined;
  await production.ecrireMagi([n], true);
  if (production.erreurMagi?.n === n) refus = production.erreurMagi.texte;
}
</script>

<Button size="sm" aria-haspopup="dialog" aria-label="{job.n ? 'Modifier la scène' : 'Modifier la consigne'} · {job.label}" onclick={open}>{job.n ? 'Modifier la scène' : 'Modifier la consigne'}</Button>
<Dialog heading="Modifier · {job.label}" width="review" bind:element={dialog} aria-labelledby={id}>
  <div class="grid gap-bloc text-sm">
    {#if production.st(job).err}<p class="text-danger">{serviceMessage(production.st(job).err ?? '')}</p>{/if}
    <label class={label}>{higgsfield ? `Prompt envoyé à ${production.service(job)}` : `Consigne envoyée à ${production.service(job)}`}
      <textarea rows="12" class="{field} font-mono text-xs font-normal" spellcheck="false" readonly={!!occupe} value={texte} oninput={(e) => { retouche = e.currentTarget.value; refus = ''; }}></textarea>
    </label>
    {#if higgsfield}<p class={hint}>{production.service(job)} lit l’anglais. Remplace les mots qui peuvent choquer, comme une arme, du sang ou une marque, et garde les lignes « @Image ».</p>{/if}
    {#if refus}<p role="alert" class="text-danger">{refus}</p>{/if}
    {#if job.kind === 'video' && scene}<DialogueEditor {scene} demo={false} />{/if}
    {#if ancien}
      <Notice tone={ecriture ? 'info' : 'warning'} title={ecriture ? `${writerName(storyWriter())} réécrit le prompt` : 'La scène a changé'}>
        <p>{ecriture ? 'Aucune vidéo n’est demandée.' : 'Réécris le prompt avec ton abonnement, ou enregistre le texte ci-dessus s’il convient encore.'}</p>
        {#snippet aside()}{#if ecriture}<Button size="sm" onclick={() => production.arreterMagi()}>Arrêter</Button>{:else}<Button size="sm" disabled={!!occupe} title={occupe || undefined} onclick={reecrire}>Réécrire le prompt</Button>{/if}{/snippet}
      </Notice>
    {/if}
    <p class={hint}>{estHiggsfield(production.site(job)) ? `Payant avec ${production.service(job)}. Le prix s’affiche avant l’envoi.` : `Réessayer compte pour 1 génération sur ${production.service(job)}.`}</p>
    <div class={dialogActions}>
      <Button disabled={!!attente} title={attente || undefined} onclick={enregistrer}>Enregistrer</Button>
      <Button variant="primary" disabled={!!attente} title={attente || undefined} onclick={reessayer}>Enregistrer et réessayer</Button>
    </div>
  </div>
</Dialog>
