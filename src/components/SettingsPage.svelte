<script lang="ts">
import type { Snippet } from 'svelte';
import HelpView from './HelpView.svelte';
import SettingsNav, { type SettingsSection } from './SettingsNav.svelte';
import SettingsView from './SettingsView.svelte';

let {
  view,
  onselect,
  ouvrir,
  children,
}: {
  view: SettingsSection;
  onselect: (section: SettingsSection) => void;
  ouvrir: (key: string) => void;
  children: Snippet;
} = $props();
</script>

<div class="grid grid-cols-[15rem_minmax(0,1fr)] items-start gap-5">
  <div class="sticky top-[calc(var(--bandeau,0px)+12px)]">
    <SettingsNav current={view} {onselect} />
  </div>
  <div class="grid min-w-0 gap-5">
    {#if view === 'files' || view === 'settings'}
      <SettingsView files={view === 'files'} />
      {#if view === 'files'}{@render children()}{/if}
    {:else}
      <HelpView accounts={view === 'accounts'} {ouvrir} />
    {/if}
  </div>
</div>
