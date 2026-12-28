<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import GalleryThumbnails from '@lucide/svelte/icons/gallery-thumbnails';
import ImageIcon from '@lucide/svelte/icons/image';
import UserRound from '@lucide/svelte/icons/user-round';
import { fromAction } from 'svelte/attachments';
import { production } from '@/lib/production.svelte';
import { fichiersParType, sigleFichier, type TypeFichier } from '@/lib/refs';
import { STATES } from '@/lib/states';
import { tooltip } from '../tooltip';
import StatusBadge from '../ui/StatusBadge.svelte';

// Où en est chaque fichier du lot : une icône par type, un sigle par fichier. Le nom entier et l’état sont dans l’infobulle et le nom lu.
let { ids }: { ids: string[] } = $props();
const ICONES: Record<TypeFichier, typeof ImageIcon> = {
  planche: UserRound,
  image: ImageIcon,
  video: Clapperboard,
  miniature: GalleryThumbnails,
};
const taches = $derived(ids.flatMap((id) => production.jobs.find((j) => j.id === id) ?? []));
const groupes = $derived(fichiersParType(taches));
const recus = $derived(taches.filter((j) => production.ready[j.out] && !production.suivi(j)).length);
</script>

<div class="flex flex-wrap items-center gap-x-cartes gap-y-2 text-xs">
  <strong aria-live="polite">{taches.length === 1 ? 'Une seule tâche · ' : ''}Fichiers reçus · {recus}/{taches.length}</strong>
  {#each groupes as g (g.type)}
    {const Icone = $derived(ICONES[g.type])}
    <div class="flex items-center gap-2">
      <span class="shrink-0 text-fg-muted" {@attach fromAction(tooltip, () => g.nom)}><Icone size={16} aria-hidden="true" /></span>
      <ul class="flex flex-wrap gap-1" aria-label="{g.nom} du lot">
        {#each g.taches as j (j.id)}
          {const e = $derived(STATES[production.etat(j)])}
          <li {@attach fromAction(tooltip, () => `${j.label} · ${e.word}`)}><span aria-hidden="true"><StatusBadge status={e.status} label={sigleFichier(j)} /></span><span class="sr-only">{j.label}, {e.word}</span></li>
        {/each}
      </ul>
    </div>
  {/each}
</div>
