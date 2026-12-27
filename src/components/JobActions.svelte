<script lang="ts">
import Clock from '@lucide/svelte/icons/clock';
import Columns2 from '@lucide/svelte/icons/columns-2';
import Copy from '@lucide/svelte/icons/copy';
import Download from '@lucide/svelte/icons/download';
import ExternalLink from '@lucide/svelte/icons/external-link';
import FileUp from '@lucide/svelte/icons/file-up';
import Images from '@lucide/svelte/icons/images';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { codeTache } from '@/lib/erreurs';
import { toast } from '@/lib/feedback.svelte';
import { modKey } from '@/lib/platform';
import { type Job, production } from '@/lib/production.svelte';
import { discardLabel, remedies } from '@/lib/refs';
import { applyRemedy } from '@/lib/remedy';
import { cardState, STATES, stateWord } from '@/lib/states';
import { estHiggsfield, serviceMessage } from '@/lib/tabs';
import Correction from './Correction.svelte';
import DiscardDialog from './DiscardDialog.svelte';
import GenerationDialog from './GenerationDialog.svelte';
import { field, lienIcone } from './ui';
import ActionMenu from './ui/ActionMenu.svelte';
import Button from './ui/Button.svelte';
import StatusBadge from './ui/StatusBadge.svelte';

// `onpanneau` : dans l’inspecteur de la scène, « Refaire » et « Corriger » restent visibles pour l’image comme pour la vidéo.
// Le menu regroupe le reste ; la comparaison et les prises s’ouvrent à la place de la fiche.
// `prisesVisibles` : l’inspecteur des visuels a son propre bouton « Voir les prises », le menu ne le répète pas.
let {
  job,
  awaitingResult,
  prisesVisibles = false,
  onpanneau,
}: { job: Job; awaitingResult: boolean; prisesVisibles?: boolean; onpanneau?: (vue: 'prises' | 'variante', job: Job) => void } = $props();
let discard = $state<DiscardDialog>();
const ready = $derived(!!production.ready[job.out]);
const s = $derived(production.st(job));
const key = $derived(cardState(ready, production.suivi(job) ? 'run' : s.st, s.pendingResult, s.collectionFailed));
const position = $derived(production.lot?.ids.indexOf(job.id) ?? -1);
const generating = $derived(`${production.service(job)} génère`);
const item =
  'flex items-center gap-2 rounded-sm px-3 py-2 text-left text-xs hover:bg-card-hover focus-within:bg-card-hover disabled:text-disabled-fg';
const busy = $derived(
  production.progress.montage
    ? 'Attends la fin de la préparation du montage.'
    : production.running
      ? 'Une production est en cours : attends la fin, ou clique sur Arrêter'
      : undefined,
);
const blocked = $derived(production.blockedJob(job));
const fixes = $derived(
  s.st === 'err' ? remedies(codeTache(s), production.service(job), s.pendingResult, production.conn[production.site(job)] === 'ok') : [],
);
const prises = $derived(production.takesFor(job.out).length);
// Ailleurs, une image prête garde « Télécharger » et sa relance reste dans le menu.
const telecharger = $derived(ready && job.kind === 'image' && !onpanneau);
const actionLabel = $derived(ready ? 'Refaire' : s.st === 'err' ? 'Réessayer' : 'Générer');
const collect = $derived(s.request && fixes.find((r) => r.action === 'collect'));
const others = $derived(fixes.filter((r) => r.action !== 'collect' && r.action !== 'retry'));
// Une demande déjà partie : en refaire une coûte une génération de plus, le bouton le dit
const late = $derived(production.awaitingResult(job));
const what = $derived(job.kind === 'video' ? 'vidéo' : 'image');
// Presse-papiers indisponible : le texte s'affiche ici, sélectionné, au lieu d'un message qui disparaît
let manualCopy = $state(false);
let promptBox = $state<HTMLTextAreaElement>();
$effect(() => {
  if (manualCopy) promptBox?.select();
});
let picker: HTMLInputElement;
let confirmation = $state<GenerationDialog>();
const copy = async () => {
  try {
    await navigator.clipboard.writeText(job.prompt);
    manualCopy = false;
    toast('Consigne copiée');
  } catch {
    manualCopy = true;
  }
};
</script>

