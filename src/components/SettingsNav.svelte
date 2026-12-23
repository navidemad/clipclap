<script module lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import Folder from '@lucide/svelte/icons/folder';
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import Pencil from '@lucide/svelte/icons/pencil';
import Users from '@lucide/svelte/icons/users';

// Dans l’ordre où l’on en a besoin : relier, écrire, produire, ranger, dépanner.
const sections = [
  ['accounts', 'Comptes', Users],
  ['writing', 'Écriture', Pencil],
  ['media', 'Images et vidéos', Clapperboard],
  ['files', 'Fichiers et sauvegarde', Folder],
  ['help', 'Aide et journal', LifeBuoy],
] as const;
export type SettingsSection = (typeof sections)[number][0];
</script>

<script lang="ts">
import CircleAlert from '@lucide/svelte/icons/circle-alert';
import { desktop } from '@/lib/bureau.svelte';
import { preparation } from '@/lib/preparation.svelte';
import Button from './ui/Button.svelte';

let { current, onselect }: { current: SettingsSection; onselect: (section: SettingsSection) => void } = $props();
const aFaire = $derived<Partial<Record<SettingsSection, string>>>(
  desktop.disponible
    ? {
        accounts: preparation.comptes.length ? `${preparation.comptes.length} à relier` : undefined,
        files: preparation.dossier ? 'à choisir' : undefined,
      }
    : {},
);
</script>

<nav aria-label="Rubriques des réglages" class="grid gap-1 rounded-card border border-border-subtle bg-surface p-2">
  {#each sections as [id, label, Icon] (id)}
    <Button variant="ghost" align="start" fullWidth aria-current={current === id ? 'page' : undefined} aria-describedby={aFaire[id] ? `afaire-${id}` : undefined} onclick={() => onselect(id)}>
      <Icon size={18} aria-hidden="true" />{label}
      {#if aFaire[id]}<span aria-hidden="true" class="ml-auto inline-flex items-center gap-1 text-xs text-warning"><CircleAlert size={14} />{aFaire[id]}</span>{/if}
    </Button>
    {#if aFaire[id]}<span id="afaire-{id}" class="sr-only">{aFaire[id]}</span>{/if}
  {/each}
</nav>
