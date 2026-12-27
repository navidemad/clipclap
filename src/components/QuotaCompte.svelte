<script lang="ts">
import { type Mesure, periode, presqueVide, renouvellement, resteEcrit } from '@/lib/quota';

// Ce qui reste d’un abonnement, une ligne par limite. La barre se vide comme le quota.
let { nom, mesures }: { nom: string; mesures: Mesure[] } = $props();
</script>

<ul aria-label="Quota restant de {nom}" class="grid gap-1 text-sm tabular-nums">
  {#each mesures as m, i (i)}
    <li class="flex items-center gap-3">
      <span class="w-32 shrink-0 text-fg-muted">{periode(m.heures)}</span>
      <span class="h-1.5 w-40 shrink-0 overflow-hidden rounded-full bg-sunk" aria-hidden="true"><span class="block h-full rounded-full {presqueVide(m) ? 'bg-warning' : 'bg-success'}" style:width="{m.reste}%"></span></span>
      <span><strong class={{ 'text-warning': presqueVide(m) }}>{presqueVide(m) ? '! ' : ''}{resteEcrit(m)}</strong>{#if m.fin}<span class="text-fg-muted"> · {renouvellement(m.fin)}</span>{/if}</span>
    </li>
  {/each}
</ul>
