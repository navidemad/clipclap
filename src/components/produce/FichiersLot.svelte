<script lang="ts">
import { production } from '@/lib/production.svelte';
import { STATES } from '@/lib/states';
import StatusBadge from '../ui/StatusBadge.svelte';

// Où en est chaque fichier du lot, dans l’ordre de production. L’icône et la couleur changent ensemble, le mot est dans le nom lu.
let { ids }: { ids: string[] } = $props();
const taches = $derived(ids.flatMap((id) => production.jobs.find((j) => j.id === id) ?? []));
const recus = $derived(taches.filter((j) => production.ready[j.out] && !production.suivi(j)).length);
</script>

<div class="flex flex-wrap items-center gap-2 text-xs">
  <strong aria-live="polite" class="mr-1">{taches.length === 1 ? 'Une seule tâche · ' : ''}Fichiers reçus · {recus}/{taches.length}</strong>
  <ul class="flex flex-wrap gap-2" aria-label="Fichiers du lot">
    {#each taches as j (j.id)}
      {const e = $derived(STATES[production.etat(j)])}
      <li title="{j.label} · {e.word}"><StatusBadge status={e.status} label={j.kind === 'video' ? `Scène ${j.n}` : j.label} /><span class="sr-only">, {e.word}</span></li>
    {/each}
  </ul>
</div>
