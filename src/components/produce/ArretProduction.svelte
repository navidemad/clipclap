<script lang="ts">
import Pause from '@lucide/svelte/icons/pause';
import Square from '@lucide/svelte/icons/square';
import { production } from '@/lib/production.svelte';
import Button from '../ui/Button.svelte';

// Les deux façons d’arrêter une production, avec leur effet écrit dessous.
let {
  apres,
  video,
}: {
  /** Ce que la production finit avant de s’arrêter : « cette tâche », « ces 3 vidéos ». */
  apres: string;
  /** Une vidéo est en cours : déjà envoyée, elle reste payée. */
  video: boolean;
} = $props();
</script>

<Button
  disabled={production.pausing} aria-describedby={production.pausing ? 'pauseHint' : undefined}
  title={production.pausing ? 'Arrêt déjà demandé' : 'Garde les résultats des demandes déjà envoyées et arrête la suite'}
  onclick={() => production.pauseAfter()}><Pause size={16} aria-hidden="true" />{production.pausing ? `Arrêt après ${apres}…` : `Arrêter après ${apres}`}</Button>
{#if production.pausing}<span id="pauseHint" class="text-sm text-fg-muted">ClipClap attend les résultats des demandes envoyées.</span>{/if}
<Button title="Interrompt aussi le suivi des demandes en cours" onclick={() => production.stopAll()}><Square size={16} aria-hidden="true" />Arrêter tout de suite</Button>
<!-- L’effet de chaque arrêt se lit avant de cliquer : une vidéo déjà envoyée est payée. -->
<p class="w-full text-xs text-fg-muted">{#if !production.pausing}<b>Arrêter après {apres}</b> : ce qui est déjà envoyé arrive, la suite ne part pas.{' '}{/if}<b>Arrêter tout de suite</b> : ClipClap n’attend plus. {video ? 'Une vidéo déjà envoyée reste payée' : 'Une demande déjà envoyée reste comptée'}, tu pourras la récupérer ensuite.</p>
