<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Copy from '@lucide/svelte/icons/copy';
import { draft } from '@/lib/draft.svelte';
import Button from '../ui/Button.svelte';

// La demande à l’IA : action principale dans l’en-tête d’étape (`head`), action de repli dans la carte « Ton adaptation ».
let {
  chat = false,
  head = false,
  withStyle = false,
  writer,
  writingStatus,
}: {
  /** Une proposition existe déjà */ chat?: boolean;
  head?: boolean;
  withStyle?: boolean;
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
</script>

{#snippet copy()}
  <Button variant="ghost" size="sm" aria-live="polite" disabled={copying || (original && !canAsk)} title={copying ? 'Copie en cours' : undefined} onclick={copyMessage}>
    {#if copied}<Check size={16} class="text-success" aria-hidden="true" />Copié
    {:else}<Copy size={16} aria-hidden="true" />Copier le message pour {writer}{/if}
  </Button>
{/snippet}

<div class={head ? 'flex flex-wrap items-center justify-end gap-2' : 'grid grid-cols-1 gap-2'}>
  <!-- Dans l’en-tête, l’action principale ferme la rangée. -->
  {#if head}{@render copy()}{/if}
  {#if draft.busy && writingStatus && !chat}
    <Button onclick={() => draft.abort()}>Arrêter</Button>
  {:else if chat}
    <!-- La proposition existe : repartir de zéro n'est plus l'action principale -->
    <Button disabled={dis || !canAsk} title={dis ? draft.status : !canAsk ? 'Ajoute une transcription ou des images' : undefined} onclick={() => draft.startAdaptation()}>Recommencer avec {writer}</Button>
  {:else}
    <Button id="askAdaptation" variant={withStyle ? 'secondary' : 'primary'} fullWidth={!head} disabled={dis || !canAsk} title={dis ? draft.status : undefined} onclick={() => draft.startAdaptation()}>
      <span>{D.reinvent ? 'Demander trois concepts' : original ? 'Demander une histoire' : 'Demander l’adaptation'}<span class="sr-only">{` à ${writer}`}</span>{withStyle ? ' avec ce style' : ''}</span>
    </Button>
  {/if}
  {#if !head}{@render copy()}{/if}
</div>
