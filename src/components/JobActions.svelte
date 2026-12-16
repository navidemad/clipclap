<script lang="ts">
import Clock from '@lucide/svelte/icons/clock';
import Copy from '@lucide/svelte/icons/copy';
import Ellipsis from '@lucide/svelte/icons/ellipsis';
import ExternalLink from '@lucide/svelte/icons/external-link';
import FileUp from '@lucide/svelte/icons/file-up';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { toast } from '@/lib/feedback.svelte';
import { modKey } from '@/lib/platform';
import { type Job, production } from '@/lib/production.svelte';
import { accountError, discardLabel, recoveryLabel, remedies } from '@/lib/refs';
import { applyRemedy } from '@/lib/remedy';
import { cardState, STATES, stateWord } from '@/lib/states';
import CompareImages from './CompareImages.svelte';
import DiscardDialog from './DiscardDialog.svelte';
import GenerationDialog from './GenerationDialog.svelte';
import { field } from './ui';
import Button from './ui/Button.svelte';
import StatusBadge from './ui/StatusBadge.svelte';

let { job, awaitingResult }: { job: Job; awaitingResult: boolean } = $props();
let discard = $state<DiscardDialog>();
const ready = $derived(!!production.ready[job.out]);
const s = $derived(production.st(job));
const key = $derived(cardState(ready, s.st, s.pendingResult, s.collectionFailed));
const generating = $derived(job.kind === 'video' ? 'Grok génère' : 'Codex génère');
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
  s.st === 'err' ? remedies(s.err ?? '', production.service(job), s.pendingResult, production.conn[job.lane] === 'ok') : [],
);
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
let menu: HTMLDetailsElement;
let confirmation = $state<GenerationDialog>();
const close = () => menu.removeAttribute('open');
const copy = async () => {
  close();
  try {
    await navigator.clipboard.writeText(job.prompt);
    manualCopy = false;
    toast('Consigne copiée');
  } catch {
    manualCopy = true;
  }
};
</script>

<svelte:window
  onclick={(e) => {
    if (menu && !menu.contains(e.target as Node)) close();
  }}
  onkeydown={(e) => {
    // Échap ferme le menu ouvert et rend le focus à son bouton
    if (e.key === 'Escape' && menu?.open) {
      close();
      menu.querySelector('summary')?.focus();
    }
  }}
/>

