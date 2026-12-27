<script lang="ts">
import { draft } from '@/lib/draft.svelte';
import Button from '../ui/Button.svelte';

// La demande à l’IA, dans l’en-tête de l’écran Demande.
let {
  chat = false,
  writer,
  writingStatus,
}: {
  /** Une proposition existe déjà */ chat?: boolean;
  writer: string;
  writingStatus: string;
} = $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const canAsk = $derived(draft.canAsk());
const raison = $derived(
  dis ? draft.status : canAsk ? undefined : D.idea != null ? 'Décris d’abord ton idée.' : 'Ajoute d’abord une transcription ou des images.',
);
</script>

{#if dis && writingStatus && !chat}
  <Button onclick={() => draft.abort()}>Arrêter</Button>
{:else if chat}
  <!-- La proposition existe : repartir de zéro n'est plus l'action principale -->
  <Button disabled={dis || !canAsk} title={raison} onclick={() => draft.startAdaptation()}>Recommencer avec {writer}</Button>
{:else}
  <Button id="askAdaptation" variant="primary" disabled={dis || !canAsk} title={raison} onclick={() => draft.startAdaptation()}>
    <span>{D.reinvent ? 'Demander trois concepts' : D.idea != null ? 'Demander une histoire' : 'Demander l’adaptation'}{` à ${writer}`}</span>
  </Button>
{/if}
