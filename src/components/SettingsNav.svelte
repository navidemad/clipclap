<script module lang="ts">
import Archive from '@lucide/svelte/icons/archive';
import Brain from '@lucide/svelte/icons/brain';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import Folder from '@lucide/svelte/icons/folder';
import HardDrive from '@lucide/svelte/icons/hard-drive';
import Pencil from '@lucide/svelte/icons/pencil';

// Un sujet par rubrique. `files` garde la sauvegarde complète : l’app y ouvre un fichier .clipclap.
const sections = [
  ['writing', 'Écriture', Pencil],
  ['level', 'Niveau d’écriture', Brain],
  ['media', 'Vidéos', Clapperboard],
  ['folder', 'Dossier des films', Folder],
  ['files', 'Sauvegarde', Archive],
  ['space', 'Espace disque', HardDrive],
] as const;
export type SettingsSection = (typeof sections)[number][0];
</script>

<script lang="ts">
import { preparation } from '@/lib/preparation.svelte';
import { production } from '@/lib/production.svelte';
import { profiles, settings, storyWriter, writerName } from '@/lib/settings.svelte';
import { siteName } from '@/lib/tabs';
import Button from './ui/Button.svelte';

let { current, onselect }: { current: SettingsSection; onselect: (section: SettingsSection) => void } = $props();
// Le choix en cours sous chaque rubrique évite de l’ouvrir pour le connaître.
const choix = $derived<Record<SettingsSection, string>>({
  writing: writerName(storyWriter()),
  level: profiles[settings.profile],
  media: settings.moteurVideo === 'wan' ? `${siteName('wan')} · ${settings.definitionWan}` : siteName(settings.moteurVideo),
  folder: preparation.dossier ? '! Dossier à choisir' : (production.outDir?.name ?? 'Téléchargements'),
  files: 'Projets, médias et réglages',
  space: 'Place prise par tes médias',
});
</script>

<nav aria-label="Rubriques des réglages" class="grid gap-1 rounded-card border border-border-subtle bg-surface p-2">
  {#each sections as [id, label, Icon] (id)}
    <Button variant="ghost" align="start" fullWidth aria-label={label} aria-describedby="choix-{id}" aria-current={current === id ? 'page' : undefined} onclick={() => onselect(id)}>
      <Icon size={18} class="shrink-0" aria-hidden="true" />
      <span class="grid min-w-0 text-left leading-tight">
        <span>{label}</span>
        <span id="choix-{id}" class="truncate text-xs font-normal {id === 'folder' && preparation.dossier ? 'text-warning' : 'text-fg-muted'}">{choix[id]}</span>
      </span>
    </Button>
  {/each}
</nav>
