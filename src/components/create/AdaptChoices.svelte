<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Copy from '@lucide/svelte/icons/copy';
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import AccountGuide from '../AccountGuide.svelte';
import Adaptation from '../Adaptation.svelte';
import { segment, segmentGroup } from '../ui';
import Button from '../ui/Button.svelte';

// Les choix d'adaptation et la demande à l'IA : l'action principale de Créer tant qu'il n'y a pas de proposition.
let {
  chat,
  writer,
  writingStatus,
  besideVideo = false,
  choosing,
  onnavigate,
}: {
  choosing?: boolean;
  onnavigate?: (index: number, target?: string) => void;
  besideVideo?: boolean /** Une proposition existe déjà */;
  chat: boolean;
  writer: string;
  writingStatus: string;
} = $props();
const D = $derived(draft.d);
const original = $derived(D.idea != null);
const dis = $derived(draft.busy);
const canAsk = $derived(draft.canAsk());
let copied = $state(false);
let copying = $state(false);
async function copyMessage() {
  copying = true;
  copied = await draft.copyBrief();
  copying = false;
}
$effect(() => {
  if (!copied) return;
  const timer = setTimeout(() => (copied = false), 2000);
  return () => clearTimeout(timer);
});
const save = () => draft.save().catch(() => reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
</script>

{#snippet mode()}
<div class="grid justify-items-start gap-2">
  <div role="group" aria-label={original ? 'Comment développer ton idée ?' : 'Comment adapter la vidéo ?'} class={segmentGroup}>
    {#each [false, true] as choice (choice)}
      <button type="button" class={segment} disabled={dis} title={dis ? draft.status : undefined} aria-pressed={!!D.reinvent === choice}
        onclick={() => {draft.d.reinvent = choice; save();}}>
        {original ? (choice ? 'Explorer trois pistes' : 'Développer mon idée') : choice ? 'Réinventer le concept' : 'Adaptation fidèle'}
      </button>
    {/each}
  </div>
  <p class="text-sm text-fg-muted">{original ? (D.reinvent ? 'Choisis une piste avant de détailler les scènes.' : 'ChatGPT propose les personnages et le déroulé de ton histoire.') : D.reinvent
    ? 'Garde la trame et la chute. Choisis entre trois idées inédites.'
    : 'Garde l’histoire, l’accroche et la chute. Donne un nouveau look aux personnages.'}</p>
</div>
{/snippet}
{#if !besideVideo}{@render mode()}{/if}
<Adaptation {choosing} {onnavigate} besideVideo={besideVideo ? mode : undefined} bind:styleId={draft.d.styleId} bind:ctype={draft.d.ctype} bind:options={draft.d.options}
  bind:changes={draft.d.changes} busy={dis ? draft.status : undefined} onchange={save}>
  {#snippet actions()}
    {#if chat}
      <p class="text-xs text-fg-muted">Pour appliquer ces choix à une nouvelle proposition, clique sur « Recommencer avec {writer} ».</p>
    {/if}
    <div class="grid grid-cols-1 gap-2">
      {#if canAsk && !dis && !chat}<AccountGuide writing site="gpt" target="askAdaptation" />{/if}
      {#if draft.busy && writingStatus && !chat}
        <Button onclick={() => draft.abort()}>Arrêter</Button>
      {:else if chat}
        <!-- La proposition existe : repartir de zéro n'est plus l'action principale -->
        <Button disabled={dis || !canAsk} title={dis ? draft.status : !canAsk ? 'Ajoute une transcription ou des images' : undefined} onclick={() => draft.startAdaptation()}>Recommencer avec {writer}</Button>
      {:else}
        {#if besideVideo && !choosing}
          <Button variant="primary" fullWidth onclick={()=>onnavigate?.(1)}>Choisir mes personnages</Button>
        {/if}
        <Button id="askAdaptation" variant={besideVideo && !choosing ? 'secondary':'primary'} fullWidth disabled={dis || !canAsk} title={dis ? draft.status : undefined} onclick={() => draft.startAdaptation()}>
          <span>{D.reinvent ? 'Demander trois concepts' : original ? 'Demander une histoire' : 'Demander l’adaptation'}<span class="sr-only">{` à ${writer}`}</span>{besideVideo && !choosing ? ' avec ce style' : ''}</span>
        </Button>
      {/if}
      <Button variant="ghost" size="sm" aria-live="polite" disabled={copying || (original && !canAsk)} title={copying ? 'Copie en cours' : undefined} onclick={copyMessage}>
        {#if copied}<Check size={16} class="text-success" aria-hidden="true" />Copié
        {:else}<Copy size={16} aria-hidden="true" />Copier le message pour {writer}{/if}
      </Button>
    </div>
    {#if !canAsk && !dis}
      <p class="text-xs text-fg-muted">{original ? 'Décris ton idée pour commencer.' : D.frames.length ? 'Coche les images à envoyer ou ajoute la transcription.' : 'Ajoute la vidéo ou sa transcription pour demander une adaptation.'}</p>
    {/if}
  {/snippet}
</Adaptation>
