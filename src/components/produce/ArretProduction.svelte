<script lang="ts">
import Pause from '@lucide/svelte/icons/pause';
import Square from '@lucide/svelte/icons/square';
import { production } from '@/lib/production.svelte';
import ActionMenu from '../ui/ActionMenu.svelte';

// Les deux façons d’arrêter une production, derrière un seul bouton. L’effet de chacune se lit avant de cliquer :
// une vidéo déjà envoyée est payée.
let {
  apres,
  video,
}: {
  /** Ce que la production finit avant de s’arrêter : « cette tâche », « ces vidéos ». */
  apres: string;
  /** Une vidéo est en cours : déjà envoyée, elle reste payée. */
  video: boolean;
} = $props();
const ligne =
  'flex w-full items-start gap-2 rounded-sm px-3 py-2 text-left text-xs hover:bg-card-hover focus-within:bg-card-hover disabled:text-disabled-fg';
</script>

<ActionMenu label="Arrêter la production">
  {#snippet bouton()}<Square size={16} aria-hidden="true" />Arrêter…{/snippet}
  <button type="button" role="menuitem" tabindex="-1" class={ligne} disabled={production.pausing} title={production.pausing ? 'Arrêt déjà demandé' : undefined} onclick={() => production.pauseAfter()}>
    <Pause size={16} class="shrink-0" aria-hidden="true" />
    <span class="grid gap-1"><b>{production.pausing ? 'Arrêt déjà demandé' : `Arrêter après ${apres}`}</b>
      <span>{production.pausing ? 'ClipClap attend les résultats des demandes envoyées.' : 'Ce qui est déjà envoyé arrive, la suite ne part pas.'}</span></span>
  </button>
  <button type="button" role="menuitem" tabindex="-1" class={ligne} onclick={() => production.stopAll()}>
    <Square size={16} class="shrink-0" aria-hidden="true" />
    <span class="grid gap-1"><b>Arrêter tout de suite</b>
      <span>ClipClap n’attend plus. {video ? 'Une vidéo déjà envoyée reste payée' : 'Une demande déjà envoyée reste comptée'}, tu pourras la récupérer ensuite.</span></span>
  </button>
</ActionMenu>
