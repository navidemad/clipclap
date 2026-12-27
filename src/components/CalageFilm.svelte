<script lang="ts">
import { onDestroy } from 'svelte';
import type { Controle } from '@/lib/controles';
import { production } from '@/lib/production.svelte';
import LigneControle from './LigneControle.svelte';
import Button from './ui/Button.svelte';

// Le calage de tout le film sur les voix, à la demande : une ligne de « Régler moi-même ».
let { pending, controle }: { pending: boolean; controle: Controle } = $props();
let controller = $state<AbortController>();
let message = $state('');
let revision = $state(0);
const summary = $derived(controller || revision === production.manualTiming ? message : '');
onDestroy(() => controller?.abort());
async function align() {
  controller = new AbortController();
  try {
    message = (await production.alignFilm(controller.signal, (text) => (message = text))) ?? 'Termine l’opération en cours puis réessaie.';
    revision = production.manualTiming;
  } finally {
    controller = undefined;
  }
}
</script>

<LigneControle {controle}>
  {#snippet detail()}{#if controller || summary}<p role="status">{summary}</p>{:else if pending}<p>{production.running ? 'Attends la fin de la production.' : controle.ton === 'ok' ? 'Recale-les si un mot tombe à côté de la voix.' : 'Synchronise le texte avec les voix des scènes reçues.'}</p>{/if}{/snippet}
  {#snippet action(description)}
    {#if controller}<Button size="sm" onclick={()=>controller?.abort()}>Arrêter l’écoute</Button>
    {:else if pending}<Button size="sm" aria-describedby={description} disabled={production.running} title={production.running?'Attends la fin de la production.':undefined} onclick={align}>Caler les sous-titres du film</Button>{/if}
  {/snippet}
</LigneControle>
