<script lang="ts">
import Pause from '@lucide/svelte/icons/pause';
import Square from '@lucide/svelte/icons/square';
import { production } from '@/lib/production.svelte';
import Button from '../ui/Button.svelte';

// Les deux façons d’arrêter une production, avec leur effet écrit à côté.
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

<!-- L’effet de chaque arrêt se lit avant de cliquer : une vidéo déjà envoyée est payée. -->
<div class="grid min-w-80 flex-1 gap-1 text-xs text-fg-muted">
  <p>{#if production.pausing}<span id="pauseHint">ClipClap attend les résultats des demandes envoyées.</span>{:else}<b>Arrêter après {apres}</b> : ce qui est déjà envoyé arrive, la suite ne part pas.{/if}</p>
  <p><b>Arrêter tout de suite</b> : ClipClap n’attend plus. {video ? 'Une vidéo déjà envoyée reste payée' : 'Une demande déjà envoyée reste comptée'}, tu pourras la récupérer ensuite.</p>
</div>
<Button size="sm"
  disabled={production.pausing} aria-describedby={production.pausing ? 'pauseHint' : undefined}
  title={production.pausing ? 'Arrêt déjà demandé' : 'Garde les résultats des demandes déjà envoyées et arrête la suite'}
  onclick={() => production.pauseAfter()}><Pause size={16} aria-hidden="true" />{production.pausing ? `Arrêt après ${apres}…` : `Arrêter après ${apres}`}</Button>
<Button size="sm" title="Interrompt aussi le suivi des demandes en cours" onclick={() => production.stopAll()}><Square size={16} aria-hidden="true" />Arrêter tout de suite</Button>
