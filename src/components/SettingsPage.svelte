<script module lang="ts">
const pages: Record<string, string> = {
  projects: 'Projets',
  radar: 'Radar TikTok',
  miniatures: 'Studio de miniatures',
  tiktok: 'Mon TikTok',
  accounts: 'Comptes',
  help: 'Debug',
};
export const titreDePage = (view: string) => pages[view] ?? 'Réglages';
</script>

<script lang="ts">
import type { Snippet } from 'svelte';
import type { LogFilter } from '@/lib/logs/filterLogs';
import { confirmation, saveSettings } from '@/lib/settings.svelte';
import HelpView from './HelpView.svelte';
import SettingsAccounts from './SettingsAccounts.svelte';
import SettingsFiles from './SettingsFiles.svelte';
import SettingsLevel from './SettingsLevel.svelte';
import SettingsMedia from './SettingsMedia.svelte';
import SettingsNav, { type SettingsSection } from './SettingsNav.svelte';
import SettingsWriting from './SettingsWriting.svelte';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Comptes et Debug s’ouvrent depuis le rail, sur toute la largeur. Le menu ne range que les préférences.
type Props = { view: 'accounts' | 'help' | SettingsSection; onselect: (section: SettingsSection) => void; children: Snippet };
let { view, onselect, children }: Props = $props();
// Le filtre du journal survit à un détour par une autre page.
let filter = $state<LogFilter>('all');
</script>

{#snippet echec()}
  {#if confirmation.failed}
    <Notice tone="danger">
      <p>Réglages non enregistrés. Vérifie l’espace libre puis réessaie.</p>
      {#snippet aside()}<Button size="sm" onclick={() => saveSettings(confirmation.failed)}>Réessayer</Button>{/snippet}
    </Notice>
  {/if}
{/snippet}

{#if view === 'accounts' || view === 'help'}
  <div class="grid min-w-0 gap-cartes">
    {@render echec()}
    {#if view === 'accounts'}<SettingsAccounts />{:else}<HelpView bind:filter />{/if}
  </div>
{:else}
  <div class="grid grid-cols-[var(--panneau-fixe)_minmax(0,1fr)] items-start gap-cartes">
    <div class="sticky top-sous-bandeau">
      <SettingsNav current={view} {onselect} />
    </div>
    <!-- La largeur suit le contenu : un bouton reste près de son texte, une carte ne s’étire pas à vide. -->
    <div class="grid w-fit max-w-full min-w-0 gap-cartes">
      {@render echec()}
      {#if view === 'writing'}
        <SettingsWriting />
      {:else if view === 'level'}
        <SettingsLevel />
      {:else if view === 'media'}
        <SettingsMedia />
      {:else if view === 'folder'}
        <SettingsFiles />
      {:else}
        <div class="grid max-w-[720px] gap-cartes">{@render children()}</div>
      {/if}
    </div>
  </div>
{/if}
