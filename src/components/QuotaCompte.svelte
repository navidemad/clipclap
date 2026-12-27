<script lang="ts">
import { type Mesure, periode, presqueVide, renouvellement, resteEcrit } from '@/lib/quota';

// Ce qui reste d’un abonnement, une ligne par limite. La barre se vide comme le quota.
let { nom, mesures }: { nom: string; mesures: Mesure[] } = $props();
</script>

<ul aria-label="Quota restant de {nom}" class="grid gap-3 text-sm tabular-nums">
  {#each mesures as m, i (i)}
    <li class="grid gap-1">
      <span class="flex items-center justify-between gap-3">
        <span class="text-fg-muted">{periode(m.heures)}</span>
        <strong class={{ 'text-warning': presqueVide(m) }}>{presqueVide(m) ? '! ' : ''}{resteEcrit(m)}</strong>
      </span>
      <span class="h-1.5 overflow-hidden rounded-full bg-sunk" aria-hidden="true"><span class="block h-full rounded-full {presqueVide(m) ? 'bg-warning' : 'bg-success'}" style:width="{m.reste}%"></span></span>
      {#if m.fin}<span class="text-xs text-fg-muted">{renouvellement(m.fin)}</span>{/if}
    </li>
  {/each}
</ul>