<div class="flex flex-wrap items-center justify-between gap-1">
  <StatusBadge status={STATES[key].status} label={key === 'run' ? generating : stateWord(key)} />
  <details aria-label="Actions · {job.label}" bind:this={menu} class="relative"
    ontoggle={() => {
      if (menu?.open) menu.querySelector('.floating-menu')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }}>
    <summary aria-label="Autres actions : {job.label}" class="grid size-8 cursor-pointer list-none place-items-center rounded-control border border-border-strong hover:bg-card-hover [&::-webkit-details-marker]:hidden">
      <Ellipsis size={18} aria-hidden="true" />
    </summary>
    <div class="floating-menu origin-top-right absolute right-0 z-20 mt-1 grid w-70 scroll-my-2 gap-0.5 rounded-control border border-border-strong bg-card p-1 shadow-lg">
      {#each others as r (r.label)}
        <button type="button" class={item} onclick={() => {close(); applyRemedy(job, r);}}>
          {#if r.action === 'settings'}<Clock size={16} aria-hidden="true" />
          {:else}<ExternalLink size={16} aria-hidden="true" />{/if}
          {r.label}
        </button>
      {/each}
      {#if !blocked && (late || collect || (ready && job.kind === 'image'))}
        <button type="button" class={item} disabled={production.running}
          title={busy ?? `Envoie une nouvelle demande à ${production.service(job)} : une génération de plus`}
          onclick={() => {close(); confirmation?.open();}}>
          <RefreshCw size={16} aria-hidden="true" /><span>Demander une nouvelle {what}<br/>Compte pour une génération de plus.</span>
        </button>
      {/if}
      {#if collect && ready && job.kind === 'image'}
        <button type="button" class={item} disabled={production.running} title={busy} onclick={() => {close(); production.downloadImage(job.id);}}>Télécharger le fichier précédent</button>
      {/if}
      {#if late && blocked && production.imagesReady && !production.state.imagesApproved}
        <button type="button" class={item} disabled={production.running} title={busy} onclick={() => {close(); production.approveImages();}}>Valider les images</button>
      {/if}
      {#if late && !s.collectionFailed && (ready || blocked)}
        <button type="button" class="{item} text-danger" aria-haspopup="dialog" disabled={production.running} title={busy} onclick={() => {close();menu?.querySelector('summary')?.focus();discard?.open();}}>
          {discardLabel(job.kind)}
        </button>
      {/if}
      <button type="button" class={item} onclick={copy}><Copy size={16} aria-hidden="true" />Copier la consigne</button>
      <label class="{item} cursor-pointer focus-within:outline-2 focus-within:outline-link">
        <FileUp size={16} aria-hidden="true" />Remplacer par un fichier
        <input
          type="file"
          id="media-{job.id}" class="sr-only"
          accept={job.kind === 'video' ? 'video/*' : 'image/*'}
          onchange={(e) => {
            close();
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (file) production.replaceMedia(job.out, file);
          }}
        />
      </label>
    </div>
  </details>
</div>
{#if late}<DiscardDialog bind:this={discard} {job}/>{/if}
{#if key === 'ready' && s.manual}<span class="text-xs text-fg-muted">ajoutée à la main</span>{/if}
{#if (key === 'err' || late || key === 'blocked') && s.err}<p class="text-xs {late?'text-warning':'text-danger'}">{accountError(s.err) && production.conn[job.lane] === 'ok' && !late ? 'Compte vérifié. Réessaie cette tâche.' : s.err}</p>{/if}
{#if blocked && !production.running && !awaitingResult}<p class="text-xs text-fg-muted">{blocked}</p>{/if}
{#if late && s.request && !busy}
  {@const action = recoveryLabel(job.kind,s.collectionFailed)}
  <Button size="sm" id="action-{job.id}" aria-label="{action} · {job.label}"
    onclick={() => production.collectOne(job.id)}>{action}</Button>
{/if}
{#if !collect && ((ready && job.kind === 'image') || (!blocked && !late))}
{#if busy}<p class="text-xs text-fg-muted" id="busy-{job.id}">{busy}</p>{/if}
<div class="flex">
  {#if ready && job.kind === 'image'}
    <Button size="sm" aria-describedby={busy?`busy-${job.id}`:undefined} aria-label="Télécharger · {job.label}" title={busy ?? job.label}
      disabled={production.running} onclick={() => production.downloadImage(job.id)}>Télécharger</Button>
  {:else}
    <Button size="sm" aria-describedby={busy?`busy-${job.id}`:undefined} disabled={production.running} id="action-{job.id}" aria-label="{actionLabel} · {job.label}" title={busy} onclick={() => ready ? confirmation?.open() : production.runOne(job.id)}>{actionLabel}</Button>
  {/if}
</div>
{/if}
{#if ready && job.kind === 'image' && job.group === 'scene'}
  {#key production.urls[job.out]}
    <CompareImages {job} />
  {/key}
{/if}
{#if ready && job.thumbnail && !awaitingResult && !blocked}
  <Button variant="ghost" size="sm" class="justify-self-start" disabled={production.running} title={busy ?? 'Demander une nouvelle image à Codex'} onclick={()=>confirmation?.open()}>Refaire la miniature</Button>
{/if}
{#key job}
  <GenerationDialog bind:this={confirmation} label={job.label} video={job.kind === 'video'} pending={!!late} {ready}
    onconfirm={() => production.runOne(job.id)} />
{/key}
{#if manualCopy}
  <div class="grid gap-1.5" role="alert">
    <label class="text-xs text-danger" for="prompt-{job.id}">Copie automatique impossible. Copie le texte sélectionné avec {modKey()} + C.</label>
    <textarea id="prompt-{job.id}" bind:this={promptBox} readonly rows="4" class="{field} text-sm" value={job.prompt}></textarea>
    <Button variant="ghost" size="sm" onclick={() => (manualCopy = false)}>Masquer le texte</Button>
  </div>
{/if}
