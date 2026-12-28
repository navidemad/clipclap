<script lang="ts">
import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
import Send from '@lucide/svelte/icons/send';
import Square from '@lucide/svelte/icons/square';
import { draft } from '@/lib/draft.svelte';
import Button from '../ui/Button.svelte';

// La demande à l’IA, sous le récapitulatif de l’écran Demande.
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
  dis
    ? draft.status
    : canAsk
      ? undefined
      : draft.nomEnDouble
        ? `Change d’abord le nom du nouveau personnage : ${draft.nomEnDouble} est déjà dans la série.`
        : D.idea != null
          ? 'Décris d’abord ton idée.'
          : 'Ajoute d’abord une transcription ou des images.',
);
</script>

{#if dis && writingStatus && !chat}
  <Button onclick={() => draft.abort()}><Square size={16} aria-hidden="true" />Arrêter</Button>
{:else if chat}
  <!-- La proposition existe : repartir de zéro n'est plus l'action principale -->
  <Button disabled={dis || !canAsk} title={raison} onclick={() => draft.startAdaptation()}><RotateCcw size={16} aria-hidden="true" />Recommencer avec {writer}</Button>
{:else}
  <Button id="askAdaptation" variant="primary" disabled={dis || !canAsk} title={raison} onclick={() => draft.startAdaptation()}>
    <Send size={18} aria-hidden="true" />
    <span>{D.reinvent ? 'Demander trois concepts' : D.idea != null ? 'Demander une histoire' : 'Demander l’adaptation'}{` à ${writer}`}</span>
  </Button>
{/if}
