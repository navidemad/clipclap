<script module lang="ts">
import Folder from '@lucide/svelte/icons/folder';
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import Sliders from '@lucide/svelte/icons/sliders-horizontal';
import Users from '@lucide/svelte/icons/users';

const sections = [
  ['settings', 'Création', Sliders],
  ['accounts', 'Comptes', Users],
  ['files', 'Fichiers et sauvegarde', Folder],
  ['help', 'Aide et journal', LifeBuoy],
] as const;
export type SettingsSection = (typeof sections)[number][0];
</script>

<script lang="ts">
import Button from './ui/Button.svelte';
let { current, onselect }: { current: SettingsSection; onselect: (section: SettingsSection) => void } = $props();
</script>

<nav aria-label="Rubriques des réglages" class="grid gap-1 rounded-card border border-border-subtle bg-surface p-2">
  {#each sections as [id, label, Icon] (id)}
    <Button variant="ghost" align="start" fullWidth aria-current={current === id ? 'page' : undefined} onclick={() => onselect(id)}>
      <Icon size={18} aria-hidden="true" />{label}
    </Button>
  {/each}
</nav>
