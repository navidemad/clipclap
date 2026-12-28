<script lang="ts">
import History from '@lucide/svelte/icons/history';
import { clock, type Entry } from '@/lib/feedback.svelte';
import BilanFilm from '../BilanFilm.svelte';
import StatusBadge from '../ui/StatusBadge.svelte';

// Fin de la file de production : ce qui s’est passé pour ce film, puis ce qu’il a coûté.
let { etapes, enErreur }: { etapes: Entry[]; enErreur: (e: Entry) => boolean } = $props();
</script>

<div class="grid grid-cols-[minmax(0,1fr)_var(--panneau-etroit)] items-start gap-cartes">
  <section class="grid gap-1" aria-labelledby="tEtapes">
    <h3 id="tEtapes" class="text-sm font-semibold">Étapes récentes</h3>
    <ol class="grid gap-1 text-sm">
      {#each etapes as e (e)}
        <li class="flex items-center gap-3">
          <span class="shrink-0 text-xs text-fg-muted tabular-nums">{clock(e.at)}</span>
          {#if enErreur(e)}<StatusBadge status="error" />{:else if e.error}<StatusBadge status="ready" label="Réglé" />{/if}
          <span class="min-w-0 [overflow-wrap:anywhere] {enErreur(e) ? 'text-danger' : ''}">{e.text}</span>
        </li>
      {:else}
        <li class="flex items-center gap-2 text-fg-muted"><History size={16} aria-hidden="true" />Les générations, les modifications et les erreurs de ce film s’afficheront ici.</li>
      {/each}
    </ol>
  </section>
  <BilanFilm />
</div>
