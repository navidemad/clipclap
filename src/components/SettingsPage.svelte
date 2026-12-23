<script lang="ts">
import type { Snippet } from 'svelte';
import type { LogFilter } from '@/lib/logs/filterLogs';
import { confirmation, saveSettings } from '@/lib/settings.svelte';
import HelpView from './HelpView.svelte';
import SettingsAccounts from './SettingsAccounts.svelte';
import SettingsFiles from './SettingsFiles.svelte';
import SettingsMedia from './SettingsMedia.svelte';
import SettingsNav, { type SettingsSection } from './SettingsNav.svelte';
import SettingsWriting from './SettingsWriting.svelte';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

let { view, onselect, children }: { view: SettingsSection; onselect: (section: SettingsSection) => void; children: Snippet } = $props();
// Le filtre du journal survit à un détour par une autre rubrique.
let filter = $state<LogFilter>('all');
</script>

<div class="grid grid-cols-[15rem_minmax(0,1fr)] items-start gap-5">
  <div class="sticky top-[calc(var(--bandeau,0px)+12px)]">
    <SettingsNav current={view} {onselect} />
  </div>
  <div class="grid min-w-0 gap-5">
    {#if confirmation.failed}
      <Notice tone="danger">
        <p>Réglages non enregistrés. Vérifie l’espace libre puis réessaie.</p>
        {#snippet aside()}<Button size="sm" onclick={() => saveSettings(confirmation.failed)}>Réessayer</Button>{/snippet}
      </Notice>
    {/if}
    {#if view === 'accounts'}
      <SettingsAccounts />
    {:else if view === 'writing'}
      <SettingsWriting />
    {:else if view === 'media'}
      <SettingsMedia />
    {:else if view === 'files'}
      <SettingsFiles />
      {@render children()}
    {:else}
      <HelpView bind:filter />
    {/if}
  </div>
</div>
