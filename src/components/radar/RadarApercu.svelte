<script lang="ts">
import type { Tendance } from '@/lib/radar';
import { pastille } from '../ui';
import TendanceBadge from './TendanceBadge.svelte';

// Un avant-goût du Radar sans accès : des barres vides et des courbes inventées, jamais de vrais chiffres ni de vraies chaînes.
const lignes: { tendance: Tendance; courbe: string; largeurs: string }[] = [
  { tendance: 'accelere', courbe: 'M2 38 C30 36 44 32 60 20 S96 4 118 3', largeurs: 'w-4/5 w-1/2' },
  { tendance: 'accelere', courbe: 'M2 39 C34 38 56 34 74 22 S104 10 118 7', largeurs: 'w-3/5 w-2/5' },
  { tendance: 'reguliere', courbe: 'M2 36 C30 30 60 24 118 14', largeurs: 'w-3/4 w-1/3' },
  { tendance: 'ralentit', courbe: 'M2 34 C24 18 50 14 118 12', largeurs: 'w-2/3 w-1/2' },
];
</script>

<figure class="grid gap-3 rounded-card border border-dashed border-border-strong bg-sunk p-cartes">
  <figcaption class="flex items-center gap-2 text-sm text-fg-muted">
    <span class="{pastille} bg-info-soft text-info">Exemple</span>Voici à quoi ressemble le Radar une fois ouvert.
  </figcaption>
  <div aria-hidden="true" class="grid gap-3 opacity-80 select-none">
    {#each lignes as { tendance, courbe, largeurs } (courbe)}
      {const [titre, chaine] = $derived(largeurs.split(' '))}
      <div class="flex items-center gap-4 rounded-control border border-border-subtle bg-card p-3">
        <span class="h-20 w-12 shrink-0 rounded-md bg-accent/20"></span>
        <div class="grid min-w-0 grow gap-2">
          <span class="h-3 rounded-full bg-fg/20 {titre}"></span>
          <span class="h-2 rounded-full bg-fg/12 {chaine}"></span>
          <TendanceBadge {tendance} />
        </div>
        <svg viewBox="0 0 120 42" class="h-12 w-32 shrink-0 fill-none stroke-link" stroke-width="2.5" stroke-linecap="round"><path d={courbe} /></svg>
      </div>
    {/each}
  </div>
</figure>
