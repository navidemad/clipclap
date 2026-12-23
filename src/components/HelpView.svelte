<script lang="ts">
import { activity, clearActivity } from '@/lib/feedback.svelte';
import type { LogFilter } from '@/lib/logs/filterLogs';
import { miseAJour } from '@/lib/miseAJour.svelte';
import AppVersion from './AppVersion.svelte';
import TroubleshootingLog from './TroubleshootingLog.svelte';
import { hint } from './ui';

let { filter = $bindable('all') }: { filter?: LogFilter } = $props();
</script>

{#if miseAJour.etat}
  <AppVersion etat={miseAJour.etat} echec={miseAJour.echec} onverifier={() => miseAJour.verifier()} oninstaller={() => miseAJour.installer()} />
{/if}
<TroubleshootingLog entries={activity.entries} onclear={clearActivity} bind:filter />
<p class={hint}>Pour qui développe le Studio : <a class="text-link underline" href="/kit.html" target="_blank" rel="noopener noreferrer">ouvrir le Kit UI</a> dans une nouvelle fenêtre.</p>
