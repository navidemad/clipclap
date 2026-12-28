<script lang="ts">
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import ImageIcon from '@lucide/svelte/icons/image';
import Pencil from '@lucide/svelte/icons/pencil';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Save from '@lucide/svelte/icons/save';
import Sparkles from '@lucide/svelte/icons/sparkles';
import Undo from '@lucide/svelte/icons/undo-2';
import WandSparkles from '@lucide/svelte/icons/wand-sparkles';
import { onDestroy } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import { applyRemedy } from '@/lib/remedy';
import { DemandeIA } from '@/lib/retouche.svelte';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { estHiggsfield, serviceMessage } from '@/lib/tabs';
import Correction from '../Correction.svelte';
import DialogueEditor from '../DialogueEditor.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import { dialogActions, field, hint, label, voletTitre } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';
import Notice from '../ui/Notice.svelte';
import AttenteIA from './AttenteIA.svelte';
import ComparerTexte from './ComparerTexte.svelte';

// Après un refus : réessayer sans rien changer redonnerait la même erreur. À gauche, le créateur dit ce qu’il veut ou laisse
// l’IA chercher la cause ; à droite, le texte exact envoyé au service, puis la proposition à comparer. Rien n’est écrasé sans clic.
// `principale` : seule cause à régler, son bouton passe avant la relance payante.
let { job, principale = false }: { job: Job; principale?: boolean } = $props();
const id = $props.id();
const ia = new DemandeIA();
let dialog = $state<HTMLDialogElement>();
let saving = $state(false);
let refus = $state('');
let depart = $state('');
let demande = $state('');
let retouche = $state<string>();
const n = $derived(job.n ?? 0);
// Happy Wan reçoit un prompt écrit d’après la scène, pas la consigne du scénario.
const higgsfield = $derived(job.kind === 'video' && estHiggsfield(production.site(job)));
const enregistre = $derived(higgsfield ? (production.state.magi?.[n]?.texte ?? '') : job.prompt);
const texte = $derived(retouche ?? enregistre);
const scene = $derived(production.pkg?.scenes.find((s) => s.n === job.n));
const image = $derived(production.ready[`scene:${n}`] ? production.urls[`scene:${n}`] : undefined);
// Un refus vient parfois de l’image de départ : la corriger se propose ici, sans chercher la scène dans Visuels.
const depuis = $derived(job.kind === 'video' ? production.producer(`scene:${n}`) : undefined);
let correction = $state<Correction>();
let nouvelle = $state<GenerationDialog>();
const ancien = $derived(higgsfield && !production.magiAJour(n));
const auteur = $derived(writerName(storyWriter()));
const occupe = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : saving || ia.enregistre
      ? 'Enregistrement en cours'
      : ia.depuis || production.ecritureMagi
        ? 'Attends la fin de l’écriture.'
        : '',
);
const attente = $derived(
  occupe || (!ia.proposition && texte.trim() === depart.trim() && !ancien ? 'Change le texte avant de réessayer.' : ''),
);
onDestroy(() => ia.arreter());
export function open() {
  depart = enregistre;
  retouche = undefined;
  refus = '';
  demande = '';
  ia.oublier();
  dialog?.showModal();
}
async function enregistrer() {
  if (ia.proposition) {
    if (!(await ia.garder(job))) return false;
    retouche = undefined;
    return true;
  }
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
function demander(souhait: string) {
  refus = '';
  void ia.demander(job, souhait.trim(), texte);
}
</script>

<Button size="sm" variant={principale ? 'primary' : 'secondary'} aria-haspopup="dialog" aria-label="{job.n ? `Modifier la scène ${job.n}` : 'Modifier la consigne'} · {job.label}" onclick={open}><Pencil size={16} aria-hidden="true" />{job.n ? `Modifier la scène ${job.n}` : 'Modifier la consigne'}</Button>
<Dialog heading="Modifier · {job.label}" width="atelier" bind:element={dialog} aria-labelledby={id} onclose={() => ia.arreter()}>
  <div class="grid gap-bloc text-sm">
    <div class="grid grid-cols-[var(--panneau-etroit)_minmax(0,1fr)] items-start gap-sections">
      <div class="grid content-start gap-bloc">
        {#if production.st(job).err}<p class="text-danger">{serviceMessage(production.st(job).err ?? '')}</p>{/if}
        <label class={label}>Que veux-tu changer ?
          <textarea rows="3" maxlength="500" class="{field} text-sm font-normal" bind:value={demande} disabled={!!occupe} placeholder="Ex. Il pose le marteau avant de parler."></textarea>
        </label>
        <div class="flex flex-wrap gap-controle">
          <Button size="sm" disabled={!!occupe || !demande.trim()} title={occupe || (demande.trim() ? undefined : 'Écris d’abord ce que tu veux changer.')} onclick={() => demander(demande)}><Sparkles size={16} aria-hidden="true" />Demander à {auteur}</Button>
          <Button size="sm" disabled={!!occupe} title={occupe || undefined} onclick={() => demander('')}><WandSparkles size={16} aria-hidden="true" />Propose une correction</Button>
        </div>
        <p class={hint}>{auteur} réécrit le texte avec ton abonnement. {job.kind === 'video' ? 'Aucune vidéo n’est demandée.' : 'Aucune image n’est demandée.'}</p>
        {#if job.kind === 'video' && scene}<DialogueEditor {scene} demo={false} />{/if}
      </div>
      <div class="grid min-w-0 content-start gap-bloc">
        {#if ia.depuis}
          <AttenteIA titre="{auteur} prépare une proposition" depuis={ia.depuis} onarreter={() => ia.arreter()} />
        {/if}
        {#if ia.erreur}<p role="alert" class="text-danger">{ia.erreur}</p>{/if}
        {#if ia.proposition}
          <ComparerTexte avant={ia.avant} apres={ia.proposition.texte} changements={ia.proposition.changements} {auteur} />
        {:else}
          {#if ancien && !ia.depuis}
            <Notice tone="warning" title="La scène a changé">
              <p>Demande une correction à {auteur}, ou enregistre le texte ci-dessous s’il convient encore.</p>
            </Notice>
          {/if}
          <!-- L’anglais ne se relit pas : le créateur dit ce qu’il veut à gauche. Le texte exact reste à un clic. -->
          <details class="group rounded-md bg-app p-3" open={!higgsfield}>
            <summary class={voletTitre}>
              <span class="font-semibold">{job.kind === 'video' ? 'Consigne vidéo' : 'Consigne de l’image'}</span>
              <span class="grow text-xs text-fg-muted">Texte envoyé à {production.service(job)}{higgsfield ? ', en anglais' : ''}</span>
              <ChevronDown size={16} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" />
            </summary>
            <textarea aria-label={job.kind === 'video' ? 'Consigne vidéo' : 'Consigne de l’image'} class="{field} mt-2 h-[50vh] font-mono text-xs font-normal" spellcheck="false" readonly={!!occupe} value={texte} oninput={(e) => { retouche = e.currentTarget.value; refus = ''; }}></textarea>
            {#if higgsfield}<p class="{hint} mt-2">Si tu corriges toi-même, garde les lignes « @Image ».</p>{/if}
          </details>
        {/if}
        {#if image}<img src={image} alt="Image de départ de la scène {n}" class="max-h-[34vh] justify-self-start rounded-md bg-sunk" />
          {#if depuis?.prompt}<Button size="sm" class="justify-self-start" aria-haspopup="dialog" disabled={!!occupe} title={occupe || undefined} onclick={() => { dialog?.close(); correction?.open(); }}><ImageIcon size={16} aria-hidden="true" />Corriger l’image</Button>{/if}
        {/if}
        {#if refus}<p role="alert" class="text-danger">{refus}</p>{/if}
      </div>
    </div>
    <div class={dialogActions}>
      <p class="{hint} mr-auto">{higgsfield ? `Payant avec ${production.service(job)} : le prix s’affiche avant tout envoi.` : `Réessayer compte pour 1 génération sur ${production.service(job)}.`}</p>
      {#if ia.proposition}<Button variant="ghost" disabled={!!occupe} title={occupe || undefined} onclick={() => ia.oublier()}><Undo size={16} aria-hidden="true" />Garder mon texte</Button>{/if}
      <Button disabled={!!attente} title={attente || undefined} onclick={async () => { if (await enregistrer()) depart = enregistre; }}><Save size={16} aria-hidden="true" />Enregistrer</Button>
      <Button variant="primary" disabled={!!attente} title={attente || undefined} onclick={reessayer}><RefreshCw size={16} aria-hidden="true" />Enregistrer et réessayer</Button>
    </div>
  </div>
</Dialog>
{#if depuis}
  {#key depuis}
    <Correction bind:this={correction} bouton={false} job={depuis} onrefaire={() => nouvelle?.open()} />
    <GenerationDialog bind:this={nouvelle} label={depuis.label} video={false} pending={false} ready suite={production.suites(depuis)} onconfirm={() => production.runOne(depuis.id)} />
  {/key}
{/if}
