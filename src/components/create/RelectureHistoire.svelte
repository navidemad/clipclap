<script lang="ts">
import ListChecks from '@lucide/svelte/icons/list-checks';
import { draft } from '@/lib/draft.svelte';
import { type RelectureHistoire, type Retouche } from '@/lib/relectureHistoire';
import Button from '../ui/Button.svelte';
import StatusBadge from '../ui/StatusBadge.svelte';

// Avis de l’IA sur l’histoire. Toutes les retouches sont cochées au départ ; décocher suffit pour en refuser une.
let {
  relecture,
  auteur,
  disabled,
  onappliquer,
}: { relecture: RelectureHistoire; auteur: string; disabled: boolean; onappliquer: (retouches: Retouche[]) => void } = $props();
const choisies = $derived(draft.retenues(relecture));
const n = $derived(choisies.length);
</script>

<section class="grid gap-3 text-sm wrap-anywhere" aria-label="Relecture de l’histoire">
  <div class="flex flex-wrap items-center gap-2" role="status">
    <StatusBadge status={relecture.retouches.length ? 'to_recover' : 'ready'} label={relecture.retouches.length ? 'À retoucher' : 'Prête'} />
    <p class="min-w-0 flex-1">{relecture.avis}</p>
  </div>
  {#if relecture.retouches.length}
    <ul class="grid gap-3">
      {#each relecture.retouches as retouche (retouche)}
        <li class="grid content-start gap-1 rounded-control bg-input p-3">
          <label class="flex cursor-pointer items-start gap-2 font-semibold">
            <input type="checkbox" class="mt-1 accent-accent" {disabled} checked={choisies.includes(retouche)}
              onchange={(e) => { draft.refusees = e.currentTarget.checked ? draft.refusees.filter((r) => r !== retouche) : [...draft.refusees, retouche]; }} />
            {retouche.titre}
          </label>
          <p>{retouche.pourquoi}</p>
          <details class="text-xs">
            <summary class="cursor-pointer text-link">Voir le changement demandé</summary>
            <p class="mt-1 whitespace-pre-wrap text-fg-muted">{retouche.demande}</p>
          </details>
        </li>
      {/each}
    </ul>
    <div class="flex flex-wrap items-center gap-3">
      <Button variant="primary" disabled={disabled || !n} title={n ? undefined : 'Coche au moins une retouche.'} onclick={() => onappliquer(choisies)}><ListChecks size={18} aria-hidden="true" />{n > 1 ? `Appliquer ces ${n} retouches` : 'Appliquer cette retouche'}</Button>
      <p class="text-xs text-fg-muted">{auteur} réécrit la proposition avec ce que tu as coché. Tu peux aussi la valider telle quelle.</p>
    </div>
  {/if}
</section>
