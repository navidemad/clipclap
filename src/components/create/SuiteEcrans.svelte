<script lang="ts">
import { type Ecran, nomsEcrans } from '@/lib/creation';

// Les écrans de la création, sous l’en-tête : où l’on est, ce qui reste, et un raccourci vers chacun.
let {
  ecrans,
  ecran,
  ouverts,
  onaller,
}: { ecrans: Ecran[]; ecran: Ecran /** Sans source, seul le premier s’ouvre. */; ouverts: boolean; onaller: (e: Ecran) => void } = $props();
const rang = $derived(ecrans.indexOf(ecran));
</script>

<ol aria-label="Écrans de la création" class="grid grid-flow-col gap-2">
  {#each ecrans as e, i (e)}
    <li>
      <button type="button" aria-current={e === ecran ? 'step' : undefined} disabled={!ouverts && i > 0} title={!ouverts && i > 0 ? 'Ajoute d’abord ta source.' : undefined} onclick={() => onaller(e)}
        class="grid w-full gap-1 text-left text-xs {e === ecran ? 'font-semibold text-fg' : 'text-fg-muted enabled:hover:text-fg disabled:text-disabled-fg'}">
        <span class="h-1 rounded-full {i <= rang ? 'bg-accent' : 'bg-border-strong'}" aria-hidden="true"></span>{nomsEcrans[e]}
      </button>
    </li>
  {/each}
</ol>