<div class="flex flex-wrap items-center justify-between gap-1">
  <StatusBadge status={STATES[key].status} label={key === 'run' ? generating : key==='todo' && position>=0 ? 'En attente · '+(position+1) : stateWord(key)} />
  <ActionMenu label={job.label} triggerId="menu-{job.id}">
    {#each others as r (r.label)}
      <button type="button" role="menuitem" tabindex="-1" class={item} onclick={() => { applyRemedy(job, r);}}>
        {#if r.action === 'settings'}<Clock size={16} aria-hidden="true" />
        {:else}<ExternalLink size={16} aria-hidden="true" />{/if}
        {r.label}
      </button>
    {/each}
    {#if collect && ready && job.kind === 'image'}
      <button type="button" role="menuitem" tabindex="-1" class={item} disabled={production.running} title={busy} onclick={() => { production.downloadImage(job.id);}}>Télécharger le fichier précédent</button>
    {/if}
    {#if late && blocked && production.imagesReady && !production.state.imagesApproved && !production.propositions.length}
      <button type="button" role="menuitem" tabindex="-1" class={item} disabled={production.running} title={busy} onclick={() => { document.querySelector<HTMLDialogElement>('#imageReview')?.showModal();}}>Valider les images</button>
    {/if}
    {#if late && !s.collectionFailed && (ready || blocked)}
      <button type="button" role="menuitem" tabindex="-1" class="{item} text-danger" aria-haspopup="dialog" disabled={production.running} title={busy} onclick={() => {discard?.open();}}>
        {discardLabel(job.kind)}
      </button>
    {/if}
    {#if onpanneau && ready && job.kind === 'image' && !collect}
      <button type="button" role="menuitem" tabindex="-1" class={item} disabled={production.running} title={busy} onclick={() => production.downloadImage(job.id)}>
        <Download size={16} aria-hidden="true" />Télécharger
      </button>
      {#if job.group === 'scene'}
        <button type="button" role="menuitem" tabindex="-1" class={item} disabled={production.running} title={busy} onclick={() => onpanneau('variante', job)}>
          <Columns2 size={16} aria-hidden="true" />Comparer une variante
        </button>
      {/if}
    {/if}
    {#if onpanneau && prises && !prisesVisibles}
      <button type="button" role="menuitem" tabindex="-1" class={item} disabled={production.running || awaitingResult}
        title={awaitingResult ? 'Récupère la demande en attente pour voir les prises.' : busy} onclick={() => onpanneau('prises', job)}>
        <Images size={16} aria-hidden="true" />Voir les prises ({prises + Number(ready)})
      </button>
    {/if}
    <button type="button" role="menuitem" tabindex="-1" class={item} onclick={copy}><Copy size={16} aria-hidden="true" />Copier la consigne</button>
    <button type="button" role="menuitem" tabindex="-1" class={item} onclick={()=>picker.click()}>
      <FileUp size={16} aria-hidden="true" />Remplacer par un fichier
    </button>
    <!-- En dernier : le menu donne le focus à sa première ligne, qui ne doit pas être celle qui consomme une génération. -->
    {#if !blocked && (late || collect || telecharger)}
      <button type="button" role="menuitem" tabindex="-1" class={item} disabled={production.running}
        title={busy}
        onclick={() => { confirmation?.open();}}>
        <RefreshCw size={16} aria-hidden="true" /><span>Demander une nouvelle {what}<br/>Compte pour une génération de plus.</span>
      </button>
    {/if}
  </ActionMenu>
  <input type="file" hidden bind:this={picker} id="media-{job.id}"
    accept={job.kind === 'video' ? 'video/*' : 'image/*'}
    onchange={(e) => {
      const file = e.currentTarget.files?.[0];
      e.currentTarget.value = '';
      if (file) production.proposerFichier(job, file);
    }}
  />
</div>
{#if late}<DiscardDialog bind:this={discard} {job}/>{/if}
{#if key === 'ready' && s.manual}<span class="text-xs text-fg-muted">ajoutée à la main</span>{/if}
{#if (key === 'err' || late || key === 'blocked') && s.err}<p class="text-xs {late?'text-warning':'text-danger'}">{codeTache(s) === 'connexion' && production.conn[production.site(job)] === 'ok' && !late ? 'Compte vérifié. Réessaie cette tâche.' : serviceMessage(s.err)}</p>{/if}
{#if blocked && !production.running && !awaitingResult}<p class="text-xs text-fg-muted">{blocked}</p>{/if}
{#if late && s.request && !busy}
  <a class="{lienIcone} text-xs text-link underline" href="#recover-{job.id}">Voir la demande en attente</a>
{/if}
{#if !collect && (telecharger || (!blocked && !late))}
{#if busy && !production.running}<p class="sr-only" id="busy-{job.id}">{busy}</p>{/if}
<div class="flex">
  {#if telecharger}
    <Button size="sm" aria-describedby={production.running?undefined:busy?`busy-${job.id}`:undefined} aria-label="Télécharger · {job.label}" title={busy ?? job.label}
      disabled={production.running} onclick={() => production.downloadImage(job.id)}>Télécharger</Button>
  {:else}
    <Button size="sm" aria-describedby={production.running?undefined:busy?`busy-${job.id}`:`cost-${job.id}`} disabled={production.running} id="action-{job.id}" aria-label="{actionLabel} · {job.label}" title={busy} onclick={() => ready ? confirmation?.open() : production.runOne(job.id)}>{actionLabel}</Button>
  {/if}
</div>
{#if !production.running && !telecharger}<p class="text-xs text-fg-muted" id="cost-{job.id}">{estHiggsfield(production.site(job)) ? `Payant avec ${production.service(job)}. Le prix s’affiche avant l’envoi.` : `1 génération sur ${production.service(job)}`}</p>{/if}
{/if}
{#key job}
  <GenerationDialog bind:this={confirmation} label={job.label} video={job.kind === 'video'} pending={!!late} {ready} suite={production.suites(job)}
    onconfirm={() => production.runOne(job.id)} />
{/key}
{#if manualCopy}
  <div class="grid gap-2" role="alert">
    <label class="text-xs text-danger" for="prompt-{job.id}">Copie automatique impossible. Copie le texte sélectionné avec {modKey()} + C.</label>
    <textarea id="prompt-{job.id}" bind:this={promptBox} readonly rows="4" class="{field} text-sm" value={job.prompt}></textarea>
    <Button variant="ghost" size="sm" onclick={() => (manualCopy = false)}>Masquer le texte</Button>
  </div>
{/if}

{#if ready && job.group==='scene' && job.prompt && !busy && !awaitingResult && !late}
  {#key job}
    <Correction {job} onrefaire={() => confirmation?.open()} />
  {/key}
{/if}
